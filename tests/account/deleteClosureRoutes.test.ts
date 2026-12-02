// H109 at the routes: a delete that fails after the shop closure did something carries `closure` (what was already done), on
// POST /api/ios/delete-account (native single route and the old route) and POST /api/web-app/delete-account. Nothing else in the answer changes.
// The fakes sit at the database, Stripe, Apple and storage boundaries (the harness of tests/account/deleteInvariant.test.ts); deleteAccount,
// liveWebDeleteDeps and both handlers are the REAL code. The shop closure itself is a fake that reports what it did.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({
  card: false, webSite: false, cancelFails: false, takeDownFails: false,
  closure: { ok: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] } as any,
  log: { stripe: [] as string[], user: 0, alerts: [] as Array<{ subject: string; lines: string[] }> },
}));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  webAppCors: () => false, webAppEntitlementsOn: () => process.env.WEB_APP_ENTITLEMENTS === '1', webAppCheckoutOn: () => process.env.WEB_APP_CHECKOUT === '1',
  callerFrom: async () => ({ id: 'u1', email: 'a@b.co' }),
  stripeCall: vi.fn(async (path: string, _b: unknown, method = 'POST') => {
    w.log.stripe.push(`${method} ${path.split('?')[0]}`);
    if (w.cancelFails && method === 'DELETE') throw Object.assign(new Error('stripe 500'), { status: 500 });
    if (path.startsWith('checkout/sessions') || path.startsWith('subscriptions?')) return { data: [] };
    if (path.startsWith('subscriptions/') && method === 'GET') return { status: w.cancelFails ? 'active' : 'canceled' };
    return {};
  }),
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    const table = path.split('?')[0];
    if (init.method && init.method !== 'GET') return [];
    if (table === 'web_app_sites') return w.webSite ? [{ slug: 'web-site', stripe_subscription_id: 'sub_1', environment: 'live', published_at: 'x', removed_at: null, taken_down_at: null }] : [];
    if (table === 'web_app_entitlements') return w.card ? [{ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', status: 'active', environment: 'live' }] : [];
    if (table === 'web_app_customers') return w.card ? [{ stripe_customer_id: 'cus_1' }] : [];
    return [];
  }),
}));
vi.mock('../../lib/ios/deleteAccount.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/deleteAccount.js')>()),
  liveDeleteDeps: () => ({
    getUser: async () => ({ id: 'u1' }),
    closeShop: async () => JSON.parse(JSON.stringify(w.closure)),
    listSites: async () => [],
    takeDown: async () => { if (w.takeDownFails) throw new Error('takedown failed'); }, purge: async () => {},
    deleteSites: async () => {}, deleteUser: async () => { w.log.user++; },
  }),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({
  liveRemoveDeps: () => ({
    releaseDomains: async () => {}, clearSiteBase: async () => {}, deleteContent: async () => {},
    deployOffline: async () => { if (w.takeDownFails) throw new Error('takedown failed'); },
    markRemoved: async () => {}, markTakenDown: async () => {}, now: () => 1,
  }),
  liveDeleteAccountRows: async () => {},
}));
vi.mock('../../lib/webApp/reliability.js', () => ({
  suspendWork: async () => {}, markSiteOffline: async () => {}, resumeAfterFailedDelete: async () => {}, forgetLiveAddress: async () => {},
  reliabilityOn: () => false, enc: encodeURIComponent, draftPath: () => '',
}));
vi.mock('../../lib/webApp/userExists.js', () => ({ emailOfUser: async () => 'a@example.com' }));
vi.mock('../../lib/webApp/emails.js', async (orig) => ({ ...(await orig<typeof import('../../lib/webApp/emails.js')>()), alertOwner: async (subject: string, lines: string[]) => { w.log.alerts.push({ subject, lines }); } }));
vi.mock('../../lib/webApp/legacyDeleteAlert.js', () => ({ alertIfLegacyCustomer: async () => {} }));
vi.mock('../../lib/webApp/checkoutSessions.js', () => ({ storedSessionId: async () => null, forgetSession: async () => {} }));
vi.mock('../../lib/ios/purchases.js', () => ({ supabasePurchases: () => ({ get: async () => null }) }));
vi.mock('../../lib/bookings/rateLimit.js', async (orig) => ({ ...(await orig<typeof import('../../lib/bookings/rateLimit.js')>()), clientIp: () => '1', iosLimiter: { allow: async () => true } }));
vi.mock('../../lib/ios/publishFlow.js', () => ({ liveUserOf: async () => ({ id: 'u1' }), liveDeps: () => ({}), runIosSiteLookup: async () => ({ status: 200, body: {} }) }));

import iosDelete from '../../api/ios/delete-account.js';
import webDelete from '../../api/web-app/delete-account.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const post = async (h: any, header: boolean) => { const r = res(); await h({ method: 'POST', headers: { authorization: 'Bearer t', ...(header ? { 'x-pb-build': '57' } : {}) }, body: {} }, r); return { code: r.code as number, body: r.body as any }; };
const NOTHING = { ok: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] };
const DID = { bookingsCancelled: 4, ordersCancelled: 1, needsRefund: ['booking:b1'], notCancelled: ['order:o7'] };
const reset = () => { Object.assign(w, { card: false, webSite: false, cancelFails: false, takeDownFails: false, closure: NOTHING }); w.log = { stripe: [], user: 0, alerts: [] }; };

