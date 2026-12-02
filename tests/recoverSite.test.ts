// api/recover-site (H71, 2026-12-01 review). With RECOVER_SITE_V2 off (unset) the route answers exactly as at
// b2692669: these pins were recorded on the untouched tree. With RECOVER_SITE_V2=1 an email lookup needs the
// signed-in account whose confirmed email is that email, and only site checkouts (metadata.app 'aibarber',
// subscription mode, naming a real site) are ever used.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const gcsCalls: string[] = [];
vi.mock('@google-cloud/storage', () => ({
  Storage: class {
    bucket() {
      return {
        file: (name: string) => ({
          exists: async () => { gcsCalls.push(`exists ${name}`); return [store.has(name)]; },
          download: async () => { gcsCalls.push(`download ${name}`); return [Buffer.from(store.get(name) ?? '')]; },
        }),
      };
    }
  },
}));

import handler from '../api/recover-site.js';

const U = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
const EMAIL = 'jo@example.com';

const legacy = (extra: any = {}) => ({
  id: 'cs_test_legacy1', object: 'checkout.session', payment_status: 'paid', status: 'complete', mode: 'subscription', created: 200,
  client_reference_id: 'fresh-cuts', amount_total: 900, currency: 'usd',
  metadata: { app: 'aibarber', siteId: 'fresh-cuts', plan: 'monthly', type: 'site_hosting' },
  customer_details: { email: EMAIL, name: 'Jo Barber', phone: '+15550001111', address: { city: 'Queens', state: 'NY', postal_code: '11101', country: 'US' } },
  ...extra,
});
// The new web app's checkout (api/web-app/checkout.ts): client_reference_id is the ACCOUNT id.
const webApp = (extra: any = {}) => ({
  id: 'cs_test_webapp1', object: 'checkout.session', payment_status: 'paid', status: 'complete', mode: 'subscription', created: 300,
  client_reference_id: U, amount_total: 1999, currency: 'usd',
  metadata: { app: 'aibarber-app', user_id: U, site_slug: 'jos-cuts', tier: 'site', interval: 'month' },
  customer_details: { email: EMAIL, name: 'Jo Barber', address: { postal_code: '11101' } },
  ...extra,
});
// A funnel checkout (lib/checkoutGuard.ts FUNNEL_SITE_IDS): not a site's own checkout.
const funnel = (extra: any = {}) => ({
  id: 'cs_test_funnel1', object: 'checkout.session', payment_status: 'paid', status: 'complete', mode: 'subscription', created: 250,
  client_reference_id: 'custom-design-request', amount_total: 2900, currency: 'usd',
  metadata: { app: 'aibarber', siteId: 'custom-design-request', plan: 'custom', type: 'custom_design' },
  customer_details: { email: EMAIL, name: 'Jo Barber', address: { postal_code: '11101' } },
  ...extra,
});

const pendingCopy = (siteId: string, extra: any = {}) => ({
  siteId, existingSiteId: null, imageUrlMap: { hero: 'https://img/hero.png' },
  siteData: { shopName: 'Fresh Cuts', area: 'Queens', phone: '555-0100', hero: { title: 'Hi' }, about: { text: 'A' }, gallery: [], craftImages: [], staff: [] },
  ...extra,
});
const putBackup = (siteId: string, pending: any) => store.set(`pending-sites/${siteId}.json`, JSON.stringify({ siteId, savedAt: 1, data: pending }));

