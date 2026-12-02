// H57 (DOMAIN_KEEP_ON_OFFLINE=1): a take offline that closes a paid domain order still waiting to be set up says so in its answer:
// POST /api/web-app/take-offline (browser) adds domainOrderCancelled; POST /api/ios/take-offline (the app, ACCOUNT_PLAN_V2=1 + X-PB-Build) adds it to outcome.
// With the switch off the key is absent from both answers. The handlers, removeWebSitesOf and domainFacts are the REAL code; the fakes sit at the
// database, the domains table, Stripe, Apple and storage boundaries (the same boundaries as tests/account/deleteInvariant.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({ domainRows: [] as any[], domainsDown: false, log: [] as string[] }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  webAppCors: () => false, webAppEntitlementsOn: () => process.env.WEB_APP_ENTITLEMENTS === '1', webAppCheckoutOn: () => process.env.WEB_APP_CHECKOUT === '1',
  callerFrom: async () => ({ id: 'u1', email: 'a@b.co' }),
  stripeCall: vi.fn(async () => ({ data: [] })),
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    const table = path.split('?')[0];
    if (table === 'web_app_sites') {
      if (init.method === 'PATCH') { w.log.push('stamp'); return []; }
      return [{ slug: 'web-site', stripe_subscription_id: 'sub_1', environment: 'live', published_at: 'x', removed_at: null, taken_down_at: null }];
    }
    if (table === 'web_app_entitlements') return [{ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', status: 'active', environment: 'live' }];
    return [];
  }),
}));
vi.mock('../../lib/ios/deleteAccount.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/deleteAccount.js')>()),
  liveDeleteDeps: () => ({ getUser: async () => ({ id: 'u1' }), listSites: async () => [], takeDown: async () => {}, purge: async () => {}, deleteSites: async () => {}, deleteUser: async () => {} }),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({
  liveRemoveDeps: () => ({
    releaseDomains: async (s: string) => { w.log.push(`domain:${s}`); }, clearSiteBase: async () => {},
    deleteContent: async (s: string) => { w.log.push(`content:${s}`); }, deployOffline: async (s: string) => { w.log.push(`offline:${s}`); },
    markRemoved: async () => {}, markTakenDown: async () => {}, now: () => 1,
  }),
  liveDeleteAccountRows: async () => {},
}));
vi.mock('../../lib/webApp/reliability.js', () => ({
  suspendWork: async () => {}, markSiteOffline: async () => {}, resumeAfterFailedDelete: async () => {}, forgetLiveAddress: async () => {},
  reliabilityOn: () => process.env.WEB_APP_RELIABILITY === '1', enc: encodeURIComponent, draftPath: () => '',
}));
vi.mock('../../lib/webApp/userExists.js', () => ({ emailOfUser: async () => 'a@example.com' }));
vi.mock('../../lib/webApp/emails.js', async (orig) => ({ ...(await orig<typeof import('../../lib/webApp/emails.js')>()), alertOwner: async () => {} }));
vi.mock('../../lib/bookings/rateLimit.js', async (orig) => ({ ...(await orig<typeof import('../../lib/bookings/rateLimit.js')>()), clientIp: () => '1', iosLimiter: { allow: async () => true } }));
vi.mock('../../lib/ios/publishFlow.js', () => ({ liveUserOf: async () => ({ id: 'u1' }), liveDeps: () => ({}), runIosSiteLookup: async () => ({ status: 200, body: {} }) }));
vi.mock('../../lib/ios/domainsRepo.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/domainsRepo.js')>()),
  supabaseDomains: () => ({ forSite: async (slug: string) => { if (w.domainsDown) throw new Error('db down'); return w.domainRows.filter((r) => r.site_slug === slug); } }),
}));

import webTakeOffline from '../../api/web-app/take-offline.js';
import iosTakeOffline from '../../api/ios/take-offline.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const post = async (h: any, header: boolean, body: any = {}) => { const r = res(); await h({ method: 'POST', headers: { authorization: 'Bearer t', ...(header ? { 'x-pb-build': '57' } : {}) }, body }, r); return r; };
const WAITING = { original_transaction_id: 'stripe:sub_w', source: 'stripe', site_slug: 'web-site', domain: 'waiting.com', state: 'awaiting_setup' };
const LIVE = { original_transaction_id: 'stripe:sub_l', source: 'stripe', site_slug: 'web-site', domain: 'live.com', state: 'manual_live', linked_at: 'x', paid_until: '2099-01-01T00:00:00.000Z' };

