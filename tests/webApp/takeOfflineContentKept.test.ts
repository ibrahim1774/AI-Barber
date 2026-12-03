// A4: POST /api/web-app/take-offline says whether the stored copy and photos were kept (`contentKept` on the 200 body), and this file pins what a
// web take offline really does in each case (the app's wording is built from these facts; docs/one-account-app-contract.md 6b).
// The handler, removeWebSitesOf and liveWebDeleteDeps are the REAL code; the fakes sit at the database, storage and Vercel boundaries.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({ site: true, badToken: false, publishInProgress: false, storageDown: false, kind: 'web', log: [] as string[] }));
const L = (s: string) => { w.log.push(s); };
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  webAppCors: () => false, webAppEntitlementsOn: () => process.env.WEB_APP_ENTITLEMENTS === '1',
  callerFrom: async () => (w.badToken ? null : { id: 'u1', email: 'a@b.co' }),
  stripeCall: vi.fn(async () => ({})),
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    const table = path.split('?')[0];
    const method = init.method || 'GET';
    if (method !== 'GET') { L(`db ${method} ${table} {${Object.keys(init.body ?? {}).filter((k) => k !== 'updated_at').sort().join(',')}}`); return []; }
    if (table === 'web_app_sites') return w.site ? [{ slug: 'web-site', stripe_subscription_id: 'sub_1', environment: 'live', published_at: 'x', removed_at: null, taken_down_at: null }] : [];
    return [];
  }),
}));
vi.mock('../../lib/ios/deleteAccount.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/deleteAccount.js')>()),
  liveDeleteDeps: () => ({ getUser: async () => ({ id: 'u1' }), listSites: async () => [], takeDown: async () => {}, purge: async () => {}, deleteSites: async () => {}, deleteUser: async () => {} }),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({
  liveRemoveDeps: () => ({
    releaseDomains: async (s: string) => L(`releaseDomains ${s}`), clearSiteBase: async (s: string) => L(`clearSiteBase ${s}`),
    deleteContent: async (s: string) => { if (w.storageDown) throw new Error('storage down'); L(`deleteContent ${s}`); }, deployOffline: async (s: string) => L(`deployOffline ${s}`),
    markRemoved: async () => L('markRemoved'), markTakenDown: async () => L('markTakenDown'), now: () => 1,
  }),
  liveDeleteAccountRows: async () => {},
}));
vi.mock('../../lib/webApp/reliability.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/reliability.js')>()),
  suspendWork: async () => { if (w.publishInProgress) throw new Error('publish-in-progress'); },
  markSiteOffline: async () => {}, forgetLiveAddress: async () => {},
  reliabilityOn: () => process.env.WEB_APP_RELIABILITY === '1',
}));
vi.mock('../../lib/account/kind.js', async (orig) => ({ ...(await orig<typeof import('../../lib/account/kind.js')>()), accountKind: async () => w.kind }));

import takeOffline from '../../api/web-app/take-offline.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const call = async (header: string | null = null, method = 'POST') => {
  w.log = [];
  const r = res();
  await takeOffline({ method, headers: { authorization: 'Bearer t', ...(header ? { 'x-pb-build': header } : {}) }, body: {} }, r);
  return { code: r.code as number, body: r.body as any, log: [...w.log] };
};
// Only the SITE ROW's copy of the mobile number. The account's saved number lives in customer_contacts (then the auth phone), which is what /me and the publish phone gate read.
const PHONE_CLEARED = 'db PATCH web_app_sites {contact_phone,contact_phone_at}';
const OFFLINE = ['db PATCH web_app_sites {removed_at,taken_down_at}', 'db PATCH web_app_sites {taken_down_at}', 'deployOffline web-site', 'releaseDomains web-site'];
const GUARDS = ['alert', '1']; // production is 1 now; the answer must not depend on it

