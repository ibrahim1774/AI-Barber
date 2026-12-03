// H26 live wiring (lib/webApp/publishFlow.ts liveReuseDeleted, lib/webApp/userExists.ts authFactsOf): the site row moves only from the deleted
// account, only in this server's mode and only while it is removed; the caller's claim facts come from the auth admin lookup.
import { afterEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({ calls: [] as Array<{ path: string; method?: string; prefer?: string; body?: any }>, answer: [] as any }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  sbRest: vi.fn(async (path: string, init: any = {}) => { w.calls.push({ path, method: init.method, prefer: init.prefer, body: init.body }); return w.answer; }),
}));
// The other live reads of liveReuseDeleted (the stored copy, the bucket, Apple purchases, custom domains, the owner row claim).
const m = vi.hoisted(() => ({
  pending: vi.fn(async (_s: string): Promise<any> => null),
  getFiles: vi.fn(async (_o: any): Promise<any> => [[]]),
  slugTaken: vi.fn(async (_s: string): Promise<boolean> => false),
  forSite: vi.fn(async (_s: string): Promise<any[]> => []),
  claim: vi.fn(async (..._a: any[]): Promise<boolean> => true),
}));
vi.mock('../../lib/publishSite.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/publishSite.js')>()),
  readPendingSite: (s: string) => m.pending(s),
  bucket: () => ({ getFiles: (o: any) => m.getFiles(o) }),
}));
vi.mock('../../lib/ios/purchases.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/purchases.js')>()),
  supabasePurchases: () => ({ slugTaken: (s: string) => m.slugTaken(s) }),
}));
vi.mock('../../lib/ios/domainsRepo.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/domainsRepo.js')>()),
  supabaseDomains: () => ({ forSite: (s: string) => m.forSite(s) }),
}));
vi.mock('../../lib/siteOwners.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/siteOwners.js')>()),
  supabaseSiteOwners: () => ({ claim: (...a: any[]) => m.claim(...a) }),
}));

import { liveReuseDeleted } from '../../lib/webApp/publishFlow.js';
import { authFactsOf } from '../../lib/webApp/userExists.js';

const GONE = '7c7c7c7c-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const env0 = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
afterEach(() => {
  w.calls = []; w.answer = [];
  vi.clearAllMocks();
  m.pending.mockImplementation(async () => null); m.getFiles.mockImplementation(async () => [[]]); m.slugTaken.mockImplementation(async () => false);
  m.forSite.mockImplementation(async () => []); m.claim.mockImplementation(async () => true);
  vi.unstubAllGlobals();
  if (env0.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = env0.url;
  if (env0.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = env0.key;
});

describe('liveReuseDeleted.takeRow', () => {
  it('one conditional PATCH: this slug, the deleted account, this mode, still removed; a fresh unpublished bind pointed at the new plan', async () => {
    w.answer = [{ slug: 'fresh-cuts' }];
    const ok = await liveReuseDeleted('live').takeRow('fresh-cuts', GONE, { user_id: USER, stripe_subscription_id: 'sub_new', environment: 'live' });
    expect(ok).toBe(true);
    expect(w.calls).toHaveLength(1);
    expect(w.calls[0]).toMatchObject({
      path: `web_app_sites?slug=eq.fresh-cuts&user_id=eq.${GONE}&environment=eq.live&removed_at=not.is.null`,
      method: 'PATCH', prefer: 'return=representation',
      body: { user_id: USER, stripe_subscription_id: 'sub_new', published_at: null, taken_down_at: null, removed_at: null, lapse_checked_at: null },
    });
    expect(Object.keys(w.calls[0].body).sort()).toEqual(['lapse_checked_at', 'published_at', 'removed_at', 'stripe_subscription_id', 'taken_down_at', 'updated_at', 'user_id']);
  });
  it('no row matched (moved meanwhile): false', async () => {
    w.answer = [];
    expect(await liveReuseDeleted('live').takeRow('fresh-cuts', GONE, { user_id: USER, stripe_subscription_id: 'sub_new', environment: 'live' })).toBe(false);
  });
  it('another mode than this server\'s: false, nothing written', async () => {
    expect(await liveReuseDeleted('test').takeRow('fresh-cuts', GONE, { user_id: USER, stripe_subscription_id: 'sub_new', environment: 'live' })).toBe(false);
    expect(w.calls).toEqual([]);
  });
});

describe('authFactsOf', () => {
  it('reads confirmed and proven from the admin user', async () => {
    process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: USER, email: 'a@b.co', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { email_proven: false } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await authFactsOf(USER)).toEqual({ id: USER, email: 'a@b.co', emailConfirmed: true, emailProven: false });
    expect(String((fetchMock.mock.calls[0] as any[])[0])).toBe(`https://sb.test/auth/v1/admin/users/${USER}`);
  });
  it('unconfirmed, gone, unconfigured or failing: never a claimable answer', async () => {
    process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: USER, email: 'a@b.co', email_confirmed_at: null }), { status: 200 })));
    expect(await authFactsOf(USER)).toMatchObject({ emailConfirmed: false });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    expect(await authFactsOf(USER)).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    expect(await authFactsOf(USER)).toBeNull();
    delete process.env.SUPABASE_URL;
    expect(await authFactsOf(USER)).toBeNull();
  });
});

