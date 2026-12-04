// H50 (STORE_RESUBMIT_CHANGED=1): a store customer starts a card checkout, comes back from Stripe without paying (the
// page keeps its clientKey), then places the order another way. Before, the repeated clientKey answered from the unpaid
// card hold: the page showed "Order placed" for an order the barber never sees, and the sweep cancelled it later. With
// the switch on, a repeat whose pay choice, pickup or shipping, items or total differ from the live hold closes the
// hold's Checkout, cancels the hold and answers 409 checkout-expired; the page (src/shop/logic.ts placeOrder) then makes
// a new clientKey and sends the order once more. Review round 1: a corrected email or typed shipping address counts as
// a change too (the old Checkout was prefilled with the old ones). Switch off: as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOrder } from '../../lib/store/publicFlow.js';
import { storeWorld, type StoreWorld } from './fakeRepo.js';

const on = () => vi.stubEnv('STORE_RESUBMIT_CHANGED', '1');
afterEach(() => vi.unstubAllEnvs());

const ADDRESS = { name: 'Sam Lee', line1: '1 Main St', city: 'Austin', state: 'TX', postalCode: '78701' };

/** Two beard oils, card, pickup: $30. */
function cardBody(w: StoreWorld, over: Record<string, unknown> = {}) {
  return {
    slug: 'fresh-cuts',
    clientKey: randomUUID(),
    items: [{ productId: w.ids.oil, quantity: 2 }],
    customer: { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' },
    fulfilment: 'pickup',
    pay: 'card',
    expectedTotalCents: 3000,
    ...over,
  };
}

async function startCard(w: StoreWorld, over: Record<string, unknown> = {}) {
  const b = cardBody(w, over);
  const r1 = await createOrder(b, w.deps);
  expect(r1.status).toBe(201);
  expect((r1.body as any).checkoutUrl).toBeTruthy();
  return { b, r1, hold: w.state.orders[0] };
}

const CHANGES: [string, (w: StoreWorld) => Record<string, unknown>][] = [
  ['pay at pickup', () => ({ pay: 'shop' })],
  ['Cash App', () => ({ pay: 'manual', method: 'cashapp' })],
  ['shipping', () => ({ fulfilment: 'shipping', address: ADDRESS, expectedTotalCents: 3500 })],
  ['one more item', (w) => ({ items: [{ productId: w.ids.oil, quantity: 3 }], expectedTotalCents: 4500 })],
  ['another item, same total', (w) => ({ items: [{ productId: w.ids.balm, quantity: 1 }, { productId: w.ids.oil, quantity: 1 }], expectedTotalCents: 3500 })],
];

describe('switch off: unchanged', () => {
  it.each(CHANGES)('a repeat changed to %s still answers from the card hold (its Checkout URL)', async (_n, change) => {
    vi.stubEnv('STORE_RESUBMIT_CHANGED', '');
    const w = storeWorld();
    const { b, r1, hold } = await startCard(w);
    const r2 = await createOrder({ ...b, ...change(w) }, w.deps);
    expect(r2).toEqual(r1);
    expect(w.state.orders).toHaveLength(1);
    expect(w.order(hold.id)).toMatchObject({ status: 'new', payment_method: 'card', payment_status: 'awaiting' });
    expect(w.payments.closeCheckoutSession).not.toHaveBeenCalled();
  });
});

describe('switch on', () => {
  it.each(CHANGES)('a repeat changed to %s: Checkout closed, hold cancelled, 409 checkout-expired', async (_n, change) => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w);
    const r2 = await createOrder({ ...b, ...change(w) }, w.deps);
    expect(r2).toEqual({ status: 409, body: { error: 'checkout-expired' } });
    expect(w.payments.closeCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ id: w.ids.shopId }), `cs_${hold.id}`);
    expect(w.order(hold.id)).toMatchObject({ status: 'cancelled', cancelled_by: 'customer', payment_status: 'none' });
    expect(w.state.orders).toHaveLength(1);
    expect(w.notified).toHaveLength(1); // only the first submit's (a no-op for a card hold)
  });

  it('the page retry with a new clientKey places the pay-at-pickup order the customer sees', async () => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w);
    expect((await createOrder({ ...b, pay: 'shop' }, w.deps)).status).toBe(409);
    const r3 = await createOrder({ ...b, pay: 'shop', clientKey: randomUUID() }, w.deps);
    expect(r3.status).toBe(201);
    expect((r3.body as any).checkoutUrl).toBeUndefined();
    const placed = w.state.orders.find((o) => o.id !== hold.id)!;
    expect(placed).toMatchObject({ status: 'new', payment_method: 'shop', payment_status: 'none' });
    expect(w.order(hold.id).status).toBe('cancelled');
  });

  it('the same submit again (a double tap or a return from Stripe) still gets the open Checkout back', async () => {
    on();
    const w = storeWorld();
    const { b, r1, hold } = await startCard(w);
    const r2 = await createOrder({ ...b }, w.deps);
    expect(r2).toEqual(r1);
    expect(w.order(hold.id).status).toBe('new');
    expect(w.payments.closeCheckoutSession).not.toHaveBeenCalled();
  });

  it('changed name, phone or note alone is not a change: the open Checkout comes back', async () => {
    on();
    const w = storeWorld();
    const { b, r1 } = await startCard(w);
    const r2 = await createOrder({ ...b, customer: { name: 'Sam L', phone: '(555) 123-0000', email: 'sam@example.com' }, note: 'hi' }, w.deps);
    expect(r2).toEqual(r1);
  });

  it('Stripe says the Checkout was paid: the hold is kept and answered as before', async () => {
    on();
    const w = storeWorld();
    const { b, r1, hold } = await startCard(w);
    w.payments.closeCheckoutSession.mockResolvedValueOnce('complete');
    const r2 = await createOrder({ ...b, pay: 'shop' }, w.deps);
    expect(r2).toEqual(r1);
    expect(w.order(hold.id)).toMatchObject({ status: 'new', payment_status: 'awaiting' });
  });

  it('Stripe cannot be asked: the hold is still cancelled (a late payment is refunded by the webhook) and 409', async () => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w);
    w.payments.closeCheckoutSession.mockRejectedValueOnce(new Error('down'));
    const e = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r2 = await createOrder({ ...b, pay: 'shop' }, w.deps);
    e.mockRestore();
    expect(r2).toEqual({ status: 409, body: { error: 'checkout-expired' } });
    expect(w.order(hold.id).status).toBe('cancelled');
  });

  it('a hold paid meanwhile is never cancelled: the answer is the paid order', async () => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w);
    Object.assign(w.order(hold.id), { status: 'paid', payment_status: 'paid', amount_paid_cents: 3000 });
    const r2 = await createOrder({ ...b, pay: 'shop' }, w.deps);
    expect(r2.status).toBe(201);
    expect((r2.body as any).checkoutUrl).toBeUndefined();
    expect(w.order(hold.id).status).toBe('paid');
    expect(w.payments.closeCheckoutSession).not.toHaveBeenCalled();
  });

  it('a payment that lands between the Stripe close and the cancel is kept (guarded cancel misses)', async () => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w);
    w.payments.closeCheckoutSession.mockImplementationOnce(async () => {
      Object.assign(w.order(hold.id), { status: 'paid', payment_status: 'paid', amount_paid_cents: 3000 });
      return 'unknown';
    });
    const r2 = await createOrder({ ...b, pay: 'shop' }, w.deps);
    expect(r2.status).toBe(201);
    expect(w.order(hold.id).status).toBe('paid');
  });

  it('a hold whose first request is still in Stripe (no session yet) is cancelled; its late session is never handed out', async () => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w);
    Object.assign(w.order(hold.id), { stripe_checkout_session_id: null, checkout_url: null });
    const r2 = await createOrder({ ...b, pay: 'shop' }, w.deps);
    expect(r2).toEqual({ status: 409, body: { error: 'checkout-expired' } });
    expect(w.payments.closeCheckoutSession).not.toHaveBeenCalled();
    expect(w.order(hold.id).status).toBe('cancelled');
    expect(w.deps.sleep).not.toHaveBeenCalled();
  });

  it('a non-card first order is not touched: a changed repeat still answers from it', async () => {
    on();
    const w = storeWorld();
    const b = cardBody(w, { pay: 'shop' });
    const r1 = await createOrder(b, w.deps);
    const r2 = await createOrder({ ...b, pay: 'card' }, w.deps);
    expect(r2).toEqual(r1);
    expect(w.state.orders).toHaveLength(1);
    expect(w.state.orders[0].status).toBe('new');
  });

  it('the guarded cancel misses when the first request stores its session meanwhile: that new Checkout is closed, then the hold is cancelled', async () => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w);
    Object.assign(w.order(hold.id), { stripe_checkout_session_id: null, checkout_url: null });
    const update = w.deps.repo.updateOrder.bind(w.deps.repo);
    const results: { ok: boolean }[] = [];
    const spy = vi.spyOn(w.deps.repo, 'updateOrder').mockImplementation(async (id, patch, g) => {
      // The hold's first request stores its session just before the first (guarded) cancel is evaluated.
      if (results.length === 0) Object.assign(w.order(hold.id), { stripe_checkout_session_id: 'cs_late', checkout_url: 'https://checkout.stripe.test/late' });
      const r = await update(id, patch, g);
      results.push(r);
      return r;
    });
    const r2 = await createOrder({ ...b, pay: 'shop' }, w.deps);
    spy.mockRestore();
    expect(r2).toEqual({ status: 409, body: { error: 'checkout-expired' } });
    expect(results.map((r) => r.ok)).toEqual([false, true]);
    expect(w.payments.closeCheckoutSession).toHaveBeenCalledTimes(1);
    expect(w.payments.closeCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ id: w.ids.shopId }), 'cs_late');
    expect(w.order(hold.id)).toMatchObject({ status: 'cancelled', cancelled_by: 'customer', payment_status: 'none' });
  });
});

