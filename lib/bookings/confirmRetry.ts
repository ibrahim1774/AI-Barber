// CONFIRMATION_RETRY (=== '1', default off; H165): a card-paid booking or store order confirmation is no longer lost when its one send fails.
// The Stripe Connect webhook records its event before it notifies, so a redelivery can never send the confirmation again. With the switch
// on, the webhook's live notify writes a pending row (ab_events, kind 'confirm_pending') BEFORE the send and drops it once the customer
// email was sent or skipped. A row that stays (the send failed, or the function died mid-send) is retried by the /api/book/reminders cron:
// the customer confirmation email only (never the owner push or the owner email again), and only while the booking is still booked and
// paid (the order still new or paid: not cancelled, ready, shipped or done), there is an address, and the row is between CONFIRM_MIN_AGE_MS and CONFIRM_MAX_AGE_MS old.
// Off: no row is written or read, and the cron step does not run. No migration: ab_events (005) already has kind, payload, dedupe_key.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmailResult } from './email.js';

export const confirmationRetryOn = (env: Record<string, string | undefined> = process.env) => env.CONFIRMATION_RETRY === '1';

export const CONFIRM_PENDING_KIND = 'confirm_pending';
/** A pending row younger than this is left alone: its own send may still be running in the webhook. Also the gap between two retries. */
export const CONFIRM_MIN_AGE_MS = 10 * 60_000;
/** Never sent later than this after the payment: a confirmation a day late is dropped (logged), never mailed. */
export const CONFIRM_MAX_AGE_MS = 24 * 3600_000;
/** Sends tried by the cron before the row is dropped (logged). */
export const CONFIRM_MAX_ATTEMPTS = 6;
/** Rows per cron run. */
export const CONFIRM_SWEEP_LIMIT = 25;

export type ConfirmType = 'booking' | 'order';
export interface PendingConfirm { type: ConfirmType; id: string; /** When the webhook first tried (the age bound counts from here). */ firstAt: string; /** Cron sends tried so far. */ attempts: number }
export interface PendingRow extends PendingConfirm { createdAt: string }

export const pendingKey = (type: ConfirmType, id: string) => `confirm-pending:${type}:${id}`.slice(0, 200);

export interface PendingStore {
  /** Insert; an existing row for the same key is kept as it is (no error). Throws on any other problem. */
  add(p: PendingConfirm): Promise<void>;
  /** Delete; true only for the caller that deleted it (the cron's claim). Throws on a db error. */
  remove(type: ConfirmType, id: string): Promise<boolean>;
  /** Pending rows created in (newerThanIso, olderThanIso), oldest first. */
  due(olderThanIso: string, newerThanIso: string, limit: number): Promise<PendingRow[]>;
}

/**
 * The webhook side. The pending row goes in first, then `run` (the whole notify, which never throws) sends. The row is dropped when the
 * customer email was 'sent' or 'skipped' or there was none to send; on 'failed' it stays for the cron. A failed insert never stops the send.
 */
export async function withPendingConfirm(store: PendingStore, type: ConfirmType, id: string, nowIso: string, run: () => Promise<EmailResult | undefined | void>): Promise<void> {
  let added = false;
  try { await store.add({ type, id, firstAt: nowIso, attempts: 0 }); added = true; }
  catch (e: any) { console.error('[confirm retry] pending row not written, sending without a retry:', type, id, e?.message || e); }
  const r = await run();
  if (r === 'failed') {
    if (added) console.warn('[confirm retry] customer confirmation failed, the cron retries it:', type, id);
    return;
  }
  if (added) await store.remove(type, id).catch((e: any) => console.error('[confirm retry] pending row not removed (the cron re-checks it):', type, id, e?.message || e));
}

/** What the cron's send found: 'gone' = nothing to send any more (cancelled, unpaid, no address, already started, order past paid, not found). */
export type ConfirmSendResult = 'sent' | 'gone' | 'failed';
export type ConfirmSender = (p: PendingConfirm, now: number) => Promise<ConfirmSendResult>;

export interface ConfirmSweepSummary { due: number; sent: number; gone: number; failed: number; dropped: number }

