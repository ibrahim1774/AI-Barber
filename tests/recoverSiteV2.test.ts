// H71 (2026-12-01 review): anyone who knew a payer's email could get the payer's Stripe checkout session id,
// account id, name and billing ZIP, by chaining three unauthenticated routes:
//   1. POST /api/recover-site { email }: the newest paid session of ANY app is used. A web-app checkout names
//      the ACCOUNT id (client_reference_id), and the "backup not found" 404 echoes it as siteId.
//   2. POST /api/save-pending-site { siteId: <that id> }: plants a pending copy under it.
//   3. POST /api/recover-site { email } again: the copy exists and no site is live, so the answer carries the
//      paid session id (needsDeploy replay).
//   4. POST /api/verify-stripe-session { sessionId }: the buyer's name, phone and billing address.
// The same works through a funnel checkout (siteId 'custom-design-request') for a legacy payer.
// RECOVER_SITE_V2=1: an email lookup never carries the session id, the unpublished copy or the site id, signed in
// or not (round 1 review: a password sign-up is confirmed at once, H78, so a token for the payer's email is no
// proof); a planted id is refused; verify answers only site checkouts. With it off the routes answer as at
// b2692669 (pinned below and in tests/recoverSite.test.ts, tests/verifyStripeSession.test.ts,
// tests/savePendingSite.test.ts).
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
          save: async (data: string) => { gcsCalls.push(`save ${name}`); store.set(name, data); },
          delete: async () => { gcsCalls.push(`delete ${name}`); store.delete(name); },
        }),
      };
    }
  },
}));

import recoverHandler, { recoverSite, type RecoverSiteDeps } from '../api/recover-site.js';
import { savePendingSite } from '../api/save-pending-site.js';
import verifyHandler from '../api/verify-stripe-session.js';

const U = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
const EMAIL = 'jo@example.com';
const buyer = { email: EMAIL, name: 'Jo Barber', phone: '+15550001111', address: { city: 'Queens', state: 'NY', postal_code: '11101', country: 'US' } };

const legacy = (extra: any = {}) => ({
  id: 'cs_test_legacy1', payment_status: 'paid', status: 'complete', mode: 'subscription', created: 200,
  client_reference_id: 'fresh-cuts', amount_total: 900, currency: 'usd',
  metadata: { app: 'aibarber', siteId: 'fresh-cuts', plan: 'monthly' }, customer_details: buyer, ...extra,
});
const webApp = (extra: any = {}) => ({
  id: 'cs_test_webapp1', payment_status: 'paid', status: 'complete', mode: 'subscription', created: 300,
  client_reference_id: U, amount_total: 1999, currency: 'usd',
  metadata: { app: 'aibarber-app', user_id: U, site_slug: 'jos-cuts' }, customer_details: buyer, ...extra,
});
const funnel = (extra: any = {}) => ({
  id: 'cs_test_funnel1', payment_status: 'paid', status: 'complete', mode: 'subscription', created: 250,
  client_reference_id: 'custom-design-request', amount_total: 2900, currency: 'usd',
  metadata: { app: 'aibarber', siteId: 'custom-design-request', plan: 'custom' }, customer_details: buyer, ...extra,
});
const pendingCopy = (siteId: string, extra: any = {}) => ({
  siteId, imageUrlMap: { hero: 'https://img/hero.png' },
  siteData: { shopName: 'Fresh Cuts', area: 'Queens', phone: '555-0100', hero: {}, about: {}, gallery: [], craftImages: [], staff: [] }, ...extra,
});
const putBackup = (siteId: string, pending: any) => store.set(`pending-sites/${siteId}.json`, JSON.stringify({ siteId, savedAt: 1, data: pending }));

