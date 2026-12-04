// H84: the App Store demo account only worked with the first Sandbox Apple ID that published on it. SANDBOX_TAKEOVER=1 lets a NEW Sandbox
// purchase take over an account whose other bound purchases are ALL Sandbox and no longer live, exactly as a first purchase would. Production
// purchases and Production rows are never affected. Always (switch or not): the owner is alerted when a publish is refused because the account
// already holds a site on a different purchase (the liveSitesOfUser 409), at most once per account per hour.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runIosPublish, runIosSiteLookup, resetDifferentAppleIdAlerts, DIFFERENT_APPLE_ID_ALERT_BUDGET_MS, DIFFERENT_APPLE_ID_ALERT_MS, type PublishDeps } from '../../lib/ios/publishFlow.js';
import { accountPlan, type PlanDeps as AccountPlanDeps } from '../../lib/account/plan.js';
import type { MaintenanceDeps } from '../../lib/account/maintenance.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import { APPLE_PURCHASES_PAGE, checkTie, liveMayTakeDeps, mayTakePurchase, takeoverAt, type MayTakeDeps, type TieCheck } from '../../lib/account/mayTake.js';
import { refreshPlan, type PlanDeps } from '../../lib/ios/planFlow.js';
import { setupShop } from '../../lib/bookings/ownerFlow.js';
import { world as bookingsWorld } from '../bookings/fakeRepo.js';
import { ALL_OF_USER_LIMIT, type PurchaseRow } from '../../lib/ios/purchases.js';
import { endedSandbox, sandboxTakeoverCheck, sandboxTakeoverOf, sandboxTakeoverOn } from '../../lib/account/sandboxTakeover.js';
import { liveSitesDeps, tryReleaseForTakeover, type AddressRow, type GuardMode, type SitesDeps } from '../../lib/account/sites.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import type { ApplePurchaseFact } from '../../lib/account/kind.js';
import { reportBlocked } from '../../lib/account/blocked.js';
import { fakePurchasesDb } from '../ios/fakePurchasesDb.js';
import { fakeSites } from './fakes/sites.js';

vi.mock('../../lib/account/blocked.js', () => ({ reportBlocked: vi.fn(async () => {}) }));

const NOW = 1_800_000_000_000;
const HOUR = 3600_000;
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const NEW = '2000000999';
const OLD = '2000000111';
const PROD_OLD = '1000000222';
const PRODUCT = 'com.ibrahim1774.aibarber.hosting.monthly';
const FUTURE = new Date(NOW + 30 * 86_400_000).toISOString();
const ENDED = new Date(NOW - 2 * HOUR).toISOString(); // expired over GRACE_MS (1 hour) ago
const OLD_SLUG = 'ios-test-fresh-cuts';

const siteData = (shopName = 'Fresh Cuts') => ({
  shopName, area: 'Brooklyn', phone: '555-0100',
  hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
  about: { heading: 'A', description: ['d'], imageUrl: '' },
  services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' }], gallery: [], craftImages: [], staff: [],
  contact: { address: '1 Main St', email: 'a@b.co' },
}) as any;

const txOf = (environment: 'Production' | 'Sandbox'): VerifiedTx => ({ originalTransactionId: NEW, transactionId: '2000000555', latestTransactionId: '2000000555', productId: PRODUCT, environment, expiresAt: NOW + 30 * 86_400_000, revoked: false, status: 1, productPurchasedAt: NOW - 1000 });
const purchase = (over: Record<string, unknown>) => ({ product_id: PRODUCT, environment: 'Sandbox', site_slug: null, user_id: USER, expires_at: FUTURE, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null, ...over });
/** The demo account: its first reviewer's Sandbox purchase, bound and published, ended two hours ago. */
const oldSandbox = (over: Record<string, unknown> = {}) => purchase({ original_transaction_id: OLD, site_slug: OLD_SLUG, published_at: '2026-10-01T00:00:00Z', expires_at: ENDED, ...over });
const sandboxRow = (slug = OLD_SLUG): AddressRow => ({ user_id: USER, environment: 'Sandbox', slug, holder: 'apple', published_once: true });

/** The new purchase's link and slug (an upserted row that was never linked has neither column). */
const link = (r: any) => ({ user_id: r?.user_id ?? null, site_slug: r?.site_slug ?? null });

const throwingSites = (): SitesDeps => new Proxy({} as SitesDeps, { get: (_t, name) => () => { throw new Error(`the address table must not be touched with the guard off (${String(name)})`); } });

type ShopLink = { original_transaction_id: string; environment: string | null };
function world(rows: any[], o: { mode: GuardMode; sites?: SitesDeps; takeover?: boolean; env?: 'Production' | 'Sandbox'; over?: Partial<PublishDeps>; shops?: () => ShopLink[] }) {
  const db = fakePurchasesDb(rows);
  // One shop-link source for both the tie (mayTake) and publish's own takeover check (review round 3). Default: no shop.
  const shopPurchases = vi.fn(async (_uid: string) => (o.shops ? o.shops() : []));
  const repo = supabasePurchases(db.client);
  const alert = vi.fn(async (_s: string, _l: string[]) => {});
  // The real tie (checkTie + mayTakePurchase) over the same rows, with the switch as given (liveTieDeps reads it from the environment).
  const mayDeps: MayTakeDeps = {
    kindDeps: { webSites: async () => [], applePurchases: async (uid) => [...db.rows.values()].filter((r) => r.user_id === uid) as any, entitlements: async () => [], now: () => NOW },
    env: () => 'Production',
    address: async (uid, env) => (o.sites && o.mode !== 'off' ? o.sites.get(uid, env) : null),
    purchase: async (otid) => (db.row(otid) as any) ?? null,
    purchaseOfSlug: async (slug) => { const p = [...db.rows.values()].find((r) => r.site_slug === slug); return p ? { original_transaction_id: p.original_transaction_id, user_id: p.user_id } : null; },
    purchaseSlug: async (otid) => { const r = db.row(otid); return r ? { site_slug: (r.site_slug as string | null) ?? null } : null; },
    shopPurchases,
  };
  const report = vi.fn(async () => {});
  const tie = (uid: string, otid: string, where: string) => checkTie(uid, otid, where, { mode: () => o.mode, mayTake: (u, t, m) => mayTakePurchase(u, t, mayDeps, { guard: m, sandboxTakeover: (o.takeover ?? sandboxTakeoverOn()) && takeoverAt(where) }), report });
  const deps: PublishDeps = {
    verify: vi.fn(async () => txOf(o.env ?? 'Sandbox')), repo,
    isTaken: vi.fn(async (slug: string) => [...db.rows.values()].some((r) => r.site_slug === slug)),
    writePending: vi.fn(async () => {}),
    publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }) as any),
    readPending: vi.fn(async () => null), userOf: vi.fn(async (t: string) => (t === 'tok' ? { id: USER } : null)),
    emailOf: vi.fn(async () => 'demo@example.com'),
    now: () => NOW, guardMode: () => o.mode, sites: o.sites, webPublishInProgress: async () => false, tie, alert,
    sandboxTakeover: o.takeover, shopPurchases, ...o.over,
  };
  return { db, deps, alert, report, shopPurchases, run: () => runIosPublish({ transactionId: '2000000555', siteData: siteData() } as any, deps, { authorization: 'Bearer tok' }) };
}

const MODES: GuardMode[] = ['off', 'alert', 'enforce'];
const sitesFor = (mode: GuardMode, seed: AddressRow[] = [sandboxRow()]) => (mode === 'off' ? { deps: throwingSites(), rows: null as AddressRow[] | null } : (() => { const f = fakeSites(seed); return { deps: f.deps, rows: f.rows }; })());

beforeEach(() => {
  resetDifferentAppleIdAlerts();
  vi.mocked(reportBlocked).mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the rule (lib/account/sandboxTakeover.ts)', () => {
  it('the switch is on only for exactly "1"', () => {
    expect(sandboxTakeoverOn({ SANDBOX_TAKEOVER: '1' })).toBe(true);
    for (const v of [undefined, '', '0', 'true', 'yes', ' 1']) expect(sandboxTakeoverOn({ SANDBOX_TAKEOVER: v })).toBe(false);
  });
  it('ended = a Sandbox purchase that is revoked or expired over an hour ago (taken down alone is not); a Production row is never "ended" here', () => {
    expect(endedSandbox({ environment: 'Sandbox', revoked_at: '2026-01-01T00:00:00Z', expires_at: FUTURE }, NOW)).toBe(true);
    // review round 1: the owner's "take my website offline" stamps taken_down_at on a subscription that is still paying: not ended
    expect(endedSandbox({ environment: 'Sandbox', revoked_at: null, taken_down_at: '2026-01-01T00:00:00Z', expires_at: FUTURE }, NOW)).toBe(false);
    expect(endedSandbox({ environment: 'Sandbox', revoked_at: null, taken_down_at: '2026-01-01T00:00:00Z', expires_at: ENDED }, NOW)).toBe(true);
    expect(endedSandbox({ environment: 'Sandbox', revoked_at: null, expires_at: ENDED }, NOW)).toBe(true);
    expect(endedSandbox({ environment: 'Sandbox', revoked_at: null, expires_at: new Date(NOW - 30 * 60_000).toISOString() }, NOW)).toBe(false);
    expect(endedSandbox({ environment: 'Sandbox', revoked_at: null, expires_at: FUTURE }, NOW)).toBe(false);
    expect(endedSandbox({ environment: 'Sandbox', revoked_at: null, expires_at: null }, NOW)).toBe(false);
    expect(endedSandbox({ environment: 'Production', revoked_at: '2026-01-01T00:00:00Z', expires_at: ENDED }, NOW)).toBe(false);
    expect(endedSandbox({ environment: null, revoked_at: '2026-01-01T00:00:00Z' }, NOW)).toBe(false);
  });
  it('a takeover needs a Sandbox purchase and at least one other bound purchase, every one of them ended Sandbox', () => {
    const old = { original_transaction_id: OLD, environment: 'Sandbox', site_slug: 'a', revoked_at: null, expires_at: ENDED };
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old], NOW)).toEqual([old]);
    expect(sandboxTakeoverOf(NEW, 'Production', [old], NOW)).toBeNull();
    expect(sandboxTakeoverOf(NEW, null, [old], NOW)).toBeNull();
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [], NOW)).toBeNull();
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [{ ...old, site_slug: null }], NOW)).toBeNull(); // unbound rows are not "other bound purchases"
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [{ ...old, original_transaction_id: NEW }], NOW)).toBeNull(); // its own row does not count
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old, { ...old, original_transaction_id: 'X', expires_at: FUTURE }], NOW)).toBeNull(); // one still live
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old, { ...old, original_transaction_id: PROD_OLD, environment: 'Production', revoked_at: '2026-01-01T00:00:00Z' }], NOW)).toBeNull();
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old, { ...old, original_transaction_id: 'Y', environment: null }], NOW)).toBeNull();
  });
});

