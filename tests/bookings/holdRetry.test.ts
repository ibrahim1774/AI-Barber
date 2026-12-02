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

/** A first card booking that went to Stripe Checkout and was left there (the hold); the retry comes a minute later. */
async function abandoned(w: ReturnType<typeof mk>, over: Record<string, unknown> = {}) {
  const r = await book(w, over);
  expect(r.status).toBe(201);
  w.notified.length = 0;
  w.setNow('2026-11-02T12:01:00Z'); // past HOLD_RETRY_GRACE_MS (round 1: a younger hold is never released)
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

// Review round 1: the hold is released only once the new booking can go ahead (caps, pay method, free barber), never in
// its first HOLD_RETRY_GRACE_MS, and every branch of the guarded release is pinned.
describe('BOOK_RETRY_OWN_HOLD=1, round 1: release only when the booking can go ahead', () => {
  const on = () => vi.stubEnv('BOOK_RETRY_OWN_HOLD', '1');
  const kept = (w: ReturnType<typeof mk>, holdId: string) => {
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.payments.expireCheckoutSession).not.toHaveBeenCalled();
    expect(w.state.appointments).toHaveLength(1);
    expect(w.state.appointments[0]).toMatchObject({ id: holdId, status: 'booked', payment_status: 'awaiting', stripe_checkout_session_id: `cs_${holdId}` });
  };

  it('over the customer limit: 429, and the hold stays booked and payable (Stripe never asked)', async () => {
    on();
    vi.stubEnv('BOOK_CUSTOMER_LIMITS', '1');
    const w = mk();
    const hold = await abandoned(w);
    const shopHits: string[] = [];
    w.deps.limits = { shopBooking: async (id) => { shopHits.push(id); return true; }, customerBooking: async () => false };
    const r = await book(w);
    expect(r.status).toBe(429);
    expect((r.body as any).error).toBe('rate-limited');
    expect(shopHits).toEqual([]);
    kept(w, hold.id);
  });

  it('over the shop cap: 429, and the hold stays', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    w.deps.limits = { shopBooking: async () => false };
    const r = await book(w);
    expect(r.status).toBe(429);
    expect((r.body as any).message).toMatch(/This shop is getting a lot of bookings/);
    kept(w, hold.id);
  });

  it('pay in shop at a shop that requires card: 400 card-required, and the hold stays', async () => {
    on();
    const w = mk();
    w.state.shops[0].require_card = true;
    const hold = await abandoned(w);
    expect(await book(w, { pay: 'shop' })).toEqual({ status: 400, body: { error: 'card-required', field: 'pay' } });
    kept(w, hold.id);
  });

  it('min notice has passed since the hold was made: 409 duplicate unpaid, the hold stays, no limit counted', async () => {
    on();
    vi.stubEnv('BOOK_CUSTOMER_LIMITS', '1');
    const w = mk();
    w.state.shops[0].min_notice_min = 60;
    w.setNow('2026-11-03T13:50:00Z'); // 70 min before 10:00 EST
    expect((await book(w)).status).toBe(201);
    const hold = w.state.appointments[0];
    w.setNow('2026-11-03T14:05:00Z'); // 55 min before: inside the notice
    const hits: string[] = [];
    w.deps.limits = { shopBooking: async () => { hits.push('shop'); return true; }, customerBooking: async () => { hits.push('customer'); return true; } };
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true } });
    expect(hits).toEqual([]);
    kept(w, hold.id);
  });

  it('a second tap while the browser is going to Stripe: the young hold is not released; after the grace it is', async () => {
    on();
    const w = mk();
    expect((await book(w)).status).toBe(201);
    const first = w.state.appointments[0];
    // Round 2: this refusal now also carries retryAfterSec (additive), the seconds left in the grace.
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true, retryAfterSec: 30 } });
    w.setNow('2026-11-02T12:00:29.999Z');
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true, retryAfterSec: 1 } });
    kept(w, first.id);
    w.setNow('2026-11-02T12:00:30Z'); // HOLD_RETRY_GRACE_MS after it was made
    expect((await book(w)).status).toBe(201);
    expect(w.state.appointments.find((a) => a.id === first.id)!.status).toBe('cancelled');
  });

  it('released by the webhook or the sweep at the same moment: the booking goes ahead', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    w.closeCheckoutSession.mockImplementationOnce(async () => {
      Object.assign(w.state.appointments[0], { status: 'cancelled', cancelled_by: 'customer', payment_status: 'none' });
      return 'expired';
    });
    const r = await book(w);
    expect(r.status).toBe(201);
    expect(w.state.appointments.map((a) => [a.id === hold.id ? 'old' : 'new', a.status, a.payment_status])).toEqual([
      ['old', 'cancelled', 'none'],
      ['new', 'booked', 'awaiting'],
    ]);
  });

  it('the hold row gone meanwhile: the booking goes ahead', async () => {
    on();
    const w = mk();
    await abandoned(w);
    w.closeCheckoutSession.mockImplementationOnce(async () => { w.state.appointments.splice(0, 1); return 'expired'; });
    expect((await book(w)).status).toBe(201);
    expect(w.state.appointments).toHaveLength(1);
    expect(w.state.appointments[0]).toMatchObject({ status: 'booked', payment_status: 'awaiting' });
  });

  it('two holds of the customer at that start (two barbers): both are left out, both released, one booking made', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w);
    const twinId = '00000000-0000-4000-8000-00000000beef';
    w.state.appointments.push({ ...hold, id: twinId, member_id: w.ids.jay, stripe_checkout_session_id: `cs_${twinId}`, manage_token: 'y'.repeat(40) });
    const r = await book(w, { memberId: w.ids.jay }); // Jay is free only once his own hold is left out too
    expect(r.status).toBe(201);
    expect(w.closeCheckoutSession).toHaveBeenCalledTimes(2);
    expect(w.state.appointments.filter((a) => a.status === 'cancelled').map((a) => a.id).sort()).toEqual([hold.id, twinId].sort());
    expect(w.state.appointments.filter((a) => a.status === 'booked')).toEqual([expect.objectContaining({ member_id: w.ids.jay })]);
  });

  it('pinned: a checkout Stripe cannot make after the release answers 502, and the old hold is gone too', async () => {
    on();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = mk();
    const hold = await abandoned(w);
    w.payments.createCardCheckout.mockRejectedValueOnce(Object.assign(new Error('stripe down'), { status: 500 }));
    const r = await book(w);
    expect(r).toEqual({ status: 502, body: { error: 'payment-unavailable' } });
    expect(w.state.appointments.filter((a) => a.status !== 'cancelled')).toEqual([]);
    expect(w.state.appointments.find((a) => a.id === hold.id)!.status).toBe('cancelled');
    err.mockRestore();
  });
});

