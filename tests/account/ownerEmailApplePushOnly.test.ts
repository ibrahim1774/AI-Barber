// H94: with GATE_ANY_SOURCE=1 a shop paid through Apple gets an owner email for every booking and order event (before: push only).
// OWNER_EMAIL_APPLE_PUSH_ONLY=1 makes a shop tied to a live App Store purchase push only again. Off: today's GATE_ANY_SOURCE rule.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ rows: [] as any[], paths: [] as string[], fail: false }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<object>()),
  sbRest: async (path: string) => { h.paths.push(path); if (h.fail) throw new Error('db'); return h.rows; },
}));

import { isWebShop, linkedAppleRowLive, maybeEmailOwner } from '../../lib/webApp/ownerNotify.js';
import { notify, type NotifyContext } from '../../lib/bookings/notify.js';
import { notifyOrder } from '../../lib/store/notify.js';
import { IOS_PRODUCT_IDS } from '../../lib/ios/tiers.js';

const NOW = Date.now();
const future = new Date(NOW + 20 * 86_400_000).toISOString();
const appleRow = (o: Record<string, unknown> = {}) => ({ product_id: IOS_PRODUCT_IDS[0], revoked_at: null, taken_down_at: null, expires_at: future, site_slug: null, published_at: null, environment: 'Production', ...o });

beforeEach(() => {
  h.rows = []; h.paths.length = 0; h.fail = false;
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x');
  vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe.each(['alert', '1'])('isWebShop with GATE_ANY_SOURCE=1 (ONE_SITE_GUARD=%s)', (guard) => {
  beforeEach(() => { vi.stubEnv('ONE_SITE_GUARD', guard); vi.stubEnv('GATE_ANY_SOURCE', '1'); });

  it('switch off: an Apple-paid shop is a mail shop (today) and the tie is never read', async () => {
    const linked = vi.fn(async () => true);
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'live-apple' }, undefined, async () => true, linked)).toBe(true);
    expect(linked).not.toHaveBeenCalled();
  });
  it('switch on: a shop tied to a live App Store purchase is push only; the plan lookup is not even asked', async () => {
    vi.stubEnv('OWNER_EMAIL_APPLE_PUSH_ONLY', '1');
    const any = vi.fn(async () => true);
    const linked = vi.fn(async () => true);
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'live-apple' }, undefined, any, linked)).toBe(false);
    expect(linked).toHaveBeenCalledWith('live-apple');
    expect(any).not.toHaveBeenCalled();
  });
  it('switch on: a lapsed tie falls through to the any-source rule (a card-paid shop still gets the email)', async () => {
    vi.stubEnv('OWNER_EMAIL_APPLE_PUSH_ONLY', '1');
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'lapsed' }, undefined, async () => true, async () => false)).toBe(true);
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'lapsed' }, undefined, async () => false, async () => false)).toBe(false);
  });
  it('switch on: no tie, no lookup; a failed lookup sends no email', async () => {
    vi.stubEnv('OWNER_EMAIL_APPLE_PUSH_ONLY', '1');
    const linked = vi.fn(async () => true);
    expect(await isWebShop({ owner_id: 'o', ios_otid: null }, undefined, async () => true, linked)).toBe(true);
    expect(linked).not.toHaveBeenCalled();
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'x' }, undefined, async () => true, async () => { throw new Error('db'); })).toBe(false);
  });
  it('switch on: maybeEmailOwner sends nothing for an Apple-tied shop and once for a card shop', async () => {
    vi.stubEnv('OWNER_EMAIL_APPLE_PUSH_ONLY', '1');
    const send = vi.fn(async () => 'sent');
    await maybeEmailOwner({ owner_id: 'o', ios_otid: 'x' }, { kind: 'booking_created' } as any, send, undefined, async () => true, async () => true);
    expect(send).not.toHaveBeenCalled();
    await maybeEmailOwner({ owner_id: 'o', ios_otid: null }, { kind: 'booking_created' } as any, send, undefined, async () => true, async () => true);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('switch on, live lookup: reads the tied purchase by id; Production live is push only, a Sandbox one on a live key is not', async () => {
    vi.stubEnv('OWNER_EMAIL_APPLE_PUSH_ONLY', '1');
    h.rows = [appleRow()];
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'otid 1' }, undefined, async () => true)).toBe(false);
    expect(h.paths[0]).toContain(`ios_purchases?original_transaction_id=eq.${encodeURIComponent('otid 1')}`);
    h.rows = [appleRow({ environment: 'Sandbox' })];
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'otid1' }, undefined, async () => true)).toBe(true);
    h.fail = true;
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'otid1' }, undefined, async () => true)).toBe(false);
  });
});