describe('mayTakePurchase with SANDBOX_TAKEOVER', () => {
  const UID = USER;
  const fact = (over: Partial<ApplePurchaseFact> & { original_transaction_id: string }): ApplePurchaseFact => ({ product_id: PRODUCT, environment: 'Sandbox', expires_at: ENDED, revoked_at: null, taken_down_at: null, site_slug: OLD_SLUG, published_at: '2026-10-01T00:00:00Z', user_id: UID, ...over });
  function mdeps(purchases: ApplePurchaseFact[], row: AddressRow | null, incomingEnv: string, web: any[] = []): MayTakeDeps {
    return {
      kindDeps: { webSites: async () => web, applePurchases: async () => purchases, entitlements: async () => [], now: () => NOW },
      env: () => 'Production',
      address: async () => row,
      purchase: async (otid) => (otid === NEW ? { original_transaction_id: NEW, user_id: null, environment: incomingEnv } : (purchases.find((p) => p.original_transaction_id === otid) as any) ?? null),
      purchaseOfSlug: async (slug) => { const p = purchases.find((x) => x.site_slug === slug); return p ? { original_transaction_id: p.original_transaction_id!, user_id: p.user_id ?? null } : null; },
      purchaseSlug: async (otid) => (otid === NEW ? { site_slug: null } : { site_slug: purchases.find((p) => p.original_transaction_id === otid)?.site_slug ?? null }),
      shopPurchases: async () => [],
    };
  }
  const old = fact({ original_transaction_id: OLD });
  const row = sandboxRow();
  it('switch off: today\'s other-apple-id, with and without the address row', async () => {
    for (const r of [row, null]) {
      expect(await mayTakePurchase(UID, NEW, mdeps([old], r, 'Sandbox'))).toMatchObject({ may: false, reason: 'other-apple-id', slug: OLD_SLUG, environment: 'Sandbox' });
      expect(await mayTakePurchase(UID, NEW, mdeps([old], r, 'Sandbox'), { sandboxTakeover: false })).toMatchObject({ may: false, reason: 'other-apple-id' });
    }
  });
  it('on: a Sandbox purchase may take an account whose only other bound purchase is an ended Sandbox one (row or no row)', async () => {
    for (const r of [row, null]) expect(await mayTakePurchase(UID, NEW, mdeps([old], r, 'Sandbox'), { sandboxTakeover: true })).toEqual({ may: true });
    // revoked counts as ended too, whatever the expiry
    expect(await mayTakePurchase(UID, NEW, mdeps([{ ...old, expires_at: FUTURE, revoked_at: '2026-01-01T00:00:00Z' }], row, 'Sandbox'), { sandboxTakeover: true })).toEqual({ may: true });
    // review round 1: taken down (offline) while the subscription still pays is NOT ended: today's refusal
    expect(await mayTakePurchase(UID, NEW, mdeps([{ ...old, expires_at: FUTURE, taken_down_at: '2026-01-01T00:00:00Z' }], row, 'Sandbox'), { sandboxTakeover: true })).toMatchObject({ may: false, reason: 'other-apple-id', slug: OLD_SLUG });
  });
  it('on: still refused when the old Sandbox purchase is live, when any Production row is bound, for a Production purchase, and for an unknown environment', async () => {
    const on = { sandboxTakeover: true };
    expect(await mayTakePurchase(UID, NEW, mdeps([{ ...old, expires_at: FUTURE }], row, 'Sandbox'), on)).toMatchObject({ may: false, reason: 'other-apple-id' });
    const prodEnded = fact({ original_transaction_id: PROD_OLD, environment: 'Production', site_slug: 'fresh-cuts', revoked_at: '2026-01-01T00:00:00Z', removed_at: '2026-02-01T00:00:00Z' });
    expect(await mayTakePurchase(UID, NEW, mdeps([old, prodEnded], row, 'Sandbox'), on)).toMatchObject({ may: false, reason: 'other-apple-id' });
    // A Production purchase, or a row with no known environment: exactly the switch-off answer, whatever it is.
    const prodOld = fact({ original_transaction_id: PROD_OLD, environment: 'Production', site_slug: 'fresh-cuts', revoked_at: '2026-01-01T00:00:00Z' });
    const prodRow: AddressRow = { ...row, environment: 'Production', slug: 'fresh-cuts' };
    expect(await mayTakePurchase(UID, NEW, mdeps([prodOld], prodRow, 'Production'), on)).toMatchObject({ may: false, reason: 'other-apple-id', slug: 'fresh-cuts' });
    expect(await mayTakePurchase(UID, NEW, mdeps([old, prodOld], null, 'Production'), on)).toMatchObject({ may: false, reason: 'other-apple-id', slug: 'fresh-cuts' });
    for (const [ps, r, env] of [[[old], null, 'Production'], [[old], { ...row, environment: 'Production' }, 'Production'], [[{ ...old, environment: null as any }], null, 'Sandbox'], [[old, { ...old, original_transaction_id: 'NOENV', environment: null as any }], row, 'Sandbox']] as const) {
      expect(await mayTakePurchase(UID, NEW, mdeps(ps as any, r as any, env), on)).toEqual(await mayTakePurchase(UID, NEW, mdeps(ps as any, r as any, env)));
    }
  });
  it('on: web and mixed refusals never change', async () => {
    const web = [{ slug: 'cuts', published_at: '2026-10-01T00:00:00Z' }];
    expect(await mayTakePurchase(UID, NEW, mdeps([], null, 'Sandbox', web), { sandboxTakeover: true })).toMatchObject({ may: false, reason: 'web-account' });
    expect(await mayTakePurchase(UID, NEW, mdeps([old], row, 'Sandbox', web), { sandboxTakeover: true })).toMatchObject({ may: false, reason: 'mixed' });
  });
  it('checkTie at alert and at 1: on = allow with nothing reported; off = today (alert allows and reports, 1 refuses)', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      const report = vi.fn(async () => {});
      const on = await checkTie(UID, NEW, 'ios/publish', { mode: () => mode, mayTake: (u, t, m) => mayTakePurchase(u, t, mdeps([old], row, 'Sandbox'), { guard: m, sandboxTakeover: true }), report });
      expect(on).toEqual({ action: 'allow' });
      expect(report).not.toHaveBeenCalled();
      const off = await checkTie(UID, NEW, 'ios/publish', { mode: () => mode, mayTake: (u, t, m) => mayTakePurchase(u, t, mdeps([old], row, 'Sandbox'), { guard: m }), report });
      expect(off).toEqual(mode === 'enforce' ? { action: 'refuse', reason: 'other-apple-id', slug: OLD_SLUG } : { action: 'allow' });
      expect(report).toHaveBeenCalledWith(expect.objectContaining({ reason: 'other-apple-id', environment: 'Sandbox' }));
    }
  });
  it('the live tie reads the switch from the environment (source pin: liveTieDeps passes sandboxTakeoverOn() unless told not to)', () => {
    const src = readFileSync(new URL('../../lib/account/mayTake.ts', import.meta.url), 'utf8');
    const live = src.slice(src.indexOf('export function liveTieDeps'), src.indexOf('export const liveTie ='));
    expect(live).toContain('sandboxTakeover: opts.sandboxTakeover !== false && sandboxTakeoverOn()');
  });
});

