import { reliabilityOn, enc } from '../../lib/webApp/reliability.js';
import { dispatchJob } from '../../lib/webApp/publishJobs.js';
// Stripe webhook for the web app only (its own endpoint + secret). Upserts one row per subscription
// into web_app_entitlements. The row is built from the subscription's CURRENT state fetched from Stripe,
// never from the event body, so late or replayed events can't bring back a canceled subscription.
// Events without metadata.app = 'aibarber-app' are acknowledged and ignored.
import { WEB_APP_TAG, cleanShopName, isEntitledStatus, keyMode, planDescription, rowFromSubscription, shopFromDescription, verifyStripeSignature } from '../../lib/webApp/stripeCore.js';
import { readRawBody, sbRest, stripeCall, webAppCheckoutOn, webAppEntitlementsOn } from '../../lib/webApp/webAppServer.js';
import { alertOwner, sendMail, welcomeEmail } from '../../lib/webApp/emails.js';
import { handleDuplicates, liveDupDeps } from '../../lib/webApp/duplicates.js';
import { contactFor, liveSiteUrlFor, resetDunning, sendFailedPaymentIfDue } from '../../lib/webApp/dunning.js';
import { expireSession, forgetSession, storedSessionId } from '../../lib/webApp/checkoutSessions.js';
import { userExists } from '../../lib/webApp/userExists.js';
import { draftPath } from '../../lib/webApp/reliability.js';
import { livePlanEndDeps, onPlanEnded, onPlanResumed } from '../../lib/webApp/domainPlanEnd.js';
import { sendServerPurchase } from '../../lib/webApp/serverPurchase.js';

import { waitUntil } from '@vercel/functions';

export const config = { api: { bodyParser: false } };