beforeEach(() => {
  reset();
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x');
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

for (const guard of ['alert', '1']) describe(`H109 at the routes, ONE_SITE_GUARD=${guard}`, () => {
  beforeEach(() => { vi.stubEnv('ONE_SITE_GUARD', guard); });

  it('native single route: the card plan cancel fails after the shop was closed: cardCancelFailed AND closure; nothing deleted', async () => {
    vi.stubEnv('ACCOUNT_PLAN_V2', '1');
    Object.assign(w, { card: true, webSite: true, cancelFails: true, closure: { ok: true, shopPaused: true, ...DID } });
    const r = await post(iosDelete, true);
    expect([r.code, r.body]).toEqual([500, { error: 'delete-failed', retryable: true, cardCancelFailed: true, closure: { shopPaused: true, ...DID } }]);
    expect(w.log.user).toBe(0);
    // A closure that did nothing: exactly the answer before H109.
    reset(); Object.assign(w, { card: true, webSite: true, cancelFails: true });
    expect(await post(iosDelete, true)).toEqual({ code: 500, body: { error: 'delete-failed', retryable: true, cardCancelFailed: true } });
  });

  it('native single route: a takedown fails after the card plan was cancelled: cardPlanCanceled AND closure', async () => {
    vi.stubEnv('ACCOUNT_PLAN_V2', '1');
    Object.assign(w, { card: true, webSite: true, takeDownFails: true, closure: { ok: true, shopPaused: true, ...DID } });
    const r = await post(iosDelete, true);
    expect([r.code, r.body]).toEqual([500, { error: 'delete-failed', cardPlanCanceled: true, closure: { shopPaused: true, ...DID } }]);
    expect(w.log.user).toBe(0);
  });

  it('native single route: the closure stopped part way: retryable AND closure', async () => {
    vi.stubEnv('ACCOUNT_PLAN_V2', '1');
    Object.assign(w, { closure: { ok: false, reason: 'cancel-failed', shopPaused: true, ...DID } });
    expect(await post(iosDelete, true)).toEqual({ code: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...DID } } });
  });

  it('old iOS route, APP_DELETE_CANCELS_WEB on and off: the closure stopped part way: retryable AND closure', async () => {
    for (const cancels of ['1', '']) {
      reset(); vi.stubEnv('APP_DELETE_CANCELS_WEB', cancels);
      Object.assign(w, { closure: { ok: false, reason: 'refund-pending', shopPaused: true, ...DID } });
      expect(await post(iosDelete, false), `cancels=${cancels}`).toEqual({ code: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...DID } } });
    }
  });

  it('H135: the 40-per-call cap was reached: every route says moreRemaining inside closure', async () => {
    const capped = { ok: false, reason: 'more-remaining', shopPaused: true, ...DID };
    const want = { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...DID, moreRemaining: true } };
    vi.stubEnv('ACCOUNT_PLAN_V2', '1'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
    for (const [name, h, header] of [['native', iosDelete, true], ['old ios', iosDelete, false], ['web', webDelete, false]] as const) {
      reset(); Object.assign(w, { closure: capped });
      expect(await post(h, header), name).toEqual({ code: 500, body: want });
    }
  });

  it('H136 (contract 6a, unchanged behaviour pinned): the 200 carries what the closure did on every route, and nothing when it did nothing', async () => {
    vi.stubEnv('ACCOUNT_PLAN_V2', '1'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
    for (const [name, h, header] of [['native', iosDelete, true], ['old ios', iosDelete, false], ['web', webDelete, false]] as const) {
      reset(); Object.assign(w, { closure: { ok: true, shopPaused: true, ...DID } });
      const r = await post(h, header);
      expect(r.code, name).toBe(200);
      const { outcome: _o, ...rest } = r.body;
      expect(rest, name).toEqual({ deleted: true, ...DID });
      reset(); Object.assign(w, { closure: { ok: true, shopPaused: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] } });
      const { outcome: _p, ...none } = (await post(h, header)).body;
      expect(none, name).toEqual({ deleted: true });
    }
  });

  it('web route: the card plan cancel fails after the shop was closed, or the closure stopped part way: retryable AND closure', async () => {
    vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
    Object.assign(w, { card: true, webSite: true, cancelFails: true, closure: { ok: true, shopPaused: true, ...DID } });
    expect(await post(webDelete, false)).toEqual({ code: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...DID } } });
    reset(); Object.assign(w, { closure: { ok: false, reason: 'cancel-failed', shopPaused: true, ...DID } });
    expect(await post(webDelete, false)).toEqual({ code: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...DID } } });
    // A closure that did nothing: exactly as before.
    reset(); Object.assign(w, { card: true, webSite: true, cancelFails: true });
    expect(await post(webDelete, false)).toEqual({ code: 500, body: { error: 'delete-failed', retryable: true } });
  });
});
