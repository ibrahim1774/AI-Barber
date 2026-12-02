// UNPAID_DRAFT_SHARE (plan 2026-12-01, item C1): an unpaid account that STARTED on the web shares its one web draft with the phone, which stays in
// device mode. The draft route, the plan answer, /me's oldDraft and the 4b check (the shared draft never blocks the Apple first publish).
// The fakes sit at the database boundary (sbRest), the kind (accountKind) and the plan readers; the handlers and the gate are the real code.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  calls: [] as { path: string; method: string; body?: any }[],
  draft: null as any, vanish: false, kind: 'neither' as string, kindFails: false, kindCalls: 0,
  apple: [] as any[], owners: [] as any[], fail: '', planDeps: null as any, uid: 'u1',
}));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  webAppCors: () => false, webAppCheckoutOn: () => true, webAppEntitlementsOn: () => true,
  callerFrom: async () => ({ id: db.uid, email: 'o@example.com' }),
  stripeCall: async () => { throw new Error('Stripe must not be called'); },
  sbRest: async (path: string, init: any = {}) => {
    const method = init.method ?? 'GET';
    db.calls.push({ path, method, body: init.body });
    if (db.fail && method === 'GET' && path.includes(db.fail)) throw Object.assign(new Error('supabase 500'), { status: 500 });
    const table = path.split('?')[0];
    if (table === 'web_app_drafts') {
      if (method === 'GET') {
        if (path.includes('select=user_id')) return db.draft || db.vanish ? [{ user_id: 'u1' }] : []; // the gate's row check
        return db.draft ? [db.draft] : []; // readDraft
      }
      if (method === 'PATCH') { db.draft = { ...db.draft, ...init.body }; return [db.draft]; }
      return [{ ...init.body }];
    }
    if (table === 'ios_purchases') return db.apple;
    if (table === 'site_owners') return db.owners;
    return [];
  },
}));
vi.mock('../../lib/account/kind.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/account/kind.js')>()),
  accountKind: async () => { db.kindCalls++; if (db.kindFails) throw new Error('db'); return db.kind; },
}));
vi.mock('../../lib/bookings/rateLimit.js', async (orig) => ({ ...(await orig<typeof import('../../lib/bookings/rateLimit.js')>()), iosLimiter: { allow: async () => true } }));
vi.mock('../../lib/account/blocked.js', () => ({ reportBlocked: vi.fn(async () => {}) }));
vi.mock('../../lib/ios/planFlow.js', async (orig) => ({ ...(await orig<typeof import('../../lib/ios/planFlow.js')>()), livePlanDeps: () => db.planDeps }));

import draftHandler from '../../api/web-app/draft.js';
import publishHandler from '../../api/web-app/publish.js';
import keptCopyHandler from '../../api/account/kept-copy.js';
import planHandler from '../../api/shop/plan.js';
import meHandler from '../../api/web-app/me.js';
import { getPlan, type PlanDeps } from '../../lib/ios/planFlow.js';
import { viewOnlyFromPlan } from '../../lib/account/webViewOnly.js';
import { webPublishInProgress } from '../../lib/account/webInflight.js';
import { runIosPublish, type PublishDeps } from '../../lib/ios/publishFlow.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import { checkTie, mayTakePurchase, type MayTakeDeps } from '../../lib/account/mayTake.js';
import type { GuardMode } from '../../lib/account/sites.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import { enrollSignups, sweepSignupNudges, HOUR, type NudgeRow, type SignupNudgeDeps } from '../../lib/webApp/signupNudges.js';
import { fakePurchasesDb } from '../ios/fakePurchasesDb.js';
import { fakeSites } from './fakes/sites.js';

