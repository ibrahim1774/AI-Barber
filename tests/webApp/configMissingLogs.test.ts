// H102: checkout's price_not_configured and the portal's portal_not_configured answers are logged, naming the setting and never a value.
// The answers themselves are unchanged.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ group: null as string | null, ents: [] as any[], stripe: [] as any[] }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  APP_ORIGIN: () => 'https://app.test',
  webAppCors: () => false,
  webAppCheckoutOn: () => true,
  callerFrom: async () => ({ id: 'u1', email: 'owner@example.com' }),
  stripeCall: async (path: string, body: any) => { h.stripe.push({ path, body }); return path.startsWith('subscriptions/') ? { id: 'sub_1', items: { data: [{ price: { id: 'price_base' } }] } } : { url: 'https://x.test', id: 'cs_1' }; },
  sbRest: async (path: string) => {
    if (path.startsWith('web_app_price_groups')) return h.group ? [{ price_group: h.group }] : [];
    if (path.startsWith('web_app_entitlements')) return h.ents;
    return [];
  },
}));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => null }));

import checkout from '../../api/web-app/checkout.js';
import portal from '../../api/web-app/portal.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const runCheckout = async (body: any = { tier: 'store', interval: 'year' }) => { const r = res(); await checkout({ method: 'POST', headers: { authorization: 'Bearer t' }, body }, r); return r; };
const runPortal = async () => { const r = res(); await portal({ method: 'POST', headers: { authorization: 'Bearer t' } }, r); return r; };

let err: ReturnType<typeof vi.spyOn>;
const logged = () => err.mock.calls.map((c) => c.map(String).join(' ')).join('\n');

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_KEYVALUE');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH', 'price_base');
  vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG', 'bpc_BASEVALUE');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_G10_STORE_YEAR', '');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_STORE_YEAR', '');
  h.group = null; h.ents = [{ stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1', status: 'active' }]; h.stripe = [];
  err = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); err.mockRestore(); });

describe('checkout: price_not_configured is logged', () => {
  it('base price setting missing: 500 price_not_configured (unchanged), the log names STRIPE_WEBAPP_PRICE_STORE_YEAR', async () => {
    h.ents = [];
    const r = await runCheckout();
    expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'price_not_configured' });
    expect(logged()).toContain('price_not_configured');
    expect(logged()).toContain('STRIPE_WEBAPP_PRICE_STORE_YEAR');
    expect(logged()).not.toContain('KEYVALUE');
  });
  it('a stored test group is priced at base, so its own missing setting is never the problem: the log names the base setting', async () => {
    h.ents = []; h.group = 'g10';
    const r = await runCheckout();
    expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'price_not_configured' });
    expect(logged()).toContain('STRIPE_WEBAPP_PRICE_STORE_YEAR'); expect(logged()).not.toContain('G10');
  });
  it('no usable Stripe key: 500 (unchanged), the log names STRIPE_WEBAPP_SECRET_KEY', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'not-a-key-VALUE');
    const r = await runCheckout();
    expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'price_not_configured' });
    expect(logged()).toContain('STRIPE_WEBAPP_SECRET_KEY');
    expect(logged()).not.toContain('not-a-key-VALUE');
  });
});

describe('portal: portal_not_configured is logged', () => {
  it('configuration setting missing: 500 portal_not_configured (unchanged), the log names STRIPE_WEBAPP_PORTAL_CONFIG', async () => {
    vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG', '');
    const r = await runPortal();
    expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'portal_not_configured' });
    expect(logged()).toContain('portal_not_configured');
    expect(logged()).toContain('STRIPE_WEBAPP_PORTAL_CONFIG');
    expect(h.stripe.some((c) => c.path === 'billing_portal/sessions')).toBe(false);
  });
  it('no usable Stripe key: 500 (unchanged), the log names STRIPE_WEBAPP_SECRET_KEY, never a value', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', '');
    const r = await runPortal();
    expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'portal_not_configured' });
    expect(logged()).toContain('STRIPE_WEBAPP_SECRET_KEY');
  });
  it('configured: a session opens and nothing is logged as missing', async () => {
    const r = await runPortal();
    expect(r.code).toBe(200);
    expect(logged()).not.toContain('not_configured');
    expect(logged()).not.toContain('BASEVALUE');
  });
});
