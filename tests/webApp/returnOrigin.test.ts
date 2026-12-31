// H129 (WEB_RETURN_ORIGIN): the plan Checkout and the billing portal return to the web-app host the customer is on.
// Off: exactly the fixed APP_ORIGIN() address and today's idempotency key.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ stripe: [] as any[], real: {} as Record<string, any>, expired: [] as string[] }));

vi.mock('../../lib/webApp/webAppServer.js', () => ({
  APP_ORIGIN: () => 'https://www.primebarber.org',
  webAppOriginAllowed: (o: unknown) => typeof o === 'string' && ['https://www.primebarber.org', 'https://www.aibarber.org', 'https://prime-barber-app.vercel.app'].includes(o),
  webAppCors: () => false,
  webAppCheckoutOn: () => true,
  authOutage: () => false,
  callerFrom: async () => ({ id: 'u1', email: 'owner@example.com' }),
  stripeCall: async (path: string, body: any, method = 'POST', opts: any = {}) => {
    h.stripe.push({ path, body, method, opts });
    if (path.startsWith('subscriptions?')) return { data: (globalThis as any).__subs ?? [] };
    if (path.endsWith('/expire')) { h.expired.push(path); return {}; }
    if (path.startsWith('subscriptions/') && path.includes('expand')) return ((globalThis as any).__subs ?? [])[0];
    if (path.startsWith('subscriptions/')) return { id: 'sub_1', items: { data: [{ price: { id: 'price_w_m' } }] } };
    if (path.startsWith('checkout/sessions?')) return { data: [] };
    if (path === 'checkout/sessions') { const id = `cs_${h.stripe.length}`; h.real[id] = { id, status: 'open', url: `https://checkout.stripe.com/${id}` }; return h.real[id]; }
    if (path.startsWith('checkout/sessions/') && method === 'GET') return h.real[decodeURIComponent(path.split('/')[2])];
    if (path === 'billing_portal/sessions') return { url: 'https://billing.stripe.com/p/1' };
    throw new Error(`unexpected ${path}`);
  },
  sbRest: async (path: string, init: any = {}) => {
    if (path.startsWith('web_app_entitlements')) return (globalThis as any).__ents ?? [];
    if (path.startsWith('web_app_customers') && (init.method ?? 'GET') === 'GET') return [{ stripe_customer_id: 'cus_stored' }];
    if (path.startsWith('web_app_checkout_sessions')) return (init.method ?? 'GET') === 'GET' && (globalThis as any).__cs ? [{ stripe_session_id: (globalThis as any).__cs }] : null;
    return [];
  },
}));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => null }));

import checkout from '../../api/web-app/checkout.js';
import portal from '../../api/web-app/portal.js';
import { returnOriginFor } from '../../lib/webApp/returnOrigin.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const call = async (fn: any, origin?: string, body: any = { tier: 'website', interval: 'month' }) => {
  const r = res();
  await fn({ method: 'POST', headers: { authorization: 'Bearer t', ...(origin ? { origin } : {}) }, body }, r);
  return r;
};
const created = () => h.stripe.filter((c) => c.path === 'checkout/sessions' && c.method === 'POST');
const portalCall = () => h.stripe.find((c) => c.path === 'billing_portal/sessions');

beforeEach(() => {
  vi.stubEnv('WEB_APP_CHECKOUT', '1');
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH', 'price_w_m');
  vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG', 'bpc_base');
  vi.stubEnv('WEB_RETURN_ORIGIN', '');
  h.stripe = []; h.real = {}; h.expired = [];
  (globalThis as any).__ents = [];
});
afterEach(() => { vi.unstubAllEnvs(); for (const k of ['__ents', '__subs', '__cs']) (globalThis as any)[k] = undefined; });

describe('returnOriginFor', () => {
  it('off: always APP_ORIGIN(), whatever the Origin', () => {
    expect(returnOriginFor({ headers: { origin: 'https://www.aibarber.org' } }, {})).toBe('https://www.primebarber.org');
    expect(returnOriginFor({ headers: { origin: 'https://www.aibarber.org' } }, { WEB_RETURN_ORIGIN: 'true' })).toBe('https://www.primebarber.org');
  });
  it('on: an allowed web-app Origin is used; a foreign, missing or odd one falls back to APP_ORIGIN()', () => {
    const on = { WEB_RETURN_ORIGIN: '1' };
    expect(returnOriginFor({ headers: { origin: 'https://www.aibarber.org' } }, on)).toBe('https://www.aibarber.org');
    expect(returnOriginFor({ headers: { origin: ['https://prime-barber-app.vercel.app'] } }, on)).toBe('https://prime-barber-app.vercel.app');
    expect(returnOriginFor({ headers: { origin: 'https://evil.example' } }, on)).toBe('https://www.primebarber.org');
    expect(returnOriginFor({ headers: { origin: 'https://www.aibarber.org/' } }, on)).toBe('https://www.primebarber.org');
    expect(returnOriginFor({ headers: {} }, on)).toBe('https://www.primebarber.org');
    expect(returnOriginFor(undefined, on)).toBe('https://www.primebarber.org');
  });
});

