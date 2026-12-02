// H152 (BOOK_RETRY_OWN_HOLD=1): a customer who left Stripe Checkout can book the same time again. Their own unpaid card
// hold at that start (same phone AND same email) is released once Stripe says its session is closed; anything else is
// still a duplicate. With the switch off the answer is today's plain 409 duplicate.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppointment } from '../../lib/bookings/publicFlow.js';
import { world } from './fakeRepo.js';

const T10 = '2026-11-03T15:00:00.000Z'; // Tue 10:00 EST
const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' };
const cardShop = { stripe_account_id: 'acct_1', stripe_charges_enabled: true };

function mk(state: 'expired' | 'complete' | 'unknown' = 'expired') {
  const w = world({ shop: cardShop });
  const closeCheckoutSession = vi.fn(async (_s: unknown, _id: string) => state);
  Object.assign(w.payments, { closeCheckoutSession });
  return { ...w, closeCheckoutSession };
}
const book = (w: ReturnType<typeof mk>, over: Record<string, unknown> = {}) =>
  createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: T10, customer, pay: 'card', ...over }, w.deps);

/** A first card booking that went to Stripe Checkout and was left there (the hold). */
async function abandoned(w: ReturnType<typeof mk>, over: Record<string, unknown> = {}) {
  const r = await book(w, over);
  expect(r.status).toBe(201);
  w.notified.length = 0;
  return w.state.appointments[0];
}

afterEach(() => vi.unstubAllEnvs());

describe('switch off: unchanged', () => {
  it('the same customer at the same start gets the plain 409 duplicate and the hold stays', async () => {
    const w = mk();
    const hold = await abandoned(w);
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate' } });
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.state.appointments).toHaveLength(1);
    expect(w.state.appointments[0]).toMatchObject({ id: hold.id, status: 'booked', payment_status: 'awaiting' });
  });
});

describe('BOOK_RETRY_OWN_HOLD=1', () => {
  const on = () => vi.stubEnv('BOOK_RETRY_OWN_HOLD', '1');

  it('card again: the old session is closed, the hold released without a notice, and a new checkout is made for the same barber', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    const r = await book(w);
    expect(r.status).toBe(201);
    expect(w.closeCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ id: w.ids.shopId }), `cs_${hold.id}`);
    const old = w.state.appointments.find((a) => a.id === hold.id)!;
    expect(old).toMatchObject({ status: 'cancelled', cancelled_by: 'customer', payment_status: 'none' });
    const fresh = w.state.appointments.find((a) => a.id !== hold.id)!;
    expect(fresh).toMatchObject({ status: 'booked', member_id: w.ids.mike, payment_status: 'awaiting', stripe_checkout_session_id: `cs_${fresh.id}` });
    expect((r.body as any).checkoutUrl).toBe(`https://checkout.stripe.test/${fresh.id}`);
    // no cancel notice for the released hold; the new card hold confirms on payment (notify skips it today)
    expect(w.notified).toEqual([{ kind: 'booking_created', appointmentId: fresh.id }]);
    expect(w.payments.refundAppointment).not.toHaveBeenCalled();
  });

  it('another way to pay: the hold is released and the booking is made in shop', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    const r = await book(w, { pay: 'shop', customer: { ...customer, email: ' SAM@Example.com ' } });
    expect(r.status).toBe(201);
    expect(w.state.appointments.find((a) => a.id === hold.id)!.status).toBe('cancelled');
    expect(w.state.appointments.find((a) => a.id !== hold.id)).toMatchObject({ status: 'booked', payment_method: 'shop', payment_status: 'none' });
  });

  it('Stripe says the session was paid: 409 duplicate (the confirmation is on its way), the hold stays', async () => {
    on();
    const w = mk('complete');
    const hold = await abandoned(w);
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate' } });
    expect(w.state.appointments).toHaveLength(1);
    expect(w.state.appointments[0]).toMatchObject({ id: hold.id, status: 'booked' });
  });

  it('Stripe cannot say: 409 duplicate marked unpaid, the hold stays', async () => {
    on();
    const w = mk('unknown');
    await abandoned(w);
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true } });
    expect(w.state.appointments).toHaveLength(1);
    expect(w.state.appointments[0].status).toBe('booked');
  });

  it('the same phone with another email never releases the hold (and Stripe is not asked)', async () => {
    on();
    const w = mk();
    await abandoned(w);
    expect(await book(w, { customer: { ...customer, email: 'someone@example.com' } })).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true } });
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.state.appointments[0].status).toBe('booked');
  });

  it('a hold that has no checkout session yet (still being made) is not released', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    w.state.appointments[0].stripe_checkout_session_id = null;
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true } });
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.state.appointments.find((a) => a.id === hold.id)!.status).toBe('booked');
  });

  it('a real booking (pay in shop) at that start is still a plain duplicate', async () => {
    on();
    const w = mk();
    expect((await book(w, { pay: 'shop' })).status).toBe(201);
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate' } });
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
  });

  it('a paid card booking at that start is still a plain duplicate', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    Object.assign(w.state.appointments[0], { payment_status: 'paid', amount_paid_cents: 3000, paid_at: '2026-11-02T12:01:00Z' });
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate' } });
    expect(w.state.appointments.find((a) => a.id === hold.id)!.status).toBe('booked');
  });

  it('a hold paid between the Stripe answer and the release is never overwritten', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    w.closeCheckoutSession.mockImplementationOnce(async () => {
      Object.assign(w.state.appointments[0], { payment_status: 'paid', amount_paid_cents: 3000 });
      return 'expired';
    });
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate' } });
    expect(w.state.appointments.find((a) => a.id === hold.id)).toMatchObject({ status: 'booked', payment_status: 'paid' });
  });
});
