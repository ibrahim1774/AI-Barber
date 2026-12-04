// "May this account take this purchase?" (one-account plan, lane C1, items 4). Every place that ties an Apple purchase to an account or a
// shop asks first. NO when:
//   - the account's kind is 'web' (it holds a web address, or pays a card plan and holds no Apple address): reason 'web-account'
//   - the account's kind is 'mixed' (a web and an Apple address): reason 'mixed' (one alert to the owner; emailed only with BLOCKED_EMAIL_MIXED=1, blocked.ts)
//   - the account already holds an Apple address on a DIFFERENT purchase (a different Apple ID): reason 'other-apple-id'. "Holds" is the
//     address row when the table has one (holder 'apple', its slug on another original_transaction_id; holder 'web' is the first case);
//     with no row (not backfilled yet) the account's own Apple purchases with a slug decide, so the answer does not wait for the backfill.
// YES (decision, flagged in the report): a purchase that is ALREADY linked to this account. Nothing new is taken, and refusing would
// change today's behaviour for a mixed account ("today's behaviour on both sides"). A republish by a linked purchase never reaches this.
// Kind uses the DECISION reading of lib/account/kind.ts (Apple rows filtered by environment like appStoreGuard.counts()).
//
// GUARD_CARD_FIRST=1 (lib/account/cardFirst.ts; off = exactly the above, nothing new is read) closes two double-pay paths, both refused as
// 'web-account' with a live plan (today's answers and letters):
//  (a) ONE_SITE_GUARD=1 only: an ALREADY linked purchase is refused when the account is now a web account with a live card plan (Apple
//      lapsed, a card plan was paid, then the same Apple subscription was renewed), unless a shop of the account is already tied to it
//      (nothing new would be tied; the overlap sweep handles that one). The local rows decide; Stripe is never asked here. A failed read of
//      the account keeps today's answer (allowed). A failed read of the shop link, asked only once the account is known to be a web account
//      with a live card plan, throws (checkTie: 503 at '1'); an account that is not one (an Apple-only one included) never reaches it.
//      The plan GET keeps showing such a refusal while it holds (linkedStillRefused, the same check with every read error thrown).
//  (b) a card plan paid but not recorded yet (the web webhook has not landed) counts as a card plan. Asked only when every check above
//      allows, only in the Stripe mode of the purchase's environment, and only for an account with a web row (a Checkout session, a Stripe
//      customer or a price group). An account with no web row (Apple only) never causes a Stripe call; a failed read of the web rows counts
//      as none. A Stripe failure for an account with a web row throws (checkTie: 503 at '1', allow at 'alert').
//      The plan GET words such a refusal with refusedPlanLive: the same question, so it never says the plan "ended" right after (b).
//
// SANDBOX_TAKEOVER=1 (lib/account/sandboxTakeover.ts; off = exactly the above, nothing new is read): the two 'other-apple-id' answers allow a
// SANDBOX purchase when every other bound purchase of the account (the kind facts' Apple rows, removed ones included) is a Sandbox purchase that
// is no longer live (the App Store demo account, reviewed with a new Sandbox Apple ID). A Production purchase, or any other Production or unknown
// purchase of the account (with a site or not), keeps today's answer. So does a shop of the account tied to a purchase that is not Sandbox (linked
// to the account or not), a purchase that already holds a slug of its own (only a true first bind takes over), and a full page of the account's
// purchases (APPLE_PURCHASES_PAGE: maybe more). Web and mixed refusals never change. The two added reads (shopPurchases, then purchaseSlug) happen
// only when every other check allows a takeover; off, nothing new is read. Not at Move (ios/transfer) or Restore (ios/site): see takeoverAt.
//
// Two layers:
//   mayTakePurchase(uid, otid)    pure-ish decision over injected readers. Throws on a read error.
//   checkTie(uid, otid, where)    what a tie point calls. Applies ONE_SITE_GUARD: OFF = 'allow' with no read at all; 'alert' = record and
//                                 alert, then 'allow' (never refuses); '1' = record, alert, email, 'refuse'. A read error: alert = 'allow'
//                                 (as today), '1' = 'unavailable' (the caller answers 503 / skips the tie BEFORE writing anything).
// Flows receive it as an optional dep (`tie`); absent = today's behaviour. liveTie() is the live wiring.
import { sbRest } from '../webApp/webAppServer.js';
import { isFreeOrUnknown, webPlanLive } from './planLive.js';
import { withoutFree, loadKindFacts, liveKindDeps, readKind, countedApplePurchases, stripeModeOf, type AccountKind, type EntitlementFact, type KindDeps, type KindEnv, type StripeMode } from './kind.js';
import { defaultKindEnv } from './plan.js';
import { guardMode, tableMissing, type AddressRow, type GuardMode } from './sites.js';
import { reportBlocked, type BlockReason, type BlockedInfo } from './blocked.js';
import { cardFirstOn, livePaidCardPlan, liveShopTiedTo, liveStripeMode, liveWebSignal } from './cardFirst.js';
import { sandboxTakeoverOf, sandboxTakeoverOn } from './sandboxTakeover.js';
import { closeCheckoutOnTie, webCheckoutFixesOn } from '../webApp/checkoutFixes.js';
import { sandboxIgnoreTestWebOn, sandboxTieRulesOn } from './sandboxTieRules.js';

