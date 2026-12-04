// A3 under GATE_BEST_SOURCE: a shop tied to a live Apple purchase uses the owner's live web plan
// when that plan is a higher tier (Website < Bookings < Store). Ties, a failed web read, or a web plan
// that is not live keep the Apple row. Switch off (unset or anything but '1'): exactly the old gateRow.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { gateRow, webAppEntitlementsOn, synthPurchaseRow, type WebEntitlementRecord } from '../../lib/webApp/entitlementGate.js';
import { purchaseLive } from '../../lib/ios/lapse.js';
import { tierOf } from '../../lib/ios/tiers.js';
import { bookingsFollowUpOpen, bookingsOpen, ownerBookingsAllowed } from '../../lib/bookings/core.js';
import { storeFollowUpOpen, storeOpen } from '../../lib/store/core.js';
import { addTeamMember } from '../../lib/bookings/ownerFlow.js';
import { OTID, world } from '../bookings/fakeRepo.js';
import { storeWorld } from '../store/fakeRepo.js';

const P = 'com.ibrahim1774.aibarber.';
const FUT = '2099-01-01T00:00:00Z';
const PAST = '2026-01-01T00:00:00Z';
const apple = (tier: 'hosting' | 'bookings' | 'store', o: any = {}) => ({ original_transaction_id: 'o1', product_id: `${P}${tier}.monthly`, environment: 'Production', expires_at: FUT, revoked_at: null, taken_down_at: null, site_slug: 's', published_at: '2026-10-01T00:00:00Z', user_id: 'u1', ...o });
const card = (tier: 'hosting' | 'bookings' | 'store', o: any = {}) => ({ original_transaction_id: 'web:sub_1', product_id: `${P}${tier}.monthly`, environment: 'Production', expires_at: FUT, revoked_at: null, taken_down_at: null, site_slug: null, published_at: null, user_id: 'u1', ...o });
const THROWS = Symbol('throws');

// gateRow exactly as it was at b2692669 (the round's base). The switch-off oracle.
async function gateRowToday<R>(
  repo: { purchase(otid: string): Promise<R | null>; webEntitlementOf?(userId: string): Promise<R | null> },
  shop: { ios_otid: string | null; owner_id: string },
): Promise<R | null> {
  if (shop.ios_otid) {
    const ios = await repo.purchase(shop.ios_otid);
    if (process.env.GATE_ANY_SOURCE === '1' && !purchaseLive(ios as never) && webAppEntitlementsOn() && repo.webEntitlementOf) {
      try {
        const web = await repo.webEntitlementOf(shop.owner_id);
        if (web && purchaseLive(web as never)) return web;
      } catch (e: any) {
        console.error('[gateRow] web plan lookup failed, keeping the linked purchase (gate stays as it was):', e?.message || e);
      }
    }
    return ios;
  }
  if (!webAppEntitlementsOn() || !repo.webEntitlementOf) return null;
  return repo.webEntitlementOf(shop.owner_id);
}

const IOS: Array<[string, any]> = [
  ['no linked row', null],
  ['apple website live', apple('hosting')],
  ['apple bookings live', apple('bookings')],
  ['apple store live', apple('store')],
  ['apple sandbox website live', apple('hosting', { environment: 'Sandbox' })],
  ['apple lapsed (taken down)', apple('store', { taken_down_at: '2026-11-01T00:00:00Z' })],
  ['apple revoked', apple('hosting', { revoked_at: '2026-11-01T00:00:00Z' })],
  ['apple unbound and expired', apple('bookings', { site_slug: null, published_at: null, expires_at: PAST })],
  ['domain product (never a tier)', apple('hosting', { product_id: `${P}domain.yearly` })],
];
const WEB: Array<[string, any]> = [
  ['no web plan', null],
  ['card website', card('hosting')],
  ['card bookings', card('bookings')],
  ['card store', card('store')],
  ['Free', card('bookings', { original_transaction_id: 'web:free:u1', product_id: `${P}bookings.yearly` })],
  ['card ended', card('store', { taken_down_at: '2026-11-01T00:00:00Z' })],
  ['web read fails', THROWS],
];

