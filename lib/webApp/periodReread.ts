// LAPSE_REREAD_STRIPE (read as === '1', default off). H100: a web plan renewal reaches web_app_entitlements only through the
// Stripe webhook. If that event never arrives, the stored current_period_end stays in the past and the Bookings / Store gates
// close one hour after it (lib/ios/lapse.ts purchaseLive on the row lib/webApp/entitlementGate.ts builds), while the customer
// is still paying. The lapse cron (every 10 minutes) calls this first: for entitled rows of this Stripe mode whose period has
// ended, it asks Stripe for the subscription and, only when Stripe says active or trialing with a LATER period end, moves the
// stored current_period_end forward. Nothing else on the row is written (never the status: a webhook that just ended the plan
// is never undone), and the write only lands while the row is still entitled and its stored end is earlier.
// Bounded: at most REREAD_MAX_STRIPE_CALLS Stripe calls per run, each capped at REREAD_CALL_TIMEOUT_MS, the whole pass at
// REREAD_DEADLINE_MS. Newest-ended rows first, inside REREAD_WINDOW_MS, so rows Stripe will never extend cannot starve
// a renewal that just happened. Any Stripe or database problem: nothing is written, the row is asked again next run.
import { rowFromSubscription } from './stripeCore.js';
import { sbRest, stripeCall } from './webAppServer.js';

export const lapseRereadOn = (): boolean => process.env.LAPSE_REREAD_STRIPE === '1';

/** Stripe calls per cron run (one per row). */
export const REREAD_MAX_STRIPE_CALLS = 20;
/** Only rows whose period ended this recently are asked about (older ones are long closed and almost surely really ended). */
export const REREAD_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
/** One Stripe read never holds the cron longer than this. */
export const REREAD_CALL_TIMEOUT_MS = 8_000;
/** The whole pass stops starting new reads after this long (the rest is asked next run). */
export const REREAD_DEADLINE_MS = 60_000;

export interface EndedRow {
  stripe_subscription_id: string;
  current_period_end: string;
  status: string;
}

export interface PeriodRereadDeps {
  mode: 'live' | 'test';
  /** Entitled rows (active, trialing, past_due) of this mode whose current_period_end is in [sinceIso, beforeIso), newest-ended first. Throws on an error. */
  endedRows(sinceIso: string, beforeIso: string, limit: number): Promise<EndedRow[]>;
  /** The subscription as Stripe has it now. Throws on any error (a 404 and a timeout too). */
  subscription(id: string): Promise<any>;
  /** Sets current_period_end = endIso on this subscription's row only while it is still entitled in this mode and its stored end is earlier. Returns how many rows changed. Throws on an error. */
  extend(id: string, endIso: string): Promise<number>;
  /** Price ids for rowFromSubscription (process.env in production). */
  env: Record<string, string | undefined>;
  now(): number;
}

export interface PeriodRereadSummary {
  /** Rows asked about (one Stripe call each). */
  checked: number;
  /** Rows whose current_period_end was moved forward (the renewal webhook had not arrived). */
  extended: number;
  /** Stripe does not say active/trialing with a later period end in the future: left as is (the gate closes as before). */
  notRenewed: number;
  /** Stripe could not be asked (error, timeout, 404): left as is, asked again next run. */
  stripeUnavailable: number;
  /** The guarded write changed nothing (the webhook got there first, or the row stopped being entitled). */
  unchanged: number;
  /** The write failed: left as is, asked again next run. */
  writeFailed: number;
  /** Not reached before the deadline: asked next run. */
  deferred: number;
}

export async function rereadEndedPeriods(deps: PeriodRereadDeps, opts: { limit?: number; windowMs?: number; deadlineMs?: number } = {}): Promise<PeriodRereadSummary> {
  const limit = opts.limit ?? REREAD_MAX_STRIPE_CALLS;
  const windowMs = opts.windowMs ?? REREAD_WINDOW_MS;
  const deadline = opts.deadlineMs ?? REREAD_DEADLINE_MS;
  const start = deps.now();
  const out: PeriodRereadSummary = { checked: 0, extended: 0, notRenewed: 0, stripeUnavailable: 0, unchanged: 0, writeFailed: 0, deferred: 0 };
  const rows = (await deps.endedRows(new Date(start - windowMs).toISOString(), new Date(start).toISOString(), limit)).slice(0, limit);
  for (const row of rows) {
    if (deps.now() - start >= deadline) { out.deferred++; continue; }
    const id = row.stripe_subscription_id;
    out.checked++;
    let sub: any;
    try {
      sub = await deps.subscription(id);
    } catch (e: any) {
      console.warn(`[web-app period reread] Stripe lookup failed for ${id}; nothing changed:`, e?.message || e);
      out.stripeUnavailable++;
      continue;
    }
    const fresh = rowFromSubscription(sub, deps.mode === 'live', deps.env);
    const modeOk = typeof sub?.livemode !== 'boolean' || sub.livemode === (deps.mode === 'live');
    const renewed = !!fresh && fresh.stripe_subscription_id === id && modeOk && (fresh.status === 'active' || fresh.status === 'trialing');
    const newEnd = Date.parse(fresh?.current_period_end ?? '');
    const oldEnd = Date.parse(row.current_period_end);
    if (!renewed || !Number.isFinite(newEnd) || !(newEnd > oldEnd) || newEnd <= deps.now()) { out.notRenewed++; continue; }
    try {
      const n = await deps.extend(id, fresh!.current_period_end!);
      if (n > 0) {
        out.extended++;
        console.warn(`[web-app period reread] ${id}: Stripe says ${fresh!.status} until ${fresh!.current_period_end}; the stored period end (${row.current_period_end}) was moved forward. Its renewal webhook has not arrived: check the Stripe webhook endpoint.`);
      } else out.unchanged++;
    } catch (e: any) {
      console.error(`[web-app period reread] write failed for ${id}; nothing changed:`, e?.message || e);
      out.writeFailed++;
    }
  }
  return out;
}

// ---- live wiring ----
const enc = encodeURIComponent;

function timed<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`${what} timed out`)), ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

export function livePeriodRereadDeps(mode: 'live' | 'test'): PeriodRereadDeps {
  return {
    mode,
    endedRows: async (since, before, limit) => (await sbRest(
      `web_app_entitlements?environment=eq.${mode}&status=in.(active,trialing,past_due)&stripe_subscription_id=not.like.free:*`
      + `&current_period_end=gte.${enc(since)}&current_period_end=lt.${enc(before)}`
      + `&select=stripe_subscription_id,current_period_end,status&order=current_period_end.desc&limit=${limit}`,
    )) ?? [],
    subscription: (id) => timed(stripeCall(`subscriptions/${enc(id)}`, null, 'GET'), REREAD_CALL_TIMEOUT_MS, 'stripe subscription read'),
    extend: async (id, endIso) => ((await sbRest(
      `web_app_entitlements?stripe_subscription_id=eq.${enc(id)}&environment=eq.${mode}&status=in.(active,trialing,past_due)&current_period_end=lt.${enc(endIso)}&select=stripe_subscription_id`,
      { method: 'PATCH', body: { current_period_end: endIso }, prefer: 'return=representation' },
    )) ?? []).length,
    env: process.env,
    now: () => Date.now(),
  };
}
