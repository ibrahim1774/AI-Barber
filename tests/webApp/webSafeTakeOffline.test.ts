// H134: the browser's "Take my website offline" (SAFE_TAKE_OFFLINE off, as today) deleted the uploaded photos but kept the saved draft, which then
// loaded back into the editor with dead photo links and could be published like that. WEB_SAFE_TAKE_OFFLINE=1 is SAFE_TAKE_OFFLINE for web sites
// only: the browser's take offline keeps the stored copy and photos (as the native web take offline always does), /me and the 200 say so, and a
// later owner publish lifts the domain's owner-removed mark exactly as SAFE_TAKE_OFFLINE does (so the contract's domain wording stays true).
// The Apple take offline is not changed. Switch off (or any value but '1'): as before. The handler, removeWebSitesOf, runWebPublish and
// domainFacts are the REAL code; the fakes sit at the database, storage and Vercel boundaries.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({ log: [] as string[], domainRows: [] as any[] }));
const L = (s: string) => { w.log.push(s); };
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  webAppCors: () => false, webAppEntitlementsOn: () => process.env.WEB_APP_ENTITLEMENTS === '1',
  callerFrom: async () => ({ id: 'u1', email: 'a@b.co' }),
  stripeCall: vi.fn(async () => ({})),
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    const table = path.split('?')[0];
    const method = init.method || 'GET';
    if (method !== 'GET') { L(`db ${method} ${table} {${Object.keys(init.body ?? {}).filter((k) => k !== 'updated_at').sort().join(',')}}`); return []; }
    if (table === 'web_app_sites') return [{ slug: 'web-site', stripe_subscription_id: 'sub_1', environment: 'live', published_at: 'x', removed_at: null, taken_down_at: null }];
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
    deleteContent: async (s: string) => L(`deleteContent ${s}`), deployOffline: async (s: string) => L(`deployOffline ${s}`),
    markRemoved: async () => L('markRemoved'), markTakenDown: async () => L('markTakenDown'), now: () => 1,
  }),
  liveDeleteAccountRows: async () => {},
}));
vi.mock('../../lib/webApp/reliability.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/reliability.js')>()),
  suspendWork: async () => {}, markSiteOffline: async () => {}, forgetLiveAddress: async () => {},
  reliabilityOn: () => process.env.WEB_APP_RELIABILITY === '1',
}));
// Release 2 merge: keep the module's other exports (H56's domainKeepOnOfflineOn and row helpers are now imported by the take offline and publish paths).
vi.mock('../../lib/ios/domainsRepo.js', async (orig) => ({ ...(await orig<typeof import('../../lib/ios/domainsRepo.js')>()), supabaseDomains: () => ({ forSite: async () => w.domainRows, clearOwnerRemoved: async () => {} }) }));

import takeOffline from '../../api/web-app/take-offline.js';
import { runWebPublish, type WebPublishDeps } from '../../lib/webApp/publishFlow.js';
import { applePurgesContent, domainFacts } from '../../lib/account/nativeRoutes.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const call = async () => {
  w.log = [];
  const r = res();
  await takeOffline({ method: 'POST', headers: { authorization: 'Bearer t' }, body: {} }, r);
  return { code: r.code as number, body: r.body as any, log: [...w.log] };
};
const OFFLINE = ['db PATCH web_app_sites {removed_at,taken_down_at}', 'db PATCH web_app_sites {taken_down_at}', 'deployOffline web-site', 'releaseDomains web-site'];

