// LAPSE_REREAD_ENDED (read as === '1', default off). H98: the web lapse job keeps a site up while the user has any entitled
// web_app_entitlements row, and that row changes only through the Stripe webhook. If the cancellation event never arrives,
// the row says active forever: the site stays live and publishable for someone who no longer pays (the takedown pass never
// reaches its Stripe check). With the switch on, the takedown pass calls this for a user it is about to skip as still active:
// each entitled row of that user (this Stripe mode, not a free:* row) whose current_period_end ended more than ENDED_GRACE_MS
// ago is re-read from Stripe, and ONLY when Stripe itself says the subscription is no longer entitled (canceled, unpaid,
// incomplete_expired, paused ...) is the stored status set to Stripe's. Never upward (extending a renewed period is H100's
// LAPSE_REREAD_STRIPE), never on rowFromSubscription's 'invalid_price' (an unknown price is not a lapse), never on a Stripe
// error, a 404, a timeout, a different subscription, another app's tag or the other Stripe mode. The write is guarded: the row
// must still be entitled in this mode and still carry the period end that was read, so a webhook that landed meanwhile wins.
// After a write the caller re-checks and goes on to its own Stripe-verified takedown. Bounded per cron run: ENDED_MAX_STRIPE_CALLS
// Stripe calls, each cut off at ENDED_CALL_TIMEOUT_MS, ENDED_ROWS_PER_USER rows per user.
import { isEntitledStatus, WEB_APP_TAG } from './stripeCore.js';
import { sbRest, stripeCall } from './webAppServer.js';
import { withTimeout } from '../ios/timeout.js';

export const lapseRereadEndedOn = (): boolean => process.env.LAPSE_REREAD_ENDED === '1';

/** A stored period end must be at least this far in the past before Stripe is asked (a renewal webhook is usually seconds late). */
export const ENDED_GRACE_MS = 60 * 60 * 1000;
/** Stripe calls per cron run (one per row). */
export const ENDED_MAX_STRIPE_CALLS = 20;
/** One Stripe read never holds the sweep longer than this. */
export const ENDED_CALL_TIMEOUT_MS = 8_000;
/** Rows looked at per user. */
export const ENDED_ROWS_PER_USER = 5;

export interface StaleEntitledRow { stripe_subscription_id: string; current_period_end: string; status: string }

export interface EndedRereadDeps {
  mode: 'live' | 'test';
  /** Entitled rows (active, trialing, past_due) of this user and mode, not free:*, whose current_period_end is before `beforeIso`. Throws on an error. */
  staleRows(userId: string, beforeIso: string, limit: number): Promise<StaleEntitledRow[]>;
  /** The subscription as Stripe has it now. Throws on any error (a 404 and a timeout too). */
  subscription(id: string): Promise<any>;
  /** Sets status (and updated_at) on this subscription's row only while it is still entitled in this mode and its stored period end is `storedEnd`. Returns how many rows changed. Throws on an error. */
  demote(id: string, storedEnd: string, status: string): Promise<number>;
  now(): number;
}

/**
 * One fixer per cron run (it counts its Stripe calls). The returned function answers how many of this user's rows were set
 * to Stripe's ended status; 0 when nothing changed. Throws only when the row lookup fails (the caller then changes nothing).
 */
export function makeEndedReread(deps: EndedRereadDeps, maxCalls: number = ENDED_MAX_STRIPE_CALLS): (userId: string) => Promise<number> {
  let calls = 0;
  return async (userId) => {
    if (calls >= maxCalls) return 0;
    const rows = await deps.staleRows(userId, new Date(deps.now() - ENDED_GRACE_MS).toISOString(), ENDED_ROWS_PER_USER);
    let demoted = 0;
    for (const row of rows) {
      if (calls >= maxCalls) break;
      const id = row.stripe_subscription_id;
      calls++;
      let sub: any;
      try {
        sub = await deps.subscription(id);
      } catch (e: any) {
        console.warn(`[Sweeper:web ended reread] Stripe lookup failed for ${id}; nothing changed:`, e?.message || e);
        continue;
      }
      const status = typeof sub?.status === 'string' ? sub.status : '';
      const ours = sub?.id === id && sub?.metadata?.app === WEB_APP_TAG;
      const modeOk = typeof sub?.livemode !== 'boolean' || sub.livemode === (deps.mode === 'live');
      if (!ours || !modeOk || !status || isEntitledStatus(status)) continue;
      try {
        const n = await deps.demote(id, row.current_period_end, status);
        if (n > 0) {
          demoted += n;
          console.warn(`[Sweeper:web ended reread] ${id}: Stripe says ${status}; the stored row still said ${row.status} after its period ended (${row.current_period_end}). Set to ${status}. Its webhook has not arrived: check the Stripe webhook endpoint.`);
        }
      } catch (e: any) {
        console.error(`[Sweeper:web ended reread] write failed for ${id}; nothing changed:`, e?.message || e);
      }
    }
    return demoted;
  };
}

// ---- live wiring ----
const enc = encodeURIComponent;

export function liveEndedRereadDeps(mode: 'live' | 'test'): EndedRereadDeps {
  return {
    mode,
    staleRows: async (userId, before, limit) => (await sbRest(
      `web_app_entitlements?user_id=eq.${enc(userId)}&environment=eq.${mode}&status=in.(active,trialing,past_due)&stripe_subscription_id=not.like.free:*`
      + `&current_period_end=lt.${enc(before)}&select=stripe_subscription_id,current_period_end,status&order=current_period_end.desc&limit=${limit}`,
    )) ?? [],
    subscription: (id) => withTimeout(stripeCall(`subscriptions/${enc(id)}`, null, 'GET'), ENDED_CALL_TIMEOUT_MS, 'stripe subscription read'),
    demote: async (id, storedEnd, status) => ((await sbRest(
      `web_app_entitlements?stripe_subscription_id=eq.${enc(id)}&environment=eq.${mode}&status=in.(active,trialing,past_due)&current_period_end=eq.${enc(storedEnd)}&select=stripe_subscription_id`,
      { method: 'PATCH', body: { status, updated_at: new Date().toISOString() }, prefer: 'return=representation' },
    )) ?? []).length,
    now: () => Date.now(),
  };
}
