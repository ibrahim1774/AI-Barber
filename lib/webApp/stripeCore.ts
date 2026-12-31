// Pure helpers for the web app's Stripe subscriptions (www.aibarber.org/app). Nothing here touches
// the existing checkout or webhook; every object we create is tagged metadata.app = 'aibarber-app'.
import crypto from 'crypto';

export const WEB_APP_TAG = 'aibarber-app';
export const TIERS = ['website', 'bookings', 'store'] as const;
export const INTERVALS = ['month', 'year'] as const;
export type Tier = (typeof TIERS)[number];
export type Interval = (typeof INTERVALS)[number];

// The standard web plan prices in cents (the iOS app keeps its own App Store prices). Yearly = twelve months less 20%, rounded down to a whole dollar.
export const PRICES: Record<Tier, Record<Interval, number>> = {
  website: { month: 1000, year: 9600 },
  bookings: { month: 1900, year: 18200 },
  store: { month: 2900, year: 27800 },
};

/**
 * Which set of prices a plan is on.
 * - 'base': the standard prices, the only ones a new checkout is made at.
 * - 'legacy': the standard prices before 2027; 'g10' / 'g20': the finished price test (/10 and /20). Kept only so people already paying them are
 *   still recognised as paying and keep their price. Nobody new is priced from them.
 * - 'free' (primebarber.org/free-site) is a group only for assignment/entitlement: it has no prices of its own and behaves as base everywhere money is involved.
 */
export const PRICE_GROUPS = ['base', 'legacy', 'g10', 'g20', 'free'] as const;
export type PriceGroup = (typeof PRICE_GROUPS)[number];
/** A group a Stripe price can be in. */
export type PaidGroup = Exclude<PriceGroup, 'free'>;
export function isPriceGroup(v: unknown): v is PriceGroup { return typeof v === 'string' && (PRICE_GROUPS as readonly string[]).includes(v); }

/** Prices in cents per group: what each group's Stripe price ids charge. */
export const PRICE_CENTS: Record<PriceGroup, Record<Tier, Record<Interval, number>>> = {
  base: PRICES,
  free: PRICES,
  legacy: { website: { month: 1999, year: 19199 }, bookings: { month: 2999, year: 28799 }, store: { month: 3999, year: 37999 } },
  g10: { website: { month: 1000, year: 9600 }, bookings: { month: 2000, year: 19200 }, store: { month: 4000, year: 38400 } },
  g20: { website: { month: 2000, year: 19200 }, bookings: { month: 3000, year: 28800 }, store: { month: 4000, year: 38400 } },
};

/** Env var holding a price id. base keeps its original names; legacy / g10 / g20 add the group: STRIPE_WEBAPP_PRICE_LEGACY_WEBSITE_MONTH. */
export const PRICE_ENV = (tier: Tier, interval: Interval, group: PriceGroup = 'base') =>
  `STRIPE_WEBAPP_PRICE_${group === 'base' || group === 'free' ? '' : group.toUpperCase() + '_'}${tier.toUpperCase()}_${interval.toUpperCase()}`;
/** Env var holding a group's billing portal configuration id (base keeps STRIPE_WEBAPP_PORTAL_CONFIG). */
export const PORTAL_CONFIG_ENV = (group: PriceGroup): string => (group === 'base' || group === 'free' ? 'STRIPE_WEBAPP_PORTAL_CONFIG' : `STRIPE_WEBAPP_PORTAL_CONFIG_${group.toUpperCase()}`);

export function isTier(v: unknown): v is Tier { return typeof v === 'string' && (TIERS as readonly string[]).includes(v); }
export function isInterval(v: unknown): v is Interval { return typeof v === 'string' && (INTERVALS as readonly string[]).includes(v); }

export function priceIdFor(tier: Tier, interval: Interval, env: Record<string, string | undefined>, group: PriceGroup = 'base'): string | null {
  return env[PRICE_ENV(tier, interval, group)] || null;
}

/** True when ALL six of a group's price ids and its portal configuration are set (for the current Stripe mode's env). Base and free: always true (checkout names a missing base setting itself). */
export function groupConfigured(group: PriceGroup, env: Record<string, string | undefined>): boolean {
  if (group === 'base' || group === 'free') return true;
  return TIERS.every((t) => INTERVALS.every((i) => !!priceIdFor(t, i, env, group))) && !!portalConfigFor(group, env);
}

/** The billing portal configuration for a group; null when unset (callers fail closed for legacy / g10 / g20; free reads the base configuration). */
export function portalConfigFor(group: PriceGroup, env: Record<string, string | undefined>): string | null {
  return env[PORTAL_CONFIG_ENV(group)] || null;
}

/**
 * The order price ids are looked up in. Every id must sit in one group only, but while the base settings are being moved to the new prices the same
 * id is in both LEGACY and base for a while. The older group wins and base is last, because an id that was ever an older price still charges that
 * older price: its payer keeps the right amount and portal configuration, and is never read as paying the new price.
 */
const LOOKUP_GROUPS = ['legacy', 'g10', 'g20', 'base'] as const satisfies readonly PaidGroup[];

/** Which tier / interval / group a Stripe price id belongs to, across every group. An empty env var never matches. */
export function tierForPriceId(priceId: string, env: Record<string, string | undefined>): { tier: Tier; interval: Interval; group: PaidGroup } | null {
  if (!priceId) return null;
  for (const group of LOOKUP_GROUPS) for (const tier of TIERS) for (const interval of INTERVALS) if (priceIdFor(tier, interval, env, group) === priceId) return { tier, interval, group };
  return null;
}

