// H3 (b) and H85 at POST /api/ios/publish with the one-site guard on (ONE_SITE_GUARD=alert and =1). The real tie (checkTie + mayTakePurchase,
// built by the live liveTieDeps exactly as livePublishTie builds it, over fake readers) and the address step both read the same in-memory address
// table, so the route is exercised end to end.
//  - H3 (b) SANDBOX_TIE_RULES: a Production purchase on an account with a live Sandbox site goes live; the Sandbox address row is untouched.
//  - H85 SANDBOX_IGNORE_TEST_WEB: when the staging web app holds the account's Sandbox address, published or unpublished with a staging web publish
//    in progress, the address step would refuse anyway, so the tie decides as with the switch off: refused BEFORE the purchase is linked, with
//    planLive. Without that row (or with an unpublished one and nothing in progress) the switch lets it publish.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { addressStepAt, checkTie, liveTieDeps, takeoverAt, type MayTakeDeps } from '../../lib/account/mayTake.js';
import { reportBlocked } from '../../lib/account/blocked.js';
import type { AddressRow, GuardMode } from '../../lib/account/sites.js';
import type { WebSiteFact } from '../../lib/account/kind.js';
import { runIosPublish, type PublishDeps } from '../../lib/ios/publishFlow.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import { fakePurchasesDb } from '../ios/fakePurchasesDb.js';
import { fakeSites } from './fakes/sites.js';

vi.mock('../../lib/account/blocked.js', () => ({ reportBlocked: vi.fn(async () => {}) }));

const NOW = Date.parse('2026-11-18T12:00:00Z');
const OTID = '2000000123';
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const HOSTING = 'com.ibrahim1774.aibarber.hosting.monthly';
const EXPIRES = '2027-01-01T00:00:00.000Z';
const base = { product_id: HOSTING, site_slug: null, user_id: null, expires_at: EXPIRES, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null };
const txOf = (environment: 'Production' | 'Sandbox'): VerifiedTx => ({ originalTransactionId: OTID, transactionId: '2000000555', latestTransactionId: '2000000555', productId: HOSTING, environment, expiresAt: Date.parse(EXPIRES), revoked: false, status: 1, productPurchasedAt: NOW - 1000 });
const siteData = () => ({ shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100', hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' }, about: { heading: 'A', description: ['d'], imageUrl: '' }, services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' }], gallery: [], craftImages: [], staff: [], contact: { address: '1 Main St', email: 'a@b.co' } }) as any;
const stagingSite: WebSiteFact = { slug: 'staging-cuts', published_at: '2026-10-01T00:00:00Z', removed_at: null, taken_down_at: null };

/**
 * One account, one purchase OTID being published (environment `env`), optional other purchases, the address table, and the account's Stripe
 * test-mode web sites. The tie is livePublishTie's own wiring (checkTie over liveTieDeps, switches and ONE_SITE_GUARD read from the env stubs)
 * with fake readers.
 */
function world(o: { env: 'Production' | 'Sandbox'; mode: GuardMode; others?: any[]; rows?: AddressRow[]; testWeb?: WebSiteFact[]; testPlan?: boolean; inflight?: boolean }) {
  const db = fakePurchasesDb([{ ...base, original_transaction_id: OTID, environment: o.env }, ...(o.others ?? [])]);
  const repo = supabasePurchases(db.client);
  const f = fakeSites(o.rows ?? []);
  const inflight = vi.fn(async (_uid: string, _env: 'Production' | 'Sandbox') => o.inflight === true);
  const mayTakeDeps: MayTakeDeps = {
    kindDeps: {
      webSites: async (_u, mode) => (mode === 'test' ? o.testWeb ?? [] : []),
      applePurchases: async (uid) => [...db.rows.values()].filter((r) => r.user_id === uid) as any,
      entitlements: async (_u, mode) => (mode === 'test' && o.testPlan ? [{ stripe_subscription_id: 'sub_test_staging', status: 'active' }] : []),
      now: () => NOW,
    },
    env: () => 'Production',
    address: (uid, env) => f.deps.get(uid, env),
    purchase: async (otid) => { const r = await repo.get(otid); return r ? { original_transaction_id: r.original_transaction_id, user_id: r.user_id, environment: r.environment } : null; },
    purchaseOfSlug: async () => null,
    isFree: async () => false,
    stripeMode: () => 'live',
    // The tie and the address step ask the same "is a web publish in progress?" question (one fake answer for both).
    webPublishInProgress: inflight,
  };
  vi.stubEnv('ONE_SITE_GUARD', o.mode === 'enforce' ? '1' : o.mode);
  const deps: PublishDeps = {
    verify: vi.fn(async () => txOf(o.env)), repo, isTaken: vi.fn(async () => false), writePending: vi.fn(async () => {}),
    publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }) as any),
    readPending: vi.fn(async () => null), userOf: vi.fn(async (t: string) => (t === 'tok' ? { id: USER } : null)), now: () => NOW,
    guardMode: () => o.mode, sites: f.deps, webPublishInProgress: async () => o.inflight === true, sandboxTakeover: false,
    tie: (uid, otid, where) => checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where), addressStep: addressStepAt(where) }, mayTakeDeps)),
  };
  return { db, f, deps, inflight, run: () => runIosPublish({ transactionId: '2000000555', siteData: siteData() } as any, deps, { authorization: 'Bearer tok' }) };
}

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.mocked(reportBlocked).mockClear(); });