describe('iOS publish: the demo account with a second Sandbox Apple ID', () => {
  it('switch off: today\'s 409 account-has-site with the old site, nothing linked, bound or deployed, at every guard mode', async () => {
    for (const mode of MODES) {
      resetDifferentAppleIdAlerts();
      const s = sitesFor(mode);
      const t = world([oldSandbox()], { mode, sites: s.deps });
      expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
      expect(link(t.db.row(NEW))).toEqual({ user_id: null, site_slug: null });
      expect(t.deps.writePending).not.toHaveBeenCalled();
      expect(t.deps.publish).not.toHaveBeenCalled();
      if (s.rows) expect(s.rows).toEqual([expect.objectContaining(sandboxRow())]);
    }
  });
  it('switch on (deps), old Sandbox purchase ended: 200 on a new slug, linked, the Sandbox address row moved to it; the old purchase is untouched', async () => {
    for (const mode of MODES) {
      const s = sitesFor(mode);
      const t = world([oldSandbox()], { mode, sites: s.deps, takeover: true });
      const r: any = await t.run();
      expect(r.status).toBe(200);
      const slug = t.db.row(NEW)!.site_slug;
      expect(slug).toMatch(new RegExp(`^${OLD_SLUG}-`));
      expect(t.db.row(NEW)).toMatchObject({ user_id: USER });
      expect(r.body.siteId).toBe(slug);
      expect(t.db.row(OLD)).toMatchObject({ user_id: USER, site_slug: OLD_SLUG, published_at: '2026-10-01T00:00:00Z', revoked_at: null, removed_at: null, taken_down_at: null });
      if (s.rows) expect(s.rows).toEqual([expect.objectContaining({ user_id: USER, environment: 'Sandbox', slug, holder: 'apple', published_once: true })]);
      expect(t.alert).not.toHaveBeenCalled();
      expect(t.report).not.toHaveBeenCalled();
      expect(reportBlocked).not.toHaveBeenCalled();
    }
  });
  it('switch on through the environment: SANDBOX_TAKEOVER=1 takes over, SANDBOX_TAKEOVER=true does not', async () => {
    vi.stubEnv('SANDBOX_TAKEOVER', '1');
    const on = world([oldSandbox()], { mode: 'enforce', sites: fakeSites([sandboxRow()]).deps });
    expect((await on.run()).status).toBe(200);
    vi.stubEnv('SANDBOX_TAKEOVER', 'true');
    const off = world([oldSandbox()], { mode: 'enforce', sites: fakeSites([sandboxRow()]).deps });
    expect((await off.run()).status).toBe(409);
  });
  it('a Production row the account also holds wins over the switch (bound and removed, ended): refused, nothing written', async () => {
    for (const mode of MODES) {
      resetDifferentAppleIdAlerts();
      const s = sitesFor(mode, [sandboxRow(), { user_id: USER, environment: 'Production', slug: 'fresh-cuts', holder: 'apple', published_once: true }]);
      const prod = purchase({ original_transaction_id: PROD_OLD, environment: 'Production', site_slug: 'fresh-cuts', published_at: '2026-09-01T00:00:00Z', expires_at: ENDED, revoked_at: '2026-10-01T00:00:00Z', removed_at: '2026-10-02T00:00:00Z' });
      const t = world([oldSandbox(), prod], { mode, sites: s.deps, takeover: true });
      expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
      expect(link(t.db.row(NEW))).toEqual({ user_id: null, site_slug: null });
      expect(t.db.row(PROD_OLD)).toMatchObject({ site_slug: 'fresh-cuts', user_id: USER });
      if (s.rows) expect(s.rows).toHaveLength(2);
    }
  });
  it('refused as today when the old Sandbox purchase is still live, for a Production purchase, or when the purchases cannot be read', async () => {
    for (const mode of MODES) {
      resetDifferentAppleIdAlerts();
      const live = world([oldSandbox({ expires_at: FUTURE })], { mode, sites: sitesFor(mode).deps, takeover: true });
      expect((await live.run()).status).toBe(409);
      expect(link(live.db.row(NEW)).site_slug).toBeNull();
      resetDifferentAppleIdAlerts();
      const prod = world([oldSandbox()], { mode, sites: sitesFor(mode).deps, takeover: true, env: 'Production' });
      expect((await prod.run()).status).toBe(409);
      expect(link(prod.db.row(NEW)).site_slug).toBeNull();
      resetDifferentAppleIdAlerts();
      const down = world([oldSandbox()], { mode, sites: sitesFor(mode).deps, takeover: true });
      down.deps.repo.allOfUser = async () => { throw new Error('ios_purchases allOfUser failed: boom'); };
      expect((await down.run()).status).toBe(409);
      expect(link(down.db.row(NEW)).site_slug).toBeNull();
    }
  });
  it('a full page of bound purchases (maybe more) never takes over, at alert and at 1', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      const f = fakeSites([sandboxRow()]);
      const t = world([oldSandbox()], { mode, sites: f.deps, takeover: true });
      // Every row an ended Sandbox one, the account's own address slug among them: only the full-page guard keeps the publish from going through.
      const many = [oldSandbox(), ...Array.from({ length: ALL_OF_USER_LIMIT - 1 }, (_, i) => ({ ...oldSandbox(), original_transaction_id: `O${i}`, site_slug: `s${i}` }))] as any;
      expect(many).toHaveLength(ALL_OF_USER_LIMIT);
      t.deps.repo.allOfUser = async () => many;
      expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
      expect(link(t.db.row(NEW))).toEqual({ user_id: null, site_slug: null });
      expect(f.calls).not.toContain('releaseSandboxApple');
      expect(f.rows).toEqual([expect.objectContaining(sandboxRow())]);
    }
  });
  it('a purchase ALREADY linked to the account (the plan check or shop setup took it over first): the address step moves the Sandbox row at alert and 1; off: today\'s refusal at 1', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      const linked = purchase({ original_transaction_id: NEW, user_id: USER });
      const f = fakeSites([sandboxRow()]);
      const on = world([oldSandbox(), linked], { mode, sites: f.deps, takeover: true });
      expect((await on.run()).status).toBe(200);
      expect(f.rows).toEqual([expect.objectContaining({ environment: 'Sandbox', slug: on.db.row(NEW)!.site_slug, published_once: true })]);
      expect(reportBlocked).not.toHaveBeenCalled();
      const g = fakeSites([sandboxRow()]);
      const off = world([oldSandbox(), { ...linked }], { mode, sites: g.deps });
      const r = await off.run();
      if (mode === 'enforce') expect(r).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG, reason: 'other-apple-id' } });
      else expect(r.status).toBe(200); // alert: recorded and published as today
      expect(reportBlocked).toHaveBeenCalledWith(expect.objectContaining({ reason: 'other-apple-id', where: 'ios/publish address' }));
      expect(g.rows).toEqual([expect.objectContaining(sandboxRow())]);
      vi.mocked(reportBlocked).mockClear();
    }
  });
  it('the address row is never moved when the Sandbox row sits on a purchase that is not one of the ended ones', async () => {
    const f = fakeSites([sandboxRow('ios-test-someone-else')]);
    const linked = purchase({ original_transaction_id: NEW, user_id: USER });
    const t = world([oldSandbox(), linked], { mode: 'enforce', sites: f.deps, takeover: true });
    expect((await t.run())).toMatchObject({ status: 409, body: { error: 'account-has-site', slug: 'ios-test-someone-else', reason: 'other-apple-id' } });
    expect(f.calls).not.toContain('releaseSandboxApple');
    expect(f.rows).toHaveLength(1);
  });
  it('tryReleaseForTakeover: false with the guard off, without the reader, on a missing table or an error; deletes only the Sandbox Apple row', async () => {
    expect(await tryReleaseForTakeover(USER, OLD_SLUG, 'off', throwingSites())).toBe(false);
    const { releaseSandboxApple: _drop, ...noReader } = fakeSites([sandboxRow()]).deps;
    expect(await tryReleaseForTakeover(USER, OLD_SLUG, 'enforce', noReader as SitesDeps)).toBe(false);
    expect(await tryReleaseForTakeover(USER, OLD_SLUG, 'enforce', fakeSites([], { missing: true }).deps)).toBe(false);
    expect(await tryReleaseForTakeover(USER, OLD_SLUG, 'enforce', fakeSites([sandboxRow()], { failWrites: true }).deps)).toBe(false);
    const f = fakeSites([sandboxRow(), { ...sandboxRow(), environment: 'Production' }, { ...sandboxRow('web-x'), holder: 'web' }]);
    expect(await tryReleaseForTakeover(USER, OLD_SLUG, 'alert', f.deps)).toBe(true);
    expect(f.rows.map((r) => `${r.environment}:${r.slug}`)).toEqual(['Production:ios-test-fresh-cuts', 'Sandbox:web-x']);
  });
});

describe('the owner alert on the different-Apple-ID refusal (always on)', () => {
  it('sent once with who and what; not again within the hour; again after it', async () => {
    let now = NOW;
    const t = world([oldSandbox()], { mode: 'off', sites: throwingSites(), over: { now: () => now } });
    expect((await t.run()).status).toBe(409);
    expect(t.alert).toHaveBeenCalledTimes(1);
    const [subject, lines] = t.alert.mock.calls[0];
    expect(subject).toBe('Prime Barber: Apple purchase refused, the account has a site on a different Apple ID');
    expect(lines).toEqual(expect.arrayContaining([`account: ${USER}`, 'account email: demo@example.com', `new purchase: ${NEW} (Sandbox)`, `account's site: ${OLD_SLUG} on purchase ${OLD} (Sandbox)`]));
    now = NOW + DIFFERENT_APPLE_ID_ALERT_MS - 1;
    expect((await t.run()).status).toBe(409);
    expect(t.alert).toHaveBeenCalledTimes(1);
    now = NOW + DIFFERENT_APPLE_ID_ALERT_MS;
    expect((await t.run()).status).toBe(409);
    expect(t.alert).toHaveBeenCalledTimes(2);
  });
  it('a Production refusal alerts too, without the Sandbox line', async () => {
    const prodOld = purchase({ original_transaction_id: OLD, environment: 'Production', site_slug: 'fresh-cuts', published_at: '2026-10-01T00:00:00Z' });
    const t = world([prodOld], { mode: 'off', sites: throwingSites(), env: 'Production' });
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: 'fresh-cuts' } });
    expect(t.alert).toHaveBeenCalledTimes(1);
    expect(t.alert.mock.calls[0][1].some((l: string) => l.includes('SANDBOX_TAKEOVER'))).toBe(false);
  });
  it('a failing alert or email lookup never changes the 409; a failed alert may be retried by the next refusal', async () => {
    const t = world([oldSandbox()], { mode: 'off', sites: throwingSites() });
    t.alert.mockRejectedValueOnce(new Error('resend down'));
    (t.deps.emailOf as any).mockRejectedValueOnce(new Error('auth down'));
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
    expect(t.alert.mock.calls[0][1]).toContain('account email: (unknown)');
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
    expect(t.alert).toHaveBeenCalledTimes(2);
  });
  it('no alert dep (older wiring and every other test): no alert, same answer', async () => {
    const t = world([oldSandbox()], { mode: 'off', sites: throwingSites(), over: { alert: undefined } });
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
    expect(t.alert).not.toHaveBeenCalled();
  });
  it('the live wiring sends it with alertOwner (source pin)', () => {
    const src = readFileSync(new URL('../../lib/ios/publishFlow.ts', import.meta.url), 'utf8');
    const live = src.slice(src.indexOf('export function liveDeps'), src.indexOf('export async function liveUserOf'));
    expect(live).toContain('alert: alertOwner,');
  });
});

