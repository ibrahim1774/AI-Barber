// /api/shop/plan (Phase 4 tiers): the owner's current plan, as the server's gates see it.
// GET reads it; POST (right after an upgrade purchase) asks Apple for the purchase's latest
// product first, records it and links the purchase to the shop if it has none.
//
// Owner only: Authorization: Bearer <Supabase access token>. Pure flow over injected deps;
// livePlanDeps() wires Supabase and Apple for api/shop/plan.ts.
import { authenticate, liveGetUser, type GetUser } from '../bookings/auth.js';
import { isObj, type FlowResult } from '../bookings/core.js';
import { serviceClient, supabaseBookingRepo, type ShopRow } from '../bookings/repo.js';
import { userLimiter, type RateLimiter } from '../bookings/rateLimit.js';
import { VerifyFailure, isActive, lazyDefaultVerifier, type VerifiedTx } from './appleVerify.js';
import { entitlementActive, purchaseLive } from './lapse.js';
import { supabasePurchases, type PurchaseRow } from './purchases.js';
import { liveBindingOwner, liveEmailOf, otherAccountBody, type BindingOwner } from './ownership.js';
import { tierOf, type Tier } from './tiers.js';
import { gateRow, planMatchesGateOn, webAppEntitlementsOn } from '../webApp/entitlementGate.js';
import type { AccountPlan } from '../account/plan.js';
import type { PlanSiteMode } from '../account/siteMode.js';
import { linkedStillRefused, liveTie, refusedPlanLive, type TieCheck } from '../account/mayTake.js';
import { domainKeepOnOfflineOn } from './domainsRepo.js';
import { cardFirstOn } from '../account/cardFirst.js';

export interface PlanView {
  /** The shop has a purchase linked (ab_shops.ios_otid). */
  linked: boolean;
  tier: Tier | null;
  /** All false unless active. */
  entitlements: { hosting: boolean; bookings: boolean; store: boolean };
  /** Not revoked, not taken down, and not a lapsed purchase the sweep never takes down (purchaseLive). */
  active: boolean;
  expiresAt: string | null;
  takenDownAt: string | null;
  revoked: boolean;
  /**
   * Whose subscription the purchase is, from the caller's side: 'self' (linked to the caller),
   * 'other' (linked to another account: the same Apple ID under a second email), null (no purchase
   * known, or not linked yet). The purchase is the shop's, or the one named by GET ?otid=.
   */
  purchaseAccount: 'self' | 'other' | null;
  /** Only when purchaseAccount is 'other': masked email of the owning account (a***@gmail.com) or null, for the move confirmation. */
  ownerHint?: string | null;
  /** Only when purchaseAccount is 'other': the owning account has a live site on it (moving takes it offline). */
  hasLiveSite?: boolean;
}