describe('liveReuseDeleted wiring: contentFree, hasDomain, userGone, claimOwner, ownerUser', () => {
  const SLUG = 'fresh-cuts';
  it('contentFree: true only when there is no stored copy, no bucket object under <slug>/ and no Apple purchase', async () => {
    expect(await liveReuseDeleted('live').contentFree(SLUG)).toBe(true);
    expect(m.pending).toHaveBeenCalledWith(SLUG);
    expect(m.getFiles).toHaveBeenCalledWith({ prefix: `${SLUG}/`, maxResults: 1 });
    expect(m.slugTaken).toHaveBeenCalledWith(SLUG);
  });
  it('contentFree: a stored copy alone makes it false', async () => {
    m.pending.mockImplementation(async () => ({ siteId: SLUG }));
    expect(await liveReuseDeleted('live').contentFree(SLUG)).toBe(false);
  });
  it('contentFree: a bucket object under <slug>/ alone makes it false', async () => {
    m.getFiles.mockImplementation(async () => [[{ name: `${SLUG}/hero.jpg` }]]);
    expect(await liveReuseDeleted('live').contentFree(SLUG)).toBe(false);
  });
  it('contentFree: an Apple purchase holding the slug alone makes it false', async () => {
    m.slugTaken.mockImplementation(async () => true);
    expect(await liveReuseDeleted('live').contentFree(SLUG)).toBe(false);
  });
  it('contentFree: any failed read throws (the caller then treats the address as taken), never a true', async () => {
    m.pending.mockImplementation(async () => { throw new Error('gcs down'); });
    await expect(liveReuseDeleted('live').contentFree(SLUG)).rejects.toThrow('gcs down');
    m.pending.mockImplementation(async () => null);
    m.getFiles.mockImplementation(async () => { throw new Error('gcs down'); });
    await expect(liveReuseDeleted('live').contentFree(SLUG)).rejects.toThrow('gcs down');
    m.getFiles.mockImplementation(async () => [[]]);
    m.slugTaken.mockImplementation(async () => { throw new Error('db down'); });
    await expect(liveReuseDeleted('live').contentFree(SLUG)).rejects.toThrow('db down');
  });
  it('hasDomain: asks the domain rows of this slug (forSite leaves out failed and transferred rows); any row means true', async () => {
    expect(await liveReuseDeleted('live').hasDomain(SLUG)).toBe(false);
    expect(m.forSite).toHaveBeenCalledWith(SLUG);
    m.forSite.mockImplementation(async () => [{ domain: 'freshcuts.com', state: 'active' }]);
    expect(await liveReuseDeleted('live').hasDomain(SLUG)).toBe(true);
    m.forSite.mockImplementation(async () => { throw new Error('db down'); });
    await expect(liveReuseDeleted('live').hasDomain(SLUG)).rejects.toThrow('db down');
  });
  it('userGone: true only on the auth service\'s 404; another status, an error or no configuration is "exists"', async () => {
    process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    expect(await liveReuseDeleted('live').userGone(GONE)).toBe(true);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: GONE }), { status: 200 })));
    expect(await liveReuseDeleted('live').userGone(GONE)).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    expect(await liveReuseDeleted('live').userGone(GONE)).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    expect(await liveReuseDeleted('live').userGone(GONE)).toBe(false);
    delete process.env.SUPABASE_URL;
    expect(await liveReuseDeleted('live').userGone(GONE)).toBe(false);
  });
  it('claimOwner: the site_owners claim with the same arguments and its answer', async () => {
    expect(await liveReuseDeleted('live').claimOwner(SLUG, USER, 'Owner@Example.com', '2027-01-01T00:00:00.000Z')).toBe(true);
    expect(m.claim).toHaveBeenCalledWith(SLUG, USER, 'Owner@Example.com', '2027-01-01T00:00:00.000Z');
    m.claim.mockImplementation(async () => false);
    expect(await liveReuseDeleted('live').claimOwner(SLUG, USER, 'owner@example.com', '2027-01-01T00:00:00.000Z')).toBe(false);
  });
  it('ownerUser is the auth facts lookup', () => {
    expect(liveReuseDeleted('live').ownerUser).toBe(authFactsOf);
  });
});