describe('the other tie points (they ask the same mayTake)', () => {
  // The real tie over the demo account's facts: OLD (Sandbox, bound, ended) holds the Sandbox address; NEW is a fresh Sandbox purchase.
  function realTie(takeover: boolean, extra: Record<string, any> = {}): TieCheck {
    const purchases: any[] = [{ original_transaction_id: OLD, product_id: PRODUCT, environment: 'Sandbox', expires_at: ENDED, revoked_at: null, taken_down_at: null, site_slug: OLD_SLUG, published_at: '2026-10-01T00:00:00Z', user_id: USER }];
    const md: MayTakeDeps = {
      kindDeps: { webSites: async () => [], applePurchases: async () => purchases, entitlements: async () => [], now: () => NOW },
      env: () => 'Production',
      address: async () => sandboxRow(),
      purchase: async (otid) => (otid === OLD ? purchases[0] : extra[otid] ?? { original_transaction_id: otid, user_id: null, environment: 'Sandbox' }),
      purchaseOfSlug: async (slug) => (slug === OLD_SLUG ? { original_transaction_id: OLD, user_id: USER } : null),
      purchaseSlug: async (otid) => ({ site_slug: otid === OLD ? OLD_SLUG : extra[otid]?.site_slug ?? null }),
      shopPurchases: async () => [{ original_transaction_id: OLD, environment: 'Sandbox' }], // the plan check's shop is tied to the old Sandbox purchase
    };
    return (u, t, w) => checkTie(u, t, w, { mode: () => 'enforce', mayTake: (uu, tt, m) => mayTakePurchase(uu, tt, md, { guard: m, sandboxTakeover: takeover }), report: vi.fn(async () => {}) });
  }
  it('plan check with a shop tied to the old purchase (ONE_SITE_GUARD=1): on = the shop and the account take the new Sandbox purchase; off = nothing tied', async () => {
    for (const takeover of [true, false]) {
      const SHOP = '33333333-3333-4333-8333-333333333333';
      const shop = { id: SHOP, ios_otid: OLD as string | null };
      const rows: Record<string, any> = { [NEW]: purchase({ original_transaction_id: NEW, user_id: null }), [OLD]: oldSandbox() };
      const deps: PlanDeps = {
        getUser: vi.fn(async () => ({ id: USER, email: null, fullName: null })),
        shopByOwner: vi.fn(async () => ({ ...shop })),
        purchase: vi.fn(async (otid: string) => (rows[otid] ? { ...rows[otid] } : null)),
        verify: vi.fn(async () => txOf('Sandbox')),
        upsertVerified: vi.fn(async () => ({ ...rows[NEW] })),
        setShopOtid: vi.fn(async (_id: string, otid: string | null) => { shop.ios_otid = otid; return 'ok' as const; }),
        setUserIfUnlinked: vi.fn(async (otid: string, uid: string) => { if (rows[otid].user_id) return false; rows[otid].user_id = uid; return true; }),
        now: () => NOW, tie: realTie(takeover),
      };
      const r = await refreshPlan('Bearer x', { transactionId: '2000000555' }, deps);
      expect(r.status).toBe(200);
      expect(shop.ios_otid).toBe(takeover ? NEW : OLD);
      expect(rows[NEW].user_id).toBe(takeover ? USER : null);
      expect(rows[OLD]).toMatchObject({ user_id: USER, site_slug: OLD_SLUG });
    }
  });
  it('shop setup (ONE_SITE_GUARD=1): on = the new Sandbox purchase is linked; off = the shop is set up with no purchase linked', async () => {
    for (const takeover of [true, false]) {
      const SITE = '33333333-3333-4333-8333-333333333333';
      const w = bookingsWorld();
      w.users['new-jwt'] = { id: USER, email: 'k@example.com', fullName: 'King Kong' };
      w.state.purchases[NEW] = { user_id: null, product_id: PRODUCT, revoked_at: null, taken_down_at: null, site_slug: null } as any;
      (w.deps.purchases!.verify as any).mockResolvedValue({ originalTransactionId: NEW });
      w.deps.tie = realTie(takeover);
      const r = await setupShop('Bearer new-jwt', { siteId: SITE, name: 'Kings Cuts', timezone: 'America/Chicago', address: '9 Elm', phone: '555-0100', transactionId: '2000000555', services: [{ name: 'Haircut', priceCents: 3500, durationMin: 30 }] }, w.deps);
      expect(r.status).toBe(200);
      expect((r.body as any).shop.purchaseLinked).toBe(takeover);
      expect(w.state.purchases[NEW].user_id).toBe(takeover ? USER : null);
    }
  });
  it('Move (ios/transfer link and move) and Restore (ios/site) never take over; every other tie point does', () => {
    expect(takeoverAt('ios/transfer link')).toBe(false);
    expect(takeoverAt('ios/transfer move')).toBe(false);
    expect(takeoverAt('ios/site')).toBe(false); // Restore (review round 1)
    for (const w of ['ios/publish', 'shop/plan', 'shop/plan (no shop)', 'shop/setup', 'bookings/live link']) expect(takeoverAt(w)).toBe(true);
    const src = readFileSync(new URL('../../lib/account/mayTake.ts', import.meta.url), 'utf8');
    expect(src).toContain('export const liveTie = (uid: string, otid: string, where: string): Promise<TieDecision> => closeCheckoutAfterTie(checkTie(uid, otid, where, liveTieDeps({ sandboxTakeover: takeoverAt(where) })), uid, otid);');
    expect(src).toContain("sandboxTakeover: opts.sandboxTakeover !== false && sandboxTakeoverOn()");
  });
});

describe('review round 1', () => {
  it('Restore (ios/site) never takes over: an old accountless Sandbox purchase with a slug is not linked (404 no-site at 1), the same answer as with the switch off', async () => {
    const X_SLUG = 'ios-test-old-x';
    for (const mode of ['alert', 'enforce'] as const) {
      const answers: unknown[] = [];
      for (const takeover of [false, true]) {
        const f = fakeSites([sandboxRow()]);
        const x = purchase({ original_transaction_id: NEW, user_id: null, site_slug: X_SLUG, published_at: '2026-09-01T00:00:00Z', expires_at: ENDED });
        const t = world([oldSandbox(), x], { mode, sites: f.deps, takeover, over: { bindingOwner: async () => null } });
        const r = await runIosSiteLookup('2000000555', t.deps, { authorization: 'Bearer tok' });
        answers.push({ r, link: link(t.db.row(NEW)), rows: f.rows.map((row) => row.slug) });
        if (mode === 'enforce') {
          expect(r).toEqual({ status: 404, body: { error: 'no-site' } });
          expect(link(t.db.row(NEW))).toEqual({ user_id: null, site_slug: X_SLUG });
        }
        expect(f.rows.map((row) => row.slug)).toEqual([OLD_SLUG]);
      }
      expect(answers[1]).toEqual(answers[0]);
    }
  });

  it('a Sandbox purchase its owner took offline while it still pays (removed + taken down, expiry ahead) is not ended: the same answer as with the switch off, the address row stays', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      const out: any[] = [];
      for (const takeover of [false, true]) {
        resetDifferentAppleIdAlerts();
        vi.mocked(reportBlocked).mockClear();
        const f = fakeSites([sandboxRow()]);
        const offline = oldSandbox({ expires_at: FUTURE, removed_at: '2026-11-01T00:00:00Z', taken_down_at: '2026-11-01T00:00:00Z' });
        const t = world([offline], { mode, sites: f.deps, takeover });
        const r: any = await t.run();
        expect(f.calls).not.toContain('releaseSandboxApple');
        out.push({ status: r.status, error: r.body?.error, reason: r.body?.reason, link: link(t.db.row(NEW)).user_id, rows: f.rows.map((row) => `${row.slug}:${row.published_once}`) });
      }
      expect(out[1]).toEqual(out[0]);
      if (mode === 'enforce') expect(out[1]).toMatchObject({ status: 409, error: 'account-has-site', reason: 'other-apple-id', link: null });
    }
  });

  /** A shared maintenance_runs fake with the live claim's rule (insert, or last_run_at strictly older than the cut-off). */
  function claimStore() {
    const runs = new Map<string, string>();
    const deps: MaintenanceDeps = {
      claim: vi.fn(async (name: string, nowIso: string, olderThanIso: string) => {
        const last = runs.get(name);
        if (last === undefined || last < olderThanIso) { runs.set(name, nowIso); return true; }
        return false;
      }),
      release: vi.fn(async (name: string, nowIso: string) => { if (runs.get(name) === nowIso) runs.set(name, new Date(0).toISOString()); }),
    };
    return { runs, deps };
  }

  it('the hourly alert limit holds across server instances (a durable claim): a cold instance does not alert again within the hour', async () => {
    let now = NOW;
    const store = claimStore();
    const t = world([oldSandbox()], { mode: 'off', sites: throwingSites(), over: { now: () => now, alertClaim: store.deps } });
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
    expect(t.alert).toHaveBeenCalledTimes(1);
    expect(store.deps.claim).toHaveBeenCalledWith(`different-apple-id-alert:${USER}`, new Date(NOW).toISOString(), new Date(NOW - DIFFERENT_APPLE_ID_ALERT_MS + 1).toISOString());
    resetDifferentAppleIdAlerts(); // another (cold) instance
    now = NOW + DIFFERENT_APPLE_ID_ALERT_MS - 1;
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
    expect(t.alert).toHaveBeenCalledTimes(1);
    resetDifferentAppleIdAlerts();
    now = NOW + DIFFERENT_APPLE_ID_ALERT_MS;
    expect((await t.run()).status).toBe(409);
    expect(t.alert).toHaveBeenCalledTimes(2);
  });

  it('a failed send gives the durable claim back (the next refusal, on any instance, alerts); a missing table or a failed claim falls back to the in-memory limit', async () => {
    const store = claimStore();
    const t = world([oldSandbox()], { mode: 'off', sites: throwingSites(), over: { alertClaim: store.deps } });
    t.alert.mockRejectedValueOnce(new Error('resend down'));
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
    expect(store.deps.release).toHaveBeenCalledWith(`different-apple-id-alert:${USER}`, new Date(NOW).toISOString());
    resetDifferentAppleIdAlerts();
    expect((await t.run()).status).toBe(409);
    expect(t.alert).toHaveBeenCalledTimes(2);
    for (const err of [Object.assign(new Error('supabase 404'), { status: 404 }), Object.assign(new Error('supabase 500'), { status: 500 })]) {
      resetDifferentAppleIdAlerts();
      const u = world([oldSandbox()], { mode: 'off', sites: throwingSites(), over: { alertClaim: { claim: vi.fn(async () => { throw err; }) } } });
      expect((await u.run()).status).toBe(409);
      expect((await u.run()).status).toBe(409);
      expect(u.alert).toHaveBeenCalledTimes(1);
    }
  });

  it(`the alert never holds the 409 longer than ${DIFFERENT_APPLE_ID_ALERT_BUDGET_MS} ms (a stalled claim, email lookup or send), and a timed-out alert keeps its claim`, async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const never = () => new Promise<never>(() => {});
      for (const stall of ['claim', 'emailOf', 'alert'] as const) {
        resetDifferentAppleIdAlerts();
        const store = claimStore();
        const claim = stall === 'claim' ? vi.fn(never) : store.deps.claim;
        const t = world([oldSandbox()], { mode: 'off', sites: throwingSites(), over: { alertClaim: { ...store.deps, claim } } });
        if (stall === 'emailOf') (t.deps.emailOf as any).mockImplementation(never);
        if (stall === 'alert') t.alert.mockImplementation(never);
        let answer: unknown = 'pending';
        const p = t.run().then((r) => { answer = r; });
        await vi.advanceTimersByTimeAsync(DIFFERENT_APPLE_ID_ALERT_BUDGET_MS - 1);
        expect(answer).toBe('pending');
        await vi.advanceTimersByTimeAsync(1);
        await p;
        expect(answer).toEqual({ status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } });
        if (stall !== 'claim') {
          // The claim stays: another instance within the hour does not alert.
          resetDifferentAppleIdAlerts();
          const u = world([oldSandbox()], { mode: 'off', sites: throwingSites(), over: { alertClaim: store.deps } });
          expect((await u.run()).status).toBe(409);
          expect(u.alert).not.toHaveBeenCalled();
        }
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('the live wiring claims through maintenance_runs (source pin)', () => {
    const src = readFileSync(new URL('../../lib/ios/publishFlow.ts', import.meta.url), 'utf8');
    const live = src.slice(src.indexOf('export function liveDeps'), src.indexOf('export async function liveUserOf'));
    expect(live).toContain('alertClaim: liveMaintenanceDeps(),');
  });

  describe('the plan answer after a takeover (Sandbox-mode deployment)', () => {
    const NEW_SLUG = `${OLD_SLUG}-2`;
    const fact = (over: Partial<ApplePurchaseFact>): ApplePurchaseFact => ({ product_id: PRODUCT, environment: 'Sandbox', expires_at: FUTURE, revoked_at: null, taken_down_at: null, site_slug: null, published_at: '2026-10-01T00:00:00Z', removed_at: null, user_id: USER, ...over });
    const ended = fact({ original_transaction_id: OLD, site_slug: OLD_SLUG, expires_at: ENDED });
    const live = fact({ original_transaction_id: NEW, site_slug: NEW_SLUG });
    const deps = (rows: ApplePurchaseFact[]): AccountPlanDeps => ({ webSites: async () => [], applePurchases: async () => rows, entitlements: async () => [], now: () => NOW, isFree: async () => false, legacyOwner: async () => false });
    it('switch on: the live Sandbox purchase holds the address whatever the row order; off: today\'s answer (the first row)', async () => {
      expect((await accountPlan(USER, 'Sandbox', deps([ended, live]))).site?.slug).toBe(OLD_SLUG);
      vi.stubEnv('SANDBOX_TAKEOVER', '1');
      for (const rows of [[ended, live], [live, ended]]) {
        const p = await accountPlan(USER, 'Sandbox', deps(rows));
        expect(p.site).toMatchObject({ slug: NEW_SLUG, holder: 'apple' });
        expect(p.holderPurchaseEnded).toBe(false);
      }
    });
    it('switch on changes nothing on Production rows or a Production deployment', async () => {
      const prodEnded = { ...ended, environment: 'Production' };
      const prodLive = { ...live, environment: 'Production' };
      const answers = async () => Promise.all([
        accountPlan(USER, 'Sandbox', deps([prodEnded, prodLive])), accountPlan(USER, 'Production', deps([prodEnded, prodLive])),
        accountPlan(USER, 'Production', deps([ended, live])), accountPlan(USER, 'Sandbox', deps([prodEnded, live])),
      ]);
      const off = await answers();
      vi.stubEnv('SANDBOX_TAKEOVER', '1');
      expect(await answers()).toEqual(off);
      expect(off[0].site?.slug).toBe(OLD_SLUG);
    });
  });
});