describe('live wiring (source pins)', () => {
  it('POST /api/ios/publish uses livePublishTie, which passes addressStepAt; liveTie (every other route) does not', () => {
    const pub = readFileSync(new URL('../../lib/ios/publishFlow.ts', import.meta.url), 'utf8');
    expect(pub.slice(pub.indexOf('export function liveDeps'), pub.indexOf('export async function liveUserOf'))).toContain('tie: livePublishTie,');
    const may = readFileSync(new URL('../../lib/account/mayTake.ts', import.meta.url), 'utf8');
    // Release 2 merge: both are wrapped in H97's closeCheckoutAfterTie (WEB_CHECKOUT_FIXES; a no-op with it off), so publish still closes the web Checkout page.
    expect(may).toContain('export const livePublishTie = (uid: string, otid: string, where: string): Promise<TieDecision> => closeCheckoutAfterTie(checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where), addressStep: addressStepAt(where) })), uid, otid);');
    expect(may).toContain('export const liveTie = (uid: string, otid: string, where: string): Promise<TieDecision> => closeCheckoutAfterTie(checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where) })), uid, otid);');
    // Round 2: the live readers ask the same in-progress question as the address step (absent would count every unpublished web row as in progress).
    expect(may.slice(may.indexOf('export function liveMayTakeDeps'), may.indexOf('export function liveTieDeps'))).toContain("webPublishInProgress: async (uid, env) => (await import('./webInflight.js')).webPublishInProgress(uid, env),");
  });
});

describe('H3 (b) at publish with the guard on: a Sandbox site never refuses a Production purchase', () => {
  const sandboxSiteRow: AddressRow = { user_id: USER, environment: 'Sandbox', slug: 'tester-site', holder: 'apple', published_once: true };
  const sandboxPurchase = { ...base, original_transaction_id: '2000000999', environment: 'Sandbox', user_id: USER, site_slug: 'tester-site', published_at: '2026-10-01T00:00:00Z' };
  for (const mode of ['alert', 'enforce'] as const) {
    it(`${mode}: switch off, refused (409 account-has-site tester-site); switch on, the Production purchase goes live and the Sandbox row is untouched`, async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const off = world({ env: 'Production', mode, others: [sandboxPurchase], rows: [sandboxSiteRow] });
      expect(await off.run()).toMatchObject({ status: 409, body: { error: 'account-has-site', slug: 'tester-site' } });
      expect(off.db.row(OTID)!.user_id).toBeNull();

      vi.stubEnv('SANDBOX_TIE_RULES', '1');
      const on = world({ env: 'Production', mode, others: [sandboxPurchase], rows: [sandboxSiteRow] });
      const r = await on.run();
      expect(r.status).toBe(200);
      expect(on.db.row(OTID)).toMatchObject({ user_id: USER, site_slug: 'fresh-cuts' });
      expect(on.f.row(USER, 'Sandbox')).toEqual({ ...sandboxSiteRow, taken_at: new Date(0).toISOString() });
      expect(on.f.row(USER, 'Production')).toMatchObject({ slug: 'fresh-cuts', holder: 'apple', published_once: true });
      expect(reportBlocked).not.toHaveBeenCalled();
    });
  }
});

