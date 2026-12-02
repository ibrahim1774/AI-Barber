// H111 (and the server half of H136): account delete with a card-paid order marked Ready for pickup.
// Switch DELETE_CLOSURE_V2 off: left as it is and reported in notCancelled, exactly as before (no refund, no email).
// Switch on: refunded through the owner's refund path, then cancelled and the customer emailed that the business closed (with the refund);
// a refund that cannot be sent holds the deletion like a paid order's, then the money is recorded as owed and the customer told to contact the shop.
// The order lane, createOrder and the owner refund path are the REAL code over the store's in-memory repo.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOrder } from '../../lib/store/publicFlow.js';
import { closeShopForDeletion, orderLane, type OrderQueries } from '../../lib/ios/closeShop.js';
import { storeWorld, OWNER_USER, type StoreWorld } from '../store/fakeRepo.js';
import { closureEnv, owedFields, SIX_H } from './closureHarness.js';

process.env.STRIPE_CONNECT_SECRET_KEY ||= 'sk_test_fake_for_closure_tests';

async function place(w: StoreWorld, over: Record<string, unknown> = {}) {
  const r = await createOrder({
    slug: 'fresh-cuts', clientKey: randomUUID(), items: [{ productId: w.ids.oil, quantity: 2 }],
    customer: { name: 'Sam Lee', phone: '5551234567', email: 'sam@example.com' },
    fulfilment: 'pickup', pay: 'manual', expectedTotalCents: 3000, ...over,
  }, w.deps);
  expect(r.status).toBe(201);
  w.notified.length = 0;
  return w.state.orders.at(-1)!;
}
/** A card order the customer paid, then the barber marked Ready for pickup. */
const readyCard = async (w: StoreWorld) => {
  const o = await place(w, { pay: 'card' });
  Object.assign(w.order(o.id), { status: 'ready', ready_at: '2026-11-02T12:30:00.000Z', payment_status: 'paid', amount_paid_cents: o.total_cents, stripe_payment_intent_id: `pi_${o.id}`, paid_at: '2026-11-02T12:01:00.000Z' });
  return w.order(o.id);
};
// The live queries' filters: open = new/paid; readyCard = ready + card + something paid + not fully refunded; ready = every ready order.
const queries = (w: StoreWorld): OrderQueries => ({
  openIds: async (shopId, limit) => w.state.orders.filter((o) => o.shop_id === shopId && ['new', 'paid'].includes(o.status)).slice(0, limit).map((o) => o.id),
  readyIds: async (shopId) => w.state.orders.filter((o) => o.shop_id === shopId && o.status === 'ready').map((o) => o.id),
  readyCardIds: async (shopId, limit) => w.state.orders.filter((o) => o.shop_id === shopId && o.status === 'ready' && o.payment_method === 'card' && o.amount_paid_cents > 0 && o.payment_status !== 'refunded').slice(0, limit).map((o) => o.id),
});
const START = Date.parse('2026-11-02T12:00:00Z');
const run = (w: StoreWorld, e = closureEnv(START), cap?: number) =>
  closeShopForDeletion(OWNER_USER, { now: e.env.now, env: e.env, shopIdFor: async () => w.ids.shopId, lanes: (s, u) => [orderLane(w.deps, u, s, queries(w), e.env)] } as any, cap ? { cap } : {});
const advance = (w: StoreWorld, e: ReturnType<typeof closureEnv>, ms: number) => { e.clock.now += ms; w.setNow(new Date(e.clock.now).toISOString()); };

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H111: DELETE_CLOSURE_V2 off: a Ready card order is left as it is and reported, exactly as before', () => {
  it('no refund, no email, nothing recorded; notCancelled lists it', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    const r = await run(w, e);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 0, needsRefund: [], notCancelled: [`order:${o.id}`] });
    expect(w.payments.refundOrder).not.toHaveBeenCalled();
    expect(w.order(o.id)).toMatchObject({ status: 'ready', amount_refunded_cents: 0 });
    expect(w.notified).toEqual([]);
    expect(e.owed.size).toBe(0);
  });
});

