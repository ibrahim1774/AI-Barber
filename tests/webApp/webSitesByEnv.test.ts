// H125: one Supabase project serves staging (Stripe test key) and production (live key). A web take offline, the native take offline's facts
// and the Bookings/Store gate read web_app_sites with no environment filter, so a call on staging took the same account's production site
// offline (and the other way round). A Free account's subscription id ('free:<uid>') is the same in both modes, so the stamp and the gate's
// site lookup hit both rows too. WEB_SITES_BY_ENV=1 scopes them to this deployment's Stripe mode. Switch off: byte-identical reads and writes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({ calls: [] as Array<{ path: string; method?: string; body?: any }>, order: [] as string[] }));
const ROWS = [
  { slug: 'live-cuts', stripe_subscription_id: 'free:u1', environment: 'live', published_at: 'x' },
  { slug: 'test-cuts', stripe_subscription_id: 'free:u1', environment: 'test', published_at: 'x' },
];
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    w.calls.push({ path, method: init.method, body: init.body });
    if (path.startsWith('web_app_sites?user_id=')) {
      const env = /environment=eq\.(live|test)/.exec(path)?.[1];
      return ROWS.filter((r) => !env || r.environment === env);
    }
    return [];
  }),
  stripeCall: vi.fn(),
}));
vi.mock('../../lib/ios/deleteAccount.js', () => ({ liveDeleteDeps: () => ({ listSites: async () => [] }) }));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({
  liveRemoveDeps: () => ({
    releaseDomains: async (s: string) => { w.order.push(`domain:${s}`); }, clearSiteBase: async (s: string) => { w.order.push(`base:${s}`); },
    deleteContent: async (s: string) => { w.order.push(`content:${s}`); }, deployOffline: async (s: string) => { w.order.push(`offline:${s}`); },
    markRemoved: async () => {}, markTakenDown: async () => {}, now: () => 1,
  }),
}));
vi.mock('../../lib/webApp/reliability.js', () => ({
  suspendWork: async () => { w.order.push('suspend'); }, markSiteOffline: async () => { w.order.push('markSiteOffline'); },
  forgetLiveAddress: async () => {}, reliabilityOn: () => false,
}));

import { liveWebDeleteDeps, removeWebSitesOf } from '../../lib/webApp/deleteAccount.js';
import { otherSiteLive, webSlugsOf } from '../../lib/account/nativeRoutes.js';
import { fetchWebEntitlementOf } from '../../lib/webApp/entitlementGate.js';

const stamps = () => w.calls.filter((c) => c.method === 'PATCH' && c.path.startsWith('web_app_sites?')).map((c) => c.path);
const reads = () => w.calls.filter((c) => !c.method && c.path.startsWith('web_app_sites?')).map((c) => c.path);