/** Settings that hold the same price id, by name only (never the id), winner first. Empty when every id is in one place, as it should be. */
export function priceIdClashes(env: Record<string, string | undefined>): string[][] {
  const names = new Map<string, string[]>();
  for (const group of LOOKUP_GROUPS) for (const tier of TIERS) for (const interval of INTERVALS) {
    const id = priceIdFor(tier, interval, env, group);
    if (id) names.set(id, [...(names.get(id) ?? []), PRICE_ENV(tier, interval, group)]);
  }
  return [...names.values()].filter((n) => n.length > 1);
}

/**
 * The group of a paid web_app_entitlements row, for a reader that has no Stripe price id. The column is written from the price id each time the
 * row is stored. No value = stored before base rows wrote one, when the standard prices were today's 'legacy' ones, so it is 'legacy': no backfill needed.
 */
export function paidGroupOf(row: { price_group?: unknown } | null | undefined): PaidGroup {
  const g = row?.price_group;
  return isPriceGroup(g) && g !== 'free' ? g : 'legacy';
}

/** A subscription counts as paid while Stripe says active, trialing or past_due (retries still running). */
export const isEntitledStatus = (s: string) => s === 'active' || s === 'trialing' || s === 'past_due';

export function verifyStripeSignature(raw: string, header: string | undefined, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.split('='));
  const t = parts.find((p) => p[0] === 't')?.[1];
  const v1s = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  const ts = parseInt(t ?? '', 10);
  if (!t || v1s.length === 0 || !Number.isFinite(ts) || Math.abs(nowSec - ts) > toleranceSec) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(`${t}.${raw}`, 'utf8').digest('hex'));
  return v1s.some((v) => { const b = Buffer.from(v); return b.length === expected.length && crypto.timingSafeEqual(b, expected); });
}

export interface EntitlementRow {
  stripe_subscription_id: string;
  stripe_customer_id: string;
  user_id: string | null;
  site_slug: string | null;
  tier: Tier;
  billing_interval: Interval;
  status: string;
  environment: 'live' | 'test';
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  /** The group of the price the subscription is on (column from migration 034). Left out for an unknown price; a stored row without one: see paidGroupOf. */
  price_group?: PriceGroup;
}

/** Which Stripe mode a secret key belongs to. */
export const keyMode = (key: string | undefined): 'live' | 'test' | null => (key?.startsWith('sk_live_') ? 'live' : key?.startsWith('sk_test_') || key?.startsWith('rk_test_') ? 'test' : key?.startsWith('rk_live_') ? 'live' : null);

/**
 * The row for a (freshly fetched) subscription, or null when it is not ours (no tag) so other flows are
 * never touched. A tagged subscription on an unknown price is still stored, as status 'invalid_price'
 * (not entitled), so a price switch or env change can never leave an old row paid forever.
 */
export function rowFromSubscription(sub: any, livemode: boolean, env: Record<string, string | undefined>, deleted = false): EntitlementRow | null {
  if (!sub || sub.metadata?.app !== WEB_APP_TAG || typeof sub.id !== 'string') return null;
  const item = sub.items?.data?.[0];
  const priceId = item?.price?.id;
  const match = priceId ? tierForPriceId(priceId, env) : null;
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
  if (!customer) return null;
  const end = item?.current_period_end ?? sub.current_period_end;
  const metaTier = isTier(sub.metadata?.tier) ? sub.metadata.tier : 'website';
  const rawInterval = item?.price?.recurring?.interval;
  return {
    stripe_subscription_id: sub.id,
    stripe_customer_id: customer,
    user_id: sub.metadata?.user_id || null,
    site_slug: sub.metadata?.site_slug || null,
    tier: match ? match.tier : metaTier,
    billing_interval: match ? match.interval : (isInterval(rawInterval) ? rawInterval : 'month'),
    status: deleted ? 'canceled' : match ? String(sub.status) : 'invalid_price',
    environment: livemode ? 'live' : 'test',
    current_period_end: typeof end === 'number' ? new Date(end * 1000).toISOString() : null,
    cancel_at_period_end: !!sub.cancel_at_period_end,
    ...(match ? { price_group: match.group } : {}),
  };
}

// ---- Plain-words plan text shown on Checkout, receipts, invoices and the portal ----
export const PLAN_WORDS: Record<Tier, string> = {
  website: 'Website hosting plan',
  bookings: 'Site + booking plan',
  store: 'Site, booking & store plan',
};
export const FALLBACK_SHOP = 'your shop';
const MAX_SHOP_CHARS = 80; // keeps the line far below Stripe's 500 (description) and 1200 (custom_text) limits

/** The shop name made safe for Stripe text: control characters stripped, whitespace collapsed, trimmed, capped; fallback when empty. */
export function cleanShopName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  return (s.length > MAX_SHOP_CHARS ? s.slice(0, MAX_SHOP_CHARS).trim() : s) || FALLBACK_SHOP;
}

/** "Prime Barber · {Shop}: {plan in words}". */
export const planDescription = (tier: Tier, shopName: unknown): string => `Prime Barber · ${cleanShopName(shopName)}: ${PLAN_WORDS[tier]}`;

/** The shop name already written in one of our descriptions (null for anything else or the fallback). */
export function shopFromDescription(desc: unknown): string | null {
  const m = typeof desc === 'string' ? /^Prime Barber · (.+): [^:]+$/.exec(desc) : null;
  return m && m[1] !== FALLBACK_SHOP ? m[1] : null;
}
