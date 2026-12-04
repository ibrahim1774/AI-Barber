// H137 wiring: every take offline asks liveRemoveDeps for take-offline deps ({ takeOffline: true }); an account delete never does.
// (What deleteContent then does with the flag is in takeOfflineKeepsProducts.test.ts.)
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  liveRemoveDeps: vi.fn((_opts?: { takeOffline?: boolean }) => ({
    releaseDomains: async () => {}, clearSiteBase: async () => {}, deleteContent: async () => {}, deployOffline: async () => {},
    markRemoved: async () => {}, markTakenDown: async () => {}, now: () => 1,
  })),
  takeSiteOffline: vi.fn(async (_b: unknown, _d: unknown) => ({ status: 200, body: { removed: true } })),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({ liveRemoveDeps: h.liveRemoveDeps, liveDeleteAccountRows: async () => {} }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  sbRest: vi.fn(async (path: string) => (path.startsWith('web_app_sites?user_id=') ? [{ slug: 'fresh-cuts', stripe_subscription_id: 'sub_1', environment: 'live', published_at: 'x' }] : [])),
}));
vi.mock('../../lib/ios/deleteAccount.js', () => ({ liveDeleteDeps: () => ({ listSites: async () => [] }) }));
vi.mock('../../lib/webApp/reliability.js', () => ({ suspendWork: async () => {}, markSiteOffline: async () => {}, forgetLiveAddress: async () => {}, reliabilityOn: () => false }));
vi.mock('../../lib/bookings/rateLimit.js', () => ({ clientIp: () => '1.2.3.4', iosLimiter: { allow: async () => true } }));
vi.mock('../../lib/ios/appleVerify.js', () => ({ lazyDefaultVerifier: () => async () => ({}) }));
vi.mock('../../lib/ios/purchases.js', () => ({ supabasePurchases: () => ({}) }));
vi.mock('../../lib/ios/publishFlow.js', () => ({ liveUserOf: async () => null }));
vi.mock('../../lib/ios/takeOffline.js', () => ({ takeSiteOffline: h.takeSiteOffline, resolveSiteToRemove: async () => ({ row: null, result: { status: 404, body: {} } }) }));

import { liveWebDeleteDeps, removeWebSitesOf } from '../../lib/webApp/deleteAccount.js';
import handler from '../../api/ios/take-offline.js';

const res = () => { const r: any = { code: 0 }; r.setHeader = () => r; r.status = (c: number) => { r.code = c; return r; }; r.json = () => r; r.end = () => r; return r; };

describe('H137: who asks for take-offline deps', () => {
  beforeEach(() => { h.liveRemoveDeps.mockClear(); h.takeSiteOffline.mockClear(); });

  it('the browser web take offline (removeWebSitesOf) does', async () => {
    await removeWebSitesOf('u1');
    expect(h.liveRemoveDeps.mock.calls.map((c) => c[0])).toEqual([{ takeOffline: true }]);
  });

  it('the Apple take offline route (api/ios/take-offline.ts) does', async () => {
    const r = res();
    await handler({ method: 'POST', headers: {}, body: { transactionId: 't' } } as any, r);
    expect(r.code).toBe(200);
    expect(h.liveRemoveDeps).toHaveBeenCalledWith({ takeOffline: true });
    expect((h.takeSiteOffline.mock.calls[0][1] as any).deleteContent).toBeTypeOf('function');
  });

  it('an account delete (liveWebDeleteDeps, as both delete routes call it) does not', () => {
    liveWebDeleteDeps();
    liveWebDeleteDeps({ allowNoStripe: true });
    expect(h.liveRemoveDeps.mock.calls.map((c) => c[0])).toEqual([{ takeOffline: false }, { takeOffline: false }]);
  });
});
