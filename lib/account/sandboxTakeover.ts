// SANDBOX_TAKEOVER (H84; read as === '1', default off). The App Store demo account: the first Sandbox Apple ID that publishes on it binds the
// account's one site, and every later reviewer (another device, another review round, another Sandbox Apple ID) paid and got "already runs a
// live website" / "different Apple ID". With the switch on, a NEW Sandbox purchase may take over such an account exactly as a first purchase
// would, but only when EVERY other bound purchase of the account (removed ones included) is a Sandbox purchase that is no longer live.
//   - A Production purchase never takes over, and a Production row is never displaced: ANY other Production purchase of the account (with a site
//     or not, live or not; for example a paying one the shop is tied to before it has a site) means no takeover.
//   - Any other purchase of the account whose environment is missing or unknown means no takeover.
//   - A shop of the account tied to another purchase that is not Sandbox (linked to the account or not) means no takeover, and so does a full
//     page of the account's purchases (50 rows). The callers apply both: mayTake (every tie point) and publish's own check read the same shop
//     links (lib/account/mayTake.ts liveShopPurchases) and the same page size.
//   - Only a purchase with no slug of its own takes over (a true first bind; the callers check it): a bound one would keep its own slug while the
//     account's address row stayed on the old purchase's slug.
//   - A Sandbox purchase of the account with no site does not stop it (a first purchase is not stopped by one either).
//   - "No longer live": revoked, or expired at least GRACE_MS ago (lib/ios/lapse.ts isLapsed), from the stored expiry. taken_down_at alone does
//     NOT count: the owner's "take my website offline" stamps it on a subscription that is still paying (that purchase could publish again), and a
//     sweep takedown already means expired or revoked.
//   - Nothing on the old purchase is written: it keeps its account link and its slug (a bound slug is permanent). The new purchase binds a slug of
//     its own, and the account's Sandbox address row (account_sites, holder apple) is moved to it.
// Off: nothing here is called and nothing new is read or written.
import { isLapsed } from '../ios/lapse.js';

export const sandboxTakeoverOn = (env: Record<string, string | undefined> = process.env): boolean => env.SANDBOX_TAKEOVER === '1';

/** The purchase fields the rule reads (an ios_purchases row, or the kind facts' ApplePurchaseFact). */
export interface TakeoverRow {
  original_transaction_id?: string | null;
  environment?: string | null;
  site_slug?: string | null;
  expires_at?: string | null;
  revoked_at?: string | null;
  taken_down_at?: string | null;
}

/** A Sandbox purchase that is no longer live (revoked, or expired at least GRACE_MS ago; taken_down_at alone is not). Any other environment: false. */
export function endedSandbox(row: TakeoverRow, now: number): boolean {
  if (row.environment !== 'Sandbox') return false;
  return isLapsed({ expires_at: row.expires_at ?? null, revoked_at: row.revoked_at ?? null }, now);
}

/**
 * The account's other bound purchases (a slug, not `otid`) when the purchase `otid` of environment `env` may take the account over: `env` is
 * 'Sandbox', every other purchase of the account (with a slug or not) is a Sandbox one, there is at least one other bound purchase, and every
 * bound one has ended. null otherwise. `rows`: ALL the account's purchases (a caller that read a full page passes none: maybe more).
 */
export function sandboxTakeoverOf<T extends TakeoverRow>(otid: string, env: string | null | undefined, rows: T[], now: number): T[] | null {
  const c = sandboxTakeoverCheck(otid, env, rows, now);
  return c.bound ?? null;
}

/** Which part of the rule refused a takeover (publish's owner alert names it; never in a response). `row`: the purchase that refused it. */
export type TakeoverRuleRefusal =
  | { refused: 'not-sandbox' }
  | { refused: 'other-not-sandbox'; row: TakeoverRow }
  | { refused: 'none-bound' }
  | { refused: 'bound-live'; row: TakeoverRow };

/** sandboxTakeoverOf with the reason when it says no: the same rule, checked in the same order. */
export function sandboxTakeoverCheck<T extends TakeoverRow>(otid: string, env: string | null | undefined, rows: T[], now: number): { bound: T[]; refused?: undefined } | (TakeoverRuleRefusal & { bound?: undefined }) {
  if (env !== 'Sandbox') return { refused: 'not-sandbox' };
  const others = rows.filter((r) => r.original_transaction_id !== otid);
  const foreign = others.find((r) => r.environment !== 'Sandbox');
  if (foreign) return { refused: 'other-not-sandbox', row: foreign };
  const bound = others.filter((r) => !!r.site_slug);
  if (bound.length === 0) return { refused: 'none-bound' };
  const live = bound.find((r) => !endedSandbox(r, now));
  if (live) return { refused: 'bound-live', row: live };
  return { bound };
}