const res = () => {
  const r: any = { code: 0, body: null, headers: {} };
  r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.send = (b: any) => { r.body = b; return r; };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; }; r.end = () => r; return r;
};
const HDR = { 'x-pb-build': '66' };
const call = async (h: any, method: string, headers: any = {}, body?: any) => { const r = res(); await h({ method, headers: { authorization: 'Bearer t', ...headers }, body, query: {} }, r); return r; };
const draft = (method: string, headers: any = {}, body?: any) => call(draftHandler, method, headers, body);
const site = (shopName = 'Fresh Cuts') => ({ shopName, area: 'Brooklyn', phone: '555', hero: { heading: 'H', tagline: 'T', imageUrl: '' }, about: { heading: 'A', description: ['d'], imageUrl: '' }, services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' }], gallery: [], craftImages: [], staff: [], contact: { address: '1 Main St', email: 'a@b.co' } });
// An unpaid web draft: never published, no live address, no lease.
const webDraft = () => ({ user_id: 'u1', environment: 'test', draft_id: 'd1', revision: 1, site_data: { ...site('Web Cuts'), source: 'web-app' }, deployed_url: null, published_binding: null, updated_at: '2026-12-01T10:00:00.000Z', suspended: false, latest_intent_id: null, publish_lease: null, lease_until: null });
const put = (over: any = {}) => ({ id: 'd1', expectedRevision: 1, site_data: site('Phone Cuts'), ...over });
const writes = () => db.calls.filter((c) => c.method !== 'GET');
const unpaidReads = () => db.calls.filter((c) => c.path.startsWith('ios_purchases') || c.path.startsWith('site_owners') || (c.path.startsWith('web_app_drafts') && c.path.includes('select=user_id')));
const BASE_ENV: Record<string, string> = {
  WEB_APP_RELIABILITY: '1', WEB_APP_CHECKOUT: '1', WEB_APP_ENTITLEMENTS: '1', STRIPE_WEBAPP_SECRET_KEY: 'sk_test_x', ACCOUNT_DRAFTS_IOS: 'all',
  ACCOUNT_PLAN_V2: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'k', UNPAID_DRAFT_SHARE: '1', ONE_SITE_GUARD: '1',
};
const stub = (env: Record<string, string>) => { vi.unstubAllEnvs(); for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v); };

beforeEach(() => {
  stub(BASE_ENV);
  Object.assign(db, { calls: [], draft: webDraft(), vanish: false, kind: 'neither', kindFails: false, kindCalls: 0, apple: [], owners: [], fail: '', planDeps: null, uid: 'u1' });
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('switch off: the draft route answers exactly as today', () => {
  for (const value of ['', '0', 'true', 'on']) {
    it(`UNPAID_DRAFT_SHARE=${JSON.stringify(value)}: a native GET and PUT of an unpaid web account are 403 not-account-mode, nothing new is read, nothing written`, async () => {
      vi.stubEnv('UNPAID_DRAFT_SHARE', value);
      const g = await draft('GET', HDR);
      const p = await draft('PUT', HDR, put());
      expect([g.code, g.body, p.code, p.body]).toEqual([403, { error: 'not-account-mode' }, 403, { error: 'not-account-mode' }]);
      expect(db.calls).toEqual([]); // the kind is the only read (mocked), as before
      expect(db.kindCalls).toBe(2);
    });
  }
  it('a browser (no header) is never asked anything, switch on or off: same answers, same database calls', async () => {
    const seen: string[] = [];
    for (const value of ['', '1']) {
      vi.stubEnv('UNPAID_DRAFT_SHARE', value);
      db.calls = []; db.draft = webDraft();
      const g = await draft('GET');
      const p = await draft('PUT', {}, put());
      seen.push(JSON.stringify({ g: [g.code, g.body], p: [p.code, p.body.draft?.revision], calls: db.calls.map((c) => [c.path, c.method, c.body && Object.keys(c.body).sort()]) }));
    }
    expect(seen[0]).toBe(seen[1]);
    expect(db.kindCalls).toBe(0);
  });
});

for (const guard of ['alert', '1']) {
  describe(`switch on, ONE_SITE_GUARD=${guard}`, () => {
    beforeEach(() => vi.stubEnv('ONE_SITE_GUARD', guard));

    it('allowed (kind neither, a draft row, no Apple row, no site_owners row): GET returns the draft, the kind is read once', async () => {
      const g = await draft('GET', HDR);
      expect(g.code).toBe(200);
      expect(g.body).toEqual({ draft: { id: 'd1', site_data: webDraft().site_data, updated_at: '2026-12-01T10:00:00.000Z', deployed_url: null, revision: 1, webBinding: null } });
      expect(g.headers['Cache-Control']).toBe('no-store');
      expect(db.kindCalls).toBe(1);
      expect(unpaidReads().map((c) => c.path.split('?')[0])).toEqual(['web_app_drafts', 'ios_purchases', 'site_owners']);
      expect(writes()).toEqual([]);
    });

    it('PUT saves the next revision, stamped source web-app, never a live address or a lease; a stale revision is 409; the same content again writes nothing', async () => {
      const p = await draft('PUT', HDR, put());
      expect(p.code).toBe(200);
      expect(p.body.draft).toMatchObject({ id: 'd1', revision: 2, deployed_url: null, webBinding: null });
      expect(p.body.draft.site_data).toEqual({ ...site('Phone Cuts'), source: 'web-app' });
      expect(p.body.seoProblems).toEqual([]);
      const [w] = writes();
      expect(w.method).toBe('PATCH');
      expect(w.path).toBe('web_app_drafts?user_id=eq.u1&environment=eq.test&revision=eq.1');
      expect(Object.keys(w.body).sort()).toEqual(['draft_id', 'environment', 'revision', 'site_data', 'updated_at', 'user_id']);
      db.calls = [];
      const stale = await draft('PUT', HDR, put({ site_data: site('Other') }));
      expect(stale.code).toBe(409);
      expect(stale.body).toMatchObject({ error: 'draft_changed', draft: { revision: 2 } });
      expect(writes()).toEqual([]);
      const same = await draft('PUT', HDR, put({ expectedRevision: 2 }));
      expect([same.code, same.body.draft.revision]).toEqual([200, 2]);
      expect(writes()).toEqual([]);
    });

    const refused = async (why: string, status = 403, body: any = { error: 'not-account-mode' }) => {
      db.calls = [];
      const g = await draft('GET', HDR);
      const p = await draft('PUT', HDR, put());
      expect([g.code, g.body], why).toEqual([status, body]);
      expect([p.code, p.body], why).toEqual([status, body]);
      expect(writes(), why).toEqual([]);
    };

    it('kind apple or mixed: today\'s 403, and the unpaid rows are never read', async () => {
      for (const kind of ['apple', 'mixed']) { db.kind = kind; await refused(kind); expect(unpaidReads()).toEqual([]); }
    });
    it('kind web: web-only is today\'s 403 (nothing new read); covered by the rollout it is account mode as today', async () => {
      db.kind = 'web';
      vi.stubEnv('ACCOUNT_DRAFTS_IOS', '');
      await refused('web-only');
      expect(unpaidReads()).toEqual([]);
      vi.stubEnv('ACCOUNT_DRAFTS_IOS', 'all'); db.calls = [];
      expect((await draft('GET', HDR)).code).toBe(200);
      expect(unpaidReads()).toEqual([]);
    });
    it('an Apple purchase row of any state or environment (a Sandbox one too): today\'s 403', async () => {
      for (const environment of ['Production', 'Sandbox']) {
        db.apple = [{ original_transaction_id: '2000000123' }];
        await refused(`apple row ${environment}`);
      }
    });
    it('a site_owners row (legacy, or a web-app publish): today\'s 403', async () => {
      for (const checkout of [null, 'webapp:sub_1']) { db.owners = [{ slug: 'old-cuts', checkout_session_id: checkout }]; await refused(`owner ${checkout}`); }
    });
    it('no draft row (an account that never started on the web): today\'s 403, and a PUT never creates one', async () => {
      db.draft = null;
      await refused('no draft');
    });
    it('a failed read of the draft row, the Apple rows or site_owners: today\'s 403', async () => {
      for (const part of ['select=user_id', 'ios_purchases', 'site_owners']) { db.fail = part; await refused(part); }
    });
    it('a failed kind read: today\'s 503 (unchanged), and the unpaid rows are never read', async () => {
      db.kindFails = true;
      await refused('kind', 503, { error: 'temporarily-unavailable' });
      expect(unpaidReads()).toEqual([]);
    });
    it('the draft row vanished between the check and the read: 403, and the PUT inserts nothing', async () => {
      db.draft = null; db.vanish = true;
      await refused('vanished');
    });

    it('publish and kept copies stay refused (403 not-account-mode), nothing written', async () => {
      db.calls = [];
      const pub = await call(publishHandler, 'POST', HDR, { draftId: 'd1', revision: 1, bookingChoice: 'call', ownBookingUrl: '' });
      expect([pub.code, pub.body]).toEqual([403, { error: 'not-account-mode' }]);
      const kept = await call(keptCopyHandler, 'POST', HDR, { kind: 'phone-draft', siteData: site() });
      expect([kept.code, kept.body]).toEqual([403, { error: 'not-account-mode' }]);
      expect(writes()).toEqual([]);
      expect(unpaidReads()).toEqual([]);
    });
  });
}

// ---------- GET /api/shop/plan ----------
const planOf = (kind: string, siteMode = 'device') => ({ kind, siteMode, source: null, status: null, site: null, legacy: false, holderPurchaseEnded: false, tier: null, active: false, paymentProblem: false, appleGrace: false, appleRetry: false, test: false, webSite: null, appleAlsoPaysCard: false }) as any;
const planDeps = (over: Partial<PlanDeps> = {}): PlanDeps => ({
  getUser: async () => ({ id: 'u1', email: 'o@example.com', fullName: null }),
  shopByOwner: async () => null, purchase: async () => null, purchasesOfUser: async () => [], webEntitlementOf: async () => null,
  verify: async () => { throw new Error('no'); }, upsertVerified: async () => { throw new Error('no'); }, setShopOtid: async () => 'ok', setUserIfUnlinked: async () => true,
  memberProfileLive: async () => true, accountPlan: async () => planOf('neither'), now: () => 1_800_000_000_000, ...over,
});

describe('GET /api/shop/plan: capabilities.unpaidWebDraft', () => {
  it('kind neither and allowed: true; not allowed, a failed check, or no dep: the field is absent and the rest is identical', async () => {
    const plain = await getPlan('Bearer x', planDeps());
    expect((plain.body as any).capabilities).toEqual({ memberProfile: true, siteMode: 'device' });
    const yes = await getPlan('Bearer x', planDeps({ unpaidWebDraft: async () => true }));
    expect((yes.body as any).capabilities).toEqual({ memberProfile: true, siteMode: 'device', unpaidWebDraft: true });
    expect({ ...(yes.body as any), capabilities: undefined }).toEqual({ ...(plain.body as any), capabilities: undefined });
    for (const dep of [async () => false, async () => { throw new Error('db'); }]) {
      expect(JSON.stringify(await getPlan('Bearer x', planDeps({ unpaidWebDraft: dep })))).toBe(JSON.stringify(plain));
    }
  });
  it('asked only for the kind neither from the plan answer: web, apple, mixed, a failed plan read (siteMode unknown) and ACCOUNT_PLAN_V2 off never ask', async () => {
    const ask = vi.fn(async () => true);
    for (const kind of ['web', 'apple', 'mixed']) {
      const r = await getPlan('Bearer x', planDeps({ accountPlan: async () => planOf(kind, kind === 'web' ? 'account' : 'device'), unpaidWebDraft: ask }));
      expect('unpaidWebDraft' in (r.body as any).capabilities).toBe(false);
    }
    const unknown = await getPlan('Bearer x', planDeps({ accountPlan: async () => { throw new Error('db'); }, unpaidWebDraft: ask }));
    expect((unknown.body as any).capabilities).toEqual({ memberProfile: true, siteMode: 'unknown' });
    vi.stubEnv('ACCOUNT_PLAN_V2', '');
    const off = await getPlan('Bearer x', planDeps({ unpaidWebDraft: ask }));
    expect(JSON.stringify(off)).toBe(JSON.stringify(await getPlan('Bearer x', planDeps())));
    expect(ask).not.toHaveBeenCalled();
  });
  it('without the member-profile probe the field joins the existing capabilities; with neither there is still no capabilities object', async () => {
    const r = await getPlan('Bearer x', planDeps({ memberProfileLive: undefined, unpaidWebDraft: async () => true }));
    expect((r.body as any).capabilities).toEqual({ siteMode: 'device', unpaidWebDraft: true });
    vi.stubEnv('ACCOUNT_PLAN_V2', '');
    const none = await getPlan('Bearer x', planDeps({ memberProfileLive: undefined, unpaidWebDraft: async () => true }));
    expect('capabilities' in (none.body as any)).toBe(false);
  });

  const planGet = (headers: any = {}) => call(planHandler, 'GET', headers);
  it('the route wires the check only for a native caller with the switch on, reusing the plan answer\'s kind', async () => {
    db.planDeps = planDeps();
    const native = await planGet(HDR);
    expect(native.code).toBe(200);
    expect(native.body.capabilities).toEqual({ memberProfile: true, siteMode: 'device', unpaidWebDraft: true });
    expect(native.headers['Cache-Control']).toBe('no-store');
    expect(db.kindCalls).toBe(0);
    expect(unpaidReads().map((c) => c.path.split('?')[0])).toEqual(['web_app_drafts', 'ios_purchases', 'site_owners']);
    for (const [why, headers, share] of [['browser', {}, '1'], ['switch off', HDR, '']] as const) {
      vi.stubEnv('UNPAID_DRAFT_SHARE', share); db.calls = [];
      const r = await planGet(headers);
      expect(r.body.capabilities, why).toEqual({ memberProfile: true, siteMode: 'device' });
      expect(db.calls, why).toEqual([]);
    }
  });
  it('the route leaves the field out for an account with an Apple row, a site_owners row, no draft, or a failed read', async () => {
    db.planDeps = planDeps();
    const cases: [string, () => void][] = [
      ['apple', () => { db.apple = [{ original_transaction_id: '1' }]; }], ['owner', () => { db.owners = [{ slug: 'x' }]; }],
      ['no draft', () => { db.draft = null; }], ['read fails', () => { db.fail = 'site_owners'; }],
    ];
    for (const [why, set] of cases) {
      Object.assign(db, { draft: webDraft(), apple: [], owners: [], fail: '' }); set();
      const r = await planGet(HDR);
      expect([r.code, r.body.capabilities], why).toEqual([200, { memberProfile: true, siteMode: 'device' }]);
    }
  });
});

// ---------- /me viewOnly.oldDraft (4a) ----------
describe('/me viewOnly.oldDraft after an Apple payment (4a)', () => {
  const plan = (slug: string | null = 'fresh-cuts') => ({ ...planOf('apple'), site: slug ? { slug, url: `https://${slug}.example`, holder: 'apple' } : null, tier: 'website' });
  const deps = (updatedAt: string | null | undefined, purchases: any[] = [{ site_slug: 'fresh-cuts', environment: 'Production', published_at: '2026-12-01T12:00:00.000Z' }]) => ({
    oldDraft: vi.fn(async () => true),
    draftRow: vi.fn(async () => (updatedAt === undefined ? null : { updatedAt })),
    applePurchases: vi.fn(async () => purchases),
  });
  const old = async (d: ReturnType<typeof deps>, p = plan()) => (await viewOnlyFromPlan(p as any, 'u1', 'Production', d))!.oldDraft;

  it('switch off: today\'s read (a draft row exists), nothing new read', async () => {
    vi.stubEnv('UNPAID_DRAFT_SHARE', '');
    const d = deps('2026-12-01T11:00:00.000Z');
    expect(await old(d)).toBe(true);
    expect(d.oldDraft).toHaveBeenCalledWith('u1', 'live');
    expect(d.draftRow).not.toHaveBeenCalled(); expect(d.applePurchases).not.toHaveBeenCalled();
  });
  it('switch on: a draft saved no later than the Apple publish is not an old draft; a later one is', async () => {
    expect(await old(deps('2026-12-01T11:00:00.000Z'))).toBe(false);
    expect(await old(deps('2026-12-01T12:00:00.000Z'))).toBe(false);
    expect(await old(deps('2026-12-01T12:00:01.000Z'))).toBe(true);
    const d = deps('2026-12-01T11:00:00.000Z');
    await old(d);
    expect(d.draftRow).toHaveBeenCalledWith('u1', 'live'); expect(d.oldDraft).not.toHaveBeenCalled();
  });
  it('switch on: no draft row is false (as today); anything that cannot be compared keeps today\'s true', async () => {
    expect(await old(deps(undefined))).toBe(false);
    expect(await old(deps(null))).toBe(true);
    expect(await old(deps('junk'))).toBe(true);
    expect(await old(deps('2026-12-01T11:00:00.000Z', [{ site_slug: 'fresh-cuts', environment: 'Production', published_at: null }]))).toBe(true);
    expect(await old(deps('2026-12-01T11:00:00.000Z', [{ site_slug: 'other', environment: 'Production', published_at: '2026-12-01T12:00:00.000Z' }]))).toBe(true);
    // On Production a Sandbox row never decides (the DECISION reading).
    expect(await old(deps('2026-12-01T11:00:00.000Z', [{ site_slug: 'fresh-cuts', environment: 'Sandbox', published_at: '2026-12-01T12:00:00.000Z' }]))).toBe(true);
  });
  it('switch on: no Apple address, or deps without the new reader: today\'s read', async () => {
    const a = deps('2026-12-01T11:00:00.000Z');
    expect(await old(a, plan(null))).toBe(true);
    expect(a.oldDraft).toHaveBeenCalled(); expect(a.draftRow).not.toHaveBeenCalled();
    const only = { oldDraft: vi.fn(async () => true) };
    expect((await viewOnlyFromPlan(plan() as any, 'u1', 'Production', only))!.oldDraft).toBe(true);
    expect(only.oldDraft).toHaveBeenCalled();
  });
  it('a failed read throws (so /me leaves viewOnly out, as today)', async () => {
    const d = deps('2026-12-01T11:00:00.000Z');
    d.draftRow.mockRejectedValueOnce(new Error('db'));
    await expect(viewOnlyFromPlan(plan() as any, 'u1', 'Production', d)).rejects.toThrow('db');
  });
  it('GET /api/web-app/me with the live readers: today\'s true with the switch off; false after the shared draft was published; a failed draft read leaves viewOnly out', async () => {
    vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
    const applePublished = (published_at: string) => [{ original_transaction_id: '2000000999', product_id: 'com.ibrahim1774.aibarber.hosting.monthly', environment: 'Production', expires_at: '2027-01-01T00:00:00.000Z', revoked_at: null, taken_down_at: null, last_notification: null, site_slug: 'fresh-cuts', published_at, removed_at: null, user_id: 'u1' }];
    const me = async () => (await call(meHandler, 'GET')).body;
    db.apple = applePublished('2026-12-01T12:00:00.000Z'); // the draft was last saved at 10:00
    vi.stubEnv('UNPAID_DRAFT_SHARE', '');
    expect((await me()).viewOnly).toMatchObject({ reason: 'apple', site: { slug: 'fresh-cuts' }, oldDraft: true });
    vi.stubEnv('UNPAID_DRAFT_SHARE', '1');
    expect((await me()).viewOnly).toMatchObject({ reason: 'apple', oldDraft: false });
    db.apple = applePublished('2026-12-01T09:00:00.000Z'); // a web save after the Apple publish
    expect((await me()).viewOnly.oldDraft).toBe(true);
    db.fail = 'select=updated_at';
    const failed = await me();
    expect('viewOnly' in failed).toBe(false);
    expect(failed.priceGroup).toBe('base');
  });
});

// ---------- 4b: the shared draft never blocks the Apple first publish ----------
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f'; // the iOS publish links only a verified UUID account
const OTID = '2000000123';
const PRODUCT = 'com.ibrahim1774.aibarber.hosting.monthly';
const EXPIRES = '2027-01-01T00:00:00.000Z';
const TX: VerifiedTx = { originalTransactionId: OTID, transactionId: '2000000555', latestTransactionId: '2000000555', productId: PRODUCT, environment: 'Production', expiresAt: Date.parse(EXPIRES), revoked: false, status: 1, productPurchasedAt: Date.now() - 1000 };
const unlinked = { original_transaction_id: OTID, product_id: PRODUCT, environment: 'Production', site_slug: null, user_id: null, expires_at: EXPIRES, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null };

describe('4b: an Apple first publish is never refused because of the shared draft', () => {
  for (const [guard, mode] of [['alert', 'alert'], ['1', 'enforce']] as [string, GuardMode][]) {
    it(`ONE_SITE_GUARD=${guard}: after a native unpaid PUT, the draft row holds no lease, nothing is "in progress", and the publish goes live`, async () => {
      vi.stubEnv('ONE_SITE_GUARD', guard);
      db.uid = USER; db.draft = { ...webDraft(), user_id: USER };
      // 1. The phone saves the shared draft (the real route).
      expect((await draft('PUT', HDR, put())).code).toBe(200);
      for (const w of writes()) for (const k of ['publish_lease', 'lease_until', 'latest_intent_id', 'suspended']) expect(Object.keys(w.body ?? {})).not.toContain(k);
      const after = db.draft;
      // 2. The only draft read on the Apple publish path (lib/account/webInflight.ts: the lease) over that row.
      const inflight = (uid: string, env: 'Production' | 'Sandbox') => webPublishInProgress(uid, env, { intents: async () => [], lease: async () => ({ publish_lease: after.publish_lease ?? null, lease_until: after.lease_until ?? null }), now: () => Date.now() });
      expect(await inflight(USER, 'Production')).toBe(false);
      // 3. The Apple first publish, with the real tie decision for a kind 'neither' account (mayTake reads no draft) and the worst case for the
      //    address: the account's own UNPUBLISHED web row (a lapsed card payer's failed first web publish), which is adopted only when nothing is in progress.
      const ownWebRow = { user_id: USER, environment: 'Production' as const, slug: 'old-web', holder: 'web' as const, published_once: false };
      const publish = async (seed: typeof ownWebRow[], lease: { publish_lease: string | null; lease_until: string | null }) => {
        const f = fakeSites(seed);
        const pdb = fakePurchasesDb([{ ...unlinked }]);
        const mt: MayTakeDeps = {
          kindDeps: { webSites: async () => [], applePurchases: async () => [], entitlements: async () => [] },
          env: () => 'Production', address: (uid, env) => f.deps.get(uid, env), purchase: async () => ({ original_transaction_id: OTID, user_id: null, environment: 'Production' }),
          purchaseOfSlug: async () => null, isFree: async () => false,
        };
        const asked = vi.fn((uid: string, env: 'Production' | 'Sandbox') => webPublishInProgress(uid, env, { intents: async () => [], lease: async () => lease, now: () => Date.now() }));
        const deps: PublishDeps = {
          verify: vi.fn(async () => TX), repo: supabasePurchases(pdb.client), isTaken: vi.fn(async () => false), writePending: vi.fn(async () => {}),
          publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }) as any),
          readPending: vi.fn(async () => null), userOf: vi.fn(async (t: string) => (t === 'tok' ? { id: USER } : null)),
          now: () => Date.now(), guardMode: () => mode, sites: f.deps, webPublishInProgress: asked,
          tie: (uid, otid, where) => checkTie(uid, otid, where, { mode: () => mode, mayTake: (u, o, m) => mayTakePurchase(u, o, mt, { guard: m }), report: async () => {} }),
        };
        const r = await runIosPublish({ transactionId: '2000000555', siteData: site() } as any, deps, { authorization: 'Bearer tok' });
        return { r, f, pdb, asked };
      };
      const sharedLease = { publish_lease: after.publish_lease ?? null, lease_until: after.lease_until ?? null };
      for (const seed of [[], [ownWebRow]]) {
        const { r, f, pdb, asked } = await publish(seed, sharedLease);
        expect(r.status, `seed ${seed.length}`).toBe(200);
        expect(f.rows).toMatchObject([{ user_id: USER, slug: 'fresh-cuts', holder: 'apple', published_once: true }]);
        expect(pdb.row(OTID)).toMatchObject({ user_id: USER, site_slug: 'fresh-cuts' });
        expect(asked).toHaveBeenCalledTimes(seed.length); // the lease is read only when the account holds its own unpublished web row
      }
      // Control: only a live WEB PUBLISH lease (publishJobs claim, never a draft save) can hold the Apple publish back, at 1 (alert records and goes on).
      const live = await publish([ownWebRow], { publish_lease: 'job-token', lease_until: new Date(Date.now() + 60_000).toISOString() });
      expect(live.r.status).toBe(mode === 'enforce' ? 409 : 200);
    });
  }
});

