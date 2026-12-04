// H52 (STORE_SHIP_NEEDS_PAY=1): a store with shipping on but no card payments and no Cash App / Venmo / Zelle / PayPal
// handle cannot take a shipping order (pay in the shop is pickup only), yet the shop page offered shipping and then said
// "This shop can't take orders online right now". With the switch on, GET /api/store/shop reports shipping.enabled
// false while pickup is on, so the page offers pickup only. Switch off: as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOrder, getStoreShop } from '../../lib/store/publicFlow.js';
import { storeWorld } from './fakeRepo.js';

const on = () => vi.stubEnv('STORE_SHIP_NEEDS_PAY', '1');
afterEach(() => vi.unstubAllEnvs());

const NO_WAY_TO_PAY = { stripe_account_id: null, stripe_charges_enabled: false, manual_handles: {}, pay_in_shop: true };
const shipping = async (over: Record<string, unknown>) => {
  const w = storeWorld({ shop: over as any });
  return ((await getStoreShop({ slug: 'fresh-cuts' }, w.deps)).body as any).shop.shipping;
};

describe('switch off: unchanged', () => {
  it('shipping is offered even with no way to pay for it', async () => {
    vi.stubEnv('STORE_SHIP_NEEDS_PAY', '');
    expect(await shipping(NO_WAY_TO_PAY)).toEqual({ enabled: true, flatCents: 500, shipsWithinDays: 3 });
  });
});

describe('switch on', () => {
  it('no card and no handle, pickup on: shipping is not offered (the rate is still reported)', async () => {
    on();
    expect(await shipping(NO_WAY_TO_PAY)).toEqual({ enabled: false, flatCents: 500, shipsWithinDays: 3 });
  });

  it('pay in the shop turned off makes no difference: it is pickup only either way', async () => {
    on();
    expect((await shipping({ ...NO_WAY_TO_PAY, pay_in_shop: false })).enabled).toBe(false);
  });

  it('a handle or card payments make shipping payable: offered as before', async () => {
    on();
    expect((await shipping({ ...NO_WAY_TO_PAY, manual_handles: { venmo: '@fresh' } })).enabled).toBe(true);
    expect((await shipping({ ...NO_WAY_TO_PAY, stripe_account_id: 'acct_1', stripe_charges_enabled: true })).enabled).toBe(true);
    expect((await shipping({})).enabled).toBe(true);
  });

  it('Stripe connected but charges not enabled is not a way to pay', async () => {
    on();
    expect((await shipping({ ...NO_WAY_TO_PAY, stripe_account_id: 'acct_1', stripe_charges_enabled: false })).enabled).toBe(false);
  });

  it('pickup off too: shipping stays shown (the page then says the shop cannot take orders online)', async () => {
    on();
    expect((await shipping({ ...NO_WAY_TO_PAY, store_pickup: false })).enabled).toBe(true);
  });

  it('pickup with pay at pickup still places an order in such a shop', async () => {
    on();
    const w = storeWorld({ shop: NO_WAY_TO_PAY as any });
    const r = await createOrder({
      slug: 'fresh-cuts', clientKey: 'k'.repeat(32), items: [{ productId: w.ids.oil, quantity: 1 }],
      customer: { name: 'Sam', phone: '5551234567', email: 'sam@example.com' }, fulfilment: 'pickup', pay: 'shop', expectedTotalCents: 1500,
    }, w.deps);
    expect(r.status).toBe(201);
  });
});
