// H55 (BOOK_MARK_DEPOSIT=1): a deposit sent by Cash App, Venmo, Zelle or PayPal can be recorded as a deposit.
// Before, the only way to record it was Mark paid, which writes the full price, so barber and customer both saw the
// booking as paid in full. POST /api/shop/appointments/:id/mark { action: 'deposit' } writes payment_status 'deposit'
// with amount_paid_cents = the deposit the booking page asked the customer to send (computed as POST /api/book/sent does);
// Mark paid still records the balance afterwards. Switch off: 'deposit' is 400 invalid action, as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { markOwnerAppointment } from '../../lib/bookings/ownerFlow.js';
import { createAppointment, getManage } from '../../lib/bookings/publicFlow.js';
import { world } from './fakeRepo.js';

const AUTH = 'Bearer owner-jwt';
const on = () => vi.stubEnv('BOOK_MARK_DEPOSIT', '1');
afterEach(() => vi.unstubAllEnvs());

/** Cards on (so deposits are live) and a Venmo handle; a $40 cut with a 25% deposit ($10). */
function shop() {
  const w = world({ shop: { stripe_account_id: 'acct_1', stripe_charges_enabled: true, manual_handles: { venmo: '@fresh' } } });
  Object.assign(w.state.services[0], { price_cents: 4000, deposit_type: 'percent', deposit_value: 25 });
  return w;
}
async function book(w: ReturnType<typeof world>, pay: 'manual' | 'shop' | 'card' = 'manual') {
  const r = await createAppointment({
    slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: '2026-11-03T15:00:00.000Z',
    customer: { name: 'Sam', phone: '5551234567', email: 'sam@example.com' }, pay,
  }, w.deps);
  expect(r.status).toBe(201);
  return { appt: w.state.appointments.at(-1)!, depositCents: (r.body as any).appointment.depositCents as number };
}
const mark = (w: ReturnType<typeof world>, id: string, action: string, extra: Record<string, unknown> = {}) =>
  markOwnerAppointment(AUTH, id, { action, ...extra }, w.deps);

describe('switch off: unchanged', () => {
  it("'deposit' is 400 invalid action and nothing changes", async () => {
    const w = shop();
    const { appt } = await book(w);
    const before = JSON.stringify(w.state.appointments[0]);
    expect(await mark(w, appt.id, 'deposit')).toEqual({ status: 400, body: { error: 'invalid', field: 'action' } });
    expect(JSON.stringify(w.state.appointments[0])).toBe(before);
  });
});

describe('switch off: amountCents changes nothing', () => {
  it("'deposit' with an amount is still 400 invalid action; 'paid' ignores it", async () => {
    const w = shop();
    const { appt } = await book(w);
    expect(await mark(w, appt.id, 'deposit', { amountCents: 1000 })).toEqual({ status: 400, body: { error: 'invalid', field: 'action' } });
    expect(((await mark(w, appt.id, 'paid', { amountCents: 'x' })).body as any).appointment).toMatchObject({ paymentStatus: 'paid', amountPaidCents: 4000 });
  });
});

