// H174 (2026-12-01 review): anyone could post a Purchase with any value and date to the owner's Meta pixel and TikTok
// through the open relays. AD_EVENT_GUARD=1 limits each address and sends only a Purchase Stripe confirms, with
// Stripe's value, currency and time. No network: Stripe, Meta and TikTok are a stubbed fetch, the limiter store falls
// back to memory without Supabase.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fbPurchase from '../api/fb-purchase';
import fbCheckout from '../api/fb-checkout';
import fbLead from '../api/fb-lead';
import fbRegistration from '../api/fb-registration';
import fbViewContent from '../api/fb-view-content';
import tiktokEvent from '../api/tiktok-event';
import { DAY_MS, MINUTE_MS, abuseStore } from '../lib/abuseLimits';
import { AD_EVENT_IP_LIMIT, PURCHASE_MAX_AGE_SEC, adEventLimit, verifyPurchase, type AdRelay, type PurchaseLookups } from '../lib/adEventGuard';
import { PRICE_CENTS } from '../lib/webApp/stripeCore';

const NOW = 1_800_000_000;
const PRICE_ENV = { STRIPE_WEBAPP_PRICE_WEBSITE_MONTH: 'price_web_m' };

describe('verifyPurchase', () => {
  const session = (over: any = {}) => ({ id: 'cs_live_a1', payment_status: 'paid', amount_total: 2900, currency: 'usd', created: NOW - 600, metadata: { app: 'aibarber', plan: 'monthly' }, ...over });
  const sub = (over: any = {}) => ({ id: 'sub_A1', status: 'active', created: NOW - 60, metadata: { app: 'aibarber-app' }, items: { data: [{ price: { id: 'price_web_m' } }] }, ...over });
  const lookups = (s: any, u: any = null): PurchaseLookups & { calls: string[] } => {
    const calls: string[] = [];
    return { calls, checkoutSession: async (id) => { calls.push(id); return s; }, subscription: async (id) => { calls.push(id); return u; } };
  };

  it('a paid old-site checkout: value, currency and time from Stripe', async () => {
    expect(await verifyPurchase('cs_live_a1', lookups(session()), NOW)).toEqual({ ok: true, purchase: { id: 'cs_live_a1', value: 29, currency: 'USD', eventTime: NOW - 600, kind: 'checkout' } });
    expect((await verifyPurchase('cs_test_a1', lookups(session({ metadata: {} })), NOW)).ok).toBe(true); // untagged, as the webhook allows
  });
  it('a web-app subscription: the plan price in USD and the subscription time', async () => {
    const r = await verifyPurchase('sub_A1', lookups(null, sub()), NOW, PRICE_ENV);
    expect(r).toEqual({ ok: true, purchase: { id: 'sub_A1', value: PRICE_CENTS.base.website.month / 100, currency: 'USD', eventTime: NOW - 60, kind: 'subscription' } });
    expect((await verifyPurchase('sub_A1', lookups(null, sub({ status: 'trialing' })), NOW, PRICE_ENV)).ok).toBe(true);
  });
  it('refuses (400 purchase-not-verified) anything that is not a real, recent sale of ours', async () => {
    const no = async (id: unknown, l: PurchaseLookups) => {
      const r = await verifyPurchase(id, l, NOW, PRICE_ENV);
      expect(r.ok, String(id)).toBe(false);
      if (r.ok === false) { expect(r.status).toBe(400); expect(r.error).toBe('purchase-not-verified'); }
    };
    await no('cs_live_a1', lookups(null));
    await no('cs_live_a1', lookups(session({ payment_status: 'unpaid' })));
    await no('cs_live_a1', lookups(session({ payment_status: 'no_payment_required', amount_total: 0 })));
    await no('cs_live_a1', lookups(session({ metadata: { app: 'primehub' } })));
    await no('cs_live_a1', lookups(session({ created: NOW - PURCHASE_MAX_AGE_SEC - 1 })));
    await no('sub_A1', lookups(null, null));
    await no('sub_A1', lookups(null, sub({ status: 'canceled' })));
    await no('sub_A1', lookups(null, sub({ status: 'incomplete' })));
    await no('sub_A1', lookups(null, sub({ metadata: { app: 'other' } })));
    await no('sub_A1', lookups(null, sub({ items: { data: [{ price: { id: 'price_other' } }] } })));
  });
  it('an id that is not a Checkout Session or subscription id is refused without asking Stripe', async () => {
    for (const id of ['purchase_1730000000000', 'evt_1', '', undefined, 42, 'cs_live_a1/../../customers', 'sub_A1?expand=x', 'pi_123']) {
      const l = lookups(session(), sub());
      const r = await verifyPurchase(id, l, NOW, PRICE_ENV);
      expect(r.ok, String(id)).toBe(false);
      expect(l.calls).toEqual([]);
    }
  });
  it('a time ahead of the server clock is reported as now', async () => {
    const r = await verifyPurchase('cs_live_a1', lookups(session({ created: NOW + 90 })), NOW);
    expect(r.ok && r.purchase.eventTime).toBe(NOW);
  });
  it('Stripe not answering is 503 temporarily-unavailable', async () => {
    const r = await verifyPurchase('cs_live_a1', { checkoutSession: async () => { throw new Error('stripe 500'); }, subscription: async () => null }, NOW);
    expect(r).toMatchObject({ ok: false, status: 503, error: 'temporarily-unavailable' });
  });
});

