// H110 review round 1: the operator alert covers every customer recorded as owed for the shop during the whole delete, not only
// the ones the last (successful) call flagged. A delete that takes several calls (the 40 cap, a refund still pending) flags some
// customers in a call that fails, and a failed call never alerts.
// closeShopForDeletion and the order lane are the REAL code (the store's in-memory repo); the booking lane is a fake with more
// bookings than the cap. Switch DELETE_CLOSURE_V2 off: the records are never read and nobody is told, exactly as before.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOrder } from '../../lib/store/publicFlow.js';
import { closeShopForDeletion, orderLane, type Lane, type OrderQueries } from '../../lib/ios/closeShop.js';
import { retryPendingOrderRefunds } from '../../lib/store/core.js';
import { storeWorld, OWNER_USER, type StoreWorld } from '../store/fakeRepo.js';
import { closureEnv } from './closureHarness.js';

process.env.STRIPE_CONNECT_SECRET_KEY ||= 'sk_test_fake_for_closure_tests';

const START = Date.parse('2026-11-02T12:00:00Z');
const queries = (w: StoreWorld): OrderQueries => ({
  openIds: async (shopId, limit) => w.state.orders.filter((o) => o.shop_id === shopId && ['new', 'paid'].includes(o.status)).slice(0, limit).map((o) => o.id),
  readyIds: async (shopId) => w.state.orders.filter((o) => o.shop_id === shopId && o.status === 'ready').map((o) => o.id),
});
/** An order the customer paid by Cash App (a manual rail): cancelling it moves no money, so it is owed and flagged. */
async function manualPaid(w: StoreWorld) {
  const r = await createOrder({
    slug: 'fresh-cuts', clientKey: randomUUID(), items: [{ productId: w.ids.oil, quantity: 2 }],
    customer: { name: 'Sam Lee', phone: '5551234567', email: 'sam@example.com' }, fulfilment: 'pickup', pay: 'manual', expectedTotalCents: 3000,
  }, w.deps);
  expect(r.status).toBe(201);
  const o = w.state.orders.at(-1)!;
  Object.assign(o, { status: 'paid', payment_status: 'paid', amount_paid_cents: o.total_cents });
  w.notified.length = 0;
  return o;
}
/** More upcoming bookings than one call handles. */
const bookings = (n: number): Lane => {
  const open = new Set(Array.from({ length: n }, (_, i) => `b${i}`));
  return { label: 'booking', open: async (k) => [...open].slice(0, k), process: async (id) => { open.delete(id); return { cancelled: true }; } };
};

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H110: a customer flagged by an earlier, failed call of the same delete is in the one alert', () => {
  it('cap reached in call 1 (which flags the Cash App order), call 2 flags nothing new: one alert naming the order', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await manualPaid(w);
    const b = bookings(4);
    const report = vi.fn(async () => {});
    const run = () => closeShopForDeletion(OWNER_USER, {
      now: e.env.now, env: e.env, shopIdFor: async () => w.ids.shopId, reportOwed: report, owedRecorded: e.owedKeys,
      lanes: (s, u) => [b, orderLane(w.deps, u, s, queries(w), e.env)],
    }, { cap: 3 });
    const c1 = await run();
    expect(c1).toMatchObject({ ok: false, reason: 'more-remaining', needsRefund: [`order:${o.id}`] });
    expect(report).not.toHaveBeenCalled();
    const c2 = await run();
    expect(c2).toMatchObject({ ok: true, bookingsCancelled: 1, needsRefund: [`order:${o.id}`], notCancelled: [] }); // review round 2: the answer lists the whole delete's owed customers too
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(w.ids.shopId, expect.objectContaining({ ok: true, needsRefund: [`order:${o.id}`], notCancelled: [] }));
    expect(e.owed.size).toBe(1);
  });

  it('switch off (contract 6a): the same Cash App order flagged by the capped call 1 is not listed again on the ok call 2, and nobody is told', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await manualPaid(w);
    const b = bookings(4);
    const report = vi.fn(async () => {});
    const run = () => closeShopForDeletion(OWNER_USER, {
      now: e.env.now, env: e.env, shopIdFor: async () => w.ids.shopId, reportOwed: report, owedRecorded: e.owedKeys,
      lanes: (s, u) => [b, orderLane(w.deps, u, s, queries(w), e.env)],
    }, { cap: 3 });
    expect(await run()).toMatchObject({ ok: false, reason: 'more-remaining', needsRefund: [`order:${o.id}`] });
    const c2 = await run();
    expect(c2).toMatchObject({ ok: true, bookingsCancelled: 1, needsRefund: [], notCancelled: [] }); // the order lane does not re-check earlier calls' orders
    expect('needsRefundAll' in c2).toBe(false);
    expect(report).not.toHaveBeenCalled();
    expect(e.owed.size).toBe(1); // still recorded as owed: only DELETE_CLOSURE_V2 reads it back
  });

  it('switch off (contract 6a): a card order whose refund the sweep already gave up on, flagged by the capped call 1, is in no later answer and the refund sweep never pays it', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const w = storeWorld();
    const e = closureEnv(START);
    const advance = (ms: number) => { e.clock.now += ms; w.setNow(new Date(e.clock.now).toISOString()); };
    advance(0);
    const cardPaid = async (over: Record<string, unknown>) => {
      const r = await createOrder({
        slug: 'fresh-cuts', clientKey: randomUUID(), items: [{ productId: w.ids.oil, quantity: 2 }],
        customer: { name: 'Sam Lee', phone: '5551234567', email: 'sam@example.com' }, fulfilment: 'pickup', pay: 'card', expectedTotalCents: 3000,
      }, w.deps);
      expect(r.status).toBe(201);
      const o = w.state.orders.at(-1)!;
      Object.assign(o, {
        status: 'paid', payment_status: 'paid', amount_paid_cents: o.total_cents, stripe_payment_intent_id: `pi_${o.id}`,
        paid_at: new Date(START).toISOString(), refund_due_cents: o.total_cents, refund_requested_at: new Date(START).toISOString(), ...over,
      });
      return o;
    };
    const stuck = await cardPaid({ refund_stuck_at: new Date(START).toISOString() });
    // Control: the same refund still pending (not given up), on an order the closure never opens. The sweep does pay this one.
    const control = await cardPaid({ status: 'cancelled', cancelled_by: 'customer' });
    w.notified.length = 0;
    const b = bookings(4);
    const report = vi.fn(async () => {});
    const run = () => closeShopForDeletion(OWNER_USER, {
      now: e.env.now, env: e.env, shopIdFor: async () => w.ids.shopId, reportOwed: report, owedRecorded: e.owedKeys,
      lanes: (s, u) => [b, orderLane(w.deps, u, s, queries(w), e.env)],
    }, { cap: 3 });
    expect(await run()).toMatchObject({ ok: false, reason: 'more-remaining', ordersCancelled: 1, needsRefund: [`order:${stuck.id}`] });
    expect(e.owed.get(`order:${stuck.id}`)).toMatchObject({ reason: 'refund-stuck', owed_cents: stuck.total_cents });
    const c2 = await run();
    expect(c2).toMatchObject({ ok: true, bookingsCancelled: 1, ordersCancelled: 0, needsRefund: [], notCancelled: [] });
    expect('needsRefundAll' in c2).toBe(false);
    expect(report).not.toHaveBeenCalled();
    advance(5 * 60_000);
    expect(await retryPendingOrderRefunds(w.deps, e.clock.now)).toEqual({ retried: 1, refunded: 1, failed: 0, stuck: 0 }); // the control only
    expect(w.order(control.id)).toMatchObject({ amount_refunded_cents: control.total_cents });
    advance(48 * 3600_000);
    expect(await retryPendingOrderRefunds(w.deps, e.clock.now)).toEqual({ retried: 0, refunded: 0, failed: 0, stuck: 0 });
    expect(w.order(stuck.id)).toMatchObject({ status: 'cancelled', amount_refunded_cents: 0, refund_due_cents: stuck.total_cents });
    expect(e.owed.size).toBe(1); // still owed, recorded, and in no answer: only DELETE_CLOSURE_V2 reads it back
  });

  it('a flag from this call and from earlier calls are combined once each, this call\'s first', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const report = vi.fn(async () => {});
    const lane: Lane = { label: 'order', open: async () => ['o1'], process: async () => ({ cancelled: true, needsRefund: true }) };
    const r = await closeShopForDeletion('u1', {
      shopIdFor: async () => 'shop1', now: () => START, lanes: () => [lane], reportOwed: report,
      owedRecorded: async () => ['booking:h1', 'order:o1'],
    });
    expect(r).toMatchObject({ ok: true, needsRefund: ['order:o1', 'booking:h1'] }); // review round 2: the answer carries the same list
    expect(report).toHaveBeenCalledWith('shop1', expect.objectContaining({ needsRefund: ['order:o1', 'booking:h1'] }));
  });

  it('nothing owed now or earlier, nothing left: still no alert', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const report = vi.fn(async () => {});
    await closeShopForDeletion('u1', { shopIdFor: async () => 'shop1', now: () => START, lanes: () => [bookings(2)], reportOwed: report, owedRecorded: async () => [] });
    expect(report).not.toHaveBeenCalled();
  });

  it('the records cannot be read (error or no answer within the limit): logged, this call\'s lists alone decide, the delete is not held', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const report = vi.fn(async () => {});
    const owedLane: Lane = { label: 'order', open: async () => ['o1'], process: async () => ({ cancelled: true, needsRefund: true }) };
    const base = { shopIdFor: async () => 'shop1', now: () => START, reportOwed: report };
    let r = await closeShopForDeletion('u1', { ...base, lanes: () => [owedLane], owedRecorded: async () => { throw new Error('db down'); } });
    expect(r).toMatchObject({ ok: true, needsRefund: ['order:o1'] });
    expect(report).toHaveBeenCalledWith('shop1', expect.objectContaining({ needsRefund: ['order:o1'] }));
    report.mockClear();
    r = await closeShopForDeletion('u1', { ...base, lanes: () => [bookings(1)], owedRecorded: async () => { throw new Error('db down'); } });
    expect(r.ok).toBe(true);
    expect(report).not.toHaveBeenCalled();
    vi.useFakeTimers();
    try {
      const pending = closeShopForDeletion('u1', { ...base, lanes: () => [owedLane], owedRecorded: () => new Promise(() => {}) });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await pending).toMatchObject({ ok: true, needsRefund: ['order:o1'] });
    } finally { vi.useRealTimers(); }
    expect(report).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalled();
  });

  it('switch off: the records are never read and nobody is told, exactly as before', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const report = vi.fn(async () => {});
    const owedRecorded = vi.fn(async () => ['order:o9']);
    const lane: Lane = { label: 'order', open: async () => ['o1'], process: async () => ({ cancelled: true, needsRefund: true }) };
    const r = await closeShopForDeletion('u1', { shopIdFor: async () => 'shop1', now: () => START, lanes: () => [lane], reportOwed: report, owedRecorded });
    expect(r).toMatchObject({ ok: true, needsRefund: ['order:o1'] });
    expect(owedRecorded).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it('review round 3: a card order the closure let go of (refund failed, recorded) whose refund the sweep sent before the last call is not listed and alerts nobody', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const w = storeWorld();
    const e = closureEnv(START);
    const advance = (ms: number) => { e.clock.now += ms; w.setNow(new Date(e.clock.now).toISOString()); };
    advance(0);
    const r0 = await createOrder({
      slug: 'fresh-cuts', clientKey: randomUUID(), items: [{ productId: w.ids.oil, quantity: 2 }],
      customer: { name: 'Sam Lee', phone: '5551234567', email: 'sam@example.com' }, fulfilment: 'pickup', pay: 'card', expectedTotalCents: 3000,
    }, w.deps);
    expect(r0.status).toBe(201);
    const o = w.state.orders.at(-1)!;
    Object.assign(o, { status: 'paid', payment_status: 'paid', amount_paid_cents: o.total_cents, stripe_payment_intent_id: `pi_${o.id}`, paid_at: new Date(START).toISOString() });
    w.payments.refundOrder.mockRejectedValue(new Error('stripe down'));
    const down = { on: true };
    const other: Lane = { label: 'booking', open: async () => [], process: async () => ({ cancelled: false }), notCancelled: async () => { if (down.on) throw new Error('db down'); return []; } };
    const report = vi.fn(async () => {});
    const run = () => closeShopForDeletion(OWNER_USER, {
      now: e.env.now, env: e.env, shopIdFor: async () => w.ids.shopId, reportOwed: report, owedRecorded: e.owedKeys,
      lanes: (s, u) => [other, orderLane(w.deps, u, s, queries(w), e.env)],
    });
    expect(await run()).toMatchObject({ ok: false, ordersCancelled: 0, needsRefund: [] }); // the refund is pending
    advance(6 * 3600_000 + 1000);
    expect(await run()).toMatchObject({ ok: false, reason: 'cancel-failed', ordersCancelled: 1, needsRefund: [`order:${o.id}`] }); // let go: recorded, cancelled, emailed
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', amount_refunded_cents: 0, refund_due_cents: o.total_cents });
    expect(e.owed.size).toBe(1);
    // Stripe recovers and the order refund retry sweep (any status) sends the refund.
    w.payments.refundOrder.mockImplementation(async (_s: any, _o: any, c: number) => ({ refundedCents: c }));
    advance(3 * 60_000);
    expect((await retryPendingOrderRefunds(w.deps, e.clock.now)).refunded).toBe(1);
    expect(w.order(o.id)).toMatchObject({ status: 'cancelled', amount_refunded_cents: o.total_cents });
    down.on = false;
    advance(60_000);
    const last = await run();
    expect(last).toMatchObject({ ok: true, ordersCancelled: 0, needsRefund: [], notCancelled: [], needsRefundAll: true });
    expect(report).not.toHaveBeenCalled();
    expect(e.owed.size).toBe(0);
  });

  it('review round 3: orderLane.refundedSince is true only when the order shows its money returned (takeBackOwed then takes the record back)', async () => {
    const w = storeWorld();
    const e = closureEnv(START);
    const cash = await manualPaid(w);
    const mk = async (over: Record<string, unknown>) => { const o = await manualPaid(w); Object.assign(o, { payment_method: 'card', stripe_payment_intent_id: `pi_${o.id}`, ...over }); return o; };
    const done = await mk({ status: 'cancelled', cancelled_by: 'shop', amount_refunded_cents: 3000, refund_due_cents: 3000, payment_status: 'refunded' });
    const pending = await mk({ status: 'cancelled', cancelled_by: 'shop', refund_due_cents: 3000 });
    const hold = await mk({ status: 'cancelled', cancelled_by: 'customer', amount_paid_cents: 0, payment_status: 'none', stripe_payment_intent_id: null }); // paid at Stripe, never recorded
    cash.status = 'cancelled';
    const ids = { done: done.id, pending: pending.id, hold: hold.id, cash: cash.id, missing: randomUUID() };
    for (const id of Object.values(ids)) await e.env.recordOwed({ row_kind: 'order', row_id: id, shop_id: w.ids.shopId, stripe_account_id: null, payment_intent_id: null, owed_cents: 1, reason: 'x' });
    const lane = orderLane(w.deps, OWNER_USER, w.ids.shopId, queries(w), e.env);
    const got: Record<string, boolean> = {};
    for (const [k, id] of Object.entries(ids)) got[k] = await lane.refundedSince!(id);
    expect(got).toEqual({ done: true, pending: false, hold: false, cash: false, missing: false });
    expect(e.owed.size).toBe(Object.keys(ids).length); // H109 review round 1: the check only reads
    for (const [k, id] of Object.entries(ids)) if (got[k]) await lane.takeBackOwed!(id);
    expect([...e.owed.keys()].sort()).toEqual([ids.pending, ids.hold, ids.cash, ids.missing].map((id) => `order:${id}`).sort());
    expect(await orderLane(w.deps, OWNER_USER, 'another-shop', queries(w), e.env).refundedSince!(done.id)).toBe(false);
  });

  it('review round 4: orderLane.refundedSince still answers true and takeBackOwed does not throw when the record cannot be removed (resolveOwed throws: logged, the record stays)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = storeWorld();
    const e = closureEnv(START);
    const o = await manualPaid(w);
    Object.assign(o, { payment_method: 'card', stripe_payment_intent_id: `pi_${o.id}`, status: 'cancelled', cancelled_by: 'shop', amount_refunded_cents: 3000, refund_due_cents: 3000, payment_status: 'refunded' });
    await e.env.recordOwed({ row_kind: 'order', row_id: o.id, shop_id: w.ids.shopId, stripe_account_id: null, payment_intent_id: null, owed_cents: 1, reason: 'x' });
    e.flags.failResolve = true;
    const lane = orderLane(w.deps, OWNER_USER, w.ids.shopId, queries(w), e.env);
    expect(await lane.refundedSince!(o.id)).toBe(true);
    await expect(lane.takeBackOwed!(o.id)).resolves.toBeUndefined(); // H109 review round 1: the removal is its own step
    expect([...e.owed.keys()]).toEqual([`order:${o.id}`]);
    expect(err).toHaveBeenCalledWith(expect.stringContaining(`removing the owed record of order ${o.id} failed`), 'events delete failed');
  });

  it('H109 review round 1: a slow record removal (2.5 s) never lists a refunded order in the answer or the alert; the answer is not held past 2 s', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const w = storeWorld();
    const e = closureEnv(START);
    const cash = await manualPaid(w);
    const o = await manualPaid(w);
    Object.assign(o, { payment_method: 'card', stripe_payment_intent_id: `pi_${o.id}`, status: 'cancelled', cancelled_by: 'shop', amount_refunded_cents: 3000, refund_due_cents: 3000, payment_status: 'refunded' });
    cash.status = 'cancelled';
    for (const id of [o.id, cash.id]) await e.env.recordOwed({ row_kind: 'order', row_id: id, shop_id: w.ids.shopId, stripe_account_id: null, payment_intent_id: null, owed_cents: 1, reason: 'x' });
    // The order read answers at once (refunded in full); only removing its record (the ab_events delete) is slow.
    const env = { ...e.env, resolveOwed: (rec: any) => new Promise<void>((res, rej) => { setTimeout(() => e.env.resolveOwed(rec).then(res, rej), 2500); }) };
    const report = vi.fn(async () => {});
    vi.useFakeTimers();
    try {
      let settled = false;
      const pending = closeShopForDeletion(OWNER_USER, {
        now: env.now, env, shopIdFor: async () => w.ids.shopId, reportOwed: report, owedRecorded: e.owedKeys,
        lanes: (s, u) => [orderLane(w.deps, u, s, queries(w), env)],
      }).then((r) => { settled = true; return r; });
      await vi.advanceTimersByTimeAsync(2001);
      expect(settled).toBe(true);
      expect(await pending).toMatchObject({ ok: true, needsRefund: [`order:${cash.id}`], needsRefundAll: true });
      expect(report).toHaveBeenCalledTimes(1);
      expect(report).toHaveBeenCalledWith(w.ids.shopId, expect.objectContaining({ needsRefund: [`order:${cash.id}`] }));
      expect(err).toHaveBeenCalledWith(expect.stringContaining('removing the owed records took too long'), 'timed out');
      await vi.advanceTimersByTimeAsync(2500);
      expect([...e.owed.keys()]).toEqual([`order:${cash.id}`]); // the late removal still finishes
    } finally { vi.useRealTimers(); }
  });

  it('a failed closure reads nothing and alerts nobody (the call that ends ok does)', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const report = vi.fn(async () => {});
    const owedRecorded = vi.fn(async () => ['order:o9']);
    const r = await closeShopForDeletion('u1', { shopIdFor: async () => 'shop1', now: () => START, lanes: () => [bookings(5)], reportOwed: report, owedRecorded }, { cap: 2 });
    expect(r).toMatchObject({ ok: false, reason: 'more-remaining' });
    expect(owedRecorded).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });
});
