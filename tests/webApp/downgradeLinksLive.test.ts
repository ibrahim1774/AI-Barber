// H7 / H99: the live wiring of the link strip reads the right rows (this Stripe mode, the account's own site and plan, recent plan changes).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ calls: [] as string[], rows: {} as Record<string, any[]> }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<any>()),
  sbRest: async (path: string) => { h.calls.push(path); const k = Object.keys(h.rows).find((p) => path.startsWith(p)); return k ? h.rows[k] : []; },
}));

import { liveLinkStripDeps } from '../../lib/webApp/downgradeLinks.js';

beforeEach(() => { h.calls = []; h.rows = {}; vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); });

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
  it('entitlementOf: the newest entitled row of this mode (the owner publish rule)', async () => {
    h.rows['web_app_entitlements?'] = [{ stripe_subscription_id: 'sub_1', tier: 'website', billing_interval: 'month', status: 'active', environment: 'test' }];
    const d = await liveLinkStripDeps('test');
    expect((await d.entitlementOf('u1'))?.tier).toBe('website');
    expect(h.calls[0]).toBe('web_app_entitlements?user_id=eq.u1&environment=eq.test&status=in.(active,trialing,past_due)&order=updated_at.desc&limit=1');
  });
  it('recentUsers: accounts with a row of this mode updated since the given time, newest first, ids only', async () => {
    h.rows['web_app_entitlements?'] = [{ user_id: 'u2' }, { user_id: null }, { user_id: 'u1' }];
    const d = await liveLinkStripDeps('live');
    expect(await d.recentUsers('2026-12-01T12:00:00.000Z', 50)).toEqual(['u2', 'u1']);
    expect(h.calls[0]).toBe('web_app_entitlements?environment=eq.live&user_id=not.is.null&updated_at=gte.2026-12-01T12%3A00%3A00.000Z&select=user_id&order=updated_at.desc&limit=50');
  });
});