describe('H85 at publish with the guard on: the refusal comes before the purchase is linked', () => {
  const stagingRow: AddressRow = { user_id: USER, environment: 'Sandbox', slug: 'staging-cuts', holder: 'web', published_once: true };

  it('addressStepAt: only POST /api/ios/publish is followed by an address step that can refuse', () => {
    expect(addressStepAt('ios/publish')).toBe(true);
    for (const w of ['shop/plan', 'shop/plan (no shop)', 'shop/setup', 'ios/transfer link', 'ios/transfer move (probe)', 'ios/site', 'bookings/live link']) expect(addressStepAt(w)).toBe(false);
  });

  it('1: the staging web app holds the published Sandbox address: the same 409 (with planLive) as with the switch off, and nothing is linked', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const off = world({ env: 'Sandbox', mode: 'enforce', rows: [stagingRow], testWeb: [stagingSite] });
    const offBody = await off.run();
    expect(offBody).toEqual({ status: 409, body: { error: 'account-has-site', slug: 'staging-cuts', reason: 'web-account', planLive: false } });
    expect(off.db.row(OTID)!.user_id).toBeNull();

    vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
    for (const testWeb of [[stagingSite], []]) {
      const on = world({ env: 'Sandbox', mode: 'enforce', rows: [stagingRow], testWeb });
      expect(await on.run()).toEqual(offBody);
      expect(on.db.row(OTID)!.user_id).toBeNull();
      expect(on.deps.publish).not.toHaveBeenCalled();
      expect(on.f.rows).toEqual(off.f.rows);
    }
  });

  it('alert: the same answer with the switch on as with it off', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const off = world({ env: 'Sandbox', mode: 'alert', rows: [stagingRow], testWeb: [stagingSite] });
    const offR = await off.run();
    const offReports = vi.mocked(reportBlocked).mock.calls.slice();
    vi.mocked(reportBlocked).mockClear();
    vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
    const on = world({ env: 'Sandbox', mode: 'alert', rows: [stagingRow], testWeb: [stagingSite] });
    expect(await on.run()).toEqual(offR);
    expect(on.db.row(OTID)!.user_id).toBe(off.db.row(OTID)!.user_id);
    // The tie records and alerts the same refusal with the switch on (the round-1 fix decides it as with the switch off).
    expect(offReports.length).toBeGreaterThan(0);
    expect(vi.mocked(reportBlocked).mock.calls).toEqual(offReports);
  });

  // Round 2: the staging web app holds the Sandbox address but has not published it yet (a first web publish queued, running, or failed with
  // retries left). The address step adopts such a row only when no web publish is in progress, so the tie asks the same question.
  describe('an unpublished Sandbox address held by the staging web app, with a staging test card plan', () => {
    const unpublishedRow: AddressRow = { ...stagingRow, published_once: false };
    const refused = { status: 409, body: { error: 'account-has-site', slug: '', reason: 'web-account', planLive: true } };

    it('1, a staging web publish in progress: the same 409 (with planLive) as with the switch off, and nothing is linked', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const off = world({ env: 'Sandbox', mode: 'enforce', rows: [unpublishedRow], testPlan: true, inflight: true });
      expect(await off.run()).toEqual(refused);
      expect(off.db.row(OTID)!.user_id).toBeNull();
      expect(off.inflight).not.toHaveBeenCalled(); // switch off: nothing new is read by the tie
      vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
      const on = world({ env: 'Sandbox', mode: 'enforce', rows: [unpublishedRow], testPlan: true, inflight: true });
      expect(await on.run()).toEqual(refused);
      expect(on.db.row(OTID)!.user_id).toBeNull();
      expect(on.deps.publish).not.toHaveBeenCalled();
      expect(on.f.rows).toEqual(off.f.rows);
      expect(on.inflight).toHaveBeenCalledWith(USER, 'Sandbox');
    });

    it('1, no staging web publish in progress: refused with the switch off; with it on the row is adopted and the Sandbox purchase publishes', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const off = world({ env: 'Sandbox', mode: 'enforce', rows: [unpublishedRow], testPlan: true });
      expect(await off.run()).toEqual(refused);
      vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
      const on = world({ env: 'Sandbox', mode: 'enforce', rows: [unpublishedRow], testPlan: true });
      expect((await on.run()).status).toBe(200);
      expect(on.db.row(OTID)).toMatchObject({ user_id: USER, site_slug: 'ios-test-fresh-cuts' });
      expect(on.f.row(USER, 'Sandbox')).toMatchObject({ slug: 'ios-test-fresh-cuts', holder: 'apple' });
    });

    it('a failed in-progress lookup counts as in progress (the switch-off decision)', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
      const w = world({ env: 'Sandbox', mode: 'enforce', rows: [unpublishedRow], testPlan: true });
      w.inflight.mockRejectedValueOnce(new Error('lookup down'));
      expect(await w.deps.tie!(USER, OTID, 'ios/publish')).toEqual({ action: 'refuse', reason: 'web-account', slug: '', planLive: true });
      expect(w.db.row(OTID)!.user_id).toBeNull();
    });

    for (const inflight of [true, false]) {
      it(`alert, web publish ${inflight ? '' : 'not '}in progress: the tie records the same refusals with the switch on only when the address step would refuse`, async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const off = world({ env: 'Sandbox', mode: 'alert', rows: [unpublishedRow], testPlan: true, inflight });
        const offR = await off.run();
        const offReports = vi.mocked(reportBlocked).mock.calls.slice();
        vi.mocked(reportBlocked).mockClear();
        vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
        const on = world({ env: 'Sandbox', mode: 'alert', rows: [unpublishedRow], testPlan: true, inflight });
        const onR = await on.run();
        expect(onR.status).toBe(offR.status);
        if (inflight) expect(vi.mocked(reportBlocked).mock.calls).toEqual(offReports);
        else expect(vi.mocked(reportBlocked).mock.calls.filter((c) => c[0].where === 'ios/publish')).toEqual([]);
      });
    }

    it('the in-progress reader is never asked for a published row, at a tie point with no address step, or with the switch off', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
      const pub = world({ env: 'Sandbox', mode: 'enforce', rows: [stagingRow], testPlan: true, inflight: true });
      await pub.deps.tie!(USER, OTID, 'ios/publish');
      expect(pub.inflight).not.toHaveBeenCalled();
      const plan = world({ env: 'Sandbox', mode: 'enforce', rows: [unpublishedRow], testPlan: true, inflight: true });
      expect(await plan.deps.tie!(USER, OTID, 'shop/plan')).toEqual({ action: 'allow' });
      expect(plan.inflight).not.toHaveBeenCalled();
      vi.unstubAllEnvs();
      vi.stubEnv('ONE_SITE_GUARD', '1');
      const off = world({ env: 'Sandbox', mode: 'enforce', rows: [unpublishedRow], testPlan: true, inflight: true });
      await off.deps.tie!(USER, OTID, 'ios/publish');
      expect(off.inflight).not.toHaveBeenCalled();
    });
  });

  it('1: staging rows but no Sandbox address row: refused with the switch off, published with it on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const off = world({ env: 'Sandbox', mode: 'enforce', testWeb: [stagingSite] });
    expect(await off.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: 'staging-cuts', reason: 'web-account', planLive: false } });
    vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
    const on = world({ env: 'Sandbox', mode: 'enforce', testWeb: [stagingSite] });
    expect((await on.run()).status).toBe(200);
    expect(on.db.row(OTID)).toMatchObject({ user_id: USER, site_slug: 'ios-test-fresh-cuts' });
    expect(on.f.row(USER, 'Sandbox')).toMatchObject({ slug: 'ios-test-fresh-cuts', holder: 'apple' });
  });

  it('a tie point with no address step (shop/plan) still ignores the staging address row with the switch on', async () => {
    vi.stubEnv('SANDBOX_IGNORE_TEST_WEB', '1');
    const w = world({ env: 'Sandbox', mode: 'enforce', rows: [stagingRow], testWeb: [stagingSite] });
    expect(await w.deps.tie!(USER, OTID, 'shop/plan')).toEqual({ action: 'allow' });
    expect(await w.deps.tie!(USER, OTID, 'ios/publish')).toEqual({ action: 'refuse', reason: 'web-account', slug: 'staging-cuts', planLive: false });
  });
});
