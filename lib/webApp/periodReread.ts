// LAPSE_REREAD_STRIPE (read as === '1', default off). H100: a web plan renewal reaches web_app_entitlements only through the
// Stripe webhook. If that event never arrives, the stored current_period_end stays in the past and the Bookings / Store gates
// close one hour after it (lib/ios/lapse.ts purchaseLive on the row lib/webApp/entitlementGate.ts builds), while the customer
// is still paying. The lapse cron (every 10 minutes) calls this first: for entitled rows of this Stripe mode whose period has
// ended, it asks Stripe for the subscription (with its latest invoice) and, only when Stripe says active or trialing with a
// LATER period end, moves the stored current_period_end forward:
//  - trialing, or the renewal invoice (latest invoice, made for the new period) is paid: to Stripe's new period end;
//  - active but the renewal invoice is still a draft or open (Stripe has not taken the charge yet): only a short way,
//    min(new end, now + REREAD_PROVISIONAL_MS), so the row ends again soon and Stripe is asked again. That is allowed only
//    while the new period is younger than REREAD_PROVISIONAL_SPAN_MS: an unpaid renewal never keeps a gate open longer.
// When Stripe now bills another tier or interval (a plan change whose webhook was lost too), tier and billing_interval are
// written with the end, as the webhook would have. Nothing else on the row is written (never the status: a webhook that just
// ended the plan is never undone), and the write only lands while the row is still entitled and its stored end is earlier.
// Bounded: at most REREAD_MAX_STRIPE_CALLS Stripe calls per run, each capped at REREAD_CALL_TIMEOUT_MS, the whole pass at
// REREAD_DEADLINE_MS. Newest-ended rows first, inside REREAD_WINDOW_MS, so rows Stripe will never extend cannot starve
// a renewal that just happened. Any Stripe or database problem: nothing is written, the row is asked again next run.
import { rowFromSubscription, type Interval, type Tier } from './stripeCore.js';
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
/** Active but the renewal invoice is not paid yet: the stored end moves at most this far past now, then Stripe is asked again. */
export const REREAD_PROVISIONAL_MS = 2 * 60 * 60 * 1000;
/** ...and only while Stripe's new period began less than this long ago (an unpaid renewal never keeps a gate open for longer). */
export const REREAD_PROVISIONAL_SPAN_MS = 3 * 24 * 60 * 60 * 1000;
/** A paid latest invoice counts as the renewal only when it was made no earlier than this before the new period began. */
const RENEWAL_INVOICE_SLACK_MS = 24 * 60 * 60 * 1000;

export interface EndedRow {
  stripe_subscription_id: string;
  current_period_end: string;
  status: string;
  /** The stored plan (selected by the live wiring); when Stripe now bills another one, the new one is written with the end. */
  tier?: string;
  billing_interval?: string;
}

/** The plan Stripe now bills, written with the end only when it differs from the stored one. */
export interface PlanChange { tier: Tier; billing_interval: Interval }

export interface PeriodRereadDeps {
  mode: 'live' | 'test';
  /** Entitled rows (active, trialing, past_due) of this mode whose current_period_end is in [sinceIso, beforeIso), newest-ended first. Throws on an error. */
  endedRows(sinceIso: string, beforeIso: string, limit: number): Promise<EndedRow[]>;
  /** The subscription as Stripe has it now. Throws on any error (a 404 and a timeout too). */
  subscription(id: string): Promise<any>;
  /** Sets current_period_end = endIso (and the plan, when given) on this subscription's row only while it is still entitled in this mode and its stored end is earlier. Returns how many rows changed. Throws on an error. */
  extend(id: string, endIso: string, plan?: PlanChange): Promise<number>;
  /** Price ids for rowFromSubscription (process.env in production). */
  env: Record<string, string | undefined>;
  now(): number;
}