interface World { list: any[]; byId?: Record<string, any>; live?: Set<string> }
let world: World;
const stripeCalls: string[] = [];
const fetchMock = vi.fn(async (input: any) => {
  const url = String(input);
  if (url.startsWith('https://api.stripe.com/')) {
    stripeCalls.push(url);
    if (url.includes('/v1/checkout/sessions?customer_details')) return json(200, { data: world.list });
    if (url.includes('/v1/customers/search')) return json(200, { data: [] });
    const m = url.match(/\/v1\/checkout\/sessions\/([^?]+)$/);
    if (m) {
      const s = world.byId?.[decodeURIComponent(m[1])];
      return s ? json(200, s) : json(404, { error: { message: 'No such checkout.session' } });
    }
    return json(404, {});
  }
  // The deployed-site check.
  return world.live?.has(url) ? text(200, '<html><meta name="published-at" content="1"></html>') : text(404, 'not found');
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const text = (status: number, body: string) => new Response(body, { status });

function res() {
  const r: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
const call = async (body: any, headers: Record<string, string> = {}) => {
  const r = res();
  await handler({ method: 'POST', body, headers }, r);
  return r;
};

beforeEach(() => {
  store.clear();
  gcsCalls.length = 0;
  stripeCalls.length = 0;
  world = { list: [] };
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  process.env.GCS_BUCKET_NAME = 'b';
  process.env.GCS_CREDENTIALS = JSON.stringify({ project_id: 'p' });
  delete process.env.RECOVER_SITE_V2;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RECOVER_SITE_V2;
});

describe('api/recover-site with RECOVER_SITE_V2 off: as at b2692669 (pinned on the untouched tree)', () => {
  it('email, live site: the site instance, no session id, no pending copy', async () => {
    world = { list: [legacy()], live: new Set(['https://fresh-cuts.vercel.app']) };
    putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app' }));
    const r = await call({ email: EMAIL });
    expect(r.statusCode).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(['customerEmail', 'deployedUrl', 'needsDeploy', 'ok', 'pendingSite', 'plan', 'sessionId', 'shopName', 'siteId', 'siteInstance']);
    expect(r.body).toMatchObject({
      ok: true, siteId: 'fresh-cuts', deployedUrl: 'https://fresh-cuts.vercel.app', customerEmail: EMAIL, shopName: 'Fresh Cuts',
      needsDeploy: false, sessionId: null, plan: 'monthly', pendingSite: null,
      siteInstance: { id: 'fresh-cuts', deployedUrl: 'https://fresh-cuts.vercel.app', deploymentStatus: 'deployed', formInputs: { shopName: 'Fresh Cuts', area: 'Queens', phone: '555-0100' } },
    });
  });

  it('email, site never built: the session id and the pending copy (for the /recover replay)', async () => {
    world = { list: [legacy()] };
    const p = pendingCopy('fresh-cuts');
    putBackup('fresh-cuts', p);
    const r = await call({ email: EMAIL });
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ ok: true, siteId: 'fresh-cuts', deployedUrl: null, needsDeploy: true, sessionId: 'cs_test_legacy1', plan: 'monthly', pendingSite: p });
    expect(r.body.siteInstance).toMatchObject({ id: 'fresh-cuts', deploymentStatus: 'draft' });
  });

  it('email: the newest paid session of ANY app is used (a web-app checkout names the account id), and its missing backup 404 echoes that id', async () => {
    world = { list: [legacy(), webApp()] };
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    const r = await call({ email: EMAIL });
    expect(r.statusCode).toBe(404);
    expect(r.body).toEqual({
      ok: false, error: 'Pending-site backup not found on the server — site may need manual recovery',
      siteId: U, sessionCreated: 300, amountTotal: 19.99,
    });
  });

  it('email: no paid session → 404; neither field → 400', async () => {
    world = { list: [legacy({ payment_status: 'unpaid' })] };
    expect(await call({ email: EMAIL })).toMatchObject({ statusCode: 404, body: { ok: false, error: 'No paid Stripe sessions found for that email' } });
    expect(await call({})).toMatchObject({ statusCode: 400, body: { ok: false, error: 'Provide either email or sessionId' } });
  });

  it('session id: fetched by id (encoded); unknown id → 404', async () => {
    world = { list: [], byId: { cs_test_legacy1: legacy() } };
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    const r = await call({ sessionId: 'cs_test_legacy1' });
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ ok: true, siteId: 'fresh-cuts', needsDeploy: true, sessionId: 'cs_test_legacy1' });
    expect(stripeCalls).toEqual(['https://api.stripe.com/v1/checkout/sessions/cs_test_legacy1']);
    expect(await call({ sessionId: 'cs_test_nope' })).toMatchObject({ statusCode: 404, body: { ok: false, error: 'Stripe session not found' } });
  });

  it('session id of any app is accepted (a web-app session)', async () => {
    world = { list: [], byId: { cs_test_webapp1: webApp() } };
    putBackup(U, pendingCopy(U));
    const r = await call({ sessionId: 'cs_test_webapp1' });
    expect(r).toMatchObject({ statusCode: 200, body: { ok: true, siteId: U, sessionId: 'cs_test_webapp1', needsDeploy: true } });
  });
});
