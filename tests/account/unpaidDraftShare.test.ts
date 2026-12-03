// UNPAID_DRAFT_SHARE (plan 2026-12-01, item C1): an unpaid account that STARTED on the web shares its one web draft with the phone, which stays in
// device mode. The draft route, the plan answer, /me's oldDraft and the 4b check (the shared draft never blocks the Apple first publish).
// The fakes sit at the database boundary (sbRest), the kind (accountKind) and the plan readers; the handlers and the gate are the real code.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  calls: [] as { path: string; method: string; body?: any }[],
  draft: null as any, vanish: false, kind: 'neither' as string, kindFails: false, kindCalls: 0,
  apple: [] as any[], owners: [] as any[], fail: '', planDeps: null as any, uid: 'u1',
}));
// The fake answers reads like PostgREST: a row is returned only when it passes the query's eq / in / is filters, so a dropped or added
// filter (user_id, environment) really changes what the code sees. Any other operator fails the test loudly.
const rowMatches = vi.hoisted(() => (row: any, path: string): boolean => {
  for (const [k, v] of new URLSearchParams(path.split('?')[1] ?? '')) {
    if (['select', 'limit', 'order', 'offset', 'on_conflict'].includes(k)) continue;
    const m = /^(eq|in|is)\.(.*)$/.exec(v);
    if (!m) throw new Error(`fake sbRest: unknown filter ${k}=${v}`);
    const [, op, arg] = m;
    if (op === 'eq' && String(row[k]) !== arg) return false;
    if (op === 'in' && !arg.replace(/^\(|\)$/g, '').split(',').includes(String(row[k]))) return false;
    if (op === 'is' && !(arg === 'null' ? row[k] == null : String(row[k]) === arg)) return false;
  }
  return true;
});
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  // webAppCheckoutOn is the real one (WEB_APP_CHECKOUT === '1'; BASE_ENV sets it), so a test can turn the draft route off.
  webAppCors: () => false, webAppEntitlementsOn: () => true,
  callerFrom: async () => ({ id: db.uid, email: 'o@example.com' }),
  stripeCall: async () => { throw new Error('Stripe must not be called'); },
  sbRest: async (path: string, init: any = {}) => {
    const method = init.method ?? 'GET';
    db.calls.push({ path, method, body: init.body });
    if (db.fail && method === 'GET' && path.includes(db.fail)) throw Object.assign(new Error('supabase 500'), { status: 500 });
    const table = path.split('?')[0];
    if (table === 'web_app_drafts') {
      if (method === 'GET') {
        if (db.vanish && path.includes('select=user_id')) return [{ user_id: db.uid }]; // the gate saw the row, then it vanished
        return db.draft && rowMatches(db.draft, path) ? [db.draft] : [];
      }
      if (method === 'PATCH') { db.draft = { ...db.draft, ...init.body }; return [db.draft]; }
      return [{ ...init.body }];
    }
    if (table === 'ios_purchases' && method === 'GET') return db.apple.filter((r) => rowMatches(r, path));
    if (table === 'site_owners' && method === 'GET') return db.owners.filter((r) => rowMatches(r, path));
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
import { draftRouteOn, unpaidDraftAllowed } from '../../lib/account/siteMode.js';
import { reliabilityOn } from '../../lib/webApp/reliability.js';
import { webAppCheckoutOn } from '../../lib/webApp/webAppServer.js';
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
const gateReads = (uid: string, mode: 'live' | 'test') => [
  `web_app_drafts?user_id=eq.${uid}&environment=eq.${mode}&select=user_id&limit=1`,
  `ios_purchases?user_id=eq.${uid}&environment=${mode === 'live' ? 'eq.Production' : 'in.(Production,Sandbox)'}&select=original_transaction_id&limit=1`,
  `site_owners?user_id=eq.${uid}&select=slug&limit=1`,
];
const GATE_READS_TEST = gateReads('u1', 'test');
// An ios_purchases row of the account (any state: `over` sets it ended, revoked, unlinked from a site...).
const appleRow = (environment: string, over: any = {}) => ({ original_transaction_id: '2000000123', user_id: 'u1', environment, product_id: 'com.ibrahim1774.aibarber.hosting.monthly', expires_at: '2027-01-01T00:00:00.000Z', revoked_at: null, site_slug: null, published_at: null, ...over });
const STATES: [string, any][] = [['live', {}], ['ended', { expires_at: '2026-01-01T00:00:00.000Z' }], ['revoked', { revoked_at: '2026-06-01T00:00:00.000Z' }], ['published', { site_slug: 'fresh-cuts', published_at: '2026-11-01T00:00:00.000Z' }]];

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
      // The exact reads: the draft row of THIS account in THIS Stripe mode; the App Store rows the DECISION kind counts (a test key counts
      // Production and Sandbox rows); the account's site_owners rows.
      expect(unpaidReads().map((c) => c.path)).toEqual(GATE_READS_TEST);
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
    it('test key (Sandbox deployment, which counts Production and Sandbox rows): an Apple purchase row of any state is today\'s 403', async () => {
      for (const environment of ['Production', 'Sandbox']) {
        for (const [state, over] of STATES) {
          db.apple = [appleRow(environment, over)];
          await refused(`apple row ${environment} ${state}`);
          expect(db.calls.filter((c) => c.path.startsWith('ios_purchases')).map((c) => c.path)).toEqual([GATE_READS_TEST[1], GATE_READS_TEST[1]]);
        }
      }
    });
    it('rows of ANOTHER account (an Apple purchase, a site_owners row, a draft) never count: allowed', async () => {
      db.apple = [appleRow('Production', { user_id: 'u2' })];
      db.owners = [{ user_id: 'u2', slug: 'old-cuts', checkout_session_id: null }];
      expect((await draft('GET', HDR)).code).toBe(200);
      db.draft = { ...webDraft(), user_id: 'u2' }; db.calls = [];
      await refused('only another account has a draft');
      expect(unpaidReads()[0].path).toBe(GATE_READS_TEST[0]);
    });
    it('a site_owners row (legacy, or a web-app publish): today\'s 403', async () => {
      for (const checkout of [null, 'webapp:sub_1']) { db.owners = [{ user_id: 'u1', slug: 'old-cuts', checkout_session_id: checkout }]; await refused(`owner ${checkout}`); }
    });
    it('no draft row (an account that never started on the web): today\'s 403, and a PUT never creates one', async () => {
      db.draft = null;
      await refused('no draft');
    });

    describe('live key (Production deployment): only the App Store rows the DECISION kind counts', () => {
      const liveDraft = () => ({ ...webDraft(), environment: 'live' });
      beforeEach(() => { vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); db.draft = liveDraft(); });

      it('a Sandbox row of any state (TestFlight, App Review) never changes the answer: GET and PUT allowed, as with no row', async () => {
        for (const [state, over] of [['no row', null], ...STATES] as [string, any][]) {
          Object.assign(db, { draft: liveDraft(), calls: [], apple: over ? [appleRow('Sandbox', over)] : [] });
          const g = await draft('GET', HDR);
          const p = await draft('PUT', HDR, put());
          expect([g.code, g.body.draft?.id, p.code, p.body.draft?.revision], state).toEqual([200, 'd1', 200, 2]);
          expect(writes().map((w) => w.path), state).toEqual(['web_app_drafts?user_id=eq.u1&environment=eq.live&revision=eq.1']);
          expect(unpaidReads().map((c) => c.path).slice(0, 3), state).toEqual(gateReads('u1', 'live'));
        }
      });
      it('a Production row of any state: today\'s 403', async () => {
        for (const [state, over] of STATES) { db.apple = [appleRow('Production', over)]; await refused(`production ${state}`); }
      });
      it('a draft row only in the other Stripe mode (test): today\'s 403', async () => {
        db.draft = webDraft();
        await refused('test-mode draft on a live key');
      });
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

    // The share runs on the draft route, which answers 404 not_found before anything else unless WEB_APP_CHECKOUT and WEB_APP_RELIABILITY are
    // both '1' (api/web-app/draft.ts). With either off the plan answer must not offer a share the route cannot serve.
    it('the draft engine off (WEB_APP_CHECKOUT or WEB_APP_RELIABILITY not 1): the plan answer leaves unpaidWebDraft out and reads nothing; the draft route is today\'s 404', async () => {
      const off: [string, string][] = [['WEB_APP_RELIABILITY', ''], ['WEB_APP_RELIABILITY', '0'], ['WEB_APP_RELIABILITY', 'true'], ['WEB_APP_CHECKOUT', ''], ['WEB_APP_CHECKOUT', 'true']];
      for (const [name, value] of off) {
        const why = `${name}=${JSON.stringify(value)}`;
        stub({ ...BASE_ENV, ONE_SITE_GUARD: guard, [name]: value });
        Object.assign(db, { calls: [], draft: webDraft(), kindCalls: 0, planDeps: planDeps() });
        const plan = await call(planHandler, 'GET', HDR);
        expect([plan.code, plan.body.capabilities], why).toEqual([200, { memberProfile: true, siteMode: 'device' }]);
        expect(db.calls, why).toEqual([]);
        const g = await draft('GET', HDR);
        const p = await draft('PUT', HDR, put());
        expect([g.code, g.body, p.code, p.body], why).toEqual([404, { error: 'not_found' }, 404, { error: 'not_found' }]);
        expect(db.calls, why).toEqual([]);
        expect(db.kindCalls, why).toBe(0);
        // The gate itself, reading the same env object as the switch.
        const ok = { kind: async () => 'neither' as const, hasDraft: async () => true, hasApplePurchase: async () => false, hasSiteOwner: async () => false };
        stub({ ...BASE_ENV, ONE_SITE_GUARD: guard });
        expect(await unpaidDraftAllowed({ headers: HDR }, 'u1', { ...ok, env: { ...BASE_ENV, [name]: value } }), why).toBe(false);
        expect(await unpaidDraftAllowed({ headers: HDR }, 'u1', { ...ok, env: { ...BASE_ENV } }), why).toBe(true);
      }
      // Control: both on, the same account is offered the share and the draft route serves it. WEB_APP_ENTITLEMENTS is not one of the draft
      // route's switches (account mode needs it, the share does not): with it off the share is still offered and served.
      for (const entitlements of ['1', '']) {
        const why = `WEB_APP_ENTITLEMENTS=${JSON.stringify(entitlements)}`;
        const env = { ...BASE_ENV, ONE_SITE_GUARD: guard, WEB_APP_ENTITLEMENTS: entitlements };
        stub(env);
        Object.assign(db, { calls: [], draft: webDraft(), planDeps: planDeps() });
        expect((await call(planHandler, 'GET', HDR)).body.capabilities, why).toEqual({ memberProfile: true, siteMode: 'device', unpaidWebDraft: true });
        expect((await draft('GET', HDR)).code, why).toBe(200);
        expect(await unpaidDraftAllowed({ headers: HDR }, 'u1', { kind: async () => 'neither', hasDraft: async () => true, hasApplePurchase: async () => false, hasSiteOwner: async () => false, env }), why).toBe(true);
      }
    });
  });
}

