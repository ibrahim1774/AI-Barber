// H122 (APPLE_OFFLINE_PURGES): with SAFE_TAKE_OFFLINE=1 an Apple site's "take my website offline" deleted nothing, while every app build tells
// the barber its photos are deleted, and a purchase with no account had no other way to delete its copy. With the switch on the Apple take
// offline purges as it does with SAFE_TAKE_OFFLINE off, and the answers (confirm-purge, outcome.contentKept) say so. Web sites and the
// publishSite guard keep following SAFE_TAKE_OFFLINE. Switch off: exactly today's behaviour.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ kind: 'apple' as string, removed_at: null as string | null, domain: false, log: [] as string[], webOpts: [] as any[] }));
vi.mock('../../lib/bookings/rateLimit.js', async (orig) => ({ ...(await orig<typeof import('../../lib/bookings/rateLimit.js')>()), clientIp: () => '1', iosLimiter: { allow: async () => true } }));
vi.mock('../../lib/ios/appleVerify.js', async (orig) => ({ ...(await orig<typeof import('../../lib/ios/appleVerify.js')>()), lazyDefaultVerifier: () => async () => ({ originalTransactionId: '2000000123', environment: 'Production' }) }));
vi.mock('../../lib/ios/purchases.js', () => ({
  supabasePurchases: () => ({ get: async () => ({ original_transaction_id: '2000000123', site_slug: 'apple-site', environment: 'Production', user_id: 'u1', published_at: 'x', removed_at: h.removed_at }) }),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({
  liveRemoveDeps: () => ({
    markRemoved: async () => { h.log.push('removed'); }, markTakenDown: async () => { h.log.push('stamp'); }, deployOffline: async (s: string) => { h.log.push(`offline:${s}`); },
    releaseDomains: async (s: string) => { h.log.push(`domain:${s}`); }, clearSiteBase: async (s: string) => { h.log.push(`base:${s}`); }, deleteContent: async (s: string) => { h.log.push(`content:${s}`); }, now: () => 1,
  }),
  liveDeleteAccountRows: async () => { h.log.push('rows'); },
}));
vi.mock('../../lib/ios/publishFlow.js', () => ({ liveUserOf: async () => ({ id: 'u1' }) }));
vi.mock('../../lib/account/siteMode.js', async (orig) => ({ ...(await orig<typeof import('../../lib/account/siteMode.js')>()), oldRouteKind: async () => h.kind }));
vi.mock('../../lib/ios/domainsRepo.js', async (orig) => ({ ...(await orig<typeof import('../../lib/ios/domainsRepo.js')>()), supabaseDomains: () => ({ forSite: async () => (h.domain ? [{ state: 'live', site_slug: 'x' }] : []) }) }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({ ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()), sbRest: async () => [] }));
vi.mock('../../lib/webApp/deleteAccount.js', () => ({ removeWebSitesOf: async (_uid: string, opts: any) => { h.webOpts.push(opts); h.log.push('web-offline'); return 1; } }));

import iosTakeOffline from '../../api/ios/take-offline.js';
import { takeSiteOffline } from '../../lib/ios/takeOffline.js';
import { appleTakeOfflineKeepsContent, safeTakeOfflineOn } from '../../lib/ios/removeSite.js';
import { applePurgesContent, domainFacts } from '../../lib/account/nativeRoutes.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const post = async (body: any, header = true) => { const r = res(); await iosTakeOffline({ method: 'POST', headers: { authorization: 'Bearer t', ...(header ? { 'x-pb-build': '57' } : {}) }, body } as any, r as any); return r; };
const PURGED = ['removed', 'stamp', 'offline:apple-site', 'domain:apple-site', 'content:apple-site', 'rows'];
const KEPT = ['removed', 'stamp', 'offline:apple-site', 'domain:apple-site', 'base:apple-site', 'rows'];

beforeEach(() => { Object.assign(h, { kind: 'apple', removed_at: null, domain: false, log: [], webOpts: [] }); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('the switch', () => {
  it('Apple keeps content only with SAFE_TAKE_OFFLINE=1 and APPLE_OFFLINE_PURGES not 1; SAFE_TAKE_OFFLINE itself is unchanged', () => {
    const rows: Array<[string, string, boolean]> = [['', '', false], ['', '1', false], ['1', '', true], ['1', '1', false], ['1', 'true', true]];
    for (const [safe, purges, keeps] of rows) {
      vi.stubEnv('SAFE_TAKE_OFFLINE', safe); vi.stubEnv('APPLE_OFFLINE_PURGES', purges);
      expect([safe, purges, appleTakeOfflineKeepsContent(), applePurgesContent()]).toEqual([safe, purges, keeps, !keeps]);
      expect(safeTakeOfflineOn()).toBe(safe === '1'); // the web take offline, /me takeOfflineKeepsContent and the publishSite guard read this
    }
  });
});

describe('POST /api/ios/take-offline (1.2: ACCOUNT_PLAN_V2 + X-PB-Build), Apple site', () => {
  beforeEach(() => vi.stubEnv('ACCOUNT_PLAN_V2', '1'));

  it('SAFE_TAKE_OFFLINE=1 alone: today (kept, contentKept true, no confirm-purge)', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    const r = await post({ transactionId: '2000000123', expect: 'keep' });
    expect(r.code).toBe(200);
    expect(r.body.outcome).toMatchObject({ site: 'apple', contentKept: true });
    expect(h.log).toEqual(KEPT);
  });

  it('with APPLE_OFFLINE_PURGES=1: expect purge purges and says contentKept false; expect keep is 409 confirm-purge with nothing done', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1'); vi.stubEnv('APPLE_OFFLINE_PURGES', '1');
    const keep = await post({ transactionId: '2000000123', expect: 'keep' });
    expect([keep.code, keep.body]).toEqual([409, { error: 'confirm-purge' }]);
    expect(h.log).toEqual([]);
    const r = await post({ transactionId: '2000000123', expect: 'purge' });
    expect(r.code).toBe(200);
    expect(r.body).toEqual({ removed: true, outcome: { site: 'apple', contentKept: false, otherSiteLive: false, domainDetached: false, domainReattachesOnPublish: false } });
    expect(h.log).toEqual(PURGED);
  });

  it('with APPLE_OFFLINE_PURGES=1: the same answers and calls as SAFE_TAKE_OFFLINE off', async () => {
    const run = async (env: Record<string, string>, body: any) => {
      h.log = []; vi.unstubAllEnvs(); vi.stubEnv('ACCOUNT_PLAN_V2', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x');
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
      const r = await post(body);
      return { code: r.code, body: r.body, log: [...h.log] };
    };
    for (const body of [{ transactionId: '2000000123', expect: 'keep' }, { transactionId: '2000000123', expect: 'purge' }, { transactionId: '2000000123' }]) {
      expect(await run({ SAFE_TAKE_OFFLINE: '1', APPLE_OFFLINE_PURGES: '1' }, body)).toEqual(await run({}, body));
    }
  });

  it('a second take offline of a site already taken offline under SAFE_TAKE_OFFLINE purges the copy that was kept', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1'); vi.stubEnv('APPLE_OFFLINE_PURGES', '1');
    h.removed_at = '2026-11-30T00:00:00Z';
    const r = await post({ transactionId: '2000000123', expect: 'purge' });
    expect(r.code).toBe(200);
    expect(h.log).toContain('content:apple-site');
  });

  it('a web account is unchanged with both switches on: its web site goes offline with content kept', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1'); vi.stubEnv('APPLE_OFFLINE_PURGES', '1');
    h.kind = 'web';
    const r = await post({ expect: 'keep' });
    expect(r.code).toBe(200);
    expect(r.body.outcome).toMatchObject({ site: 'web', contentKept: true });
    expect(h.webOpts).toEqual([{ keepContent: true }]);
    expect(h.log).toEqual(['web-offline']);
  });

  it('the custom domain facts are unchanged: an Apple site\'s domain comes back on publish, a web site\'s follows SAFE_TAKE_OFFLINE', async () => {
    h.domain = true;
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1'); vi.stubEnv('APPLE_OFFLINE_PURGES', '1');
    expect(await domainFacts(['apple-site'], 'apple')).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    expect(await domainFacts(['web-site'], 'web')).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    vi.stubEnv('SAFE_TAKE_OFFLINE', '');
    expect(await domainFacts(['web-site'], 'web')).toEqual({ domainDetached: true, domainReattachesOnPublish: false });
    const r = await post({ transactionId: '2000000123', expect: 'purge' });
    expect(r.body.outcome).toMatchObject({ contentKept: false, domainDetached: true, domainReattachesOnPublish: true });
  });
});

describe('builds without the 1.2 single route', () => {
  it('a header-carrying build with ACCOUNT_PLAN_V2 off that says keep: 409 confirm-purge with the switch on (it would purge)', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1'); vi.stubEnv('APPLE_OFFLINE_PURGES', '1');
    const r = await post({ transactionId: '2000000123', expect: 'keep' });
    expect([r.code, r.body]).toEqual([409, { error: 'confirm-purge' }]);
    expect(h.log).toEqual([]);
  });
  it('build 55 / 1.1 (no header, no expect): purged with the switch on, kept without it', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    expect((await post({ transactionId: '2000000123' }, false)).body).toEqual({ removed: true });
    expect(h.log).toEqual(KEPT);
    h.log = [];
    vi.stubEnv('APPLE_OFFLINE_PURGES', '1');
    expect((await post({ transactionId: '2000000123' }, false)).body).toEqual({ removed: true });
    expect(h.log).toEqual(PURGED);
  });
});