export interface PlanDeps {
  getUser: GetUser;
  /** Finish this account's unfinished business move (moveIntent.ts). Best effort, never throws. */
  finishMove?(userId: string): Promise<unknown>;
  shopByOwner(userId: string): Promise<Pick<ShopRow, 'id' | 'ios_otid'> | null>;
  /** The full ios_purchases row (expires_at included). */
  purchase(otid: string): Promise<PurchaseRow | null>;
  verify(transactionId: string): Promise<VerifiedTx>;
  upsertVerified(tx: VerifiedTx, opts?: { checkedAt?: number }): Promise<PurchaseRow>;
  setShopOtid(shopId: string, otid: string | null): Promise<'ok' | 'taken'>;
  /** Atomic conditional link (WHERE user_id IS NULL): true = this call linked it; false = it was already linked. */
  setUserIfUnlinked(otid: string, userId: string): Promise<boolean>;
  /** The purchases linked to the caller (user_id = caller). Used only when the caller has no shop. Absent: none. */
  purchasesOfUser?(userId: string): Promise<PurchaseRow[]>;
  /** WEB_APP_ENTITLEMENTS only: the caller's web (Stripe) subscription as a gate row. Used when no iOS purchase applies. */
  webEntitlementOf?(userId: string): Promise<PurchaseRow | null>;
  /** Masked-hint lookup for a 409 (account id -> email). Absent: hint null. */
  emailOf?(userId: string): Promise<string | null>;
  /** Unlinked purchase (no user_id): which account owns the shop/site bound to it (id, 'ambiguous', null). */
  bindingOwner?(row: PurchaseRow): Promise<BindingOwner>;
  now?(): number;
  /** Is migration 015 (member title / booking_url, ab_add_member) applied? Adds `capabilities.memberProfile` to GET when present. */
  memberProfileLive?(): Promise<boolean>;
  /** ACCOUNT_PLAN_V2 only: the one plan answer (lib/account/plan.ts). Absent or throwing: GET answers as it does with the switch off. */
  accountPlan?(userId: string): Promise<AccountPlan>;
  /** Per-user write limit on POST (each call costs App Store Server API requests). Absent = none. */
  limiter?: Pick<RateLimiter, 'allow'>;
  /**
   * ONE_SITE_GUARD=1 only, GET: the account's newest UNRESOLVED refused Production purchase (a blocked_purchases ledger row of the account whose ios_purchases row is
   * still live at Apple and is not tied to the account), or null. Absent once the purchase has expired, been refunded or been tied. With GUARD_CARD_FIRST=1 a purchase
   * tied to this account also counts (reason web-account) while no shop points at it and the account is still a web account with a live card plan.
   */
  blockedPurchase?(userId: string, nowMs: number): Promise<{ reason: string; originalTransactionId: string } | null>;
  /**
   * ONE_SITE_GUARD=1 only, GET: does the account still have a live plan (a card plan or Free; lib/account/planLive.ts, the mayTake rule)? Independent of ACCOUNT_PLAN_V2.
   * With GUARD_CARD_FIRST=1 a card plan live at Stripe but not recorded yet counts too (lib/account/mayTake.ts refusedPlanLive), as in the refusal itself.
   */
  planLive?(userId: string): Promise<boolean>;
  /** ONE_SITE_GUARD: "may this account take this purchase?" (lib/account/mayTake.ts), asked before the shop link or the account link is written. Absent or off: today's behaviour. */
  tie?: TieCheck;
  /**
   * UNPAID_DRAFT_SHARE: wired by api/shop/plan.ts ONLY for a native caller (X-PB-Build) with the switch on (lib/account/siteMode.ts unpaidDraftAllowed,
   * given the plan answer's kind; false while the draft route is off). Asked only when ACCOUNT_PLAN_V2 gave the kind 'neither'. true adds `capabilities.unpaidWebDraft: true`. Absent: nothing read.
   */
  unpaidWebDraft?(userId: string): Promise<boolean>;
}

type Auth = string | string[] | undefined;

