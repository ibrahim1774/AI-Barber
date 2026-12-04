// H7 / H99: the live wiring of the link strip reads the right rows (this Stripe mode, the account's own site and plan, recent plan changes).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as string[], rows: {} as Record<string, any[]>, pages: null as null | ((path: string) => any[]),
  publishSite: vi.fn(async (slug: string, _o?: any): Promise<any> => ({ ok: true, siteId: slug })),
  stored: null as any, writes: [] as any[],
}));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<any>()),
  sbRest: async (path: string) => { h.calls.push(path); if (h.pages && path.startsWith('web_app_entitlements?environment=')) return h.pages(path); const k = Object.keys(h.rows).find((p) => path.startsWith(p)); return k ? h.rows[k] : []; },
}));
// The stored copy and the deploy: fakes in place of GCS and Vercel; casPending and makeStripPending stay real.
vi.mock('../../lib/publishSite.js', async (orig) => ({
  ...(await orig<any>()),
  publishSite: h.publishSite,
  readPendingSite: async () => h.stored,
  readPendingVersioned: async () => ({ pending: h.stored, generation: 7 }),
  writePendingSite: async (_slug: string, p: any, o?: any) => { h.writes.push({ p, o }); h.stored = p; },
}));

import { liveLinkStripDeps } from '../../lib/webApp/downgradeLinks.js';

beforeEach(() => { h.calls = []; h.rows = {}; h.pages = null; h.stored = null; h.writes = []; h.publishSite.mockClear(); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); });

