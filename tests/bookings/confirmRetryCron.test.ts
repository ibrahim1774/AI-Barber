// H165: the /api/book/reminders cron runs the confirmation retry only with CONFIRMATION_RETRY=1, inside the shared sweep budget.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  runReminders: vi.fn(async () => ({ due: 0, sent: 0, failed: 0 })),
  retry: vi.fn(async () => ({ due: 1, sent: 1, gone: 0, failed: 0, dropped: 0 })),
}));
vi.mock('../../lib/bookings/notify.js', () => ({ runReminders: h.runReminders, REMINDER_BUDGET_MS: 250_000, liveReminderDeps: () => ({}) }));
vi.mock('../../lib/bookings/core.js', () => ({ expireStaleCardHolds: vi.fn(async () => ({ expired: 0 })), retryPendingRefunds: vi.fn(async () => ({ retried: 0 })) }));
vi.mock('../../lib/bookings/live.js', () => ({ liveDeps: () => ({}) }));
vi.mock('../../lib/store/core.js', () => ({ expireStaleOrderHolds: vi.fn(async () => ({ expired: 0 })), retryPendingOrderRefunds: vi.fn(async () => ({ retried: 0 })) }));
vi.mock('../../lib/store/live.js', () => ({ liveStoreDeps: () => ({}) }));
vi.mock('../../lib/bookings/payments.js', () => ({ serviceDb: () => ({ db: true }) }));
vi.mock('../../lib/bookings/confirmRetry.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/bookings/confirmRetry.js')>()),
  retryPendingConfirmations: h.retry, livePendingStore: () => ({ store: true }), liveConfirmSender: () => 'sender',
}));
import reminders from '../../api/book/reminders.js';

const mkRes = () => { const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn(), end: vi.fn(), setHeader: vi.fn() }; return res; };
const cron = { headers: { 'user-agent': 'vercel-cron/1.0' } };
beforeEach(() => { delete process.env.CRON_SECRET; h.retry.mockClear(); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('reminders cron, confirmation retry step', () => {
  it('off: not run and absent from the answer', async () => {
    const res = mkRes();
    await reminders(cron, res);
    expect(h.retry).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0]).not.toHaveProperty('confirmations');
  });
  it('on: runs with the shared budget before the reminders and reports its summary', async () => {
    vi.stubEnv('CONFIRMATION_RETRY', '1');
    const res = mkRes();
    await reminders(cron, res);
    expect(h.retry).toHaveBeenCalledWith({ store: true }, 'sender', expect.any(Number), { budget: { deadline: expect.any(Number) } });
    expect(h.retry.mock.invocationCallOrder[0]).toBeLessThan(h.runReminders.mock.invocationCallOrder.at(-1)!);
    expect(res.json.mock.calls[0][0]).toMatchObject({ ok: true, confirmations: { due: 1, sent: 1 } });
  });
  it('on: a failing retry step does not stop the reminders', async () => {
    vi.stubEnv('CONFIRMATION_RETRY', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.retry.mockRejectedValueOnce(new Error('db'));
    const res = mkRes();
    await reminders(cron, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0]).toMatchObject({ confirmations: { error: true } });
  });
});