const isoOrNull = (v: string | null | undefined): string | null => {
  if (!v) return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

/**
 * The GET body. `active` and `entitlements` are exactly what the server's gates use
 * (lib/ios/lapse.ts purchaseLive / entitlementActive at `now`), so the app never shows a plan
 * the gates refuse.
 */
const accountOf = (row: PurchaseRow | null, userId: string | undefined): PlanView['purchaseAccount'] =>
  !row || !row.user_id || !userId ? null : row.user_id === userId ? 'self' : 'other';

export function planView(shop: Pick<ShopRow, 'ios_otid'>, row: PurchaseRow | null, now: number, userId?: string): PlanView {
  const linked = !!shop.ios_otid;
  const purchaseAccount = accountOf(row, userId);
  // H2: a purchase linked to ANOTHER account (the same Apple ID under a second email) grants this
  // caller nothing, even when the shop points at it.
  if (!linked || !row || purchaseAccount === 'other') {
    return {
      linked, tier: null, entitlements: { hosting: false, bookings: false, store: false },
      active: false, expiresAt: null, takenDownAt: null, revoked: false, purchaseAccount,
    };
  }
  return {
    purchaseAccount,
    linked,
    tier: tierOf(row.product_id),
    entitlements: {
      hosting: entitlementActive(row, 'hosting', now),
      bookings: entitlementActive(row, 'bookings', now),
      store: entitlementActive(row, 'store', now),
    },
    active: purchaseLive(row, now),
    expiresAt: isoOrNull(row.expires_at),
    takenDownAt: isoOrNull(row.taken_down_at),
    revoked: !!row.revoked_at,
  };
}

/**
 * The view for a shop. PLAN_MATCHES_GATE=1 (H1, default off): when the shop's tied purchase is not live and the Bookings and Store gates
 * fall back to the owner's live web plan (gateRow, which does so only with GATE_ANY_SOURCE=1), the answer is that web plan, in the same
 * shape as for a shop with no Apple link (`linked: false`). Only a tied purchase that is not live is looked past, so GATE_BEST_SOURCE never
 * changes this answer (contract 6d). Switch off, GATE_ANY_SOURCE off, no live web plan, or a failed web read (logged by gateRow): the tied
 * purchase's view, exactly as before.
 */
async function shopPlanView(shop: Pick<ShopRow, 'ios_otid'>, row: PurchaseRow | null, now: number, userId: string, deps: PlanDeps): Promise<PlanView> {
  const webOf = deps.webEntitlementOf;
  if (planMatchesGateOn() && shop.ios_otid && webOf && !purchaseLive(row, now)) {
    const g = await gateRow<PurchaseRow>({ purchase: async () => row, webEntitlementOf: (uid) => webOf(uid) }, { ios_otid: shop.ios_otid, owner_id: userId });
    if (g && g !== row) return { ...planView({ ios_otid: g.original_transaction_id }, g, now, userId), linked: false };
  }
  return planView(shop, row, now, userId);
}

/**
 * The GET view of an account with NO shop: the caller's OWN purchase (the newest live ios_purchases row with user_id = caller), else its web
 * (Stripe) plan with WEB_APP_ENTITLEMENTS=1, else nothing. `linked` stays false: it means "the shop has a purchase", and there is no shop.
 * Throws when a read fails (GET's behaviour); NO_SHOP_REFUSED_KEEPS_PLAN catches it.
 */
async function noShopView(userId: string, now: number, deps: PlanDeps): Promise<PlanView> {
  const own = deps.purchasesOfUser ? await deps.purchasesOfUser(userId) : [];
  const mine = own
    .filter((r) => r.user_id === userId && purchaseLive(r, now))
    .sort((x, y) => (Date.parse(y.expires_at ?? '') || 0) - (Date.parse(x.expires_at ?? '') || 0))[0] ?? null;
  const web = !mine && webAppEntitlementsOn() && deps.webEntitlementOf ? await deps.webEntitlementOf(userId) : null;
  const found = mine ?? web;
  return found
    ? { ...planView({ ios_otid: found.original_transaction_id }, found, now, userId), linked: false }
    : planView({ ios_otid: null }, null, now, userId);
}

/**
 * H130 NO_SHOP_REFUSED_KEEPS_PLAN=1 (read as === '1', default off): a POST /api/shop/plan whose tie the one-site guard REFUSED, for an account with
 * no shop, answers the plan GET gives that account (noShopView: its own live purchase, else its web plan), not an empty plan, so the app keeps
 * showing the plan the gates still apply. The blockedPurchase fields are added as before. A failed read keeps today's empty plan (logged), never a
 * 5xx. Only the refusal changes: an allowed, undecidable or not-active purchase answers as before. Off: today's answer.
 */
export const noShopRefusedKeepsPlanOn = (env: Record<string, string | undefined> = process.env): boolean => env.NO_SHOP_REFUSED_KEEPS_PLAN === '1';

const err = (status: number, error: string, extra: Record<string, unknown> = {}): FlowResult => ({ status, body: { error, ...extra } });
const invalidTx = () => err(400, 'invalid', { field: 'transactionId' });

/**
 * GET /api/shop/plan. With a shop: the shop's purchase. With NO shop (a signed-in account still
 * setting up Bookings / Store): the caller's OWN purchase, i.e. the newest active ios_purchases row
 * with user_id = caller. Entitlements are granted only for a purchase linked to the caller
 * (`purchaseAccount: 'self'`); a purchase linked to another account reads 'other' and grants nothing.
 * There is no way to ask about a purchase by id (the old ?otid probe is gone: it revealed another
 * purchase's link state).
 */
export async function getPlan(auth: Auth, deps: PlanDeps): Promise<FlowResult> {
  const a = await authenticate(auth, deps.getUser);
  if (a.ok === false) return { status: a.status, body: a.body };
  const now = (deps.now ?? Date.now)();
  if (deps.finishMove) await deps.finishMove(a.user.id).catch(() => {});
  const shop = await deps.shopByOwner(a.user.id);
  let view: PlanView;
  if (shop) {
    const row = shop.ios_otid ? await deps.purchase(shop.ios_otid) : null;
    // Web (Stripe) subscriber: only a shop with no iOS link, flag on. `linked` stays false (no ios_otid).
    const web = !shop.ios_otid && webAppEntitlementsOn() && deps.webEntitlementOf ? await deps.webEntitlementOf(a.user.id) : null;
    view = web
      ? { ...planView({ ios_otid: web.original_transaction_id }, web, now, a.user.id), linked: false }
      : await shopPlanView(shop, row, now, a.user.id, deps);
    if (view.purchaseAccount === 'other' && row) {
      const other = await otherAccountBody(deps.emailOf, row.user_id, row);
      view = { ...view, ownerHint: other.ownerHint, hasLiveSite: other.hasLiveSite };
    }
  } else {
    view = await noShopView(a.user.id, now, deps);
  }
  // ACCOUNT_PLAN_V2 (default off): add the one-account fields. Off: this is null and nothing below differs from before.
  const v2 = process.env.ACCOUNT_PLAN_V2 === '1' && deps.accountPlan ? await planV2Fields(a.user.id, deps.accountPlan) : null;
  // ONE_SITE_GUARD=1 (absent otherwise): the signal for a refused Apple purchase stays on the GET for as long as it is unresolved and still live at Apple, keyed by its
  // originalTransactionId so the app can show it once per purchase. Production only (the ledger rows and the purchase query are). A failed lookup adds nothing.
  let blockedExtra: Record<string, unknown> = {};
  if (process.env.ONE_SITE_GUARD === '1' && deps.blockedPurchase) {
    try {
      const b = await deps.blockedPurchase(a.user.id, now);
      // The lookup ran and succeeded: an authoritative answer. The app clears its Settings row only on "checked and none"; absent on a failed lookup or with the guard off.
      blockedExtra = { blockedPurchaseChecked: true };
      if (b) blockedExtra = { blockedPurchaseChecked: true, blockedPurchase: { reason: b.reason, originalTransactionId: b.originalTransactionId, ...(a.user.email ? { accountEmail: a.user.email } : {}), ...(b.reason !== 'other-apple-id' && deps.planLive ? { planLive: await deps.planLive(a.user.id).catch(() => true) } : {}) } };
    } catch (e: any) { console.error('[shop/plan] blocked purchase lookup failed (left out):', e?.message || e); }
  }
  // UNPAID_DRAFT_SHARE (the dep exists only for a native caller with the switch on): `capabilities.unpaidWebDraft: true` when the phone may share the
  // account's web draft. Only for the kind 'neither' from the plan answer (so only with ACCOUNT_PLAN_V2=1, and never for siteMode 'unknown'). A failed
  // read leaves the field out. Absent dep: nothing below differs from before.
  const unpaid = deps.unpaidWebDraft && v2 && (v2.fields as { kind?: unknown }).kind === 'neither' && v2.siteMode === 'device'
    ? await deps.unpaidWebDraft(a.user.id).catch(() => false) : false;
  const unpaidCap = unpaid === true ? { unpaidWebDraft: true as const } : {};
  if (!deps.memberProfileLive) return { status: 200, body: v2 ? { ...view, ...v2.fields, ...blockedExtra, capabilities: { siteMode: v2.siteMode, ...unpaidCap } } : { ...view, ...blockedExtra } };
  // A failed probe reads as "not live": the app then keeps website-only fields in site JSON.
  const memberProfile = await deps.memberProfileLive().catch(() => false);
  return { status: 200, body: { ...view, ...(v2?.fields ?? {}), ...blockedExtra, capabilities: { memberProfile, ...(v2 ? { siteMode: v2.siteMode } : {}), ...unpaidCap } } };
}

/**
 * A refused tie on the plan check, for the app (ONE_SITE_GUARD=1 only; absent otherwise, so old builds and switch-off answers are unchanged):
 * `blockedPurchase: { reason, accountEmail? }`. accountEmail is the signed-in caller's OWN email, never anyone else's.
 */
function blockedPurchaseOf(t: { reason: string; planLive?: boolean }, email: string | null | undefined, environment: string, otid?: string): { blockedPurchaseChecked?: true; blockedPurchase?: { reason: string; accountEmail?: string; planLive?: boolean; originalTransactionId?: string } } {
  // Production purchases only (the same rule as the letter): a Sandbox purchase (App Review, TestFlight) never carries the signal or the account email.
  if (process.env.ONE_SITE_GUARD !== '1' || environment !== 'Production') return {};
  return { blockedPurchaseChecked: true, blockedPurchase: { reason: t.reason, ...(otid ? { originalTransactionId: otid } : {}), ...(email ? { accountEmail: email } : {}), ...(t.planLive !== undefined ? { planLive: t.planLive } : {}) } };
}

/** The ACCOUNT_PLAN_V2 additions to the GET body. A failed lookup adds nothing (the old answer, never a 5xx). */
async function planV2Fields(userId: string, read: NonNullable<PlanDeps['accountPlan']>) {
  try {
    const p = await read(userId);
    return {
      // H56: a two-site account (kind 'mixed') also gets its web address, so the web app can find a custom domain kept while that site is offline.
      // Only with DOMAIN_KEEP_ON_OFFLINE=1 (the only reader), only for 'mixed' and only when there is one: every other answer is exactly as before.
      fields: { source: p.source, status: p.status, kind: p.kind, site: p.site, legacy: p.legacy, holderPurchaseEnded: p.holderPurchaseEnded, ...(p.kind === 'mixed' && p.webSite && domainKeepOnOfflineOn() ? { webSite: p.webSite } : {}) },
      siteMode: p.siteMode,
    };
  } catch (e: any) {
    // ACCOUNT_PLAN_V2 is on but the account could not be read: the old fields stay, and the answer says so with siteMode 'unknown' (no kind, no site). The new
    // app must not read this as "switch off" (which means device); it shows "Checking your plan. Try again." This is the ONLY place 'unknown' is produced.
    console.error('[shop/plan] account plan lookup failed:', e?.message || e);
    return { fields: {}, siteMode: 'unknown' as PlanSiteMode };
  }
}

/**
 * POST /api/shop/plan { transactionId }: verify with Apple (the latest product), record it,
 * and, when Apple says it is active, link the shop to this purchase under setup's rules
 * (409 purchase-in-use when another user owns it or another shop holds it), then return the
 * GET body. A shop linked to a different purchase is relinked: the purchase the owner just
 * paid for is the one that gates. An inactive purchase changes no link. Limited per user
 * (the write limit), failing open.
 */
export async function refreshPlan(auth: Auth, body: unknown, deps: PlanDeps): Promise<FlowResult> {
  // A signed-in account with NO shop (still setting up Bookings / Store, or one that just moved a subscription here)
  // is valid: it refreshes and links its own purchase; the shop is created later in setup.
  const a = await authenticate(auth, deps.getUser);
  if (a.ok === false) return { status: a.status, body: a.body };
  const user = a.user;
  if (deps.finishMove) await deps.finishMove(user.id).catch(() => {});
  const shopRow = await deps.shopByOwner(user.id);
  const raw = isObj(body) ? body.transactionId : undefined;
  const transactionId = typeof raw === 'string' ? raw.trim() : '';
  if (!/^\d{1,32}$/.test(transactionId)) return invalidTx();

  if (deps.limiter) {
    let allowed = true;
    try {
      allowed = await deps.limiter.allow(user.id, 'write'); // the 'user' scope
    } catch (e: any) {
      console.error('[shop/plan] rate limiter failed, allowing:', e?.message || e); // fail open
    }
    if (!allowed) return { status: 429, body: { error: 'rate-limited' }, headers: { 'Retry-After': '60' } };
  }

  const now = deps.now ?? Date.now;
  // Captured before asking Apple, so a revocation newer than this answer is never cleared.
  const checkedAt = now();
  let tx: VerifiedTx;
  try {
    tx = await deps.verify(transactionId);
  } catch (e: any) {
    if (e instanceof VerifyFailure && e.code !== 'apple-unavailable') return invalidTx();
    console.error('[shop/plan] purchase verify failed:', e?.message || e);
    return err(503, 'temporarily-unavailable');
  }
  const otid = tx.originalTransactionId;
  const row = await deps.upsertVerified(tx, { checkedAt });

  // A purchase linked to another account is 409 here (it moves only through /api/ios/transfer), whatever
  // Apple says. `error` stays 'purchase-in-use' for builds that know it; `reason` + `hint` are the new copy.
  if (row.user_id && row.user_id !== user.id) {
    const other = await otherAccountBody(deps.emailOf, row.user_id, row);
    return err(409, 'purchase-in-use', { reason: other.error, hint: other.hint, ownerHint: other.ownerHint, hasLiveSite: other.hasLiveSite });
  }
  if (!shopRow) return refreshNoShop(user.id, tx, row, now(), deps, user.email);
  let shop = shopRow;
  // An unlinked purchase whose slug/shop already belongs to another account is theirs, not this
  // caller's (the same Apple ID under a second email). Nothing attached yet: first signed-in claim wins.
  if (!row.user_id && row.site_slug && shop.ios_otid !== otid && deps.bindingOwner) {
    const owner = await deps.bindingOwner(row);
    if (owner && owner !== user.id) {
      const other = await otherAccountBody(deps.emailOf, owner === 'ambiguous' ? null : owner, row);
      return err(409, 'purchase-in-use', { reason: other.error, hint: other.hint, ownerHint: other.ownerHint, hasLiveSite: other.hasLiveSite });
    }
  }
  // Only a live purchase (Apple: active or billing grace) may take over the shop's link. An
  // expired, revoked or retrying one (an old Apple ID, a stale transaction) leaves the shop
  // exactly as it was, and the current plan comes back.
  if (!isActive(tx, now())) {
    const current = shop.ios_otid ? (shop.ios_otid === otid ? row : await deps.purchase(shop.ios_otid)) : null;
    return { status: 200, body: await shopPlanView(shop, current, now(), user.id, deps) };
  }
  // ONE_SITE_GUARD: asked before the shop link or the account link is written. Not allowed (or undecidable): nothing is tied and the
  // account's current plan comes back, exactly as for a purchase that is not live. An already-linked purchase is allowed, except with
  // GUARD_CARD_FIRST=1 and ONE_SITE_GUARD=1 on a web account with a live card plan (lib/account/mayTake.ts). A shop already tied to an
  // already-linked purchase ties nothing new, so it is not asked.
  if (deps.tie && (shop.ios_otid !== otid || !row.user_id)) {
    const t = await deps.tie(user.id, otid, 'shop/plan');
    // Undecidable (a blip): 503, so a new Apple payer is not shown "no plan" for a moment. A real refusal keeps the 200 with the current plan.
    if (t.action === 'unavailable') return err(503, 'temporarily-unavailable');
    if (t.action !== 'allow') {
      const current = shop.ios_otid ? (shop.ios_otid === otid ? row : await deps.purchase(shop.ios_otid)) : null;
      return { status: 200, body: { ...(await shopPlanView(shop, current, now(), user.id, deps)), ...blockedPurchaseOf(t, user.email, tx.environment, otid) } };
    }
  }
  // The shop link first: when another shop already holds this purchase ('taken') nothing is linked.
  const before = shop.ios_otid;
  if (before !== otid) {
    if ((await deps.setShopOtid(shop.id, otid)) === 'taken') return err(409, 'purchase-in-use');
    shop = { ...shop, ios_otid: otid };
  }
  let linkedRow = row;
  if (!row.user_id) {
    try {
      if (await deps.setUserIfUnlinked(otid, user.id)) {
        linkedRow = { ...row, user_id: user.id };
      } else {
        // Lost the race (a publish, Restore or setup linked it between our read and now): re-decide.
        // Someone else's: 409, and the shop link is put back so nothing of theirs is left behind.
        const again = await deps.purchase(otid);
        if (again?.user_id && again.user_id !== user.id) {
          if (before !== otid) await deps.setShopOtid(shop.id, before).catch((e: any) => console.error('[shop/plan] shop link revert failed:', e?.message || e));
          const other = await otherAccountBody(deps.emailOf, again.user_id, again);
          return err(409, 'purchase-in-use', { reason: other.error, hint: other.hint, ownerHint: other.ownerHint, hasLiveSite: other.hasLiveSite });
        }
        if (again) linkedRow = again;
      }
    } catch (e: any) {
      // Best effort: the ios_otid unique index already stops a second shop on this purchase.
      console.error('[shop/plan] linking purchase to account failed:', e?.message || e);
    }
  }
  return { status: 200, body: await shopPlanView(shop, linkedRow, now(), user.id, deps) };
}

/**
 * POST for an account with no shop: the purchase is the caller's own when it is linked to them; an unlinked,
 * active one is linked to them (unless its bound slug belongs to someone else's shop). Returns the same view GET
 * gives a no-shop account (`linked` stays false: there is no shop to link).
 */
async function refreshNoShop(userId: string, tx: VerifiedTx, row: PurchaseRow, nowMs: number, deps: PlanDeps, email: string | null = null): Promise<FlowResult> {
  let blocked: { blockedPurchase?: unknown } = {};
  let refused = false;
  let mine = row.user_id === userId ? row : null;
  if (!mine && !row.user_id && isActive(tx, nowMs)) {
    if (row.site_slug && deps.bindingOwner) {
      const owner = await deps.bindingOwner(row);
      if (owner && owner !== userId) {
        const other = await otherAccountBody(deps.emailOf, owner === 'ambiguous' ? null : owner, row);
        return err(409, 'purchase-in-use', { reason: other.error, hint: other.hint, ownerHint: other.ownerHint, hasLiveSite: other.hasLiveSite });
      }
    }
    // ONE_SITE_GUARD: not allowed (or undecidable): nothing is linked, the answer is the one a purchase that is not theirs gets.
    const t = deps.tie ? await deps.tie(userId, row.original_transaction_id, 'shop/plan (no shop)') : null;
    if (t?.action === 'unavailable') return err(503, 'temporarily-unavailable');
    if (t && t.action === 'refuse') { refused = true; blocked = blockedPurchaseOf(t, email, tx.environment, tx.originalTransactionId); }
    try {
      if (t && t.action !== 'allow') { /* tie nothing */ }
      else if (await deps.setUserIfUnlinked(row.original_transaction_id, userId)) mine = { ...row, user_id: userId };
      else {
        const again = await deps.purchase(row.original_transaction_id);
        if (again?.user_id && again.user_id !== userId) {
          const other = await otherAccountBody(deps.emailOf, again.user_id, again);
          return err(409, 'purchase-in-use', { reason: other.error, hint: other.hint, ownerHint: other.ownerHint, hasLiveSite: other.hasLiveSite });
        }
        if (again?.user_id === userId) mine = again;
      }
    } catch (e: any) {
      console.error('[shop/plan] linking purchase to account failed:', e?.message || e);
    }
  }
  let view = mine && purchaseLive(mine, nowMs)
    ? { ...planView({ ios_otid: mine.original_transaction_id }, mine, nowMs, userId), linked: false }
    : planView({ ios_otid: null }, null, nowMs, userId);
  // H130: a refused tie answers the account's plan as GET gives it, not an empty one (NO_SHOP_REFUSED_KEEPS_PLAN).
  if (refused && noShopRefusedKeepsPlanOn()) {
    try { view = await noShopView(userId, nowMs, deps); }
    catch (e: any) { console.error('[shop/plan] refused tie: the account plan could not be read, answered empty as before:', e?.message || e); }
  }
  return { status: 200, body: { ...view, ...blocked } };
}

/** Real dependencies for api/shop/plan.ts (service-role Supabase, Apple). */
export function livePlanDeps(): PlanDeps {
  const client = serviceClient();
  const shops = supabaseBookingRepo(client);
  const purchases = supabasePurchases(client);
  return {
    getUser: liveGetUser(client),
    finishMove: async (u) => (await import('./transferLive.js')).liveFinishMoves(u),
    shopByOwner: (uid) => shops.shopByOwner(uid),
    purchase: (otid) => purchases.get(otid),
    purchasesOfUser: (uid) => purchases.ofUser!(uid),
    webEntitlementOf: (uid) => shops.webEntitlementOf!(uid),
    // Lazy: missing Apple env vars surface as a mapped 503, not a crash at wiring time.
    verify: lazyDefaultVerifier(),
    upsertVerified: (tx, opts) => purchases.upsertVerified(tx, opts),
    setShopOtid: (id, otid) => shops.setShopOtid(id, otid),
    setUserIfUnlinked: (otid, uid) => purchases.setUserIfUnlinked(otid, uid),
    emailOf: liveEmailOf,
    bindingOwner: liveBindingOwner,
    now: Date.now,
    memberProfileLive: () => shops.memberProfileLive(),
    limiter: userLimiter,
    accountPlan: async (uid) => (await import('../account/plan.js')).accountPlan(uid),
    tie: liveTie,
    planLive: (uid) => refusedPlanLive(uid, 'Production'),
    async blockedPurchase(uid, nowMs) {
      const { sbRest } = await import('../webApp/webAppServer.js');
      let rows: any[];
      try { rows = (await sbRest(`blocked_purchases?user_id=eq.${encodeURIComponent(uid)}&select=original_transaction_id,reason,first_seen_at&order=first_seen_at.desc&limit=20`)) ?? []; }
      catch (e: any) { if (e?.status === 404) return null; throw e; } // no ledger table: nothing refused yet
      const refused = rows.filter((r) => typeof r.original_transaction_id === 'string' && !r.original_transaction_id.includes(':')); // not the web-publish: / apple-publish: rows
      if (!refused.length) return null;
      const ids = refused.map((r) => encodeURIComponent(r.original_transaction_id)).join(',');
      const ps: any[] = (await sbRest(`ios_purchases?original_transaction_id=in.(${ids})&environment=eq.Production&select=original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at,user_id`)) ?? [];
      // Unresolved = still live at Apple, tied to NO account (user_id null) and not the link of any shop: a purchase now tied to anyone is resolved, never "cancel it"
      // (one exception, GUARD_CARD_FIRST (a) below).
      const shopLinked: any[] = (await sbRest(`ab_shops?ios_otid=in.(${ids})&select=ios_otid`)) ?? [];
      const linked = new Set(shopLinked.map((s) => s.ios_otid as string));
      const live = new Map(ps.filter((p) => p.user_id == null && !linked.has(p.original_transaction_id) && purchaseLive(p, nowMs)).map((p) => [p.original_transaction_id as string, p]));
      // GUARD_CARD_FIRST (a): a purchase tied to THIS account that a tie point refused because the account pays a card plan stays unresolved
      // while it is live, no shop points at it, and the same check still refuses it (lib/account/mayTake.ts linkedStillRefused: local rows only,
      // never Stripe; a failed read throws, so the signal is left out and the app keeps its row). Its reason is web-account, as that refusal's.
      // Switch off: none, so the answer and the reads are exactly the above.
      const mine = cardFirstOn()
        ? new Set(ps.filter((p) => p.user_id === uid && !linked.has(p.original_transaction_id) && purchaseLive(p, nowMs)).map((p) => p.original_transaction_id as string))
        : new Set<string>();
      for (const r of refused) {
        if (live.has(r.original_transaction_id)) return { reason: r.reason as string, originalTransactionId: r.original_transaction_id as string };
        if (mine.has(r.original_transaction_id) && (await linkedStillRefused(uid, r.original_transaction_id, 'Production'))) return { reason: 'web-account', originalTransactionId: r.original_transaction_id as string };
      }
      return null;
    },
  };
}
