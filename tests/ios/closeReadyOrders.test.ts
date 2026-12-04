// H111 (and the server half of H136): account delete with a card-paid order marked Ready for pickup.
// Switch DELETE_CLOSURE_V2 off: left as it is and reported in notCancelled, exactly as before (no refund, no email).
// Switch on: refunded through the owner's refund path, then cancelled and the customer emailed that the business closed (with the refund);
// a refund that cannot be sent holds the deletion like a paid order's, then the money is recorded as owed and the customer told to contact the shop.
// The order lane, createOrder and the owner refund path are the REAL code over the store's in-memory repo.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOrder } from '../../lib/store/publicFlow.js';
import { closeShopForDeletion, liveClosureEnv, orderLane, READY_REFUND_WINDOW_MS, type OrderQueries } from '../../lib/ios/closeShop.js';
import { retryPendingOrderRefunds } from '../../lib/store/core.js';
import { storeWorld, OWNER_USER, type StoreWorld } from '../store/fakeRepo.js';
import { closureEnv, fakeEvents, H, owedFields, SIX_H } from './closureHarness.js';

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
// The live queries' filters: open = new/paid; readyCard = ready + card + something paid + not fully refunded + marked Ready since the window
// start; ready = every ready order; readyRefundAsked = ready + card + something paid + a refund asked for (any age), newest change first.
const queries = (w: StoreWorld): OrderQueries => ({
  openIds: async (shopId, limit) => w.state.orders.filter((o) => o.shop_id === shopId && ['new', 'paid'].includes(o.status)).slice(0, limit).map((o) => o.id),
  readyIds: async (shopId) => w.state.orders.filter((o) => o.shop_id === shopId && o.status === 'ready').map((o) => o.id),
  readyCardIds: async (shopId, limit, readySinceIso) => w.state.orders.filter((o) => o.shop_id === shopId && o.status === 'ready' && o.payment_method === 'card' && o.amount_paid_cents > 0
    && o.payment_status !== 'refunded' && o.ready_at != null && Date.parse(o.ready_at) >= Date.parse(readySinceIso)).slice(0, limit).map((o) => o.id),
  readyRefundAskedIds: async (shopId, limit) => w.state.orders.filter((o) => o.shop_id === shopId && o.status === 'ready' && o.payment_method === 'card' && o.amount_paid_cents > 0
    && o.refund_due_cents > 0).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).slice(0, limit).map((o) => o.id),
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

describe('H111 review round 1: the refund sweep finishes a Ready card order\'s refund between two delete calls', () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');

  it('the next call still cancels it and emails the customer that the business closed, with the refund; nothing is left as it was', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    w.payments.refundOrder.mockRejectedValueOnce(new Error('stripe blip'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await run(w, e)).toMatchObject({ ok: false, reason: 'refund-pending' });
    expect(w.order(o.id)).toMatchObject({ status: 'ready', refund_due_cents: o.total_cents, amount_refunded_cents: 0 });
    // The order refund retry sweep (any status) finishes the refund; it cancels only new/paid orders, so the order stays Ready.
    advance(w, e, 3 * 60_000);
    expect((await retryPendingOrderRefunds(w.deps, e.clock.now)).refunded).toBe(1);
    expect(w.order(o.id)).toMatchObject({ status: 'ready', payment_status: 'refunded', amount_refunded_cents: o.total_cents });
    advance(w, e, 60_000);
    const r = await run(w, e);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 1, needsRefund: [], notCancelled: [] });
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', cancelled_by: 'shop' });
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', orderId: o.id, closed: true, refundedCents: o.total_cents })]);
    expect(w.payments.refundOrder).toHaveBeenCalledTimes(2); // the failed try and the sweep: never a third
    expect(e.owed.size).toBe(0);
  });

  it('the closure\'s refund attempt is refused (the owner\'s own refund claimed it at the same moment), the sweep then sends it: the next call still cancels and emails', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    const real = w.deps.repo.updateOrder;
    let raced = false;
    w.deps.repo.updateOrder = async (id, patch, g) => {
      if (!raced && 'refund_requested_at' in patch) { // the owner's refund claims the row first; Stripe then fails for it
        raced = true;
        await real(id, { refund_due_cents: o.total_cents, refund_requested_at: new Date(e.clock.now).toISOString() }, {});
        return { ok: false, reason: 'stale' } as any;
      }
      return real(id, patch, g);
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await run(w, e)).toMatchObject({ ok: false, reason: 'cancel-failed' });
    w.deps.repo.updateOrder = real;
    advance(w, e, 3 * 60_000);
    expect((await retryPendingOrderRefunds(w.deps, e.clock.now)).refunded).toBe(1);
    advance(w, e, 60_000);
    const r = await run(w, e);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 1, notCancelled: [] });
    expect(w.order(o.id).status).toBe('cancelled');
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', orderId: o.id, closed: true, refundedCents: o.total_cents })]);
  });

  it('a Ready card order refunded in full by the owner (not by this closure) is still left as it is and reported, even when touched during the delete', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    advance(w, e, 60_000);
    // The owner's own full refund, after the closure started: refund_requested_at and updated_at are both inside the window.
    Object.assign(w.order(o.id), { amount_refunded_cents: o.total_cents, refund_due_cents: o.total_cents, payment_status: 'refunded', refund_requested_at: new Date(e.clock.now).toISOString(), updated_at: new Date(e.clock.now).toISOString() });
    const r = await run(w, e);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 0, notCancelled: [`order:${o.id}`] });
    expect(w.order(o.id).status).toBe('ready');
    expect(w.notified).toEqual([]);
  });
});