export type MayTake =
  | { may: true }
  | { may: false; reason: BlockReason; kind: AccountKind; /** The address the account already holds (null = none). */ slug: string | null; /** The purchase's environment, when it is known. */ environment: 'Production' | 'Sandbox' | null; /** web-account and mixed only: does the account still have a live plan (a card plan or Free)? false = its web plan has ended. */ planLive?: boolean };

export interface MayTakeDeps {
  kindDeps: KindDeps;
  /** Only a fallback for a purchase with no row: the purchase's own environment decides (B6), so a missing Stripe key never matters for a known purchase. */
  env(): KindEnv;
  /** The account's address row; null when none or when the table is missing. */
  address(uid: string, env: KindEnv): Promise<AddressRow | null>;
  /** The purchase by original transaction id. */
  purchase(otid: string): Promise<{ original_transaction_id: string; user_id: string | null; environment: string | null } | null>;
  /** Is the account on the Free group (a plan with no card)? A failed read counts as live (never claim a plan ended on a guess). */
  isFree?(uid: string): Promise<boolean>;
  /** The purchase holding a slug. */
  purchaseOfSlug(slug: string): Promise<{ original_transaction_id: string; user_id: string | null } | null>;
  /**
   * SANDBOX_TAKEOVER only, asked only when every other check allows a takeover: the purchase's own slug (null = no row). Absent, no row, a
   * slug, or a failed read: no takeover.
   */
  purchaseSlug?(otid: string): Promise<{ site_slug: string | null } | null>;
  /**
   * SANDBOX_TAKEOVER only, asked only when every other check allows a takeover: the purchases the account's shops are tied to (ab_shops.ios_otid),
   * each with its environment (null = no row or unknown). Absent or a failed read: no takeover.
   */
  shopPurchases?(uid: string): Promise<{ original_transaction_id: string; environment: string | null }[]>;
  /**
   * GUARD_CARD_FIRST (b): the Stripe mode this deployment's key asks (null: no usable key). Stripe is asked only when it equals the purchase's mode.
   * Also read by SANDBOX_TIE_RULES (H3), which acts only when it is 'live'. Absent: neither acts.
   */
  stripeMode?(): StripeMode | null;
  /** GUARD_CARD_FIRST (b) only: does the account have a web row in this Stripe mode (a Checkout session, a Stripe customer, or a price group)? A throw counts as none. */
  webSignal?(uid: string, mode: StripeMode): Promise<boolean>;
  /** GUARD_CARD_FIRST (b) only, asked only after webSignal said yes: does Stripe show a live card plan of ours for the account? Throws when it cannot tell. */
  paidCardPlan?(uid: string, mode: StripeMode): Promise<boolean>;
  /** GUARD_CARD_FIRST (a) only: is a shop of this account already tied to this purchase? Throws on a read error. */
  shopTiedTo?(uid: string, otid: string): Promise<boolean>;
  /**
   * H85 addressStepFollows only, asked only for an UNPUBLISHED address row held by the web: is a web publish in progress for the account in this
   * environment (lib/account/webInflight.ts, the same question the publish address step asks before it adopts such a row)? Absent or a throw:
   * in progress.
   */
  webPublishInProgress?(uid: string, env: KindEnv): Promise<boolean>;
}

