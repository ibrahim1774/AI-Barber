// The free site portal (/free-site): which accounts are in the free group. Server truth lives in web_app_price_groups (migration 034); a user's
// group is written once and never changes. The price test (/10 and /20) is over: its groups are no longer handed out, and a g10 / g20 stored
// during the test prices nobody (checkout is always at base; a payer's group comes from the Stripe price they are on, see stripeCore.ts).
import { WEB_APP_TAG, isPriceGroup, keyMode, type EntitlementRow, type PriceGroup } from './stripeCore.js';
import { sbRest, stripeCall } from './webAppServer.js';
import { appStoreStateOf } from './appStoreGuard.js';
import { accountKindReading, kindEnvOf } from '../account/kind.js';
import { guardMode } from '../account/sites.js';
import { alertOwner } from './emails.js';

const enc = encodeURIComponent;

/** The stored group, or null when the user has none. A missing table (migration 034 not applied: PostgREST 404) also reads as null,
 *  because no group can exist before the table does. Any other read failure throws, so callers never guess a price. */
export async function readStoredGroup(uid: string): Promise<PriceGroup | null> {
  try {
    const g = (await sbRest(`web_app_price_groups?user_id=eq.${enc(uid)}&select=price_group&limit=1`))?.[0]?.price_group;
    return isPriceGroup(g) ? g : null;
  } catch (e: any) {
    if (e?.status === 404) return null;
    throw e;
  }
}

/** True when the user has ever had a web-app entitlement or Stripe customer row, in any environment (so not a new sign-up). */
export async function hasStripeHistory(uid: string): Promise<boolean> {
  const a = await sbRest(`web_app_entitlements?user_id=eq.${enc(uid)}&select=stripe_subscription_id&limit=1`);
  if (a?.length) return true;
  const b = await sbRest(`web_app_customers?user_id=eq.${enc(uid)}&select=user_id&limit=1`);
  return !!b?.length;
}

/** When the auth user was created (ms), via the Supabase admin API. Throws when unreadable (callers fail closed). */
export async function userCreatedAt(uid: string): Promise<number> {
  const r = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users/${enc(uid)}`, { headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY as string, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` } });
  if (!r.ok) throw new Error(`auth user lookup ${r.status}`);
  const t = Date.parse(((await r.json().catch(() => null)) as any)?.created_at);
  if (!Number.isFinite(t)) throw new Error('auth user has no created_at');
  return t;
}

/** A completed web-app Checkout session exists for this user (same lookup checkout.ts uses). Throws when Stripe cannot be read. */
export async function hasCompletedCheckout(uid: string, email: string | null): Promise<boolean> {
  if (!email) return false;
  const mine = await stripeCall(`checkout/sessions?customer_details[email]=${enc(email)}&limit=20`, null, 'GET');
  return (mine?.data ?? []).some((o: any) => o?.metadata?.app === WEB_APP_TAG && o?.metadata?.user_id === uid && o.status === 'complete');
}

/** Free site portal (primebarber.org/free-site): open only with WEB_APP_FREE_OPEN=1 AND a valid WEB_APP_FREE_START (ISO time). Groups already stored stay honoured regardless. */
export function freeStart(env: Record<string, string | undefined> = process.env): number | null {
  const t = Date.parse(env.WEB_APP_FREE_START ?? '');
  return env.WEB_APP_FREE_OPEN === '1' && Number.isFinite(t) ? t : null;
}

/**
 * H4 PRICE_GROUP_LIVE_ONLY=1 (read as === '1', default off): web_app_price_groups has no environment column, so a group stored by the
 * staging deployment (test Stripe key) is honoured by production. With the switch, a deployment whose key is not live never stores a 'free',
 * 'g10' or 'g20' group (assignGroup answers 'base' and writes nothing, as when the portal is closed), the same rule the admin Free
 * grant already has (lib/admin/freeGrant.ts 'not-production'). A live deployment, a 'base' request and every group already stored are
 * unchanged. Set it on the staging deployment (on production it changes nothing).
 */
export const priceGroupLiveOnlyOn = (env: Record<string, string | undefined> = process.env): boolean => env.PRICE_GROUP_LIVE_ONLY === '1';

/** Prefix of the in-memory subscription id a free account carries. No web_app_entitlements row ever has it (the lapse job and webhook never see one). */
export const FREE_SUB_PREFIX = 'free:';
export const isFreeSubscriptionId = (id: unknown): boolean => typeof id === 'string' && id.startsWith(FREE_SUB_PREFIX);

/** True when the user's stored group is 'free'. Throws on a lookup failure (callers decide whether to fail open or closed). */
export async function isFree(uid: string): Promise<boolean> {
  return (await readStoredGroup(uid)) === 'free';
}

