// Web app (Stripe) subscriptions seen by the tier gates, as if they were iOS purchases.
//
// A web subscriber has no ios_purchases row and must never get one (the iOS sweep and lapse
// would ask Apple about it and take the site down). Instead, when WEB_APP_ENTITLEMENTS=1 and a
// shop has no iOS link (ab_shops.ios_otid null), the gates read the owner's web_app_entitlements
// row and see it through a synthesized, in-memory PurchaseRow. Flag off, or a shop with an iOS
// link: exactly the iOS lookup, nothing else is consulted, unless GATE_ANY_SOURCE or
// GATE_BEST_SOURCE is on (see gateRow).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PurchaseRow } from '../ios/purchases.js';
import { isEntitledStatus, keyMode, type EntitlementRow, type Interval, type Tier } from './stripeCore.js';
import { freeEntitlementOf } from './priceGroup.js';
import { purchaseLive } from '../ios/lapse.js';
import { tierOf } from '../ios/tiers.js';
import { webSitesByEnvOn } from './sitesByEnv.js';

export const webAppEntitlementsOn = (): boolean => process.env.WEB_APP_ENTITLEMENTS === '1';

/**
 * PLAN_MATCHES_GATE=1 (H1, default off): the plan answer (GET and POST /api/shop/plan) and the `appStore` field of /api/web-app/me follow the
 * rules the gates and checkout use under GATE_ANY_SOURCE=1, for a shop tied to an Apple purchase that is not live. It changes nothing while
 * GATE_ANY_SOURCE is off.
 */
export const planMatchesGateOn = (): boolean => process.env.PLAN_MATCHES_GATE === '1';

/** The iOS product id whose tier/entitlements match (lib/ios/tiers.ts). `website` is `hosting` there. */
export function webProductId(tier: Tier, interval: Interval): string {
  return `com.ibrahim1774.aibarber.${tier === 'website' ? 'hosting' : tier}.${interval === 'year' ? 'yearly' : 'monthly'}`;
}

export type WebEntitlementRecord = EntitlementRow & { updated_at: string };

/**
 * The gate row for a web entitlement. `site` is the bound web_app_sites row (or null). Not entitled
 * (canceled, unpaid, invalid_price ...) or the site taken down: taken_down_at is set, which closes
 * every gate. site_slug and published_at stay null so the purchaseLive expiry check backs up a late webhook.
 */
export function synthPurchaseRow(e: WebEntitlementRecord, site: { taken_down_at: string | null } | null): PurchaseRow {
  const down = !isEntitledStatus(e.status) || !!site?.taken_down_at;
  return {
    original_transaction_id: `web:${e.stripe_subscription_id}`,
    product_id: webProductId(e.tier, e.billing_interval),
    environment: e.environment === 'live' ? 'Production' : 'Sandbox',
    site_slug: null,
    user_id: e.user_id,
    expires_at: e.current_period_end,
    revoked_at: null,
    last_notification: null,
    published_at: null,
    taken_down_at: down ? (site?.taken_down_at ?? e.updated_at) : null,
    lapse_checked_at: null,
  };
}

const ts = (s: string | null | undefined) => Date.parse(s ?? '') || 0;

/** Newest entitled row of this Stripe mode, else the newest row of it. */
export function pickWebRow(rows: WebEntitlementRecord[], mode: 'live' | 'test' | null): WebEntitlementRecord | null {
  if (!mode) return null;
  const mine = rows.filter((r) => r.environment === mode).sort((a, b) => ts(b.updated_at) - ts(a.updated_at));
  return mine.find((r) => isEntitledStatus(r.status)) ?? mine[0] ?? null;
}

