import { draftPath, planIntent, submitIntent, publicationFrom, reliabilityOn, enc, digest, type IntentPlan } from '../../lib/webApp/reliability.js';
// POST { tier, interval, siteSlug?, priceGroup?, embedded? } + Bearer <supabase jwt> -> { url } for a Stripe Checkout subscription,
// or, only when WEB_EMBEDDED_CHECKOUT=1 AND body.embedded === true AND STRIPE_WEBAPP_PUBLISHABLE_KEY is a valid key of the secret key's mode,
// { clientSecret, publishableKey } for an embedded Checkout session (ui_mode=embedded, return_url = the same /app/edit?paid=1). Otherwise hosted, as always.
// 409 already_subscribed (manage in the portal) | payment_processing (only a payment really in flight; a declined card does not block) | checkout_in_progress | ios_subscription_active | ios_linked_lapsed; 503 try_again.
// Off (404) unless WEB_APP_CHECKOUT=1. DEPLOY GATE: migration 024 (web_app_customers etc.) must be applied BEFORE turning on ANY web-app
// flag (WEB_APP_CHECKOUT, and WEB_APP_ENTITLEMENTS too: delete-account reads web_app_customers). Until then checkout fails closed
// with 502 before any Stripe session is created. Everything created is tagged metadata.app = 'aibarber-app'.
import { PRICE_ENV, WEB_APP_TAG, isEntitledStatus, isInterval, isTier, isPriceGroup, keyMode, planDescription, priceIdFor, type PriceGroup } from '../../lib/webApp/stripeCore.js';
import { assignGroup, readStoredGroup } from '../../lib/webApp/priceGroup.js';
import { appStoreStateOf, type AppStoreState } from '../../lib/webApp/appStoreGuard.js';
import { expireSession, rememberSession, storedSessionId } from '../../lib/webApp/checkoutSessions.js';
import { APP_ORIGIN, callerFrom, sbRest, stripeCall, webAppCheckoutOn, webAppCors, authOutage } from '../../lib/webApp/webAppServer.js';
import { newCheckoutMethodParams } from '../../lib/checkoutPaymentMethods.js';
import { webCheckoutFixesOn } from '../../lib/webApp/checkoutFixes.js';
import { returnOriginFor, webReturnOriginOn } from '../../lib/webApp/returnOrigin.js';
import { embeddedKeyFor, webEmbeddedCheckoutOn } from '../../lib/webApp/embeddedCheckout.js';

