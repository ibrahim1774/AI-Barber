// H71 review round 1: the live wiring of the RECOVER_SITE_V2 email gate in api/recover-site.ts (its default
// handler builds userOf from lib/deployAuth.ts liveDeployAuthDeps(), i.e. Supabase auth.getUser(token)). The
// other V2 tests inject a fake userOf; these go through the real one with @supabase/supabase-js mocked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getUser, rowRead, fromCalls } = vi.hoisted(() => ({ getUser: vi.fn(), rowRead: vi.fn(), fromCalls: [] as string[][] }));
// H71 follow-up: the live sites row read is from('sites').select('user_id').eq('id', <id>).maybeSingle().
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser },
    from: (table: string) => ({
      select: (cols: string) => ({
        eq: (col: string, val: string) => ({
          maybeSingle: () => { fromCalls.push([table, cols, col, val]); return rowRead(); },
        }),
      }),
    }),
  }),
}));

const store = new Map<string, string>();
vi.mock('@google-cloud/storage', () => ({
  Storage: class {
    bucket() {
      return {
        file: (name: string) => ({
          exists: async () => [store.has(name)],
          download: async () => [Buffer.from(store.get(name) ?? '')],
        }),
      };
    }
  },
}));

import handler from '../api/recover-site.js';

const EMAIL = 'jo@example.com';
const SITE_URL = 'https://fresh-cuts.vercel.app';
const session = {
  id: 'cs_test_legacy1', payment_status: 'paid', status: 'complete', mode: 'subscription', created: 200,
  client_reference_id: 'fresh-cuts', amount_total: 900, currency: 'usd',
  metadata: { app: 'aibarber', siteId: 'fresh-cuts', plan: 'monthly' },
  customer_details: { email: EMAIL, name: 'Jo Barber', address: { postal_code: '11101' } },
};
const pending = {
  siteId: 'fresh-cuts', deployedUrl: SITE_URL, imageUrlMap: { hero: 'https://img/hero.png' },
  siteData: { shopName: 'Fresh Cuts', area: 'Queens', phone: '555-0100', hero: {}, about: {}, gallery: [], craftImages: [], staff: [] },
};

const stripeCalls: string[] = [];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fetchMock = vi.fn(async (input: any) => {
  const url = String(input);
  if (url.startsWith('https://api.stripe.com/')) {
    stripeCalls.push(url);
    if (url.includes('/v1/checkout/sessions?customer_details')) return json(200, { data: [session] });
    return json(200, { data: [] });
  }
  return url === SITE_URL ? new Response('<meta name="published-at" content="1">', { status: 200 }) : new Response('nope', { status: 404 });
});

