// H165: card-paid booking and order confirmations got one attempt. CONFIRMATION_RETRY=1 keeps a pending row the reminders cron retries.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { notify, type NotifyContext } from '../../lib/bookings/notify.js';
import { notifyOrder, type OrderNotifyContext } from '../../lib/store/notify.js';
import {
  CONFIRM_MAX_AGE_MS, CONFIRM_MAX_ATTEMPTS, CONFIRM_MIN_AGE_MS, confirmationRetryOn, livePendingStore, pendingKey,
  retryPendingConfirmations, withPendingConfirm, type PendingConfirm, type PendingRow, type PendingStore,
} from '../../lib/bookings/confirmRetry.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

const bctx = (over: Record<string, unknown> = {}): NotifyContext => ({
  appt: { id: 'a1', shop_id: 's', member_id: 'm', start_at: '2026-12-05T19:00:00Z', end_at: '2026-12-05T19:30:00Z', service_name: 'Fade', price_cents: 3000, customer_name: 'Jake', customer_email: 'j@example.com', status: 'booked', cancelled_by: null, payment_status: 'paid', payment_method: 'card', amount_paid_cents: 3000, amount_refunded_cents: 0, manage_token: 't', source: 'online', ...over } as any,
  shop: { id: 's', name: 'Fade', slug: 'ff', timezone: 'America/New_York', owner_id: 'owner-1', ios_otid: null } as any,
  memberName: null, memberUserId: null, ownerEmail: 'owner@example.com',
});
const octx = (over: Record<string, unknown> = {}): OrderNotifyContext => ({
  order: { id: 'o1', shop_id: 's', order_no: 7, customer_name: 'Jake', customer_email: 'j@example.com', status: 'paid', payment_status: 'paid', payment_method: 'card', fulfilment: 'pickup', total_cents: 4500, amount_paid_cents: 4500, amount_refunded_cents: 0, manage_token: 'mt', shipping_address: null, ...over } as any,
  items: [{ name: 'Pomade', quantity: 1, unit_price_cents: 4500 } as any],
  shop: { id: 's', name: 'Fade', slug: 'ff', owner_id: 'owner-1', ios_otid: null } as any,
  ownerEmail: 'owner@example.com', pushUserIds: ['owner-1'],
});

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

/** What notify / notifyOrder report through onCustomerResult (they still resolve with nothing). */
const reported = async (run: (cb: (r: any) => void) => Promise<void>) => { let got: any = 'not called'; await expect(run((r) => { got = r; })).resolves.toBeUndefined(); return got; };

