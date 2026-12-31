import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const stripe = vi.hoisted(() => ({ calls: [] as any[], handler: null as any }));
const sb = vi.hoisted(() => ({ calls: [] as any[], customers: [] as any[], ents: [] as any[] }));
const guard = vi.hoisted(() => ({ state: null as any, err: null as any }));

vi.mock('../../lib/webApp/webAppServer.js', () => ({
  APP_ORIGIN: () => 'https://app.test',
  webAppCors: () => false,
  webAppCheckoutOn: () => process.env.WEB_APP_CHECKOUT === '1',
  callerFrom: async () => ({ id: 'u1', email: 'owner@example.com' }),
  stripeCall: async (path: string, body: any, method = 'POST', opts: any = {}) => { stripe.calls.push({ path, body, method, opts }); return stripe.handler(path, body, method, opts); },
  sbRest: async (path: string, init: any = {}) => {
    sb.calls.push({ path, ...init });
    if (path.startsWith('web_app_entitlements')) return sb.ents;
    if (path.startsWith('web_app_customers') && (globalThis as any).__failCustomers) throw new Error('supabase 404');
    if (path.startsWith('web_app_customers') && (init.method ?? 'GET') === 'GET') return sb.customers.slice(0, 1);
    if (path.startsWith('web_app_customers') && init.method === 'DELETE') { if ((globalThis as any).__failCustomerDelete) throw new Error('supabase 503'); sb.customers = []; return null; }
    if (path.startsWith('web_app_customers')) { if (!sb.customers.length) sb.customers.push(init.body); return null; }
    if (path.startsWith('web_app_checkout_sessions')) { if ((globalThis as any).__csFail) throw new Error('relation does not exist'); if ((init.method ?? 'GET') === 'GET') return (globalThis as any).__cs ? [{ stripe_session_id: (globalThis as any).__cs }] : []; (globalThis as any).__csSaved = init.body; return null; }
    if (path.startsWith('web_app_drafts')) return (globalThis as any).__shop === undefined ? [] : [{ shop: (globalThis as any).__shop }];
    if (path.startsWith('web_app_price_groups')) {
      const g = globalThis as any;
      if (g.__pgFail) throw Object.assign(new Error('supabase 500'), { status: g.__pgFail });
      if ((init.method ?? 'GET') === 'GET') return g.__pg ? [{ price_group: g.__pg }] : [];
      g.__pg ??= init.body.price_group; g.__pgWrites = (g.__pgWrites ?? 0) + 1; return null;
    }
    if (path.startsWith('site_owners')) return [];
    if (path.startsWith('web_app_publish_intents') && init.method === 'PATCH') return [{ id: 'int1' }];
    return [];
  },
}));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({
  appStoreStateOf: async () => { if (guard.err) throw guard.err; return guard.state; },
}));

vi.mock('../../lib/webApp/reliability.js', async (orig) => {
  const a: any = await orig();
  return { ...a, planIntent: async (...x: any[]) => { if ((globalThis as any).__planErr) throw (globalThis as any).__planErr; return (globalThis as any).__plan ? { id: 'int1' } : a.planIntent(...x); }, submitIntent: async (...x: any[]) => ((globalThis as any).__plan ? { id: 'int1' } : a.submitIntent(...x)) };
});

import handler from '../../api/web-app/checkout.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const req = (body: any = { tier: 'website', interval: 'month' }) => ({ method: 'POST', headers: { authorization: 'Bearer t' }, body });
const run = async (b?: any) => { const r = res(); await handler(req(b), r); return r; };