export interface MayTakeOptions {
  /** GUARD_CARD_FIRST=1 (cardFirstOn). Off or absent: today's decision, nothing new is read. */
  cardFirst?: boolean;
  /** The guard mode the caller acts on (checkTie passes its own). Part (a) applies only at 'enforce' (ONE_SITE_GUARD=1). */
  guard?: GuardMode;
  /** SANDBOX_TAKEOVER=1 (sandboxTakeoverOn). Off or absent: today's decision. */
  sandboxTakeover?: boolean;
  /** H3 SANDBOX_TIE_RULES=1 (sandboxTieRulesOn, lib/account/sandboxTieRules.ts): a Sandbox purchase on a live-key deployment is also judged against the account's Production web facts. Off or absent: today's decision. */
  sandboxTieRules?: boolean;
  /** H85 SANDBOX_IGNORE_TEST_WEB=1 (sandboxIgnoreTestWebOn): on a live-key deployment a Sandbox purchase's reading ignores Stripe test-mode web rows and a Sandbox address row held by the web. Off or absent: today's decision. */
  sandboxIgnoreTestWeb?: boolean;
  /**
   * H85 only: the tie point is followed by an address step that can refuse (ios/publish, addressStepAt). When the account's Sandbox address row is held by the web
   * and published, or unpublished while a web publish is in progress (the step adopts an unpublished web row only when none is), that step refuses
   * whatever this decision says, so the decision is the switch-off one: at ONE_SITE_GUARD=1 a refusal then comes before the purchase is linked, as
   * with the switch off. Without sandboxIgnoreTestWeb nothing changes and nothing new is read.
   */
  addressStepFollows?: boolean;
}

/** The page size of the kind facts' Apple purchases (lib/account/kind.ts liveKindDeps applePurchases, limit=50): a full page may hide a row, so it never takes over. */
export const APPLE_PURCHASES_PAGE = 50;

/** A card plan Stripe shows but this server has not recorded yet (GUARD_CARD_FIRST (b)): counted like a recorded one by readKind. */
const UNRECORDED_CARD_PLAN: EntitlementFact = { stripe_subscription_id: 'card-first:unrecorded', status: 'active' };

/**
 * H85 SANDBOX_IGNORE_TEST_WEB: true when this is a Sandbox purchase on a deployment whose Stripe key is live and the switch is on. A key reader that
 * is absent, unknown or throws: false (today's reading).
 */
function ignoresTestWeb(environment: string | null, deps: MayTakeDeps, opts: MayTakeOptions): boolean {
  if (opts.sandboxIgnoreTestWeb !== true || environment !== 'Sandbox' || !deps.stripeMode) return false;
  try { return deps.stripeMode() === 'live'; } catch { return false; }
}
/** H85 addressStepFollows: deps.webPublishInProgress, where absent or a throw (logged) counts as in progress (lib/account/webInflight.ts's own rule). */
async function webPublishBusy(uid: string, env: KindEnv, deps: MayTakeDeps): Promise<boolean> {
  if (!deps.webPublishInProgress) return true;
  try { return await deps.webPublishInProgress(uid, env); }
  catch (e: any) {
    console.error('[one-site] SANDBOX_IGNORE_TEST_WEB: web publish lookup failed (treated as in progress):', e?.status ?? e?.message ?? e);
    return true;
  }
}
/** The kind readers for a decision: Free left out, and with H85 the Stripe test-mode web rows read as none. */
function decisionKindDeps(deps: MayTakeDeps, ignoreTestWeb: boolean): KindDeps {
  const kd = withoutFree(deps.kindDeps);
  return ignoreTestWeb ? { ...kd, webSites: async () => [], entitlements: async () => [] } : kd;
}

