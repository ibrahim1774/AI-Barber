// GUARD_CARD_FIRST (c): the web webhook alerts the owner when a card Checkout is paid while an App Store plan is active. Owner alert only:
// nothing refunded or cancelled, no customer email, the answer to Stripe never changes. Switch off: nothing new is loaded or read.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  event: '' as string, sub: {} as any, sb: [] as string[], stripe: [] as string[],
  shop: [] as any[], shopPurchase: [] as any[], own: [] as any[], appleErr: false, appleHang: false,
  alert: vi.fn(async (..._a: any[]) => {}), send: vi.fn(async () => 'id'),
}));
vi.mock('../../lib/webApp/emails.js', () => ({ sendMail: st.send, welcomeEmail: vi.fn(() => ({ subject: 's', html: '', text: '' })), alertOwner: st.alert }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ handleDuplicates: vi.fn(async () => ({})), liveDupDeps: () => ({}) }));
vi.mock('../../lib/webApp/stripeCore.js', async (orig) => ({ ...(await orig<any>()), verifyStripeSignature: () => true }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCheckoutOn: () => true, webAppEntitlementsOn: () => true,
  readRawBody: async () => st.event,
  stripeCall: async (path: string, _b: unknown, method = 'POST') => { st.stripe.push(`${method} ${path}`); return path.startsWith('subscriptions/sub_1') && method === 'GET' ? st.sub : {}; },
  sbRest: async (path: string, init: any = {}) => {
    st.sb.push(`${init.method ?? 'GET'} ${path}`);
    if (path.startsWith('ab_shops?') || path.startsWith('ios_purchases?')) { if (st.appleErr) throw new Error('db down'); if (st.appleHang) return new Promise(() => {}); }
    if (path.startsWith('ab_shops?owner_id=')) return st.shop;
    if (path.startsWith('ios_purchases?original_transaction_id=')) return st.shopPurchase;
    if (path.startsWith('ios_purchases?user_id=')) return st.own;
    // The row this event just stored (the kind then reads the card plan).
    if (path.startsWith('web_app_entitlements?user_id=')) return [{ stripe_subscription_id: 'sub_1', status: st.sub.status, tier: 'bookings' }];
    return [];
  },
}));

import webhook from '../../api/web-app/webhook.js';
import { CARD_PAID_WHILE_APPLE, alertCardPaidWhileApple } from '../../lib/account/cardFirst.js';
import { appStoreDetailOf, appStoreStateOf } from '../../lib/webApp/appStoreGuard.js';

const UID = 'aaaaaaaa-1111-4111-8111-111111111111';
const live = (o: any = {}) => ({ original_transaction_id: '2000000777', product_id: 'com.ibrahim1774.aibarber.hosting.monthly', environment: 'Production', expires_at: '2099-01-01T00:00:00Z', revoked_at: null, taken_down_at: null, site_slug: null, published_at: null, ...o });
const checkoutCompleted = () => JSON.stringify({ type: 'checkout.session.completed', livemode: false, data: { object: { mode: 'subscription', subscription: 'sub_1', metadata: { app: 'aibarber-app', user_id: UID } } } });
const subCreated = () => JSON.stringify({ type: 'customer.subscription.created', livemode: false, data: { object: { id: 'sub_1', metadata: { app: 'aibarber-app' } } } });
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const post = async () => { const r = res(); await webhook({ method: 'POST', headers: { 'stripe-signature': 't' } }, r); return r; };

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('STRIPE_WEBAPP_WEBHOOK_SECRET', 'whsec'); vi.stubEnv('STRIPE_WEBAPP_PRICE_BOOKINGS_MONTH', 'price_x');
  st.event = checkoutCompleted();
  st.sub = { id: 'sub_1', status: 'active', customer: 'cus_1', livemode: false, metadata: { app: 'aibarber-app', user_id: UID, tier: 'bookings' }, items: { data: [{ price: { id: 'price_x' } }] } };
  st.sb.length = 0; st.stripe.length = 0; st.shop = []; st.shopPurchase = []; st.own = [live()]; st.appleErr = false; st.appleHang = false;
  st.alert.mockReset(); st.alert.mockImplementation(async () => {}); st.send.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const cardAlerts = () => st.alert.mock.calls.filter((c: any[]) => c[0] === CARD_PAID_WHILE_APPLE);

