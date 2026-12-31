// GET + Bearer <supabase jwt> -> the caller's web-app subscription: { entitled, plan, tier, interval, status, subscriptionId, priceGroup }.
// plan is 'free' for a free-group account with no paid plan (entitled, tier 'bookings', no subscription), 'paid' for a paid plan, else null.
// priceGroup is what the account pays or would pay. Paying: the group of the live plan ('base' | 'legacy' | 'g10' | 'g20', from its Stripe price; see
// paidGroupOf). Not paying: 'free' for a free-group account, else 'base' (a g10 / g20 stored during the price test is over), also when the lookup fails.
// Read-only; the answer comes from web_app_entitlements for this deployment's Stripe mode.
// takeOfflineKeepsContent (always present, no extra read): would the BROWSER's take offline (POST /api/web-app/take-offline) keep the published copy and photos?
// True only with SAFE_TAKE_OFFLINE=1 or WEB_SAFE_TAKE_OFFLINE=1 (H134). The client words its confirm text from it; a client that does not know the field ignores it.
// appStore: 'active' | 'linked' | null from lib/webApp/appStoreGuard.ts; with PLAN_MATCHES_GATE=1 and GATE_ANY_SOURCE=1 a 'linked' answer follows the account kind as checkout does (H1).
import { isEntitledStatus, keyMode, paidGroupOf } from '../../lib/webApp/stripeCore.js';
import { readRowsWithPriceGroup } from '../../lib/webApp/entitlementRows.js';
import { appStoreStateOf, type AppStoreState } from '../../lib/webApp/appStoreGuard.js';
import { planMatchesGateOn } from '../../lib/webApp/entitlementGate.js';
import { ownerOfflineNotEndedOn } from '../../lib/account/ownerOffline.js';
import { needsPhone } from '../../lib/webApp/phoneGate.js';
import { savedPhoneState } from '../../lib/webApp/contactPhoneLive.js';
import { readStoredGroup } from '../../lib/webApp/priceGroup.js';
import { webTakeOfflineKeepsContent } from '../../lib/ios/removeSite.js';
import { callerFrom, webAppCheckoutOn, webAppCors, authOutage } from '../../lib/webApp/webAppServer.js';

// Free floor: a free-group account with a hosting-only ('website') paid row still gets at least the bookings tier.
const floorTier = (tier: string | null | undefined, isFreeGroup: boolean) => (isFreeGroup && tier === 'website' ? 'bookings' : tier);

