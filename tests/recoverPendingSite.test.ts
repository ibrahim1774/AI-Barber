// H172: RECOVER_PENDING_PAID. POST /api/recover-pending-site { sessionId } returned the stored copy of the site the
// Checkout Session names, whether or not it was paid. Anyone can open a site checkout for a slug with no owner row
// (lib/checkoutGuard.ts: every iOS app slug, and every legacy site the backfill has not reached), and the embedded
// checkout answers with its session id at once, so anyone could read any iPhone-app or legacy site's stored copy,
// sites that are offline after a lapse and the admin's edit notes included. Switch on: only a paid session (the
// predicate api/verify-stripe-session.ts uses), never an iOS app slug, and never the server-only fields.
// Switch off: every answer as at b2692669 (pinned below).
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

import { recoverPendingSite, recoverPendingPaidOn, PENDING_SERVER_FIELDS, type RecoverPendingDeps } from '../api/recover-pending-site.js';
import { SERVER_ONLY_FIELDS } from '../api/save-pending-site.js';

const SESSION = 'cs_test_a1B2c3D4e5F6g7H8i9J0';
let sessions: Record<string, any> = {};
const stripeCalls: string[] = [];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fetchMock = vi.fn(async (input: any) => {
  const url = String(input);
  stripeCalls.push(url);
  const m = url.match(/\/v1\/checkout\/sessions\/([^/?#]+)$/);
  const s = m ? sessions[decodeURIComponent(m[1])] : undefined;
  return s ? json(200, s) : json(404, { error: { message: 'No such checkout.session' } });
});

function res() {
  const r: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
const call = async (body: unknown, deps: RecoverPendingDeps) => {
  const r = res();
  await recoverPendingSite({ method: 'POST', body }, r, deps);
  return { status: r.statusCode, body: r.body };
};

/** A site checkout as api/create-checkout-session.ts opens it. */
const checkout = (siteId: string, extra: any = {}) => ({
  id: SESSION, mode: 'subscription', status: 'complete', payment_status: 'paid', client_reference_id: siteId,
  metadata: { app: 'aibarber', siteId, plan: 'monthly' }, ...extra,
});
const unpaid = (siteId: string) => checkout(siteId, { status: 'open', payment_status: 'unpaid' });
/** Everything the legacy return page reads (App.tsx, components/PayFirstDetailsStep.tsx) plus every server-only field. */
const copy = {
  siteId: 'fresh-cuts', siteData: { shopName: 'Fresh Cuts', phone: '555-0100' }, imageUrlMap: { hero: 'https://img/hero.png' },
  existingSiteId: '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b', movedTo: 'fresh-cuts-2', movedFrom: 'pay-first-x1', timestamp: 123,
  version: 4, editedBy: 'admin', editedAt: '2026-11-30T00:00:00Z', adminVersion: 3, note: 'admin note: refund owed', deployedUrl: 'https://fresh-cuts.vercel.app',
};
const put = (slug: string, data: unknown) => store.set(`pending-sites/${slug}.json`, JSON.stringify({ siteId: slug, savedAt: 42, data }));

let appSlugs: Set<string>;
let deps: RecoverPendingDeps & { isAppSlug: ReturnType<typeof vi.fn> };

beforeEach(() => {
  store.clear(); gcsCalls.length = 0; stripeCalls.length = 0; sessions = {};
  appSlugs = new Set();
  deps = { isAppSlug: vi.fn(async (s: string) => appSlugs.has(s)) };
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x');
  vi.stubEnv('GCS_CREDENTIALS', JSON.stringify({ project_id: 'p' }));
  vi.stubEnv('GCS_BUCKET_NAME', 'b');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
const on = () => vi.stubEnv('RECOVER_PENDING_PAID', '1');

describe('the switch is read as exactly "1" at call time', () => {
  it.each([[undefined, false], ['', false], ['0', false], ['true', false], [' 1', false], ['1', true]])('RECOVER_PENDING_PAID=%j → %s', (v, want) => {
    if (v === undefined) vi.stubEnv('RECOVER_PENDING_PAID', undefined as unknown as string);
    else vi.stubEnv('RECOVER_PENDING_PAID', v);
    expect(recoverPendingPaidOn()).toBe(want);
  });
  it('the fields it strips are exactly the ones only the server writes (api/save-pending-site.ts)', () => {
    expect([...PENDING_SERVER_FIELDS].sort()).toEqual([...SERVER_ONLY_FIELDS].sort());
  });
});

describe('switch off: as at b2692669', () => {
  it('an UNPAID session reads the whole stored copy, server fields included (the H172 hole, pinned as today)', async () => {
    sessions[SESSION] = unpaid('fresh-cuts');
    put('fresh-cuts', copy);
    expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 200, body: { ok: true, siteId: 'fresh-cuts', data: copy, savedAt: 42 } });
    expect(deps.isAppSlug).not.toHaveBeenCalled();
  });
  it('an iOS app slug is read too', async () => {
    appSlugs.add('fade-lab');
    sessions[SESSION] = unpaid('fade-lab');
    put('fade-lab', copy);
    expect((await call({ sessionId: SESSION }, deps)).status).toBe(200);
  });
  it('the other answers', async () => {
    expect(await call({}, deps)).toEqual({ status: 400, body: { ok: false, error: 'Missing sessionId' } });
    expect(await call({ sessionId: 'cs_test_nope' }, deps)).toEqual({ status: 404, body: { ok: false, error: 'Invalid session' } });
    sessions[SESSION] = checkout('', { client_reference_id: null, metadata: {} });
    expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 404, body: { ok: false, error: 'No siteId on session' } });
    sessions[SESSION] = checkout('fresh-cuts');
    expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 404, body: { ok: false, error: 'No pending site found for this session' } });
    store.set('pending-sites/fresh-cuts.json', '{not json');
    expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 500, body: { ok: false, error: 'Pending site payload corrupted' } });
  });
});

