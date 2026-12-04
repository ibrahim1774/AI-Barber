// H104: the shop page's answer to 409 shop-changed (sent only with the server's STORE_SHOP_CHANGED=1). The page reads
// the shop again (dropping removed items from the cart), moves off a pickup or shipping choice that is gone, and says
// what changed, instead of "Please check your cart." with nothing to fix.
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/shop/api';
import { reconcile } from '../../src/shop/cart';
import {
  offeredFulfilment, placeOrder, SHOP_CHANGED_ITEMS_MESSAGE, SHOP_CHANGED_MESSAGE, shopChangedMessage, type CheckoutState,
} from '../../src/shop/logic';
import type { ShopInfo } from '../../src/shop/types';

const shop: ShopInfo = {
  slug: 'fresh-cuts', name: 'Fresh Cuts', address: '1 Main St', phone: '5125550100', accent: null,
  pickup: { enabled: true, note: null },
  shipping: { enabled: true, flatCents: 599, shipsWithinDays: 3 },
  pay: { inShop: true, card: true, manual: { cashapp: '$fresh' } },
};
const state: CheckoutState = {
  slug: 'fresh-cuts', clientKey: 'k'.repeat(32), shop,
  products: [{ id: 'a', name: 'Pomade', priceCents: 1800, description: null, photos: [], soldOut: false }],
  cart: { lines: [{ productId: 'a', name: 'Pomade', priceCents: 1800, photo: null, quantity: 1 }] },
  customer: { name: 'Sam', phone: '5125550100', email: 'sam@x.test' }, note: '',
  fulfilment: 'shipping', address: { name: 'Sam', line1: '1 Main', line2: '', city: 'Austin', state: 'TX', postalCode: '78701' },
  pay: 'card', method: null,
};

describe('placeOrder: 409 shop-changed', () => {
  it.each(['items', 'fulfilment', 'pay', 'method'])('field %s comes back as kind shop-changed, no retry', async (field) => {
    const create = vi.fn(async () => { throw new ApiError(409, 'shop-changed', { error: 'shop-changed', field }); });
    expect(await placeOrder(create, state)).toEqual({ kind: 'shop-changed', field });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('a 400 invalid is still kind invalid (what the server sends with the switch off)', async () => {
    const create = vi.fn(async () => { throw new ApiError(400, 'invalid', { error: 'invalid', field: 'items' }); });
    expect(await placeOrder(create, state)).toEqual({ kind: 'invalid', field: 'items' });
  });
});

describe('after the shop is read again', () => {
  it('the message says what changed, in plain words', () => {
    expect(shopChangedMessage('items')).toBe(SHOP_CHANGED_ITEMS_MESSAGE);
    expect(SHOP_CHANGED_ITEMS_MESSAGE).toBe('Some items in your cart are no longer available.');
    for (const f of ['fulfilment', 'pay', 'method', undefined]) expect(shopChangedMessage(f)).toBe(SHOP_CHANGED_MESSAGE);
    expect(SHOP_CHANGED_MESSAGE).not.toMatch(/—/);
  });

  it('shipping turned off moves the choice to pickup; an offered choice is kept', () => {
    expect(offeredFulfilment({ ...shop, shipping: { ...shop.shipping, enabled: false } }, 'shipping')).toBe('pickup');
    expect(offeredFulfilment({ ...shop, pickup: { ...shop.pickup, enabled: false } }, 'pickup')).toBe('shipping');
    expect(offeredFulfilment(shop, 'shipping')).toBe('shipping');
    expect(offeredFulfilment({ ...shop, pickup: { enabled: false, note: null }, shipping: { ...shop.shipping, enabled: false } }, 'pickup')).toBe('pickup');
  });

  it('a removed product leaves the cart when it is reconciled with the shop read again', () => {
    const r = reconcile(state.cart, []);
    expect(r.cart.lines).toEqual([]);
    expect(r.dropped).toEqual(['a']);
  });
});