describe('review round 2', () => {
  const PROD_LIVE = '1000000777';
  const X_SLUG = 'ios-test-old-x';
  /** A live Production purchase linked to the account with no site yet (the shop is tied to it). */
  const prodLive = (over: Record<string, unknown> = {}) => purchase({ original_transaction_id: PROD_LIVE, environment: 'Production', site_slug: null, expires_at: FUTURE, ...over });
  /** An old accountless Sandbox purchase that already has a slug and a live site (the accountless compat publish). */
  const boundX = () => purchase({ original_transaction_id: NEW, user_id: null, site_slug: X_SLUG, published_at: '2026-09-01T00:00:00Z', expires_at: FUTURE });

  /** The real tie over the given rows (the account's facts = its linked rows), at the given guard mode. */
  function tieOver(uid: string, rows: Record<string, any>, address: AddressRow | null, mode: GuardMode, takeover: boolean, report = vi.fn(async () => {}), shops: () => (string | null)[] = () => []): TieCheck {
    const md: MayTakeDeps = {
      kindDeps: { webSites: async () => [], applePurchases: async (u) => Object.values(rows).filter((r) => r.user_id === u), entitlements: async () => [], now: () => NOW },
      env: () => 'Production',
      address: async (_u, env) => (address && address.environment === env ? address : null),
      purchase: async (otid) => (rows[otid] ? { ...rows[otid] } : null),
      purchaseSlug: async (otid) => (rows[otid] ? { site_slug: rows[otid].site_slug ?? null } : null),
      shopPurchases: async () => shops().filter((o): o is string => !!o).map((o) => ({ original_transaction_id: o, environment: rows[o]?.environment ?? null })),
      purchaseOfSlug: async (slug) => { const p = Object.values(rows).find((r: any) => r.site_slug === slug); return p ? { original_transaction_id: p.original_transaction_id, user_id: p.user_id } : null; },
    };
    return (u, t, w) => checkTie(u, t, w, { mode: () => mode, mayTake: (uu, tt, m) => mayTakePurchase(uu, tt, md, { guard: m, sandboxTakeover: takeover && takeoverAt(w) }), report });
  }
  function planRun(rows: Record<string, any>, shopOtid: string, mode: GuardMode, takeover: boolean) {
    const shop = { id: '33333333-3333-4333-8333-333333333333', ios_otid: shopOtid as string | null };
    const report = vi.fn(async () => {});
    const deps: PlanDeps = {
      getUser: vi.fn(async () => ({ id: USER, email: null, fullName: null })),
      shopByOwner: vi.fn(async () => ({ ...shop })),
      purchase: vi.fn(async (otid: string) => (rows[otid] ? { ...rows[otid] } : null)),
      verify: vi.fn(async () => txOf('Sandbox')),
      upsertVerified: vi.fn(async () => ({ ...rows[NEW] })),
      setShopOtid: vi.fn(async (_id: string, otid: string | null) => { shop.ios_otid = otid; return 'ok' as const; }),
      setUserIfUnlinked: vi.fn(async (otid: string, uid: string) => { if (rows[otid].user_id) return false; rows[otid].user_id = uid; return true; }),
      bindingOwner: async () => null,
      now: () => NOW, tie: tieOver(USER, rows, sandboxRow(), mode, takeover, report, () => [shop.ios_otid]),
    };
    return refreshPlan('Bearer x', { transactionId: '2000000555' }, deps).then((r) => ({ status: r.status, shopOtid: shop.ios_otid, newUser: rows[NEW].user_id, reported: report.mock.calls.map((c: any) => c[0].reason) }));
  }

  it('the rule: any other purchase of the account that is not Sandbox (Production or unknown), with a slug or not, means no takeover', () => {
    const old = { original_transaction_id: OLD, environment: 'Sandbox', site_slug: OLD_SLUG, revoked_at: null, expires_at: ENDED };
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old, { original_transaction_id: PROD_LIVE, environment: 'Production', site_slug: null, revoked_at: null, expires_at: FUTURE }], NOW)).toBeNull();
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old, { original_transaction_id: PROD_LIVE, environment: 'Production', site_slug: null, revoked_at: '2026-01-01T00:00:00Z', expires_at: ENDED }], NOW)).toBeNull();
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old, { original_transaction_id: 'Z', environment: null, site_slug: null, revoked_at: null, expires_at: FUTURE }], NOW)).toBeNull();
    // A Sandbox purchase with no site (a first purchase would not be stopped by it either): still a takeover over the ended bound one.
    expect(sandboxTakeoverOf(NEW, 'Sandbox', [old, { original_transaction_id: 'S', environment: 'Sandbox', site_slug: null, revoked_at: null, expires_at: FUTURE }], NOW)).toEqual([old]);
  });

  it('mayTake: a live Production purchase linked with no slug (or an ended one) keeps today\'s refusal with the switch on', async () => {
    for (const p of [prodLive(), prodLive({ expires_at: ENDED, revoked_at: '2026-01-01T00:00:00Z' })]) {
      const rows: Record<string, any> = { [OLD]: oldSandbox(), [PROD_LIVE]: p, [NEW]: purchase({ original_transaction_id: NEW, user_id: null }) };
      for (const mode of ['alert', 'enforce'] as const) {
        const on = await tieOver(USER, rows, sandboxRow(), mode, true)(USER, NEW, 'shop/plan');
        expect(on).toEqual(await tieOver(USER, rows, sandboxRow(), mode, false)(USER, NEW, 'shop/plan'));
        if (mode === 'enforce') expect(on).toEqual({ action: 'refuse', reason: 'other-apple-id', slug: OLD_SLUG });
      }
    }
  });

  it('the plan check (ONE_SITE_GUARD=1) leaves the shop on the live Production purchase with the switch on; at alert on equals off', async () => {
    const rowsOf = () => ({ [OLD]: oldSandbox(), [PROD_LIVE]: prodLive(), [NEW]: purchase({ original_transaction_id: NEW, user_id: null }) });
    const on = await planRun(rowsOf(), PROD_LIVE, 'enforce', true);
    expect(on).toEqual({ status: 200, shopOtid: PROD_LIVE, newUser: null, reported: ['other-apple-id'] });
    expect(await planRun(rowsOf(), PROD_LIVE, 'enforce', false)).toEqual(on);
    expect(await planRun(rowsOf(), PROD_LIVE, 'alert', true)).toEqual(await planRun(rowsOf(), PROD_LIVE, 'alert', false));
  });

  it('shop setup on an existing shop tied to a live Production purchase (ONE_SITE_GUARD=1): the switch on links nothing and the shop stays on it', async () => {
    for (const takeover of [true, false]) {
      const w = bookingsWorld();
      const uid = w.state.shops[0].owner_id as string;
      const prodOtid = w.state.shops[0].ios_otid as string;
      w.users['new-jwt'] = { id: uid, email: 'k@example.com', fullName: 'King Kong' };
      w.state.purchases[NEW] = { user_id: null, product_id: PRODUCT, revoked_at: null, taken_down_at: null, site_slug: null } as any;
      (w.deps.purchases!.verify as any).mockResolvedValue({ originalTransactionId: NEW });
      const rows: Record<string, any> = {
        [OLD]: oldSandbox({ user_id: uid }),
        [prodOtid]: prodLive({ original_transaction_id: prodOtid, user_id: uid }),
        [NEW]: purchase({ original_transaction_id: NEW, user_id: null }),
      };
      w.deps.tie = tieOver(uid, rows, { ...sandboxRow(), user_id: uid }, 'enforce', takeover, vi.fn(async () => {}), () => [w.state.shops[0].ios_otid ?? null]);
      const r = await setupShop('Bearer new-jwt', { siteId: '33333333-3333-4333-8333-333333333333', name: 'Kings Cuts', timezone: 'America/Chicago', address: '9 Elm', phone: '555-0100', transactionId: '2000000555', services: [{ name: 'Haircut', priceCents: 3500, durationMin: 30 }] }, w.deps);
      expect(r.status).toBe(200);
      expect(w.state.shops[0].ios_otid).toBe(prodOtid);
      expect(w.state.purchases[NEW].user_id).toBeNull();
    }
  });

  it('publish: a live Production purchase linked with no slug keeps today\'s answer with the switch on, at every guard mode', async () => {
    for (const mode of MODES) {
      const out: unknown[] = [];
      for (const takeover of [false, true]) {
        resetDifferentAppleIdAlerts();
        const s = sitesFor(mode);
        const t = world([oldSandbox(), prodLive()], { mode, sites: s.deps, takeover });
        out.push({ r: await t.run(), link: link(t.db.row(NEW)), rows: s.rows?.map((x) => x.slug) ?? null });
      }
      expect(out[1]).toEqual(out[0]);
      expect(out[1]).toMatchObject({ r: { status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } }, link: { user_id: null, site_slug: null } });
    }
  });

  it('publish: an unlinked purchase that already has a slug never takes over (the address row would stay on the old slug); on equals off', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      const out: unknown[] = [];
      for (const takeover of [false, true]) {
        resetDifferentAppleIdAlerts();
        const f = fakeSites([sandboxRow()]);
        const t = world([oldSandbox(), boundX()], { mode, sites: f.deps, takeover, over: { bindingOwner: async () => null } });
        out.push({ r: await t.run(), link: link(t.db.row(NEW)), rows: f.rows.map((x) => x.slug) });
      }
      expect(out[1]).toEqual(out[0]);
      expect(out[1]).toEqual({ r: { status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } }, link: { user_id: null, site_slug: X_SLUG }, rows: [OLD_SLUG] });
    }
  });

  it('the plan check: an unlinked purchase that already has a slug never takes over (ONE_SITE_GUARD=1: the shop stays, nothing linked)', async () => {
    const rowsOf = () => ({ [OLD]: oldSandbox(), [NEW]: boundX() });
    const on = await planRun(rowsOf(), OLD, 'enforce', true);
    expect(on).toEqual({ status: 200, shopOtid: OLD, newUser: null, reported: ['other-apple-id'] });
    expect(await planRun(rowsOf(), OLD, 'enforce', false)).toEqual(on);
    expect(await planRun(rowsOf(), OLD, 'alert', true)).toEqual(await planRun(rowsOf(), OLD, 'alert', false));
  });

  it('mayTake: the purchase\'s own slug is read only for a takeover; no reader, no row or a failed read means no takeover', async () => {
    const rows: Record<string, any> = { [OLD]: oldSandbox(), [NEW]: purchase({ original_transaction_id: NEW, user_id: null }) };
    const base: MayTakeDeps = {
      kindDeps: { webSites: async () => [], applePurchases: async () => [rows[OLD]], entitlements: async () => [], now: () => NOW },
      env: () => 'Production', address: async () => sandboxRow(), purchase: async (otid) => rows[otid] ?? null,
      purchaseOfSlug: async () => ({ original_transaction_id: OLD, user_id: USER }),
      shopPurchases: async () => [],
    };
    const off = await mayTakePurchase(USER, NEW, base);
    expect(off).toMatchObject({ may: false, reason: 'other-apple-id' });
    const slugRead = vi.fn(async () => ({ site_slug: null }));
    expect(await mayTakePurchase(USER, NEW, { ...base, purchaseSlug: slugRead })).toEqual(off);
    expect(slugRead).not.toHaveBeenCalled(); // switch off: nothing new is read
    expect(await mayTakePurchase(USER, NEW, { ...base, purchaseSlug: slugRead }, { sandboxTakeover: true })).toEqual({ may: true });
    expect(slugRead).toHaveBeenCalledWith(NEW);
    for (const purchaseSlug of [undefined, async () => null, async () => { throw new Error('boom'); }, async () => ({ site_slug: X_SLUG })]) {
      expect(await mayTakePurchase(USER, NEW, { ...base, purchaseSlug: purchaseSlug as any }, { sandboxTakeover: true })).toEqual(off);
    }
  });

  it('a shop tied to a Production purchase NOT linked to the account: the plan check (ONE_SITE_GUARD=1) and shop setup leave the shop on it; at alert on equals off', async () => {
    const rowsOf = () => ({ [OLD]: oldSandbox(), [PROD_LIVE]: prodLive({ user_id: null }), [NEW]: purchase({ original_transaction_id: NEW, user_id: null }) });
    const on = await planRun(rowsOf(), PROD_LIVE, 'enforce', true);
    expect(on).toEqual({ status: 200, shopOtid: PROD_LIVE, newUser: null, reported: ['other-apple-id'] });
    expect(await planRun(rowsOf(), PROD_LIVE, 'enforce', false)).toEqual(on);
    expect(await planRun(rowsOf(), PROD_LIVE, 'alert', true)).toEqual(await planRun(rowsOf(), PROD_LIVE, 'alert', false));
    for (const takeover of [true, false]) {
      const w = bookingsWorld();
      const uid = w.state.shops[0].owner_id as string;
      const prodOtid = w.state.shops[0].ios_otid as string;
      w.state.purchases[prodOtid].user_id = null;
      w.users['new-jwt'] = { id: uid, email: 'k@example.com', fullName: 'King Kong' };
      w.state.purchases[NEW] = { user_id: null, product_id: PRODUCT, revoked_at: null, taken_down_at: null, site_slug: null } as any;
      (w.deps.purchases!.verify as any).mockResolvedValue({ originalTransactionId: NEW });
      const rows: Record<string, any> = { [OLD]: oldSandbox({ user_id: uid }), [prodOtid]: prodLive({ original_transaction_id: prodOtid, user_id: null }), [NEW]: purchase({ original_transaction_id: NEW, user_id: null }) };
      w.deps.tie = tieOver(uid, rows, { ...sandboxRow(), user_id: uid }, 'enforce', takeover, vi.fn(async () => {}), () => [w.state.shops[0].ios_otid ?? null]);
      const r = await setupShop('Bearer new-jwt', { siteId: '33333333-3333-4333-8333-333333333333', name: 'Kings Cuts', timezone: 'America/Chicago', address: '9 Elm', phone: '555-0100', transactionId: '2000000555', services: [{ name: 'Haircut', priceCents: 3500, durationMin: 30 }] }, w.deps);
      expect(r.status).toBe(200);
      expect(w.state.shops[0].ios_otid).toBe(prodOtid);
      expect(w.state.purchases[NEW].user_id).toBeNull();
    }
  });

  it('mayTake: the shop link is read only for a takeover; a shop on a Sandbox purchase (or on this one) allows it; Production, unknown, no reader or a failed read does not', async () => {
    const rows: Record<string, any> = { [OLD]: oldSandbox(), [NEW]: purchase({ original_transaction_id: NEW, user_id: null }) };
    const base: MayTakeDeps = {
      kindDeps: { webSites: async () => [], applePurchases: async () => [rows[OLD]], entitlements: async () => [], now: () => NOW },
      env: () => 'Production', address: async () => sandboxRow(), purchase: async (otid) => rows[otid] ?? null,
      purchaseOfSlug: async () => ({ original_transaction_id: OLD, user_id: USER }), purchaseSlug: async () => ({ site_slug: null }),
    };
    const off = await mayTakePurchase(USER, NEW, base);
    const shopRead = vi.fn(async () => [{ original_transaction_id: OLD, environment: 'Sandbox' }]);
    expect(await mayTakePurchase(USER, NEW, { ...base, shopPurchases: shopRead })).toEqual(off);
    expect(shopRead).not.toHaveBeenCalled(); // switch off: nothing new is read
    expect(await mayTakePurchase(USER, NEW, { ...base, shopPurchases: shopRead }, { sandboxTakeover: true })).toEqual({ may: true });
    expect(shopRead).toHaveBeenCalledWith(USER);
    expect(await mayTakePurchase(USER, NEW, { ...base, shopPurchases: async () => [{ original_transaction_id: NEW, environment: null }] }, { sandboxTakeover: true })).toEqual({ may: true });
    for (const shopPurchases of [undefined, async () => [{ original_transaction_id: PROD_LIVE, environment: 'Production' }], async () => [{ original_transaction_id: 'GONE', environment: null }], async () => { throw new Error('boom'); }]) {
      expect(await mayTakePurchase(USER, NEW, { ...base, shopPurchases: shopPurchases as any }, { sandboxTakeover: true })).toEqual(off);
    }
  });

  it('mayTake: a full page of the account\'s purchases (maybe more) never takes over', async () => {
    const many = [oldSandbox(), ...Array.from({ length: APPLE_PURCHASES_PAGE - 1 }, (_, i) => oldSandbox({ original_transaction_id: `O${i}`, site_slug: `s${i}` }))];
    const deps = (ps: any[]): MayTakeDeps => ({
      kindDeps: { webSites: async () => [], applePurchases: async () => ps, entitlements: async () => [], now: () => NOW },
      env: () => 'Production', address: async () => sandboxRow(), purchase: async (otid) => (otid === NEW ? purchase({ original_transaction_id: NEW, user_id: null }) : null) as any,
      purchaseSlug: async () => ({ site_slug: null }),
      purchaseOfSlug: async () => ({ original_transaction_id: OLD, user_id: USER }),
      shopPurchases: async () => [],
    });
    expect(many).toHaveLength(APPLE_PURCHASES_PAGE);
    expect(await mayTakePurchase(USER, NEW, deps(many), { sandboxTakeover: true })).toEqual(await mayTakePurchase(USER, NEW, deps(many)));
    expect(await mayTakePurchase(USER, NEW, deps(many), { sandboxTakeover: true })).toMatchObject({ may: false, reason: 'other-apple-id', slug: OLD_SLUG });
    expect(await mayTakePurchase(USER, NEW, deps(many.slice(0, -1)), { sandboxTakeover: true })).toEqual({ may: true });
    // The page size is the live reader's (source pin on lib/account/kind.ts).
    const kindSrc = readFileSync(new URL('../../lib/account/kind.ts', import.meta.url), 'utf8');
    expect(kindSrc).toMatch(new RegExp(`applePurchases: \\(uid\\) => rest\\(\`ios_purchases\\?user_id=eq\\.\\$\\{enc\\(uid\\)\\}&select=[a-z_,]+&limit=${APPLE_PURCHASES_PAGE}\`\\)`));
  });
});

