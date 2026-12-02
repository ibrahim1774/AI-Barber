// H2 (OWNER_OFFLINE_NOT_ENDED) at the web routes, under GATE_ANY_SOURCE=1 (where checkout and /me read the account kind): an Apple account
// whose owner took the site offline while Apple still bills it is told it has an active App Store subscription, not that it has ended.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ guard: null as any, reading: { kind: 'apple', liveApplePurchase: false } as any, kindCalls: 0 }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  APP_ORIGIN: () => 'https://app.test', webAppCors: () => false, webAppCheckoutOn: () => true, webAppEntitlementsOn: () => true, authOutage: () => false,
  callerFrom: async () => ({ id: 'u1', email: 'o@example.com' }),
  stripeCall: async () => { throw Object.assign(new Error('stop here'), { status: 500 }); },
  sbRest: async () => [],
}));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => h.guard }));
vi.mock('../../lib/account/kind.js', async (orig) => ({ ...(await orig<any>()), accountKindReading: async () => { h.kindCalls++; return h.reading; } }));

import checkout from '../../api/web-app/checkout.js';
import me from '../../api/web-app/me.js';

const res = () => { const r: any = { code: 0, body: null, setHeader() {}, end() { return r; } }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const pay = async () => { const r = res(); await checkout({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { tier: 'website', interval: 'month' } }, r); return r; };
const get = async () => { const r = res(); await me({ method: 'GET', headers: { authorization: 'Bearer t' } }, r); return r; };

// The reading a still-billing purchase the owner took offline gets with the switch on (with it off the key is absent).
const OFFLINE = { kind: 'apple', liveApplePurchase: false, appleOfflineByOwner: true };
const ENDED = { kind: 'apple', liveApplePurchase: false, appleOfflineByOwner: false };

beforeEach(() => {
  vi.stubEnv('WEB_APP_CHECKOUT', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH', 'price_x');
  vi.stubEnv('GATE_ANY_SOURCE', '1');
  Object.assign(h, { guard: null, reading: ENDED, kindCalls: 0 });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('web checkout (GATE_ANY_SOURCE on)', () => {
  it('owner took the site offline, Apple still bills: ios_subscription_active with the switch on, today\'s ios_linked_lapsed with it off', async () => {
    for (const guard of [null, 'linked']) {
      h.guard = guard;
      h.reading = { kind: 'apple', liveApplePurchase: false }; // switch off: the reading has no new key
      expect((await pay()).body).toEqual({ error: 'ios_linked_lapsed' });
      vi.stubEnv('OWNER_OFFLINE_NOT_ENDED', '1');
      h.reading = OFFLINE;
      const r = await pay();
      expect([r.code, r.body]).toEqual([409, { error: 'ios_subscription_active' }]);
      vi.stubEnv('OWNER_OFFLINE_NOT_ENDED', '');
    }
  });
  it('switch on: an ended Apple plan is still ios_linked_lapsed, and mixed follows the same rule', async () => {
    vi.stubEnv('OWNER_OFFLINE_NOT_ENDED', '1');
    h.reading = ENDED;
    expect((await pay()).body).toEqual({ error: 'ios_linked_lapsed' });
    h.reading = { ...OFFLINE, kind: 'mixed' };
    expect((await pay()).body).toEqual({ error: 'ios_subscription_active' });
  });
});

describe('/api/web-app/me appStore (GATE_ANY_SOURCE on)', () => {
  it("switch on: 'linked' for an Apple account whose owner took the site offline becomes 'active' (what checkout says)", async () => {
    h.guard = 'linked'; h.reading = OFFLINE;
    expect((await get()).body.appStore).toBe('linked'); // off: no read, today's answer
    expect(h.kindCalls).toBe(0);
    vi.stubEnv('OWNER_OFFLINE_NOT_ENDED', '1');
    const r = await get();
    expect(r.code).toBe(200);
    expect(r.body.appStore).toBe('active');
    // With PLAN_MATCHES_GATE also on, the same.
    vi.stubEnv('PLAN_MATCHES_GATE', '1');
    expect((await get()).body.appStore).toBe('active');
  });
  it("switch on: an ended Apple plan stays 'linked'; a web account stays 'linked' unless PLAN_MATCHES_GATE is on (H1); null and 'active' are never re-read", async () => {
    vi.stubEnv('OWNER_OFFLINE_NOT_ENDED', '1');
    h.guard = 'linked'; h.reading = ENDED;
    expect((await get()).body.appStore).toBe('linked');
    h.reading = { kind: 'web', liveApplePurchase: false, appleOfflineByOwner: false };
    expect((await get()).body.appStore).toBe('linked');
    h.kindCalls = 0;
    for (const g of [null, 'active']) { h.guard = g; expect((await get()).body.appStore).toBe(g); }
    expect(h.kindCalls).toBe(0);
  });
  it('GATE_ANY_SOURCE off: nothing read, today\'s answer (checkout then refuses by the shop tie)', async () => {
    vi.stubEnv('GATE_ANY_SOURCE', '');
    vi.stubEnv('OWNER_OFFLINE_NOT_ENDED', '1');
    h.guard = 'linked'; h.reading = OFFLINE;
    expect((await get()).body.appStore).toBe('linked');
    expect(h.kindCalls).toBe(0);
  });
});