let subs: any[]; let open: any[]; let real: Record<string, any>; let nextId: string[];
beforeEach(() => {
  vi.stubEnv('WEB_APP_CHECKOUT', '1');
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH', 'price_w_m');
  stripe.calls = []; sb.calls = []; sb.customers = [{ stripe_customer_id: 'cus_stored' }]; sb.ents = []; guard.state = null; guard.err = null;
  (globalThis as any).__pg = undefined; (globalThis as any).__pgFail = undefined; (globalThis as any).__pgWrites = 0;
  subs = []; open = []; real = {}; nextId = ['cs_new'];
  const keyed = new Map<string, any>();
  stripe.handler = (path: string, body: any, method: string, opts: any) => {
    if (path === 'customers') { const k = opts.idempotencyKey; if (!keyed.has(k)) keyed.set(k, { id: `cus_${keyed.size + 1}` }); return keyed.get(k); }
    if (path.startsWith('subscriptions?')) return { data: subs };
    if (path.startsWith('subscriptions/') && (globalThis as any).__subFail) throw new Error('stripe 500');
    if (path.startsWith('subscriptions/')) { const id = decodeURIComponent(path.split('?')[0].split('/')[1]); const f = subs.find((x) => x.id === id); if (!f) throw new Error('no sub'); return f; }
    if (path.startsWith('checkout/sessions?')) return { data: open };
    // Stripe replays the FIRST response for a repeated key: the create response always says 'open'. Real state is only visible via GET.
    if (path === 'checkout/sessions') { const id = nextId.shift() ?? `cs_${Math.random()}`; real[id] ??= { id, status: 'open', url: `https://stripe.test/${id}` }; return { id, status: 'open', url: `https://stripe.test/${id}` }; }
    if (path.startsWith('checkout/sessions/') && method === 'GET') return real[path.split('/')[2]];
    if (path.endsWith('/expire')) return {};
    throw new Error(`unexpected ${path}`);
  };
});
afterEach(() => { vi.unstubAllEnvs(); (globalThis as any).__shop = undefined; (globalThis as any).__cs = undefined; (globalThis as any).__csFail = false; (globalThis as any).__csSaved = undefined; (globalThis as any).__subFail = false; (globalThis as any).__plan = false; });


const created = () => stripe.calls.filter((c) => c.path === 'checkout/sessions' && c.method === 'POST');

const embeddedOn = (pk = 'pk_test_abc') => { vi.stubEnv('WEB_EMBEDDED_CHECKOUT', '1'); vi.stubEnv('STRIPE_WEBAPP_PUBLISHABLE_KEY', pk); };
const emb = { tier: 'website', interval: 'month', embedded: true };
const mkEmbedded = (id: string, over: any = {}) => ({ id, status: 'open', ui_mode: 'embedded', client_secret: `cs_test_secret_${id}`, ...over });
// Make the fake Stripe hand out embedded sessions when the create body asks for ui_mode=embedded.
const embeddedStripe = (opts: { noSecretOnGet?: boolean; wrongUi?: boolean } = {}) => {
  const h = stripe.handler;
  stripe.handler = (path: string, body: any, method: string, o: any) => {
    if (path === 'checkout/sessions' && method === 'POST' && body?.ui_mode === 'embedded') {
      const id = nextId.shift() ?? `cs_${Math.random()}`;
      real[id] ??= opts.wrongUi ? { id, status: 'open', url: `https://stripe.test/${id}` }
        : { id, status: 'open', ui_mode: 'embedded', ...(opts.noSecretOnGet ? {} : { client_secret: `cs_test_secret_${id}` }), return_url: body.return_url };
      return { id, status: 'open', ui_mode: 'embedded', client_secret: `cs_test_secret_${id}` };
    }
    return h(path, body, method, o);
  };
};

