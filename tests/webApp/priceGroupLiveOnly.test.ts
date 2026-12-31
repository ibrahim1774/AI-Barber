// H4 PRICE_GROUP_LIVE_ONLY: web_app_price_groups has no environment, so a Free or price-test group stored by the staging deployment (test
// Stripe key) was honoured by production (free hosting and bookings). With the switch, a deployment whose key is not live stores no free or
// test group. Reproduced first: switch off, staging stores 'free' and 'g10' for a new sign-up.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ groups: [] as any[], calls: [] as any[], user: 'u1' }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCors: () => false,
  webAppCheckoutOn: () => true,
  stripeCall: async () => ({ data: [] }),
  callerFrom: async () => ({ id: db.user, email: 'o@example.com' }),
  authOutage: () => false,
  sbRest: async (path: string, init: any = {}) => {
    db.calls.push({ path, ...init });
    if (path.startsWith('web_app_price_groups')) {
      if ((init.method ?? 'GET') === 'GET') return db.groups.slice(0, 1);
      if (!db.groups.length) db.groups.push(init.body);
      return null;
    }
    return [];
  },
}));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => null }));

import handler from '../../api/web-app/price-group.js';
import { assignGroup, priceGroupLiveOnlyOn } from '../../lib/webApp/priceGroup.js';
import { INTERVALS, PORTAL_CONFIG_ENV, PRICE_ENV, TIERS } from '../../lib/webApp/stripeCore.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const post = async (body: any) => { const r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t', 'x-real-ip': '1.1.1.1' }, body }, r); return r; };
const writes = () => db.calls.filter((c) => c.method === 'POST');

let n = 0;
const stage = (key: string, liveOnly: boolean) => {
  vi.unstubAllEnvs();
  vi.stubEnv('WEB_APP_CHECKOUT', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', key);
  vi.stubEnv('WEB_APP_FREE_OPEN', '1'); vi.stubEnv('WEB_APP_FREE_START', '2026-11-12T00:00:00Z');
  vi.stubEnv('WEB_APP_PRICE_TEST_OPEN', '1'); vi.stubEnv('WEB_APP_PRICE_TEST_START', '2026-11-12T00:00:00Z');
  for (const g of ['g10', 'g20'] as const) {
    for (const t of TIERS) for (const i of INTERVALS) vi.stubEnv(PRICE_ENV(t, i, g), `price_${g}_${t}_${i}`);
    vi.stubEnv(PORTAL_CONFIG_ENV(g), `bpc_${g}`);
  }
  vi.stubEnv('SUPABASE_URL', 'https://sb.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
  if (liveOnly) vi.stubEnv('PRICE_GROUP_LIVE_ONLY', '1');
};
beforeEach(() => {
  db.groups = []; db.calls = []; db.user = `u${++n}`;
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({ created_at: '2026-11-13T00:00:00Z' }) }));
});

describe('H4: no Free or price-test group is stored off a live Stripe key', () => {
  it('switch read as === "1"', () => {
    expect(priceGroupLiveOnlyOn({})).toBe(false);
    expect(priceGroupLiveOnlyOn({ PRICE_GROUP_LIVE_ONLY: 'true' })).toBe(false);
    expect(priceGroupLiveOnlyOn({ PRICE_GROUP_LIVE_ONLY: '1' })).toBe(true);
  });

  it('reproduced, switch off: the staging (test key) deployment stores free (g10 is retired: stored as base)', async () => {
    stage('sk_test_x', false);
    expect((await post({ group: 'free' })).body).toEqual({ ok: true, group: 'free' });
    expect(db.groups[0]).toMatchObject({ price_group: 'free' });
    db.groups = []; db.user = `u${++n}`;
    expect(await assignGroup(db.user, 'o@example.com', 'g10', 'client')).toBe('base');
  });

  it('on, test key or no usable key: free, g10 and g20 answer base and nothing is written', async () => {
    for (const key of ['sk_test_x', 'rk_test_x', 'nonsense']) {
      stage(key, true);
      for (const g of ['free', 'g10', 'g20'] as const) {
        db.groups = []; db.calls = []; db.user = `u${++n}`;
        expect(await assignGroup(db.user, 'o@example.com', g, 'client')).toBe('base');
        expect(writes()).toHaveLength(0);
      }
      db.groups = []; db.calls = []; db.user = `u${++n}`;
      expect((await post({ group: 'free' })).body).toEqual({ ok: true, group: 'base' });
      expect(writes()).toHaveLength(0);
    }
  });

  it('on, test key: base is stored as asked, and a group already stored is honoured as before', async () => {
    stage('sk_test_x', true);
    expect(await assignGroup(db.user, 'o@example.com', 'base', 'client')).toBe('base');
    expect(db.groups[0]).toMatchObject({ price_group: 'base' });
    db.groups = [{ price_group: 'free' }]; db.calls = [];
    expect((await post({ group: 'g20' })).body.group).toBe('free');
    expect(writes()).toHaveLength(0);
  });

  it('on, live key: exactly as with the switch off', async () => {
    stage('sk_live_x', true);
    expect((await post({ group: 'free' })).body).toEqual({ ok: true, group: 'free' });
    db.groups = []; db.user = `u${++n}`;
    expect(await assignGroup(db.user, 'o@example.com', 'g20', 'client')).toBe('base');
    expect(db.groups[0]).toMatchObject({ price_group: 'base' });
  });
});