describe('H111 review round 1: Ready card orders the owner alone refunded in full', () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');
  const ownerRefunded = async (w: StoreWorld, e: ReturnType<typeof closureEnv>) => {
    const o = await readyCard(w);
    Object.assign(w.order(o.id), { amount_refunded_cents: o.total_cents, refund_due_cents: o.total_cents, payment_status: 'refunded', updated_at: new Date(e.clock.now).toISOString() });
    return o;
  };

  it('never fill the per-call cap: three of them with a cap of two still end ok, all reported as left', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push((await ownerRefunded(w, e)).id);
    const r = await run(w, e, 2);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 0 });
    expect([...r.notCancelled].sort()).toEqual(ids.map((id) => `order:${id}`).sort());
    expect(w.notified).toEqual([]);
  });

  it('one that reaches process anyway (marked Ready and refunded by the owner during the delete) is left and reported, not cancelled', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await ownerRefunded(w, e);
    const lane = orderLane(w.deps, OWNER_USER, w.ids.shopId, queries(w), e.env);
    expect(await lane.process(o.id)).toEqual({ cancelled: false, notCancelled: true });
    expect(w.order(o.id).status).toBe('ready');
    expect(w.notified).toEqual([]);
  });
});

describe('H111 review round 1: a failed answer never lists in notCancelled a Ready card order the delete is still settling', () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');

  it('refund pending: notCancelled holds only the Ready orders that stay as they are; the final answer is as before', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const card = await readyCard(w);
    const manual = await place(w);
    Object.assign(w.order(manual.id), { status: 'ready', payment_status: 'paid', amount_paid_cents: manual.total_cents });
    w.payments.refundOrder.mockRejectedValueOnce(new Error('stripe blip'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = await run(w, e);
    expect(a).toMatchObject({ ok: false, reason: 'refund-pending', ordersCancelled: 0, notCancelled: [`order:${manual.id}`] });
    advance(w, e, 5_000);
    const b = await run(w, e);
    expect(b).toMatchObject({ ok: true, ordersCancelled: 1, needsRefund: [], notCancelled: [`order:${manual.id}`] });
    expect(w.order(card.id).status).toBe('cancelled');
  });

  it('cap reached: the Ready card order the next call settles is not listed as left', async () => {
    on();
    const w = storeWorld();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push((await readyCard(w)).id);
    const a = await run(w, closureEnv(START), 2);
    expect(a).toMatchObject({ ok: false, reason: 'more-remaining', ordersCancelled: 2, notCancelled: [] });
    const b = await run(w, closureEnv(START), 2);
    expect(b).toMatchObject({ ok: true, ordersCancelled: 1, notCancelled: [] });
  });

  it('switch off: notCancelled is every Ready order, exactly as before', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const w = storeWorld();
    const o = await readyCard(w);
    w.payments.refundOrder.mockRejectedValue(new Error('stripe down'));
    expect(await run(w)).toMatchObject({ ok: true, notCancelled: [`order:${o.id}`] });
  });
});