export async function mayTakePurchase(uid: string, otid: string, deps: MayTakeDeps = liveMayTakeDeps(), opts: MayTakeOptions = {}): Promise<MayTake> {
  const purchase = await deps.purchase(otid);
  if (purchase?.user_id === uid) return opts.cardFirst === true && opts.guard === 'enforce' ? linkedOnCardAccount(uid, otid, purchase.environment, deps, ignoresTestWeb(purchase.environment, deps, opts)) : { may: true };
  const environment = purchase?.environment === 'Production' || purchase?.environment === 'Sandbox' ? purchase.environment : null;
  // The SAME environment tryTake uses for this purchase (tx.environment): a Sandbox purchase is judged against Sandbox rows, a Production one against
  // Production rows. Web tables map Production -> live, Sandbox -> test inside loadKindFacts. No dependence on the deployment's Stripe key
  // (except H85 SANDBOX_IGNORE_TEST_WEB and H3 SANDBOX_TIE_RULES, both off by default).
  const env: KindEnv = environment ?? deps.env();
  let ignoreTestWeb = ignoresTestWeb(environment, deps, opts);
  let rawRow: AddressRow | null | undefined;
  if (ignoreTestWeb && opts.addressStepFollows === true) {
    // H85 at publish: a Sandbox address held by the web refuses at the address step anyway when it is published, or unpublished while a web
    // publish is in progress (the step adopts it only when none is), so it is decided as with the switch off. The address row is read first
    // only in this case; the in-progress lookup only for an unpublished web row.
    rawRow = await deps.address(uid, env);
    if (rawRow?.holder === 'web' && (rawRow.published_once || (await webPublishBusy(uid, env, deps)))) ignoreTestWeb = false;
  }
  // Free alone never refuses a purchase: the decision reads the real web facts only (published address, card plan), so isFree is left out here.
  // A Free account with no site ties an Apple purchase exactly as before FREE_IS_WEB (it then becomes an Apple account).
  const facts = await loadKindFacts(uid, env, decisionKindDeps(deps, ignoreTestWeb));
  const reading = readKind(facts);
  if (rawRow === undefined) rawRow = await deps.address(uid, env);
  // H85: a Sandbox address row held by the web (the staging web app) is not this deployment's; one held by an Apple purchase still counts.
  const row = ignoreTestWeb && rawRow?.holder === 'web' ? null : rawRow;
  const webSlug = facts.webSites.find((s) => !!s.published_at)?.slug ?? (row?.holder === 'web' && row.published_once ? row.slug : null);
  const own = countedApplePurchases(facts.applePurchases, env).filter((p) => !!p.site_slug);
  const appleSlug = own[0]?.site_slug ?? (row?.holder === 'apple' ? row.slug : null);

  // Is the web side still paid for? A live card plan, or Free. (A web account whose plan ended must not be told it "already has a plan".)
  const planLive = async (): Promise<boolean> => {
    if (reading.cardPlan) return true;
    try { return deps.isFree ? await deps.isFree(uid) : true; } catch { return true; }
  };
  if (reading.kind === 'mixed') return { may: false, reason: 'mixed', kind: 'mixed', slug: webSlug ?? appleSlug, environment, planLive: await planLive() };
  // An unpublished web row (a first publish in flight or failed) is not a web account yet.
  if (reading.kind === 'web' || (row?.holder === 'web' && row.published_once)) return { may: false, reason: 'web-account', kind: reading.kind, slug: webSlug, environment, planLive: await planLive() };
  // H3 SANDBOX_TIE_RULES (a): a Sandbox purchase on a live-key deployment, also judged by the account's Production web facts.
  if (opts.sandboxTieRules === true && environment === 'Sandbox') {
    const live = await productionWebRefusal(uid, facts, deps);
    if (live) return live;
  }
  // SANDBOX_TAKEOVER: asked only where 'other-apple-id' would be answered. The account's Apple rows, all environments (the filter is the rule's own),
  // never a full page (maybe more). A shop of the account tied to a purchase that is not Sandbox (one not linked to the account included) is never
  // moved off it. Only a purchase with no slug of its own takes over. Read last, and only then; a failed read means no takeover.
  let takeover: Promise<boolean> | null = null;
  const takesOver = (): Promise<boolean> => (takeover ??= (async () => {
    if (opts.sandboxTakeover !== true || facts.applePurchases.length >= APPLE_PURCHASES_PAGE) return false;
    if (sandboxTakeoverOf(otid, environment, facts.applePurchases, facts.now) === null || !deps.purchaseSlug || !deps.shopPurchases) return false;
    try {
      if ((await deps.shopPurchases(uid)).some((p) => p.original_transaction_id !== otid && p.environment !== 'Sandbox')) return false;
      const own = await deps.purchaseSlug(otid);
      return own !== null && own.site_slug === null;
    } catch (e: any) {
      console.error('[one-site] sandbox takeover: the purchase could not be read, refused as before:', e?.status ?? e?.message ?? e);
      return false;
    }
  })());
  // The Apple address sits on another purchase.
  if (row?.holder === 'apple') {
    // The purchase holding the slug counts only when it is THIS account's: a stale row (a failed Move hand-over) never refuses the old account.
    let holder: string | null = own.find((p) => p.site_slug === row.slug)?.original_transaction_id ?? null;
    if (!holder) { const p = await deps.purchaseOfSlug(row.slug); if (p && p.user_id === uid) holder = p.original_transaction_id; }
    if (holder && holder !== otid && !(await takesOver())) return { may: false, reason: 'other-apple-id', kind: reading.kind, slug: row.slug, environment };
    if (holder) return { may: true };
    // A stale row: fall through to what the account's own purchases say.
  }
  const other = own.find((p) => p.original_transaction_id !== otid);
  if (other && !(await takesOver())) return { may: false, reason: 'other-apple-id', kind: reading.kind, slug: other.site_slug, environment };
  // GUARD_CARD_FIRST (b): every check above allows. A card plan could change that only when none is recorded and the account holds no
  // Apple address (an address on this purchase: Apple wins). readKind decides with the unrecorded plan added.
  if (opts.cardFirst === true && !reading.cardPlan && !reading.holdsAppleAddress && (await paidButUnrecorded(uid, env, deps))) {
    if (readKind({ ...facts, entitlements: [...facts.entitlements, UNRECORDED_CARD_PLAN] }).kind === 'web') return { may: false, reason: 'web-account', kind: 'web', slug: webSlug, environment, planLive: true };
  }
  return { may: true };
}

