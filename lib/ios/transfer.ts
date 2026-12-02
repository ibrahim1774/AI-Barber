// POST /api/ios/transfer { transactionId, confirm? } (Bearer required). 2026-10-26, DECIDED by the owner:
// a subscription follows the Apple ID. The signed-in account may take a subscription that is linked to
// another account, but ONLY after an explicit confirmation that says the other account's website goes
// offline. Payment still gates everything: the move needs an active, Apple-verified, unrevoked transaction.
// Nothing moves silently.
//
// REVISION 2 (2026-10-26): the WHOLE BUSINESS moves; nothing goes offline and nothing is deleted.
// Order is the contract:
//   proof of device (Apple-signed JWS, `proof`, signedDate not older than 45 days; with PROOF_AGE_BY_PERIOD=1 a yearly plan's latest
//   transaction a year plus 45 days) when sent or when IOS_REQUIRE_TRANSFER_PROOF is on
//   verify with Apple (active, not revoked)  ->  decide  ->  [confirm:true only]
//   0. ownerToken (HMAC of the owner the user saw + otid) must match the CURRENT owner, else 409 purchase-changed
//   1. the caller already has a live site, or a shop of their own that is not this purchase's:
//      409 account-has-site, nothing changes
//   2. a move INTENT (ab_events: otid, from, to, slug) is recorded; then ONE conditional UPDATE moves
//      ios_purchases.user_id O -> caller (zero rows = 409 purchase-changed, intent cancelled). This CAS is the single
//      gate; nothing else is written unless it wins.
//   3. moveBusiness(otid, from, caller, slug): ONLY rows owned by `from` are re-pointed: shop + owner member first
//      (payments cleared and audited, calendar token rotated, caller's old staff row deactivated), then the sites copy.
//      Idempotent. The "already the caller's" branch (a retry) and the plan GET/refresh, publish and shop-setup hooks
//      FINISH a move only when its intent row exists, and never undo anything.
// ios_domains is keyed by the otid and stays. Push tokens are NOT moved (they belong to the device owner).
// No PII in logs: last 4 of the otid and 8-char account id prefixes.
import { VerifyFailure, isActive, type DecodedTransaction, type IosEnv, type VerifiedTx } from './appleVerify.js';
import type { PurchasesRepo } from './purchases.js';
import { timingSafeEqual } from 'node:crypto';
import type { MoveIntents } from './moveIntent.js';
import { hasLiveSite, otherAccountBody, siteUrlOf, type BindingOwner } from './ownership.js';
import type { TieCheck, TieDecision } from '../account/mayTake.js';
import { guardMode } from '../account/sites.js';
import { IOS_PRODUCT_IDS } from './tiers.js';

/**
 * MOVE_BLOCK_BEFORE_CONFIRM=1 (H14, default off): the probe (no `confirm`) of a purchase linked to another account answers 409
 * move-blocked-web-account itself whenever the confirmed call would, instead of 409 confirm-required (the app showed "Move here", then the
 * refusal): GATE_ANY_SOURCE=1 with a web or mixed receiver or giver, or ONE_SITE_GUARD=1 (with a tie dep) with a web or mixed receiver that
 * no account-has-site check answers first (the confirm step's guard refuses exactly those). Read only: the kind (and, for the guard case, the
 * same live-site and shop reads as the confirm step); the guard itself is not asked, since it records. A failed read: confirm-required as today.
 */
export const moveBlockBeforeConfirmOn = (): boolean => process.env.MOVE_BLOCK_BEFORE_CONFIRM === '1';

