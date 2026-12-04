// One account, one kind (one-account plan, rule R1). The address holder decides:
//  - apple   : holds an Apple address (an ios_purchases row of the account with a site_slug, removed or not), or has a LIVE Apple
//              purchase tied to it and no web address (even before its first publish). Wins over a card plan.
//  - web     : holds a web address published at least once (web_app_sites.published_at not null, removed or not), or pays a card plan
//              (active / trialing / past_due) and holds no Apple address.
//  - mixed   : holds both a web address and an Apple address.
//  - neither : none of the above. Free alone does NOT make a web account, unless FREE_IS_WEB=1 (freeIsWebOn): then a Free account
//              (web_app_price_groups.price_group = 'free') with no Apple address is a web account even with no published site, so the iOS app
//              shows it no Apple paywall. Apple still wins. Free never counts as Stripe (no card plan, no appleAlsoPaysCard). Switch unset:
//              Free is never read here and the kind is exactly as before.
// Never use entitlementOrFree for this test. Read-only: nothing here changes how a purchase is tied to an account.
//
// TWO READINGS, do not mix them up:
//  - DECISION reading (this file: readKind, accountKind, accountKindReading): what the account IS, for checkout, Move, gates and owner
//    emails. ios_purchases rows are filtered like appStoreGuard.counts(): a Production deployment sees Production rows only, a
//    Sandbox (test) deployment sees both. So a Sandbox Apple row never changes the kind seen in production.
//  - PAID reading (lib/account/plan.ts: source, status, active): Apple Sandbox counts as paid there (question 16: the App Store
//    reviewer can publish). It never feeds the kind.
// Environment vocabulary: callers pass 'Production' | 'Sandbox'. web_app_* tables use the Stripe mode ('live' | 'test'), so
// 'Production' reads 'live' and 'Sandbox' reads 'test' (as liveWebDeleteDeps.listSites does). ios_purchases is fetched for every
// environment by the loader, and the DECISION reading then keeps only the rows countedApplePurchases allows (see above).
import { purchaseLive, type GateFields } from '../ios/lapse.js';
import { isEntitledStatus } from '../webApp/stripeCore.js';
import { sbRest } from '../webApp/webAppServer.js';
import { offlineByOwnerStillPaid, ownerOfflineNotEndedOn } from './ownerOffline.js';

export type AccountKind = 'web' | 'apple' | 'mixed' | 'neither';
export type KindEnv = 'Production' | 'Sandbox';
export type StripeMode = 'live' | 'test';

export const stripeModeOf = (env: KindEnv): StripeMode => (env === 'Production' ? 'live' : 'test');
export const kindEnvOf = (mode: StripeMode | null | undefined): KindEnv => (mode === 'test' ? 'Sandbox' : 'Production');