/**
 * H3 SANDBOX_TIE_RULES (a): a Sandbox purchase on a deployment whose Stripe key is live is refused when the account is a web or mixed account in
 * the PRODUCTION reading (live web_app_sites and card plan, Production Apple rows, the Production address row), the same rules as above, with
 * Free left out (withoutFree). Null (today's answer) on a test or unknown key, or when a read fails (logged): never a new 503.
 */
async function productionWebRefusal(uid: string, facts: Awaited<ReturnType<typeof loadKindFacts>>, deps: MayTakeDeps): Promise<Extract<MayTake, { may: false }> | null> {
  let mode: StripeMode | null = null;
  try { mode = deps.stripeMode ? deps.stripeMode() : null; } catch { mode = null; }
  if (mode !== 'live') return null;
  try {
    const kd = withoutFree(deps.kindDeps);
    const [webSites, entitlements, row] = await Promise.all([kd.webSites(uid, 'live'), kd.entitlements(uid, 'live'), deps.address(uid, 'Production')]);
    const reading = readKind({ env: 'Production', webSites, applePurchases: facts.applePurchases, entitlements, now: facts.now });
    const webSlug = webSites.find((s) => !!s.published_at)?.slug ?? (row?.holder === 'web' && row.published_once ? row.slug : null);
    const planLive = async (): Promise<boolean> => {
      if (reading.cardPlan) return true;
      try { return deps.isFree ? await deps.isFree(uid) : true; } catch { return true; }
    };
    const appleSlug = countedApplePurchases(facts.applePurchases, 'Production').find((p) => !!p.site_slug)?.site_slug ?? (row?.holder === 'apple' ? row.slug : null);
    if (reading.kind === 'mixed') return { may: false, reason: 'mixed', kind: 'mixed', slug: webSlug ?? appleSlug, environment: 'Sandbox', planLive: await planLive() };
    if (reading.kind === 'web' || (row?.holder === 'web' && row.published_once)) return { may: false, reason: 'web-account', kind: reading.kind, slug: webSlug, environment: 'Sandbox', planLive: await planLive() };
    return null;
  } catch (e: any) {
    console.error('[one-site] SANDBOX_TIE_RULES: the Production web facts could not be read, today\'s answer:', e?.status ?? e?.message ?? e);
    return null;
  }
}