/**
 * The in-memory entitlement a free account is treated as having (hosting + bookings, store off by tier). NEVER written to
 * web_app_entitlements. Use only where an "is entitled" check should pass for free accounts, and only after isFree(uid).
 */
export function freeEntitlementOf(uid: string, environment?: 'live' | 'test'): EntitlementRow {
  const env = environment ?? keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!env) throw new Error('STRIPE_WEBAPP_SECRET_KEY missing or unrecognised');
  return {
    stripe_subscription_id: `${FREE_SUB_PREFIX}${uid}`, stripe_customer_id: '', user_id: uid, site_slug: null,
    tier: 'bookings', billing_interval: 'year', status: 'active', environment: env,
    current_period_end: '2099-12-31T00:00:00.000Z', cancel_at_period_end: false,
  };
}

/** The entitlement to use for a user: a real paid row wins (passed in), else the free one when the stored group is 'free', else null. */
export async function entitlementOrFree(uid: string, real: EntitlementRow | null, environment?: 'live' | 'test'): Promise<EntitlementRow | null> {
  if (real) {
    // Free floor: a free-group account whose paid row is hosting-only ('website') still gets at least 'bookings'; everything else stays the paid row's.
    if (real.tier === 'website' && (await isFree(uid))) return { ...real, tier: 'bookings' };
    return real;
  }
  return (await isFree(uid)) ? freeEntitlementOf(uid, environment) : null;
}

/**
 * Store a group for the user, once (first write wins; an existing row is left untouched), and return the group the account is in: 'free' or 'base'.
 * - 'base' is always stored as asked. Any other request that is not 'free' (g10 / g20 from an old page) is stored as 'base'.
 * - An existing g10 / g20 row (the finished price test) is answered as 'base'.
 * - 'free' is stored only when WEB_APP_FREE_OPEN=1 with a valid WEB_APP_FREE_START, the account was created after that start, and it has no
 *   entitlement/customer rows and no completed Checkout; any other (existing) account is stored 'base'. Flag off: nothing is written, 'base' is returned.
 * - H4 PRICE_GROUP_LIVE_ONLY=1 on a deployment whose Stripe key is not live: 'free', 'g10' and 'g20' are never stored ('base' returned, nothing written).
 * Throws when a lookup fails (never guesses).
 */
export async function assignGroup(uid: string, email: string | null, requested: PriceGroup, source: string): Promise<'base' | 'free'> {
  const existing = await readStoredGroup(uid);
  if (existing) return existing === 'free' ? 'free' : 'base';
  // H4: off a live key, no free or test group is stored (it would be honoured by production): 'base', nothing written.
  if (requested !== 'base' && priceGroupLiveOnlyOn() && keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY) !== 'live') return 'base';
  let group: 'base' | 'free' = requested === 'free' ? 'free' : 'base';
  if (requested === 'free') {
    const start = freeStart();
    if (start === null) return 'base';
    const isNew = (await userCreatedAt(uid)) >= start && !(await hasStripeHistory(uid)) && !(await hasCompletedCheckout(uid, email));
    if (!isNew) group = 'base';
    else {
      // An App Store subscriber (or an iOS-linked shop) never gets the free site: publish would refuse it ('app-store-account') anyway.
      const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
      if (!mode || (await appStoreStateOf(uid, mode)) !== null) group = 'base';
      // ONE_SITE_GUARD (off = nothing below runs, nothing new is read): a Free site is a web site, so an account that holds an Apple address
      // (a lapsed purchase with a site, no live purchase or shop link) is refused it, the same way the App Store branch above refuses: stored 'base'.
      // alert: the owner is told, the group is stored as asked ('free'); the group is write-once, so the alert goes out once. A read error is ignored in
      // alert and thrown in '1' (the caller answers its usual 502 and nothing is stored).
      const g = guardMode();
      if (g !== 'off' && group === 'free' && mode) {
        try {
          if ((await accountKindReading(uid, kindEnvOf(mode))).holdsAppleAddress) {
            if (g === 'enforce') group = 'base';
            else await alertOwner('Prime Barber: Free site requested by an account with an Apple address (alert mode)', [`user: ${uid}`, 'The Free site was granted because ONE_SITE_GUARD=alert; with ONE_SITE_GUARD=1 it would have been refused.']).catch(() => {});
          }
        } catch (e: any) {
          if (g === 'enforce') throw e;
          console.error('[price group] one-site check failed (alert mode, ignored):', e?.message || e);
        }
      }
    }
  }
  await sbRest('web_app_price_groups?on_conflict=user_id', { method: 'POST', body: { user_id: uid, price_group: group, source }, prefer: 'resolution=ignore-duplicates,return=minimal' });
  const won = await readStoredGroup(uid); // a lost race converges on whichever row won
  return won ? (won === 'free' ? 'free' : 'base') : group;
}
