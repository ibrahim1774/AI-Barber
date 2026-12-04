// H15: a first iPhone publish whose slug bind fails (a database error) answered 503 but left behind the account's address row it had just
// taken. The barber's retry then met that row (its own, unbound, under 5 minutes old, so not adopted) and was answered 409 account-has-site
// reason other-apple-id ("cancel your subscription"), recorded as a blocked purchase, for 5 minutes. FIRST_BIND_RETRY=1: a bind that throws
// gives the row back (unless the re-read shows the bind landed, or cannot be read), and the account's own fresh unbound Apple row is answered
// 503 temporarily-unavailable at ONE_SITE_GUARD=1 (a publish still in flight or one that failed moments ago), never recorded. A double tap where
// one request gives the shared row back: the request that goes live takes it again, so the live site keeps its row. Off: today.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstBindRetryOn, runIosPublish, type PublishDeps } from '../../lib/ios/publishFlow.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import type { AddressRow, GuardMode, SitesDeps } from '../../lib/account/sites.js';
import { reportBlocked } from '../../lib/account/blocked.js';
import { fakePurchasesDb } from './fakePurchasesDb.js';
import { fakeSites } from '../account/fakes/sites.js';

vi.mock('../../lib/account/blocked.js', () => ({ reportBlocked: vi.fn(async () => {}) }));

const NOW = 1_800_000_000_000;
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const OTID = '2000000123';
const PRODUCT = 'com.ibrahim1774.aibarber.hosting.monthly';
const EXPIRES = '2027-01-01T00:00:00.000Z';
const siteData = () => ({
  shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100',
  hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
  about: { heading: 'A', description: ['d'], imageUrl: '' },
  services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' }], gallery: [], craftImages: [], staff: [],
  contact: { address: '1 Main St', email: 'a@b.co' },
}) as any;
const TX: VerifiedTx = { originalTransactionId: OTID, transactionId: '2000000555', latestTransactionId: '2000000555', productId: PRODUCT, environment: 'Production', expiresAt: Date.parse(EXPIRES), revoked: false, status: 1, productPurchasedAt: NOW - 1000 };
/** A new purchase, not linked yet (the first publish links it, then binds). */
const fresh = { original_transaction_id: OTID, product_id: PRODUCT, environment: 'Production', site_slug: null, user_id: null, expires_at: EXPIRES, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null };
const throwing = (): SitesDeps => new Proxy({} as SitesDeps, { get: (_t, name) => () => { throw new Error(`the address table must not be touched with the guard off (${String(name)})`); } });

function ios(mode: GuardMode, seed: AddressRow[] = [], rows: any[] = [{ ...fresh }]) {
  const db = fakePurchasesDb(rows);
  const repo = supabasePurchases(db.client);
  const f = mode === 'off' ? null : fakeSites(seed);
  const deps: PublishDeps = {
    verify: vi.fn(async () => TX), repo,
    isTaken: vi.fn(async (slug: string) => [...db.rows.values()].some((r) => r.site_slug === slug)),
    writePending: vi.fn(async () => {}),
    publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }) as any),
    readPending: vi.fn(async () => null), userOf: vi.fn(async (t: string) => (t === 'tok' ? { id: USER } : null)),
    emailOf: vi.fn(async () => 'owner@example.com'),
    now: () => NOW, guardMode: () => mode, sites: f ? f.deps : throwing(), webPublishInProgress: async () => false,
  };
  return { db, deps, f, run: () => runIosPublish({ transactionId: '2000000555', siteData: siteData() } as any, deps, { authorization: 'Bearer tok' }) };
}
type World = ReturnType<typeof ios>;