/** Card + shipping to ADDRESS: $35. */
const shipBody = (w: StoreWorld, over: Record<string, unknown> = {}) =>
  cardBody(w, { fulfilment: 'shipping', address: ADDRESS, expectedTotalCents: 3500, ...over });

describe('card + shipping: a corrected address or email (review round 1)', () => {
  const FIXES: [string, Record<string, unknown>][] = [
    ['street', { address: { ...ADDRESS, line1: '12 Main St' } }],
    ['ZIP', { address: { ...ADDRESS, postalCode: '78702' } }],
    ['name on the label', { address: { ...ADDRESS, name: 'Sam Leigh' } }],
    ['second line added', { address: { ...ADDRESS, line2: 'Apt 4' } }],
    ['email', { customer: { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam.lee@example.com' } }],
  ];

  it.each(FIXES)('switch off: a corrected %s still gets the old Checkout back', async (_n, fix) => {
    vi.stubEnv('STORE_RESUBMIT_CHANGED', '');
    const w = storeWorld();
    const { b, r1, hold } = await startCard(w, shipBody(w));
    const r2 = await createOrder({ ...b, ...fix }, w.deps);
    expect(r2).toEqual(r1);
    expect(w.order(hold.id).status).toBe('new');
    expect(w.payments.closeCheckoutSession).not.toHaveBeenCalled();
  });

  it.each(FIXES)('switch on: a corrected %s closes the old Checkout, cancels the hold and answers 409', async (_n, fix) => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w, shipBody(w));
    const r2 = await createOrder({ ...b, ...fix }, w.deps);
    expect(r2).toEqual({ status: 409, body: { error: 'checkout-expired' } });
    expect(w.payments.closeCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ id: w.ids.shopId }), `cs_${hold.id}`);
    expect(w.order(hold.id).status).toBe('cancelled');
  });

  it('switch on: the page retry with a new clientKey stores the corrected address and email on the new order', async () => {
    on();
    const w = storeWorld();
    const { b, hold } = await startCard(w, shipBody(w));
    const fixed = { address: { ...ADDRESS, line1: '12 Main St' }, customer: { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam.lee@example.com' } };
    expect((await createOrder({ ...b, ...fixed }, w.deps)).status).toBe(409);
    const r3 = await createOrder({ ...b, ...fixed, clientKey: randomUUID() }, w.deps);
    expect(r3.status).toBe(201);
    expect((r3.body as any).checkoutUrl).toBeTruthy();
    const placed = w.state.orders.find((o) => o.id !== hold.id)!;
    expect(placed).toMatchObject({ customer_email: 'sam.lee@example.com', shipping_address: expect.objectContaining({ line1: '12 Main St' }) });
  });

  const SAME: [string, Record<string, unknown>][] = [
    ['the same address and email', {}],
    ['state in lower case', { address: { ...ADDRESS, state: 'tx' } }],
    ['padded fields', { address: { ...ADDRESS, line1: ' 1 Main St ', city: 'Austin ', postalCode: ' 78701' } }],
    ['an empty second line', { address: { ...ADDRESS, line2: '' } }],
    ['email in another case, padded', { customer: { name: 'Sam Lee', phone: '(555) 123-4567', email: ' Sam@Example.com ' } }],
  ];

  it.each(SAME)('switch on: %s is not a change: the open Checkout comes back', async (_n, same) => {
    on();
    const w = storeWorld();
    const { b, r1, hold } = await startCard(w, shipBody(w));
    const r2 = await createOrder({ ...b, ...same }, w.deps);
    expect(r2).toEqual(r1);
    expect(w.order(hold.id).status).toBe('new');
    expect(w.payments.closeCheckoutSession).not.toHaveBeenCalled();
  });

  it('switch on: an older client that sent no address is not a change', async () => {
    on();
    const w = storeWorld();
    const { b, r1, hold } = await startCard(w, shipBody(w, { address: undefined }));
    expect(w.order(hold.id).shipping_address).toEqual({});
    const r2 = await createOrder({ ...b }, w.deps);
    expect(r2).toEqual(r1);
    expect(w.order(hold.id).status).toBe('new');
  });
});