const SUB_EVENTS = new Set(['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted']);

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const secret = process.env.STRIPE_WEBAPP_WEBHOOK_SECRET;
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!secret || !mode) {
    // Logged so a broken deploy is visible (Stripe only shows the failures in its dashboard). Setting names only, never a value.
    console.error(`[web-app webhook] misconfigured: ${!secret ? 'STRIPE_WEBAPP_WEBHOOK_SECRET is not set' : 'STRIPE_WEBAPP_SECRET_KEY is missing or not a Stripe secret key'}; answering 500 and nothing is stored`);
    return res.status(500).json({ error: 'misconfigured' });
  }
  let event: any;
  try {
    const raw = await readRawBody(req);
    const sigHeader = req.headers['stripe-signature'] as string;
    if (!verifyStripeSignature(raw, sigHeader, secret)) {
      // A wrong STRIPE_WEBAPP_WEBHOOK_SECRET fails every real event here. Logged without the header, the secret or the body.
      console.error(`[web-app webhook] bad_signature: Stripe-Signature header ${sigHeader ? 'present but it does not match STRIPE_WEBAPP_WEBHOOK_SECRET (wrong signing secret, an old timestamp, or not a Stripe request)' : 'missing (not a Stripe request)'}; answering 400`);
      return res.status(400).json({ error: 'bad_signature' });
    }
    event = JSON.parse(raw);
  } catch {
    return res.status(400).json({ error: 'bad_request' });
  }
  if (event.type === 'invoice.payment_failed') return handleFailedPayment(event, mode, res);
  if (process.env.STRIPE_REFUND_ALERTS === '1' && (event.type === 'charge.refunded' || event.type === 'charge.dispute.created')) return handleMoneyBackAlert(event, mode, res);
  if (!SUB_EVENTS.has(event.type)) return res.status(200).json({ ignored: true });
  // Only the mode this deployment's key belongs to (a test event can never grant access in live, or the reverse).
  if ((mode === 'live') !== !!event.livemode) return res.status(200).json({ ignored: true });
  let evSub = event.data?.object;
  if (event.type === 'checkout.session.completed') {
    // Only subscription checkouts of ours; the subscription itself is then handled like any subscription event.
    if (evSub?.mode !== 'subscription' || typeof evSub.subscription !== 'string') return res.status(200).json({ ignored: true });
    evSub = { id: evSub.subscription, metadata: evSub.metadata };
  }
  if (evSub?.metadata?.app !== 'aibarber-app' || typeof evSub.id !== 'string') return res.status(200).json({ ignored: true });
  try {
    let sub: any;
    try { sub = await stripeCall(`subscriptions/${encodeURIComponent(evSub.id)}`, null, 'GET'); }
    catch (e: any) {
      // Unknown to Stripe: nothing to store. Any other failure (outage, timeout) must NOT be read as "ended":
      // answer 500 so Stripe retries the event later.
      if (e?.status === 404) return res.status(200).json({ ignored: true });
      throw e;
    }
    const row = rowFromSubscription(sub, mode === 'live', process.env, sub.status === 'canceled');
    if (!row) return res.status(200).json({ ignored: true });
    // H102: a tagged plan on a price this server does not know is stored as invalid_price (not a plan: the customer is charged but every
    // gate treats them as not paying). Always logged (ids only, never a setting value). INVALID_PRICE_ALERT (=== '1', default off): the owner
    // is alerted once, when a plan Stripe still charges (active, trialing, past_due) BECOMES invalid_price (one read of the stored status first; a failed read alerts anyway). NEVER changes
    // the response. Off: no read, no alert.
    let alertInvalidPrice = false;
    if (row.status === 'invalid_price') {
      console.error(`[web-app webhook] invalid_price: subscription ${row.stripe_subscription_id} (Stripe status ${String(sub.status)}, price ${String(sub.items?.data?.[0]?.price?.id ?? '(none)')}) is on no STRIPE_WEBAPP_PRICE_* setting of this ${mode} deployment; stored as not paying`);
      if (process.env.INVALID_PRICE_ALERT === '1' && isEntitledStatus(String(sub.status))) {
        try { alertInvalidPrice = (await sbRest(`web_app_entitlements?stripe_subscription_id=eq.${enc(row.stripe_subscription_id)}&select=status&limit=1`))?.[0]?.status !== 'invalid_price'; }
        catch { alertInvalidPrice = true; }
      }
    }
    // Flag on: a null slug is left out of the upsert so a binding already stored on the row is never erased.
    const upsertBody: Record<string, unknown> = { ...row, updated_at: new Date().toISOString() };
    if (webAppEntitlementsOn() && upsertBody.site_slug == null) delete upsertBody.site_slug;
    await sbRest('web_app_entitlements?on_conflict=stripe_subscription_id', { method: 'POST', body: upsertBody, prefer: 'resolution=merge-duplicates,return=minimal' });
    if (alertInvalidPrice) {
      const alert = alertOwner('Prime Barber web: a paid plan is on a price this server does not know', [
        `subscription: ${row.stripe_subscription_id}`,
        `customer: ${row.stripe_customer_id}`,
        `account (user id): ${row.user_id ?? '(none on the subscription)'}`,
        `Stripe status: ${String(sub.status)}`,
        `price: ${String(sub.items?.data?.[0]?.price?.id ?? '(none)')}`,
        `Stripe mode: ${mode}`,
        'This price is not one of the STRIPE_WEBAPP_PRICE_* settings of this deployment, so the plan is stored as invalid_price: the customer is charged, but publishing, Bookings and Store treat them as not paying.',
        'Check the price settings for this mode in Vercel and the prices the Stripe customer portal offers. Nothing was cancelled or refunded and the customer was not emailed.',
      ]).catch((e: any) => console.error('[web-app webhook invalid_price alert]', e?.message || e));
      try { waitUntil(alert); } catch { /* not on Vercel */ }
      await withTimeout(alert, INVALID_PRICE_ALERT_TIMEOUT_MS, undefined);
    }
    // The customer now exists (Checkout created it on payment): remember it for this user and mode, and tag it.
    if (row.user_id && row.status !== 'invalid_price') {
      await recordCustomer(row.user_id, row.stripe_customer_id, mode, event.type !== 'customer.subscription.deleted');
      if (isEntitledStatus(row.status)) {
        await syncDescription(sub, row.tier, row.user_id, mode);
        // Paid: the stored open session (a second tab) must not stay payable. Best effort.
        const open = await storedSessionId(row.user_id, mode);
        if (open) { await expireSession(open); await forgetSession(row.user_id, mode); }
      }
    }
    if (reliabilityOn() && row.user_id && isEntitledStatus(row.status) && typeof sub.metadata?.intent_id === 'string') {
      const jobs = await sbRest(`web_app_publish_intents?id=eq.${enc(sub.metadata.intent_id)}&user_id=eq.${enc(row.user_id)}&environment=eq.${mode}&status=in.(awaiting_payment,queued,failed)`, {
        method: 'PATCH', body: { stripe_subscription_id: sub.id, status: 'queued' }, prefer: 'return=representation',
      });
      if (jobs?.length) dispatchJob(jobs[0].id);
      else {
        // The paid session's own submission was superseded by a newer one (e.g. a newer checkout failed): the newest
        // submission is the one that publishes. Its payment is rechecked against Stripe before anything deploys.
        const d = (await sbRest(`web_app_drafts?user_id=eq.${enc(row.user_id)}&environment=eq.${mode}&select=latest_intent_id&limit=1`))?.[0];
        if (d?.latest_intent_id && d.latest_intent_id !== sub.metadata.intent_id) {
          const latest = await sbRest(`web_app_publish_intents?id=eq.${enc(d.latest_intent_id)}&user_id=eq.${enc(row.user_id)}&environment=eq.${mode}&status=in.(awaiting_payment,failed)`, {
            method: 'PATCH', body: { stripe_subscription_id: sub.id, status: 'queued' }, prefer: 'return=representation',
          });
          if (latest?.length) {
            // The newest request's own Checkout page must not stay payable now that a hosting plan is paid.
            const open = latest[0].stripe_session_id;
            if (typeof open === 'string') await stripeCall(`checkout/sessions/${encodeURIComponent(open)}/expire`, {}, 'POST').catch((e: any) => console.error('[web-app webhook expire newest]', e?.message || e));
            dispatchJob(latest[0].id);
          }
        }
      }
    }
    if (row.status === 'active' || row.status === 'trialing') await resetDunning(row.stripe_subscription_id);
    // Welcome email: once per subscription. The claim (welcome_sent_at is null -> now) is atomic, so two
    // deliveries can't both send; a failed send releases the claim and 500s so Stripe retries.
    if (row.status === 'active' || row.status === 'trialing') {
      const claimed = await sbRest(`web_app_entitlements?stripe_subscription_id=eq.${encodeURIComponent(row.stripe_subscription_id)}&welcome_sent_at=is.null`, { method: 'PATCH', body: { welcome_sent_at: new Date().toISOString() }, prefer: 'return=representation' });
      if (claimed?.length) {
        // The sale for Meta / TikTok (server side, deduped with the browser's Purchase by the subscription id). This
        // claim fires once per subscription, so it is the "first paid" moment. Best effort: NEVER changes the response.
        const purchase = (async () => {
          const who = await contactFor(row.user_id, row.stripe_customer_id).catch(() => ({ email: null as string | null }));
          await sendServerPurchase(sub, { email: who.email ?? null, userId: row.user_id ?? null }, { live: mode === 'live' });
        })().catch((e: any) => console.error('[web-app webhook purchase]', e?.message || e));
        try { waitUntil(purchase); } catch { /* not on Vercel */ }
        try {
          const { email: to, firstName } = await contactFor(row.user_id, row.stripe_customer_id);
          if (to) await sendMail(to, welcomeEmail({ email: to, firstName, siteUrl: await liveSiteUrlFor(row.site_slug, row.user_id, row.environment), tier: row.tier }));
        } catch (e: any) {
          // Best effort: release the claim so a later event retries, but never fail the webhook over an email
          // (Stripe would retry for days and could disable the endpoint, stopping entitlement updates).
          console.error('[web-app webhook welcome email]', e?.message || e);
          await sbRest(`web_app_entitlements?stripe_subscription_id=eq.${encodeURIComponent(row.stripe_subscription_id)}`, { method: 'PATCH', body: { welcome_sent_at: null } }).catch(() => {});
        }
        await withTimeout(purchase, PURCHASE_STEP_TIMEOUT_MS, undefined);
      }
    }
    // Safety net for "paid twice" (fast path; the lapse cron is the backstop). NEVER changes the response: an
    // alert/refund problem must not make Stripe retry for days and disable this endpoint.
    if (webAppCheckoutOn() && row.user_id && isEntitledStatus(row.status)) {
      try { await handleDuplicates(row.user_id, liveDupDeps(mode)); }
      catch (e: any) { console.error('[web-app webhook dup check]', e?.message || e); }
    }
    // GUARD_CARD_FIRST (c): a card Checkout paid while an App Store plan is active (opened before the Apple purchase was tied) alerts the owner.
    // Nothing is refunded or cancelled; the overlap sweep tells the customer. Best effort and capped: NEVER changes the response. Off: not loaded.
    const paidBy = row.user_id;
    if (process.env.GUARD_CARD_FIRST === '1' && event.type === 'checkout.session.completed' && paidBy && isEntitledStatus(row.status)) {
      const step = (async () => {
        const { alertCardPaidWhileApple } = await import('../../lib/account/cardFirst.js');
        await alertCardPaidWhileApple({ userId: paidBy, subscriptionId: row.stripe_subscription_id, tier: row.tier, mode });
      })().catch((e: any) => console.error('[web-app webhook card-first]', e?.message || e));
      try { waitUntil(step); } catch { /* not on Vercel */ }
      await withTimeout(step, CARD_FIRST_STEP_TIMEOUT_MS, undefined);
    }
    // WEB_DOWNGRADE_STRIP_LINKS (H7): a plan that no longer covers Bookings or Store (a portal switch down, or a higher plan ending) must not
    // leave Book / Shop buttons on the live site. Decided from state (the best plan the account pays for in this mode, the stored copy), so
    // any event of the account may start it; an entitled Store plan covers both and never does. Runs on after the answer (waitUntil); NEVER changes the
    // response. Off: not loaded, nothing read.
    const linkUser = row.user_id;
    if (process.env.WEB_DOWNGRADE_STRIP_LINKS === '1' && linkUser && !(isEntitledStatus(row.status) && row.tier === 'store')) {
      const step = (async () => {
        const { liveLinkStripDeps, stripLinksForPlan } = await import('../../lib/webApp/downgradeLinks.js');
        await stripLinksForPlan(linkUser, await liveLinkStripDeps(mode));
      })().catch((e: any) => console.error('[web-app webhook links]', e?.message || e));
      try { waitUntil(step); } catch { /* not on Vercel */ }
      await withTimeout(step, LINK_STRIP_STEP_TIMEOUT_MS, undefined);
    }
    // The plan's effect on the site's custom domain. Best effort: NEVER changes the response.
    try {
      const domainStep = (async () => {
      const slug = row.site_slug ?? (await withTimeout(storedSlug(row.stripe_subscription_id, row.user_id ?? null, mode), SLUG_LOOKUP_TIMEOUT_MS, null));
      if (slug) {
        if (event.type === 'customer.subscription.deleted' && !isEntitledStatus(row.status)) {
          await onPlanEnded(slug, row.user_id ?? null, await livePlanEndDeps(mode), { excludeSub: row.stripe_subscription_id, customerId: row.stripe_customer_id });
        } else if (isEntitledStatus(row.status)) {
          await onPlanResumed(slug, await livePlanEndDeps(mode));
        }
      }
      })().catch((e: any) => console.error('[web-app webhook domain renewal]', e?.message || e));
      // Keep the function alive until the step really finishes (a frozen half-run could end a paying customer's
      // domain late), but answer Stripe after at most DOMAIN_STEP_TIMEOUT_MS either way.
      waitUntil(domainStep);
      await withTimeout(domainStep, DOMAIN_STEP_TIMEOUT_MS, undefined);
    } catch (e: any) { console.error('[web-app webhook domain renewal]', e?.message || e); }
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    console.error('[web-app webhook]', e.message);
    return res.status(500).json({ error: 'store_failed' }); // Stripe retries
  }
}