// Review round 2: a refusal that is only because the hold is under HOLD_RETRY_GRACE_MS old carries retryAfterSec (additive),
// so the page does not tell a customer who came straight back from Stripe to wait 30 minutes. Every other unpaid refusal
// (waiting would not help) is answered exactly as in round 1.
describe('BOOK_RETRY_OWN_HOLD=1, round 2: a hold too young to release says when to try again', () => {
  const on = () => vi.stubEnv('BOOK_RETRY_OWN_HOLD', '1');

  it('back from Stripe after 10 seconds, pay in shop: 409 with retryAfterSec 20 and the hold kept; at 30 seconds it books', async () => {
    on();
    const w = mk();
    expect((await book(w)).status).toBe(201); // the hold, made at 12:00:00
    const hold = w.state.appointments[0];
    w.setNow('2026-11-02T12:00:10Z');
    expect(await book(w, { pay: 'shop' })).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true, retryAfterSec: 20 } });
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.state.appointments).toEqual([expect.objectContaining({ id: hold.id, status: 'booked', payment_status: 'awaiting' })]);
    w.setNow('2026-11-02T12:00:30Z'); // retryAfterSec later
    expect((await book(w, { pay: 'shop' })).status).toBe(201);
    expect(w.state.appointments.find((a) => a.id === hold.id)!.status).toBe('cancelled');
  });

  it('the wait is rounded up and never 0', async () => {
    on();
    const w = mk();
    expect((await book(w)).status).toBe(201);
    expect(((await book(w)).body as any).retryAfterSec).toBe(30); // the same moment
    w.setNow('2026-11-02T12:00:00.001Z');
    expect(((await book(w)).body as any).retryAfterSec).toBe(30);
    w.setNow('2026-11-02T12:00:29.999Z');
    expect(((await book(w)).body as any).retryAfterSec).toBe(1);
  });

  it('two own holds: the wait is for the younger one', async () => {
    on();
    const w = mk();
    const hold = await abandoned(w); // made at 12:00:00, now 12:01:00
    const twinId = '00000000-0000-4000-8000-00000000beef';
    w.state.appointments.push({ ...hold, id: twinId, member_id: w.ids.jay, stripe_checkout_session_id: `cs_${twinId}`, manage_token: 'y'.repeat(40), created_at: '2026-11-02T12:00:55.000Z' });
    expect(await book(w, { memberId: w.ids.jay })).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true, retryAfterSec: 25 } });
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
  });

  it('waiting would not help: another email or no session yet gets no retryAfterSec, even while the hold is young', async () => {
    on();
    const w = mk();
    expect((await book(w)).status).toBe(201);
    w.setNow('2026-11-02T12:00:10Z');
    expect(await book(w, { customer: { ...customer, email: 'someone@example.com' } })).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true } });
    w.state.appointments[0].stripe_checkout_session_id = null;
    expect(await book(w)).toEqual({ status: 409, body: { error: 'duplicate', unpaid: true } });
    expect(w.closeCheckoutSession).not.toHaveBeenCalled();
  });

  it('switch off: a young hold is still the plain 409 duplicate', async () => {
    const w = mk();
    expect((await book(w)).status).toBe(201);
    w.setNow('2026-11-02T12:00:10Z');
    expect(await book(w, { pay: 'shop' })).toEqual({ status: 409, body: { error: 'duplicate' } });
  });
});