export interface TransferDeps {
  verify(transactionId: string): Promise<VerifiedTx>;
  repo: PurchasesRepo;
  /** The account behind a bearer token (null = invalid; throws on an outage). */
  userOf(token: string): Promise<{ id: string } | null>;
  /** Masked-hint lookup (account id -> email). Absent: ownerHint null. */
  emailOf?(userId: string): Promise<string | null>;
  /** Legacy unlinked purchase with a bound slug: who owns the shop/site (see ownership.ts). */
  bindingOwner?(row: import('./purchases.js').PurchaseRow): Promise<BindingOwner>;
  /** The address to show for a slug (the stamped URL when known). Absent: the computed one. */
  siteUrlFor?(slug: string): Promise<string>;
  /** Per-caller write limit. Throws -> fail CLOSED (503). */
  allow(callerId: string): Promise<boolean>;
  /** Clock (ms). */
  now(): number;
  /** Does a shop hang off this purchase, and does it hold payment settings (a Stripe account or manual handles)? Shown in the confirmation. Absent: both false. */
  shopSummary?(otid: string): Promise<{ hasShop: boolean }>;
  /** The caller's own shop, if any (ab_shops has one row per owner). */
  shopOf?(userId: string): Promise<{ id: string; ios_otid: string | null } | null>;
  /** GATE_ANY_SOURCE only: an account's kind reading (lib/account/kind.ts). Absent: no kind refusal. Throws -> fail closed (503). */
  kindOf?(userId: string, env: 'Production' | 'Sandbox'): Promise<{ kind: 'web' | 'apple' | 'mixed' | 'neither'; holdsWebAddress: boolean; holdsAppleAddress: boolean }>;
  /** ONE_SITE_GUARD: "may this account take this purchase?" (lib/account/mayTake.ts), asked before the purchase is linked or moved to the caller. Absent or off: today's behaviour. */
  tie?: TieCheck;
  /** Move intents (ab_events): recorded BEFORE the CAS; a retry finishes a move only when one exists. */
  intents: MoveIntents;
  /**
   * Move the business of this purchase from `from` to `to`: ONLY rows owned by `from` are re-pointed (the shop and
   * its owner member first, then the sites copy), payments settings are cleared and audited, the owner calendar
   * token is rotated. Idempotent; never deletes. Throws on failure (a retry finishes it).
   */
  moveBusiness(otid: string, from: string, to: string, slug: string | null): Promise<void>;
  /** Proof of device: verify an Apple-signed transaction JWS (StoreKit 2 jwsRepresentation). Throws if the signature/bundle/environment is wrong. */
  decodeProof(env: IosEnv, jws: string): Promise<DecodedTransaction>;
  /** Expected bundle id (APPLE_BUNDLE_ID). */
  bundleId: string;
  /** IOS_REQUIRE_TRANSFER_PROOF. Default false. */
  requireProof: boolean;
  /** Opaque token bound to (owner, otid): HMAC with a server secret. Deterministic. */
  ownerToken(ownerId: string, otid: string): string;
}

export type TransferResult =
  | { status: 200; body: { moved: boolean; linked: true } }
  | { status: 409; body: { error: 'confirm-required'; ownerHint: string | null; hasLiveSite: boolean; hasShop: boolean; ownerToken: string; siteUrl?: string } }
  | { status: 409; body: { error: 'account-has-site'; slug: string; reason: 'site' | 'shop' } }
  | { status: 409; body: { error: 'purchase-changed' } }
  | { status: 409; body: { error: 'move-in-progress' } }
  | { status: 409; body: { error: 'move-blocked-web-account'; message: string } }
  | { status: 409; body: { error: 'purchase-other-account'; hint: string | null; ownerHint: string | null; hasLiveSite: boolean } }
  | { status: 402; body: { error: 'subscription-inactive'; reason?: 'revoked' } }
  | { status: 400; body: { error: 'proof-required' } }
  | { status: 403; body: { error: 'proof-invalid' } }
  | { status: 400 | 401 | 404 | 429 | 503; body: { error: string } };

/** StoreKit hands back the JWS signed at purchase/renewal time, so it can be weeks old: 45 days covers a monthly renewal plus slack. */
export const PROOF_MAX_AGE_MS = 45 * 24 * 60 * 60 * 1000;
/** PROOF_AGE_BY_PERIOD (H13): a yearly site plan's latest transaction may be signed up to a (leap) year plus the same 45 days ago. */
export const PROOF_MAX_AGE_YEARLY_MS = (366 + 45) * 24 * 60 * 60 * 1000;
/**
 * PROOF_AGE_BY_PERIOD=1 (H13, default off): the proof's age limit follows the plan's period. A proof that is Apple's LATEST transaction of the
 * purchase (latestTransactionId, so an old renewal is still refused) for a YEARLY site product may be up to PROOF_MAX_AGE_YEARLY_MS old, so a
 * yearly subscriber can Move more than 45 days after the purchase or renewal. Monthly products, the fallback without latestTransactionId and
 * every other check keep PROOF_MAX_AGE_MS. Off: 45 days for every proof.
 */
