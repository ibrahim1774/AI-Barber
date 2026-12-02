// WEB_APPLE_VIEW_ONLY on the drafted publish endpoint: an Apple account (even one that also pays a card plan) gets 403 app-store-account
// before any intent row or lease exists. Off: nothing new is read.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const PLAN_READ = vi.hoisted(() => 'status=in.(active,trialing,past_due)');
const h = vi.hoisted(() => ({ ios: [] as any[], sites: [] as any[], ent: [] as any[], calls: [] as string[], failIos: false, failPlan: false, failGroup: false, prepared: 0, ran: 0, group: 'base', signedIn: true, phone: '' }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<any>()),
  webAppEntitlementsOn: () => true, authOutage: () => false,
  callerFrom: async () => (h.signedIn ? { id: 'u1', email: 'o@example.com' } : null),
  sbRest: async (path: string, init: any = {}) => {
    h.calls.push(`${init.method ?? 'GET'} ${path}`);
    if (path.startsWith('ios_purchases?')) { if (h.failIos) throw new Error('down'); return h.ios; }
    if (path.startsWith('web_app_sites?')) return h.sites;
    // The route's own plan read (the kind reading asks the same table with another query, which keeps working).
    if (path.startsWith('web_app_entitlements?') && path.includes(PLAN_READ) && h.failPlan) throw new Error('down');
    if (path.startsWith('web_app_entitlements?')) return h.ent.length ? [h.ent[0]] : [];
    if (path.startsWith('web_app_price_groups?')) { if (h.failGroup) throw new Error('down'); return [{ price_group: h.group }]; }
    if (path.startsWith('customer_contacts?')) return h.phone ? [{ phone_e164: h.phone }] : [];
    if (path.startsWith('web_app_publish_intents?')) return [{ status: 'live', result: { body: { ok: true } } }];
    return [];
  },
}));
vi.mock('../../lib/webApp/reliability.js', async (orig) => ({
  ...(await orig<any>()),
  reliabilityOn: () => true,
  readDraft: async () => null,
  prepareIntent: async () => { h.prepared++; return { id: 'job1' }; },
}));
vi.mock('../../lib/webApp/publishJobs.js', () => ({ runJob: async () => { h.ran++; }, dispatchJob: () => {} }));
vi.mock('../../lib/bookings/rateLimit.js', () => ({ clientIp: () => '1.1.1.1', iosLimiter: { allow: async () => true } }));

import publish from '../../api/web-app/publish.js';

const P = 'com.ibrahim1774.aibarber.';
const apple = () => ({ original_transaction_id: '2000000000001', product_id: `${P}bookings.monthly`, environment: 'Production', user_id: 'u1', site_slug: 'fresh-cuts', published_at: '2026-10-01', expires_at: new Date(Date.now() + 20 * 86_400_000).toISOString(), revoked_at: null, taken_down_at: null, removed_at: null, last_notification: null });
const card = () => ({ stripe_subscription_id: 'sub_1', status: 'active', tier: 'bookings', billing_interval: 'month', current_period_end: new Date(Date.now() + 10 * 86_400_000).toISOString(), created_at: '2026-10-01' });
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const post = async () => { const r = res(); await publish({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { draftId: 'd1', revision: 1 } }, r); return r; };

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('WEB_APP_RELIABILITY', '1'); vi.stubEnv('WEB_APP_CHECKOUT', '1'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
  vi.stubEnv('SUPABASE_URL', 'https://sb.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
  Object.assign(h, { ios: [], sites: [], ent: [], calls: [], failIos: false, failPlan: false, failGroup: false, prepared: 0, ran: 0, group: 'base', signedIn: true, phone: '' });
  // The saved-phone lookup falls back to the auth admin API: answer "no such user" locally, never the network.
  vi.stubGlobal('fetch', vi.fn(async () => ({ status: 404, json: async () => null })));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('drafted publish endpoint and the view-only guard', () => {
  it('switch on: an Apple account that also pays a card plan gets 403 app-store-account, no intent prepared, none written, no job run', async () => {
    vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
    h.ios = [apple()]; h.ent = [card()];
    const r = await post();
    expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'app-store-account' });
    expect(h.prepared).toBe(0); expect(h.ran).toBe(0);
    expect(h.calls.some((c) => c.includes('web_app_publish_intents'))).toBe(false);
  });
  it('switch on: a kind lookup error answers the existing 503, no intent prepared', async () => {
    vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.ent = [card()]; h.failIos = true;
    const r = await post();
    expect(r.code).toBe(503); expect(r.body).toEqual({ error: 'temporarily-unavailable' });
    expect(h.prepared).toBe(0);
    err.mockRestore();
  });
  it('switch on: a web account still publishes (intent prepared, job run)', async () => {
    vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
    h.sites = [{ slug: 'web-cuts', published_at: '2026-10-02', removed_at: null, taken_down_at: null }]; h.ent = [card()];
    const r = await post();
    expect(r.code).toBe(200);
    expect(h.prepared).toBe(1); expect(h.ran).toBe(1);
  });
  it('switch off: an Apple account with a card plan is not asked about its kind and publishes as before', async () => {
    h.ios = [apple()]; h.ent = [card()];
    const r = await post();
    expect(r.code).toBe(200);
    expect(h.prepared).toBe(1);
    expect(h.calls.some((c) => c.startsWith('GET ios_purchases?'))).toBe(false);
  });
});