describe('H111 review round 1: closeReadyCard branches', () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');

  it('the order leaves Ready between the refund and the re-read (picked up meanwhile): nothing more is done, nothing emailed, the delete goes on', async () => {
    on();
    const w = storeWorld();
    const o = await readyCard(w);
    w.payments.refundOrder.mockImplementationOnce(async (_s: any, _o: any, c: number) => { w.order(o.id).status = 'done'; return { refundedCents: c }; });
    const r = await run(w);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 0, needsRefund: [], notCancelled: [] });
    expect(w.order(o.id)).toMatchObject({ status: 'done', amount_refunded_cents: o.total_cents });
    expect(w.notified).toEqual([]);
  });

  it('the cancel compare-and-set loses (the order changed after the refund): the delete waits (refund-pending), nothing emailed', async () => {
    on();
    const w = storeWorld();
    const o = await readyCard(w);
    const real = w.deps.repo.updateOrder;
    w.deps.repo.updateOrder = async (id, patch, g) => {
      if (patch.status === 'cancelled' && g?.status === 'ready') w.order(id).status = 'done';
      return real(id, patch, g);
    };
    const r = await run(w);
    expect(r).toMatchObject({ ok: false, reason: 'refund-pending', ordersCancelled: 0 });
    expect(w.order(o.id).status).toBe('done');
    expect(w.notified).toEqual([]);
  });

  it('the owner refund path refuses (409): the call fails as cancel-failed, nothing cancelled or emailed', async () => {
    on();
    const w = storeWorld();
    const o = await readyCard(w);
    const real = w.deps.repo.updateOrder;
    w.deps.repo.updateOrder = async (id, patch, g) => ('refund_requested_at' in patch ? { ok: false, reason: 'stale' } as any : real(id, patch, g));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await run(w);
    expect(r).toMatchObject({ ok: false, reason: 'cancel-failed', ordersCancelled: 0 });
    expect(w.payments.refundOrder).not.toHaveBeenCalled();
    expect(w.order(o.id).status).toBe('ready');
    expect(w.notified).toEqual([]);
  });

  it('switch off: a Ready id that reaches process (an order marked Ready during the delete) never takes the new path: not cancelled, no closed email', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const w = storeWorld();
    const o = await readyCard(w);
    const lane = orderLane(w.deps, OWNER_USER, w.ids.shopId, queries(w), closureEnv(START).env);
    expect(await lane.process(o.id)).toEqual({ cancelled: false });
    expect(w.order(o.id).status).toBe('ready');
    expect(w.notified.filter((n) => n.kind === 'order_cancelled')).toEqual([]);
  });
});

describe('H111 review round 2: the owner taps Delete again more than 48 hours later (the live ab_events markers)', () => {
  /** The real liveClosureEnv over a fake ab_events table: the delete's start marker is rewritten after 48 hours, the order's own marker is not. */
  const live = (w: StoreWorld) => {
    const clock = { now: START };
    const f = fakeEvents();
    const env = liveClosureEnv(f.db, w.ids.shopId, () => clock.now);
    const go = (cap?: number) => closeShopForDeletion(OWNER_USER, { now: () => clock.now, env, shopIdFor: async () => w.ids.shopId, lanes: (s, u) => [orderLane(w.deps, u, s, queries(w), env)] }, cap ? { cap } : {});
    const tick = (ms: number) => { clock.now += ms; w.setNow(new Date(clock.now).toISOString()); };
    return { clock, f, go, tick, startKey: `closure_seen:${w.ids.shopId}:closure:${w.ids.shopId}` };
  };

  it('a Ready card order whose refund the sweep sent after the first call is still cancelled and its customer emailed once, with the refund', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const w = storeWorld();
    const x = live(w);
    const o = await readyCard(w);
    w.payments.refundOrder.mockRejectedValueOnce(new Error('stripe blip'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await x.go()).toMatchObject({ ok: false, reason: 'refund-pending' });
    x.tick(3 * 60_000);
    expect((await retryPendingOrderRefunds(w.deps, x.clock.now)).refunded).toBe(1);
    expect(w.order(o.id)).toMatchObject({ status: 'ready', payment_status: 'refunded' });
    x.tick(49 * H);
    const r = await x.go();
    expect(x.f.rows.get(x.startKey).payload.at).toBe(x.clock.now); // the delete's start was rewritten as new
    expect(r).toMatchObject({ ok: true, ordersCancelled: 1, needsRefund: [], notCancelled: [] });
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', cancelled_by: 'shop' });
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', orderId: o.id, closed: true, refundedCents: o.total_cents })]);
    expect(w.payments.refundOrder).toHaveBeenCalledTimes(2); // the failed try and the sweep: never a third
  });
});

describe('H111 review round 2: a refund the sweep finished between calls, then the per-call cap in the next call', () => {
  it('call 2 hits the cap on a newer open order: more-remaining, and its notCancelled does not list the Ready order; call 3 cancels it and emails once', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyCard(w);
    w.payments.refundOrder.mockRejectedValueOnce(new Error('stripe blip'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await run(w, e, 1)).toMatchObject({ ok: false, reason: 'refund-pending', notCancelled: [] });
    advance(w, e, 3 * 60_000);
    expect((await retryPendingOrderRefunds(w.deps, e.clock.now)).refunded).toBe(1);
    expect(w.order(o.id)).toMatchObject({ status: 'ready', payment_status: 'refunded' });
    // A new order arrives before the next call (open orders are read first, so it takes the one place this call has).
    const newer = await place(w);
    advance(w, e, 60_000);
    const c2 = await run(w, e, 1);
    expect(c2).toMatchObject({ ok: false, reason: 'more-remaining', ordersCancelled: 1, notCancelled: [] });
    expect(w.order(newer.id).status).toBe('cancelled');
    expect(w.order(o.id).status).toBe('ready');
    const c3 = await run(w, e, 1);
    expect(c3).toMatchObject({ ok: true, ordersCancelled: 1, needsRefund: [], notCancelled: [] });
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', cancelled_by: 'shop' });
    expect(w.notified.filter((n) => n.orderId === o.id)).toEqual([expect.objectContaining({ kind: 'order_cancelled', closed: true, refundedCents: o.total_cents })]);
  });
});