/** The cron side. Never throws for one row; a failed `due` read throws (the caller's sweep wrapper logs it). */
export async function retryPendingConfirmations(
  store: PendingStore, send: ConfirmSender, now: number,
  opts: { budget?: { deadline: number }; clock?: () => number; limit?: number } = {},
): Promise<ConfirmSweepSummary> {
  const clock = opts.clock ?? Date.now;
  const iso = (ms: number) => new Date(ms).toISOString();
  const out: ConfirmSweepSummary = { due: 0, sent: 0, gone: 0, failed: 0, dropped: 0 };
  const rows = await store.due(iso(now - CONFIRM_MIN_AGE_MS), iso(now - CONFIRM_MAX_AGE_MS), opts.limit ?? CONFIRM_SWEEP_LIMIT);
  out.due = rows.length;
  for (const row of rows) {
    if (opts.budget && clock() >= opts.budget.deadline) break;
    const created = Date.parse(row.createdAt);
    if (!Number.isFinite(created) || now - created < CONFIRM_MIN_AGE_MS) continue; // too fresh (checked again in code)
    const first = Date.parse(row.firstAt);
    const attempts = Number.isFinite(row.attempts) ? row.attempts : 0;
    if (!Number.isFinite(first) || now - first >= CONFIRM_MAX_AGE_MS || attempts >= CONFIRM_MAX_ATTEMPTS) {
      try {
        if (await store.remove(row.type, row.id)) {
          out.dropped++;
          console.error('[confirm retry] customer confirmation given up (too old or too many tries):', row.type, row.id, attempts);
        }
      } catch (e: any) { console.error('[confirm retry] drop failed:', row.type, row.id, e?.message || e); }
      continue;
    }
    let claimed = false;
    try { claimed = await store.remove(row.type, row.id); }
    catch (e: any) { console.error('[confirm retry] claim failed:', row.type, row.id, e?.message || e); }
    if (!claimed) continue; // another run has it
    let r: ConfirmSendResult = 'failed';
    try { r = await send({ type: row.type, id: row.id, firstAt: row.firstAt, attempts }, now); }
    catch (e: any) { console.error('[confirm retry] send failed:', row.type, row.id, e?.message || e); }
    if (r === 'sent') { out.sent++; continue; }
    if (r === 'gone') { out.gone++; continue; }
    out.failed++;
    // Put it back with one more try counted; its new created_at makes the next run wait CONFIRM_MIN_AGE_MS again.
    await store.add({ type: row.type, id: row.id, firstAt: row.firstAt, attempts: attempts + 1 })
      .catch((e: any) => console.error('[confirm retry] could not re-queue, confirmation lost:', row.type, row.id, e?.message || e));
  }
  return out;
}

// ---------- live ----------

function dbFail(op: string, error: { message?: string } | null): never {
  throw new Error(`confirm retry ${op} failed: ${error?.message ?? 'unknown'}`);
}

export function livePendingStore(db: SupabaseClient): PendingStore {
  return {
    async add(p) {
      const { error } = await db.from('ab_events').insert({
        kind: CONFIRM_PENDING_KIND, dedupe_key: pendingKey(p.type, p.id), payload: { type: p.type, id: p.id, firstAt: p.firstAt, attempts: p.attempts },
      });
      if (error && (error as { code?: string }).code !== '23505') dbFail('add', error);
    },
    async remove(type, id) {
      const { data, error } = await db.from('ab_events').delete().eq('dedupe_key', pendingKey(type, id)).eq('kind', CONFIRM_PENDING_KIND).select('id');
      if (error) dbFail('remove', error);
      return Array.isArray(data) && data.length > 0;
    },
    async due(olderThanIso, newerThanIso, limit) {
      const { data, error } = await db.from('ab_events').select('payload, created_at').eq('kind', CONFIRM_PENDING_KIND)
        .lt('created_at', olderThanIso).gt('created_at', newerThanIso).order('created_at').limit(limit);
      if (error) dbFail('due', error);
      const rows: PendingRow[] = [];
      for (const r of (data ?? []) as Array<{ payload: any; created_at: string }>) {
        const p = r.payload ?? {};
        if ((p.type !== 'booking' && p.type !== 'order') || typeof p.id !== 'string' || !p.id) continue;
        rows.push({ type: p.type, id: p.id, firstAt: String(p.firstAt ?? r.created_at), attempts: Number(p.attempts ?? 0), createdAt: r.created_at });
      }
      return rows;
    },
  };
}

/** The customer confirmation only, re-checked against the row as it is now. Dynamic imports: notify.ts imports payments.ts, which imports this module lazily. */
export function liveConfirmSender(db: SupabaseClient): ConfirmSender {
  const result = (r: EmailResult): ConfirmSendResult => (r === 'sent' ? 'sent' : r === 'skipped' ? 'gone' : 'failed');
  return async (p, now) => {
    if (p.type === 'booking') {
      const m = await import('./notify.js');
      const d = m.liveNotifyDeps(db);
      const ctx = await d.loadContext(p.id);
      if (!ctx) return 'gone';
      const a = ctx.appt;
      if (a.status !== 'booked' || !a.customer_email || (a.payment_method === 'card' && a.payment_status === 'awaiting')) return 'gone';
      if (!(Date.parse(a.start_at) > now)) return 'gone';
      return result(await d.sendEmail(m.confirmationEmail(ctx, now)));
    }
    const m = await import('../store/notify.js');
    const d = m.liveOrderNotifyDeps(db);
    const ctx = await d.loadContext(p.id);
    if (!ctx) return 'gone';
    const o = ctx.order;
    // Only while the order is still in its first paid state: once the shop marked it ready, shipped or done (that email may already have
    // gone out, or the customer has it), a late "order confirmed" is wrong. Cancelled is gone too.
    if (o.status !== 'new' && o.status !== 'paid') return 'gone';
    if (!o.customer_email || (o.payment_method === 'card' && o.payment_status === 'awaiting')) return 'gone';
    return result(await d.sendEmail(m.orderConfirmationEmail(ctx)));
  };
}
