// H165 live wiring: the webhooks' live notify writes the pending row only with CONFIRMATION_RETRY=1; the cron sender sends the customer
// confirmation only, after re-checking the booking / order.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  result: 'failed' as any,
  notify: vi.fn(async (_e: any, _d?: any, cb?: (r: any) => void): Promise<void> => { cb?.(h.result); }),
  notifyOrder: vi.fn(async (_e: any, _d?: any, cb?: (r: any) => void): Promise<void> => { cb?.(h.result); }),
  bookingCtx: null as any,
  orderCtx: null as any,
  sendEmail: vi.fn(async (): Promise<any> => 'sent'),
  push: vi.fn(async () => ({})),
  emailOwner: vi.fn(async () => 'sent'),
}));
vi.mock('../../lib/bookings/notify.js', () => ({
  notify: h.notify,
  confirmationEmail: (ctx: any) => ({ to: ctx.appt.customer_email, subject: 'booking confirmation', html: '' }),
  liveNotifyDeps: () => ({ loadContext: async () => h.bookingCtx, sendEmail: h.sendEmail, push: h.push, emailOwner: h.emailOwner, now: () => 0 }),
}));
vi.mock('../../lib/store/notify.js', () => ({
  notifyOrder: h.notifyOrder,
  orderConfirmationEmail: (ctx: any) => ({ to: ctx.order.customer_email, subject: 'order confirmation', html: '' }),
  liveOrderNotifyDeps: () => ({ loadContext: async () => h.orderCtx, sendEmail: h.sendEmail, push: h.push, emailOwner: h.emailOwner, now: () => 0 }),
}));

import { liveWebhookDeps } from '../../lib/bookings/payments.js';
import { liveOrderWebhookDeps } from '../../lib/store/webhook.js';
import { liveConfirmSender } from '../../lib/bookings/confirmRetry.js';

function recorder(result: any = { data: [{ id: 'e' }], error: null }) {
  const calls: Array<[string, any[]]> = [];
  const chain: any = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') return (res: any) => res(result);
      return (...args: any[]) => { calls.push([prop, args]); return chain; };
    },
  });
  return { db: { from: (t: string) => { calls.push(['from', [t]]); return chain; } } as any, calls };
}
const inserts = (calls: Array<[string, any[]]>) => calls.filter((c) => c[0] === 'insert').map((c) => c[1][0]);

const NOW = Date.parse('2026-12-02T12:00:00Z');
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
  h.notify.mockClear(); h.notifyOrder.mockClear(); h.sendEmail.mockClear(); h.push.mockClear(); h.emailOwner.mockClear();
  h.sendEmail.mockResolvedValue('sent');
  h.result = 'failed';
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('webhook live notify', () => {
  it('switch off: booking and order notify exactly as before, no ab_events write', async () => {
    const b = recorder(); const o = recorder();
    await liveWebhookDeps(b.db).notify({ kind: 'booking_created', appointmentId: 'a1' });
    await liveOrderWebhookDeps(o.db).notify({ kind: 'order_created', orderId: 'o1' });
    await vi.waitFor(() => { expect(h.notify).toHaveBeenCalledTimes(1); expect(h.notifyOrder).toHaveBeenCalledTimes(1); });
    expect(b.calls).toEqual([]);
    expect(o.calls).toEqual([]);
  });
  it('switch on: the pending row goes in first and stays when the customer send failed', async () => {
    vi.stubEnv('CONFIRMATION_RETRY', '1');
    const b = recorder(); const o = recorder();
    await liveWebhookDeps(b.db).notify({ kind: 'booking_created', appointmentId: 'a1' });
    await liveOrderWebhookDeps(o.db).notify({ kind: 'order_created', orderId: 'o1' });
    await vi.waitFor(() => { expect(h.notify).toHaveBeenCalledTimes(1); expect(h.notifyOrder).toHaveBeenCalledTimes(1); });
    await new Promise((r) => setTimeout(r, 10));
    expect(inserts(b.calls)).toEqual([expect.objectContaining({ kind: 'confirm_pending', dedupe_key: 'confirm-pending:booking:a1' })]);
    expect(inserts(o.calls)).toEqual([expect.objectContaining({ kind: 'confirm_pending', dedupe_key: 'confirm-pending:order:o1' })]);
    expect(b.calls.some((c) => c[0] === 'delete')).toBe(false);
  });
  it('switch on: a sent confirmation drops its row; other kinds are untouched', async () => {
    vi.stubEnv('CONFIRMATION_RETRY', '1');
    h.result = 'sent';
    const b = recorder();
    await liveWebhookDeps(b.db).notify({ kind: 'booking_created', appointmentId: 'a1' });
    await vi.waitFor(() => expect(b.calls.some((c) => c[0] === 'delete')).toBe(true));
    const c = recorder();
    await liveWebhookDeps(c.db).notify({ kind: 'booking_cancelled', appointmentId: 'a1', by: 'customer' } as any);
    await vi.waitFor(() => expect(h.notify).toHaveBeenCalledTimes(2));
    expect(c.calls).toEqual([]);
  });
});