/** A hung database must never hang the webhook: give up on the slug lookup after this long (the domain sweep is the backstop). */
const SLUG_LOOKUP_TIMEOUT_MS = 3_000;
/** The whole domain-renewal step is capped too, so the webhook always answers Stripe in time. */
const DOMAIN_STEP_TIMEOUT_MS = 8_000;
/** The server-side Purchase never holds the webhook longer than this (its own HTTP calls are capped at 5 s). */
const PURCHASE_STEP_TIMEOUT_MS = 6_000;
/** The GUARD_CARD_FIRST owner alert (a few reads and one mail) never holds the webhook longer than this. */
const CARD_FIRST_STEP_TIMEOUT_MS = 5_000;
/** The INVALID_PRICE_ALERT owner mail never holds the webhook longer than this. */
const INVALID_PRICE_ALERT_TIMEOUT_MS = 5_000;
/** The WEB_DOWNGRADE_STRIP_LINKS step holds the answer at most this long; a redeploy (minutes) finishes under waitUntil. */
const LINK_STRIP_STEP_TIMEOUT_MS = 3_000;
function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(fallback); });
  });
}

/** The site this plan belongs to when the Stripe metadata has none: the slug stored on its entitlement row, else the user's site in this mode. */
async function storedSlug(subId: string, userId: string | null, mode: 'live' | 'test'): Promise<string | null> {
  const stored = (await sbRest(`web_app_entitlements?stripe_subscription_id=eq.${enc(subId)}&select=site_slug&limit=1`))?.[0]?.site_slug;
  if (typeof stored === 'string' && stored) return stored;
  if (!userId) return null;
  const site = (await sbRest(`web_app_sites?user_id=eq.${enc(userId)}&environment=eq.${mode}&select=slug&limit=1`))?.[0]?.slug;
  return typeof site === 'string' && site ? site : null;
}

