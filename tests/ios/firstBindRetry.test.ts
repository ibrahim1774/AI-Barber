// H15: a first iPhone publish whose slug bind fails (a database error) answered 503 but left behind the account's address row it had just
// taken. The barber's retry then met that row (its own, unbound, under 5 minutes old, so not adopted) and was answered 409 account-has-site
// reason other-apple-id ("cancel your subscription"), recorded as a blocked purchase, for 5 minutes. FIRST_BIND_RETRY=1: a bind that throws
// gives the row back (unless the re-read shows the bind landed, or cannot be read), and the account's own fresh unbound Apple row is answered
// 503 temporarily-unavailable at ONE_SITE_GUARD=1 (a publish still in flight or one that failed moments ago), never recorded. Off: today.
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

  it('on, guard off: the address table is never touched and a failed bind is today\'s 503', async () => {
    vi.stubEnv('FIRST_BIND_RETRY', '1');
    const t = ios('off');
    bindFailsOnce(t);
    expect(await t.run()).toEqual(UNAVAILABLE);
    expect((await t.run()).status).toBe(200);
  });
});