export default async function handler(req: any, res: any) {
  if (webAppCors(req, res)) return;
  if (!webAppCheckoutOn()) return res.status(404).json({ error: 'not_found' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  let caller: Awaited<ReturnType<typeof callerFrom>>;
  try { caller = await callerFrom(req.headers.authorization); } catch (e) { if (authOutage(res, e)) return; throw e; }
  if (!caller) return res.status(401).json({ error: 'unauthorized' });
  return openCheckout(req, res, caller, []);
}

/**
 * Everything after sign-in. `gone` (WEB_CHECKOUT_FIXES only, H10; always empty with the switch off): Stripe customers this request found
 * deleted in Stripe. They are left out of every lookup and the session, and the request runs once more without them: at most two runs in
 * all (one rerun). A second deleted customer met in the rerun is 502 checkout_failed. A deleted customer found only through the
 * recent-payment lookup (an old paid session) is skipped instead: no forget and no rerun.
 */
async function openCheckout(req: any, res: any, caller: NonNullable<Awaited<ReturnType<typeof callerFrom>>>, gone: string[]): Promise<any> {
  const { tier, interval, siteSlug, draftId, revision, publish } = req.body ?? {};
  if (!isTier(tier) || !isInterval(interval)) return res.status(400).json({ error: 'bad_plan' });
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  // H102: the config answers are logged, naming the setting, never a value (the answers are unchanged).
  if (!mode) { console.error('[web-app checkout] price_not_configured: STRIPE_WEBAPP_SECRET_KEY is missing or not a Stripe secret key'); return res.status(500).json({ error: 'price_not_configured' }); }
  let logGroup = 'base'; let logPrice = ''; // for the loud log if Stripe says the price does not exist
  try {
    const uid = encodeURIComponent(caller.id);
    const rows: any[] = (await sbRest(`web_app_entitlements?user_id=eq.${uid}&environment=eq.${mode}&select=stripe_customer_id,status&order=created_at.desc`)) ?? [];
    if (rows.some((r) => isEntitledStatus(r.status))) return res.status(409).json({ error: 'already_subscribed' }); // manage it in the portal
    // App Store guard (read-only). Fail closed: while we cannot tell, take no payment.
    let appStore: AppStoreState;
    try { appStore = await appStoreStateOf(caller.id, mode); }
    catch (e: any) { console.error('[web-app checkout] app store lookup failed:', e?.message || e); return res.status(503).json({ error: 'try_again' }); }
    if (appStore === 'active') return res.status(409).json({ error: 'ios_subscription_active' });
    if (process.env.GATE_ANY_SOURCE === '1') {
      // GATE_ANY_SOURCE: a stray lapsed shop link no longer locks the web. Refuse only an Apple or mixed account (rule R1), shop link or not.
      try {
        const { accountKindReading } = await import('../../lib/account/kind.js');
        const k = await accountKindReading(caller.id, mode === 'live' ? 'Production' : 'Sandbox');
        // Apple or mixed: refuse. Only say "active" when a counted Apple purchase is live; a lapsed, refunded or removed holder gets today's lapsed code.
        // OWNER_OFFLINE_NOT_ENDED=1 (H2): a purchase whose site its owner took offline while Apple still bills it is "active" too (appleOfflineByOwner, absent with the switch off).
        if (k.kind === 'apple' || k.kind === 'mixed') return res.status(409).json({ error: (k.liveApplePurchase || k.appleOfflineByOwner === true) ? 'ios_subscription_active' : 'ios_linked_lapsed' });
      } catch (e: any) { console.error('[web-app checkout] account kind lookup failed:', e?.message || e); return res.status(503).json({ error: 'try_again' }); }
    } else if (appStore === 'linked') return res.status(409).json({ error: 'ios_linked_lapsed' });

    // Price test group: the stored group wins; else a valid requested test group (new sign-ups only; stored now); else base.
    // A stored g10 / g20 user whose price is not configured fails closed: never silently charge a different price.
    let group: PriceGroup = 'base';
    let price: string | null;
    try {
      const stored = await readStoredGroup(caller.id);
      if (stored) {
        group = stored === 'free' ? 'base' : stored; // a free-group account upgrades at base prices (and the subscription is tagged base)
        price = priceIdFor(tier, interval, process.env, group);
        if (!price && group !== 'base') { console.error(`[web-app checkout] price_not_configured: ${PRICE_ENV(tier, interval, group)} is not set (stored price group ${group})`); return res.status(503).json({ error: 'price_not_configured' }); }
      } else {
        const asked = req.body?.priceGroup;
        price = null;
        // Not stored yet: a requested test group is stored and used only when assignGroup allows it (test open, group fully configured,
        // new sign-up); otherwise 'base' (and nothing is stored when the test is closed or unconfigured).
        if (isPriceGroup(asked) && asked !== 'base' && asked !== 'free') { // 'free' is never assigned from checkout
          group = await assignGroup(caller.id, caller.email, asked, 'checkout');
        }
        price = priceIdFor(tier, interval, process.env, group);
      }
    } catch (e: any) { console.error('[web-app checkout] price group lookup failed:', e?.message || e); return res.status(503).json({ error: 'try_again' }); }
    if (!price) { console.error(`[web-app checkout] price_not_configured: ${PRICE_ENV(tier, interval, group)} is not set`); return res.status(500).json({ error: 'price_not_configured' }); }
    logGroup = group; logPrice = price;

    // Only a site this user owns can be attached to the subscription.
    let slug = '';
    if (typeof siteSlug === 'string' && /^[a-z0-9-]{1,63}$/.test(siteSlug)) {
      const own = await sbRest(`site_owners?slug=eq.${encodeURIComponent(siteSlug)}&user_id=eq.${uid}&select=slug&limit=1`);
      if (own?.length) slug = siteSlug;
    }
    // Only a publish-with-checkout needs a saved server draft; plain upgrades and domain purchases never do.
    // Nothing is written here: the submission is stored only after its Stripe session exists (see submitIntent below).
    let plan: IntentPlan | null = null;
    if (reliabilityOn() && publish === true) {
      if (typeof draftId !== 'string' || !Number.isSafeInteger(revision)) return res.status(400).json({ error: 'client_outdated' }); // a cached pre-draft client
      plan = await planIntent(caller.id, draftId, revision, 'checkout:publish', null, publicationFrom(req.body?.publication)) // 409 draft_changed | 400 invalid_snapshot, mapped below
        .catch((e: any) => { throw Object.assign(e, { fromDraft: true }); }); // WEB_CHECKOUT_FIXES (H10): only this 400 is a draft problem
    }
    // A customer we already know (stored, or from an older entitlement row) is reused. A first-time user has NONE: Stripe creates
    // the customer itself only when the subscription checkout is paid, so someone who never pays leaves no customer behind.
    // (The row read still fails closed with 502 when migration 024 is missing.)
    const customer = await knownCustomer(mode, uid, rows, gone);
    // Customers whose subscriptions decide "already paying". A first-time user has none stored, but may have just paid a session whose
    // webhook has not landed: that session names the customer Stripe created.
    const toCheck = new Set<string>(customer ? [customer] : []);
    if (!customer && caller.email) {
      try {
        const mine = await stripeCall(`checkout/sessions?customer_details[email]=${encodeURIComponent(caller.email)}&limit=20`, null, 'GET');
        for (const o of mine?.data ?? []) {
          if (o?.metadata?.app !== WEB_APP_TAG || o?.metadata?.user_id !== caller.id || o.status !== 'complete') continue;
          const c = typeof o.customer === 'string' ? o.customer : o.customer?.id;
          if (c && !gone.includes(c)) toCheck.add(c);
        }
      } catch (e: any) { console.error('[web-app checkout] recent-payment lookup failed:', e?.message || e); } // best effort; the duplicate handler is the backstop
    }
    let declined = false;
    for (const c of toCheck) {
      // Stripe is the authority on "already paying" (the webhook may not have landed yet).
      let subs: any;
      try { subs = await stripeCall(`subscriptions?customer=${encodeURIComponent(c)}&status=all&limit=20`, null, 'GET'); }
      catch (e: any) {
        // WEB_CHECKOUT_FIXES (H10): a customer found only through an old paid session (not the one this checkout uses) that Stripe says no
        // longer exists has no subscription: skipped, also by the recheck below. Nothing is forgotten and the request does not run again.
        if (c !== customer && webCheckoutFixesOn() && isMissingCustomer(e)) {
          console.error(`[web-app checkout] skipped Stripe customer ${c} from an old paid session: Stripe says it was deleted`);
          toCheck.delete(c);
          continue;
        }
        throw Object.assign(e, { customerAsked: c });
      }
      const ours: any[] = (subs?.data ?? []).filter((x: any) => x?.metadata?.app === WEB_APP_TAG);
      if (ours.some((x) => isEntitledStatus(String(x.status)) || x.status === 'unpaid' || x.status === 'paused')) return res.status(409).json({ error: 'already_subscribed' });
      // An incomplete subscription is a payment still being confirmed (3DS, slow card) for a while; after an hour it is abandoned
      // (Stripe expires it itself at 23 h) and must not lock the user out. Ignored, never cancelled: no Stripe write.
      const stale = Math.floor(Date.now() / 1000) - 3600;
      // ...but only while the payment is really in flight. A DECLINED card also leaves an incomplete subscription; its latest payment
      // intent then sits in requires_payment_method and the customer must be able to retry at once. Anything not provably declined
      // (3DS requires_action, processing, an unreadable state) keeps blocking.
      for (const x of ours.filter((y) => y.status === 'incomplete' && Number(y.created) > stale)) {
        const st = await paymentState(x);
        if (st === 'declined') declined = true;
        else if (st === 'unknown') return res.status(503).json({ error: 'try_again' }); // Stripe lookup failed: nothing was decided, retry at once
        else return res.status(409).json({ error: 'payment_processing' });
      }
    }

    // After a decline the customer's Checkout page is usually still open: hand back that same URL (no second session, no second
    // subscription). A publish-with-checkout always goes on to make its own session, which links its immutable submission.
    // Reused only if it is exactly what was just asked for: same tier, interval and site, no publish submission, ours, and not about to expire.
    // WEB_RETURN_ORIGIN (H129): Stripe returns to the host the customer is on (off: always APP_ORIGIN()).
    const back = returnOriginFor(req);
    // WEB_EMBEDDED_CHECKOUT: decided once. An embedded request only ever gets an embedded session, a hosted one only a hosted session.
    const pk = req.body?.embedded === true && webEmbeddedCheckoutOn() ? embeddedKeyFor(mode) : null;
    const embedded = !!pk; const wantUi = embedded ? 'embedded' : 'hosted';
    const payable = (s: any) => (s?.ui_mode ?? 'hosted') === wantUi && (embedded ? s.client_secret : s.url);
    const answer = (s: any) => embedded ? { clientSecret: s.client_secret, publishableKey: pk } : { url: s.url };
    const returnTo = `${back}/app/edit?paid=1`;
    let declinedPrev: string | null = null;
    if (declined) {
      declinedPrev = await storedSessionId(caller.id, mode).catch(() => null);
      if (declinedPrev && !plan) {
        const prev = await stripeCall(`checkout/sessions/${encodeURIComponent(declinedPrev)}`, null, 'GET').catch(() => null);
        const m = prev?.metadata ?? {};
        if (prev?.status === 'open' && payable(prev) && prev.mode === 'subscription' && m.tier === tier && m.interval === interval && (m.price_group ?? 'base') === group
          && (m.site_slug ?? '') === slug && !m.intent_id && m.app === WEB_APP_TAG && m.user_id === caller.id
          && Number(prev.expires_at) > Math.floor(Date.now() / 1000) + 300
          && (!webReturnOriginOn() || (embedded ? prev.return_url : prev.success_url) === returnTo)) return res.status(200).json(answer(prev));
      }
      // Not reused: close the old declined tab FIRST. An expired session cannot be paid afterwards, so nothing can complete behind the
      // recheck below; if it had already completed, the expire fails (swallowed) and the recheck sees it.
      if (declinedPrev) await expireSession(declinedPrev);
    }

    // Existing Stripe billing is checked before superseding any recoverable publish submission.
    const shopName = (await sbRest(`${draftPath(caller.id, mode)}&select=shop:site_data->>shopName&limit=1`).catch(() => null))?.[0]?.shop;
    const description = planDescription(tier, shopName);
    // The buyer's browser, kept for the server-side Meta Purchase (it needs client_user_agent / client_ip_address). Read back from the subscription's metadata.
    const hdr = (n: string) => { const v = req.headers?.[n]; return typeof v === 'string' ? v : Array.isArray(v) ? String(v[0] ?? '') : ''; };
    const clientUa = hdr('user-agent').replace(/[\r\n]+/g, ' ').trim().slice(0, 400);
    const clientIp = hdr('x-forwarded-for').split(',')[0].trim().slice(0, 64);
    const meta = { app: WEB_APP_TAG, user_id: caller.id, site_slug: slug, tier, interval, price_group: group, ...(plan ? { intent_id: plan.id } : {}), ...(clientUa ? { client_ua: clientUa } : {}), ...(clientIp ? { client_ip: clientIp } : {}) };
    const nowMs = Date.now();
    const window = Math.floor(nowMs / 600_000);
    // Parameters must be identical for an idempotent replay, so expiry derives from the 10-minute window (32-42 min ahead; Stripe's minimum is 30).
    const sessionBody = {
      mode: 'subscription',
      ...(customer ? { customer } : caller.email ? { customer_email: caller.email } : {}),
      'line_items[0][price]': price,
      'line_items[0][quantity]': '1',
      ...newCheckoutMethodParams(),
      client_reference_id: caller.id,
      ...(embedded ? { ui_mode: 'embedded', return_url: returnTo, redirect_on_completion: 'always' } : { success_url: returnTo, cancel_url: `${back}/app/edit?paid=0` }),
      'subscription_data[description]': description,
      'custom_text[submit][message]': description,
      expires_at: String((window + 1) * 600 + 1800 + 120),
      ...Object.fromEntries(Object.entries(meta).flatMap(([k, v]) => [[`metadata[${k}]`, v], [`subscription_data[metadata][${k}]`, v]])),
    };
    // WEB_CHECKOUT_FIXES (H5): the key also names the customer mode, so a retry after a declined FIRST purchase (Stripe has made the
    // customer meanwhile: `customer` replaces `customer_email`) is not refused as a changed-parameter replay. A double click still shares one key.
    const customerPart = webCheckoutFixesOn() ? `:${customer ? 'c' + digest([customer]).slice(0, 8) : 'new'}` : '';
    // WEB_RETURN_ORIGIN (H129): a return host other than the default names its own key (the session's addresses differ, and Stripe refuses a
    // replay with changed parameters). The default host keeps the key exactly as before.
    const originPart = back !== APP_ORIGIN() ? `:o${digest([back]).slice(0, 6)}` : '';
    const key = `aibarber-app:cs:${caller.id}:${tier}:${interval}:${group}:${window}${plan ? ':' + digest([draftId, revision, true, plan.id]).slice(0,24) : ''}:${digest([description]).slice(0, 8)}${clientUa || clientIp ? ':' + digest([clientUa, clientIp]).slice(0, 6) : ''}${customerPart}${originPart}${embedded ? ':e' : ''}`;
    // Stripe replays the FIRST response for a repeated key, so that response can be stale: always read the session's real status.
    const createOrReplay = async (k: string) => {
      const made = await stripeCall('checkout/sessions', sessionBody, 'POST', { idempotencyKey: k }).catch((e: any) => { throw customer ? Object.assign(e, { customerAsked: customer }) : e; });
      const got = await stripeCall(`checkout/sessions/${encodeURIComponent(made.id)}`, null, 'GET');
      return got && embedded && !got.client_secret && made.client_secret ? { ...got, client_secret: made.client_secret } : got;
    };
    let session: any;
    try {
      session = await createOrReplay(key);
      // A replay of a session that a newer click already expired: make a fresh one (a rare, non-replayed call).
      if (session?.status === 'expired') session = await createOrReplay(`${key}:r${nowMs}`);
    } catch (e: any) {
      if (e?.type === 'idempotency_error' || e?.code === 'idempotency_key_in_use') return res.status(409).json({ error: 'checkout_in_progress' });
      throw e;
    }
    // Paid already, or no payable URL: never hand out a second payable page.
    if (session?.status !== 'open' || !payable(session)) return res.status(409).json({ error: 'payment_processing' });
    if (declined) {
      // The declined tab's session may have been paid while this one was being made: never hand out a second payable page.
      let paidMeanwhile = false; let inFlight = false;
      try {
        if (declinedPrev && declinedPrev !== session.id) {
          const old = await stripeCall(`checkout/sessions/${encodeURIComponent(declinedPrev)}`, null, 'GET').catch(() => null);
          if (old?.status === 'complete') paidMeanwhile = true;
        }
        for (const c of toCheck) {
          const again = await stripeCall(`subscriptions?customer=${encodeURIComponent(c)}&status=all&limit=20`, null, 'GET');
          if ((again?.data ?? []).some((x: any) => x?.metadata?.app === WEB_APP_TAG && (isEntitledStatus(String(x.status)) || x.status === 'unpaid' || x.status === 'paused'))) paidMeanwhile = true;
          // An old-tab retry still mid-3DS or processing (incomplete, not declined) may yet succeed: do not hand out a second payable page.
          const stale = Math.floor(Date.now() / 1000) - 3600;
          for (const x of (again?.data ?? []).filter((y: any) => y?.metadata?.app === WEB_APP_TAG && y.status === 'incomplete' && Number(y.created) > stale)) {
            const st = await paymentState(x);
            if (st === 'unknown') throw new Error('payment state unreadable');
            if (st === 'processing') inFlight = true;
          }
        }
      } catch (e: any) {
        await stripeCall(`checkout/sessions/${enc(session.id)}/expire`, {}, 'POST').catch(() => {});
        console.error('[web-app checkout] post-create recheck failed:', e?.message || e);
        return res.status(503).json({ error: 'try_again' });
      }
      if (paidMeanwhile || inFlight) {
        await stripeCall(`checkout/sessions/${enc(session.id)}/expire`, {}, 'POST').catch(() => {});
        return res.status(409).json({ error: paidMeanwhile ? 'already_subscribed' : 'payment_processing' });
      }
    }
    if (plan) {
      // Only now are earlier unpaid submissions superseded: a failed session create above leaves them, and their open sessions, valid.
      let intent: Awaited<ReturnType<typeof submitIntent>>;
      try { intent = await submitIntent(plan); }
      catch (e) { await stripeCall(`checkout/sessions/${enc(session.id)}/expire`, {}, 'POST').catch(() => {}); throw e; }
      // Never expose the payable URL unless its immutable publish submission is recoverable without this tab.
      const linked = await sbRest(`web_app_publish_intents?id=eq.${enc(intent.id)}&status=in.(awaiting_payment,queued,failed)`, {
        method: 'PATCH', body: { stripe_session_id: session.id }, prefer: 'return=representation',
      });
      if (!linked?.length) {
        await stripeCall(`checkout/sessions/${enc(session.id)}/expire`, {}, 'POST');
        return res.status(409).json({ error: 'draft_changed' });
      }
    }
    // The previously stored open session is expired by id (works without an email), then this one is stored.
    const previous = await storedSessionId(caller.id, mode);
    if (previous && previous !== session.id) await expireSession(previous);
    const remembered = await rememberSession(caller.id, mode, session.id);
    // APP_DELETE_CANCELS_WEB: a session we cannot remember cannot be cancelled by an account delete, so it is never handed out.
    if (remembered === false && process.env.APP_DELETE_CANCELS_WEB === '1') {
      await expireSession(session.id);
      return res.status(503).json({ error: 'checkout_unavailable' });
    }
    // At most one payable Checkout tab: expire every OTHER open session of ours (best effort).
    try {
      if (!customer && !caller.email) throw new Error('no customer or email to look sessions up by');
      const open = await stripeCall(customer ? `checkout/sessions?customer=${encodeURIComponent(customer)}&status=open&limit=10` : `checkout/sessions?customer_details[email]=${encodeURIComponent(caller.email ?? '')}&status=open&limit=10`, null, 'GET');
      for (const o of open?.data ?? []) {
        if (o?.id === session.id || o?.metadata?.app !== WEB_APP_TAG || (!customer && o?.metadata?.user_id !== caller.id)) continue;
        await stripeCall(`checkout/sessions/${encodeURIComponent(o.id)}/expire`, {}, 'POST').catch((e: any) => console.error('[web-app checkout] expire failed:', e?.message || e));
      }
    } catch (e: any) { console.error('[web-app checkout] open-session cleanup failed:', e?.message || e); }
    return res.status(200).json(answer(session));
  } catch (e: any) {
    console.error('[web-app checkout]', e.message);
    // Stripe says the line-item price does not exist (wrong / other-mode / deleted price id): a configuration problem, never a draft problem.
    if (e?.code === 'resource_missing' && typeof e?.param === 'string' && /^line_items\[0\]\[price\]$/.test(e.param)) {
      console.error(`[web-app checkout] PRICE NOT FOUND IN STRIPE: group=${logGroup} tier=${tier} interval=${interval} price=${logPrice}`);
      return res.status(503).json({ error: 'price_not_configured' });
    }
    if (webCheckoutFixesOn()) {
      // H10: a Stripe customer deleted in Stripe (dashboard clean-up) is forgotten here, and the request runs once more without it (by email).
      // Only from the first run: the rerun never reruns again (at most two runs in all).
      const asked: unknown = e?.customerAsked;
      if (typeof asked === 'string' && isMissingCustomer(e) && gone.length === 0) {
        console.error(`[web-app checkout] Stripe customer ${asked} no longer exists in Stripe; forgetting it and opening checkout by email`);
        await sbRest(`web_app_customers?user_id=eq.${encodeURIComponent(caller.id)}&environment=eq.${mode}&stripe_customer_id=eq.${encodeURIComponent(asked)}`, { method: 'DELETE' })
          .catch((x: any) => console.error('[web-app checkout] forgetting the deleted customer failed:', x?.message || x));
        return openCheckout(req, res, caller, [...gone, asked]);
      }
      // H10: only the draft check's own 400 is a website problem. Any other 400 (Stripe refused the request) is a checkout failure, logged.
      if (e?.status === 400 && !e?.fromDraft) {
        console.error(`[web-app checkout] Stripe refused the request: code=${e?.code ?? '-'} type=${e?.type ?? '-'} param=${e?.param ?? '-'}`);
        return res.status(502).json({ error: 'checkout_failed' });
      }
    }
    if (e?.status === 400) return res.status(400).json({ error: 'invalid_draft', reason: e?.reason ?? 'invalid_snapshot' });
    return res.status(e?.status === 409 ? 409 : 502).json({ error: e?.status === 409 ? 'draft_changed' : 'checkout_failed' });
  }
}

/**
 * The user's stored Stripe customer in this mode, else one from an older entitlement row (stored for next time); undefined for a first-time user. Never creates one.
 * `gone` (WEB_CHECKOUT_FIXES only; empty otherwise): customers deleted in Stripe. Never returned, and never stored again from an older row.
 * WEB_CHECKOUT_FIXES (H10): an older row's customer is first checked at Stripe; one Stripe says was deleted is not stored or used, so a
 * forgotten customer stays forgotten on later checkouts too. Stripe unreachable or any other error: stored as today (the rerun is the backstop).
 */
async function knownCustomer(mode: 'live' | 'test', uid: string, entRows: any[], gone: string[] = []): Promise<string | undefined> {
  const read = async (): Promise<string | undefined> => (await sbRest(`web_app_customers?user_id=eq.${uid}&environment=eq.${mode}&select=stripe_customer_id&limit=1`))?.[0]?.stripe_customer_id;
  const stored = await read();
  if (stored) return gone.includes(stored) ? undefined : stored; // a gone one whose row could not be removed: none (the row stays; ignore-duplicates keeps it)
  if (gone.length) entRows = entRows.filter((r) => !gone.includes(r.stripe_customer_id));
  const legacy: string | undefined = (entRows.find((r) => isEntitledStatus(r.status)) ?? entRows[0])?.stripe_customer_id;
  if (!legacy) return undefined;
  if (webCheckoutFixesOn() && await deletedInStripe(legacy)) return undefined;
  await sbRest('web_app_customers?on_conflict=user_id,environment', { method: 'POST', body: { user_id: decodeURIComponent(uid), environment: mode, stripe_customer_id: legacy }, prefer: 'resolution=ignore-duplicates,return=minimal' });
  return (await read()) ?? legacy; // a lost race converges on whichever row won
}

/** H10: Stripe says this customer was deleted (a deleted customer reads back as `deleted: true`; an unknown id is resource_missing). Any other error: false. */
async function deletedInStripe(customer: string): Promise<boolean> {
  try { return (await stripeCall(`customers/${encodeURIComponent(customer)}`, null, 'GET'))?.deleted === true; }
  catch (e: any) { return isMissingCustomer(e); }
}

/** H10: Stripe says the customer does not exist (deleted in the dashboard). */
function isMissingCustomer(e: any): boolean {
  return e?.code === 'resource_missing' && (e?.param === 'customer' || /no such customer/i.test(String(e?.message ?? '')));
}

// 'declined' only when the incomplete subscription's latest payment intent is requires_payment_method; 'unknown' when Stripe could not be read.
// DEPENDS ON Stripe-Version 2024-06-20 (webAppServer.ts STRIPE_API_VERSION): from 2025-03-31 (basil) Invoice.payment_intent is gone, so
// a version bump must move this to invoice.payments or declined cards would silently count as 'processing' again (a test pins this).
async function paymentState(sub: any): Promise<'declined' | 'processing' | 'unknown'> {
  try {
    const full = await stripeCall(`subscriptions/${encodeURIComponent(sub.id)}?expand[0]=latest_invoice.payment_intent`, null, 'GET');
    const pi = full?.latest_invoice?.payment_intent;
    return typeof pi === 'object' && pi?.status === 'requires_payment_method' ? 'declined' : 'processing';
  } catch (e: any) { console.error('[web-app checkout] payment state lookup failed:', e?.message || e); return 'unknown'; }
}