describe('POST /api/web-app/checkout return addresses', () => {
  it('off: success and cancel go to APP_ORIGIN() even from www.aibarber.org, with today\'s key', async () => {
    const r = await call(checkout, 'https://www.aibarber.org');
    expect(r.code).toBe(200);
    const c = created()[0];
    expect(c.body.success_url).toBe('https://www.primebarber.org/app/edit?paid=1');
    expect(c.body.cancel_url).toBe('https://www.primebarber.org/app/edit?paid=0');
    expect(c.opts.idempotencyKey).toMatch(/^aibarber-app:cs:u1:website:month:base:p[0-9a-f]{8}:\d+:[0-9a-f]{8}$/);
  });

  it('on: a customer on www.aibarber.org/app comes back to www.aibarber.org/app (where they are signed in)', async () => {
    vi.stubEnv('WEB_RETURN_ORIGIN', '1');
    const r = await call(checkout, 'https://www.aibarber.org');
    expect(r.code).toBe(200);
    const c = created()[0];
    expect(c.body.success_url).toBe('https://www.aibarber.org/app/edit?paid=1');
    expect(c.body.cancel_url).toBe('https://www.aibarber.org/app/edit?paid=0');
    // Another host than the default names its own idempotency key (a changed success_url under one key is refused by Stripe).
    expect(c.opts.idempotencyKey).toMatch(/:o[0-9a-f]{6}$/);
  });

  it('on: the default host keeps today\'s addresses and key; a foreign Origin is never used', async () => {
    vi.stubEnv('WEB_RETURN_ORIGIN', '1');
    await call(checkout, 'https://www.primebarber.org');
    await call(checkout, 'https://evil.example');
    for (const c of created()) {
      expect(c.body.success_url).toBe('https://www.primebarber.org/app/edit?paid=1');
      expect(c.opts.idempotencyKey).toMatch(/^aibarber-app:cs:u1:website:month:base:p[0-9a-f]{8}:\d+:[0-9a-f]{8}$/);
    }
  });
});

describe('POST /api/web-app/checkout: the open page of a declined first card', () => {
  const declinedWithOpenPage = (successUrl: string) => {
    (globalThis as any).__subs = [{ id: 'sub_1', status: 'incomplete', created: Math.floor(Date.now() / 1000) - 60, metadata: { app: 'aibarber-app' }, latest_invoice: { id: 'in_1', payment_intent: { id: 'pi_1', status: 'requires_payment_method' } } }];
    (globalThis as any).__cs = 'cs_open';
    h.real.cs_open = { id: 'cs_open', status: 'open', url: 'https://checkout.stripe.com/cs_open', mode: 'subscription', success_url: successUrl, expires_at: Math.floor(Date.now() / 1000) + 1800, metadata: { app: 'aibarber-app', user_id: 'u1', tier: 'website', interval: 'month', price_id: 'price_w_m' } };
  };

  it('off: reused whatever host it returns to (today)', async () => {
    declinedWithOpenPage('https://www.primebarber.org/app/edit?paid=1');
    const r = await call(checkout, 'https://www.aibarber.org');
    expect(r.body).toEqual({ url: 'https://checkout.stripe.com/cs_open' });
    expect(created()).toHaveLength(0);
  });

  it('on: reused only when it returns to the caller\'s host; otherwise closed and a new page made for this host', async () => {
    vi.stubEnv('WEB_RETURN_ORIGIN', '1');
    declinedWithOpenPage('https://www.aibarber.org/app/edit?paid=1');
    expect((await call(checkout, 'https://www.aibarber.org')).body).toEqual({ url: 'https://checkout.stripe.com/cs_open' });
    expect(created()).toHaveLength(0);

    h.stripe = [];
    declinedWithOpenPage('https://www.primebarber.org/app/edit?paid=1');
    const r = await call(checkout, 'https://www.aibarber.org');
    expect(r.code).toBe(200);
    expect(r.body.url).not.toBe('https://checkout.stripe.com/cs_open');
    expect(h.expired).toContain('checkout/sessions/cs_open/expire');
    expect(created()[0].body.success_url).toBe('https://www.aibarber.org/app/edit?paid=1');
  });
});

describe('POST /api/web-app/portal return address', () => {
  beforeEach(() => { (globalThis as any).__ents = [{ stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1', status: 'active' }]; });

  it('off: APP_ORIGIN()/app/edit even from www.aibarber.org', async () => {
    const r = await call(portal, 'https://www.aibarber.org');
    expect(r.code).toBe(200);
    expect(portalCall().body.return_url).toBe('https://www.primebarber.org/app/edit');
  });

  it('on: the caller\'s own web-app host; a foreign Origin falls back to APP_ORIGIN()', async () => {
    vi.stubEnv('WEB_RETURN_ORIGIN', '1');
    expect((await call(portal, 'https://www.aibarber.org')).code).toBe(200);
    expect(portalCall().body.return_url).toBe('https://www.aibarber.org/app/edit');
    h.stripe = [];
    expect((await call(portal, 'https://evil.example')).code).toBe(200);
    expect(portalCall().body.return_url).toBe('https://www.primebarber.org/app/edit');
  });
});