describe(`H111 review round 2: only Ready card orders marked Ready within READY_REFUND_WINDOW_MS (${READY_REFUND_WINDOW_MS / (24 * 3600_000)} days) are refunded`, () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');
  const readyAt = async (w: StoreWorld, msBeforeStart: number) => {
    const o = await readyCard(w);
    w.order(o.id).ready_at = new Date(START - msBeforeStart).toISOString();
    return w.order(o.id);
  };

  it('older ones (and one with no ready time) are left as they are and reported, exactly as with the switch off: no refund, no email, nothing recorded, never filling the cap', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    // More older ones than the cap of 2, so the lane fails (more-remaining) if it ever reads them as still to settle.
    const old = [await readyAt(w, READY_REFUND_WINDOW_MS + 60_000), await readyAt(w, 10 * 24 * 3600_000), await readyAt(w, 30 * 24 * 3600_000), await readyAt(w, 0)];
    w.order(old[3].id).ready_at = null;
    const r = await run(w, e, 2);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 0, needsRefund: [] });
    expect([...r.notCancelled].sort()).toEqual(old.map((o) => `order:${o.id}`).sort());
    expect(w.payments.refundOrder).not.toHaveBeenCalled();
    expect(w.notified).toEqual([]);
    expect(e.owed.size).toBe(0);
    for (const o of old) expect(w.order(o.id)).toMatchObject({ status: 'ready', amount_refunded_cents: 0 });
  });

  it('one just inside the window is refunded, cancelled and emailed, as before', async () => {
    on();
    const w = storeWorld();
    const o = await readyAt(w, READY_REFUND_WINDOW_MS - 60_000);
    expect(await run(w)).toMatchObject({ ok: true, ordersCancelled: 1, notCancelled: [] });
    expect(w.order(o.id).status).toBe('cancelled');
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', orderId: o.id, closed: true, refundedCents: o.total_cents })]);
  });

  it('a refund this delete started is finished even after the order leaves the window between calls', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await readyAt(w, READY_REFUND_WINDOW_MS - 3_600_000); // an hour inside the window
    w.payments.refundOrder.mockRejectedValueOnce(new Error('stripe blip'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await run(w, e)).toMatchObject({ ok: false, reason: 'refund-pending', notCancelled: [] });
    advance(w, e, 2 * 3_600_000); // now an hour outside it
    const r = await run(w, e);
    expect(r).toMatchObject({ ok: true, ordersCancelled: 1, needsRefund: [], notCancelled: [] });
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', amount_refunded_cents: o.total_cents });
    expect(w.payments.refundOrder).toHaveBeenCalledTimes(2);
    expect(w.notified).toEqual([expect.objectContaining({ kind: 'order_cancelled', orderId: o.id, closed: true, refundedCents: o.total_cents })]);
  });

  it('an older one that reaches process anyway (no closure took on its refund) is left and reported: no refund, nothing recorded, even with no payment intent or a stuck refund', async () => {
    on();
    const w = storeWorld();
    const e = closureEnv(START);
    const lane = orderLane(w.deps, OWNER_USER, w.ids.shopId, queries(w), e.env);
    const o = await readyAt(w, READY_REFUND_WINDOW_MS + 60_000);
    expect(await lane.process(o.id)).toEqual({ cancelled: false, notCancelled: true });
    w.order(o.id).stripe_payment_intent_id = null;
    expect(await lane.process(o.id)).toEqual({ cancelled: false, notCancelled: true });
    Object.assign(w.order(o.id), { stripe_payment_intent_id: `pi_${o.id}`, refund_due_cents: o.total_cents, refund_stuck_at: '2026-11-01T00:00:00.000Z' });
    expect(await lane.process(o.id)).toEqual({ cancelled: false, notCancelled: true });
    expect(w.payments.refundOrder).not.toHaveBeenCalled();
    expect(w.order(o.id).status).toBe('ready');
    expect(w.notified).toEqual([]);
    expect(e.owed.size).toBe(0);
    expect(e.seen.size).toBe(0);
  });
});