describe('review round 3: publish asks the same shop-link and full-page rules as mayTake', () => {
  const PROD_LIVE = '1000000777';
  /** A live Production purchase with no site yet. */
  const prodLive = (over: Record<string, unknown> = {}) => purchase({ original_transaction_id: PROD_LIVE, environment: 'Production', site_slug: null, expires_at: FUTURE, ...over });
  /** n purchases of the account: the demo account's ended Sandbox one (it holds the address) plus n - 1 more ended Sandbox ones with a site. */
  const endedRows = (n: number) => [oldSandbox(), ...Array.from({ length: n - 1 }, (_, i) => oldSandbox({ original_transaction_id: `O${i}`, site_slug: `s${i}` }))];

  /** Everything a publish changes or sends, for one guard mode and switch position. */
  async function outcome(rows: any[], mode: GuardMode, takeover: boolean, opts: { shops?: () => ShopLink[]; over?: Partial<PublishDeps> } = {}) {
    resetDifferentAppleIdAlerts();
    vi.mocked(reportBlocked).mockClear();
    const s = sitesFor(mode);
    const t = world(rows.map((r) => ({ ...r })), { mode, sites: s.deps, takeover, shops: opts.shops, over: opts.over });
    const r = await t.run();
    // A new slug ends in a random suffix (chooseSlug): compared as `<name>-*`, so two runs that bind a new slug compare equal.
    return JSON.parse(JSON.stringify({
      r, link: link(t.db.row(NEW)), rows: s.rows?.map((x) => `${x.slug}:${x.published_once}`) ?? null,
      alerts: t.alert.mock.calls.length, tieReports: t.report.mock.calls.map((c: any) => c[0].reason),
      blocked: vi.mocked(reportBlocked).mock.calls.map((c: any) => `${c[0].reason}@${c[0].where}`),
      shopReads: t.shopPurchases.mock.calls.length,
    }).replace(new RegExp(`${OLD_SLUG}-[a-z0-9]+`, 'g'), `${OLD_SLUG}-*`));
  }
  async function onEqualsOff(rows: any[], modes: GuardMode[], opts: { shops?: () => ShopLink[]; over?: Partial<PublishDeps> } = {}) {
    const out: Record<string, unknown> = {};
    for (const mode of modes) {
      const { shopReads: _a, ...off } = await outcome(rows, mode, false, opts);
      const { shopReads: _b, ...on } = await outcome(rows, mode, true, opts);
      expect(on, `guard ${mode}`).toEqual(off);
      out[mode] = on;
    }
    return out as Record<GuardMode, any>;
  }

  it('a shop tied to a live Production purchase NOT linked to the account: no takeover at publish; at every guard mode on equals off', async () => {
    const out = await onEqualsOff([oldSandbox(), prodLive({ user_id: null })], MODES, { shops: () => [{ original_transaction_id: PROD_LIVE, environment: 'Production' }] });
    for (const mode of MODES) {
      expect(out[mode]).toMatchObject({ r: { status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } }, link: { user_id: null, site_slug: null }, alerts: 1, blocked: [] });
      expect(out[mode].r.body).not.toHaveProperty('reason');
    }
  });

  it('a shop tied to a purchase of unknown environment, a failed shop read, or no shop reader at publish: no takeover; on equals off', async () => {
    const rows = [oldSandbox()];
    await onEqualsOff(rows, MODES, { shops: () => [{ original_transaction_id: 'GONE', environment: null }] });
    await onEqualsOff(rows, MODES, { shops: () => { throw new Error('ab_shops read failed'); } });
    // Publish has no shop reader while the tie's says the shop is on the old Sandbox purchase: publish still refuses as today.
    await onEqualsOff(rows, MODES, { shops: () => [{ original_transaction_id: OLD, environment: 'Sandbox' }], over: { shopPurchases: undefined } });
  });

  it('a purchase already linked to the account, shop tied to an unlinked Production purchase: the address step does not move the Sandbox row; on equals off', async () => {
    const out = await onEqualsOff([oldSandbox(), prodLive({ user_id: null }), purchase({ original_transaction_id: NEW, user_id: USER })], ['alert', 'enforce'], { shops: () => [{ original_transaction_id: PROD_LIVE, environment: 'Production' }] });
    expect(out.enforce).toMatchObject({ r: { status: 409, body: { error: 'account-has-site', slug: OLD_SLUG, reason: 'other-apple-id' } }, rows: [`${OLD_SLUG}:true`] });
    expect(out.alert).toMatchObject({ r: { status: 200 }, rows: [`${OLD_SLUG}:true`], blocked: ['other-apple-id@ios/publish address'] });
  });

  it(`publish's full page is mayTake's (${APPLE_PURCHASES_PAGE} rows): ${APPLE_PURCHASES_PAGE} ended Sandbox purchases never take over at any guard mode (on equals off); ${APPLE_PURCHASES_PAGE - 1} do`, async () => {
    expect(ALL_OF_USER_LIMIT).toBe(APPLE_PURCHASES_PAGE);
    const out = await onEqualsOff(endedRows(APPLE_PURCHASES_PAGE), MODES);
    for (const mode of MODES) expect(out[mode]).toMatchObject({ r: { status: 409, body: { error: 'account-has-site' } }, link: { user_id: null, site_slug: null } });
    for (const mode of MODES) {
      const on = await outcome(endedRows(APPLE_PURCHASES_PAGE - 1), mode, true);
      expect(on.r.status, `guard ${mode}`).toBe(200);
      expect(on.link.user_id).toBe(USER);
    }
  });

  it('a shop tied to the old Sandbox purchase, or to the new one, still takes over at every guard mode; publish reads the shop link only with the switch on', async () => {
    for (const shop of [OLD, NEW]) {
      for (const mode of MODES) {
        const on = await outcome([oldSandbox()], mode, true, { shops: () => [{ original_transaction_id: shop, environment: 'Sandbox' }] });
        expect(on.r.status, `${shop} guard ${mode}`).toBe(200);
        expect(on).toMatchObject({ link: { user_id: USER }, alerts: 0, tieReports: [], blocked: [] });
        expect(on.shopReads).toBeGreaterThan(0);
        const off = await outcome([oldSandbox()], mode, false, { shops: () => [{ original_transaction_id: shop, environment: 'Sandbox' }] });
        expect(off.shopReads).toBe(0);
      }
    }
  });

  it('the live wiring reads the shop links with the same reader as mayTake (source pins)', () => {
    const pub = readFileSync(new URL('../../lib/ios/publishFlow.ts', import.meta.url), 'utf8');
    expect(pub.slice(pub.indexOf('export function liveDeps'), pub.indexOf('export async function liveUserOf'))).toContain('shopPurchases: liveShopPurchases,');
    const may = readFileSync(new URL('../../lib/account/mayTake.ts', import.meta.url), 'utf8');
    expect(may.slice(may.indexOf('export function liveMayTakeDeps'), may.indexOf('export function liveTieDeps'))).toContain('shopPurchases: liveShopPurchases,');
  });
});

