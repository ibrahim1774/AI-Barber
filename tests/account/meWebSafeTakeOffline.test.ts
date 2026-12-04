// H134: /api/web-app/me `takeOfflineKeepsContent` describes the browser's take offline, so it is true with WEB_SAFE_TAKE_OFFLINE=1 too
// (SAFE_TAKE_OFFLINE for web sites only). Nothing else in the answer moves, and nothing new is read. Any other value: as before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ ent: [] as any[], group: 'base', calls: [] as string[] }));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => null }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCors: () => false, webAppCheckoutOn: () => true, webAppEntitlementsOn: () => true,
  callerFrom: async () => ({ id: 'u1', email: 'a@example.com' }),
  sbRest: async (path: string) => {
    db.calls.push(path);
    if (path.startsWith('web_app_entitlements?')) return db.ent;
    if (path.startsWith('web_app_price_groups?')) return [{ price_group: db.group }];
    return [];
  },
}));

import me from '../../api/web-app/me.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const get = async () => { const r = res(); await me({ method: 'GET', headers: { authorization: 'Bearer t' } }, r); return r; };
const paid = [{ stripe_subscription_id: 's', status: 'active', tier: 'bookings', billing_interval: 'month', created_at: '2026-10-01' }];

beforeEach(() => { vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); Object.assign(db, { ent: [], group: 'base', calls: [] }); });
afterEach(() => vi.unstubAllEnvs());

describe('/api/web-app/me takeOfflineKeepsContent with WEB_SAFE_TAKE_OFFLINE', () => {
  for (const [name, setup] of Object.entries({ 'paid card plan': () => { db.ent = paid; }, 'no plan': () => {}, 'free group': () => { db.group = 'free'; } })) {
    for (const v2 of ['', '1']) {
      it(`${name}, ACCOUNT_PLAN_V2=${v2 || 'off'}: true only for exactly 1, same keys and values otherwise, no extra read`, async () => {
        setup(); vi.stubEnv('ACCOUNT_PLAN_V2', v2);
        const unset = await get();
        expect(unset.body.takeOfflineKeepsContent).toBe(false);
        for (const v of ['', '0', 'true', ' 1']) {
          vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', v);
          expect(JSON.stringify((await get()).body), `v=${JSON.stringify(v)}`).toBe(JSON.stringify(unset.body));
        }
        vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
        db.calls = [];
        const on = await get();
        expect(on.code).toBe(200);
        expect(on.body.takeOfflineKeepsContent).toBe(true);
        expect(JSON.stringify({ ...on.body, takeOfflineKeepsContent: false })).toBe(JSON.stringify(unset.body));
        if (!v2) expect(db.calls.some((c) => c.startsWith('web_app_sites?') || c.startsWith('ios_purchases?'))).toBe(false);
      });
    }
  }
});