/** A failed renewal: email the owner at once, then (via the cron) every 2 days while it stays past_due. Our subscriptions only. */
async function handleFailedPayment(event: any, mode: 'live' | 'test', res: any) {
  if ((mode === 'live') !== !!event.livemode) return res.status(200).json({ ignored: true });
  const inv = event.data?.object;
  const subId = inv?.subscription;
  if (typeof subId !== 'string') return res.status(200).json({ ignored: true });
  try {
    const sub = await stripeCall(`subscriptions/${encodeURIComponent(subId)}`, null, 'GET');
    if (sub?.metadata?.app !== 'aibarber-app') return res.status(200).json({ ignored: true });
    await sendFailedPaymentIfDue(subId, mode, typeof inv?.hosted_invoice_url === 'string' ? inv.hosted_invoice_url : null);
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    // Best effort, like the welcome email: an email problem must not make Stripe retry and disable this endpoint.
    console.error('[web-app webhook payment_failed]', e.message);
    return res.status(200).json({ ok: false, emailed: false });
  }
}

/** Idempotent: first customer per (user, mode) wins; later ones (a duplicate payment) keep their entitlement rows only. Throws on a DB error so Stripe retries. */
async function recordCustomer(userId: string, customerId: string, mode: 'live' | 'test', tag: boolean) {
  // A deleted account must not get a new web_app_customers row (a payment completing after the delete would otherwise recreate one).
  if (!(await userExists(userId))) return;
  await sbRest('web_app_customers?on_conflict=user_id,environment', { method: 'POST', body: { user_id: userId, environment: mode, stripe_customer_id: customerId }, prefer: 'resolution=ignore-duplicates,return=minimal' });
  if (!tag) return;
  // Checkout never copies metadata onto the customer it creates. Best effort, never fails the webhook.
  await stripeCall(`customers/${encodeURIComponent(customerId)}`, { 'metadata[app]': WEB_APP_TAG, 'metadata[user_id]': userId }, 'POST', { idempotencyKey: `aibarber-app:cust-meta:${userId}:${customerId}` })
    .catch((e: any) => console.error('[web-app webhook customer metadata]', e?.message || e));
}