describe('GATE_ANY_SOURCE off: the switch changes nothing', () => {
  it('a tied shop is not a mail shop and nothing is read', async () => {
    vi.stubEnv('OWNER_EMAIL_APPLE_PUSH_ONLY', '1');
    const linked = vi.fn(async () => false);
    const web = vi.fn(async () => true);
    expect(await isWebShop({ owner_id: 'o', ios_otid: 'x' }, web, undefined, linked)).toBe(false);
    expect(linked).not.toHaveBeenCalled();
    expect(web).not.toHaveBeenCalled();
  });
});

describe('linkedAppleRowLive', () => {
  it('Production live counts; Sandbox only on a test key; ended, refunded, taken down or missing does not', () => {
    expect(linkedAppleRowLive(appleRow() as any, 'live', NOW)).toBe(true);
    expect(linkedAppleRowLive(appleRow({ environment: 'Sandbox' }) as any, 'live', NOW)).toBe(false);
    expect(linkedAppleRowLive(appleRow({ environment: 'Sandbox' }) as any, null, NOW)).toBe(false);
    expect(linkedAppleRowLive(appleRow({ environment: 'Sandbox' }) as any, 'test', NOW)).toBe(true);
    expect(linkedAppleRowLive(appleRow({ revoked_at: 'x' }) as any, 'live', NOW)).toBe(false);
    expect(linkedAppleRowLive(appleRow({ taken_down_at: 'x' }) as any, 'live', NOW)).toBe(false);
    expect(linkedAppleRowLive(appleRow({ expires_at: new Date(NOW - 10 * 86_400_000).toISOString() }) as any, 'live', NOW)).toBe(false);
    expect(linkedAppleRowLive(null, 'live', NOW)).toBe(false);
  });
});

describe('booking and order events end to end (GATE_ANY_SOURCE=1, OWNER_EMAIL_APPLE_PUSH_ONLY=1)', () => {
  beforeEach(() => { vi.stubEnv('GATE_ANY_SOURCE', '1'); vi.stubEnv('OWNER_EMAIL_APPLE_PUSH_ONLY', '1'); });
  const bctx = (ios_otid: string | null): NotifyContext => ({
    appt: { id: 'a1', shop_id: 's', member_id: 'm', start_at: '2026-10-24T19:00:00Z', end_at: '2026-10-24T19:30:00Z', service_name: 'Fade', price_cents: 3000, customer_name: 'Jake', customer_email: 'j@example.com', status: 'booked', cancelled_by: null, payment_status: 'none', payment_method: 'shop', amount_paid_cents: 0, amount_refunded_cents: 0, manage_token: 't', source: 'online' } as any,
    shop: { id: 's', name: 'Fade', slug: 'ff', timezone: 'America/New_York', owner_id: 'owner-1', ios_otid } as any,
    memberName: null, memberUserId: null, ownerEmail: 'owner@example.com',
  });
  const mkd = (c: any, linked: boolean) => ({
    loadContext: vi.fn(async () => c), sendEmail: vi.fn(async () => 'sent' as const), push: vi.fn(async () => ({})),
    emailOwner: vi.fn(async () => 'sent'), ownerHasWebPlan: vi.fn(async () => false), ownerHasLivePlan: vi.fn(async () => true),
    linkedAppleLive: vi.fn(async () => linked), now: () => 0,
  });
  it('an Apple-paid shop: the push and the customer email go out, no owner email', async () => {
    const d = mkd(bctx('apple-otid'), true);
    await notify({ kind: 'booking_created', appointmentId: 'a1' }, d as any);
    expect(d.push).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.emailOwner).not.toHaveBeenCalled();
    expect(d.linkedAppleLive).toHaveBeenCalledWith('apple-otid');
  });
  it('a card-paid shop with a lapsed tie still gets one owner email; an order event follows the same rule', async () => {
    const d = mkd(bctx('lapsed-otid'), false);
    await notify({ kind: 'booking_created', appointmentId: 'a1' }, d as any);
    expect(d.emailOwner).toHaveBeenCalledTimes(1);
    const octx = {
      order: { id: 'o1', order_no: 7, customer_name: 'Jake', customer_email: 'j@example.com', status: 'paid', payment_status: 'paid', payment_method: 'card', fulfilment: 'pickup', total_cents: 4500, amount_paid_cents: 4500, amount_refunded_cents: 0, manage_token: 'mt', shipping_address: null },
      items: [{ name: 'Pomade', quantity: 1, unit_price_cents: 4500 }], shop: { id: 's', name: 'Fade', slug: 'ff', owner_id: 'owner-1', ios_otid: 'apple-otid' },
      ownerEmail: 'owner@example.com', pushUserIds: ['owner-1'],
    };
    const od = mkd(octx, true);
    await notifyOrder({ kind: 'order_created', orderId: 'o1' }, od as any);
    expect(od.push).toHaveBeenCalledTimes(1);
    expect(od.emailOwner).not.toHaveBeenCalled();
  });
});