/** GUARD_CARD_FIRST (b): the whole Stripe step is capped (stripeCall has no timeout of its own); past it, it throws like a Stripe error. */
export const CARD_CHECK_TIMEOUT_MS = 8_000;
function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} timed out`)), ms); })])
    .finally(() => { if (timer) clearTimeout(timer); });
}

/** GUARD_CARD_FIRST (b): a web row in the purchase's Stripe mode, then Stripe. False (nothing asked) in another mode or with no web row. */
async function paidButUnrecorded(uid: string, env: KindEnv, deps: MayTakeDeps): Promise<boolean> {
  if (!deps.stripeMode || !deps.webSignal || !deps.paidCardPlan) return false;
  const mode = stripeModeOf(env);
  // A Sandbox purchase on a live key (or the reverse), or no usable key: Stripe cannot answer for this purchase, so it is not asked.
  if (deps.stripeMode() !== mode) return false;
  let signal: boolean;
  try { signal = await deps.webSignal(uid, mode); }
  catch (e: any) {
    console.error('[one-site] card-first: web rows unreadable, counted as none (no Stripe call):', e?.status ?? e?.message ?? e);
    return false;
  }
  // A throw here (Stripe down, or slower than the cap): checkTie answers unavailable ('1') / allow ('alert').
  return signal ? within(deps.paidCardPlan(uid, mode), CARD_CHECK_TIMEOUT_MS, 'card-first Stripe check') : false;
}

/** GUARD_CARD_FIRST (a), ONE_SITE_GUARD=1: an already-linked purchase on a web account with a live card plan (local rows only). */
async function linkedOnCardAccount(uid: string, otid: string, purchaseEnv: string | null, deps: MayTakeDeps, ignoreTestWeb = false): Promise<MayTake> {
  const environment = purchaseEnv === 'Production' || purchaseEnv === 'Sandbox' ? purchaseEnv : null;
  if (!environment) return { may: true };
  let facts: Awaited<ReturnType<typeof loadKindFacts>>;
  try { facts = await loadKindFacts(uid, environment, decisionKindDeps(deps, ignoreTestWeb)); }
  catch (e: any) {
    // Today's answer for a linked purchase: a failed account read gives no caller (an Apple-only one included) a new 503.
    console.error('[one-site] card-first: account unreadable, a linked purchase is allowed as before:', e?.status ?? e?.message ?? e);
    return { may: true };
  }
  // The shop-link read inside throws (checkTie: 503 at '1'); it is reached only for a web account with a live card plan.
  return (await linkedCardRefusal(uid, otid, environment, facts, deps)) ?? { may: true };
}

/** GUARD_CARD_FIRST (a): the refusal over the account's facts, or null when the linked purchase is allowed. Throws on a failed shop-link read. */
async function linkedCardRefusal(uid: string, otid: string, environment: 'Production' | 'Sandbox', facts: Awaited<ReturnType<typeof loadKindFacts>>, deps: MayTakeDeps): Promise<Extract<MayTake, { may: false }> | null> {
  const reading = readKind(facts);
  if (reading.kind !== 'web' || !reading.cardPlan) return null;
  // A shop already tied to it: nothing new is tied here (and "was not used" would be false). The overlap sweep handles that double pay.
  if (deps.shopTiedTo && (await deps.shopTiedTo(uid, otid))) return null;
  return { may: false, reason: 'web-account', kind: 'web', slug: facts.webSites.find((s) => !!s.published_at)?.slug ?? null, environment, planLive: true };
}

/**
 * GUARD_CARD_FIRST (a), for the plan GET (lib/ios/planFlow.ts): would this purchase, already tied to the account, still be refused now? The
 * same check as the tie points (local rows only, never Stripe, nothing written), but every read error throws, so the GET leaves its signal
 * out (the app keeps its row) instead of saying "none".
 */
export async function linkedStillRefused(uid: string, otid: string, environment: 'Production' | 'Sandbox', deps: MayTakeDeps = liveMayTakeDeps()): Promise<boolean> {
  const facts = await loadKindFacts(uid, environment, withoutFree(deps.kindDeps));
  return (await linkedCardRefusal(uid, otid, environment, facts, deps)) !== null;
}

/** GUARD_CARD_FIRST (b) on the plan GET: tighter than a tie's cap (the GET only words a message, and past the cap it says live). */
export const PLAN_GET_CARD_CHECK_TIMEOUT_MS = 4_000;

export interface RefusedPlanLiveDeps {
  /** The server's rows (lib/account/planLive.ts webPlanLive: a recorded card plan or Free; an unreadable row counts as live). */
  recorded(uid: string, env: KindEnv): Promise<boolean>;
  stripeMode(): StripeMode | null;
  webSignal(uid: string, mode: StripeMode): Promise<boolean>;
  paidCardPlan(uid: string, mode: StripeMode): Promise<boolean>;
}
export const liveRefusedPlanLiveDeps = (): RefusedPlanLiveDeps => ({
  recorded: (uid, env) => webPlanLive(uid, env),
  stripeMode: liveStripeMode,
  webSignal: (uid, mode) => liveWebSignal(uid, mode),
  paidCardPlan: (uid, mode) => livePaidCardPlan(uid, mode),
});

/**
 * The plan GET's `planLive` for a refused purchase (lib/ios/planFlow.ts). The server's rows decide, as before. GUARD_CARD_FIRST=1 adds (b):
 * when the rows show no live plan, a card plan live at Stripe but not recorded yet (the webhook has not landed) counts as live, so the GET
 * never says "ended" after (b) refused with "already has a plan". Asked only in the deployment key's own Stripe mode and only for an account
 * with a web row: an account without one (an Apple-only one included) never causes a Stripe call. Unlike a tie, anything that cannot be read
 * here (the web rows, Stripe, or Stripe slower than the cap) counts as live: the planLive rule, never "ended" on a guess. Never throws.
 * Switch off: exactly webPlanLive.
 */
export async function refusedPlanLive(uid: string, env: KindEnv, deps: RefusedPlanLiveDeps = liveRefusedPlanLiveDeps(), cardFirst: boolean = cardFirstOn()): Promise<boolean> {
  if (await deps.recorded(uid, env)) return true;
  if (!cardFirst) return false;
  const mode = stripeModeOf(env);
  if (deps.stripeMode() !== mode) return false; // this key cannot see that mode: the rows' answer stands
  try {
    if (!(await deps.webSignal(uid, mode))) return false;
    return await within(deps.paidCardPlan(uid, mode), PLAN_GET_CARD_CHECK_TIMEOUT_MS, 'card-first Stripe check (plan GET)');
  } catch (e: any) {
    console.error('[one-site] card-first: plan GET could not tell whether a card plan is paid, counted as live:', e?.status ?? e?.message ?? e);
    return true;
  }
}

export type TieDecision =
  | { action: 'allow' }
  | { action: 'refuse'; reason: BlockReason; /** The address the account holds, '' when none (the body of a 409 account-has-site). */ slug: string; /** web-account / mixed: false = the account's web plan has ended. Absent for other-apple-id. */ planLive?: boolean }
  | { action: 'unavailable' };

export interface TieDeps {
  mode(): GuardMode;
  /** `mode` is the guard mode this check acts on (GUARD_CARD_FIRST (a) applies only at 'enforce'). */
  mayTake(uid: string, otid: string, mode?: GuardMode): Promise<MayTake>;
  report(info: BlockedInfo): Promise<void>;
}

/** What a tie point calls, BEFORE it writes anything. `where` names the tie point for the alert. */
export async function checkTie(uid: string, otid: string, where: string, deps: TieDeps = liveTieDeps()): Promise<TieDecision> {
  const mode = deps.mode();
  if (mode === 'off') return { action: 'allow' };
  let d: MayTake;
  try {
    d = await deps.mayTake(uid, otid, mode);
  } catch (e: any) {
    console.error(`[one-site] ${where}: could not decide whether the account may take the purchase:`, e?.status ?? e?.message ?? e);
    return mode === 'enforce' ? { action: 'unavailable' } : { action: 'allow' };
  }
  if (d.may === true) return { action: 'allow' };
  // A refused Move or transfer link records and alerts only: the barber is not emailed about it (the Move screen already answers them).
  const email = mode === 'enforce' && !/^ios\/transfer/.test(where);
  // H16: `enforcing` is passed only where it differs from `email` (a refused Move at '1'), so every other report is exactly as before.
  await deps.report({ otid, uid, reason: d.reason, slug: d.slug, environment: d.environment, planLive: d.planLive, email, ...(mode === 'enforce' && !email ? { enforcing: true } : {}), where });
  return mode === 'enforce' ? { action: 'refuse', reason: d.reason, slug: d.slug ?? '', ...(d.planLive !== undefined ? { planLive: d.planLive } : {}) } : { action: 'allow' };
}

const enc = encodeURIComponent;
/**
 * SANDBOX_TAKEOVER only: the purchases the account's shops are tied to (ab_shops.ios_otid), each with its environment (null = no row). The
 * shop-link rule's live reader for mayTake AND for publish's own takeover check (lib/ios/publishFlow.ts), so both ask the same question.
 */
export async function liveShopPurchases(uid: string): Promise<{ original_transaction_id: string; environment: string | null }[]> {
  const rest = async (path: string): Promise<any[]> => ((await sbRest(path)) ?? []) as any[];
  const ids = [...new Set((await rest(`ab_shops?owner_id=eq.${enc(uid)}&ios_otid=not.is.null&select=ios_otid&limit=10`)).map((s) => s.ios_otid as string))];
  if (!ids.length) return [];
  const ps = await rest(`ios_purchases?original_transaction_id=in.(${ids.map(enc).join(',')})&select=original_transaction_id,environment`);
  return ids.map((id) => ({ original_transaction_id: id, environment: (ps.find((p) => p.original_transaction_id === id)?.environment as string | undefined) ?? null }));
}
export function liveMayTakeDeps(): MayTakeDeps {
  const rest = async (path: string): Promise<any[]> => ((await sbRest(path)) ?? []) as any[];
  return {
    kindDeps: liveKindDeps(),
    env: defaultKindEnv, // throws on an unknown Stripe key: checkTie turns that into allow (alert) / unavailable (1)
    async address(uid, env) {
      try { return (await rest(`account_sites?user_id=eq.${enc(uid)}&environment=eq.${env}&select=user_id,environment,slug,holder,published_once&limit=1`))[0] ?? null; }
      catch (e: any) { if (tableMissing(e)) return null; throw e; }
    },
    async purchase(otid) { return (await rest(`ios_purchases?original_transaction_id=eq.${enc(otid)}&select=original_transaction_id,user_id,environment&limit=1`))[0] ?? null; },
    isFree: isFreeOrUnknown, // the same rule as the GET plan check (lib/account/planLive.ts): a missing table or failed read never claims the plan ended
    async purchaseOfSlug(slug) { return (await rest(`ios_purchases?site_slug=eq.${enc(slug)}&select=original_transaction_id,user_id&limit=1`))[0] ?? null; },
    // SANDBOX_TAKEOVER only (never called with the switch off).
    shopPurchases: liveShopPurchases,
    async purchaseSlug(otid) { const r = (await rest(`ios_purchases?original_transaction_id=eq.${enc(otid)}&select=site_slug&limit=1`))[0]; return r && r.site_slug !== undefined ? { site_slug: r.site_slug } : null; },
    // GUARD_CARD_FIRST only (never called with the switch off).
    stripeMode: liveStripeMode,
    webSignal: (uid, mode) => liveWebSignal(uid, mode),
    paidCardPlan: (uid, mode) => livePaidCardPlan(uid, mode),
    shopTiedTo: (uid, otid) => liveShopTiedTo(uid, otid),
    // H85 addressStepFollows only (an unpublished web-held Sandbox row at ios/publish). Loaded on first use: webInflight pulls in the web publish jobs.
    webPublishInProgress: async (uid, env) => (await import('./webInflight.js')).webPublishInProgress(uid, env),
  };
}
/** `addressStep` (H85, see addressStepAt): set only by livePublishTie. `readers`: tests only (default: the live readers, made per decision as before). */
export function liveTieDeps(opts: { sandboxTakeover?: boolean; addressStep?: boolean } = {}, readers?: MayTakeDeps): TieDeps {
  return { mode: () => guardMode(), mayTake: (uid, otid, mode) => mayTakePurchase(uid, otid, readers ?? liveMayTakeDeps(), { cardFirst: cardFirstOn(), guard: mode, sandboxTakeover: opts.sandboxTakeover !== false && sandboxTakeoverOn(), sandboxTieRules: sandboxTieRulesOn(), sandboxIgnoreTestWeb: sandboxIgnoreTestWebOn(), ...(opts.addressStep === true ? { addressStepFollows: true } : {}) }), report: (info) => reportBlocked(info) };
}

/**
 * SANDBOX_TAKEOVER applies at every tie point except Move (ios/transfer link and move) and Restore (ios/site): neither is a first purchase, and
 * neither moves the account's address row, which would stay on the old purchase's slug.
 */
export const takeoverAt = (where: string): boolean => !/^ios\/(transfer|site)\b/.test(where);
/** H85: the tie points followed by an address step that can refuse (only POST /api/ios/publish; see addressStepFollows). A Move's address carry (transferLive moveAddress) never refuses. */
export const addressStepAt = (where: string): boolean => /^ios\/publish\b/.test(where);

/** The dep flows take: (uid, otid, where) -> decision. Live wiring. */
export const liveTie = (uid: string, otid: string, where: string): Promise<TieDecision> => closeCheckoutAfterTie(checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where) })), uid, otid);
/**
 * POST /api/ios/publish's live tie: liveTie, plus H85's addressStepFollows where the address step follows the decision (addressStepAt).
 * Like liveTie, an 'allow' closes the account's open web Checkout page with WEB_CHECKOUT_FIXES=1 (H97: publish is a tie point too).
 */
export const livePublishTie = (uid: string, otid: string, where: string): Promise<TieDecision> => closeCheckoutAfterTie(checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where), addressStep: addressStepAt(where) })), uid, otid);
/**
 * The same questions asked only to word an answer (a probe), never followed by a tie: an 'allow' here ties nothing, so no web Checkout page is
 * closed (H97 applies to real ties only). Used by SECOND_APPLE_ID_ADVICE (publish) and the Move probe (transfer).
 */
export const liveTieProbe = (uid: string, otid: string, where: string): Promise<TieDecision> => checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where) }));
export const livePublishTieProbe = (uid: string, otid: string, where: string): Promise<TieDecision> => checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where), addressStep: addressStepAt(where) }));

/**
 * WEB_CHECKOUT_FIXES=1 (H97): an 'allow' is the tie, so the account's open web Checkout page (opened before the Apple purchase) is closed
 * (lib/webApp/checkoutFixes.ts closeCheckoutOnTie: best effort, capped, never throws, matching Stripe mode only). The decision is never
 * changed. 'refuse' and 'unavailable' tie nothing and close nothing. Off: the decision as checkTie gave it, nothing else is read.
 */
export async function closeCheckoutAfterTie(decision: Promise<TieDecision>, uid: string, otid: string,
  close: (uid: string, otid: string) => Promise<unknown> = closeCheckoutOnTie, on: () => boolean = webCheckoutFixesOn): Promise<TieDecision> {
  const d = await decision;
  if (d.action === 'allow' && on()) {
    try { await close(uid, otid); } catch (e: any) { console.error('[one-site] closing the web Checkout page after a tie failed (best effort):', e?.message || e); }
  }
  return d;
}
export type TieCheck = (uid: string, otid: string, where: string) => Promise<TieDecision>;
