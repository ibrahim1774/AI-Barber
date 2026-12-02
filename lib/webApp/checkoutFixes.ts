// WEB_CHECKOUT_FIXES=1 (2026-12-01 bug hunt, items H5, H10 and H97). Read as === '1'; unset or anything else = off, and then every reader
// behaves exactly as before. One switch for the three web checkout fixes:
//  H5  api/web-app/checkout.ts: the Checkout idempotency key names the customer mode, so a retry after a declined first purchase is not
//      refused as a changed-parameter replay (409 checkout_in_progress).
//  H10 api/web-app/checkout.ts: only the saved draft's own 400 is answered invalid_draft; any other Stripe 400 is 502 checkout_failed and
//      logged. A stored Stripe customer deleted in Stripe is forgotten and the request runs once more by email (at most two runs). An older
//      entitlement row's customer is checked at Stripe before it is stored, so a deleted one is not stored again. A deleted customer
//      found only through an old paid session (the recent-payment lookup) is skipped at the "already paying" check: no forget, no rerun.
//  H97 lib/account/mayTake.ts liveTie: when an Apple purchase is tied to an account (every tie point asks liveTie first; an 'allow'
//      answer is the tie), the account's stored open web Checkout page is expired, so it cannot be paid afterwards. Only for a purchase
//      that is live (not revoked, not expired past the 1-hour grace) and only in the Stripe mode that matches it (Production = live,
//      Sandbox = test): a Sandbox tie never touches a live session. Stripe is called
//      only when a stored session row exists (an Apple-only account has none). Best effort and capped: it never changes the tie decision
//      and never throws. The stored row is kept (GUARD_CARD_FIRST reads it as a web signal); expiring an expired session is harmless.
import { sbRest, stripeCall } from './webAppServer.js';
import { keyMode } from './stripeCore.js';
import { storedSessionId } from './checkoutSessions.js';
import { isLapsed } from '../ios/lapse.js';

export const webCheckoutFixesOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_CHECKOUT_FIXES === '1';

export type TieCloseResult = 'closed' | 'none' | 'other-mode' | 'not-live' | 'failed';
export interface TieCloseDeps {
  /** The Stripe mode of this deployment's key; null = no usable key. */
  stripeMode(): 'live' | 'test' | null;
  /** The account's stored Checkout session in that mode; null = none (a read error counts as none). */
  storedSession(uid: string, mode: 'live' | 'test'): Promise<string | null>;
  /** The purchase row's environment ('Production' | 'Sandbox') and lapse fields; null = no row. */
  purchase(otid: string): Promise<{ environment: string | null; expires_at: string | null; revoked_at: string | null } | null>;
  /** Expire the session at Stripe; throws when Stripe refuses or cannot be reached. */
  expire(sessionId: string): Promise<void>;
}
export const liveTieCloseDeps = (): TieCloseDeps => ({
  stripeMode: () => keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY),
  storedSession: (uid, mode) => storedSessionId(uid, mode),
  async purchase(otid) {
    const r = (await sbRest(`ios_purchases?original_transaction_id=eq.${encodeURIComponent(otid)}&select=environment,expires_at,revoked_at&limit=1`))?.[0];
    return r ? { environment: typeof r.environment === 'string' ? r.environment : null, expires_at: r.expires_at ?? null, revoked_at: r.revoked_at ?? null } : null;
  },
  async expire(id) { await stripeCall(`checkout/sessions/${encodeURIComponent(id)}/expire`, {}, 'POST'); },
});

/** The whole close step never holds a tie point longer than this. */
export const TIE_CLOSE_TIMEOUT_MS = 4_000;

/** H97: expire the account's stored open web Checkout page after an Apple purchase is tied to it. Never throws. */
export async function closeCheckoutOnTie(uid: string, otid: string, deps: TieCloseDeps = liveTieCloseDeps(), ms: number = TIE_CLOSE_TIMEOUT_MS, now: () => number = Date.now): Promise<TieCloseResult> {
  const work = (async (): Promise<TieCloseResult> => {
    const mode = deps.stripeMode();
    if (!mode) return 'none';
    const stored = await deps.storedSession(uid, mode);
    if (!stored) return 'none';
    const p = await deps.purchase(otid);
    if (!p || p.environment !== (mode === 'live' ? 'Production' : 'Sandbox')) return 'other-mode'; // a Sandbox tie never closes a live page (nor the reverse)
    if (isLapsed(p, now())) return 'not-live'; // an ended purchase pays for nothing: the web Checkout stays as it was
    await deps.expire(stored);
    console.log(`[web-checkout] an App Store purchase was tied to account ${uid}: its open web Checkout page was closed`);
    return 'closed';
  })().catch((e: any): TieCloseResult => {
    console.error('[web-checkout] closing the open web Checkout page after an App Store tie failed (best effort):', e?.status ?? e?.message ?? e);
    return 'failed';
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<TieCloseResult>((resolve) => {
    timer = setTimeout(() => { console.error(`[web-checkout] closing the open web Checkout page after an App Store tie took over ${ms} ms; going on`); resolve('failed'); }, ms);
  });
  try { return await Promise.race([work, cap]); } finally { if (timer) clearTimeout(timer); }
}