describe('embedded checkout (WEB_EMBEDDED_CHECKOUT)', () => {
  it('1: switch off + embedded:true -> hosted { url }, success/cancel urls, no ui_mode, key unchanged', async () => {
    vi.stubEnv('STRIPE_WEBAPP_PUBLISHABLE_KEY', 'pk_test_abc');
    const r = await run(emb);
    expect(r.code).toBe(200); expect(r.body).toEqual({ url: 'https://stripe.test/cs_new' });
    const c = created()[0];
    expect(c.body.success_url).toBe('https://app.test/app/edit?paid=1'); expect(c.body.cancel_url).toBe('https://app.test/app/edit?paid=0');
    expect(c.body.ui_mode).toBeUndefined(); expect(c.body.return_url).toBeUndefined(); expect(c.body.redirect_on_completion).toBeUndefined();
    expect(c.opts.idempotencyKey).toMatch(/^aibarber-app:cs:u1:website:month:base:p[0-9a-f]{8}:\d+:[0-9a-f]{8}$/);
  });

  it('2: switch on, no embedded flag -> same as today', async () => {
    embeddedOn();
    for (const b of [{ tier: 'website', interval: 'month' }, { tier: 'website', interval: 'month', embedded: 'true' }, { tier: 'website', interval: 'month', embedded: false }]) {
      stripe.calls = []; nextId = ['cs_new']; real = {};
      const r = await run(b);
      expect(r.body).toEqual({ url: 'https://stripe.test/cs_new' });
      const c = created()[0];
      expect(c.body.ui_mode).toBeUndefined(); expect(c.body.success_url).toBeDefined();
      expect(c.opts.idempotencyKey).toMatch(/^aibarber-app:cs:u1:website:month:base:p[0-9a-f]{8}:\d+:[0-9a-f]{8}$/);
    }
  });

  it('3: on + embedded -> { clientSecret, publishableKey }, embedded body, key ends :e, metadata and PMC unchanged', async () => {
    embeddedOn(); vi.stubEnv('STRIPE_NEW_CHECKOUT_PMC', 'pmc_newsignups'); embeddedStripe();
    const r = await run(emb);
    expect(r.code).toBe(200);
    expect(r.body).toEqual({ clientSecret: 'cs_test_secret_cs_new', publishableKey: 'pk_test_abc' });
    expect(r.body.url).toBeUndefined();
    const c = created()[0];
    expect(c.body.ui_mode).toBe('embedded'); expect(c.body.return_url).toBe('https://app.test/app/edit?paid=1'); expect(c.body.redirect_on_completion).toBe('always');
    expect(c.body.success_url).toBeUndefined(); expect(c.body.cancel_url).toBeUndefined();
    expect(c.body.payment_method_configuration).toBe('pmc_newsignups');
    expect(c.body['metadata[user_id]']).toBe('u1'); expect(c.body['metadata[app]']).toBe('aibarber-app'); expect(c.body['subscription_data[metadata][interval]']).toBe('month');
    expect(c.body.client_reference_id).toBe('u1'); expect(c.body['line_items[0][price]']).toBe('price_w_m');
    expect(c.opts.idempotencyKey).toMatch(/^aibarber-app:cs:u1:website:month:base:p[0-9a-f]{8}:\d+:[0-9a-f]{8}:e$/);
  });

  it('4: on but the publishable key is missing / malformed / the wrong mode -> hosted { url }, and the key value is never logged', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const pk of ['', '   ', 'sk_test_oops', 'nonsense', 'pk_live_zzz']) {
      stripe.calls = []; nextId = ['cs_new']; real = {};
      embeddedOn(pk);
      const r = await run(emb);
      expect(r.body).toEqual({ url: 'https://stripe.test/cs_new' });
      expect(created()[0].body.ui_mode).toBeUndefined();
    }
    expect(log.mock.calls.some((c) => c.join(' ').includes('STRIPE_WEBAPP_PUBLISHABLE_KEY'))).toBe(true);
    expect(log.mock.calls.some((c) => /pk_live_zzz|sk_test_oops|nonsense/.test(c.join(' ')))).toBe(false);
    log.mockRestore();
  });

  it('4b: a key with surrounding spaces is trimmed', async () => {
    embeddedOn('  pk_test_abc \n'); embeddedStripe();
    expect((await run(emb)).body.publishableKey).toBe('pk_test_abc');
  });

  describe('5: reuse after a decline never crosses modes', () => {
    const declinedSubs = () => [{ id: 'sub_1', status: 'incomplete', created: Math.floor(Date.now() / 1000) - 60, metadata: { app: 'aibarber-app' }, latest_invoice: { id: 'in_1', payment_intent: { id: 'pi_1', status: 'requires_payment_method' } } }];
    const stored = (over: any) => { (globalThis as any).__cs = 'cs_open'; real.cs_open = { id: 'cs_open', status: 'open', mode: 'subscription', expires_at: Math.floor(Date.now() / 1000) + 1800, metadata: { app: 'aibarber-app', user_id: 'u1', tier: 'website', interval: 'month', price_id: 'price_w_m' }, ...over }; };
    it('an open embedded session is reused for an embedded request (clientSecret returned, none created)', async () => {
      embeddedOn(); embeddedStripe(); subs = declinedSubs();
      stored({ ui_mode: 'embedded', client_secret: 'cs_test_secret_open' });
      const r = await run(emb);
      expect(r.body).toEqual({ clientSecret: 'cs_test_secret_open', publishableKey: 'pk_test_abc' });
      expect(created()).toHaveLength(0);
    });
    it('an open hosted session is NOT reused for an embedded request: old one expired, a new embedded one created', async () => {
      embeddedOn(); embeddedStripe(); subs = declinedSubs();
      stored({ url: 'https://stripe.test/cs_open' });
      const r = await run(emb);
      expect(r.body.clientSecret).toBeDefined(); expect(r.body.url).toBeUndefined();
      expect(created()).toHaveLength(1);
      expect(stripe.calls.some((c) => c.path === 'checkout/sessions/cs_open/expire')).toBe(true);
    });
    it('an open embedded session is NOT reused for a hosted request: old expired, a new hosted one created', async () => {
      embeddedOn(); subs = declinedSubs();
      stored({ ui_mode: 'embedded', client_secret: 'cs_test_secret_open' });
      const r = await run({ tier: 'website', interval: 'month' });
      expect(r.body).toEqual({ url: 'https://stripe.test/cs_new' });
      expect(created()).toHaveLength(1);
      expect(stripe.calls.some((c) => c.path === 'checkout/sessions/cs_open/expire')).toBe(true);
    });
    it('a hosted session with url is still reused for a hosted request (switch on, ui_mode absent or hosted)', async () => {
      embeddedOn(); subs = declinedSubs();
      stored({ ui_mode: 'hosted', url: 'https://stripe.test/cs_open' });
      expect((await run({ tier: 'website', interval: 'month' })).body).toEqual({ url: 'https://stripe.test/cs_open' });
      expect(created()).toHaveLength(0);
    });
  });

  it('6: WEB_RETURN_ORIGIN on: an embedded session whose return_url differs is not reused; a matching one is', async () => {
    embeddedOn(); embeddedStripe(); vi.stubEnv('WEB_RETURN_ORIGIN', '1');
    subs = [{ id: 'sub_1', status: 'incomplete', created: Math.floor(Date.now() / 1000) - 60, metadata: { app: 'aibarber-app' }, latest_invoice: { id: 'in_1', payment_intent: { id: 'pi_1', status: 'requires_payment_method' } } }];
    (globalThis as any).__cs = 'cs_open';
    const mk = (return_url: string) => { real.cs_open = { id: 'cs_open', status: 'open', ui_mode: 'embedded', client_secret: 'cs_test_secret_open', return_url, mode: 'subscription', expires_at: Math.floor(Date.now() / 1000) + 1800, metadata: { app: 'aibarber-app', user_id: 'u1', tier: 'website', interval: 'month', price_id: 'price_w_m' } }; };
    mk('https://other.test/app/edit?paid=1');
    expect((await run(emb)).body.clientSecret).toBe('cs_test_secret_cs_new');
    expect(created()).toHaveLength(1);
    stripe.calls = []; nextId = ['cs_new2']; mk('https://app.test/app/edit?paid=1');
    expect((await run(emb)).body.clientSecret).toBe('cs_test_secret_open');
    expect(created()).toHaveLength(0);
  });

  it('7: a created session of the wrong ui_mode, or without a client_secret -> 409 payment_processing', async () => {
    embeddedOn(); embeddedStripe({ wrongUi: true });
    let r = await run(emb);
    expect(r.code).toBe(409); expect(r.body.error).toBe('payment_processing');
    real = {}; nextId = ['cs_new']; stripe.handler = stripe.handler; embeddedStripe({ noSecretOnGet: true });
    // the create response in this fake carries no secret either
    const h = stripe.handler;
    stripe.handler = (p: string, b: any, m: string, o: any) => { const x = h(p, b, m, o); return p === 'checkout/sessions' && m === 'POST' ? { ...x, client_secret: undefined } : x; };
    r = await run(emb);
    expect(r.code).toBe(409); expect(r.body.error).toBe('payment_processing');
  });

  it('8: hosted fallback after an embedded request in the same window uses a different key', async () => {
    embeddedOn(); embeddedStripe(); nextId = ['cs_e', 'cs_h'];
    const a = await run(emb);
    expect(a.body.clientSecret).toBeDefined();
    const b = await run({ tier: 'website', interval: 'month' });
    expect(b.body).toEqual({ url: 'https://stripe.test/cs_h' });
    const [k1, k2] = created().map((c) => c.opts.idempotencyKey);
    expect(k1).not.toBe(k2); expect(k1.endsWith(':e')).toBe(true); expect(k2.endsWith(':e')).toBe(false);
  });

  it('9: the GET without a client_secret falls back to the create response\'s', async () => {
    embeddedOn(); embeddedStripe({ noSecretOnGet: true });
    const r = await run(emb);
    expect(r.code).toBe(200);
    expect(r.body).toEqual({ clientSecret: 'cs_test_secret_cs_new', publishableKey: 'pk_test_abc' });
  });
});