beforeEach(() => {
  w.log = []; w.domainRows = [];
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'); vi.stubEnv('WEB_APP_RELIABILITY', '1'); vi.stubEnv('WEB_APP_CHECKOUT', '1');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H134: the browser take offline with WEB_SAFE_TAKE_OFFLINE', () => {
  for (const guard of ['alert', '1']) {
    it(`=1 (SAFE_TAKE_OFFLINE off, ONE_SITE_GUARD=${guard}): contentKept true, nothing deleted from storage, the site still goes offline`, async () => {
      vi.stubEnv('ONE_SITE_GUARD', guard); vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
      const r = await call();
      expect([r.code, r.body]).toEqual([200, { ok: true, contentKept: true }]);
      expect(r.log).not.toContain('deleteContent web-site'); // the draft's photos stay, so the kept draft has no dead links
      expect(r.log).toContain('clearSiteBase web-site');
      for (const step of OFFLINE) expect(r.log).toContain(step);
    });

    it(`any other value (ONE_SITE_GUARD=${guard}): contentKept false and the copy and photos are deleted, as before`, async () => {
      vi.stubEnv('ONE_SITE_GUARD', guard);
      for (const v of ['', '0', 'true', ' 1']) {
        vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', v);
        const r = await call();
        expect([r.code, r.body], `v=${v}`).toEqual([200, { ok: true, contentKept: false }]);
        expect(r.log, `v=${v}`).toContain('deleteContent web-site');
        expect(r.log, `v=${v}`).not.toContain('clearSiteBase web-site');
      }
    });
  }

  it('the Apple take offline is not changed by it: it still purges unless SAFE_TAKE_OFFLINE=1', () => {
    vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
    expect(applePurgesContent()).toBe(true);
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    expect(applePurgesContent()).toBe(false);
  });

  it('domainReattachesOnPublish for a web site with a domain follows the switch (as with SAFE_TAKE_OFFLINE); Apple sites unchanged', async () => {
    w.domainRows = [{ state: 'live' }];
    expect(await domainFacts(['web-site'], 'web')).toEqual({ domainDetached: true, domainReattachesOnPublish: false });
    vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
    expect(await domainFacts(['web-site'], 'web')).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    expect(await domainFacts(['apple-site'], 'apple')).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    w.domainRows = [];
    expect(await domainFacts(['web-site'], 'web')).toEqual({ domainDetached: false, domainReattachesOnPublish: false });
  });
});

// The owner's web publish after a take offline lifts the domain's owner-removed mark with the switch, as SAFE_TAKE_OFFLINE does.
const SITE = {
  shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100',
  hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
  about: { heading: 'A', description: ['d'], imageUrl: '' },
  services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: 'https://img.example/svc.jpg' }],
  gallery: ['https://img.example/g0.jpg'], craftImages: [], staff: [],
  contact: { address: '1 Main St', email: 'a@b.co' },
};
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
async function publishOnce(clear: any) {
  const row: any = { slug: 'fresh-cuts', stripe_subscription_id: 'sub_1', user_id: USER, environment: 'live', published_at: 'x', taken_down_at: 'y', removed_at: 'z' };
  const deps: any = {
    environment: 'live',
    userOf: async () => ({ id: USER, email: 'o@example.com' }),
    entitlementOf: async () => ({ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: USER, site_slug: null, tier: 'website', billing_interval: 'month', status: 'active', environment: 'live', current_period_end: null, cancel_at_period_end: false } as any),
    sites: {
      byUser: async () => row, get: async () => row, insertIfAbsent: async () => false, releaseUnpublished: async () => {},
      markPublished: async () => { Object.assign(row, { removed_at: null, taken_down_at: null }); },
    },
    owners: { get: async () => ({ slug: 'fresh-cuts', user_id: USER }), insertIfAbsent: async () => false },
    isTaken: async () => false, readPending: async () => null, writePending: async () => {},
    publish: async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.x` }),
    render: () => [], rememberSlug: async () => {}, clearDomainRemoval: clear, now: () => 1,
  };
  return runWebPublish({ siteData: SITE } as any, deps as WebPublishDeps, { authorization: 'Bearer tok' });
}

describe('H134: a web owner publish lifts the domain removal with WEB_SAFE_TAKE_OFFLINE=1', () => {
  for (const guard of ['alert', '1']) {
    it(`ONE_SITE_GUARD=${guard}: =1 lifts it; any other value does not (as before)`, async () => {
      vi.stubEnv('ONE_SITE_GUARD', guard);
      const off = vi.fn(async () => {});
      for (const v of ['', 'true']) { vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', v); expect((await publishOnce(off)).status).toBe(200); }
      expect(off).not.toHaveBeenCalled();
      vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
      const on = vi.fn(async () => {});
      expect((await publishOnce(on)).status).toBe(200);
      expect(on).toHaveBeenCalledWith('fresh-cuts');
    });
  }
});