describe('takeSiteOffline (the shared Apple take offline)', () => {
  const deps = () => {
    const calls: string[] = [];
    return {
      calls, now: () => 1,
      verify: vi.fn(async () => ({ originalTransactionId: 'orig-A', transactionId: 't', productId: 'p', environment: 'Production', expiresAt: 0, revoked: false }) as any),
      repo: { get: vi.fn(async () => ({ original_transaction_id: 'orig-A', product_id: 'p', environment: 'Production', site_slug: 'fade-lab', user_id: null, expires_at: null, revoked_at: null, last_notification: null, published_at: 'x', taken_down_at: null, lapse_checked_at: null, removed_at: null }) as any) },
      markRemoved: async () => { calls.push('removed'); }, markTakenDown: async () => { calls.push('stamp'); }, deployOffline: async (s: string) => { calls.push(`offline:${s}`); },
      releaseDomains: async (s: string) => { calls.push(`domain:${s}`); }, clearSiteBase: async (s: string) => { calls.push(`base:${s}`); }, deleteContent: async (s: string) => { calls.push(`content:${s}`); },
    };
  };
  it('a purchase with no account (signed-out publish) gets its copy deleted again with the switch on', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    const kept = deps();
    await takeSiteOffline({ transactionId: 't' }, kept);
    expect(kept.calls).toEqual(['removed', 'stamp', 'offline:fade-lab', 'domain:fade-lab', 'base:fade-lab']);
    vi.stubEnv('APPLE_OFFLINE_PURGES', '1');
    const d = deps();
    const r = await takeSiteOffline({ transactionId: 't' }, d);
    expect(r).toEqual({ status: 200, body: { removed: true } });
    expect(d.calls).toEqual(['removed', 'stamp', 'offline:fade-lab', 'domain:fade-lab', 'content:fade-lab']);
  });
});