/** The synthesized gate row of a user's web subscription, or null. Throws on a lookup error. */
export async function fetchWebEntitlementOf(db: SupabaseClient, userId: string): Promise<PurchaseRow | null> {
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!mode) return null;
  const { data, error } = await db.from('web_app_entitlements').select('*').eq('user_id', userId).eq('environment', mode);
  if (error) throw new Error(`web_app_entitlements lookup failed: ${error.message}`);
  let row = pickWebRow((data ?? []) as WebEntitlementRecord[], mode);
  // Free-group account (stored group 'free', no paid entitled row): the in-memory free entitlement (hosting + bookings), never stored.
  // Also read it for a hosting-only ('website') paid row: the free floor lifts it to 'bookings'.
  if (!row || !isEntitledStatus(row.status) || row.tier === 'website') {
    const { data: g, error: ge } = await db.from('web_app_price_groups').select('price_group').eq('user_id', userId).maybeSingle();
    // A missing table (migration 034 not applied) reads as no group; any other failure throws so a gate never guesses.
    if (ge && !/does not exist|not find the table|PGRST205|42P01/i.test(`${ge.code ?? ''} ${ge.message ?? ''}`)) throw new Error(`web_app_price_groups lookup failed: ${ge.message}`);
    if ((g as { price_group?: string } | null)?.price_group === 'free') {
      if (!row || !isEntitledStatus(row.status)) row = { ...freeEntitlementOf(userId, mode), updated_at: new Date().toISOString() };
      else row = { ...row, tier: 'bookings' }; // paid row wins for everything else (id, status, period); only the tier is floored
    }
  }
  if (!row) return null;
  // H125, WEB_SITES_BY_ENV=1: this mode's site only (a Free account's 'free:<uid>' names a row in each environment). Off: as before.
  let siteQ = db.from('web_app_sites').select('taken_down_at').eq('stripe_subscription_id', row.stripe_subscription_id);
  if (webSitesByEnvOn()) siteQ = siteQ.eq('environment', mode);
  const { data: site, error: e2 } = await siteQ.order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (e2) throw new Error(`web_app_sites lookup failed: ${e2.message}`);
  return synthPurchaseRow(row, (site as { taken_down_at: string | null } | null) ?? null);
}

/** Website < Bookings < Store. Only called on live rows, whose product is always one of the three tiers. */
const TIER_RANK: Record<string, number> = { website: 0, bookings: 1, store: 2 };
const tierRank = (row: unknown): number => TIER_RANK[tierOf((row as { product_id?: string | null } | null)?.product_id) ?? ''] ?? -1;

/**
 * The purchase row behind a shop's gates. A shop with an iOS link uses iOS (with GATE_ANY_SOURCE or
 * GATE_BEST_SOURCE, the owner's web plan can win; see below). Without one, and only with the flag on,
 * the owner's web subscription. Every switch off: exactly the old lookup.
 */
export async function gateRow<R>(
  repo: { purchase(otid: string): Promise<R | null>; webEntitlementOf?(userId: string): Promise<R | null> },
  shop: { ios_otid: string | null; owner_id: string },
): Promise<R | null> {
  if (shop.ios_otid) {
    const ios = await repo.purchase(shop.ios_otid);
    // GATE_ANY_SOURCE (default off): a linked purchase that is not live no longer hides a live web plan (Stripe, or Free). Off: the line above only.
    if (process.env.GATE_ANY_SOURCE === '1' && !purchaseLive(ios as never) && webAppEntitlementsOn() && repo.webEntitlementOf) {
      try {
        const web = await repo.webEntitlementOf(shop.owner_id);
        if (web && purchaseLive(web as never)) return web;
      } catch (e: any) {
        console.error('[gateRow] web plan lookup failed, keeping the linked purchase (gate stays as it was):', e?.message || e);
      }
    }
    // GATE_BEST_SOURCE (default off): a live linked purchase no longer hides a live web plan (Stripe, or Free) of a HIGHER tier.
    // A tie, a web plan that is not live, or a failed read keeps the linked purchase. A linked Store purchase cannot be beaten, so nothing is read.
    if (process.env.GATE_BEST_SOURCE === '1' && purchaseLive(ios as never) && tierOf((ios as { product_id?: string | null }).product_id) !== 'store' && webAppEntitlementsOn() && repo.webEntitlementOf) {
      try {
        const web = await repo.webEntitlementOf(shop.owner_id);
        if (web && purchaseLive(web as never) && tierRank(web) > tierRank(ios)) return web;
      } catch (e: any) {
        console.error('[gateRow] web plan lookup failed, keeping the linked purchase (best plan check skipped):', e?.message || e);
      }
    }
    return ios;
  }
  if (!webAppEntitlementsOn() || !repo.webEntitlementOf) return null;
  return repo.webEntitlementOf(shop.owner_id);
}
