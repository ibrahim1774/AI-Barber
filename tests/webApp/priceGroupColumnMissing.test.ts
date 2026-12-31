// A database without web_app_entitlements.price_group (migration 034 not applied): /me, the portal and the webhook still work.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ missing: true, other: null as any, rest: [] as any[], stripe: [] as any[], row: {} as any }));
const colErr = (code: string) => Object.assign(new Error('supabase 400'), { status: 400, code, pgDetails: code === '42703' ? 'column web_app_entitlements.price_group does not exist' : "Could not find the 'price_group' column of 'web_app_entitlements' in the schema cache" });
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<any>()),
  APP_ORIGIN: () => 'https://app.test', webAppCors: () => false, webAppCheckoutOn: () => true, webAppEntitlementsOn: () => true,
  callerFrom: async () => ({ id: 'u1', email: 'o@example.com' }),
  stripeCall: async (path: string, body: any) => { h.stripe.push({ path, body }); return path.startsWith('subscriptions/') ? { id: 'sub_1', items: { data: [{ price: { id: 'price_old' } }] } } : { url: 'https://portal.test' }; },
  sbRest: async (path: string, init: any = {}) => {
    h.rest.push({ path, ...init });
    if (!path.startsWith('web_app_entitlements')) return [];
    if (h.other) throw h.other;
    if (init.method === 'POST') { if (h.missing && 'price_group' in init.body) throw colErr('PGRST204'); return null; }
    if (h.missing && path.includes('price_group')) throw colErr('42703');
    return [h.row];
  },
}));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => null }));
import me from '../../api/web-app/me.js';
import portal from '../../api/web-app/portal.js';
import { upsertEntitlement } from '../../lib/webApp/entitlementRows.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const run = async (fn: any, method: string) => { const r = res(); await fn({ method, headers: { authorization: 'Bearer t' }, body: {} }, r); return r; };
const ents = () => h.rest.filter((c) => c.path.startsWith('web_app_entitlements'));

beforeEach(() => {
  Object.assign(h, { missing: true, other: null, rest: [], stripe: [], row: { stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', tier: 'website', billing_interval: 'month', status: 'active', created_at: '2026-10-01' } });
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('STRIPE_WEBAPP_PRICE_LEGACY_WEBSITE_MONTH', 'price_old');
  vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG', 'bpc_base'); vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG_LEGACY', 'bpc_legacy');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('web_app_entitlements.price_group missing', () => {
  it('/me still answers the paid plan', async () => {
    const r = await run(me, 'GET');
    expect(r.code).toBe(200); expect(r.body).toMatchObject({ entitled: true, plan: 'paid', tier: 'website', subscriptionId: 'sub_1' });
    expect(ents()).toHaveLength(2);
  });
  it('the portal still opens, with the configuration of the price in Stripe', async () => {
    expect((await run(portal, 'POST')).code).toBe(200);
    expect(h.stripe.find((c) => c.path === 'billing_portal/sessions').body.configuration).toBe('bpc_legacy');
  });
  it('a paid plan is still stored, without the column', async () => {
    await upsertEntitlement({ stripe_subscription_id: 'sub_1', status: 'active', price_group: 'base' });
    expect(ents().map((c) => c.body)).toEqual([{ stripe_subscription_id: 'sub_1', status: 'active', price_group: 'base' }, { stripe_subscription_id: 'sub_1', status: 'active' }]);
  });
  it('column present: one read, one write, group kept', async () => {
    h.missing = false; h.row.price_group = 'base';
    expect((await run(me, 'GET')).body.priceGroup).toBe('base'); expect(ents()).toHaveLength(1);
    await upsertEntitlement({ stripe_subscription_id: 'sub_1', price_group: 'base' }); expect(ents()).toHaveLength(2);
  });
  it('any other database error is not retried or hidden', async () => {
    h.other = Object.assign(new Error('supabase 500'), { status: 500 });
    await expect(upsertEntitlement({ price_group: 'base' })).rejects.toThrow('supabase 500'); expect(ents()).toHaveLength(1);
    h.rest = []; expect((await run(me, 'GET')).code).toBeGreaterThanOrEqual(500); expect(ents()).toHaveLength(1);
  });
});