describe('H111: DELETE_CLOSURE_V2=1, a card order marked Ready for pickup', () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');

  it('is refunded once through the owner refund path, then cancelled, and the customer is emailed that the business closed, with the refund', async () => {
    on();
    const w = storeWorld();
    const o = await readyCard(w);
    const r = await run(w);
    expect(w.payments.refundOrder).toHaveBeenCalledTimes(1);
    expect(w.payments.refundOrder.mock.calls[0][2]).toBe(o.total_cents);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 1, needsRefund: [], notCancelled: [] });
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', cancelled_by: 'shop', amount_refunded_cents: o.total_cents, payment_status: 'refunded' });
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', orderId: o.id, closed: true, refundedCents: o.total_cents })]);
    // A retry finds nothing left: no second refund, no second email.
    const again = await run(w);
    expect(again).toMatchObject({ ok: true, ordersCancelled: 0, notCancelled: [] });
    expect(w.payments.refundOrder).toHaveBeenCalledTimes(1);
    expect(w.notified).toHaveLength(1);
  });

  it('an earlier partial refund by the owner: only the rest is refunded, then cancelled and emailed with the total refunded', async () => {
    on();
    const w = storeWorld();
    const o = await readyCard(w);
    Object.assign(w.order(o.id), { amount_refunded_cents: 1000, refund_due_cents: 1000, payment_status: 'partially_refunded' });
    const r = await run(w);
    expect(w.payments.refundOrder.mock.calls.map((c: any[]) => c[2])).toEqual([o.total_cents - 1000]);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 1, needsRefund: [] });
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', amount_refunded_cents: o.total_cents });
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', closed: true, refundedCents: o.total_cents })]);
  });

  it('a refund that keeps failing holds the deletion (order stays Ready, nothing emailed or recorded), then after 6 hours: cancelled, customer told the refund is owed, record saved', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    w.payments.refundOrder.mockRejectedValue(new Error('stripe down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (let i = 0; i < 2; i++) {
      expect(await run(w, e)).toMatchObject({ ok: false, reason: 'refund-pending' });
      advance(w, e, 5_000);
    }
    expect(w.order(o.id).status).toBe('ready');
    expect(w.notified).toEqual([]);
    expect(e.owed.size).toBe(0);
    advance(w, e, SIX_H);
    const r = await run(w, e);
    expect(r).toMatchObject({ ok: true, needsRefund: [`order:${o.id}`], notCancelled: [] });
    expect(w.order(o.id).status).toBe('cancelled');
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', orderId: o.id, closed: true, refundedCents: 0, owedCents: o.total_cents })]);
    expect([...e.owed.values()].map(owedFields)).toEqual([{ stripe_account_id: 'acct_1', payment_intent_id: `pi_${o.id}`, owed_cents: o.total_cents, row_id: o.id }]);
    expect(JSON.stringify([...e.owed.values()])).not.toContain('sam@example.com');
  });

  it('a refund the sweep already marked stuck is let go at once: recorded, cancelled, customer told', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    Object.assign(w.order(o.id), { refund_due_cents: o.total_cents, refund_stuck_at: '2026-11-01T00:00:00.000Z' });
    const r = await run(w, e);
    expect(w.payments.refundOrder).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, needsRefund: [`order:${o.id}`] });
    expect(w.order(o.id).status).toBe('cancelled');
    expect(e.owed.size).toBe(1);
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', closed: true, owedCents: o.total_cents })]);
  });

  it('no payment intent: held, then let go after 6 hours with the money recorded', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    w.order(o.id).stripe_payment_intent_id = null;
    expect((await run(w, e)).ok).toBe(false);
    expect(w.order(o.id).status).toBe('ready');
    advance(w, e, SIX_H + 1000);
    const r = await run(w, e);
    expect(r).toMatchObject({ ok: true, needsRefund: [`order:${o.id}`] });
    expect([...e.owed.values()].map(owedFields)).toEqual([{ stripe_account_id: 'acct_1', payment_intent_id: null, owed_cents: o.total_cents, row_id: o.id }]);
  });

  it('other Ready orders are left as they are and reported, as before: manual payment, pay at pickup, a card order already refunded in full', async () => {
    on();
    const w = storeWorld();
    const manual = await place(w);
    Object.assign(w.order(manual.id), { status: 'ready', payment_status: 'paid', amount_paid_cents: manual.total_cents });
    const atPickup = await place(w);
    w.order(atPickup.id).status = 'ready';
    const refunded = await readyCard(w);
    Object.assign(w.order(refunded.id), { amount_refunded_cents: refunded.total_cents, refund_due_cents: refunded.total_cents, payment_status: 'refunded' });
    const r = await run(w);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 0, needsRefund: [] });
    expect([...r.notCancelled].sort()).toEqual([`order:${manual.id}`, `order:${atPickup.id}`, `order:${refunded.id}`].sort());
    expect(w.payments.refundOrder).not.toHaveBeenCalled();
    expect(w.notified).toEqual([]);
    for (const id of [manual.id, atPickup.id, refunded.id]) expect(w.order(id).status).toBe('ready');
  });

  it('Ready card orders count toward the per-call cap with the open ones (more-remaining), and the next call finishes them', async () => {
    on();
    const w = storeWorld();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push((await readyCard(w)).id);
    const paidOpen = await place(w);
    const a = await run(w, closureEnv(START), 2);
    expect(a).toMatchObject({ ok: false, reason: 'more-remaining', ordersCancelled: 2 });
    const b = await run(w, closureEnv(START), 2);
    expect(b).toMatchObject({ ok: true, ordersCancelled: 2 });
    for (const id of [...ids, paidOpen.id]) expect(w.order(id).status).toBe('cancelled');
    expect(w.payments.refundOrder).toHaveBeenCalledTimes(3);
  });
});