type Outcome = { ok: boolean; value?: unknown; error?: string; purchaseCalls: number; webCalls: number };
const mkRepo = (ios: any, web: any, withWeb: boolean) => {
  const purchase = vi.fn(async () => ios);
  const webEntitlementOf = vi.fn(async () => { if (web === THROWS) throw new Error('supabase down'); return web; });
  return { repo: withWeb ? { purchase, webEntitlementOf } : { purchase }, purchase, webEntitlementOf };
};
async function run(fn: typeof gateRow, ios: any, web: any, withWeb: boolean, otid: string | null): Promise<Outcome> {
  const r = mkRepo(ios, web, withWeb);
  try {
    const value = await fn(r.repo as any, { ios_otid: otid, owner_id: 'u1' });
    return { ok: true, value, purchaseCalls: r.purchase.mock.calls.length, webCalls: r.webEntitlementOf.mock.calls.length };
  } catch (e: any) {
    return { ok: false, error: e?.message, purchaseCalls: r.purchase.mock.calls.length, webCalls: r.webEntitlementOf.mock.calls.length };
  }
}
const rank = (row: any) => ({ website: 0, bookings: 1, store: 2 } as Record<string, number>)[tierOf(row?.product_id) ?? ''] ?? -1;

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

for (const guard of ['alert', '1']) {
  describe(`ONE_SITE_GUARD=${guard}`, () => {
    beforeEach(() => vi.stubEnv('ONE_SITE_GUARD', guard));

    it('switch off (unset, empty, 0, true, on): the same answer and the same reads as the old gateRow in every case', async () => {
      let cells = 0;
      for (const best of [undefined, '', '0', 'true', 'on']) {
        for (const any of [undefined, '1']) for (const ent of [undefined, '1']) for (const withWeb of [true, false]) for (const otid of ['o1', null]) {
          for (const [, ios] of IOS) for (const [, web] of WEB) {
            vi.unstubAllEnvs();
            vi.stubEnv('ONE_SITE_GUARD', guard);
            if (best !== undefined) vi.stubEnv('GATE_BEST_SOURCE', best);
            if (any) vi.stubEnv('GATE_ANY_SOURCE', any);
            if (ent) vi.stubEnv('WEB_APP_ENTITLEMENTS', ent);
            const want = await run(gateRowToday as typeof gateRow, ios, web, withWeb, otid);
            const got = await run(gateRow, ios, web, withWeb, otid);
            expect(got).toEqual(want);
            if (want.ok) expect(got.value).toBe(want.value); // the same object, not a copy
            cells++;
          }
        }
      }
      expect(cells).toBe(5 * 2 * 2 * 2 * 2 * IOS.length * WEB.length);
    });

    it('switch on: differs from the old gateRow only for a live Apple row beaten by a live, higher-tier web plan', async () => {
      let changed = 0;
      for (const any of [undefined, '1']) for (const ent of [undefined, '1']) for (const withWeb of [true, false]) for (const otid of ['o1', null]) {
        for (const [, ios] of IOS) for (const [, web] of WEB) {
          vi.unstubAllEnvs();
          vi.stubEnv('ONE_SITE_GUARD', guard);
          vi.stubEnv('GATE_BEST_SOURCE', '1');
          if (any) vi.stubEnv('GATE_ANY_SOURCE', any);
          if (ent) vi.stubEnv('WEB_APP_ENTITLEMENTS', ent);
          const want = await run(gateRowToday as typeof gateRow, ios, web, withWeb, otid);
          const got = await run(gateRow, ios, web, withWeb, otid);
          const reads = !!otid && !!ent && withWeb && purchaseLive(ios) && tierOf(ios.product_id) !== 'store';
          const wins = reads && web !== THROWS && purchaseLive(web) && rank(web) > rank(ios);
          expect(got.ok).toBe(want.ok);
          expect(got.purchaseCalls).toBe(want.purchaseCalls);
          expect(got.webCalls).toBe(want.webCalls + (reads ? 1 : 0));
          if (wins) { expect(got.value).toBe(web); expect(want.value).toBe(ios); changed++; }
          else if (want.ok) expect(got.value).toBe(want.value);
          else expect(got.error).toBe(want.error);
        }
      }
      expect(changed).toBeGreaterThan(0);
    });

    describe('switch on, named cases', () => {
      beforeEach(() => { vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'); vi.stubEnv('GATE_BEST_SOURCE', '1'); });
      const shop = { ios_otid: 'o1', owner_id: 'u1' };
      const mk = (ios: any, web: any) => ({ purchase: vi.fn(async () => ios), webEntitlementOf: vi.fn(async () => { if (web === THROWS) throw new Error('supabase down'); return web; }) });
      const table: Array<[string, any, any, 'ios' | 'web']> = [
        ['Apple Website + card Store: the card', apple('hosting'), card('store'), 'web'],
        ['Apple Website + card Bookings: the card', apple('hosting'), card('bookings'), 'web'],
        ['Apple Bookings + card Store: the card', apple('bookings'), card('store'), 'web'],
        ['Apple Store + card Bookings: Apple', apple('store'), card('bookings'), 'ios'],
        ['Apple Bookings + card Bookings (a tie): Apple', apple('bookings'), card('bookings'), 'ios'],
        ['Apple Website + card Website (a tie): Apple', apple('hosting'), card('hosting'), 'ios'],
        ['Apple Website + Free: Free (Bookings)', apple('hosting'), card('bookings', { original_transaction_id: 'web:free:u1', product_id: `${P}bookings.yearly` }), 'web'],
        ['Apple Website + card Store taken offline: Apple', apple('hosting'), card('store', { taken_down_at: '2026-11-01T00:00:00Z' }), 'ios'],
        ['Apple Website + card Store past its period end: Apple', apple('hosting'), card('store', { expires_at: PAST }), 'ios'],
        ['Apple Website + no web plan: Apple', apple('hosting'), null, 'ios'],
        ['Apple Website + web read fails: Apple', apple('hosting'), THROWS, 'ios'],
        ['Sandbox Apple Website + card Store: the card (the web plan decides)', apple('hosting', { environment: 'Sandbox' }), card('store'), 'web'],
        ['Sandbox Apple Store + card Bookings: Apple, as today', apple('store', { environment: 'Sandbox' }), card('bookings'), 'ios'],
      ];
      for (const [name, ios, web, want] of table) {
        it(name, async () => {
          const repo = mk(ios, web);
          expect(await gateRow(repo, shop)).toBe(want === 'ios' ? ios : web);
        });
      }
      it('Apple Store: the web plan is never read (nothing can beat it)', async () => {
        const ios = apple('store');
        const repo = mk(ios, card('store'));
        expect(await gateRow(repo, shop)).toBe(ios);
        expect(repo.webEntitlementOf).not.toHaveBeenCalled();
      });
      it('a failed web read is logged, does not throw, and keeps the Apple row', async () => {
        const ios = apple('hosting');
        const repo = mk(ios, THROWS);
        await expect(gateRow(repo, shop)).resolves.toBe(ios);
        expect(console.error).toHaveBeenCalled();
      });
      it('WEB_APP_ENTITLEMENTS off: no web read, Apple row', async () => {
        vi.stubEnv('WEB_APP_ENTITLEMENTS', '');
        const ios = apple('hosting');
        const repo = mk(ios, card('store'));
        expect(await gateRow(repo, shop)).toBe(ios);
        expect(repo.webEntitlementOf).not.toHaveBeenCalled();
      });
      it('a repo without the web method: Apple row', async () => {
        const ios = apple('hosting');
        expect(await gateRow({ purchase: async () => ios }, shop)).toBe(ios);
      });
      it('no Apple link: unchanged (the web plan, as today)', async () => {
        const web = card('bookings');
        const repo = mk(null, web);
        expect(await gateRow(repo, { ios_otid: null, owner_id: 'u1' })).toBe(web);
        expect(repo.purchase).not.toHaveBeenCalled();
      });
      it('reads the web plan of the shop owner', async () => {
        const repo = mk(apple('hosting'), card('store'));
        await gateRow(repo, { ios_otid: 'o1', owner_id: 'owner-42' });
        expect(repo.webEntitlementOf).toHaveBeenCalledWith('owner-42');
      });
    });

    describe('with GATE_ANY_SOURCE, all four switch combinations', () => {
      beforeEach(() => vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'));
      const shop = { ios_otid: 'o1', owner_id: 'u1' };
      const live = apple('hosting');
      const lapsed = apple('hosting', { taken_down_at: '2026-11-01T00:00:00Z' });
      const web = card('store');
      const cases: Array<[string | undefined, string | undefined, any, any]> = [
        // [GATE_ANY_SOURCE, GATE_BEST_SOURCE, want for live Apple Website, want for lapsed Apple]
        [undefined, undefined, live, lapsed],
        ['1', undefined, live, web],
        [undefined, '1', web, lapsed],
        ['1', '1', web, web],
      ];
      for (const [any, best, wantLive, wantLapsed] of cases) {
        it(`GATE_ANY_SOURCE=${any ?? 'unset'} GATE_BEST_SOURCE=${best ?? 'unset'}`, async () => {
          if (any) vi.stubEnv('GATE_ANY_SOURCE', any);
          if (best) vi.stubEnv('GATE_BEST_SOURCE', best);
          expect(await gateRow({ purchase: async () => live, webEntitlementOf: async () => web }, shop)).toBe(wantLive);
          expect(await gateRow({ purchase: async () => lapsed, webEntitlementOf: async () => web }, shop)).toBe(wantLapsed);
        });
      }
    });

    describe('through the real gates (fake repos)', () => {
      const rec = (over: Partial<WebEntitlementRecord> = {}): WebEntitlementRecord => ({
        stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', site_slug: null, tier: 'store', billing_interval: 'month',
        status: 'active', environment: 'live', current_period_end: new Date(Date.now() + 86400000).toISOString(), cancel_at_period_end: false,
        updated_at: '2026-10-30T00:00:00Z', ...over,
      });
      beforeEach(() => vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'));

      it('store: Apple Website tied + card Store opens the Store with the switch on, stays closed off', async () => {
        const w = storeWorld();
        w.state.purchases[OTID].product_id = `${P}hosting.monthly`;
        const repo = { ...w.deps.repo, webEntitlementOf: vi.fn(async () => synthPurchaseRow(rec({ tier: 'store' }), null)) };
        expect(await storeOpen(repo, w.shop())).toBe(false);
        expect(repo.webEntitlementOf).not.toHaveBeenCalled();
        vi.stubEnv('GATE_BEST_SOURCE', '1');
        expect(await storeOpen(repo, w.shop())).toBe(true);
        expect(await storeFollowUpOpen(repo, w.shop())).toBe(true);
      });
      it('store: Apple Store tied + card Bookings stays open on the Apple row', async () => {
        vi.stubEnv('GATE_BEST_SOURCE', '1');
        const w = storeWorld();
        const repo = { ...w.deps.repo, webEntitlementOf: vi.fn(async () => synthPurchaseRow(rec({ tier: 'bookings' }), null)) };
        expect(await storeOpen(repo, w.shop())).toBe(true);
        expect(repo.webEntitlementOf).not.toHaveBeenCalled();
      });
      it('bookings: Apple Website tied + card Bookings opens Bookings with the switch on, stays closed off', async () => {
        const w = world();
        w.state.purchases[OTID].product_id = `${P}hosting.monthly`;
        const repo = { ...w.deps.repo, webEntitlementOf: vi.fn(async () => synthPurchaseRow(rec({ tier: 'bookings' }), null)) };
        expect(await bookingsOpen(repo, w.shop())).toBe(false);
        expect(await ownerBookingsAllowed(repo, w.shop())).toBe(false);
        vi.stubEnv('GATE_BEST_SOURCE', '1');
        expect(await bookingsOpen(repo, w.shop())).toBe(true);
        expect(await ownerBookingsAllowed(repo, w.shop())).toBe(true);
        expect(await bookingsFollowUpOpen(repo, w.shop())).toBe(true);
      });
      it('bookings: a failed web read keeps the Apple answer and does not throw', async () => {
        vi.stubEnv('GATE_BEST_SOURCE', '1');
        const w = world();
        w.state.purchases[OTID].product_id = `${P}hosting.monthly`;
        const repo = { ...w.deps.repo, webEntitlementOf: vi.fn(async () => { throw new Error('supabase down'); }) };
        await expect(bookingsOpen(repo, w.shop())).resolves.toBe(false);
        await expect(bookingsFollowUpOpen(repo, w.shop())).resolves.toBe(true);
      });
      it('team members: Apple Bookings tied + card Store gets the Store limit (5) with the switch on, 2 off', async () => {
        const AUTH = 'Bearer owner-jwt';
        const off = world();
        off.state.purchases[OTID].product_id = `${P}bookings.monthly`;
        off.state.members = off.state.members.slice(0, 1);
        (off.deps.repo as any).webEntitlementOf = async () => synthPurchaseRow(rec({ tier: 'store' }), null);
        expect((await addTeamMember(AUTH, { name: 'Jay' }, off.deps)).status).toBe(200);
        expect(await addTeamMember(AUTH, { name: 'Tom' }, off.deps)).toEqual({ status: 409, body: { error: 'member-limit', limit: 2 } });

        vi.stubEnv('GATE_BEST_SOURCE', '1');
        const on = world();
        on.state.purchases[OTID].product_id = `${P}bookings.monthly`;
        on.state.members = on.state.members.slice(0, 1);
        (on.deps.repo as any).webEntitlementOf = async () => synthPurchaseRow(rec({ tier: 'store' }), null);
        const r = await addTeamMember(AUTH, { name: 'Jay' }, on.deps);
        expect(r.status).toBe(200);
        expect((r.body as any).limit).toBe(5);
      });
    });
  });
}