it('the share\'s engine check is the draft route\'s own 404 test: draftRouteOn(env) === webAppCheckoutOn() && reliabilityOn() for every value', () => {
  const values = ['1', '', '0', 'true', ' 1', 'yes', undefined];
  for (const checkout of values) {
    for (const reliability of values) {
      vi.unstubAllEnvs();
      vi.stubEnv('WEB_APP_CHECKOUT', checkout as any); vi.stubEnv('WEB_APP_RELIABILITY', reliability as any);
      expect(draftRouteOn(), `${checkout} ${reliability}`).toBe(webAppCheckoutOn() && reliabilityOn());
      expect(draftRouteOn({ WEB_APP_CHECKOUT: checkout, WEB_APP_RELIABILITY: reliability }), `${checkout} ${reliability}`).toBe(webAppCheckoutOn() && reliabilityOn());
    }
  }
});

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
    expect(unpaidReads().map((c) => c.path)).toEqual(GATE_READS_TEST);
    for (const [why, headers, share] of [['browser', {}, '1'], ['switch off', HDR, '']] as const) {
      vi.stubEnv('UNPAID_DRAFT_SHARE', share); db.calls = [];
      const r = await planGet(headers);
      expect(r.body.capabilities, why).toEqual({ memberProfile: true, siteMode: 'device' });
      expect(db.calls, why).toEqual([]);
    }
  });
  it('the route leaves the field out for an account with an Apple row (test key: Production or Sandbox), a site_owners row, no draft, or a failed read', async () => {
    db.planDeps = planDeps();
    const cases: [string, () => void][] = [
      ['apple Production', () => { db.apple = [appleRow('Production', { expires_at: '2026-01-01T00:00:00.000Z' })]; }],
      ['apple Sandbox', () => { db.apple = [appleRow('Sandbox')]; }],
      ['owner', () => { db.owners = [{ user_id: 'u1', slug: 'x' }]; }],
      ['no draft', () => { db.draft = null; }], ['only another account has a draft', () => { db.draft = { ...webDraft(), user_id: 'u2' }; }],
      ['draft only in the other Stripe mode', () => { db.draft = { ...webDraft(), environment: 'live' }; }],
      ['read fails', () => { db.fail = 'site_owners'; }],
    ];
    for (const [why, set] of cases) {
      Object.assign(db, { draft: webDraft(), apple: [], owners: [], fail: '' }); set();
      const r = await planGet(HDR);
      expect([r.code, r.body.capabilities], why).toEqual([200, { memberProfile: true, siteMode: 'device' }]);
    }
    // Rows of another account never count.
    Object.assign(db, { draft: webDraft(), apple: [appleRow('Production', { user_id: 'u2' })], owners: [{ user_id: 'u2', slug: 'x' }], fail: '' });
    expect((await planGet(HDR)).body.capabilities).toEqual({ memberProfile: true, siteMode: 'device', unpaidWebDraft: true });
  });
  it('live key (Production deployment): a Sandbox row never removes the field, a Production row of any state does', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x');
    db.planDeps = planDeps();
    const liveDraft = { ...webDraft(), environment: 'live' };
    for (const [state, over] of STATES) {
      Object.assign(db, { draft: liveDraft, apple: [appleRow('Sandbox', over)], calls: [] });
      const yes = await planGet(HDR);
      expect(yes.body.capabilities, `Sandbox ${state}`).toEqual({ memberProfile: true, siteMode: 'device', unpaidWebDraft: true });
      expect(unpaidReads().map((c) => c.path), `Sandbox ${state}`).toEqual(gateReads('u1', 'live'));
      db.apple = [appleRow('Production', over)];
      expect((await planGet(HDR)).body.capabilities, `Production ${state}`).toEqual({ memberProfile: true, siteMode: 'device' });
    }
    Object.assign(db, { draft: webDraft(), apple: [] }); // a test-mode draft only
    expect((await planGet(HDR)).body.capabilities).toEqual({ memberProfile: true, siteMode: 'device' });
  });
});

