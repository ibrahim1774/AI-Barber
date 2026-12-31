import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ group: null as string | null, err: null as any, ents: [] as any[] }));
vi.mock('../../lib/webApp/appStoreGuard.js', () => ({ appStoreStateOf: async () => null }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCors: () => false,
  webAppCheckoutOn: () => true,
  callerFrom: async () => ({ id: 'u1', email: 'a@example.com' }),
  sbRest: async (path: string) => {
    if (path.startsWith('web_app_price_groups')) { if (h.err) throw h.err; return h.group ? [{ price_group: h.group }] : []; }
    if (path.startsWith('web_app_entitlements')) return h.ents;
    return [];
  },
}));
import me from '../../api/web-app/me.js';

const get = async () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; await me({ method: 'GET', headers: { authorization: 'Bearer t' } }, r); return r; };
beforeEach(() => { vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); h.group = null; h.err = null; h.ents = []; });

describe('GET /api/web-app/me priceGroup', () => {
  it('base when none is stored', async () => { expect((await get()).body.priceGroup).toBe('base'); });
  const ent = (status: string, price_group: string | null, id = 'sub_1') => ({ stripe_subscription_id: id, tier: 'website', billing_interval: 'month', status, price_group, created_at: '2026-12-01T00:00:00Z' });
  it('not paying: base for a stored base, g10 or g20; free stays free', async () => {
    for (const g of ['base', 'g10', 'g20']) { h.group = g; expect((await get()).body.priceGroup).toBe('base'); }
    h.group = 'free'; expect((await get()).body).toMatchObject({ priceGroup: 'free', plan: 'free', entitled: true });
  });
  it('paying: the group of the paid plan, whatever is stored for the account; past_due still counts as paying', async () => {
    for (const g of ['base', 'legacy', 'g10', 'g20']) for (const stored of [null, 'base', 'g10', 'g20', 'free']) for (const status of ['active', 'past_due']) {
      h.ents = [ent(status, g)]; h.group = stored;
      expect((await get()).body).toMatchObject({ priceGroup: g, entitled: true, plan: 'paid' });
    }
  });
  it('a paid row with no group stored is from before the price change: legacy (no backfill needed)', async () => {
    h.ents = [ent('active', null)]; expect((await get()).body.priceGroup).toBe('legacy');
  });
  it('a cancelled g10, g20 or legacy payer is back on the standard prices; a cancelled one with a free group is free', async () => {
    for (const g of ['legacy', 'g10', 'g20', null]) { h.ents = [ent('canceled', g)]; h.group = g === 'g10' ? 'g10' : null; expect((await get()).body).toMatchObject({ priceGroup: 'base', entitled: false }); }
    h.group = 'free'; expect((await get()).body.priceGroup).toBe('free');
  });
  it('an old cancelled plan next to a new one: the group of the live one', async () => {
    h.ents = [ent('active', 'base', 'sub_new'), ent('canceled', 'g20', 'sub_old')]; h.group = 'g20';
    expect((await get()).body.priceGroup).toBe('base');
  });
  it('a free-group account with a paid website plan: the paid group is answered, the bookings floor stays', async () => {
    h.ents = [ent('active', 'legacy')]; h.group = 'free';
    expect((await get()).body).toMatchObject({ priceGroup: 'legacy', plan: 'paid', tier: 'bookings', status: 'active', subscriptionId: 'sub_1' });
  });
  it('fails soft to base when the lookup fails (table missing or Supabase error)', async () => {
    h.err = Object.assign(new Error('supabase 500'), { status: 500 });
    const r = await get(); expect(r.code).toBe(200); expect(r.body.priceGroup).toBe('base');
    h.err = Object.assign(new Error('supabase 404'), { status: 404 });
    expect((await get()).body.priceGroup).toBe('base');
  });
});
