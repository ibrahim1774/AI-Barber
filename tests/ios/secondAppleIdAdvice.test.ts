// H12: a barber buying with a second Apple ID on an account that already has a live Apple website was answered by the OLD one-site check
// (liveSitesOfUser) before the ONE_SITE_GUARD guard was ever asked: a bare 409 account-has-site with no reason, no accountEmail, nothing
// recorded and no letter, so the app could not say "cancel the new subscription". SECOND_APPLE_ID_ADVICE=1 makes that refusal ask the guard
// (at ONE_SITE_GUARD=1 only): a guard refusal is recorded, alerted and emailed under the guard's own rules, and the 409 gains reason,
// accountEmail and planLive. slug stays the old answer's. Off: today's body and the guard is not asked. A purchase with its own bound address
// (an old accountless publish, maybe live) is never asked, on or off: today's body, nothing recorded, no letter.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runIosPublish, resetDifferentAppleIdAlerts, secondAppleIdAdviceOn, type PublishDeps } from '../../lib/ios/publishFlow.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import { checkTie, mayTakePurchase, type MayTakeDeps } from '../../lib/account/mayTake.js';
import type { AddressRow, GuardMode, SitesDeps } from '../../lib/account/sites.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import { reportBlocked } from '../../lib/account/blocked.js';
import { fakePurchasesDb } from './fakePurchasesDb.js';
import { fakeSites } from '../account/fakes/sites.js';

vi.mock('../../lib/account/blocked.js', () => ({ reportBlocked: vi.fn(async () => {}) }));

const NOW = 1_800_000_000_000;
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const NEW = '2000000999';
const OLD = '2000000111';
const PRODUCT = 'com.ibrahim1774.aibarber.hosting.monthly';
const FUTURE = new Date(NOW + 30 * 86_400_000).toISOString();
const SLUG = 'fresh-cuts';
const EMAIL = 'owner@example.com';

const siteData = () => ({
  shopName: 'Fresh Cuts 2', area: 'Brooklyn', phone: '555-0100',
  hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
  about: { heading: 'A', description: ['d'], imageUrl: '' },
  services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' }], gallery: [], craftImages: [], staff: [],
  contact: { address: '1 Main St', email: 'a@b.co' },
}) as any;

const txOf = (environment: 'Production' | 'Sandbox'): VerifiedTx => ({ originalTransactionId: NEW, transactionId: '2000000555', latestTransactionId: '2000000555', productId: PRODUCT, environment, expiresAt: NOW + 30 * 86_400_000, revoked: false, status: 1, productPurchasedAt: NOW - 1000 });
/** The account's live website, bought with the FIRST Apple ID. */
const oldSite = (environment: 'Production' | 'Sandbox' = 'Production') => ({ original_transaction_id: OLD, product_id: PRODUCT, environment, site_slug: SLUG, user_id: USER, expires_at: FUTURE, revoked_at: null, last_notification: null, published_at: '2026-10-01T00:00:00Z', taken_down_at: null, lapse_checked_at: null, removed_at: null });
const appleRow = (environment: 'Production' | 'Sandbox' = 'Production'): AddressRow => ({ user_id: USER, environment, slug: SLUG, holder: 'apple', published_once: true });
const link = (r: any) => ({ user_id: r?.user_id ?? null, site_slug: r?.site_slug ?? null });
const throwingSites = (): SitesDeps => new Proxy({} as SitesDeps, { get: (_t, name) => () => { throw new Error(`the address table must not be touched with the guard off (${String(name)})`); } });

/** The real tie (checkTie + mayTakePurchase) over the same rows, at the given guard mode; `report` stands in for reportBlocked. */
function world(o: { mode: GuardMode; env?: 'Production' | 'Sandbox'; rows?: any[]; seed?: AddressRow[]; webSites?: any[]; mayTake?: MayTakeDeps['purchase'] }) {
  const db = fakePurchasesDb(o.rows ?? [oldSite()]);
  const repo = supabasePurchases(db.client);
  const sites = o.mode === 'off' ? throwingSites() : fakeSites(o.seed ?? [appleRow()]).deps;
  const mayDeps: MayTakeDeps = {
    kindDeps: { webSites: async () => o.webSites ?? [], applePurchases: async (uid) => [...db.rows.values()].filter((r) => r.user_id === uid) as any, entitlements: async () => [], now: () => NOW },
    env: () => 'Production',
    address: async (uid, env) => (o.mode !== 'off' ? sites.get(uid, env) : null),
    purchase: o.mayTake ?? (async (otid) => (db.row(otid) as any) ?? null),
    purchaseOfSlug: async (slug) => { const p = [...db.rows.values()].find((r) => r.site_slug === slug); return p ? { original_transaction_id: p.original_transaction_id, user_id: p.user_id } : null; },
  };
  const report = vi.fn(async () => {});
  const tie = vi.fn((uid: string, otid: string, where: string) => checkTie(uid, otid, where, { mode: () => o.mode, mayTake: (u, t, m) => mayTakePurchase(u, t, mayDeps, { guard: m, sandboxTakeover: false }), report }));
  const alert = vi.fn(async (_s: string, _l: string[]) => {});
  const deps: PublishDeps = {
    verify: vi.fn(async () => txOf(o.env ?? 'Production')), repo,
    isTaken: vi.fn(async (slug: string) => [...db.rows.values()].some((r) => r.site_slug === slug)),
    writePending: vi.fn(async () => {}),
    publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }) as any),
    readPending: vi.fn(async () => null), userOf: vi.fn(async (t: string) => (t === 'tok' ? { id: USER } : null)),
    emailOf: vi.fn(async () => EMAIL),
    now: () => NOW, guardMode: () => o.mode, sites, webPublishInProgress: async () => false, tie, alert,
  };
  return { db, deps, tie, report, alert, run: () => runIosPublish({ transactionId: '2000000555', siteData: siteData() } as any, deps, { authorization: 'Bearer tok' }) };
}