beforeEach(() => {
  Object.assign(w, { site: true, badToken: false, publishInProgress: false, storageDown: false, kind: 'web', log: [] });
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'); vi.stubEnv('WEB_APP_RELIABILITY', '1'); vi.stubEnv('WEB_APP_CHECKOUT', '1');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('POST /api/web-app/take-offline: contentKept on the 200 body', () => {
  for (const guard of GUARDS) {
    it(`browser, SAFE_TAKE_OFFLINE not '1' (ONE_SITE_GUARD=${guard}): contentKept false, and the copy and photos really are deleted`, async () => {
      vi.stubEnv('ONE_SITE_GUARD', guard);
      for (const safe of [undefined, '', '0', 'true']) {
        if (safe !== undefined) vi.stubEnv('SAFE_TAKE_OFFLINE', safe);
        const r = await call();
        expect([r.code, r.body], `safe=${safe}`).toEqual([200, { ok: true, contentKept: false }]);
        expect(r.log, `safe=${safe}`).toContain('deleteContent web-site'); // the published copy, its photos and the Store product photos
        expect(r.log).not.toContain('clearSiteBase web-site');
        for (const step of OFFLINE) expect(r.log, `safe=${safe}`).toContain(step); // offline page, custom domain detached
        expect(r.log, `safe=${safe}`).toContain(PHONE_CLEARED); // the site row's copy of the mobile number is cleared
      }
    });

    it(`browser, SAFE_TAKE_OFFLINE=1 (ONE_SITE_GUARD=${guard}): contentKept true, nothing deleted from storage; the domain is still detached and the site row's phone copy still cleared`, async () => {
      vi.stubEnv('ONE_SITE_GUARD', guard); vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
      const r = await call();
      expect([r.code, r.body]).toEqual([200, { ok: true, contentKept: true }]);
      expect(r.log).not.toContain('deleteContent web-site');
      expect(r.log).toContain('clearSiteBase web-site'); // the shop's stored public address is forgotten
      for (const step of OFFLINE) expect(r.log).toContain(step);
      expect(r.log).toContain(PHONE_CLEARED); // the switch does not change this
    });

    it(`native web account (X-PB-Build and ACCOUNT_PLAN_V2=1, ONE_SITE_GUARD=${guard}): contentKept true whatever the switch says, and the site row keeps its phone copy`, async () => {
      vi.stubEnv('ONE_SITE_GUARD', guard); vi.stubEnv('ACCOUNT_PLAN_V2', '1'); vi.stubEnv('ACCOUNT_DRAFTS_IOS', 'all');
      for (const safe of ['', '1']) {
        vi.stubEnv('SAFE_TAKE_OFFLINE', safe);
        const r = await call('66');
        expect([r.code, r.body], `safe=${safe}`).toEqual([200, { ok: true, contentKept: true }]);
        expect(r.log, `safe=${safe}`).not.toContain('deleteContent web-site');
        expect(r.log, `safe=${safe}`).not.toContain(PHONE_CLEARED);
        expect(r.log, `safe=${safe}`).toContain('releaseDomains web-site');
      }
    });
  }

  it('the account\'s saved mobile number is never touched (no write to customer_contacts, no auth call): the owner is not asked for it again', async () => {
    const fetchSpy = vi.fn(async () => { throw new Error('no network in this test'); });
    vi.stubGlobal('fetch', fetchSpy);
    try {
      for (const safe of ['', '1']) for (const native of [false, true]) {
        vi.stubEnv('SAFE_TAKE_OFFLINE', safe); vi.stubEnv('ACCOUNT_PLAN_V2', native ? '1' : ''); vi.stubEnv('ACCOUNT_DRAFTS_IOS', 'all');
        const r = await call(native ? '66' : null);
        expect(r.code, `safe=${safe} native=${native}`).toBe(200);
        expect(r.log.filter((l) => l.includes('customer_contacts')), `safe=${safe} native=${native}`).toEqual([]);
        // outside the draft engine (mocked in this file; lib/webApp/reliability.ts writes only web_app_drafts and web_app_publish_intents), every write is to the site row
        expect(r.log.filter((l) => l.startsWith('db ') && !l.startsWith('db PATCH web_app_sites ')), `safe=${safe} native=${native}`).toEqual([]);
        expect(fetchSpy, `safe=${safe} native=${native}`).not.toHaveBeenCalled();
      }
    } finally { vi.unstubAllGlobals(); }
  });

  it('X-PB-Build with ACCOUNT_PLAN_V2 off is exactly a browser call: the switch decides', async () => {
    vi.stubEnv('ACCOUNT_PLAN_V2', '');
    for (const safe of ['', '1']) {
      vi.stubEnv('SAFE_TAKE_OFFLINE', safe);
      const withHeader = await call('66');
      expect(withHeader).toEqual(await call());
      expect(withHeader.body).toEqual({ ok: true, contentKept: safe === '1' });
    }
  });

  it('contentKept is a boolean on every 200 and on nothing else (401, 403, 404, 405, 409, 500 are unchanged)', async () => {
    for (const safe of ['', '1']) {
      vi.stubEnv('SAFE_TAKE_OFFLINE', safe); vi.stubEnv('ACCOUNT_PLAN_V2', '');
      Object.assign(w, { site: true, badToken: false, publishInProgress: false, storageDown: false, kind: 'web' });
      expect(typeof (await call()).body.contentKept).toBe('boolean');
      expect(await call(null, 'GET')).toMatchObject({ code: 405, body: { error: 'method-not-allowed' } });
      w.badToken = true; expect(await call()).toMatchObject({ code: 401, body: { error: 'unauthorized' } }); w.badToken = false;
      w.site = false; expect(await call()).toMatchObject({ code: 404, body: { error: 'no-site' } }); w.site = true;
      w.publishInProgress = true; expect((await call()).body).toEqual({ error: 'remove-failed' });
      vi.stubEnv('ACCOUNT_PLAN_V2', '1'); vi.stubEnv('ACCOUNT_DRAFTS_IOS', 'all');
      const busy = await call('66'); expect([busy.code, busy.body]).toEqual([409, { error: 'publish-in-progress' }]);
      w.publishInProgress = false;
      w.kind = 'apple'; const device = await call('66'); expect([device.code, device.body]).toEqual([403, { error: 'not-account-mode' }]); w.kind = 'web';
    }
    // a failure half way (storage down while deleting): 500, and no claim about the content
    vi.stubEnv('SAFE_TAKE_OFFLINE', ''); vi.stubEnv('ACCOUNT_PLAN_V2', ''); w.storageDown = true;
    const failed = await call(); expect([failed.code, failed.body]).toEqual([500, { error: 'remove-failed' }]);
  });
});