// ---------- the relays ----------

let ipSeq = 0;
/** A fresh address per test: the limiter windows live in module memory for the whole file. */
const freshIp = () => `203.0.113.${++ipSeq}`;
const mkRes = () => {
  const r: any = { code: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.end = () => r;
  return r;
};
const call = async (h: any, body: any, ip = freshIp()) => { const res = mkRes(); await h({ method: 'POST', headers: { 'x-real-ip': ip }, body }, res); return res; };

let sent: { url: string; body: any }[] = [];
let stripe: Record<string, { status: number; body: any }> = {};
/** Every request that reached Stripe, with the key it carried. */
let stripeCalls: { path: string; auth: string }[] = [];
/** The two Stripe accounts: the old aibarber.org one (checkout sessions) and the web app's (subscriptions). */
const STRIPE_ACCOUNT_OF: Record<string, 'legacy' | 'web'> = { 'Bearer sk_test_legacy': 'legacy', 'Bearer sk_test_web': 'web' };
const created = () => Math.floor(Date.now() / 1000) - 300;
beforeEach(() => {
  sent = [];
  stripe = {};
  stripeCalls = [];
  vi.stubEnv('FB_PIXEL_ID', 'px'); vi.stubEnv('FB_ACCESS_TOKEN', 'tok'); vi.stubEnv('TIKTOK_ACCESS_TOKEN', 'tt');
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_legacy'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_web');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH', 'price_web_m');
  vi.stubGlobal('fetch', async (u: any, init: any) => {
    const url = String(u);
    if (url.startsWith('https://api.stripe.com/')) {
      const path = url.replace('https://api.stripe.com/v1/', '');
      const auth = String(init?.headers?.Authorization ?? '');
      stripeCalls.push({ path, auth });
      // As Stripe answers: a key it does not know is 401; an object that lives in the other account is 404.
      const account = STRIPE_ACCOUNT_OF[auth];
      if (!account) return { ok: false, status: 401, json: async () => ({ error: { message: 'Invalid API Key provided' } }) };
      const owner = path.startsWith('checkout/sessions/') ? 'legacy' : path.startsWith('subscriptions/') ? 'web' : null;
      const hit = (owner === account ? stripe[path] : undefined) ?? { status: 404, body: { error: { message: 'No such object' } } };
      return { ok: hit.status < 300, status: hit.status, json: async () => hit.body };
    }
    sent.push({ url, body: init?.body ? JSON.parse(init.body) : null });
    return { ok: true, status: 200, json: async () => ({ code: 0 }) };
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const fakePurchase = { eventId: 'cs_live_paid1', eventTime: 1, value: 9999, currency: 'EUR', content_id: 'aibarber-hosting-monthly', contents: [{ id: 'aibarber-hosting-monthly', quantity: 1, item_price: 9999 }] };
const fakeTtPurchase = { event: 'Purchase', event_id: 'cs_live_paid1', event_time: 1, value: 9999, currency: 'EUR', content_id: 'aibarber-hosting-monthly', contents: [{ content_id: 'x', price: 9999 }] };

describe('AD_EVENT_GUARD off (unset): every relay as before', () => {
  it('a Purchase is sent with the value, currency, time and contents the request gave; Stripe and the limiter are not asked', async () => {
    const hit = vi.spyOn(abuseStore, 'hit');
    const r = await call(fbPurchase, fakePurchase);
    expect(r.code).toBe(200);
    const e = sent[0].body.data[0];
    expect(e).toMatchObject({ event_name: 'Purchase', event_time: 1, event_id: 'cs_live_paid1' });
    expect(e.custom_data).toMatchObject({ value: 9999, currency: 'EUR', contents: fakePurchase.contents });
    const t = await call(tiktokEvent, fakeTtPurchase);
    expect(t.code).toBe(200);
    expect(sent[1].body.data[0]).toMatchObject({ event_time: 1, properties: { value: 9999, currency: 'EUR', contents: fakeTtPurchase.contents } });
    expect(hit).not.toHaveBeenCalled();
  });
  it('no 429 however many events one address sends', async () => {
    const ip = freshIp();
    for (let i = 0; i < AD_EVENT_IP_LIMIT.perMinute + 5; i++) expect((await call(fbViewContent, { eventId: `v${i}` }, ip)).code).toBe(200);
  });
});

describe('AD_EVENT_GUARD=1: Purchase only for a sale Stripe confirms', () => {
  beforeEach(() => { vi.stubEnv('AD_EVENT_GUARD', '1'); });

  it('fb-purchase: an old-site checkout is sent with Stripe\'s value, currency and time; the request\'s are ignored', async () => {
    const t0 = created();
    stripe['checkout/sessions/cs_live_paid1'] = { status: 200, body: { id: 'cs_live_paid1', payment_status: 'paid', amount_total: 2900, currency: 'usd', created: t0, metadata: { app: 'aibarber' } } };
    const r = await call(fbPurchase, fakePurchase);
    expect(r.code).toBe(200);
    expect(sent).toHaveLength(1);
    const e = sent[0].body.data[0];
    expect(e).toMatchObject({ event_name: 'Purchase', event_id: 'cs_live_paid1', event_time: t0 });
    expect(e.custom_data).toMatchObject({ value: 29, currency: 'USD', content_ids: ['aibarber-hosting-monthly'], contents: [{ id: 'aibarber-hosting-monthly', quantity: 1, item_price: 29 }] });
  });
  it('tiktok-event Purchase: the same rule, for a web-app subscription', async () => {
    const t0 = created();
    stripe['subscriptions/sub_Web1'] = { status: 200, body: { id: 'sub_Web1', status: 'active', created: t0, metadata: { app: 'aibarber-app' }, items: { data: [{ price: { id: 'price_web_m' } }] } } };
    const r = await call(tiktokEvent, { ...fakeTtPurchase, event_id: 'sub_Web1' });
    expect(r.code).toBe(200);
    const e = sent[0].body.data[0];
    expect(e).toMatchObject({ event: 'Purchase', event_id: 'sub_Web1', event_time: t0 });
    expect(e.properties).toMatchObject({ value: PRICE_CENTS.base.website.month / 100, currency: 'USD', contents: [{ content_id: 'aibarber-hosting-monthly', quantity: 1, price: PRICE_CENTS.base.website.month / 100 }] });
  });
  it('a made-up id, an unpaid checkout or Stripe saying no such object: 400 purchase-not-verified, nothing sent', async () => {
    stripe['checkout/sessions/cs_live_open1'] = { status: 200, body: { id: 'cs_live_open1', payment_status: 'unpaid', amount_total: 2900, currency: 'usd', created: created() } };
    for (const eventId of ['purchase_1730000000000', 'cs_live_open1', 'cs_live_nosuch', 'sub_nosuch', undefined]) {
      const r = await call(fbPurchase, { ...fakePurchase, eventId });
      expect(r.code, String(eventId)).toBe(400);
      expect(r.body).toEqual({ error: 'purchase-not-verified' });
      const t = await call(tiktokEvent, { ...fakeTtPurchase, event_id: eventId ?? 'x' });
      expect(t.code, String(eventId)).toBe(400);
    }
    expect(sent).toEqual([]);
  });
  it('Stripe failing: 503 temporarily-unavailable, nothing sent', async () => {
    stripe['checkout/sessions/cs_live_paid1'] = { status: 500, body: {} };
    expect((await call(fbPurchase, fakePurchase)).body).toEqual({ error: 'temporarily-unavailable' });
    expect((await call(tiktokEvent, fakeTtPurchase)).code).toBe(503);
    expect(sent).toEqual([]);
  });
  it('the backfill script\'s request (Stripe\'s own time and amount) is still sent', async () => {
    const t0 = created();
    stripe['checkout/sessions/cs_live_paid1'] = { status: 200, body: { id: 'cs_live_paid1', payment_status: 'paid', amount_total: 4900, currency: 'usd', created: t0 } };
    const r = await call(fbPurchase, { eventId: 'cs_live_paid1', eventTime: t0, value: 49, currency: 'USD', clientUserAgent: 'AI-Barber Backfill Script/1.0', content_id: 'aibarber-hosting-yearly' });
    expect(r.code).toBe(200);
    expect(sent[0].body.data[0]).toMatchObject({ event_time: t0, custom_data: { value: 49, currency: 'USD' } });
  });
  it('review round 2: a checkout session is read with STRIPE_SECRET_KEY and a subscription with STRIPE_WEBAPP_SECRET_KEY', async () => {
    const t0 = created();
    stripe['checkout/sessions/cs_live_paid1'] = { status: 200, body: { id: 'cs_live_paid1', payment_status: 'paid', amount_total: 2900, currency: 'usd', created: t0, metadata: { app: 'aibarber' } } };
    stripe['subscriptions/sub_Web1'] = { status: 200, body: { id: 'sub_Web1', status: 'active', created: t0, metadata: { app: 'aibarber-app' }, items: { data: [{ price: { id: 'price_web_m' } }] } } };
    expect((await call(fbPurchase, fakePurchase)).code).toBe(200);
    expect((await call(fbPurchase, { ...fakePurchase, eventId: 'sub_Web1' })).code).toBe(200);
    expect((await call(tiktokEvent, fakeTtPurchase)).code).toBe(200);
    expect((await call(tiktokEvent, { ...fakeTtPurchase, event_id: 'sub_Web1' })).code).toBe(200);
    expect(stripeCalls).toEqual([
      { path: 'checkout/sessions/cs_live_paid1', auth: 'Bearer sk_test_legacy' },
      { path: 'subscriptions/sub_Web1', auth: 'Bearer sk_test_web' },
      { path: 'checkout/sessions/cs_live_paid1', auth: 'Bearer sk_test_legacy' },
      { path: 'subscriptions/sub_Web1', auth: 'Bearer sk_test_web' },
    ]);
    expect(sent).toHaveLength(4);
  });
  it('review round 2: a missing Stripe key is 503 temporarily-unavailable; Stripe is not asked and nothing is sent', async () => {
    const t0 = created();
    stripe['checkout/sessions/cs_live_paid1'] = { status: 200, body: { id: 'cs_live_paid1', payment_status: 'paid', amount_total: 2900, currency: 'usd', created: t0, metadata: { app: 'aibarber' } } };
    stripe['subscriptions/sub_Web1'] = { status: 200, body: { id: 'sub_Web1', status: 'active', created: t0, metadata: { app: 'aibarber-app' }, items: { data: [{ price: { id: 'price_web_m' } }] } } };
    for (const [missing, purchaseId] of [['STRIPE_SECRET_KEY', 'cs_live_paid1'], ['STRIPE_WEBAPP_SECRET_KEY', 'sub_Web1']] as const) {
      vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_legacy'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_web');
      vi.stubEnv(missing, undefined);
      const r = await call(fbPurchase, { ...fakePurchase, eventId: purchaseId });
      expect(r.code, missing).toBe(503);
      expect(r.body, missing).toEqual({ error: 'temporarily-unavailable' });
      const t = await call(tiktokEvent, { ...fakeTtPurchase, event_id: purchaseId });
      expect(t.code, missing).toBe(503);
      expect(t.body, missing).toEqual({ error: 'temporarily-unavailable' });
    }
    expect(stripeCalls).toEqual([]);
    expect(sent).toEqual([]);
  });
  it('tiktok-event: events other than Purchase are not checked with Stripe', async () => {
    const r = await call(tiktokEvent, { event: 'InitiateCheckout', event_id: 'checkout_1', value: 19.99, currency: 'USD' });
    expect(r.code).toBe(200);
    expect(sent[0].body.data[0].properties).toMatchObject({ value: 19.99, currency: 'USD' });
  });
});

describe('AD_EVENT_GUARD=1: per-address limits on every relay', () => {
  beforeEach(() => { vi.stubEnv('AD_EVENT_GUARD', '1'); });
  const relays: [string, any, any][] = [
    ['fb-checkout', fbCheckout, { eventId: 'c1' }],
    ['fb-lead', fbLead, { eventId: 'l1' }],
    ['fb-registration', fbRegistration, { eventId: 'r1' }],
    ['fb-view-content', fbViewContent, { eventId: 'v1' }],
    ['tiktok-event', tiktokEvent, { event: 'ViewContent', event_id: 'v1' }],
    ['fb-purchase', fbPurchase, { eventId: 'not-a-sale' }],
  ];
  for (const [name, handler, body] of relays) {
    it(`${name}: 30 a minute per address, then 429 rate_limited before anything else is done`, async () => {
      const ip = freshIp();
      for (let i = 0; i < AD_EVENT_IP_LIMIT.perMinute; i++) expect((await call(handler, body, ip)).code).not.toBe(429);
      const before = sent.length;
      const over = await call(handler, body, ip);
      expect(over.code).toBe(429);
      expect(over.body).toEqual({ error: 'rate_limited' });
      expect(over.headers['Retry-After']).toBe('60');
      expect(sent.length).toBe(before);
      expect((await call(handler, body, freshIp())).code).not.toBe(429);
    });
  }
});

// ---------- review round 1: the day limit ----------

describe('adEventLimit: the day limit', () => {
  it('300 spread over minutes pass, the next is refused as "day" in a fresh minute; another address and the next day pass', async () => {
    const ip = freshIp();
    const t0 = Date.UTC(2026, 11, 2, 9, 0, 0);
    const { perMinute, perDay } = AD_EVENT_IP_LIMIT;
    for (let i = 0; i < perDay; i++) expect(await adEventLimit('fb-lead', ip, t0 + Math.floor(i / perMinute) * MINUTE_MS + i)).toBeNull();
    const fresh = t0 + (perDay / perMinute + 1) * MINUTE_MS;
    expect(await adEventLimit('fb-lead', ip, fresh)).toBe('day');
    expect(await adEventLimit('fb-lead', freshIp(), fresh)).toBeNull();
    expect(await adEventLimit('fb-checkout', ip, fresh)).toBeNull(); // each relay has its own count
    expect(await adEventLimit('fb-lead', ip, t0 + DAY_MS)).toBeNull();
  });
});

describe('AD_EVENT_GUARD=1: over the day limit on every relay', () => {
  beforeEach(() => {
    vi.stubEnv('AD_EVENT_GUARD', '1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.UTC(2026, 11, 2, 12, 0, 0)); // noon UTC: 12 hours left in the day window
  });
  afterEach(() => { vi.useRealTimers(); });
  const relays: [AdRelay, any, any][] = [
    ['fb-checkout', fbCheckout, { eventId: 'c1' }],
    ['fb-lead', fbLead, { eventId: 'l1' }],
    ['fb-registration', fbRegistration, { eventId: 'r1' }],
    ['fb-view-content', fbViewContent, { eventId: 'v1' }],
    ['tiktok-event', tiktokEvent, { event: 'ViewContent', event_id: 'v1' }],
    ['fb-purchase', fbPurchase, { eventId: 'not-a-sale' }],
  ];
  for (const [name, handler, body] of relays) {
    it(`${name}: 429 rate_limited with a Retry-After to the end of the UTC day, nothing sent`, async () => {
      const ip = freshIp();
      const { perMinute, perDay } = AD_EVENT_IP_LIMIT;
      const t0 = Date.now() - (perDay / perMinute + 2) * MINUTE_MS;
      for (let i = 0; i < perDay; i++) expect(await adEventLimit(name, ip, t0 + Math.floor(i / perMinute) * MINUTE_MS)).toBeNull();
      const over = await call(handler, body, ip);
      expect(over.code).toBe(429);
      expect(over.body).toEqual({ error: 'rate_limited' });
      expect(over.headers['Retry-After']).toBe('43200');
      expect(sent).toEqual([]);
    });
  }
});