// ---------- nudges ----------
describe('signup nudges: a native PUT on an unpaid draft adds no new nudge candidate, and an Apple payment stops the nudges', () => {
  const NOW = Date.parse('2026-11-10T12:00:00Z');
  const ago = (ms: number) => new Date(NOW - ms).toISOString();
  const ENV = { WEB_APP_NUDGES: '1', WEB_APP_NUDGES_SINCE: '2026-11-01T00:00:00Z', WEB_APP_NUDGE_SECRET: 's', RESEND_API_KEY: 'k' };
  const row = (o: Partial<NudgeRow> = {}): NudgeRow => ({ user_id: 'u1', environment: 'test', signup_at: ago(2 * HOUR), email: 'jake@gmail.com', step1_sent_at: null, step2_sent_at: null, step3_sent_at: null, claimed_step: null, claimed_at: null, stopped_at: null, stop_reason: null, ...o });
  const make = (rows: Map<string, NudgeRow>, flags: { ios?: boolean } = {}) => {
    const calls: string[] = [];
    const sent: string[] = [];
    const deps: SignupNudgeDeps = {
      recentUsers: async () => [], recentDrafts: async () => ['u1'], // the phone's save bumped updated_at, so u1 is a recent draft owner
      nudgeRows: async (ids) => ids.map((i) => rows.get(i)).filter(Boolean) as NudgeRow[],
      activeRows: async () => [...rows.values()].filter((r) => !r.stopped_at),
      insertRow: async (r) => { calls.push('insert'); rows.set(r.user_id, row({ ...r })); },
      claim: async (uid, step) => { const r = rows.get(uid)!; if (r.stopped_at || r.claimed_at) return null; r.claimed_step = step; r.claimed_at = 'x'; return { ...r }; },
      release: async (uid) => { const r = rows.get(uid)!; r.claimed_at = null; r.claimed_step = null; },
      markSent: async () => {}, stop: async (uid, reason) => { calls.push('stop:' + reason); const r = rows.get(uid)!; r.stopped_at = 'now'; r.stop_reason = reason; },
      stampChecked: async () => {},
      adminUser: async () => ({ email: 'jake@gmail.com', emailConfirmedAt: ago(10 * HOUR), createdAt: ago(2 * HOUR), lastSignInAt: ago(2 * HOUR), name: 'Jake Lee' }),
      draftInfo: async () => ({ updatedAt: ago(1 * HOUR), deployedUrl: null, shopName: 'Web Cuts' }),
      isEntitled: async () => false, stripePaid: async () => false, appStoreState: async () => null, hasIosPurchase: async () => { calls.push('ios'); return !!flags.ios; },
      hasLegacySite: async () => false, isFree: async () => false, isPublished: async () => false, hasWebSignal: async () => true,
      isSuppressed: async () => false, hasMx: async () => true,
      send: async (to) => { sent.push(to); return 'msg'; }, now: () => NOW, sleep: async () => {},
    };
    return { deps, calls, sent };
  };
  it('the account already has its nudge row (it signed up on the web): the bumped draft inserts nothing', async () => {
    const rows = new Map([['u1', row()]]);
    const m = make(rows);
    expect(await enrollSignups(m.deps, { since: Date.parse(ENV.WEB_APP_NUDGES_SINCE) })).toEqual({ enrolled: 0, errors: 0 });
    expect(m.calls).not.toContain('insert');
  });
  it('no nudge row: the bumped draft enrols the account exactly as a browser save would; an account older than the 7-day window is born stopped', async () => {
    const rows = new Map<string, NudgeRow>();
    const m = make(rows);
    m.deps.adminUser = async () => ({ email: 'jake@gmail.com', emailConfirmedAt: ago(180 * HOUR), createdAt: ago(180 * HOUR), lastSignInAt: ago(2 * HOUR), name: 'Jake Lee' });
    expect(await enrollSignups(m.deps, { since: Date.parse(ENV.WEB_APP_NUDGES_SINCE) })).toEqual({ enrolled: 1, errors: 0 });
    expect(rows.get('u1')).toMatchObject({ stopped_at: expect.any(String), stop_reason: 'expired' });
  });
  it('after an Apple payment (an ios_purchases row) the account is stopped as not_web and never mailed', async () => {
    const rows = new Map([['u1', row()]]);
    const m = make(rows, { ios: true });
    await sweepSignupNudges(m.deps, { mode: 'test', env: ENV });
    expect(m.calls).toContain('ios');
    expect(m.calls).toContain('stop:not_web');
    expect(m.sent).toEqual([]);
    expect(rows.get('u1')!.stop_reason).toBe('not_web');
  });
});