/** bindSlug throws once (a database error), then works. `land`: the failed call still wrote the slug (the reply was lost). */
function bindFailsOnce(t: World, land = false) {
  const real = t.deps.repo.bindSlug.bind(t.deps.repo);
  let failed = false;
  t.deps.repo.bindSlug = vi.fn(async (otid: string, slug: string) => {
    if (!failed) { failed = true; if (land) await real(otid, slug); throw new Error('ios_purchases bindSlug failed: connection reset'); }
    return real(otid, slug);
  });
}
const OWN_FRESH = (): AddressRow => ({ user_id: USER, environment: 'Production', slug: 'fresh-cuts', holder: 'apple', published_once: false, taken_at: new Date(Date.now() - 60_000).toISOString() });
const UNAVAILABLE = { status: 503, body: { error: 'temporarily-unavailable' } };
const OTHER_APPLE_ID = { status: 409, body: { error: 'account-has-site', slug: 'fresh-cuts', reason: 'other-apple-id', accountEmail: 'owner@example.com' } };

beforeEach(() => {
  vi.mocked(reportBlocked).mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H15: a retry after a failed slug bind is never told "different Apple ID" (FIRST_BIND_RETRY)', () => {
  it('the switch is on only for exactly "1"', () => {
    for (const [v, on] of [['1', true], ['true', false], ['', false]] as const) {
      vi.stubEnv('FIRST_BIND_RETRY', v);
      expect(firstBindRetryOn(), v).toBe(on);
    }
  });

  it('switch off, ONE_SITE_GUARD=1: today\'s behaviour (the bug): 503, the row stays, the retry is 409 other-apple-id and recorded', async () => {
    const t = ios('enforce');
    bindFailsOnce(t);
    expect(await t.run()).toEqual(UNAVAILABLE);
    expect(t.f!.rows).toMatchObject([{ slug: 'fresh-cuts', holder: 'apple', published_once: false }]);
    expect(await t.run()).toEqual(OTHER_APPLE_ID);
    expect(reportBlocked).toHaveBeenCalledWith(expect.objectContaining({ reason: 'other-apple-id', otid: OTID, uid: USER }));
  });

  it('on, 1: the failed bind gives its row back, and the retry publishes on the same address (nothing recorded)', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    const t = ios('enforce');
    bindFailsOnce(t);
    expect(await t.run()).toEqual(UNAVAILABLE);
    expect(t.f!.rows).toEqual([]);
    expect(t.db.row(OTID)!.site_slug).toBeNull();
    const r: any = await t.run();
    expect(r.status).toBe(200);
    expect(r.body.siteId).toBe('fresh-cuts');
    expect(t.db.row(OTID)).toMatchObject({ user_id: USER, site_slug: 'fresh-cuts' });
    expect(t.f!.rows).toMatchObject([{ user_id: USER, slug: 'fresh-cuts', holder: 'apple', published_once: true }]);
    expect(reportBlocked).not.toHaveBeenCalled();
  });

  it('on, alert: the failed bind gives its row back too; the retry publishes as today', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    const t = ios('alert');
    bindFailsOnce(t);
    expect(await t.run()).toEqual(UNAVAILABLE);
    expect(t.f!.rows).toEqual([]);
    const r: any = await t.run();
    expect(r.status).toBe(200);
    expect(r.body.siteId).toBe('fresh-cuts');
    expect(t.f!.rows).toMatchObject([{ slug: 'fresh-cuts', published_once: true }]);
    expect(reportBlocked).not.toHaveBeenCalled();
  });

  it('on: a bind that landed before the error keeps the row; the retry republishes that slug', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    for (const mode of ['alert', 'enforce'] as const) {
      vi.mocked(reportBlocked).mockClear();
      const t = ios(mode);
      bindFailsOnce(t, true);
      expect(await t.run(), mode).toEqual(UNAVAILABLE);
      expect(t.db.row(OTID)!.site_slug).toBe('fresh-cuts');
      expect(t.f!.rows).toMatchObject([{ slug: 'fresh-cuts', published_once: false }]);
      const r: any = await t.run();
      expect(r.status, mode).toBe(200);
      expect(r.body.siteId).toBe('fresh-cuts');
      expect(t.f!.rows).toMatchObject([{ slug: 'fresh-cuts', published_once: true }]);
      expect(reportBlocked).not.toHaveBeenCalled();
    }
  });

  it('on: when the purchase cannot be re-read after the error, the row is kept (no guess), and the retry is 503 at 1, never other-apple-id', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    const t = ios('enforce');
    bindFailsOnce(t);
    const realGet = t.deps.repo.get.bind(t.deps.repo);
    let gets = 0;
    t.deps.repo.get = vi.fn(async (otid: string) => {
      // The re-read right after the failed bind is the only read that fails.
      if ((t.deps.repo.bindSlug as any).mock.calls.length === 1 && gets++ === 0) throw new Error('db down');
      return realGet(otid);
    });
    expect(await t.run()).toEqual(UNAVAILABLE);
    expect(t.f!.rows).toMatchObject([{ slug: 'fresh-cuts', published_once: false }]);
    expect(await t.run()).toEqual(UNAVAILABLE);
    expect(reportBlocked).not.toHaveBeenCalled();
    expect(t.db.row(OTID)!.site_slug).toBeNull();
  });

  it('on, 1: the account\'s own fresh unbound Apple row (a publish in flight, or a crash after the take) answers 503, nothing recorded, bound or written', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    for (const rows of [[{ ...fresh }], [{ ...fresh, user_id: USER }]]) { // first link in this request, or linked by the failed attempt
      vi.mocked(reportBlocked).mockClear();
      const t = ios('enforce', [OWN_FRESH()], rows);
      expect(await t.run()).toEqual(UNAVAILABLE);
      expect(reportBlocked).not.toHaveBeenCalled();
      expect(t.db.row(OTID)!.site_slug).toBeNull();
      expect(t.deps.writePending).not.toHaveBeenCalled();
      expect(t.f!.rows).toEqual([expect.objectContaining({ slug: 'fresh-cuts', published_once: false })]);
    }
  });

  it('on, alert: the same row is not a refusal there either; the publish goes on and records as today', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    // The new slug has a random suffix, so the answers are compared without it.
    const shape = (r: any) => ({ ...r, body: { ...r.body, siteId: typeof r.body.siteId, deployedUrl: typeof r.body.deployedUrl } });
    const t = ios('alert', [OWN_FRESH()], [{ ...fresh, user_id: USER }]);
    const r: any = await t.run();
    expect(r.status).toBe(200);
    expect(reportBlocked).toHaveBeenCalledWith(expect.objectContaining({ reason: 'other-apple-id', email: false }));
    expect(t.f!.rows).toEqual([expect.objectContaining({ slug: 'fresh-cuts', published_once: false })]);
    vi.unstubAllEnvs();
    vi.mocked(reportBlocked).mockClear();
    const off = ios('alert', [OWN_FRESH()], [{ ...fresh, user_id: USER }]);
    expect(shape(r)).toEqual(shape(await off.run()));
    expect(reportBlocked).toHaveBeenCalledWith(expect.objectContaining({ reason: 'other-apple-id', email: false }));
  });

  it('on, 1: today\'s refusals stand: a fresh row bound to ANOTHER purchase of the account is other-apple-id; an old unbound row is adopted', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    const other = { ...fresh, original_transaction_id: '999', user_id: USER, site_slug: 'fresh-cuts' };
    const t = ios('enforce', [OWN_FRESH()], [{ ...fresh, user_id: USER }, other]);
    expect(await t.run()).toEqual({ ...OTHER_APPLE_ID });
    expect(reportBlocked).toHaveBeenCalledWith(expect.objectContaining({ reason: 'other-apple-id' }));
    const old = ios('enforce', [{ ...OWN_FRESH(), taken_at: new Date(Date.now() - 10 * 60_000).toISOString() }], [{ ...fresh, user_id: USER }]);
    const r: any = await old.run();
    expect(r.status).toBe(200);
    expect(old.f!.rows).toMatchObject([{ slug: r.body.siteId, published_once: true }]);
  });

  // A double tap: two requests for the same purchase both choose the address before either takes it. R1 inserts the row, R2 takes the same
  // row (created false). R1's bind throws and, as the purchase shows no slug yet, R1 gives the row back; only then does R2 bind and publish.
  // The site goes live, so its address row must exist (marked published), as it does with the switch off.
  async function doubleTap(mode: 'alert' | 'enforce', o: { r2DeployFails?: boolean } = {}) {
    const t = ios(mode, [], [{ ...fresh, user_id: USER }]);
    const f = t.f!;
    let arrived = 0;
    let bothChose!: () => void;
    const chose = new Promise<void>((r) => { bothChose = r; });
    let r1Inserted!: () => void;
    const inserted = new Promise<void>((r) => { r1Inserted = r; });
    // Both requests see the address free (both reach this gate before either takes it).
    const held = async (slug: string) => { const h = await f.deps.held(slug); if (++arrived === 2) bothChose(); await chose; return h; };
    const sites1: SitesDeps = { ...f.deps, held, insert: async (row) => { const ok = await f.deps.insert(row); r1Inserted(); return ok; } };
    const sites2: SitesDeps = { ...f.deps, held, get: async (uid, env) => { await inserted; return f.deps.get(uid, env); } };
    const runs: Promise<any>[] = [];
    const repo1 = Object.assign(Object.create(t.deps.repo), { bindSlug: vi.fn(async () => { throw new Error('ios_purchases bindSlug failed: connection reset'); }) });
    // R2 binds only once R1 has answered (after its re-read and release).
    const repo2 = Object.assign(Object.create(t.deps.repo), { bindSlug: vi.fn(async (otid: string, slug: string) => { await Promise.race(runs); return t.deps.repo.bindSlug(otid, slug); }) });
    const input = { transactionId: '2000000555', siteData: siteData() } as any;
    runs.push(runIosPublish(input, { ...t.deps, repo: repo1, sites: sites1 }, { authorization: 'Bearer tok' }));
    // r2DeployFails: R2 binds, then its deploy fails (502) before it marks anything.
    const publish2: PublishDeps['publish'] = o.r2DeployFails ? vi.fn(async () => ({ ok: false, reason: 'deploy-failed', error: 'boom' }) as any) : t.deps.publish;
    runs.push(runIosPublish(input, { ...t.deps, repo: repo2, sites: sites2, publish: publish2 }, { authorization: 'Bearer tok' }));
    const [a, b] = await Promise.all(runs);
    return { t, a, b, repo1, repo2 };
  }

  it('switch off, double tap with a failed bind (today): the failed request keeps the shared row, the other publishes and marks it', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      const { t, a, b, repo1, repo2 } = await doubleTap(mode);
      expect(repo1.bindSlug, mode).toHaveBeenCalledWith(OTID, 'fresh-cuts');
      expect(repo2.bindSlug, mode).toHaveBeenCalledWith(OTID, 'fresh-cuts');
      expect(a, mode).toEqual(UNAVAILABLE);
      expect(b.status, mode).toBe(200);
      expect(t.db.row(OTID), mode).toMatchObject({ site_slug: 'fresh-cuts' });
      expect(t.f!.rows, mode).toEqual([expect.objectContaining({ user_id: USER, slug: 'fresh-cuts', holder: 'apple', published_once: true })]);
    }
  });

  it('on, double tap with a failed bind: the request that goes live takes the given-back row again and marks it (alert and 1)', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    for (const mode of ['alert', 'enforce'] as const) {
      vi.mocked(reportBlocked).mockClear();
      const { t, a, b } = await doubleTap(mode);
      expect(a, mode).toEqual(UNAVAILABLE);
      expect(b.status, mode).toBe(200);
      expect(b.body.siteId, mode).toBe('fresh-cuts');
      expect(t.db.row(OTID), mode).toMatchObject({ user_id: USER, site_slug: 'fresh-cuts' });
      expect(t.db.row(OTID)!.published_at, mode).toBeTruthy();
      expect(t.f!.rows, mode).toEqual([expect.objectContaining({ user_id: USER, slug: 'fresh-cuts', holder: 'apple', published_once: true })]);
      expect(reportBlocked).not.toHaveBeenCalled();
    }
  });

  it('on, double tap whose live request fails to deploy: the retry of the bound purchase takes the given-back row again and marks it', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    for (const mode of ['alert', 'enforce'] as const) {
      vi.mocked(reportBlocked).mockClear();
      const { t, a, b } = await doubleTap(mode, { r2DeployFails: true });
      expect(a, mode).toEqual(UNAVAILABLE);
      expect(b, mode).toEqual({ status: 502, body: { error: 'publish-failed', reason: 'deploy-failed' } });
      expect(t.db.row(OTID), mode).toMatchObject({ site_slug: 'fresh-cuts', published_at: null });
      expect(t.f!.rows, mode).toEqual([]);
      const r: any = await t.run();
      expect(r.status, mode).toBe(200);
      expect(r.body.siteId, mode).toBe('fresh-cuts');
      expect(t.f!.rows, mode).toEqual([expect.objectContaining({ user_id: USER, slug: 'fresh-cuts', holder: 'apple', published_once: true })]);
      expect(reportBlocked).not.toHaveBeenCalled();
    }
  });

  it('switch off, the same: the failed request kept the shared row, so the retry finds and marks it (today)', async () => {
    for (const mode of ['alert', 'enforce'] as const) {
      const { t, b } = await doubleTap(mode, { r2DeployFails: true });
      expect(b.status, mode).toBe(502);
      expect(t.f!.rows, mode).toEqual([expect.objectContaining({ slug: 'fresh-cuts', published_once: false })]);
      expect((await t.run()).status, mode).toBe(200);
      expect(t.f!.rows, mode).toEqual([expect.objectContaining({ slug: 'fresh-cuts', published_once: true })]);
    }
  });

  it('on, alert: a publish that goes on past the account\'s web row does not take or report anything new at the end (no extra "mixed" record)', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    const web: AddressRow = { user_id: USER, environment: 'Production', slug: 'web-cuts', holder: 'web', published_once: true };
    const t = ios('alert', [web], [{ ...fresh, user_id: USER }]);
    const r: any = await t.run();
    expect(r.status).toBe(200);
    expect(t.f!.rows).toEqual([expect.objectContaining({ slug: 'web-cuts', holder: 'web' })]);
    expect(vi.mocked(reportBlocked).mock.calls.map((c) => c[0].reason)).toEqual(['web-account']);
  });

  it('on: the first publish of an already bound purchase on an account whose row is a web row records one "mixed" (two sites); off: nothing', async () => {
    const web: AddressRow = { user_id: USER, environment: 'Production', slug: 'web-cuts', holder: 'web', published_once: true };
    const bound = { ...fresh, user_id: USER, site_slug: 'fresh-cuts' };
    for (const on of [false, true]) {
      if (on) vi.stubEnv('FIRST_BIND_RETRY', '1');
      for (const mode of ['alert', 'enforce'] as const) {
        vi.mocked(reportBlocked).mockClear();
        const t = ios(mode, [web], [{ ...bound }]);
        const r: any = await t.run();
        expect(r.status, `${on} ${mode}`).toBe(200);
        expect(t.f!.rows, `${on} ${mode}`).toEqual([expect.objectContaining({ slug: 'web-cuts', holder: 'web' })]);
        expect(vi.mocked(reportBlocked).mock.calls.map((c) => ({ reason: c[0].reason, email: c[0].email, slug: c[0].slug })), `${on} ${mode}`)
          .toEqual(on ? [{ reason: 'mixed', email: false, slug: 'web-cuts' }] : []);
      }
    }
  });

  it('on: the first publish of an already bound purchase whose row is there marks it and takes nothing new', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    for (const mode of ['alert', 'enforce'] as const) {
      const t = ios(mode, [{ ...OWN_FRESH() }], [{ ...fresh, user_id: USER, site_slug: 'fresh-cuts' }]);
      expect((await t.run()).status, mode).toBe(200);
      expect(t.f!.rows, mode).toEqual([expect.objectContaining({ slug: 'fresh-cuts', holder: 'apple', published_once: true })]);
      expect(reportBlocked).not.toHaveBeenCalled();
    }
  });

  it('on, guard off: the address table is never touched and a failed bind is today\'s 503', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    const t = ios('off');
    bindFailsOnce(t);
    expect(await t.run()).toEqual(UNAVAILABLE);
    expect((await t.run()).status).toBe(200);
  });
});
