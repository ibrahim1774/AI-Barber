// H1 (PLAN_MATCHES_GATE): /api/web-app/me `appStore` follows the account kind as web checkout does under GATE_ANY_SOURCE=1, so a stray
// tie to an Apple purchase that is not live no longer shows "linked to an App Store purchase that has ended" to an account checkout would
// sell to. Only a 'linked' answer is re-read. Switch off, GATE_ANY_SOURCE off: nothing new read, the answer is unchanged.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const db = vi.hoisted(() => ({ appStore: null as 'active' | 'linked' | null, ent: [] as any[], sites: [] as any[], ios: [] as any[], calls: [] as string[], iosFails: false }));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => db.appStore }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCors: () => false,
  webAppCheckoutOn: () => true,
  webAppEntitlementsOn: () => true,
  authOutage: () => false,
  callerFrom: async () => ({ id: 'u1', email: 'a@example.com' }),
  sbRest: async (path: string) => {
    db.calls.push(path);
    if (path.startsWith('web_app_entitlements?')) return db.ent;
    if (path.startsWith('web_app_sites?')) return db.sites;
    if (path.startsWith('ios_purchases?')) { if (db.iosFails) throw new Error('supabase 500'); return db.ios; }
    if (path.startsWith('web_app_price_groups?')) return [];
    return [];
  },
}));

import me from '../../api/web-app/me.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const get = async () => { const r = res(); await me({ method: 'GET', headers: { authorization: 'Bearer t' } }, r); return r; };

const P = 'com.ibrahim1774.aibarber.';
const card = { stripe_subscription_id: 'sub_1', status: 'active', tier: 'bookings', billing_interval: 'month', created_at: '2026-10-01T00:00:00Z' };
// An Apple purchase of the account that is not live (taken down), with or without an address.
const lapsedApple = (slug: string | null) => ({ original_transaction_id: 'o1', product_id: `${P}bookings.monthly`, environment: 'Production', expires_at: '2020-01-01T00:00:00Z', revoked_at: null, taken_down_at: '2020-02-01T00:00:00Z', site_slug: slug, published_at: slug ? '2019-12-01T00:00:00Z' : null, removed_at: null, user_id: 'u1' });
const webSite = { slug: 'web-site', published_at: '2026-10-01T00:00:00Z', removed_at: null, taken_down_at: null };

const on = () => { vi.stubEnv('PLAN_MATCHES_GATE', '1'); vi.stubEnv('GATE_ANY_SOURCE', '1'); };
beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x');
  Object.assign(db, { appStore: null, ent: [], sites: [], ios: [], calls: [], iosFails: false });
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

// [name, setup, appStore with the switch on] (with it off every case answers 'linked', as today).
const LINKED: Array<[string, () => void, 'active' | 'linked' | null]> = [
  ['web kind (card plan, no Apple address): checkout sells, so null', () => { db.ent = [card]; db.ios = [lapsedApple(null)]; }, null],
  ['web kind (a published web site): null', () => { db.sites = [webSite]; db.ios = [lapsedApple(null)]; }, null],
  ['neither (no plan, the tied purchase has no address): null', () => { db.ios = [lapsedApple(null)]; }, null],
  ['apple kind (lapsed holder): checkout refuses ios_linked_lapsed, so linked', () => { db.ios = [lapsedApple('apple-site')]; }, 'linked'],
  ['mixed kind: linked', () => { db.sites = [webSite]; db.ios = [lapsedApple('apple-site')]; }, 'linked'],
  ['a Sandbox Apple address on Production is not counted (web kind): null', () => { db.ent = [card]; db.ios = [{ ...lapsedApple('sandbox-site'), environment: 'Sandbox' }]; }, null],
];

describe('/api/web-app/me appStore under PLAN_MATCHES_GATE', () => {
  for (const [name, setup, want] of LINKED) {
    it(`appStore 'linked', ${name}`, async () => {
      db.appStore = 'linked';
      setup();
      vi.stubEnv('GATE_ANY_SOURCE', '1');
      const off = await get();
      expect(off.code).toBe(200);
      expect(off.body.appStore).toBe('linked');
      expect(db.calls.some((c) => c.startsWith('ios_purchases?'))).toBe(false); // off: nothing new read
      on();
      const r = await get();
      expect(r.code).toBe(200);
      expect(r.body.appStore).toBe(want);
      // Only appStore can differ, every other key keeps its value and order.
      const { appStore: _a, ...rest } = r.body;
      const { appStore: _b, ...restOff } = off.body;
      expect(JSON.stringify(rest)).toBe(JSON.stringify(restOff));
    });
  }

  it("'active' and null are never re-read or changed", async () => {
    on();
    for (const a of ['active', null] as const) {
      db.appStore = a; db.calls = []; db.ios = [lapsedApple(null)]; db.ent = [card];
      const r = await get();
      expect(r.body.appStore).toBe(a);
      expect(db.calls.some((c) => c.startsWith('ios_purchases?'))).toBe(false);
    }
  });

  it('GATE_ANY_SOURCE off: checkout still refuses every stray tie, so /me keeps linked and reads nothing new', async () => {
    vi.stubEnv('PLAN_MATCHES_GATE', '1');
    db.appStore = 'linked'; db.ent = [card]; db.ios = [lapsedApple(null)];
    const r = await get();
    expect(r.body.appStore).toBe('linked');
    expect(db.calls.some((c) => c.startsWith('ios_purchases?'))).toBe(false);
  });

  it('the kind read fails: linked is kept (logged), /me still answers 200', async () => {
    on();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.appStore = 'linked'; db.ent = [card]; db.iosFails = true;
    const r = await get();
    expect(r.code).toBe(200);
    expect(r.body.appStore).toBe('linked');
    expect(err).toHaveBeenCalled();
  });
});
