import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ subPrice: 'price_base', subFail: false, stripe: [] as any[], group: null as string | null, groupErr: null as any, ents: [] as any[] }));

vi.mock('../../lib/webApp/webAppServer.js', () => ({
  APP_ORIGIN: () => 'https://app.test',
  webAppCors: () => false,
  webAppCheckoutOn: () => true,
  callerFrom: async () => ({ id: 'u1', email: 'o@example.com' }),
  stripeCall: async (path: string, body: any) => { h.stripe.push({ path, body }); if (path.startsWith('subscriptions/')) { if (h.subFail) throw new Error('stripe 500'); } if (path.startsWith('subscriptions/')) return { id: 'sub_1', items: { data: [{ price: { id: h.subPrice } }] } }; return { url: 'https://portal.test/x', id: 'in_1', hosted_invoice_url: null }; },
  sbRest: async (path: string) => {
    if (path.startsWith('web_app_price_groups')) { if (h.groupErr) throw h.groupErr; return h.group ? [{ price_group: h.group }] : []; }
    if (path.startsWith('web_app_entitlements')) return h.ents;
    return [];
  },
}));

import portal from '../../api/web-app/portal.js';
import { updateUrlFor } from '../../lib/webApp/dunning.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const callPortal = async () => { const r = res(); await portal({ method: 'POST', headers: { authorization: 'Bearer t' } }, r); return r; };
const sessionCall = () => h.stripe.find((c) => c.path === 'billing_portal/sessions');

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
  vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG', 'bpc_base');
  vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG_G10', 'bpc_g10');
  vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG_G20', 'bpc_g20');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH', 'price_base');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_G10_WEBSITE_MONTH', 'price_g10');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_G20_WEBSITE_MONTH', 'price_g20');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_LEGACY_WEBSITE_MONTH', 'price_legacy');
  vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG_LEGACY', 'bpc_legacy');
  h.stripe = []; h.group = null; h.groupErr = null; h.subFail = false; h.subPrice = 'price_base'; h.ents = [{ stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1', status: 'active' }];
});

describe('portal: configuration per price group', () => {
  const PAYERS: Array<[string, string, string]> = [['base', 'price_base', 'bpc_base'], ['legacy', 'price_legacy', 'bpc_legacy'], ['g10', 'price_g10', 'bpc_g10'], ['g20', 'price_g20', 'bpc_g20']];
  it('each payer gets the configuration of the price they are on, whatever group is stored for the account', async () => {
    for (const [, price, cfg] of PAYERS) for (const stored of [null, 'base', 'g10', 'g20', 'free']) {
      h.stripe = []; h.subPrice = price; h.group = stored;
      const r = await callPortal();
      expect(r.code).toBe(200); expect(sessionCall().body.configuration).toBe(cfg);
    }
  });
  it('Stripe subscription lookup fails: the group stored with the paid row; none stored = a payer from before the price change = legacy, never the new prices', async () => {
    h.subFail = true;
    for (const [g, , cfg] of PAYERS) {
      h.stripe = []; h.ents = [{ ...h.ents[0], price_group: g }];
      expect((await callPortal()).code).toBe(200); expect(sessionCall().body.configuration).toBe(cfg);
    }
    h.stripe = []; h.ents = [{ ...h.ents[0], price_group: null }];
    expect((await callPortal()).code).toBe(200); expect(sessionCall().body.configuration).toBe('bpc_legacy');
  });
  it('unrecognised price: the same rule', async () => {
    h.subPrice = 'price_unknown';
    expect((await callPortal()).code).toBe(200); expect(sessionCall().body.configuration).toBe('bpc_legacy');
    h.stripe = []; h.ents = [{ ...h.ents[0], price_group: 'g10' }];
    expect((await callPortal()).code).toBe(200); expect(sessionCall().body.configuration).toBe('bpc_g10');
  });
  it('legacy, g10 or g20 with its configuration missing fails closed, never the base configuration', async () => {
    for (const [g, price] of PAYERS.slice(1)) {
      vi.stubEnv(`STRIPE_WEBAPP_PORTAL_CONFIG_${g.toUpperCase()}`, ''); h.stripe = []; h.subPrice = price;
      const r = await callPortal();
      expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'portal_not_configured' }); expect(sessionCall()).toBeUndefined();
    }
  });
  it('base with no configuration still fails closed as before', async () => {
    vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG', '');
    expect((await callPortal()).body).toEqual({ error: 'portal_not_configured' });
  });
  it('a payer\'s portal does not depend on the price-groups table', async () => {
    h.groupErr = Object.assign(new Error('supabase 500'), { status: 500 });
    expect((await callPortal()).code).toBe(200); expect(sessionCall().body.configuration).toBe('bpc_base');
  });
});

describe('dunning portal link: configuration follows the subscription price group', () => {
  const sub = (price: string) => ({ customer: 'cus_1', latest_invoice: 'in_1', items: { data: [{ price: { id: price } }] } });
  it('g10 price -> g10 configuration', async () => {
    await updateUrlFor(sub('price_g10'));
    expect(sessionCall().body.configuration).toBe('bpc_g10');
  });
  it('legacy price -> legacy configuration; an unrecognised price never gets the new base prices', async () => {
    await updateUrlFor(sub('price_legacy')); expect(sessionCall().body.configuration).toBe('bpc_legacy');
    h.stripe = []; await updateUrlFor(sub('price_unknown')); expect(sessionCall().body.configuration).toBe('bpc_legacy');
    h.stripe = []; vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG_LEGACY', '');
    expect(await updateUrlFor(sub('price_legacy'))).toBeNull(); expect(sessionCall()).toBeUndefined();
  });
  it('g10 price with its configuration missing -> no link, no session, never base', async () => {
    vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG_G10', '');
    expect(await updateUrlFor(sub('price_g10'))).toBeNull();
    expect(sessionCall()).toBeUndefined();
  });
  it('base price -> base configuration; with none set the default portal is still used', async () => {
    await updateUrlFor(sub('price_base'));
    expect(sessionCall().body.configuration).toBe('bpc_base');
    h.stripe = []; vi.stubEnv('STRIPE_WEBAPP_PORTAL_CONFIG', '');
    await updateUrlFor(sub('price_base'));
    expect(sessionCall().body).toEqual({ customer: 'cus_1' });
  });
});