describe('the live readers (wire)', () => {
  it('mayTake purchaseSlug: one GET of the purchase\'s site_slug; no row = null', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://sb.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
    const urls: string[] = [];
    let body = '[{"site_slug":"ios-test-x"}]';
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { urls.push(url); return new Response(body, { status: 200 }); }));
    expect(await liveMayTakeDeps().purchaseSlug!(NEW)).toEqual({ site_slug: 'ios-test-x' });
    body = '[]';
    expect(await liveMayTakeDeps().purchaseSlug!(NEW)).toBeNull();
    const u = new URL(urls[0]);
    expect(u.pathname).toBe('/rest/v1/ios_purchases');
    expect([...u.searchParams.entries()].sort()).toEqual([['limit', '1'], ['original_transaction_id', `eq.${NEW}`], ['select', 'site_slug']]);
  });
  it('mayTake shopPurchases: the account\'s shop links, then their environments (a missing purchase = null); no shop = one read', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://sb.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
    const urls: string[] = [];
    let shops = `[{"ios_otid":"${PROD_OLD}"},{"ios_otid":"9"}]`;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { urls.push(url); return new Response(url.includes('/ab_shops') ? shops : `[{"original_transaction_id":"${PROD_OLD}","environment":"Production"}]`, { status: 200 }); }));
    expect(await liveMayTakeDeps().shopPurchases!(USER)).toEqual([{ original_transaction_id: PROD_OLD, environment: 'Production' }, { original_transaction_id: '9', environment: null }]);
    const [a, b] = urls.map((x) => new URL(x));
    expect(a.pathname).toBe('/rest/v1/ab_shops');
    expect([...a.searchParams.entries()].sort()).toEqual([['ios_otid', 'not.is.null'], ['limit', '10'], ['owner_id', `eq.${USER}`], ['select', 'ios_otid']]);
    expect(b.pathname).toBe('/rest/v1/ios_purchases');
    expect([...b.searchParams.entries()].sort()).toEqual([['original_transaction_id', `in.(${PROD_OLD},9)`], ['select', 'original_transaction_id,environment']]);
    shops = '[]';
    urls.length = 0;
    expect(await liveMayTakeDeps().shopPurchases!(USER)).toEqual([]);
    expect(urls).toHaveLength(1);
  });
  it('releaseSandboxApple sends ONE DELETE filtered to the account, environment Sandbox, holder apple and the slug', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://sb.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
    const calls: { url: string; method: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => { calls.push({ url, method: init?.method ?? 'GET' }); return new Response('null', { status: 200 }); }));
    await liveSitesDeps().releaseSandboxApple!(USER, 'ios-test-a b');
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('DELETE');
    const u = new URL(calls[0].url);
    expect(u.pathname).toBe('/rest/v1/account_sites');
    expect([...u.searchParams.entries()].sort()).toEqual([['environment', 'eq.Sandbox'], ['holder', 'eq.apple'], ['slug', 'eq.ios-test-a b'], ['user_id', `eq.${USER}`]]);
  });
  it('allOfUser: the account\'s purchases, with a slug or not, removed or not, at most ALL_OF_USER_LIMIT', async () => {
    const rows = [
      purchase({ original_transaction_id: 'A', site_slug: 'a' }),
      purchase({ original_transaction_id: 'B', site_slug: 'b', removed_at: '2026-01-01T00:00:00Z', environment: 'Production' }),
      purchase({ original_transaction_id: 'C', site_slug: null }),
      purchase({ original_transaction_id: 'D', site_slug: 'd', user_id: 'someone-else' }),
    ];
    const repo = supabasePurchases(fakePurchasesDb(rows).client);
    // Review round 2: the rows with no slug are read too (C), so a Production purchase with no site yet stops a takeover.
    expect((await repo.allOfUser!(USER)).map((r: PurchaseRow) => r.original_transaction_id).sort()).toEqual(['A', 'B', 'C']);
    const many = Array.from({ length: ALL_OF_USER_LIMIT + 5 }, (_, i) => purchase({ original_transaction_id: `M${i}`, site_slug: i % 2 ? `m${i}` : null }));
    expect(await supabasePurchases(fakePurchasesDb(many).client).allOfUser!(USER)).toHaveLength(ALL_OF_USER_LIMIT);
  });
});

