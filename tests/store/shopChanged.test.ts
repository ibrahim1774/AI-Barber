// H104 (STORE_SHOP_CHANGED=1): a customer with the shop page or checkout open while the owner removes a product, turns
// pickup or shipping off or removes a way to pay got 400 invalid and "Please check your cart." with nothing to fix: the
// page only re-reads the shop on cart-changed and sold-out. With the switch on, those cases answer 409 shop-changed
// { field } (items, fulfilment, pay, method) and the page re-reads the shop (src/shop/logic.ts placeOrder kind
// 'shop-changed'). Requests that are wrong whatever the shop does stay 400 invalid. Switch off: 400 as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOrder } from '../../lib/store/publicFlow.js';
import { storeWorld, type StoreWorld } from './fakeRepo.js';

const on = () => vi.stubEnv('STORE_SHOP_CHANGED', '1');
afterEach(() => vi.unstubAllEnvs());

const ADDRESS = { name: 'Sam Lee', line1: '1 Main St', city: 'Austin', state: 'TX', postalCode: '78701' };
function body(w: StoreWorld, over: Record<string, unknown> = {}) {
  return {
    slug: 'fresh-cuts', clientKey: randomUUID(), items: [{ productId: w.ids.oil, quantity: 2 }],
    customer: { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' },
    fulfilment: 'pickup', pay: 'manual', expectedTotalCents: 3000, ...over,
  };
}

/** [name, owner change, order body change, field] */
const CASES: [string, (w: StoreWorld) => void, (w: StoreWorld) => Record<string, unknown>, string][] = [
  ['a product deleted (inactive)', (w) => { w.state.products.find((p) => p.id === w.ids.oil)!.active = false; }, () => ({}), 'items'],
  ['a product gone from the shop', (w) => { w.state.products = w.state.products.filter((p) => p.id !== w.ids.oil); }, () => ({}), 'items'],
  ['pickup turned off', (w) => { w.shop().store_pickup = false; }, () => ({}), 'fulfilment'],
  ['shipping turned off', (w) => { w.shop().store_shipping = false; }, () => ({ fulfilment: 'shipping', address: ADDRESS, expectedTotalCents: 3500 }), 'fulfilment'],
  ['the only handle removed', (w) => { w.shop().manual_handles = {}; }, () => ({}), 'pay'],
  ['card payments turned off', (w) => { w.shop().stripe_charges_enabled = false; }, () => ({ pay: 'card' }), 'pay'],
  ['pay in the shop turned off', (w) => { w.shop().pay_in_shop = false; }, () => ({ pay: 'shop' }), 'pay'],
  ['the named handle removed (another left)', (w) => { w.shop().manual_handles = { venmo: '@fresh' }; }, () => ({ method: 'cashapp' }), 'method'],
];

describe('switch off: unchanged', () => {
  it.each(CASES)('%s: 400 invalid', async (_n, change, over, field) => {
    vi.stubEnv('STORE_SHOP_CHANGED', '');
    const w = storeWorld();
    change(w);
    expect(await createOrder(body(w, over(w)), w.deps)).toEqual({ status: 400, body: { error: 'invalid', field } });
    expect(w.state.orders).toHaveLength(0);
  });
});

describe('switch on', () => {
  it.each(CASES)('%s: 409 shop-changed with the field, no order', async (_n, change, over, field) => {
    on();
    const w = storeWorld();
    change(w);
    expect(await createOrder(body(w, over(w)), w.deps)).toEqual({ status: 409, body: { error: 'shop-changed', field } });
    expect(w.state.orders).toHaveLength(0);
    expect(w.limits.shopOrder).not.toHaveBeenCalled();
  });

  it('the same orders still go through when nothing changed', async () => {
    on();
    const w = storeWorld();
    expect((await createOrder(body(w), w.deps)).status).toBe(201);
    expect((await createOrder(body(w, { pay: 'card' }), w.deps)).status).toBe(201);
  });

  it('requests that are wrong whatever the shop does stay 400 invalid', async () => {
    on();
    const w = storeWorld();
    expect(await createOrder(body(w, { fulfilment: 'shipping', pay: 'shop', address: ADDRESS, expectedTotalCents: 3500 }), w.deps))
      .toEqual({ status: 400, body: { error: 'invalid', field: 'pay' } }); // pay in the shop is pickup only
    expect(await createOrder(body(w, { method: 'bitcoin' }), w.deps)).toEqual({ status: 400, body: { error: 'invalid', field: 'method' } });
    expect(await createOrder(body(w, { items: [{ productId: 'nope', quantity: 1 }] }), w.deps))
      .toEqual({ status: 400, body: { error: 'invalid', field: 'items' } });
    expect(await createOrder(body(w, { fulfilment: 'delivery' }), w.deps)).toEqual({ status: 400, body: { error: 'invalid', field: 'fulfilment' } });
  });

  it('sold out and price changes keep their own answers', async () => {
    on();
    const w = storeWorld();
    w.state.products.find((p) => p.id === w.ids.oil)!.price_cents = 1600;
    expect((await createOrder(body(w), w.deps)).body).toMatchObject({ error: 'cart-changed' });
    w.state.products.find((p) => p.id === w.ids.oil)!.sold_out = true;
    expect((await createOrder(body(w), w.deps)).body).toMatchObject({ error: 'sold-out' });
  });
});