describe('notify / notifyOrder report the customer email result (read only by the retry wrapper)', () => {
  const bdeps = (r: 'sent' | 'failed' | 'skipped', ctx: NotifyContext | null = bctx()) => ({
    loadContext: vi.fn(async () => ctx), sendEmail: vi.fn(async () => r), push: vi.fn(async () => ({})), now: () => NOW,
  });
  it('booking_created: a failed customer send is reported "failed" (nothing used to report it)', async () => {
    expect(await reported((cb) => notify({ kind: 'booking_created', appointmentId: 'a1' }, bdeps('failed') as any, cb))).toBe('failed');
    expect(await reported((cb) => notify({ kind: 'booking_created', appointmentId: 'a1' }, bdeps('sent') as any, cb))).toBe('sent');
    expect(await reported((cb) => notify({ kind: 'booking_created', appointmentId: 'a1' }, bdeps('sent', bctx({ customer_email: null })) as any, cb))).toBe('skipped');
  });
  it('booking: nothing to send is undefined; a context that cannot be loaded is "failed"; a rejected send is "failed"', async () => {
    expect(await reported((cb) => notify({ kind: 'booking_created', appointmentId: 'a1' }, bdeps('sent', null) as any, cb))).toBeUndefined();
    expect(await reported((cb) => notify({ kind: 'booking_created', appointmentId: 'a1' }, bdeps('sent', bctx({ payment_status: 'awaiting' })) as any, cb))).toBeUndefined();
    const boom = { ...bdeps('sent'), loadContext: vi.fn(async () => { throw new Error('db'); }) };
    expect(await reported((cb) => notify({ kind: 'booking_created', appointmentId: 'a1' }, boom as any, cb))).toBe('failed');
    const rej = { ...bdeps('sent'), sendEmail: vi.fn(async () => { throw new Error('smtp'); }) };
    expect(await reported((cb) => notify({ kind: 'booking_created', appointmentId: 'a1' }, rej as any, cb))).toBe('failed');
  });
  it('a reporter that throws never makes notify throw', async () => {
    await expect(notify({ kind: 'booking_created', appointmentId: 'a1' }, bdeps('sent') as any, () => { throw new Error('x'); })).resolves.toBeUndefined();
  });
  it('order_created: a failed customer send is reported "failed"; order_says_paid sends the customer nothing (undefined)', async () => {
    const od = (r: 'sent' | 'failed') => ({ loadContext: vi.fn(async () => octx()), sendEmail: vi.fn(async () => r), push: vi.fn(async () => ({})), now: () => NOW });
    expect(await reported((cb) => notifyOrder({ kind: 'order_created', orderId: 'o1' }, od('failed') as any, cb))).toBe('failed');
    expect(await reported((cb) => notifyOrder({ kind: 'order_created', orderId: 'o1' }, od('sent') as any, cb))).toBe('sent');
    expect(await reported((cb) => notifyOrder({ kind: 'order_says_paid', orderId: 'o1', method: 'zelle' } as any, od('sent') as any, cb))).toBeUndefined();
  });
});

/** In-memory ab_events pending rows. */
function memStore(now: () => number) {
  const rows = new Map<string, PendingRow>();
  const store: PendingStore & { rows: typeof rows } = {
    rows,
    add: vi.fn(async (p: PendingConfirm) => { const k = pendingKey(p.type, p.id); if (!rows.has(k)) rows.set(k, { ...p, createdAt: iso(now()) }); }),
    remove: vi.fn(async (type, id) => rows.delete(pendingKey(type, id))),
    due: vi.fn(async (older: string, newer: string, limit: number) => [...rows.values()]
      .filter((r) => r.createdAt < older && r.createdAt > newer).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, limit)),
  };
  return store;
}

describe('withPendingConfirm (the webhook side)', () => {
  it('writes the pending row BEFORE the send and keeps it when the send failed', async () => {
    const s = memStore(() => NOW);
    const order: string[] = [];
    (s.add as any).mockImplementation(async (p: PendingConfirm) => { order.push('add'); s.rows.set(pendingKey(p.type, p.id), { ...p, createdAt: iso(NOW) }); });
    await withPendingConfirm(s, 'booking', 'a1', iso(NOW), async () => { order.push('send'); return 'failed'; });
    expect(order).toEqual(['add', 'send']);
    expect([...s.rows.values()]).toEqual([{ type: 'booking', id: 'a1', firstAt: iso(NOW), attempts: 0, createdAt: iso(NOW) }]);
  });
  it.each(['sent', 'skipped', undefined] as const)('drops the row when the result is %s', async (r) => {
    const s = memStore(() => NOW);
    await withPendingConfirm(s, 'order', 'o1', iso(NOW), async () => r);
    expect(s.rows.size).toBe(0);
  });
  it('a failed insert still sends (no retry for that one)', async () => {
    const s = memStore(() => NOW);
    (s.add as any).mockRejectedValue(new Error('db'));
    const run = vi.fn(async () => 'failed' as const);
    await withPendingConfirm(s, 'booking', 'a1', iso(NOW), run);
    expect(run).toHaveBeenCalledTimes(1);
    expect(s.remove).not.toHaveBeenCalled();
  });
});