describe('liveConfirmSender (cron): the customer confirmation only, re-checked', () => {
  const appt = (over: Record<string, unknown> = {}) => ({ appt: { id: 'a1', status: 'booked', customer_email: 'j@example.com', payment_method: 'card', payment_status: 'paid', start_at: '2026-12-05T19:00:00Z', ...over }, shop: {} });
  const order = (over: Record<string, unknown> = {}) => ({ order: { id: 'o1', status: 'paid', customer_email: 'j@example.com', payment_method: 'card', payment_status: 'paid', ...over }, items: [], shop: {} });
  const P = (type: 'booking' | 'order') => ({ type, id: type === 'booking' ? 'a1' : 'o1', firstAt: 'F', attempts: 0 });
  it('booking: sends the confirmation and nothing else', async () => {
    h.bookingCtx = appt();
    expect(await liveConfirmSender({} as any)(P('booking'), NOW)).toBe('sent');
    expect(h.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ subject: 'booking confirmation', to: 'j@example.com' }));
    expect(h.push).not.toHaveBeenCalled();
    expect(h.emailOwner).not.toHaveBeenCalled();
    expect(h.notify).not.toHaveBeenCalled();
  });
  it.each([
    ['cancelled', { status: 'cancelled' }], ['no address', { customer_email: null }], ['unpaid card hold', { payment_status: 'awaiting' }],
    ['already started', { start_at: '2026-12-02T11:00:00Z' }],
  ])('booking %s: gone, nothing sent', async (_n, over) => {
    h.bookingCtx = appt(over);
    expect(await liveConfirmSender({} as any)(P('booking'), NOW)).toBe('gone');
    expect(h.sendEmail).not.toHaveBeenCalled();
  });
  it('booking not found: gone; a failed send: failed; skipped (no SMTP): gone', async () => {
    h.bookingCtx = null;
    expect(await liveConfirmSender({} as any)(P('booking'), NOW)).toBe('gone');
    h.bookingCtx = appt();
    h.sendEmail.mockResolvedValueOnce('failed');
    expect(await liveConfirmSender({} as any)(P('booking'), NOW)).toBe('failed');
    h.sendEmail.mockResolvedValueOnce('skipped');
    expect(await liveConfirmSender({} as any)(P('booking'), NOW)).toBe('gone');
  });
  it('order: sends the confirmation only; cancelled, unpaid or no address is gone', async () => {
    h.orderCtx = order();
    expect(await liveConfirmSender({} as any)(P('order'), NOW)).toBe('sent');
    expect(h.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ subject: 'order confirmation' }));
    expect(h.push).not.toHaveBeenCalled();
    expect(h.notifyOrder).not.toHaveBeenCalled();
    for (const over of [{ status: 'cancelled' }, { payment_status: 'awaiting' }, { customer_email: null }]) {
      h.orderCtx = order(over);
      expect(await liveConfirmSender({} as any)(P('order'), NOW)).toBe('gone');
    }
    expect(h.sendEmail).toHaveBeenCalledTimes(1);
  });
  it.each([['ready'], ['shipped'], ['done']])('order already %s: gone, no late "order confirmed" after the order moved on', async (status) => {
    h.orderCtx = order({ status });
    expect(await liveConfirmSender({} as any)(P('order'), NOW)).toBe('gone');
    expect(h.sendEmail).not.toHaveBeenCalled();
  });
  it('order still new (paid, status not moved yet): the confirmation is sent', async () => {
    h.orderCtx = order({ status: 'new' });
    expect(await liveConfirmSender({} as any)(P('order'), NOW)).toBe('sent');
    expect(h.sendEmail).toHaveBeenCalledTimes(1);
  });
});