let list: any[] = [];
let byId: Record<string, any> = {};
let live = new Set<string>();
const stripeCalls: string[] = [];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fetchMock = vi.fn(async (input: any) => {
  const url = String(input);
  if (url.startsWith('https://api.stripe.com/')) {
    stripeCalls.push(url);
    if (url.includes('/v1/checkout/sessions?customer_details')) return json(200, { data: list });
    if (url.includes('/v1/customers/search')) return json(200, { data: [] });
    const m = url.match(/\/v1\/checkout\/sessions\/([^/?#]+)$/);
    const s = m ? byId[decodeURIComponent(m[1])] : undefined;
    return s ? json(200, s) : json(404, { error: { message: 'No such checkout.session' } });
  }
  return live.has(url) ? new Response('<meta name="published-at" content="1">', { status: 200 }) : new Response('nope', { status: 404 });
});

function res() {
  const r: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}

type User = { id: string; email: string | null; emailConfirmed?: boolean } | null;
const tokens: Record<string, User | Error> = {
  'tok-jo': { id: 'user-jo', email: EMAIL, emailConfirmed: true },
  'tok-jo-unconfirmed': { id: 'user-jo2', email: EMAIL, emailConfirmed: false },
  // Round 2 review: emailConfirmed is optional in DeployUser. A user with no confirmation proof at all must not pass.
  'tok-jo-no-proof': { id: 'user-jo3', email: EMAIL },
  'tok-other': { id: 'user-x', email: 'x@example.com', emailConfirmed: true },
  'tok-noemail': { id: 'user-phone', email: null, emailConfirmed: true },
  'tok-down': new Error('auth down'),
  // H71 follow-up: a second account that also shows the payer's email confirmed (H78: a password sign-up is confirmed at once).
  'tok-jo-second': { id: 'user-jo4', email: EMAIL, emailConfirmed: true },
};
const userOf = vi.fn(async (t: string): Promise<User> => {
  const v = tokens[t];
  if (v instanceof Error) throw v;
  return v ?? null;
});
// H71 follow-up: sites.id -> sites.user_id, the server-side read behind an email lookup's instance id.
let siteRows: Record<string, string> = {};
const siteRowOwner = vi.fn(async (id: string): Promise<string | null> => {
  if (siteRows[id] === 'DOWN') throw new Error('db down');
  return siteRows[id] ?? null;
});
const deps: RecoverSiteDeps = { userOf, siteRowOwner };

const recover = async (body: any, headers: Record<string, string> = {}) => { const r = res(); await recoverSite({ method: 'POST', body, headers }, r, deps); return r; };
const recoverLive = async (body: any, headers: Record<string, string> = {}) => { const r = res(); await recoverHandler({ method: 'POST', body, headers }, r); return r; };
const savePending = async (siteId: string, method = 'POST') => {
  const r = res();
  await savePendingSite({ method, body: { siteId, data: pendingCopy(siteId) } }, r, { isAppSlug: async () => false, isPublished: async () => false });
  return r;
};
const verify = async (sessionId: unknown) => { const r = res(); await verifyHandler({ method: 'POST', body: { sessionId }, headers: {} }, r); return r; };

const REFUSAL_SIGN_IN = {
  ok: false, code: 'sign-in-required',
  error: 'To find your site by email, sign in first with the email you used at checkout, or use your Stripe receipt ID.',
};
const REFUSAL_EMAIL = {
  ok: false, code: 'email-mismatch',
  error: 'You are signed in with a different email, or your email is not confirmed yet. Sign in with the email you used at checkout, then try again.',
};
const REFUSAL_DOWN = { ok: false, code: 'temporarily-unavailable', error: 'We could not check your sign-in just now. Please try again in a minute.' };
const NOT_PUBLISHED = {
  ok: false, code: 'not-published',
  error: 'Your site was paid for but never published. Use your Stripe receipt ID above to publish it now, or email support@davoxa.com and we will finish it for you.',
};
/** The checkout fields an email lookup must never carry with RECOVER_SITE_V2=1. */
const CHECKOUT_FIELDS = ['sessionId', 'pendingSite', 'siteId', 'plan', 'sessionCreated', 'amountTotal'];

beforeEach(() => {
  store.clear();
  gcsCalls.length = 0;
  stripeCalls.length = 0;
  list = [];
  byId = {};
  live = new Set();
  fetchMock.mockClear();
  userOf.mockClear();
  siteRows = {};
  siteRowOwner.mockClear();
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

describe('H71 chain with RECOVER_SITE_V2 off (as at b2692669: the leak, pinned so the switch-off path stays identical)', () => {
  it('web-app payer: account id, then session id, then name and ZIP', async () => {
    list = [webApp()];
    byId = { cs_test_webapp1: webApp() };
    const step1 = await recover({ email: EMAIL });
    expect(step1).toMatchObject({ statusCode: 404, body: { siteId: U } });
    expect((await savePending(U)).statusCode).toBe(200);
    const step3 = await recover({ email: EMAIL });
    expect(step3).toMatchObject({ statusCode: 200, body: { needsDeploy: true, sessionId: 'cs_test_webapp1', siteId: U } });
    const step4 = await verify(step3.body.sessionId);
    expect(step4).toMatchObject({ statusCode: 200, body: { verified: true, customerName: 'Jo Barber', customerAddress: { zip: '11101' } } });
    expect(userOf).not.toHaveBeenCalled(); // the switch-off path never reads a token
  });

  it('legacy payer whose newest checkout is a funnel one: plant under the funnel id, then the session id', async () => {
    list = [legacy(), funnel()];
    expect((await savePending('custom-design-request')).statusCode).toBe(200);
    const r = await recover({ email: EMAIL });
    expect(r).toMatchObject({ statusCode: 200, body: { sessionId: 'cs_test_funnel1', siteId: 'custom-design-request' } });
  });
});

describe('H71 chain with RECOVER_SITE_V2=1: no step hands out the session id', () => {
  beforeEach(() => { process.env.RECOVER_SITE_V2 = '1'; });

  it('web-app payer: the email lookup is refused before any Stripe or storage call, the plant is refused, verify refuses the web-app session', async () => {
    list = [webApp()];
    byId = { cs_test_webapp1: webApp() };
    const step1 = await recover({ email: EMAIL });
    expect(step1).toEqual(expect.objectContaining({ statusCode: 401, body: REFUSAL_SIGN_IN }));
    expect(stripeCalls).toEqual([]);
    expect(gcsCalls).toEqual([]);
    const plant = await savePending(U);
    expect(plant).toMatchObject({ statusCode: 400, body: { ok: false, error: 'Invalid siteId' } });
    expect(store.size).toBe(0);
    const v = await verify('cs_test_webapp1');
    expect(v).toMatchObject({ statusCode: 400, body: { verified: false, reason: 'Invalid session' } });
    expect(JSON.stringify(v.body)).not.toContain('Jo Barber');
  });

  it('legacy payer, funnel newest: the funnel id cannot be planted, and even the owner\'s own lookup skips the funnel checkout', async () => {
    list = [legacy(), funnel()];
    expect((await savePending('custom-design-request')).statusCode).toBe(400);
    putBackup('custom-design-request', pendingCopy('custom-design-request')); // planted before the switch went on
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
    // Round 1 review: the never-built answer to an email lookup is the fixed not-published one (was: the session id).
    expect(r).toEqual(expect.objectContaining({ statusCode: 409, body: NOT_PUBLISHED }));
    expect(gcsCalls).toEqual(['exists pending-sites/fresh-cuts.json', 'download pending-sites/fresh-cuts.json']);
    expect(gcsCalls.some((c) => c.includes('custom-design-request'))).toBe(false);
  });

  it('a stranger who signs up with the payer\'s email (a password sign-up is confirmed at once, H78): no session id, so verify has nothing to read', async () => {
    list = [legacy()];
    byId = { cs_test_legacy1: legacy() };
    putBackup('fresh-cuts', pendingCopy('fresh-cuts')); // paid, never built: the replay case
    const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
    expect(r).toEqual(expect.objectContaining({ statusCode: 409, body: NOT_PUBLISHED }));
    const text = JSON.stringify(r.body);
    for (const leak of ['cs_test_legacy1', 'fresh-cuts', 'Fresh Cuts', '555-0100', 'monthly']) expect(text).not.toContain(leak);
  });
});

describe('api/recover-site with RECOVER_SITE_V2=1: email lookups', () => {
  beforeEach(() => { process.env.RECOVER_SITE_V2 = '1'; });

  it('no token, a bad token, another account, an unconfirmed email, an auth outage: one fixed refusal each, before any Stripe or storage call', async () => {
    list = [legacy()];
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    expect(await recover({ email: EMAIL })).toMatchObject({ statusCode: 401, body: REFUSAL_SIGN_IN });
    expect(await recover({ email: EMAIL }, { authorization: 'Bearer nope' })).toMatchObject({ statusCode: 401, body: REFUSAL_SIGN_IN });
    expect(await recover({ email: EMAIL }, { authorization: 'Bearer tok-other' })).toMatchObject({ statusCode: 403, body: REFUSAL_EMAIL });
    expect(await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo-unconfirmed' })).toMatchObject({ statusCode: 403, body: REFUSAL_EMAIL });
    // No emailConfirmed field at all (only `true` counts, not "not false").
    expect(await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo-no-proof' })).toMatchObject({ statusCode: 403, body: REFUSAL_EMAIL });
    expect(await recover({ email: 'x@example.com' }, { authorization: 'Bearer tok-jo' })).toMatchObject({ statusCode: 403, body: REFUSAL_EMAIL });
    expect(await recover({ email: { $ne: 1 } }, { authorization: 'Bearer tok-jo' })).toMatchObject({ statusCode: 403, body: REFUSAL_EMAIL });
    // A confirmed account with no email (a phone sign-in) and a body email that is not an address: both are
    // null after normEmail, which must not count as a match.
    expect(await recover({ email: 'x' }, { authorization: 'Bearer tok-noemail' })).toMatchObject({ statusCode: 403, body: REFUSAL_EMAIL });
    expect(await recover({ email: EMAIL }, { authorization: 'Bearer tok-down' })).toMatchObject({ statusCode: 503, body: REFUSAL_DOWN });
    expect(stripeCalls).toEqual([]);
    expect(gcsCalls).toEqual([]);
  });

  it('a refusal never says whether the email has paid: the same body with and without a paid session', async () => {
    list = [];
    const none = await recover({ email: 'nobody@example.com' });
    list = [legacy()];
    const some = await recover({ email: EMAIL });
    expect(none.body).toEqual(some.body);
    expect(none.statusCode).toBe(some.statusCode);
  });

  it('the signed-in account (confirmed, same email in any case), live site: the switch-off answer without the checkout fields, marked signedIn', async () => {
    list = [legacy()];
    live = new Set(['https://fresh-cuts.vercel.app']);
    putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app' }));
    const on = await recover({ email: ' Jo@Example.com ' }, { authorization: 'Bearer tok-jo' });
    delete process.env.RECOVER_SITE_V2;
    const off = await recover({ email: ' Jo@Example.com ' });
    expect(on.statusCode).toBe(200);
    on.body.siteInstance.lastSaved = off.body.siteInstance.lastSaved = 0;
    // Round 1 review (was: equal to the switch-off body): no siteId, sessionId, plan or pendingSite; signedIn tells
    // the /recover page to add the site to the account that asked instead of opening sign-up.
    // The instance id is never the site id: a fresh UUID here (no existingSiteId), as every caller's ensureUuid() makes it.
    expect(off.body.siteInstance.id).toBe('fresh-cuts');
    expect(on.body.siteInstance.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    const { siteId: _s, sessionId: _i, plan: _p, pendingSite: _c, ...rest } = off.body;
    expect(on.body).toEqual({ ...rest, siteInstance: { ...rest.siteInstance, id: on.body.siteInstance.id }, signedIn: true });
    expect(Object.keys(on.body).filter((k) => CHECKOUT_FIELDS.includes(k))).toEqual([]);
    expect(JSON.stringify(on.body)).not.toContain('"fresh-cuts"');
    expect(userOf).toHaveBeenCalledTimes(1);
    expect(siteRowOwner).not.toHaveBeenCalled(); // no existingSiteId: nothing to read
    // A pending copy that names the owner's own site row (existingSiteId, a UUID) keeps that id.
    // H71 follow-up (changed): only because the server reads that row and it is tok-jo's (user_id user-jo).
    siteRows = { [U]: 'user-jo' };
    putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app', existingSiteId: U }));
    process.env.RECOVER_SITE_V2 = '1';
    expect((await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' })).body.siteInstance.id).toBe(U);
    expect(siteRowOwner.mock.calls).toEqual([[U]]);
  });

  describe('H71 follow-up: the existing sites row id goes only to the account that owns that row', () => {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    beforeEach(() => {
      list = [legacy()];
      live = new Set(['https://fresh-cuts.vercel.app']);
      putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app', existingSiteId: U }));
    });

    it('the row\'s owner gets its id back (the upsert updates that row, no second row)', async () => {
      siteRows = { [U]: 'user-jo' };
      const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
      expect(r.statusCode).toBe(200);
      expect(r.body.siteInstance.id).toBe(U);
      expect(siteRowOwner.mock.calls).toEqual([[U]]);
    });

    it('another account showing the same confirmed email gets its own id, never the row id', async () => {
      siteRows = { [U]: 'user-jo' };
      const a = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo-second' });
      const b = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo-second' });
      expect(a.statusCode).toBe(200);
      expect(a.body.siteInstance.id).toMatch(UUID_RE);
      expect(a.body.siteInstance.id).not.toBe(U);
      // Review round 1 (changed, was: a new id on every lookup): stable per account and copy, so that account's
      // repeat attaches upsert one row of its own; still never U.
      expect(b.body.siteInstance.id).toBe(a.body.siteInstance.id);
      expect(JSON.stringify(a.body)).not.toContain(U);
      expect(JSON.stringify(b.body)).not.toContain(U);
    });

    it('no such row (deleted, or never written): an id of its own, not the row id', async () => {
      const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
      expect(r.statusCode).toBe(200);
      expect(r.body.siteInstance.id).toMatch(UUID_RE);
      expect(r.body.siteInstance.id).not.toBe(U);
      expect(JSON.stringify(r.body)).not.toContain(U);
      expect(siteRowOwner.mock.calls).toEqual([[U]]);
    });

    it('review round 1: no such row, repeat and concurrent lookups by the same account get the same id (one row, not two)', async () => {
      // A payer whose row was never written (the client writes it): the /recover lookup run twice, or the
      // post-sign-up attach racing the dashboard self-heal, must upsert one row, not one per lookup.
      const first = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
      const [x, y] = await Promise.all([
        recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' }),
        recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' }),
      ]);
      expect([first.statusCode, x.statusCode, y.statusCode]).toEqual([200, 200, 200]);
      const id = first.body.siteInstance.id;
      expect(id).toMatch(UUID_RE);
      expect(id).not.toBe(U);
      expect(x.body.siteInstance.id).toBe(id);
      expect(y.body.siteInstance.id).toBe(id);
      // Another account showing the same email gets a different id, and neither is U.
      const other = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo-second' });
      expect(other.statusCode).toBe(200);
      expect(other.body.siteInstance.id).toMatch(UUID_RE);
      expect(other.body.siteInstance.id).not.toBe(id);
      expect(other.body.siteInstance.id).not.toBe(U);
      // Once that row exists and is the caller's, the caller gets U itself (the row the phone may write).
      siteRows = { [U]: 'user-jo' };
      expect((await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' })).body.siteInstance.id).toBe(U);
    });

    it('review round 1: the id is per copy too (another existingSiteId gives another id)', async () => {
      const a = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
      const U2 = '0b9e8d7c-6a5f-4e3d-9c2b-1a0f9e8d7c6b';
      putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app', existingSiteId: U2 }));
      const b = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
      expect(b.body.siteInstance.id).toMatch(UUID_RE);
      expect(b.body.siteInstance.id).not.toBe(a.body.siteInstance.id);
      expect(b.body.siteInstance.id).not.toBe(U2);
    });

    it('the row read fails: the fixed 503, no id at all (a fresh id would give the owner a second row)', async () => {
      siteRows = { [U]: 'DOWN' };
      const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
      expect(r).toEqual(expect.objectContaining({ statusCode: 503, body: REFUSAL_DOWN }));
      expect(JSON.stringify(r.body)).not.toContain(U);
    });

    it('an existingSiteId that is not a UUID is never read (a fresh id, as before)', async () => {
      putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app', existingSiteId: 'fresh-cuts' }));
      const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
      expect(r.body.siteInstance.id).toMatch(UUID_RE);
      expect(siteRowOwner).not.toHaveBeenCalled();
    });

    it('never read with the switch off, on a session id lookup, or for a site that is not live', async () => {
      siteRows = { [U]: 'user-x' };
      delete process.env.RECOVER_SITE_V2;
      const off = await recover({ email: EMAIL });
      expect(off.body.siteInstance.id).toBe(U); // as at b2692669
      process.env.RECOVER_SITE_V2 = '1';
      byId = { cs_test_legacy1: legacy() };
      const bySession = await recover({ sessionId: 'cs_test_legacy1' });
      expect(bySession.body.siteInstance.id).toBe(U); // the receipt id is the proof (unchanged)
      live = new Set();
      expect((await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' })).statusCode).toBe(409);
      expect(siteRowOwner).not.toHaveBeenCalled();
    });
  });

  it('the signed-in account, paid but never built: the fixed not-published answer, not the replay', async () => {
    list = [legacy()];
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
    expect(r).toEqual(expect.objectContaining({ statusCode: 409, body: NOT_PUBLISHED }));
    // The same lookup by session id still gets the replay (the id is the proof).
    byId = { cs_test_legacy1: legacy() };
    expect(await recover({ sessionId: 'cs_test_legacy1' })).toMatchObject({ statusCode: 200, body: { needsDeploy: true, sessionId: 'cs_test_legacy1' } });
  });

  it('the signed-in account, backup missing: the usual 404 text, with no site id, date or amount', async () => {
    list = [legacy()];
    const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
    expect(r).toEqual(expect.objectContaining({
      statusCode: 404, body: { ok: false, error: 'Pending-site backup not found on the server — site may need manual recovery' },
    }));
    delete process.env.RECOVER_SITE_V2;
    expect(await recover({ email: EMAIL })).toMatchObject({ statusCode: 404, body: { siteId: 'fresh-cuts', sessionCreated: 200, amountTotal: 9 } });
  });

  it('the owner\'s lookup uses only paid site checkouts: app "aibarber", subscription mode, naming a real site', async () => {
    const newer = (s: any, created: number) => ({ ...s, created });
    list = [
      legacy(),
      newer(webApp(), 900),
      newer(funnel(), 800),
      newer(legacy({ id: 'cs_test_untagged', metadata: { siteId: 'old-shop', plan: 'monthly' }, client_reference_id: 'old-shop' }), 700),
      newer(legacy({ id: 'cs_test_payment', mode: 'payment', client_reference_id: 'pay-shop', metadata: { app: 'aibarber', siteId: 'pay-shop' } }), 600),
      newer(legacy({ id: 'cs_test_uuid', client_reference_id: U, metadata: { app: 'aibarber', siteId: U } }), 500),
      newer(legacy({ id: 'cs_test_reserved', client_reference_id: 'pending-sites', metadata: { app: 'aibarber', siteId: 'pending-sites' } }), 400),
      newer(legacy({ id: 'cs_test_bookings', metadata: { app: 'aibarber-bookings' } }), 350),
    ];
    for (const id of ['fresh-cuts', 'old-shop', 'pay-shop', U, 'pending-sites', 'custom-design-request']) putBackup(id, pendingCopy(id));
    const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
    // Round 1 review (was: siteId 'fresh-cuts' and its session id in a 200): the chosen checkout shows in the
    // one backup read; never built, so the answer is the fixed not-published one.
    expect(gcsCalls).toEqual(['exists pending-sites/fresh-cuts.json', 'download pending-sites/fresh-cuts.json']);
    expect(r).toEqual(expect.objectContaining({ statusCode: 409, body: NOT_PUBLISHED }));
  });

  it('the owner with only non-site checkouts: the usual 404, no id echoed', async () => {
    list = [webApp(), funnel()];
    const r = await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' });
    expect(r).toEqual(expect.objectContaining({ statusCode: 404, body: { ok: false, error: 'No paid Stripe sessions found for that email' } }));
  });

  it('the live handler refuses a signed-out email lookup without any lookup at all', async () => {
    list = [legacy()];
    const r = await recoverLive({ email: EMAIL });
    expect(r).toMatchObject({ statusCode: 401, body: REFUSAL_SIGN_IN });
    expect(stripeCalls).toEqual([]);
  });
});

describe('the switch is on only for RECOVER_SITE_V2 === \'1\'', () => {
  it('recoverSiteV2On: "1" only; "0", "true", "", "yes", " 1" and unset are off', async () => {
    const { recoverSiteV2On } = await import('../lib/recoverSiteV2.js');
    expect(recoverSiteV2On({ RECOVER_SITE_V2: '1' })).toBe(true);
    for (const v of ['0', 'true', '', 'yes', ' 1', 'on']) expect(recoverSiteV2On({ RECOVER_SITE_V2: v }), v).toBe(false);
    expect(recoverSiteV2On({})).toBe(false);
  });

  it('RECOVER_SITE_V2=0 answers as the switch-off pin (no token read, the leak as at b2692669)', async () => {
    process.env.RECOVER_SITE_V2 = '0';
    list = [legacy()];
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    const r = await recover({ email: EMAIL });
    expect(r).toMatchObject({ statusCode: 200, body: { needsDeploy: true, sessionId: 'cs_test_legacy1', siteId: 'fresh-cuts' } });
    expect(userOf).not.toHaveBeenCalled();
    expect((await savePending('custom-design-request')).statusCode).toBe(200);
    byId = { cs_test_webapp1: webApp() };
    expect(await verify('cs_test_webapp1')).toMatchObject({ statusCode: 200, body: { verified: true, plan: null } });
  });
});

describe('api/recover-site with RECOVER_SITE_V2=1: session id lookups', () => {
  beforeEach(() => { process.env.RECOVER_SITE_V2 = '1'; });

  it('a site checkout id: the same answer as with the switch off (no sign-in needed: the id is the proof)', async () => {
    byId = { cs_test_legacy1: legacy() };
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    const on = await recover({ sessionId: 'cs_test_legacy1' });
    delete process.env.RECOVER_SITE_V2;
    const off = await recover({ sessionId: 'cs_test_legacy1' });
    on.body.siteInstance.lastSaved = off.body.siteInstance.lastSaved = 0;
    expect(on).toMatchObject({ statusCode: 200 });
    expect(on.body).toEqual(off.body);
    expect(userOf).not.toHaveBeenCalled();
  });

  it('a web-app, funnel, untagged or one-off payment session, or an id that is not a session id: 404 Stripe session not found', async () => {
    byId = {
      cs_test_webapp1: webApp(),
      cs_test_funnel1: funnel(),
      cs_test_untagged: legacy({ id: 'cs_test_untagged', metadata: { siteId: 'fresh-cuts' } }),
      cs_test_payment: legacy({ id: 'cs_test_payment', mode: 'payment' }),
    };
    for (const id of ['fresh-cuts', U, 'custom-design-request']) putBackup(id, pendingCopy(id));
    for (const sid of ['cs_test_webapp1', 'cs_test_funnel1', 'cs_test_untagged', 'cs_test_payment']) {
      expect(await recover({ sessionId: sid })).toEqual(expect.objectContaining({ statusCode: 404, body: { ok: false, error: 'Stripe session not found' } }));
    }
    stripeCalls.length = 0;
    for (const sid of ['../customers/cus_1', 'cs_test_x?expand[]=customer', 'pi_123', { a: 1 }]) {
      expect(await recover({ sessionId: sid })).toEqual(expect.objectContaining({ statusCode: 404, body: { ok: false, error: 'Stripe session not found' } }));
    }
    expect(stripeCalls).toEqual([]);
    expect(gcsCalls).toEqual([]);
  });
});

describe('what the /recover page does with each real answer (lib/recoverPage.ts readRecoverAnswer)', () => {
  const page = async (r: any, typed: string | null = EMAIL) => (await import('../lib/recoverPage.js')).readRecoverAnswer(r.statusCode >= 200 && r.statusCode < 300, r.statusCode, r.body, typed);

  it('RECOVER_SITE_V2=1: signed out or another account opens sign-in; live site goes to the account; never built shows the support text', async () => {
    process.env.RECOVER_SITE_V2 = '1';
    list = [legacy()];
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    expect(await page(await recover({ email: EMAIL }))).toEqual({ kind: 'sign-in', error: REFUSAL_SIGN_IN.error });
    expect(await page(await recover({ email: EMAIL }, { authorization: 'Bearer tok-other' }))).toEqual({ kind: 'sign-in', error: REFUSAL_EMAIL.error });
    expect(await page(await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' }))).toEqual({ kind: 'error', error: NOT_PUBLISHED.error });
    live = new Set(['https://fresh-cuts.vercel.app']);
    putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app' }));
    expect(await page(await recover({ email: EMAIL }, { authorization: 'Bearer tok-jo' })))
      .toMatchObject({ kind: 'found', shop: 'Fresh Cuts', url: 'https://fresh-cuts.vercel.app', toAccount: true });
  });

  it('switch off: never built replays, live goes to the sign-up path (as at b2692669)', async () => {
    list = [legacy()];
    putBackup('fresh-cuts', pendingCopy('fresh-cuts'));
    expect(await page(await recover({ email: EMAIL }))).toMatchObject({ kind: 'replay', sessionId: 'cs_test_legacy1', plan: 'monthly' });
    live = new Set(['https://fresh-cuts.vercel.app']);
    putBackup('fresh-cuts', pendingCopy('fresh-cuts', { deployedUrl: 'https://fresh-cuts.vercel.app' }));
    expect(await page(await recover({ email: EMAIL }))).toMatchObject({ kind: 'found', toAccount: false });
  });
});

describe('the legacy callers of /api/recover-site send the signed-in session (needed once RECOVER_SITE_V2 is on)', () => {
  it('RecoverPage, the post-sign-up attach (App.tsx) and the dashboard self-heal each pass authHeaders()', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    for (const f of ['components/RecoverPage.tsx', 'App.tsx', 'components/ManagementDashboard.tsx']) {
      const src = readFileSync(join(__dirname, '..', f), 'utf8');
      const calls = src.split("fetch('/api/recover-site'").slice(1);
      expect(calls.length, f).toBe(1);
      expect(calls[0].slice(0, 400), f).toMatch(/headers: \{ 'Content-Type': 'application\/json', \.\.\.\(await authHeaders\(\)\) \}/);
      expect(src, f).toMatch(/import \{ authHeaders \} from '\.\.?\/services\/checkoutClient'/);
    }
  });
});
