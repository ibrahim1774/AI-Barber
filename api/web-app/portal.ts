// POST + Bearer <supabase jwt> -> { url } to the Stripe billing portal for the caller's own customer.
// Uses a portal configuration made for the web app, by the price the subscription is on: STRIPE_WEBAPP_PORTAL_CONFIG lists only the six base prices, and
// people paying an older price get their own (STRIPE_WEBAPP_PORTAL_CONFIG_LEGACY / _G10 / _G20, listing that group's six prices), so they keep it;
// when it is missing the portal fails closed (500 portal_not_configured), it never falls back to the base configuration.
import { PORTAL_CONFIG_ENV, isEntitledStatus, keyMode, paidGroupOf, portalConfigFor, tierForPriceId, type PaidGroup } from '../../lib/webApp/stripeCore.js';
import { readRowsWithPriceGroup } from '../../lib/webApp/entitlementRows.js';
import { readStoredGroup } from '../../lib/webApp/priceGroup.js';
import { callerFrom, stripeCall, webAppCheckoutOn, webAppCors, authOutage } from '../../lib/webApp/webAppServer.js';
import { returnOriginFor } from '../../lib/webApp/returnOrigin.js';

export default async function handler(req: any, res: any) {
  if (webAppCors(req, res)) return;
  if (!webAppCheckoutOn()) return res.status(404).json({ error: 'not_found' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  let caller: Awaited<ReturnType<typeof callerFrom>>;
  try { caller = await callerFrom(req.headers.authorization); } catch (e) { if (authOutage(res, e)) return; throw e; }
  if (!caller) return res.status(401).json({ error: 'unauthorized' });
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  // H102: the config answers are logged, naming the setting, never a value (the answers are unchanged).
  if (!mode) { console.error('[web-app portal] portal_not_configured: STRIPE_WEBAPP_SECRET_KEY is missing or not a Stripe secret key'); return res.status(500).json({ error: 'portal_not_configured' }); }
  try {
    const rows: Array<{ stripe_customer_id: string; stripe_subscription_id: string; status: string; price_group?: string | null }> = await readRowsWithPriceGroup(`user_id=eq.${encodeURIComponent(caller.id)}&environment=eq.${mode}`, 'stripe_customer_id,stripe_subscription_id,status', '&order=created_at.desc');
    // The customer behind the paid plan first (an old canceled subscription must not pick the customer), else the newest.
    const row = rows.find((r) => isEntitledStatus(r.status)) ?? rows[0];
    const customer = row?.stripe_customer_id;
    if (!customer) {
      // A free-group account has no Stripe customer: say so distinctly (nothing to manage or cancel).
      let free = false;
      try { free = (await readStoredGroup(caller.id)) === 'free'; } catch { /* plain no_subscription */ }
      return res.status(404).json(free ? { error: 'no_subscription', plan: 'free' } : { error: 'no_subscription' });
    }
    // The group comes from the price the subscription is ACTUALLY on (like dunning), so the portal only ever offers that group's prices. When Stripe
    // cannot be read, or the price is on no setting: the group stored with the row (none stored: legacy), never the new base prices by default.
    let subGroup: PaidGroup | null = null;
    try {
      const sub = row.stripe_subscription_id ? await stripeCall(`subscriptions/${encodeURIComponent(row.stripe_subscription_id)}`, null, 'GET') : null;
      const priceId = sub?.items?.data?.[0]?.price?.id;
      subGroup = (priceId ? tierForPriceId(priceId, process.env)?.group : null) ?? null;
    } catch (e: any) { console.error('[web-app portal] subscription lookup failed, using the stored price group:', e?.message || e); }
    const group: PaidGroup = subGroup ?? paidGroupOf(row);
    const config = portalConfigFor(group, process.env);
    if (!config) { console.error(`[web-app portal] portal_not_configured: ${PORTAL_CONFIG_ENV(group)} is not set`); return res.status(500).json({ error: 'portal_not_configured' }); }
    const s = await stripeCall('billing_portal/sessions', { customer, configuration: config, return_url: `${returnOriginFor(req)}/app/edit` }); // WEB_RETURN_ORIGIN (H129): the caller's own app host; off: APP_ORIGIN()
    return res.status(200).json({ url: s.url });
  } catch (e: any) {
    console.error('[web-app portal]', e.message);
    return res.status(502).json({ error: 'portal_failed' });
  }
}