/** Keep the subscription description (invoices, receipts, portal) equal to the CURRENT plan's text; a plan switch rewrites it. Best effort. */
async function syncDescription(sub: any, tier: any, userId: string, mode: 'live' | 'test') {
  try {
    let shop: unknown = (await sbRest(`${draftPath(userId, mode)}&select=shop:site_data->>shopName&limit=1`))?.[0]?.shop;
    if (cleanShopName(shop) === 'your shop') shop = shopFromDescription(sub.description); // never overwrite a real name with the fallback
    const want = planDescription(tier, shop);
    if (sub.description === want) return;
    await stripeCall(`subscriptions/${encodeURIComponent(sub.id)}`, { description: want }, 'POST');
  } catch (e: any) { console.error('[web-app webhook description]', e?.message || e); }
}

/**
 * Behind STRIPE_REFUND_ALERTS: a refund or a dispute on one of OUR web-app plans only alerts the owner. No customer email, no cancel.
 * DEPLOY NOTE: the Stripe webhook endpoint for this app must be subscribed to `charge.refunded` and `charge.dispute.created`.
 * Only charges of web-app plans alert: the charge must carry an invoice whose subscription has metadata.app = 'aibarber-app' (the same
 * marker the subscription events above use). Booking, store and Connect charges have no such invoice and are ignored (Connect events are dropped before any Stripe call).
 * Stripe redelivers events, and there is no processed-events store (no migration this wave), so a redelivery can repeat an alert.
 * Always 200: a failed alert is logged and must not make Stripe retry (and eventually disable) this endpoint.
 */