// ---------- /me viewOnly.oldDraft: the switch never changes it (plan point 4a is not built) ----------
// 4a asked for oldDraft false when the draft was saved no later than the Apple publish. The server cannot tell a draft the phone shared from one it
// never saw (a native PUT stores the same `source: 'web-app'` as a browser save, and nothing records a phone read), so that time rule would hide a
// true "Edits you made here earlier were not published" from an account that never shared (an older build, or before the switch went on).
// The cautious note stays: oldDraft is today's answer whatever UNPAID_DRAFT_SHARE says.
describe('/me viewOnly.oldDraft: UNPAID_DRAFT_SHARE never changes it', () => {
  const plan = () => ({ ...planOf('apple'), site: { slug: 'fresh-cuts', url: 'https://fresh-cuts.example', holder: 'apple' }, tier: 'website' });
  const published = [{ site_slug: 'fresh-cuts', environment: 'Production', published_at: '2026-12-01T12:00:00.000Z' }];

  it('switch off or on: today\'s read only (a draft row in this Stripe mode), with the same answer', async () => {
    for (const value of ['', '1']) {
      vi.stubEnv('UNPAID_DRAFT_SHARE', value);
      for (const has of [true, false]) {
        const d = { oldDraft: vi.fn(async () => has), applePurchases: vi.fn(async () => published) };
        expect((await viewOnlyFromPlan(plan() as any, 'u1', 'Production', d))!.oldDraft, `${value} ${has}`).toBe(has);
        expect(d.oldDraft).toHaveBeenCalledWith('u1', 'live');
        expect(d.applePurchases).not.toHaveBeenCalled();
      }
    }
  });

  const applePublished = (published_at: string) => [{ original_transaction_id: '2000000999', product_id: 'com.ibrahim1774.aibarber.hosting.monthly', environment: 'Production', expires_at: '2027-01-01T00:00:00.000Z', revoked_at: null, taken_down_at: null, last_notification: null, site_slug: 'fresh-cuts', published_at, removed_at: null, user_id: 'u1' }];
  const me = async () => (await call(meHandler, 'GET')).body;
  const meReads = () => db.calls.filter((c) => c.method === 'GET').map((c) => c.path);

  it('GET /api/web-app/me: a web draft the phone never saw (saved 10:00), then an Apple publish of a phone-built site (12:00): the note stays with the switch on, same reads as off', async () => {
    vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
    db.apple = applePublished('2026-12-01T12:00:00.000Z'); // webDraft() was last saved by the browser at 10:00; no native PUT in this test
    const seen: any[] = [];
    for (const value of ['', '1']) {
      vi.stubEnv('UNPAID_DRAFT_SHARE', value); db.calls = [];
      const body = await me();
      expect(body.viewOnly, `UNPAID_DRAFT_SHARE=${value}`).toMatchObject({ reason: 'apple', site: { slug: 'fresh-cuts' }, oldDraft: true });
      seen.push({ body, reads: meReads() });
    }
    expect(seen[1]).toEqual(seen[0]);
  });

  it('GET /api/web-app/me: a draft the phone DID save through the share before the Apple publish keeps today\'s note too (the server cannot tell the two apart)', async () => {
    vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
    expect((await draft('PUT', HDR, put())).code).toBe(200); // kind neither, no Apple row yet: the share
    db.apple = applePublished(new Date(Date.now() + 60_000).toISOString()); // then paid and published on the iPhone
    expect((await me()).viewOnly).toMatchObject({ reason: 'apple', oldDraft: true });
  });

  it('switch on: a failed draft read leaves viewOnly out, as today', async () => {
    vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
    db.apple = applePublished('2026-12-01T12:00:00.000Z');
    db.fail = 'web_app_drafts?user_id=eq.u1&environment=eq.test&select=user_id';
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