// Review round 1: nothing stores the deposit a booking was made with, so the deposit worked out at mark time follows TODAY's
// settings. The app sends what was received (amountCents) and that is what is recorded.
describe('BOOK_MARK_DEPOSIT=1: settings changed after the booking', () => {
  it('the deposit went from 25% to 50%: amountCents 1000 records the $10 the customer was asked for', async () => {
    on();
    const w = shop();
    const { appt, depositCents } = await book(w);
    expect(depositCents).toBe(1000);
    w.state.services[0].deposit_value = 50;
    const r = await mark(w, appt.id, 'deposit', { amountCents: 1000 });
    expect((r.body as any).appointment).toMatchObject({ paymentStatus: 'deposit', amountPaidCents: 1000 });
    expect(w.state.appointments[0]).toMatchObject({ payment_status: 'deposit', amount_paid_cents: 1000 });
  });

  it('without amountCents the amount is the deposit as set now (pinned: 50% of $40 = $20)', async () => {
    on();
    const w = shop();
    const { appt } = await book(w);
    w.state.services[0].deposit_value = 50;
    expect(((await mark(w, appt.id, 'deposit')).body as any).appointment).toMatchObject({ paymentStatus: 'deposit', amountPaidCents: 2000 });
  });

  it('cards turned off after the booking: amountCents still records the $10', async () => {
    on();
    const w = shop();
    const { appt } = await book(w);
    w.state.shops[0].stripe_charges_enabled = false;
    expect(((await mark(w, appt.id, 'deposit', { amountCents: 1000 })).body as any).appointment).toMatchObject({ paymentStatus: 'deposit', amountPaidCents: 1000 });
  });

  it('the service was deleted or its deposit removed: amountCents still records it', async () => {
    on();
    for (const change of [(w: ReturnType<typeof world>) => { w.state.services = []; }, (w: ReturnType<typeof world>) => { w.state.services[0].deposit_type = 'none'; }]) {
      const w = shop();
      const { appt } = await book(w);
      change(w);
      expect(((await mark(w, appt.id, 'deposit', { amountCents: 1000 })).body as any).appointment).toMatchObject({ paymentStatus: 'deposit', amountPaidCents: 1000 });
    }
  });

  it('a bad amount: 400 invalid amountCents, nothing written', async () => {
    on();
    const w = shop();
    const { appt } = await book(w);
    const before = JSON.stringify(w.state.appointments[0]);
    for (const amountCents of [0, -100, 10.5, '1000', true, 4000, 5000, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect([amountCents, await mark(w, appt.id, 'deposit', { amountCents })]).toEqual([amountCents, { status: 400, body: { error: 'invalid', field: 'amountCents' } }]);
    }
    expect(JSON.stringify(w.state.appointments[0])).toBe(before);
  });

  it('with amountCents: pay in shop, card or no price is still refused', async () => {
    on();
    const ws = shop();
    const inShop = await book(ws, 'shop');
    expect(await mark(ws, inShop.appt.id, 'deposit', { amountCents: 1000 })).toEqual({ status: 409, body: { error: 'not-markable', reason: 'no-deposit' } });
    const wc = shop();
    const card = await book(wc, 'card');
    expect(await mark(wc, card.appt.id, 'deposit', { amountCents: 1000 })).toEqual({ status: 409, body: { error: 'card-payment' } });
    const wn = shop();
    const noPrice = await book(wn);
    wn.state.appointments[0].price_cents = null;
    expect(await mark(wn, noPrice.appt.id, 'deposit', { amountCents: 1000 })).toEqual({ status: 409, body: { error: 'not-markable', reason: 'no-deposit' } });
  });
});

describe('BOOK_MARK_DEPOSIT=1', () => {
  it('a Venmo deposit booking: records the $10 deposit the page asked for; the balance stays due; Mark paid then pays it in full', async () => {
    on();
    const w = shop();
    const { appt, depositCents } = await book(w);
    expect(depositCents).toBe(1000);
    const r = await mark(w, appt.id, 'deposit');
    expect(r.status).toBe(200);
    expect((r.body as any).appointment).toMatchObject({ paymentStatus: 'deposit', amountPaidCents: 1000, paymentMethod: 'venmo', status: 'booked' });
    expect(w.state.appointments[0]).toMatchObject({ payment_status: 'deposit', amount_paid_cents: 1000, payment_method: 'venmo' });
    // The customer's manage page now shows the deposit, not "paid in full".
    const g = (await getManage({ token: appt.manage_token }, w.deps)).body as any;
    expect(g.appointment).toMatchObject({ paymentStatus: 'deposit', amountPaidCents: 1000, priceCents: 4000 });
    // A repeated tap changes nothing.
    expect((await mark(w, appt.id, 'deposit')).status).toBe(200);
    expect(w.state.appointments[0].amount_paid_cents).toBe(1000);
    // The balance: Mark paid as before.
    expect(((await mark(w, appt.id, 'paid')).body as any).appointment).toMatchObject({ paymentStatus: 'paid', amountPaidCents: 4000 });
    // After paid in full, a deposit mark is refused.
    expect(await mark(w, appt.id, 'deposit')).toEqual({ status: 409, body: { error: 'not-markable' } });
  });

  it('card bookings: 409 card-payment (Stripe owns card money)', async () => {
    on();
    const w = shop();
    const { appt } = await book(w, 'card');
    expect(await mark(w, appt.id, 'deposit')).toEqual({ status: 409, body: { error: 'card-payment' } });
  });

  it('no deposit to record: 409 not-markable, reason no-deposit, nothing written', async () => {
    on();
    const cases: [string, (w: ReturnType<typeof world>) => void, 'manual' | 'shop'][] = [
      ['pay in shop', () => {}, 'shop'],
      ['the service has no deposit', (w) => { w.state.services[0].deposit_type = 'none'; }, 'manual'],
      ['cards are off now (no deposit is asked for)', (w) => { w.state.shops[0].stripe_charges_enabled = false; }, 'manual'],
      ['no price', (w) => { w.state.appointments[0].price_cents = null; }, 'manual'],
      ['the deposit is the whole price', (w) => { Object.assign(w.state.services[0], { deposit_type: 'percent', deposit_value: 100 }); }, 'manual'],
      ['the service was deleted', (w) => { w.state.services = []; }, 'manual'],
    ];
    for (const [name, change, pay] of cases) {
      const w = shop();
      const { appt } = await book(w, pay);
      change(w);
      const before = JSON.stringify(w.state.appointments[0]);
      expect([name, await mark(w, appt.id, 'deposit')]).toEqual([name, { status: 409, body: { error: 'not-markable', reason: 'no-deposit' } }]);
      expect(JSON.stringify(w.state.appointments[0])).toBe(before);
    }
  });

  it('a cancelled booking: 409 not-markable', async () => {
    on();
    const w = shop();
    const { appt } = await book(w);
    w.state.appointments[0].status = 'cancelled';
    expect(await mark(w, appt.id, 'deposit')).toEqual({ status: 409, body: { error: 'not-markable' } });
  });

  it('a concurrent change wins (compare-and-set on what was read)', async () => {
    on();
    const w = shop();
    const { appt } = await book(w);
    const real = w.deps.repo.updateAppointment;
    w.deps.repo.updateAppointment = vi.fn(async (id, patch, g) => {
      // Marked paid in full by another tap between the read and the write.
      Object.assign(w.state.appointments[0], { payment_status: 'paid', amount_paid_cents: 4000 });
      return real(id, patch, g);
    }) as any;
    expect(await mark(w, appt.id, 'deposit')).toEqual({ status: 409, body: { error: 'not-markable' } });
    expect(w.state.appointments[0]).toMatchObject({ payment_status: 'paid', amount_paid_cents: 4000 });
  });

  it('unknown actions are still 400', async () => {
    on();
    const w = shop();
    const { appt } = await book(w);
    expect(await mark(w, appt.id, 'half')).toEqual({ status: 400, body: { error: 'invalid', field: 'action' } });
  });
});