describe('review round 4: the owner alert states the current takeover rule and, with the switch on, the rule that refused it', () => {
  const PROD_LIVE = '1000000777';
  const X_SLUG = 'ios-test-old-x';
  const prodLive = (over: Record<string, unknown> = {}) => purchase({ original_transaction_id: PROD_LIVE, environment: 'Production', site_slug: null, expires_at: FUTURE, ...over });
  const RULE = 'Sandbox purchase (for example the App Store review demo account). The takeover rule (SANDBOX_TAKEOVER=1): a new Sandbox purchase with no address of its own takes the account over only when every other purchase of the account is a Sandbox one, every one of them with a site has ended (revoked, or expired over an hour ago; taken offline alone does not count), no shop of the account is tied to a purchase that is not a Sandbox one, and the account has fewer than 50 purchases.';

  /** One refused publish: the answer, the alert's lines, and how often the account's purchases and shop links were read. */
  async function refused(rows: any[], mode: GuardMode, takeover: boolean, opts: { shops?: () => ShopLink[]; over?: Partial<PublishDeps>; allOfUser?: (uid: string) => Promise<PurchaseRow[]> } = {}) {
    resetDifferentAppleIdAlerts();
    const t = world(rows.map((r) => ({ ...r })), { mode, sites: sitesFor(mode).deps, takeover, shops: opts.shops, over: opts.over });
    const read = t.deps.repo.allOfUser!.bind(t.deps.repo);
    const allOfUser = vi.fn(opts.allOfUser ?? read);
    t.deps.repo.allOfUser = allOfUser;
    const r = await t.run();
    expect(t.alert).toHaveBeenCalledTimes(1);
    const lines: string[] = t.alert.mock.calls[0][1];
    return { r, lines, sandboxLines: lines.filter((l) => l.includes('SANDBOX_TAKEOVER') || l.startsWith('takeover:')), purchaseReads: allOfUser.mock.calls.length, shopReads: t.shopPurchases.mock.calls.length };
  }
  const BODY = { status: 409, body: { error: 'account-has-site', slug: OLD_SLUG } };

  it('switch off: the current rule and "off"; nothing new is read; the answer is today\'s', async () => {
    for (const mode of MODES) {
      const o = await refused([oldSandbox()], mode, false);
      expect(o.r).toEqual(BODY);
      expect(o.sandboxLines).toEqual([RULE, 'takeover: not tried, SANDBOX_TAKEOVER is off.']);
      expect(o.purchaseReads).toBe(0);
      expect(o.shopReads).toBe(0);
    }
  });
  it('switch on, a Production purchase on the account (linked, no site): names it', async () => {
    for (const mode of MODES) {
      const o = await refused([oldSandbox(), prodLive()], mode, true);
      expect(o.r).toEqual(BODY);
      expect(o.sandboxLines).toEqual([RULE, `takeover: refused, the account also has purchase ${PROD_LIVE} (Production), which is not a Sandbox one.`]);
    }
  });
  it('switch on, a purchase of unknown environment on the account: names it', async () => {
    const o = await refused([oldSandbox(), purchase({ original_transaction_id: 'U1', environment: null })], 'enforce', true);
    expect(o.r).toEqual(BODY);
    expect(o.sandboxLines[1]).toBe('takeover: refused, the account also has purchase U1 (unknown environment), which is not a Sandbox one.');
  });
  it('switch on, a shop tied to an unlinked Production purchase: names the shop tie', async () => {
    for (const mode of MODES) {
      const o = await refused([oldSandbox(), prodLive({ user_id: null })], mode, true, { shops: () => [{ original_transaction_id: PROD_LIVE, environment: 'Production' }] });
      expect(o.r).toEqual(BODY);
      expect(o.sandboxLines).toEqual([RULE, `takeover: refused, a shop of the account is tied to purchase ${PROD_LIVE} (Production), which is not a Sandbox one.`]);
    }
    const unknown = await refused([oldSandbox()], 'alert', true, { shops: () => [{ original_transaction_id: 'GONE', environment: null }] });
    expect(unknown.sandboxLines[1]).toBe('takeover: refused, a shop of the account is tied to purchase GONE (unknown environment), which is not a Sandbox one.');
  });
  it('the purchase already has its own slug: the switch on names it, the switch off says "off"; nothing new is read either way', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      for (const takeover of [true, false]) {
        const own = purchase({ original_transaction_id: NEW, user_id: null, site_slug: X_SLUG, published_at: '2026-09-01T00:00:00Z', expires_at: FUTURE });
        const o = await refused([oldSandbox(), own], mode, takeover, { over: { bindingOwner: async () => null } });
        expect(o.r).toEqual(BODY);
        expect(o.sandboxLines).toEqual([RULE, takeover ? `takeover: refused, this purchase already has its own address (${X_SLUG}).` : 'takeover: not tried, SANDBOX_TAKEOVER is off.']);
        expect(o.purchaseReads).toBe(0);
        expect(o.shopReads).toBe(0);
      }
    }
  });
  it('switch on, a full page of purchases: names it', async () => {
    const many = [oldSandbox(), ...Array.from({ length: ALL_OF_USER_LIMIT - 1 }, (_, i) => oldSandbox({ original_transaction_id: `O${i}`, site_slug: `s${i}` }))];
    for (const mode of MODES) {
      const o = await refused(many, mode, true);
      expect(o.r).toEqual(BODY);
      expect(o.sandboxLines).toEqual([RULE, `takeover: refused, the account has ${ALL_OF_USER_LIMIT} or more purchases (there may be more than were read).`]);
    }
  });
  it('switch on, the old Sandbox purchase has not ended: names it', async () => {
    for (const mode of MODES) {
      const o = await refused([oldSandbox({ expires_at: FUTURE })], mode, true);
      expect(o.r).toEqual(BODY);
      expect(o.sandboxLines).toEqual([RULE, `takeover: refused, the account's Sandbox purchase ${OLD} has a site and has not ended (not revoked, not expired over an hour ago).`]);
    }
  });
  it('switch on, a failed read or no reader: says so', async () => {
    const down = await refused([oldSandbox()], 'enforce', true, { allOfUser: async () => { throw new Error('boom'); } });
    expect(down.r).toEqual(BODY);
    expect(down.sandboxLines[1]).toBe('takeover: refused, the account\'s purchases or shop links could not be read.');
    const shopDown = await refused([oldSandbox()], 'enforce', true, { shops: () => { throw new Error('ab_shops read failed'); } });
    expect(shopDown.sandboxLines[1]).toBe('takeover: refused, the account\'s purchases or shop links could not be read.');
    const noReader = await refused([oldSandbox()], 'enforce', true, { over: { shopPurchases: undefined } });
    expect(noReader.r).toEqual(BODY);
    expect(noReader.sandboxLines[1]).toBe('takeover: refused, this server cannot read the account\'s purchases or shop links.');
  });
  it('the rule\'s reasons (sandboxTakeoverCheck): the same answers as sandboxTakeoverOf, and which part said no', () => {
    const old = oldSandbox();
    const prod = { ...old, original_transaction_id: PROD_OLD, environment: 'Production', site_slug: null };
    const live = { ...old, original_transaction_id: 'X', expires_at: FUTURE };
    const cases: [string | null, any[], unknown][] = [
      ['Sandbox', [old], { bound: [old] }],
      ['Production', [old], { refused: 'not-sandbox' }],
      ['Sandbox', [old, prod], { refused: 'other-not-sandbox', row: prod }],
      ['Sandbox', [{ ...old, site_slug: null }], { refused: 'none-bound' }],
      ['Sandbox', [old, live], { refused: 'bound-live', row: live }],
    ];
    for (const [env, rows, want] of cases) {
      expect(sandboxTakeoverCheck(NEW, env, rows, NOW)).toEqual(want);
      expect(sandboxTakeoverOf(NEW, env, rows, NOW)).toEqual((want as any).bound ?? null);
    }
  });
  // Regression guard only: this also passes on the code before H84's alert change (Production never had a Sandbox line), so it is not proof of the fix.
  it('guard (passes on the old code too): a Production purchase gets no rule line and no takeover line (the switch on or off)', async () => {
    const prodOld = purchase({ original_transaction_id: OLD, environment: 'Production', site_slug: 'fresh-cuts', published_at: '2026-10-01T00:00:00Z' });
    for (const takeover of [false, true]) {
      resetDifferentAppleIdAlerts();
      const t = world([prodOld], { mode: 'off', sites: throwingSites(), env: 'Production', takeover });
      expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: 'fresh-cuts' } });
      expect(t.alert.mock.calls[0][1].some((l: string) => l.includes('SANDBOX_TAKEOVER') || l.startsWith('takeover:'))).toBe(false);
    }
  });
});