// A8: an Apple account with NO web plan used to get 402 subscription-inactive, because the plan check ran before the view-only check.
const nothingStarted = () => { expect(h.prepared).toBe(0); expect(h.ran).toBe(0); expect(h.calls.some((c) => c.includes('web_app_publish_intents'))).toBe(false); };
const readApple = () => h.calls.some((c) => c.startsWith('GET ios_purchases?'));
const readPlan = () => h.calls.some((c) => c.startsWith('GET web_app_entitlements?') && c.includes(PLAN_READ));
const readGroup = () => h.calls.some((c) => c.startsWith('GET web_app_price_groups?'));
describe('drafted publish endpoint: an Apple account with no web plan (A8)', () => {
  for (const guard of ['alert', '1']) {
    describe(`ONE_SITE_GUARD=${guard}`, () => {
      beforeEach(() => vi.stubEnv('ONE_SITE_GUARD', guard));
      it('switch on: 403 app-store-account, not 402 subscription-inactive; nothing started', async () => {
        vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
        h.ios = [apple()];
        const r = await post();
        expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'app-store-account' });
        nothingStarted();
      });
      it('switch on: an ended Apple purchase that held an address is still an Apple account (403 app-store-account)', async () => {
        vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
        h.ios = [{ ...apple(), expires_at: new Date(Date.now() - 5 * 86_400_000).toISOString() }];
        const r = await post();
        expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'app-store-account' });
        nothingStarted();
      });
      it('switch on: a live Apple purchase that has not published yet gets 403 app-store-account', async () => {
        vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
        h.ios = [{ ...apple(), site_slug: null, published_at: null }];
        const r = await post();
        expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'app-store-account' });
        nothingStarted();
      });
      it('switch on: an Apple account in the Free group with no phone gets 403 app-store-account, not phone-required', async () => {
        vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
        h.ios = [apple()]; h.group = 'free';
        const r = await post();
        expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'app-store-account' });
        nothingStarted();
      });
      it('switch off: the same Apple account gets 402 subscription-inactive as before, and its kind is never read', async () => {
        h.ios = [apple()];
        const r = await post();
        expect(r.code).toBe(402); expect(r.body).toEqual({ error: 'subscription-inactive' });
        expect(readApple()).toBe(false);
        nothingStarted();
      });
      // An Apple account is answered before the web plan is looked at, so a web read that is down never turns its answer into 503.
      it('switch on: the price group read is down: still 403 app-store-account, and neither the plan nor the price group is read', async () => {
        vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
        h.ios = [apple()]; h.failGroup = true;
        const r = await post();
        expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'app-store-account' });
        expect(readApple()).toBe(true); expect(readPlan()).toBe(false); expect(readGroup()).toBe(false);
        nothingStarted();
      });
      it('switch on: the plan read is down: still 403 app-store-account, and the plan is never read', async () => {
        vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
        h.ios = [apple()]; h.failPlan = true;
        const r = await post();
        expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'app-store-account' });
        expect(readApple()).toBe(true); expect(readPlan()).toBe(false); expect(readGroup()).toBe(false);
        nothingStarted();
      });
      it('switch off: the same Apple account with the price group read down gets 503 as before, and its kind is never read', async () => {
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        h.ios = [apple()]; h.failGroup = true;
        const r = await post();
        expect(r.code).toBe(503); expect(r.body).toEqual({ error: 'temporarily-unavailable' });
        expect(readApple()).toBe(false); expect(readGroup()).toBe(true);
        nothingStarted();
        err.mockRestore();
      });
    });
  }
});

describe('drafted publish endpoint: every other answer keeps its place with the switch on (A8)', () => {
  beforeEach(() => vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1'));
  it('not signed in: 401 first, the kind is never read', async () => {
    h.signedIn = false; h.ios = [apple()];
    const r = await post();
    expect(r.code).toBe(401); expect(r.body).toEqual({ error: 'unauthorized' });
    expect(readApple()).toBe(false);
  });
  it('an account that is not Apple and has no plan: 402 subscription-inactive', async () => {
    const r = await post();
    expect(r.code).toBe(402); expect(r.body).toEqual({ error: 'subscription-inactive' });
    nothingStarted();
  });
  it('a Sandbox Apple row on the live deployment is not an Apple account: 402 subscription-inactive', async () => {
    h.ios = [{ ...apple(), environment: 'Sandbox' }];
    const r = await post();
    expect(r.code).toBe(402); expect(r.body).toEqual({ error: 'subscription-inactive' });
    nothingStarted();
  });
  it('a kind lookup error with no plan: still 402 subscription-inactive (the 503 keeps its place after the plan check)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.failIos = true;
    const r = await post();
    expect(r.code).toBe(402); expect(r.body).toEqual({ error: 'subscription-inactive' });
    nothingStarted();
    err.mockRestore();
  });
  it('a Free account with no saved phone: 403 phone-required', async () => {
    h.group = 'free';
    const r = await post();
    expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'phone-required' });
    nothingStarted();
  });
  it('a Free account with no saved phone and a kind lookup error: still 403 phone-required', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.group = 'free'; h.failIos = true;
    const r = await post();
    expect(r.code).toBe(403); expect(r.body).toEqual({ error: 'phone-required' });
    nothingStarted();
    err.mockRestore();
  });
  it('a Free account with a saved phone and a kind lookup error: the existing 503, nothing started', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.group = 'free'; h.failIos = true; h.phone = '+12125550123';
    const r = await post();
    expect(r.code).toBe(503); expect(r.body).toEqual({ error: 'temporarily-unavailable' });
    nothingStarted();
    err.mockRestore();
  });
});