/** A web_app_sites row of the account (this Stripe mode). */
export interface WebSiteFact {
  slug: string;
  published_at: string | null;
  removed_at?: string | null;
  taken_down_at?: string | null;
}
/** An ios_purchases row with user_id = the account. */
export type ApplePurchaseFact = GateFields & {
  original_transaction_id?: string | null;
  user_id?: string | null;
  site_slug: string | null;
  published_at?: string | null;
  removed_at?: string | null;
  last_notification?: string | null;
};
/** A web_app_entitlements row of the account (this Stripe mode). Free is never a row. */
export interface EntitlementFact {
  stripe_subscription_id?: string | null;
  status: string;
  tier?: string | null;
  billing_interval?: string | null;
  current_period_end?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface KindFacts {
  /** The deployment's environment: decides which ios_purchases rows the DECISION reading sees (see countedApplePurchases). */
  env: KindEnv;
  webSites: WebSiteFact[];
  applePurchases: ApplePurchaseFact[];
  entitlements: EntitlementFact[];
  now: number;
  /**
   * The account is in the Free price group. Set ONLY when FREE_IS_WEB=1 (loadKindFacts / loadPlanFacts), otherwise undefined.
   * Not named `free`: PlanFacts has its own `free` and planFromFacts passes those facts here, which would change the kind with the switch off.
   */
  freeIsWeb?: boolean;
  /** Set ONLY when OWNER_OFFLINE_NOT_ENDED=1 (loadKindFacts; lib/account/ownerOffline.ts), otherwise undefined. Never changes the kind. */
  ownerOffline?: boolean;
}

/** FREE_IS_WEB=1: a Free account with no Apple address is a web account (default off). */
export const freeIsWebOn = (env: Record<string, string | undefined> = process.env): boolean => env.FREE_IS_WEB === '1';

/** Why the kind is what it is. `appleAlsoPaysCard` is the alert case (A9): never untied, never emailed, settled by hand. */
export interface KindReading {
  kind: AccountKind;
  holdsWebAddress: boolean;
  holdsAppleAddress: boolean;
  liveApplePurchase: boolean;
  cardPlan: boolean;
  appleAlsoPaysCard: boolean;
  /**
   * OWNER_OFFLINE_NOT_ENDED=1 only (absent otherwise): no counted Apple purchase is live, but one whose site its owner took offline is still
   * paid (lib/account/ownerOffline.ts). Checkout and /me then say the App Store plan is active, not ended. Never changes the kind.
   */
  appleOfflineByOwner?: boolean;
}

const isFreeId = (id: unknown) => typeof id === 'string' && id.startsWith('free:');
/** A real card plan: Stripe says active, trialing or past_due. An in-memory Free row (free:<uid>) never counts. */
export const isCardPlan = (e: EntitlementFact): boolean => isEntitledStatus(e.status) && !isFreeId(e.stripe_subscription_id);

/** Same rule as appStoreGuard.counts(): Production sees Production rows only; Sandbox (test) sees Production and Sandbox rows. */
export function countedApplePurchases(purchases: ApplePurchaseFact[], env: KindEnv): ApplePurchaseFact[] {
  return env === 'Production' ? purchases.filter((p) => p.environment === 'Production') : purchases.filter((p) => p.environment === 'Production' || p.environment === 'Sandbox');
}

/** Pure: rule R1 over the facts (the DECISION reading: Apple rows are filtered by environment). */
export function readKind(f: KindFacts): KindReading {
  const apple = countedApplePurchases(f.applePurchases, f.env);
  const holdsWebAddress = f.webSites.some((s) => !!s.published_at);
  const holdsAppleAddress = apple.some((p) => !!p.site_slug);
  const liveApplePurchase = apple.some((p) => purchaseLive(p, f.now));
  const cardPlan = f.entitlements.some(isCardPlan);
  let kind: AccountKind = 'neither';
  if (holdsWebAddress && holdsAppleAddress) kind = 'mixed';
  // A live Apple purchase with no address only decides when nothing else does: a card plan with no address on either side makes a web account.
  else if (holdsAppleAddress || (liveApplePurchase && !holdsWebAddress && !cardPlan)) kind = 'apple';
  else if (holdsWebAddress || cardPlan || f.freeIsWeb === true) kind = 'web';
  const reading: KindReading = { kind, holdsWebAddress, holdsAppleAddress, liveApplePurchase, cardPlan, appleAlsoPaysCard: kind === 'apple' && cardPlan };
  if (f.ownerOffline === true) reading.appleOfflineByOwner = !liveApplePurchase && apple.some((p) => !purchaseLive(p, f.now) && offlineByOwnerStillPaid(p, f.now));
  return reading;
}

/** Everything the kind and plan modules read. Each reader throws on a lookup error (callers decide fail open / closed). */
export interface KindDeps {
  webSites(uid: string, mode: StripeMode): Promise<WebSiteFact[]>;
  applePurchases(uid: string): Promise<ApplePurchaseFact[]>;
  entitlements(uid: string, mode: StripeMode): Promise<EntitlementFact[]>;
  now?(): number;
  /** In the Free price group? Called only when FREE_IS_WEB=1. Throws on a lookup error (fails closed). */
  isFree?(uid: string): Promise<boolean>;
}

/** The same deps with the Free read left out: for decisions where Free alone must never make a web account (Apple purchase ties, Move, the old-route gate with a transaction). */
export const withoutFree = (d: KindDeps): KindDeps => ({ ...d, isFree: undefined });

export async function loadKindFacts(uid: string, env: KindEnv, deps: KindDeps, procEnv: Record<string, string | undefined> = process.env): Promise<KindFacts> {
  const mode = stripeModeOf(env);
  const readFree = freeIsWebOn(procEnv) && deps.isFree ? deps.isFree(uid) : undefined;
  const [webSites, applePurchases, entitlements, freeIsWeb] = await Promise.all([deps.webSites(uid, mode), deps.applePurchases(uid), deps.entitlements(uid, mode), readFree]);
  const facts: KindFacts = { env, webSites, applePurchases, entitlements, now: (deps.now ?? Date.now)() };
  if (readFree) facts.freeIsWeb = freeIsWeb;
  if (ownerOfflineNotEndedOn(procEnv)) facts.ownerOffline = true;
  return facts;
}

export async function accountKindReading(uid: string, env: KindEnv, deps: KindDeps = liveKindDeps()): Promise<KindReading> {
  return readKind(await loadKindFacts(uid, env, deps));
}

/** The account's kind (rule R1). */
export async function accountKind(uid: string, env: KindEnv, deps: KindDeps = liveKindDeps()): Promise<AccountKind> {
  return (await accountKindReading(uid, env, deps)).kind;
}

const enc = encodeURIComponent;

/** Live readers (service-role PostgREST; sbRest reads its env only when called). */
export function liveKindDeps(): KindDeps {
  const rest = async (path: string): Promise<any[]> => ((await sbRest(path)) ?? []) as any[];
  return {
    webSites: (uid, mode) => rest(`web_app_sites?user_id=eq.${enc(uid)}&environment=eq.${mode}&select=slug,published_at,removed_at,taken_down_at&limit=50`),
    applePurchases: (uid) => rest(`ios_purchases?user_id=eq.${enc(uid)}&select=original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at,site_slug,published_at,removed_at,last_notification,user_id&limit=50`),
    entitlements: (uid, mode) => rest(`web_app_entitlements?user_id=eq.${enc(uid)}&environment=eq.${mode}&select=stripe_subscription_id,tier,billing_interval,status,current_period_end,created_at,updated_at&order=created_at.desc&limit=50`),
    now: Date.now,
    // Only reached with FREE_IS_WEB=1. No row = not Free; any other error throws so the kind fails closed.
    isFree: async (uid) => (((await sbRest(`web_app_price_groups?user_id=eq.${enc(uid)}&select=price_group&limit=1`)) ?? [])[0]?.price_group === 'free'),
  };
}