export interface PeriodRereadSummary {
  /** Rows asked about (one Stripe call each). */
  checked: number;
  /** Rows whose current_period_end was moved forward to Stripe's new period end (paid or trialing; the renewal webhook had not arrived). */
  extended: number;
  /** Active in Stripe but the renewal invoice not paid yet: the end was moved only REREAD_PROVISIONAL_MS ahead, asked again then. */
  provisional: number;
  /** Stripe does not say a paid (or still collecting) renewal with a later period end in the future: left as is (the gate closes as before). */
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
  const out: PeriodRereadSummary = { checked: 0, extended: 0, provisional: 0, notRenewed: 0, stripeUnavailable: 0, unchanged: 0, writeFailed: 0, deferred: 0 };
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
    const now = deps.now();
    const newEnd = Date.parse(fresh?.current_period_end ?? '');
    const oldEnd = Date.parse(row.current_period_end);
    if (!renewed || !Number.isFinite(newEnd) || !(newEnd > oldEnd) || newEnd <= now) { out.notRenewed++; continue; }
    // Paid? Trialing owes nothing. Otherwise the latest invoice (expanded) must be paid and made for the new period.
    const item = sub.items?.data?.[0];
    const startSec = item?.current_period_start ?? sub.current_period_start;
    const periodStart = typeof startSec === 'number' ? startSec * 1000 : NaN;
    const inv = sub.latest_invoice && typeof sub.latest_invoice === 'object' ? sub.latest_invoice : null;
    const invCreated = typeof inv?.created === 'number' ? inv.created * 1000 : NaN;
    const forThisPeriod = Number.isFinite(periodStart) && Number.isFinite(invCreated) && invCreated >= periodStart - RENEWAL_INVOICE_SLACK_MS;
    const paid = fresh!.status === 'trialing' || (inv?.status === 'paid' && forThisPeriod);
    const collecting = !paid && fresh!.status === 'active' && (inv?.status === 'draft' || inv?.status === 'open') && forThisPeriod
      && now - periodStart < REREAD_PROVISIONAL_SPAN_MS;
    if (!paid && !collecting) { out.notRenewed++; continue; }
    const target = paid ? newEnd : Math.min(newEnd, now + REREAD_PROVISIONAL_MS);
    if (!(target > oldEnd)) { out.notRenewed++; continue; }
    const endIso = new Date(target).toISOString();
    const planChanged = (row.tier !== undefined && row.tier !== fresh!.tier) || (row.billing_interval !== undefined && row.billing_interval !== fresh!.billing_interval);
    const plan: PlanChange | undefined = planChanged ? { tier: fresh!.tier, billing_interval: fresh!.billing_interval } : undefined;
    try {
      const n = plan ? await deps.extend(id, endIso, plan) : await deps.extend(id, endIso);
      if (n > 0) {
        if (paid) out.extended++; else out.provisional++;
        console.warn(`[web-app period reread] ${id}: Stripe says ${fresh!.status} until ${fresh!.current_period_end}${paid ? '' : ` (renewal invoice ${inv?.status}, not paid yet)`}; the stored period end (${row.current_period_end}) was moved forward to ${endIso}${plan ? `, plan ${row.tier}/${row.billing_interval} -> ${plan.tier}/${plan.billing_interval}` : ''}. Its webhook has not arrived: check the Stripe webhook endpoint.`);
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
      + `&select=stripe_subscription_id,current_period_end,status,tier,billing_interval&order=current_period_end.desc&limit=${limit}`,
    )) ?? [],
    subscription: (id) => timed(stripeCall(`subscriptions/${enc(id)}?expand[0]=latest_invoice`, null, 'GET'), REREAD_CALL_TIMEOUT_MS, 'stripe subscription read'),
    extend: async (id, endIso, plan) => ((await sbRest(
      `web_app_entitlements?stripe_subscription_id=eq.${enc(id)}&environment=eq.${mode}&status=in.(active,trialing,past_due)&current_period_end=lt.${enc(endIso)}&select=stripe_subscription_id`,
      { method: 'PATCH', body: plan ? { current_period_end: endIso, tier: plan.tier, billing_interval: plan.billing_interval } : { current_period_end: endIso }, prefer: 'return=representation' },
    )) ?? []).length,
    env: process.env,
    now: () => Date.now(),
  };
}