describe('liveLinkStripDeps', () => {
  it('siteOf: the account newest web site in this mode', async () => {
    h.rows['web_app_sites?'] = [{ slug: 'fresh-cuts', user_id: 'u1' }];
    const d = await liveLinkStripDeps('live');
    expect((await d.siteOf('u1'))?.slug).toBe('fresh-cuts');
    expect(h.calls[0]).toMatch(/^web_app_sites\?user_id=eq\.u1&environment=eq\.live&select=.*published_at.*taken_down_at.*removed_at/);
  });
  it('iosOwnsSlug: any App Store purchase holding the slug', async () => {
    const d = await liveLinkStripDeps('test');
    expect(await d.iosOwnsSlug('fresh-cuts')).toBe(false);
    h.rows['ios_purchases?'] = [{ original_transaction_id: 'o1' }];
    expect(await d.iosOwnsSlug('fresh-cuts')).toBe(true);
    expect(h.calls[0]).toBe('ios_purchases?site_slug=eq.fresh-cuts&select=original_transaction_id&limit=1');
  });
  it('entitlementOf: the best entitled row of this mode (every entitled row is read; not the owner publish newest-row rule)', async () => {
    h.rows['web_app_entitlements?'] = [{ stripe_subscription_id: 'sub_1', tier: 'website', billing_interval: 'month', status: 'active', environment: 'test' }];
    const d = await liveLinkStripDeps('test');
    expect((await d.entitlementOf('u1'))?.tier).toBe('website');
    expect(h.calls[0]).toBe('web_app_entitlements?user_id=eq.u1&environment=eq.test&status=in.(active,trialing,past_due)&order=updated_at.desc&limit=20');
  });
  it('entitlementOf: a Store plan and a newer Website plan bought by mistake: Store (so the strip never removes Book or Shop)', async () => {
    h.rows['web_app_entitlements?'] = [
      { stripe_subscription_id: 'sub_B', tier: 'website', billing_interval: 'month', status: 'active', environment: 'live' },
      { stripe_subscription_id: 'sub_A', tier: 'store', billing_interval: 'year', status: 'active', environment: 'live' },
    ];
    const d = await liveLinkStripDeps('live');
    expect(await d.entitlementOf('u1')).toMatchObject({ stripe_subscription_id: 'sub_A', tier: 'store' });
  });
  it('recentUsers: accounts with a row of this mode updated since the given time, newest first, ids only', async () => {
    h.rows['web_app_entitlements?'] = [{ user_id: 'u2' }, { user_id: null }, { user_id: 'u1' }];
    const d = await liveLinkStripDeps('live');
    expect(await d.recentUsers('2026-12-01T12:00:00.000Z', 50)).toEqual(['u2', 'u1']);
    expect(h.calls[0]).toBe('web_app_entitlements?environment=eq.live&user_id=not.is.null&updated_at=gte.2026-12-01T12%3A00%3A00.000Z&select=user_id&order=updated_at.desc,stripe_subscription_id.asc&limit=500&offset=0');
  });
  it('recentUsers: every row of the window is read page by page (not only the newest 50 rows), distinct accounts, up to the limit', async () => {
    // 500 renewals of one busy account, then the account whose strip failed earlier in the day.
    h.pages = (path) => (path.endsWith('&offset=0') ? Array.from({ length: 500 }, () => ({ user_id: 'busy' })) : path.endsWith('&offset=500') ? [{ user_id: 'busy' }, { user_id: 'failed-earlier' }] : []);
    const d = await liveLinkStripDeps('live');
    expect(await d.recentUsers('2026-12-01T12:00:00.000Z', 1000)).toEqual(['busy', 'failed-earlier']);
    expect(h.calls).toHaveLength(3); // the third (empty) page ends the list
    expect(h.calls[1]).toMatch(/&limit=500&offset=500$/);
    expect(h.calls[2]).toMatch(/&limit=500&offset=502$/);
    h.calls = [];
    expect(await d.recentUsers('2026-12-01T12:00:00.000Z', 1)).toEqual(['busy']);
    expect(h.calls).toHaveLength(1);
  });
  it('recentUsers: a server that caps a page below 500 rows does not cut the list short (the offset moves by the rows received)', async () => {
    const all = ['u1', 'u2', 'u3', 'u4', 'u5'].map((user_id) => ({ user_id }));
    h.pages = (path) => { const off = Number(/offset=(\d+)$/.exec(path)![1]); return all.slice(off, off + 2); };
    const d = await liveLinkStripDeps('live');
    expect(await d.recentUsers('2026-12-01T12:00:00.000Z', 1000)).toEqual(['u1', 'u2', 'u3', 'u4', 'u5']);
  });
  it('recentUsers: at most 20 pages are read', async () => {
    let n = 0;
    h.pages = () => [{ user_id: `u${n++}` }];
    const d = await liveLinkStripDeps('live');
    expect(await d.recentUsers('2026-12-01T12:00:00.000Z', 1000)).toHaveLength(20);
    expect(h.calls).toHaveLength(20);
  });
  it('entitlementOf: the Free floor still applies (a Free account on a hosting-only paid row gets Bookings; no paid row: the Free plan)', async () => {
    h.rows['web_app_price_groups?'] = [{ price_group: 'free' }];
    h.rows['web_app_entitlements?'] = [{ stripe_subscription_id: 'sub_1', tier: 'website', billing_interval: 'month', status: 'active', environment: 'live' }];
    const d = await liveLinkStripDeps('live');
    expect(await d.entitlementOf('u1')).toMatchObject({ stripe_subscription_id: 'sub_1', tier: 'bookings' });
    h.rows['web_app_entitlements?'] = [];
    expect(await d.entitlementOf('u1')).toMatchObject({ tier: 'bookings', status: 'active', environment: 'live' });
    h.rows['web_app_price_groups?'] = [];
    expect(await d.entitlementOf('u1')).toBeNull();
  });
  it('publish: publishSite(slug, opts) with the same forced copy and transform', async () => {
    const d = await liveLinkStripDeps('live');
    const opts = { force: true as const, pending: { siteData: { shopName: 'x' } } as any, transform: (p: any) => p };
    expect(await d.publish('fresh-cuts', opts)).toEqual({ ok: true, siteId: 'fresh-cuts' });
    expect(h.publishSite).toHaveBeenCalledWith('fresh-cuts', opts);
  });
  it('stripStored: a compare-and-set write of the stored copy without the links the product does not cover', async () => {
    h.stored = { siteData: { shopName: 'x', bookingUrl: '/book', shopUrl: '/shop' }, version: 4, timestamp: 't4' };
    const d = await liveLinkStripDeps('live');
    expect(await d.stripStored('fresh-cuts', 'com.ibrahim1774.aibarber.bookings.monthly')).toBe(true);
    expect(h.writes).toHaveLength(1);
    expect(h.writes[0].p).toEqual({ siteData: { shopName: 'x', bookingUrl: '/book' }, version: 4, timestamp: 't4' });
    expect(h.writes[0].o).toEqual({ ifGeneration: 7 });
    expect(await d.stripStored('fresh-cuts', 'com.ibrahim1774.aibarber.bookings.monthly')).toBe(false);
    expect(h.writes).toHaveLength(1);
  });
});