export const proofAgeByPeriodOn = (): boolean => process.env.PROOF_AGE_BY_PERIOD === '1';
const isYearlySiteProduct = (productId: string | undefined): boolean => !!productId && IOS_PRODUCT_IDS.includes(productId) && productId.endsWith('.yearly');
const PROOF_FUTURE_SKEW_MS = 5 * 60 * 1000;

const VERIFY_STATUS = { 'not-found': 404, 'bad-bundle': 400, 'bad-product': 400, 'apple-unavailable': 503 } as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const unavailable: TransferResult = { status: 503, body: { error: 'temporarily-unavailable' } };
const short = (id: string | null | undefined) => (id ? id.slice(0, 8) : 'none');

const bearer = (h: unknown): string => {
  const v = Array.isArray(h) ? h[0] : h;
  return typeof v === 'string' ? v.replace(/^Bearer\s+/i, '').trim() : '';
};

export async function runTransfer(input: unknown, deps: TransferDeps, ctx: { authorization?: unknown } = {}): Promise<TransferResult> {
  // 1. Who is asking. Only a verified Supabase bearer identifies the caller (nothing in the body does).
  const token = bearer(ctx.authorization);
  if (!token) return { status: 401, body: { error: 'unauthorized' } };
  let caller: string;
  try {
    const user = await deps.userOf(token);
    if (!user?.id || !UUID_RE.test(user.id)) return { status: 401, body: { error: 'unauthorized' } };
    caller = user.id;
  } catch (e: any) {
    console.error('[ios/transfer] account lookup failed:', e?.message || e);
    return unavailable;
  }

  const b = input && typeof input === 'object' ? (input as { transactionId?: unknown; confirm?: unknown; ownerToken?: unknown; proof?: unknown }) : {};
  const transactionId = typeof b.transactionId === 'string' ? b.transactionId.trim() : '';
  if (!transactionId || transactionId.length > 64) return { status: 400, body: { error: 'bad-request' } };
  // Only a real boolean true confirms; "true", 1 and friends are a malformed request, never a yes.
  if (b.confirm !== undefined && b.confirm !== null && typeof b.confirm !== 'boolean') return { status: 400, body: { error: 'bad-request' } };
  const confirm = b.confirm === true;
  if (b.ownerToken !== undefined && b.ownerToken !== null && (typeof b.ownerToken !== 'string' || b.ownerToken.length > 200)) return { status: 400, body: { error: 'bad-request' } };
  const sentToken = typeof b.ownerToken === 'string' ? b.ownerToken : '';
  if (b.proof !== undefined && b.proof !== null && typeof b.proof !== 'string') return { status: 400, body: { error: 'bad-request' } };
  const proof = typeof b.proof === 'string' ? b.proof.trim() : '';
  if (proof.length > 16_384) return { status: 403, body: { error: 'proof-invalid' } };

  // 2. Rate limit (per account), fail closed.
  try {
    if (!(await deps.allow(caller))) return { status: 429, body: { error: 'rate-limited' } };
  } catch (e: any) {
    console.error('[ios/transfer] rate limiter failed, refusing (fail closed):', e?.message || e);
    return unavailable;
  }

  // 3. Proof of payment, exactly as publish / claim-start.
  const checkedAt = deps.now();
  let tx: VerifiedTx;
  try {
    tx = await deps.verify(transactionId);
  } catch (e) {
    if (e instanceof VerifyFailure) return { status: VERIFY_STATUS[e.code], body: { error: e.code } };
    console.error('[ios/transfer] verify threw unexpectedly:', (e as Error)?.message || e);
    return { status: 503, body: { error: 'apple-unavailable' } };
  }
  const inactive: TransferResult | null = tx.revoked
    ? { status: 402, body: { error: 'subscription-inactive', reason: 'revoked' } }
    : !isActive(tx, checkedAt) ? { status: 402, body: { error: 'subscription-inactive' } } : null;

  const otid = tx.originalTransactionId;
  const tag = `otid=${otid.slice(-4)}`;

  // 3b. Proof that the DEVICE holds this entitlement: an Apple-signed transaction JWS. Required when
  // IOS_REQUIRE_TRANSFER_PROOF is on; when off a bare transactionId still works, but a proof that IS sent
  // must be valid. Checked before anything is read from or written to our tables.
  if (!proof) {
    if (deps.requireProof) return { status: 400, body: { error: 'proof-required' } };
  } else {
    try {
      const d = await deps.decodeProof(tx.environment, proof);
      // N2: the JWS must be the purchase's LATEST transaction (Apple's status check), so an old renewal's JWS is useless.
      const latestOk = (x: DecodedTransaction) => tx.latestTransactionId
        ? x.transactionId === tx.latestTransactionId
        : typeof x.expiresDate === 'number' && x.expiresDate > checkedAt;
      const age = checkedAt - (d.signedDate ?? NaN); // negative = signed in the future
      // PROOF_AGE_BY_PERIOD (H13): Apple's latest transaction of a yearly site plan gets a yearly window; everything else keeps 45 days.
      const maxAge = proofAgeByPeriodOn() && !!tx.latestTransactionId && d.transactionId === tx.latestTransactionId && isYearlySiteProduct(d.productId)
        ? PROOF_MAX_AGE_YEARLY_MS : PROOF_MAX_AGE_MS;
      const ok = d.originalTransactionId === otid && d.bundleId === deps.bundleId
        && d.environment === tx.environment && latestOk(d) && Number.isFinite(age) && age <= maxAge && age >= -PROOF_FUTURE_SKEW_MS;
      if (!ok) {
        console.warn(`ios-transfer ${tag} proof rejected`);
        return { status: 403, body: { error: 'proof-invalid' } };
      }
    } catch (e) {
      if (e instanceof VerifyFailure && e.code === 'apple-unavailable') {
        console.error('[ios/transfer] proof verifier unavailable:', e.message);
        return unavailable;
      }
      console.warn(`ios-transfer ${tag} proof rejected`);
      return { status: 403, body: { error: 'proof-invalid' } };
    }
  }
  const { repo } = deps;
  if (!repo.transferUser || !repo.liveSitesOfUser) return unavailable;
  // Finishes an unfinished move of THIS caller (an intent row exists and the CAS already won). Moves data only,
  // never entitlement, so it also runs for a purchase that has lapsed meanwhile. Null = nothing to finish.
  const finishOwn = async (row: { user_id: string | null; site_slug: string | null }): Promise<boolean> => {
    if (row.user_id !== caller) return false;
    const intent = await deps.intents.find(otid, caller);
    if (!intent) return false;
    await deps.moveBusiness(otid, intent.from, caller, row.site_slug ?? intent.slug);
    await deps.intents.finish(otid, caller);
    console.log(`ios-transfer ${tag} finished to=${short(caller)}`);
    return true;
  };

  // GATE_ANY_SOURCE: a web or mixed account never gives or receives a purchase (a web account's site is not a purchase's business).
  // Only kinds web and mixed are refused here. An Apple receiver that holds a site or a shop gets today's account-has-site from the
  // checks below, exactly as before. Off: never called.
  const webBlock = async (account: string): Promise<boolean> => {
    if (process.env.GATE_ANY_SOURCE !== '1' || !deps.kindOf) return false;
    const r = await deps.kindOf(account, tx.environment); // the purchase's own environment (as mayTake and tryTake), never the Stripe key's
    return r.kind === 'web' || r.kind === 'mixed';
  };
  // ONE_SITE_GUARD. The plan gives no body for transfer, so the existing ones are reused (decision, flagged in the report): a web or mixed
  // account gets the same answer as the GATE_ANY_SOURCE block; an account whose address sits on another purchase gets account-has-site
  // (reason 'site') with that address, as the check just above does for a live site.
  const tieRefusal = async (account: string, where: string): Promise<TransferResult | null> => {
    if (!deps.tie) return null;
    const t: TieDecision = await deps.tie(account, otid, where);
    if (t.action === 'allow') return null;
    if (t.action === 'unavailable') return unavailable;
    return t.reason === 'other-apple-id' ? { status: 409, body: { error: 'account-has-site', slug: t.slug, reason: 'site' } } : blocked;
  };
  const blocked: TransferResult = { status: 409, body: { error: 'move-blocked-web-account', message: 'This subscription cannot be moved to or from an account that has a website made on the web. Contact support and we will sort it out.' } };

  try {
    if (inactive) {
      const cur = await repo.get(otid);
      if (cur) {
        try { await finishOwn(cur); } catch (e: any) { console.error(`ios-transfer ${tag} finisher failed:`, e?.message || e); }
      }
      return inactive;
    }
    const row = await repo.upsertVerified(tx, { checkedAt });
    // A revocation recorded by Apple's notification that this active answer did not supersede.
    if (row.revoked_at) {
      try { await finishOwn(row); } catch (e: any) { console.error(`ios-transfer ${tag} finisher failed:`, e?.message || e); }
      return { status: 402, body: { error: 'subscription-inactive', reason: 'revoked' } };
    }

    // Already the caller's: idempotent.
    if (row.user_id === caller) {
      // Finish an earlier attempt of THIS caller's move, only when its intent row exists (idempotent, never undoes).
      // Without an intent row nothing is touched, whoever owns the shop or site of this otid.
      try {
        await finishOwn(row);
      } catch (e: any) {
        console.error(`ios-transfer ${tag} ALERT: finishing the move failed (a retry finishes it):`, e?.message || e);
        return unavailable;
      }
      return { status: 200, body: { moved: false, linked: true } };
    }

    const mine = async () => (await repo.liveSitesOfUser!(caller)).find((r) => r.original_transaction_id !== otid && r.site_slug);
    // The caller's own shop that is not this purchase's (one shop per account).
    const ownShop = async () => {
      const sh = deps.shopOf ? await deps.shopOf(caller) : null;
      return !!sh && sh.ios_otid !== otid;
    };
    // MOVE_BLOCK_BEFORE_CONFIRM (H14): would the confirmed call answer move-blocked-web-account? The confirm step's own order: webBlock (both
    // accounts), then the account-has-site checks (they answer first, so the probe stays confirm-required for them), then the guard, which
    // refuses a web or mixed receiver at ONE_SITE_GUARD=1. Never throws: a failed read keeps today's confirm-required (the confirm step decides).
    const blockedAtProbe = async (ownerId: string): Promise<boolean> => {
      try {
        if ((await webBlock(caller)) || (await webBlock(ownerId))) return true;
        if (!deps.tie || !deps.kindOf || guardMode() !== 'enforce') return false;
        if ((await mine()) || (await ownShop())) return false;
        const k = await deps.kindOf(caller, tx.environment);
        return k.kind === 'web' || k.kind === 'mixed';
      } catch (e: any) {
        console.error(`ios-transfer ${tag} MOVE_BLOCK_BEFORE_CONFIRM: a read failed at the probe, confirm-required as today:`, e?.message || e);
        return false;
      }
    };

    // Unlinked: link it to the caller (the atomic setUserIfUnlinked decides a race).
    if (!row.user_id) {
      // A legacy slug bound to someone else's shop/site is theirs (same rule as publish).
      if (row.site_slug) {
        const owner = deps.bindingOwner ? await deps.bindingOwner(row) : 'ambiguous';
        if (owner && owner !== caller) {
          return { status: 409, body: await otherAccountBody(deps.emailOf, owner === 'ambiguous' ? null : owner, row) };
        }
      }
      if (await webBlock(caller)) return blocked;
      const has = await mine();
      if (has) return { status: 409, body: { error: 'account-has-site', slug: has.site_slug as string, reason: 'site' } };
      const noTie = await tieRefusal(caller, 'ios/transfer link');
      if (noTie) return noTie;
      if (await repo.setUserIfUnlinked(otid, caller)) {
        console.log(`ios-transfer ${tag} from=none to=${short(caller)} (linked)`);
        return { status: 200, body: { moved: false, linked: true } };
      }
      const again = await repo.get(otid);
      if (again?.user_id === caller) return { status: 200, body: { moved: false, linked: true } };
      return { status: 409, body: { error: 'purchase-changed' } }; // someone linked it between our read and now
    }

    // Linked to another account O.
    const ownerId = row.user_id;
    if (!confirm) {
      // MOVE_BLOCK_BEFORE_CONFIRM (H14): a move the confirmed call would refuse as move-blocked-web-account is refused here, before "Move here".
      if (moveBlockBeforeConfirmOn() && (await blockedAtProbe(ownerId))) return blocked;
      // Writes nothing (beyond Apple's refresh above). Tells the app what to say.
      const live = hasLiveSite(row);
      const hint = (await otherAccountBody(deps.emailOf, ownerId, row)).ownerHint;
      const sum = deps.shopSummary ? await deps.shopSummary(otid) : { hasShop: false };
      return {
        status: 409,
        body: { error: 'confirm-required', ownerHint: hint, hasLiveSite: live, hasShop: sum.hasShop, ownerToken: deps.ownerToken(ownerId, otid), ...(live && row.site_slug ? { siteUrl: deps.siteUrlFor ? await deps.siteUrlFor(row.site_slug) : siteUrlOf(row.site_slug) } : {}) },
      };
    }

    // The confirmation must be for the owner the user was shown. Missing token: malformed; stale: purchase-changed.
    if (!sentToken) return { status: 400, body: { error: 'bad-request' } };
    const want = Buffer.from(deps.ownerToken(ownerId, otid));
    const got = Buffer.from(sentToken);
    if (want.length !== got.length || !timingSafeEqual(want, got)) {
      return { status: 409, body: { error: 'purchase-changed' } };
    }

    if ((await webBlock(caller)) || (await webBlock(ownerId))) return blocked;

    // a. One business per account: a caller with a live site under another purchase, or a shop of their own, is refused.
    const has = await mine();
    if (has) return { status: 409, body: { error: 'account-has-site', slug: has.site_slug as string, reason: 'site' } };
    if (await ownShop()) return { status: 409, body: { error: 'account-has-site', slug: '', reason: 'shop' } };
    // ONE_SITE_GUARD, before anything is recorded or moved (transferUser below also writes ios_purchases.user_id).
    const noTie = await tieRefusal(caller, 'ios/transfer move');
    if (noTie) return noTie;

    // b0. An earlier move of this purchase to a DIFFERENT account whose business move is unfinished must be
    // finished first (its `from` would otherwise be overwritten by this one).
    const open = await deps.intents.pendingForOtid(otid);
    if (open.some((i) => i.to !== caller && i.to === ownerId)) return { status: 409, body: { error: 'move-in-progress' } };

    // b. Record the intent (WHO the business moves from) BEFORE the gate, so a retry can finish it.
    await deps.intents.begin({ otid, from: ownerId, to: caller, slug: row.site_slug });

    // c. THE gate: one conditional UPDATE. Nothing else happens unless it wins.
    if (!(await repo.transferUser(otid, ownerId, caller))) {
      console.warn(`ios-transfer ${tag} lost the race: purchase changed`);
      // Cancel the intent only if this caller is NOT the one the purchase now belongs to: a duplicate confirm
      // that lost to the caller's OWN winning request must not cancel the winner's intent.
      const now = await repo.get(otid).catch(() => null);
      if (now && now.user_id !== caller) await deps.intents.cancel(otid, caller).catch(() => {});
      return { status: 409, body: { error: 'purchase-changed' } };
    }

    // d. The business follows (rows owned by O only). The slug is re-read: a publish may have bound one meanwhile.
    try {
      const after = await repo.get(otid);
      await deps.moveBusiness(otid, ownerId, caller, after?.site_slug ?? row.site_slug);
      await deps.intents.finish(otid, caller);
    } catch (e: any) {
      console.error(`ios-transfer ${tag} ALERT: purchase moved but moving the business failed (a retry finishes it):`, e?.message || e);
      return unavailable;
    }
    console.log(`ios-transfer ${tag} from=${short(ownerId)} to=${short(caller)}`);
    return { status: 200, body: { moved: true, linked: true } };
  } catch (e) {
    console.error(`[ios/transfer] ${tag}: unexpected error:`, (e as Error)?.message || e);
    return unavailable;
  }
}