describe('retryPendingConfirmations (the cron side)', () => {
  const seed = (s: ReturnType<typeof memStore>, p: Partial<PendingRow> = {}) => {
    const r: PendingRow = { type: 'booking', id: 'a1', firstAt: iso(NOW - 30 * 60_000), attempts: 0, createdAt: iso(NOW - 30 * 60_000), ...p };
    s.rows.set(pendingKey(r.type, r.id), r);
  };
  it('a row younger than the minimum age is left for its own webhook send', async () => {
    const s = memStore(() => NOW);
    seed(s, { createdAt: iso(NOW - CONFIRM_MIN_AGE_MS + 1000) });
    const send = vi.fn(async () => 'sent' as const);
    const out = await retryPendingConfirmations(s, send, NOW);
    expect(send).not.toHaveBeenCalled();
    expect(out).toMatchObject({ due: 0, sent: 0 });
    expect(s.rows.size).toBe(1);
  });
  it('sends once and removes the row; a second run finds nothing', async () => {
    const s = memStore(() => NOW);
    seed(s);
    const send = vi.fn(async () => 'sent' as const);
    expect(await retryPendingConfirmations(s, send, NOW)).toEqual({ due: 1, sent: 1, gone: 0, failed: 0, dropped: 0 });
    expect(send).toHaveBeenCalledWith({ type: 'booking', id: 'a1', firstAt: iso(NOW - 30 * 60_000), attempts: 0 }, NOW);
    expect(await retryPendingConfirmations(s, send, NOW + 60 * 60_000)).toMatchObject({ due: 0 });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('a failed send is put back with one more try counted and the same first time; the next run waits the minimum age again', async () => {
    let now = NOW;
    const s = memStore(() => now);
    seed(s);
    const send = vi.fn(async () => 'failed' as const);
    expect(await retryPendingConfirmations(s, send, now)).toMatchObject({ failed: 1 });
    expect([...s.rows.values()][0]).toMatchObject({ attempts: 1, firstAt: iso(NOW - 30 * 60_000), createdAt: iso(NOW) });
    now = NOW + 60_000;
    expect(await retryPendingConfirmations(s, send, now)).toMatchObject({ due: 0 });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('gives up (row removed, nothing sent) after CONFIRM_MAX_ATTEMPTS tries or once the first try is CONFIRM_MAX_AGE_MS old', async () => {
    const s = memStore(() => NOW);
    seed(s, { attempts: CONFIRM_MAX_ATTEMPTS });
    seed(s, { type: 'order', id: 'o1', firstAt: iso(NOW - CONFIRM_MAX_AGE_MS), createdAt: iso(NOW - 20 * 60_000) });
    const send = vi.fn(async () => 'sent' as const);
    expect(await retryPendingConfirmations(s, send, NOW)).toMatchObject({ dropped: 2, sent: 0 });
    expect(send).not.toHaveBeenCalled();
    expect(s.rows.size).toBe(0);
  });
  it('rows older than the window are never even read (no backlog when the switch goes on)', async () => {
    const s = memStore(() => NOW);
    seed(s, { firstAt: iso(NOW - 3 * CONFIRM_MAX_AGE_MS), createdAt: iso(NOW - 2 * CONFIRM_MAX_AGE_MS) });
    const send = vi.fn(async () => 'sent' as const);
    expect(await retryPendingConfirmations(s, send, NOW)).toMatchObject({ due: 0 });
    expect(s.due).toHaveBeenCalledWith(iso(NOW - CONFIRM_MIN_AGE_MS), iso(NOW - CONFIRM_MAX_AGE_MS), 25);
  });
  it('a row another run already claimed is skipped; "gone" drops it; a thrown send counts as failed', async () => {
    const s = memStore(() => NOW);
    seed(s);
    (s.remove as any).mockResolvedValueOnce(false);
    const send = vi.fn(async () => 'sent' as const);
    expect(await retryPendingConfirmations(s, send, NOW)).toMatchObject({ sent: 0 });
    expect(send).not.toHaveBeenCalled();
    expect(await retryPendingConfirmations(s, async () => 'gone', NOW)).toMatchObject({ gone: 1 });
    expect(s.rows.size).toBe(0);
    seed(s);
    expect(await retryPendingConfirmations(s, async () => { throw new Error('x'); }, NOW)).toMatchObject({ failed: 1 });
    expect(s.rows.size).toBe(1);
  });
  it('stops starting rows once the shared budget is spent', async () => {
    const s = memStore(() => NOW);
    seed(s);
    const send = vi.fn(async () => 'sent' as const);
    await retryPendingConfirmations(s, send, NOW, { budget: { deadline: 100 }, clock: () => 100 });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('switch and live store', () => {
  it('CONFIRMATION_RETRY is on only for "1"', () => {
    expect(confirmationRetryOn({})).toBe(false);
    expect(confirmationRetryOn({ CONFIRMATION_RETRY: 'true' })).toBe(false);
    expect(confirmationRetryOn({ CONFIRMATION_RETRY: '1' })).toBe(true);
  });
  function recorder(result: any = { data: [], error: null }) {
    const calls: Array<[string, any[]]> = [];
    const chain: any = new Proxy({}, {
      get(_t, prop: string) {
        if (prop === 'then') return (res: any) => res(result);
        return (...args: any[]) => { calls.push([prop, args]); return chain; };
      },
    });
    return { db: { from: (t: string) => { calls.push(['from', [t]]); return chain; } } as any, calls };
  }
  it('add: one ab_events row of kind confirm_pending; a duplicate (23505) is fine; another error throws', async () => {
    const r = recorder({ data: null, error: null });
    await livePendingStore(r.db).add({ type: 'booking', id: 'a1', firstAt: 'T', attempts: 0 });
    expect(r.calls).toContainEqual(['from', ['ab_events']]);
    expect(r.calls).toContainEqual(['insert', [{ kind: 'confirm_pending', dedupe_key: 'confirm-pending:booking:a1', payload: { type: 'booking', id: 'a1', firstAt: 'T', attempts: 0 } }]]);
    await livePendingStore(recorder({ data: null, error: { code: '23505' } }).db).add({ type: 'booking', id: 'a1', firstAt: 'T', attempts: 0 });
    await expect(livePendingStore(recorder({ data: null, error: { message: 'x' } }).db).add({ type: 'booking', id: 'a1', firstAt: 'T', attempts: 0 })).rejects.toThrow('x');
  });
  it('remove: deletes by key and kind and is true only when a row went', async () => {
    const r = recorder({ data: [{ id: 'e' }], error: null });
    expect(await livePendingStore(r.db).remove('order', 'o1')).toBe(true);
    expect(r.calls).toContainEqual(['eq', ['dedupe_key', 'confirm-pending:order:o1']]);
    expect(r.calls).toContainEqual(['eq', ['kind', 'confirm_pending']]);
    expect(await livePendingStore(recorder({ data: [], error: null }).db).remove('order', 'o1')).toBe(false);
  });
  it('due: kind and both age bounds in the query; malformed payloads are skipped', async () => {
    const r = recorder({ data: [{ payload: { type: 'order', id: 'o1', firstAt: 'F', attempts: 2 }, created_at: 'C' }, { payload: { type: 'x', id: 'y' }, created_at: 'C' }], error: null });
    expect(await livePendingStore(r.db).due('OLD', 'NEW', 25)).toEqual([{ type: 'order', id: 'o1', firstAt: 'F', attempts: 2, createdAt: 'C' }]);
    expect(r.calls).toContainEqual(['eq', ['kind', 'confirm_pending']]);
    expect(r.calls).toContainEqual(['lt', ['created_at', 'OLD']]);
    expect(r.calls).toContainEqual(['gt', ['created_at', 'NEW']]);
    expect(r.calls).toContainEqual(['limit', [25]]);
  });
});