describe('switch on', () => {
  it('a paid session reads the copy the legacy return page needs, without note, the version fields or the stamp', async () => {
    on();
    sessions[SESSION] = checkout('fresh-cuts');
    put('fresh-cuts', copy);
    const r = await call({ sessionId: SESSION }, deps);
    expect(r).toEqual({
      status: 200,
      body: {
        ok: true, siteId: 'fresh-cuts', savedAt: 42,
        data: {
          siteId: 'fresh-cuts', siteData: copy.siteData, imageUrlMap: copy.imageUrlMap, existingSiteId: copy.existingSiteId,
          movedTo: 'fresh-cuts-2', movedFrom: 'pay-first-x1', timestamp: 123,
        },
      },
    });
    expect(deps.isAppSlug).toHaveBeenCalledWith('fresh-cuts');
  });
  it('an unpaid session (open, or complete with the payment still pending) is 403 and nothing is read from storage', async () => {
    on();
    put('fresh-cuts', copy);
    for (const s of [unpaid('fresh-cuts'), checkout('fresh-cuts', { payment_status: 'unpaid' }), checkout('fresh-cuts', { payment_status: 'no_payment_required' })]) {
      sessions[SESSION] = s;
      expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 403, body: { ok: false, error: 'Session not paid' } });
    }
    expect(gcsCalls).toEqual([]);
    expect(deps.isAppSlug).not.toHaveBeenCalled();
  });
  it('an iOS app slug is 409 slug-taken, even with a paid session, and nothing is read from storage', async () => {
    on();
    appSlugs.add('fade-lab');
    sessions[SESSION] = checkout('fade-lab');
    put('fade-lab', copy);
    expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 409, body: { ok: false, error: 'slug-taken' } });
    expect(gcsCalls).toEqual([]);
  });
  it('a failed iOS lookup is 503 lookup-failed (fail closed), nothing read', async () => {
    on();
    deps.isAppSlug.mockRejectedValueOnce(new Error('db down'));
    sessions[SESSION] = checkout('fresh-cuts');
    put('fresh-cuts', copy);
    expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 503, body: { ok: false, error: 'lookup-failed' } });
    expect(gcsCalls).toEqual([]);
  });
  it('a stored copy whose data is not an object answers as before (null data)', async () => {
    on();
    sessions[SESSION] = checkout('fresh-cuts');
    store.set('pending-sites/fresh-cuts.json', JSON.stringify({ savedAt: 1 }));
    expect(await call({ sessionId: SESSION }, deps)).toEqual({ status: 200, body: { ok: true, siteId: 'fresh-cuts', data: null, savedAt: 1 } });
  });
});