const TODAY = { status: 409, body: { error: 'account-has-site', slug: SLUG } };
const answerLine = (alert: ReturnType<typeof vi.fn>) => (alert.mock.calls[0]?.[1] as string[] | undefined)?.find((l) => l.startsWith('answer:'));

beforeEach(() => {
  resetDifferentAppleIdAlerts();
  vi.mocked(reportBlocked).mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H12: the old one-site refusal of a second Apple ID asks the guard (SECOND_APPLE_ID_ADVICE)', () => {
  it('the switch is on only for exactly "1"', () => {
    for (const [v, on] of [['1', true], ['true', false], ['0', false], ['', false]] as const) {
      vi.stubEnv('SECOND_APPLE_ID_ADVICE', v);
      expect(secondAppleIdAdviceOn(), v).toBe(on);
    }
  });

  it('switch off: today\'s bare 409 at every guard mode; the guard is never asked and nothing is recorded, linked, bound or deployed', async () => {
    for (const mode of ['off', 'alert', 'enforce'] as GuardMode[]) {
      resetDifferentAppleIdAlerts();
      const t = world({ mode });
      expect(await t.run(), mode).toEqual(TODAY);
      expect(t.tie).not.toHaveBeenCalled();
      expect(t.report).not.toHaveBeenCalled();
      expect(reportBlocked).not.toHaveBeenCalled();
      expect(link(t.db.row(NEW))).toEqual({ user_id: null, site_slug: null });
      expect(t.deps.writePending).not.toHaveBeenCalled();
      expect(t.deps.publish).not.toHaveBeenCalled();
      expect(answerLine(t.alert)).toBe('answer: 409 account-has-site. Nothing was linked or published, and the barber is not emailed.');
    }
  });

  it('on, ONE_SITE_GUARD=1, Production: the guard\'s other-apple-id answer, record and letter; slug stays the old site; nothing linked or written', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    for (const seed of [[appleRow()], []]) { // with the address row, and before the backfill (the account's purchases decide)
      resetDifferentAppleIdAlerts();
      const t = world({ mode: 'enforce', seed });
      expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: SLUG, reason: 'other-apple-id', accountEmail: EMAIL } });
      expect(t.tie).toHaveBeenCalledTimes(1);
      expect(t.tie).toHaveBeenCalledWith(USER, NEW, 'ios/publish');
      expect(t.report).toHaveBeenCalledTimes(1);
      expect(t.report).toHaveBeenCalledWith(expect.objectContaining({ otid: NEW, uid: USER, reason: 'other-apple-id', slug: SLUG, environment: 'Production', email: true, where: 'ios/publish' }));
      expect(link(t.db.row(NEW))).toEqual({ user_id: null, site_slug: null });
      expect(link(t.db.row(OLD))).toEqual({ user_id: USER, site_slug: SLUG });
      expect(t.deps.writePending).not.toHaveBeenCalled();
      expect(t.deps.publish).not.toHaveBeenCalled();
      expect(answerLine(t.alert)).toBe('answer: 409 account-has-site, reason other-apple-id (SECOND_APPLE_ID_ADVICE). Nothing was linked or published. The one-site guard recorded the refusal and sends the barber its one email about this purchase.');
    }
  });

  it('merge fix (H12 x H97): with a probe tie wired, the advice asks the probe (which never closes a web Checkout page), not the tie', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    resetDifferentAppleIdAlerts();
    const t = world({ mode: 'enforce', seed: [appleRow()] });
    const probe = vi.fn(t.tie.getMockImplementation()!);
    (t.deps as any).tieProbe = probe;
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: SLUG, reason: 'other-apple-id', accountEmail: EMAIL } });
    expect(probe).toHaveBeenCalledTimes(1);
    expect(probe).toHaveBeenCalledWith(USER, NEW, 'ios/publish');
    expect(t.tie).not.toHaveBeenCalled();
  });
  it('on, ONE_SITE_GUARD=alert: today\'s body, the guard is not asked (it would record "tied as before", which is false here)', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    const t = world({ mode: 'alert' });
    expect(await t.run()).toEqual(TODAY);
    expect(t.tie).not.toHaveBeenCalled();
    expect(t.report).not.toHaveBeenCalled();
  });

  it('on, guard off: today\'s body, nothing asked', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    const t = world({ mode: 'off' });
    expect(await t.run()).toEqual(TODAY);
    expect(t.tie).not.toHaveBeenCalled();
  });

  it('on, 1, Sandbox: reason only (never the email field), and the alert says the barber is not emailed', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    const t = world({ mode: 'enforce', env: 'Sandbox', rows: [oldSite('Sandbox')], seed: [appleRow('Sandbox')] });
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: SLUG, reason: 'other-apple-id' } });
    expect(t.report).toHaveBeenCalledWith(expect.objectContaining({ reason: 'other-apple-id', environment: 'Sandbox' }));
    expect(answerLine(t.alert)).toBe('answer: 409 account-has-site, reason other-apple-id (SECOND_APPLE_ID_ADVICE). Nothing was linked or published. The one-site guard recorded the refusal; the barber is not emailed.');
  });

  it('on, 1: a Sandbox site never changes the answer for a Production purchase (the guard allows: today\'s body, nothing recorded)', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    const t = world({ mode: 'enforce', rows: [oldSite('Sandbox')], seed: [appleRow('Sandbox')] });
    expect(await t.run()).toEqual(TODAY);
    expect(t.tie).toHaveBeenCalledTimes(1);
    expect(t.report).not.toHaveBeenCalled();
    expect(link(t.db.row(NEW))).toEqual({ user_id: null, site_slug: null });
  });

  it('on, 1: a guard that cannot decide, or a tie that throws, keeps today\'s 409 (never a 503)', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    const u = world({ mode: 'enforce', mayTake: async () => { throw new Error('db down'); } });
    expect(await u.run()).toEqual(TODAY);
    expect(u.tie).toHaveBeenCalledTimes(1);
    expect(u.report).not.toHaveBeenCalled();
    const th = world({ mode: 'enforce' });
    th.deps.tie = vi.fn(async () => { throw new Error('boom'); });
    expect(await th.run()).toEqual(TODAY);
    expect(link(th.db.row(NEW))).toEqual({ user_id: null, site_slug: null });
  });

  it('on, 1: a two-site account (a web site too) gets reason mixed with planLive; the alert says the barber is not emailed', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    const t = world({ mode: 'enforce', webSites: [{ slug: 'web-site', published_at: '2026-09-01T00:00:00Z' }] });
    expect(await t.run()).toEqual({ status: 409, body: { error: 'account-has-site', slug: SLUG, reason: 'mixed', accountEmail: EMAIL, planLive: true } });
    expect(t.report).toHaveBeenCalledWith(expect.objectContaining({ reason: 'mixed' }));
    expect(answerLine(t.alert)).toContain('reason mixed');
    expect(answerLine(t.alert)).toContain('the barber is not emailed');
  });

  it('on, 1, no tie dep (older wiring): today\'s body', async () => {
    vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1');
    const t = world({ mode: 'enforce' });
    t.deps.tie = undefined;
    expect(await t.run()).toEqual(TODAY);
  });

  // Review round 3: a purchase that already has its OWN address (an old accountless publish, live, linked to no account) is not an unused
  // subscription: it keeps that website online. It is never asked about (the same rule as the takeover's own-slug case), so it never gets
  // "cancel it", no letter and no blocked_purchases record. Today's bare 409 at every guard mode, switch on or off.
  it('a purchase with its own live address (not linked to any account) gets today\'s body at every guard mode, on or off: nothing asked, recorded, emailed or changed', async () => {
    const OWN = 'b-cuts';
    const ownLive = () => ({ ...oldSite(), original_transaction_id: NEW, site_slug: OWN, user_id: null, published_at: '2026-06-01T00:00:00Z' });
    for (const on of [false, true]) {
      if (on) vi.stubEnv('SECOND_APPLE_ID_ADVICE', '1'); else vi.unstubAllEnvs();
      for (const mode of ['off', 'alert', 'enforce'] as GuardMode[]) {
        for (const owner of [undefined, null, USER] as const) { // no bindingOwner dep; a site nobody has synced; the caller's own
          resetDifferentAppleIdAlerts();
          vi.mocked(reportBlocked).mockClear();
          const label = `on=${on} ${mode} owner=${String(owner)}`;
          const t = world({ mode, rows: [oldSite(), ownLive()] });
          if (owner !== undefined) t.deps.bindingOwner = vi.fn(async () => owner);
          expect(await t.run(), label).toEqual(TODAY);
          expect(t.tie, label).not.toHaveBeenCalled();
          expect(t.report, label).not.toHaveBeenCalled();
          expect(reportBlocked, label).not.toHaveBeenCalled();
          expect(t.deps.writePending, label).not.toHaveBeenCalled();
          expect(t.deps.publish, label).not.toHaveBeenCalled();
          expect(t.db.row(NEW), label).toMatchObject({ user_id: null, site_slug: OWN, published_at: '2026-06-01T00:00:00Z' });
          expect(link(t.db.row(OLD)), label).toEqual({ user_id: USER, site_slug: SLUG });
          expect(answerLine(t.alert), label).toBe('answer: 409 account-has-site. Nothing was linked or published, and the barber is not emailed.');
        }
      }
    }
  });
});
