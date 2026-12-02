// H158 (BOOK_HOLD_QUIET=1): an unpaid card hold (card + awaiting + nothing paid) was never confirmed to anyone, so a cancel
// of it sends nothing (no owner push or email, no customer email), a reschedule of it does not push or email the owner,
// and the owner cannot mark it done or no-show. Switch off: every message and answer as before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notify, type NotifyContext, type NotifyDeps } from '../../lib/bookings/notify.js';
import { createAppointment } from '../../lib/bookings/publicFlow.js';
import { markOwnerAppointment } from '../../lib/bookings/ownerFlow.js';
import { cancelAppointment } from '../../lib/bookings/core.js';
import { world } from './fakeRepo.js';

const HOLD = { payment_method: 'card', payment_status: 'awaiting', amount_paid_cents: 0 } as const;
const ctx = (over: Partial<NotifyContext['appt']> = {}): NotifyContext => ({
  appt: {
    id: 'appt-1', shop_id: 'shop-1', member_id: 'm1', start_at: '2026-10-23T18:00:00Z', end_at: '2026-10-23T18:30:00Z',
    service_name: 'Fade', price_cents: 3000, customer_name: 'Sam', customer_email: 'sam@example.com',
    status: 'booked', cancelled_by: null, payment_status: 'none', payment_method: 'shop',
    amount_paid_cents: 0, amount_refunded_cents: 0, manage_token: 'tok_abc', source: 'online', ...over,
  },
  shop: { id: 'shop-1', name: 'Fade Factory', slug: 'fade-factory', timezone: 'America/New_York', owner_id: 'owner-1', address: '1 Main St' },
  memberName: 'Mike',
  memberUserId: 'barber-1',
  ownerEmail: 'owner@example.com',
});
function mkDeps(c: NotifyContext) {
  return {
    loadContext: vi.fn(async () => c),
    sendEmail: vi.fn(async (_m: { to: string }) => 'sent' as const),
    push: vi.fn(async () => ({})),
    emailOwner: vi.fn(async () => 'sent' as const),
    ownerHasWebPlan: vi.fn(async () => true),
    now: () => Date.UTC(2026, 9, 21, 12),
  } satisfies NotifyDeps;
}
const on = () => vi.stubEnv('BOOK_HOLD_QUIET', '1');

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('notify, switch off: unchanged', () => {
  it('a customer cancel of a hold pushes the shop and emails the customer', async () => {
    const d = mkDeps(ctx({ ...HOLD, status: 'cancelled', cancelled_by: 'customer' }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by: 'customer', refundedCents: 0 }, d);
    expect(d.push).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
  it('a shop cancel of a hold emails the customer', async () => {
    const d = mkDeps(ctx({ ...HOLD, status: 'cancelled', cancelled_by: 'shop' }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by: 'shop', refundedCents: 0 }, d);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
  it('a customer reschedule of a hold pushes the shop', async () => {
    const d = mkDeps(ctx({ ...HOLD }));
    await notify({ kind: 'booking_rescheduled', appointmentId: 'appt-1', by: 'customer' }, d);
    expect(d.push).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe('notify, BOOK_HOLD_QUIET=1', () => {
  it.each(['customer', 'shop'] as const)('a cancel of a hold (by %s) that closed its Checkout sends nothing at all', async (by) => {
    on();
    const d = mkDeps(ctx({ ...HOLD, status: 'cancelled', cancelled_by: by }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by, refundedCents: 0, holdClosed: true }, d);
    expect(d.push).not.toHaveBeenCalled();
    expect(d.emailOwner).not.toHaveBeenCalled();
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  // Round 1: a Checkout paid before the cancel (webhook not yet recorded) is refunded by the webhook with no message, so
  // the cancel itself must still tell the customer. Also close-shop's give-up notice (lib/ios/closeShop.ts) carries no flag.
  it.each(['customer', 'shop'] as const)('a cancel of a hold (by %s) whose Checkout was not closed is told as before', async (by) => {
    on();
    const d = mkDeps(ctx({ ...HOLD, status: 'cancelled', cancelled_by: by }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by, refundedCents: 0 }, d);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sendEmail.mock.calls[0][0].to).toBe('sam@example.com');
    expect(d.push).toHaveBeenCalledTimes(by === 'customer' ? 1 : 0);
  });

  it('a customer reschedule of a hold: no push or email to the shop; the customer still gets the new time', async () => {
    on();
    const d = mkDeps(ctx({ ...HOLD }));
    await notify({ kind: 'booking_rescheduled', appointmentId: 'appt-1', by: 'customer' }, d);
    expect(d.push).not.toHaveBeenCalled();
    expect(d.emailOwner).not.toHaveBeenCalled();
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sendEmail.mock.calls[0][0].to).toBe('sam@example.com');
  });

  it.each([
    ['a paid card booking', { payment_method: 'card', payment_status: 'paid', amount_paid_cents: 3000 }],
    ['a card deposit', { payment_method: 'card', payment_status: 'deposit', amount_paid_cents: 1500 }],
    ['a manual booking awaiting payment', { payment_method: 'venmo', payment_status: 'awaiting', amount_paid_cents: 0 }],
    ['an in-shop booking', { payment_method: 'shop', payment_status: 'none', amount_paid_cents: 0 }],
  ])('%s is told as before', async (_n, over) => {
    on();
    const c = mkDeps(ctx({ ...over, status: 'cancelled', cancelled_by: 'customer' }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by: 'customer', refundedCents: 0 }, c);
    expect(c.push).toHaveBeenCalledTimes(1);
    expect(c.sendEmail).toHaveBeenCalledTimes(1);
    const r = mkDeps(ctx({ ...over }));
    await notify({ kind: 'booking_rescheduled', appointmentId: 'appt-1', by: 'customer' }, r);
    expect(r.push).toHaveBeenCalledTimes(1);
    expect(r.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('booking_created and reminders are not touched by the switch', async () => {
    on();
    const d = mkDeps(ctx({ payment_method: 'card', payment_status: 'paid', amount_paid_cents: 3000 }));
    await notify({ kind: 'booking_created', appointmentId: 'appt-1' }, d);
    expect(d.push).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe('owner mark done / no-show on a hold', () => {
  const cardShop = { stripe_account_id: 'acct_1', stripe_charges_enabled: true };
  async function holdIn(w: ReturnType<typeof world>) {
    const r = await createAppointment({
      slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: 'any', start: '2026-11-03T15:00:00.000Z',
      customer: { name: 'Sam', phone: '5551234567', email: 'sam@example.com' }, pay: 'card',
    }, w.deps);
    expect(r.status).toBe(201);
    return w.state.appointments[0];
  }

  it('switch off: allowed as before', async () => {
    const w = world({ shop: cardShop });
    const a = await holdIn(w);
    const r = await markOwnerAppointment('Bearer owner-jwt', a.id, { action: 'done' }, w.deps);
    expect(r.status).toBe(200);
    expect(w.state.appointments[0].status).toBe('done');
  });

  it.each(['done', 'no_show'] as const)('switch on: %s is refused with 409 not-markable, reason awaiting-payment, row unchanged', async (action) => {
    on();
    const w = world({ shop: cardShop });
    const a = await holdIn(w);
    const r = await markOwnerAppointment('Bearer owner-jwt', a.id, { action }, w.deps);
    expect(r).toEqual({ status: 409, body: { error: 'not-markable', reason: 'awaiting-payment' } });
    expect(w.state.appointments[0]).toMatchObject({ status: 'booked', payment_status: 'awaiting' });
  });

  it('switch on: once paid it can be marked done', async () => {
    on();
    const w = world({ shop: cardShop });
    const a = await holdIn(w);
    Object.assign(w.state.appointments[0], { payment_status: 'paid', amount_paid_cents: 3000 });
    expect((await markOwnerAppointment('Bearer owner-jwt', a.id, { action: 'done' }, w.deps)).status).toBe(200);
  });

  it('switch on: an in-shop booking can be marked done', async () => {
    on();
    const w = world();
    const r = await createAppointment({
      slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: 'any', start: '2026-11-03T15:00:00.000Z',
      customer: { name: 'Sam', phone: '5551234567', email: 'sam@example.com' }, pay: 'shop',
    }, w.deps);
    expect((await markOwnerAppointment('Bearer owner-jwt', (r.body as any).appointment.id, { action: 'no_show' }, w.deps)).status).toBe(200);
  });
});

// Review round 1: the quiet decision is made in cancelAppointment, where Stripe's answer is known. Only a Checkout Stripe
// says is closed (expired) makes the cancel quiet; a paid-in-flight ('complete') or unknown one keeps every message.
describe('cancelAppointment: holdClosed only when Stripe closed the Checkout', () => {
  const cardShop = { stripe_account_id: 'acct_1', stripe_charges_enabled: true };
  async function hold(state: 'expired' | 'complete' | 'unknown') {
    const w = world({ shop: cardShop });
    const closeCheckoutSession = vi.fn(async (_s: unknown, _id: string) => state);
    Object.assign(w.payments, { closeCheckoutSession });
    const r = await createAppointment({
      slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: 'any', start: '2026-11-03T15:00:00.000Z',
      customer: { name: 'Sam', phone: '5551234567', email: 'sam@example.com' }, pay: 'card',
    }, w.deps);
    expect(r.status).toBe(201);
    w.notified.length = 0;
    return { w, appt: w.state.appointments[0], closeCheckoutSession };
  }

  it('switch off: the Checkout is expired as before and the event carries no flag', async () => {
    const { w, appt, closeCheckoutSession } = await hold('expired');
    await cancelAppointment(w.deps, w.shop(), appt, 'shop');
    expect(w.payments.expireCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ id: w.ids.shopId }), `cs_${appt.id}`);
    expect(closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.notified).toEqual([{ kind: 'booking_cancelled', appointmentId: appt.id, by: 'shop', refundedCents: 0 }]);
  });

  it.each(['customer', 'shop'] as const)('switch on, Stripe closed it (by %s): holdClosed, so notify is quiet', async (by) => {
    on();
    const { w, appt, closeCheckoutSession } = await hold('expired');
    await cancelAppointment(w.deps, w.shop(), appt, by);
    expect(closeCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ id: w.ids.shopId }), `cs_${appt.id}`);
    expect(w.notified).toEqual([{ kind: 'booking_cancelled', appointmentId: appt.id, by, refundedCents: 0, holdClosed: true }]);
  });

  it.each(['complete', 'unknown'] as const)('switch on, Stripe says %s: no flag, and the customer still gets the cancel email', async (state) => {
    on();
    const { w, appt } = await hold(state);
    await cancelAppointment(w.deps, w.shop(), appt, 'shop');
    expect(w.notified).toEqual([{ kind: 'booking_cancelled', appointmentId: appt.id, by: 'shop', refundedCents: 0 }]);
    // The same event through the real notify, for the row as the cancel left it (card, awaiting, nothing paid yet).
    const d = mkDeps(ctx({ ...HOLD, id: appt.id, status: 'cancelled', cancelled_by: 'shop' }));
    await notify(w.notified[0], d);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sendEmail.mock.calls[0][0].to).toBe('sam@example.com');
  });

  it('switch on, a hold whose session was never stored: Stripe not asked, no flag', async () => {
    on();
    const { w, appt, closeCheckoutSession } = await hold('expired');
    w.state.appointments[0].stripe_checkout_session_id = null;
    await cancelAppointment(w.deps, w.shop(), { ...appt, stripe_checkout_session_id: null }, 'customer');
    expect(closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.payments.expireCheckoutSession).not.toHaveBeenCalled();
    expect(w.notified).toEqual([{ kind: 'booking_cancelled', appointmentId: appt.id, by: 'customer', refundedCents: 0 }]);
  });
});