beforeEach(() => {
  w.domainRows = []; w.domainsDown = false; w.log = [];
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

for (const guard of ['alert', '1']) {
  describe(`ONE_SITE_GUARD=${guard}`, () => {
    beforeEach(() => vi.stubEnv('ONE_SITE_GUARD', guard));

    it('browser take offline: switch off, the answer is exactly as before (no domainOrderCancelled), whatever the domain', async () => {
      for (const rows of [[], [WAITING], [LIVE]]) {
        w.domainRows = rows;
        const r = await post(webTakeOffline, false);
        expect([r.code, r.body]).toEqual([200, { ok: true, contentKept: false }]);
      }
    });

    it('browser take offline: switch on, domainOrderCancelled true only when a waiting order is closed; a failed domain read leaves it out', async () => {
      vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1');
      w.domainRows = [WAITING];
      expect((await post(webTakeOffline, false)).body).toEqual({ ok: true, contentKept: false, domainOrderCancelled: true });
      w.domainRows = [LIVE];
      expect((await post(webTakeOffline, false)).body).toEqual({ ok: true, contentKept: false, domainOrderCancelled: false });
      w.domainRows = [];
      expect((await post(webTakeOffline, false)).body).toEqual({ ok: true, contentKept: false, domainOrderCancelled: false });
      w.domainsDown = true; w.log = [];
      const r = await post(webTakeOffline, false);
      expect([r.code, r.body]).toEqual([200, { ok: true, contentKept: false }]);
      expect(w.log).toContain('offline:web-site'); // the take offline itself still ran
    });

    it('the app\'s take offline (ACCOUNT_PLAN_V2=1, web account): outcome.domainOrderCancelled with the switch on only', async () => {
      vi.stubEnv('ACCOUNT_PLAN_V2', '1');
      w.domainRows = [WAITING];
      const off = await post(iosTakeOffline, true, { expect: 'keep' });
      expect([off.code, off.body.outcome]).toEqual([200, { site: 'web', contentKept: true, otherSiteLive: false, domainDetached: true, domainReattachesOnPublish: false }]);
      vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1');
      const on = await post(iosTakeOffline, true, { expect: 'keep' });
      expect([on.code, on.body.outcome]).toEqual([200, { site: 'web', contentKept: true, otherSiteLive: false, domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: true }]);
      w.domainRows = [LIVE];
      const kept = await post(iosTakeOffline, true, { expect: 'keep' });
      expect(kept.body.outcome).toEqual({ site: 'web', contentKept: true, otherSiteLive: false, domainDetached: true, domainReattachesOnPublish: true, domainOrderCancelled: false });
    });

    it('switch on: a retry after an earlier call closed the order (not refunded and freed by the sweep yet) still says domainOrderCancelled true, on both routes', async () => {
      vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1'); vi.stubEnv('ACCOUNT_PLAN_V2', '1');
      const DAY = 24 * 3600_000;
      // What the first call's releaseDomainsForRemoval left behind (its answer was lost: a later step threw, or the client timed out).
      const CLOSED = { ...WAITING, state: 'detached', failure_reason: 'owner-removed', alerts_sent: { 'manual-origin': new Date(Date.now() - DAY).toISOString() }, detached_at: new Date().toISOString() };
      w.domainRows = [CLOSED];
      expect((await post(webTakeOffline, false)).body).toEqual({ ok: true, contentKept: false, domainOrderCancelled: true });
      expect((await post(iosTakeOffline, true, { expect: 'keep' })).body.outcome).toEqual({ site: 'web', contentKept: true, otherSiteLive: false, domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: true });
      // Closed over 30 days ago (the sweep no longer refunds it): not this call's.
      w.domainRows = [{ ...CLOSED, detached_at: new Date(Date.now() - 31 * DAY).toISOString() }];
      expect((await post(webTakeOffline, false)).body).toEqual({ ok: true, contentKept: false, domainOrderCancelled: false });
    });
  });
}