export default async function handler(req: any, res: any) {
  if (webAppCors(req, res)) return;
  if (!webAppCheckoutOn()) return res.status(404).json({ error: 'not_found' });
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!mode) return res.status(500).json({ error: 'misconfigured' });
  try {
    const caller = await callerFrom(req.headers.authorization);
    if (!caller) return res.status(401).json({ error: 'unauthorized' });
    const rows: any[] = await readRowsWithPriceGroup(`user_id=eq.${encodeURIComponent(caller.id)}&environment=eq.${mode}`, 'stripe_subscription_id,tier,billing_interval,status,current_period_end,cancel_at_period_end,created_at,dup_of', '&order=created_at.desc');
    const entitled = rows.filter((r) => isEntitledStatus(r.status));
    // Prefer a recorded keeper over its duplicates. Active plans win over trialing/past-due plans;
    // otherwise retain the oldest row, with the subscription id as a deterministic tiebreak.
    const keeperIds = new Set(entitled.map((r) => r.dup_of).filter(Boolean));
    const live = [...entitled].sort((a, b) =>
      Number(b.status === 'active') - Number(a.status === 'active') ||
      Number(keeperIds.has(b.stripe_subscription_id)) - Number(keeperIds.has(a.stripe_subscription_id)) ||
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      a.stripe_subscription_id.localeCompare(b.stripe_subscription_id),
    )[0];
    const row = live ?? rows[0];
    // Read-only App Store lookup; fails open (null) so /me never breaks on it.
    let appStore: AppStoreState = null;
    try { appStore = await appStoreStateOf(caller.id, mode); } catch (e: any) { console.error('[web-app me] app store lookup failed:', e?.message || e); }
    // PLAN_MATCHES_GATE with GATE_ANY_SOURCE (H1, default off): checkout then refuses by the account kind, not by a stray shop tie, so a
    // 'linked' answer follows the kind exactly as checkout decides it (an Apple or two-site account: 'active' when a counted Apple purchase is
    // live, else 'linked'; any other account: null, checkout sells to it). Only 'linked' is re-read. A failed read keeps 'linked' (logged).
    // OWNER_OFFLINE_NOT_ENDED with GATE_ANY_SOURCE (H2, default off): an Apple or two-site account whose site its owner took offline while
    // Apple still bills it gets 'active', as checkout answers ios_subscription_active for it.
    const matchGate = planMatchesGateOn();
    const offlineNotEnded = ownerOfflineNotEndedOn();
    if (appStore === 'linked' && process.env.GATE_ANY_SOURCE === '1' && (matchGate || offlineNotEnded)) {
      try {
        const { accountKindReading } = await import('../../lib/account/kind.js');
        const k = await accountKindReading(caller.id, mode === 'live' ? 'Production' : 'Sandbox');
        const appleKind = k.kind === 'apple' || k.kind === 'mixed';
        if (appleKind && k.appleOfflineByOwner === true) appStore = 'active';
        else if (matchGate) appStore = appleKind ? (k.liveApplePurchase ? 'active' : 'linked') : null;
      } catch (e: any) { console.error('[web-app me] account kind lookup failed (appStore kept):', e?.message || e); }
    }
    // Is the account in the free group? Fails soft to no (a missing table or a Supabase problem never breaks /me).
    let freeGroup = false;
    try { freeGroup = (await readStoredGroup(caller.id)) === 'free'; } catch (e: any) { console.error('[web-app me] price group lookup failed:', e?.message || e); }
    // A free-group account (no paid row) is entitled to hosting + bookings through its group alone; a paid row always wins.
    const free = freeGroup && !live;
    const priceGroup = live ? paidGroupOf(live) : free ? 'free' : 'base';
    // Required-phone state (server truth for the client gate). Fails soft: a lookup problem never breaks /me.
    // A free-group account is always gated (publish answers 403 phone-required unconditionally), so /me must agree even with the env flag off.
    const envOn = process.env.WEB_APP_PHONE_GATE === '1' || freeGroup;
    const st = envOn ? await savedPhoneState(caller.id) : { phone: null, contactsOk: true }; // flag off and not free: no extra reads on every /me
    const flag = envOn && st.contactsOk; // contacts table unreadable (migration 032 missing): fail open, no gate
    const phone = st.phone;
    const needs = needsPhone({ flag, phone, entitlementRows: rows, free: freeGroup });
    // ACCOUNT_PLAN_V2 (default off): add the account's kind and plan source. Off: no extra read, the answer is unchanged. Fails soft.
    // WEB_APPLE_VIEW_ONLY (default off): add `viewOnly` (object for an Apple account, else null). Off: no extra read, the answer is unchanged. Fails soft: the field is then left out.
    // With both on, the plan is read once and serves both.
    const planOn = process.env.ACCOUNT_PLAN_V2 === '1';
    const viewOn = process.env.WEB_APPLE_VIEW_ONLY === '1';
    let v2: { kind: string; source: string | null } | null = null;
    let viewOnly: { viewOnly: unknown } | null = null;
    if (planOn || viewOn) {
      const env = mode === 'live' ? 'Production' : 'Sandbox';
      let plan: any = null;
      try {
        const { accountPlan } = await import('../../lib/account/plan.js');
        plan = await accountPlan(caller.id, env);
      } catch (e: any) { console.error(planOn ? '[web-app me] account plan lookup failed:' : '[web-app me] view-only lookup failed:', e?.message || e); }
      if (plan && planOn) v2 = { kind: plan.kind, source: plan.source };
      if (plan && viewOn) {
        try {
          const { viewOnlyFromPlan } = await import('../../lib/account/webViewOnly.js');
          viewOnly = { viewOnly: await viewOnlyFromPlan(plan, caller.id, env) };
        } catch (e: any) { console.error('[web-app me] view-only lookup failed:', e?.message || e); }
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ priceGroup, phone, needsPhone: needs, phoneGate: flag, appStore, entitled: !!live || free, plan: free ? 'free' : live ? 'paid' : null, tier: free ? 'bookings' : floorTier(row?.tier, freeGroup && !!live) ?? null, interval: free ? null : row?.billing_interval ?? null, status: free ? 'active' : row?.status ?? null, subscriptionId: free ? null : row?.stripe_subscription_id ?? null, cancelAtPeriodEnd: !!row?.cancel_at_period_end, currentPeriodEnd: row?.current_period_end ?? null, takeOfflineKeepsContent: webTakeOfflineKeepsContent(), ...(v2 ?? {}), ...(viewOnly ?? {}) });
  } catch (e: any) {
    if (authOutage(res, e)) return;
    console.error('[web-app me]', e.message);
    return res.status(502).json({ error: 'lookup_failed' });
  }
}