describe('webhook, GUARD_CARD_FIRST on', () => {
  beforeEach(() => vi.stubEnv('GUARD_CARD_FIRST', '1'));
  it('a card Checkout paid while an App Store plan is active: one owner alert (user, subscription, Apple purchase, kind); 200; nothing refunded or cancelled', async () => {
    const r = await post();
    expect(r.code).toBe(200); expect(r.body).toEqual({ ok: true });
    expect(cardAlerts()).toHaveLength(1);
    const lines: string[] = cardAlerts()[0][1];
    expect(lines).toEqual([`user: ${UID}`, 'web subscription: sub_1 (bookings)', 'Apple purchase: 2000000777', 'account kind: web', 'Nothing was refunded or cancelled. The customer was not emailed here.']);
    expect(st.stripe.filter((s) => /refund|cancel|DELETE/i.test(s))).toEqual([]);
  });
  it('the Apple plan is active through the shop\'s tie only: the alert names that purchase', async () => {
    st.own = []; st.shop = [{ ios_otid: '2000000888' }]; st.shopPurchase = [live({ original_transaction_id: '2000000888' })];
    await post();
    expect(cardAlerts()).toHaveLength(1);
    expect(cardAlerts()[0][1]).toContain('Apple purchase: 2000000888');
  });
  it('no live App Store plan (none, lapsed, or a lapsed shop tie): no alert', async () => {
    for (const setup of [() => { st.own = []; }, () => { st.own = [live({ expires_at: '2020-01-01T00:00:00Z', taken_down_at: '2020-02-01T00:00:00Z' })]; }, () => { st.own = []; st.shop = [{ ios_otid: '2000000888' }]; st.shopPurchase = []; }]) {
      setup();
      expect((await post()).code).toBe(200);
    }
    expect(cardAlerts()).toHaveLength(0);
  });
  it('only checkout.session.completed with a paid subscription: a subscription event, or an unpaid subscription, sends nothing', async () => {
    st.event = subCreated();
    expect((await post()).code).toBe(200);
    st.event = checkoutCompleted(); st.sub = { ...st.sub, status: 'incomplete' };
    expect((await post()).code).toBe(200);
    expect(cardAlerts()).toHaveLength(0);
  });
  it('an App Store read that fails, or an alert that fails, never changes the answer', async () => {
    st.appleErr = true;
    expect((await post()).body).toEqual({ ok: true });
    expect(cardAlerts()).toHaveLength(0);
    st.appleErr = false; st.alert.mockImplementation(async () => { throw new Error('resend down'); });
    expect((await post()).body).toEqual({ ok: true });
  });
  it('a step that never finishes (the App Store read, or the owner alert, hangs) holds the answer at most 5 seconds, then 200 { ok: true }', async () => {
    // Only the timers are fake; promises and setImmediate are real, so the handler runs up to the hung step on its own.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      for (const hang of ['App Store read', 'owner alert'] as const) {
        st.sb.length = 0; st.alert.mockReset();
        st.appleHang = hang === 'App Store read';
        st.alert.mockImplementation(hang === 'owner alert' ? () => new Promise<void>(() => {}) : async () => {});
        let r: any = null;
        const p = post().then((x) => { r = x; });
        // Let the handler reach the hung step (the 5-second timer is set before the step's first read).
        const reached = () => (hang === 'App Store read' ? st.sb.some((q) => q.startsWith('GET ab_shops?') || q.startsWith('GET ios_purchases?')) : cardAlerts().length > 0);
        for (let i = 0; i < 1000 && !reached(); i++) await new Promise((ok) => setImmediate(ok));
        expect(reached()).toBe(true);
        await vi.advanceTimersByTimeAsync(4_900);
        expect(r).toBeNull(); // the webhook waits for the step, up to the cap
        await vi.advanceTimersByTimeAsync(200);
        expect(r?.code).toBe(200); expect(r?.body).toEqual({ ok: true });
        await p;
      }
    } finally { vi.useRealTimers(); }
  });
});

describe('webhook, GUARD_CARD_FIRST off', () => {
  it('no alert and no App Store read at all (unset, 0)', async () => {
    for (const v of ['', '0']) {
      vi.stubEnv('GUARD_CARD_FIRST', v);
      expect((await post()).body).toEqual({ ok: true });
    }
    expect(cardAlerts()).toHaveLength(0);
    expect(st.sb.filter((p) => /ab_shops|ios_purchases/.test(p))).toEqual([]);
  });
});

describe('alertCardPaidWhileApple', () => {
  const deps = (o: any = {}) => ({ appStore: vi.fn(async () => ({ state: 'active' as const, liveOtids: ['1'] })), kind: vi.fn(async () => 'apple'), alert: vi.fn(async () => {}), ...o });
  it('alerts when active, says no-apple otherwise, failed on an unreadable App Store state; a kind read failure still alerts', async () => {
    const o = { userId: 'u', subscriptionId: 's', tier: null, mode: 'live' as const };
    expect(await alertCardPaidWhileApple(o, deps())).toBe('alerted');
    for (const state of [null, 'linked']) expect(await alertCardPaidWhileApple(o, deps({ appStore: async () => ({ state, liveOtids: [] }) }))).toBe('no-apple');
    const d = deps({ appStore: async () => { throw new Error('db'); } });
    expect(await alertCardPaidWhileApple(o, d)).toBe('failed'); expect(d.alert).not.toHaveBeenCalled();
    const k = deps({ kind: async () => { throw new Error('db'); } });
    expect(await alertCardPaidWhileApple(o, k)).toBe('alerted');
    expect(k.alert.mock.calls[0][1]).toContain('account kind: (unknown)');
    expect(await alertCardPaidWhileApple(o, deps({ alert: async () => { throw new Error('x'); } }))).toBe('failed');
  });
});

describe('appStoreDetailOf', () => {
  it('decides exactly as appStoreStateOf and lists the live counted purchases (own and the shop\'s tie)', async () => {
    const now = Date.parse('2026-12-01T00:00:00Z');
    const cases: Array<[any[], any[], any[], 'live' | 'test']> = [
      [[], [], [live()], 'live'],
      [[], [], [live({ environment: 'Sandbox' })], 'live'],
      [[], [], [live({ environment: 'Sandbox' })], 'test'],
      [[{ ios_otid: '2000000888' }], [live({ original_transaction_id: '2000000888' })], [], 'live'],
      [[{ ios_otid: '2000000888' }], [], [], 'live'],
      [[], [], [live({ expires_at: '2020-01-01T00:00:00Z', taken_down_at: '2020-02-01T00:00:00Z' })], 'live'],
    ];
    const want = [['2000000777'], [], ['2000000777'], ['2000000888'], [], []];
    for (const [i, [shop, shopPurchase, own, mode]] of cases.entries()) {
      const rest = (async (p: string) => (p.startsWith('ab_shops') ? shop : p.startsWith('ios_purchases?original') ? shopPurchase : own)) as any;
      const d = await appStoreDetailOf(UID, mode, now, rest);
      expect(d.state).toBe(await appStoreStateOf(UID, mode, now, rest));
      expect(d.liveOtids).toEqual(want[i]);
    }
  });
});