function res() {
  const r: any = { statusCode: 0, body: undefined };
  r.setHeader = () => r;
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
const lookUp = async (token?: string) => {
  const r = res();
  await handler({ method: 'POST', body: { email: EMAIL }, headers: token ? { authorization: `Bearer ${token}` } : {} }, r);
  return r;
};
const authUser = (email: string | null, confirmed: boolean) =>
  ({ data: { user: { id: 'user-jo', email, email_confirmed_at: confirmed ? '2026-12-01T00:00:00Z' : null } }, error: null });
const authError = (status: number) => ({ data: { user: null }, error: Object.assign(new Error(`status ${status}`), { status }) });

beforeEach(() => {
  store.clear();
  store.set('pending-sites/fresh-cuts.json', JSON.stringify({ siteId: 'fresh-cuts', savedAt: 1, data: pending }));
  stripeCalls.length = 0;
  getUser.mockReset();
  rowRead.mockReset();
  fromCalls.length = 0;
  vi.stubGlobal('fetch', fetchMock);
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  process.env.GCS_BUCKET_NAME = 'b';
  process.env.GCS_CREDENTIALS = JSON.stringify({ project_id: 'p' });
  process.env.SUPABASE_URL = 'https://sb.example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test';
  process.env.RECOVER_SITE_V2 = '1';
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RECOVER_SITE_V2;
});

describe('api/recover-site live handler, RECOVER_SITE_V2=1: the token is checked with Supabase auth.getUser', () => {
  it('a valid token whose user has this email confirmed: 200, the live site and no checkout field', async () => {
    getUser.mockResolvedValue(authUser('Jo@Example.com', true));
    const r = await lookUp('good-jwt');
    expect(getUser).toHaveBeenCalledWith('good-jwt');
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ ok: true, deployedUrl: SITE_URL, signedIn: true, needsDeploy: false });
    expect(r.body).not.toHaveProperty('sessionId');
    expect(r.body).not.toHaveProperty('siteId');
  });

  it('an invalid or expired token (GoTrue 4xx): 401 sign-in-required, no Stripe call', async () => {
    getUser.mockResolvedValue(authError(401));
    const r = await lookUp('bad-jwt');
    expect(r).toMatchObject({ statusCode: 401, body: { ok: false, code: 'sign-in-required' } });
    getUser.mockResolvedValue(authError(403));
    expect(await lookUp('bad-jwt')).toMatchObject({ statusCode: 401, body: { code: 'sign-in-required' } });
    expect(stripeCalls).toEqual([]);
  });

  it('an auth outage (GoTrue 5xx or no status): 503 temporarily-unavailable, no Stripe call', async () => {
    getUser.mockResolvedValue(authError(500));
    expect(await lookUp('any-jwt')).toMatchObject({ statusCode: 503, body: { ok: false, code: 'temporarily-unavailable' } });
    getUser.mockRejectedValue(new Error('network down'));
    expect(await lookUp('any-jwt')).toMatchObject({ statusCode: 503, body: { code: 'temporarily-unavailable' } });
    expect(stripeCalls).toEqual([]);
  });

  it('a valid token whose email is not confirmed, or is another email: 403 email-mismatch, no Stripe call', async () => {
    getUser.mockResolvedValue(authUser(EMAIL, false));
    expect(await lookUp('unconfirmed-jwt')).toMatchObject({ statusCode: 403, body: { ok: false, code: 'email-mismatch' } });
    getUser.mockResolvedValue(authUser('someone@example.com', true));
    expect(await lookUp('other-jwt')).toMatchObject({ statusCode: 403, body: { code: 'email-mismatch' } });
    expect(stripeCalls).toEqual([]);
  });

  it('H71 follow-up: the copy\'s sites row id only for the account whose row it is (live read of sites.user_id)', async () => {
    const ROW = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
    store.set('pending-sites/fresh-cuts.json', JSON.stringify({ siteId: 'fresh-cuts', savedAt: 1, data: { ...pending, existingSiteId: ROW } }));
    getUser.mockResolvedValue(authUser(EMAIL, true)); // user-jo
    rowRead.mockResolvedValue({ data: { user_id: 'user-jo' }, error: null });
    const own = await lookUp('good-jwt');
    expect(own.statusCode).toBe(200);
    expect(own.body.siteInstance.id).toBe(ROW);
    expect(fromCalls).toEqual([['sites', 'user_id', 'id', ROW]]);
    rowRead.mockResolvedValue({ data: { user_id: 'someone-else' }, error: null });
    const other = await lookUp('good-jwt');
    expect(other.statusCode).toBe(200);
    expect(other.body.siteInstance.id).not.toBe(ROW);
    rowRead.mockResolvedValue({ data: null, error: null });
    expect((await lookUp('good-jwt')).body.siteInstance.id).not.toBe(ROW);
    rowRead.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    expect(await lookUp('good-jwt')).toMatchObject({ statusCode: 503, body: { ok: false, code: 'temporarily-unavailable' } });
  });

  it('no token: 401 without asking Supabase', async () => {
    expect(await lookUp()).toMatchObject({ statusCode: 401, body: { code: 'sign-in-required' } });
    expect(getUser).not.toHaveBeenCalled();
  });
});