const MONEY_BACK_GET_TIMEOUT_MS = 8000;
/** A Stripe GET (pinned API version, see stripeCall) that gives up after 8 s; a timeout is an error like any other. */
async function stripeGetTimed(path: string): Promise<any> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      stripeCall(path, null, 'GET'),
      new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`stripe GET ${path.split('/')[0]} timed out`)), MONEY_BACK_GET_TIMEOUT_MS); }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}

async function handleMoneyBackAlert(event: any, mode: 'live' | 'test', res: any) {
  if ((mode === 'live') !== !!event.livemode) return res.status(200).json({ ignored: true });
  // Connect events (a connected account's own charges: bookings, store) are never ours and cost no Stripe call.
  if (event.account) return res.status(200).json({ ignored: true });
  const o = event.data?.object ?? {};
  const isDispute = event.type === 'charge.dispute.created';
  const chId = isDispute ? (typeof o.charge === 'string' ? o.charge : o.charge?.id) : o.id;
  if (typeof chId !== 'string') return res.status(200).json({ ignored: true });
  // The event body is not trusted for the invoice (the endpoint's API version may not carry it): the charge is always fetched.
  let ours: boolean | null = null; let subId: string | null = null; let charge: any = null; let invoiceId: string | null = null;
  try {
    charge = await stripeGetTimed(`charges/${encodeURIComponent(chId)}`);
    invoiceId = typeof charge?.invoice === 'string' ? charge.invoice : charge?.invoice?.id ?? null;
    if (!invoiceId) return res.status(200).json({ ignored: true });
    const inv = await stripeGetTimed(`invoices/${encodeURIComponent(invoiceId)}`);
    subId = typeof inv?.subscription === 'string' ? inv.subscription : inv?.subscription?.id ?? null;
    const app = inv?.subscription_details?.metadata?.app;
    if (app !== undefined) ours = app === 'aibarber-app';
    else if (subId) ours = (await stripeGetTimed(`subscriptions/${encodeURIComponent(subId)}`))?.metadata?.app === 'aibarber-app';
    else ours = false;
  } catch (e: any) { console.error('[web-app webhook refund/dispute] plan lookup failed; alerting anyway:', e?.message || e); }
  if (ours === false) return res.status(200).json({ ignored: true });
  const cents = isDispute ? o.amount : charge?.amount_refunded ?? o.amount_refunded ?? o.amount;
  const cust = charge?.customer ?? o.customer;
  const customer = typeof cust === 'string' ? cust : cust?.id;
  const lines = [
    `customer: ${customer ?? '(none on the event)'}`,
    `amount: ${typeof cents === 'number' ? `${(cents / 100).toFixed(2)} ${String(o.currency ?? charge?.currency ?? '').toUpperCase()}`.trim() : '(unknown)'}`,
    `subscription: ${subId ?? '(none)'}`,
    `invoice: ${invoiceId ?? '(none)'}`,
    `${isDispute ? 'dispute' : 'charge'}: ${o.id}${isDispute && o.reason ? `, reason ${o.reason}` : ''}${isDispute ? ` (charge ${chId})` : ''}`,
    ...(ours === null ? ['(Stripe could not be asked whether this is a website plan; check it.)'] : []),
    'Nothing was cancelled and the customer was not emailed.',
  ];
  try {
    await alertOwner(isDispute ? 'Prime Barber web: a payment was disputed' : 'Prime Barber web: a payment was refunded', lines);
  } catch (e: any) {
    console.error('[web-app webhook refund/dispute alert]', e?.message || e);
    return res.status(200).json({ alerted: false, error: 'alert-failed' });
  }
  return res.status(200).json({ alerted: true });
}