describe('H125: web take offline acts on this deployment\'s environment only', () => {
  beforeEach(() => { w.calls.length = 0; w.order.length = 0; });
  afterEach(() => vi.unstubAllEnvs());

  it('switch on, staging (test key): only the test site goes offline, and the stamp names the environment', async () => {
    vi.stubEnv('WEB_SITES_BY_ENV', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    expect(await removeWebSitesOf('u1')).toBe(1);
    expect(w.order).toEqual(['suspend', 'offline:test-cuts', 'domain:test-cuts', 'content:test-cuts', 'markSiteOffline']);
    expect(stamps().length).toBeGreaterThan(0);
    for (const p of stamps()) expect(p).toMatch(/^web_app_sites\?stripe_subscription_id=eq\.free%3Au1&environment=eq\.test$/);
  });

  it('switch on, production (live key): only the live site goes offline', async () => {
    vi.stubEnv('WEB_SITES_BY_ENV', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x');
    expect(await removeWebSitesOf('u1', { keepContent: true })).toBe(1);
    expect(w.order).toEqual(['suspend', 'offline:live-cuts', 'domain:live-cuts', 'base:live-cuts', 'markSiteOffline']);
    for (const p of stamps()) expect(p).toMatch(/&environment=eq\.live$/);
  });

  it('switch on with no usable Stripe key: refused before anything is done', async () => {
    vi.stubEnv('WEB_SITES_BY_ENV', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', '');
    await expect(removeWebSitesOf('u1')).rejects.toThrow();
    expect(w.order).toEqual([]);
    expect(w.calls).toEqual([]);
  });

  it('switch off (unset, or any value but 1): both environments, stamps by subscription id only, as before', async () => {
    for (const v of ['', 'true']) {
      w.calls.length = 0; w.order.length = 0;
      vi.stubEnv('WEB_SITES_BY_ENV', v); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
      expect(await removeWebSitesOf('u1'), v).toBe(2);
      expect(w.order, v).toEqual(['suspend', 'offline:live-cuts', 'offline:test-cuts', 'domain:live-cuts', 'content:live-cuts', 'domain:test-cuts', 'content:test-cuts', 'markSiteOffline']);
      for (const p of stamps()) expect(p, v).toBe('web_app_sites?stripe_subscription_id=eq.free%3Au1');
      expect(reads(), v).toEqual(['web_app_sites?user_id=eq.u1&select=slug,stripe_subscription_id,environment,published_at']);
    }
  });

  it('account delete still takes every environment\'s site down (the user goes for both), each stamp scoped to its own row with the switch on', async () => {
    vi.stubEnv('WEB_SITES_BY_ENV', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    const d = liveWebDeleteDeps();
    const sites = await d.listSites('u1');
    expect(sites.map((s) => s.site_slug)).toEqual(['live-cuts', 'test-cuts']);
    for (const s of sites) await d.takeDown(s);
    expect(stamps().filter((p) => p.endsWith('environment=eq.live')).length).toBeGreaterThan(0);
    expect(stamps().filter((p) => p.endsWith('environment=eq.test')).length).toBeGreaterThan(0);
    expect(stamps().every((p) => /&environment=eq\.(live|test)$/.test(p))).toBe(true);
  });
});

describe('H125: the native take offline\'s facts (otherSiteLive, webSlugsOf)', () => {
  beforeEach(() => { w.calls.length = 0; });
  afterEach(() => vi.unstubAllEnvs());

  it('switch on: read for this environment only', async () => {
    vi.stubEnv('WEB_SITES_BY_ENV', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    expect(await webSlugsOf('u1')).toEqual(['test-cuts']);
    await otherSiteLive('u1', 'apple');
    for (const p of reads()) expect(p).toContain('&environment=eq.test');
  });

  it('switch off: the same reads as before', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    expect(await webSlugsOf('u1')).toEqual(['live-cuts', 'test-cuts']);
    await otherSiteLive('u1', 'apple');
    expect(reads()).toEqual([
      'web_app_sites?user_id=eq.u1&select=slug',
      'web_app_sites?user_id=eq.u1&published_at=not.is.null&removed_at=is.null&taken_down_at=is.null&select=slug&limit=1',
    ]);
  });

  it('switch on with no usable key: the web take offline\'s webSlugsOf throws (503, nothing done); an Apple take offline\'s otherSiteLive never fails on the web key (no filter, as before)', async () => {
    vi.stubEnv('WEB_SITES_BY_ENV', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', '');
    await expect(webSlugsOf('u1')).rejects.toThrow();
    w.calls.length = 0;
    expect(await otherSiteLive('u1', 'apple')).toBe(true);
    expect(reads()).toEqual(['web_app_sites?user_id=eq.u1&published_at=not.is.null&removed_at=is.null&taken_down_at=is.null&select=slug&limit=1']);
  });
});

function fakeDb(tables: Record<string, any[]>) {
  return {
    from(name: string) {
      const filters: [string, unknown][] = [];
      const q: any = {
        select: () => q, order: () => q, limit: () => q,
        eq: (c: string, v: unknown) => { filters.push([c, v]); return q; },
        then: (res: any) => res({ data: tables[name].filter((r) => filters.every(([c, v]) => r[c] === v)), error: null }),
        maybeSingle: async () => ({ data: tables[name].find((r) => filters.every(([c, v]) => r[c] === v)) ?? null, error: null }),
      };
      return q;
    },
  } as any;
}

describe('H125: the gate row of a Free account reads its own environment\'s site', () => {
  afterEach(() => vi.unstubAllEnvs());
  // A Free account on staging whose PRODUCTION site was taken offline: the staging site is live.
  const db = () => fakeDb({
    web_app_entitlements: [],
    web_app_price_groups: [{ user_id: 'u1', price_group: 'free' }],
    web_app_sites: [
      { stripe_subscription_id: 'free:u1', environment: 'live', taken_down_at: '2026-11-30T00:00:00Z' },
      { stripe_subscription_id: 'free:u1', environment: 'test', taken_down_at: null },
    ],
  });

  it('switch on: the test key reads the test site (gates open)', async () => {
    vi.stubEnv('WEB_SITES_BY_ENV', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    expect((await fetchWebEntitlementOf(db(), 'u1'))?.taken_down_at).toBeNull();
  });

  it('switch off: the first row whatever its environment (as before)', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    expect((await fetchWebEntitlementOf(db(), 'u1'))?.taken_down_at).toBe('2026-11-30T00:00:00Z');
  });
});
