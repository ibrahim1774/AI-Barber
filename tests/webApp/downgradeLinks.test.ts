// H7 (WEB_DOWNGRADE_STRIP_LINKS): a web plan that no longer covers Bookings or Store redeploys the online site without the Book / Shop
// links, decided from state (the plan an owner publish uses + the stored copy), deploy first and strip the stored copy only after.
import { describe, it, expect, vi } from 'vitest';
import { LINK_STRIP_MAX_USERS, bestEntitledRow, restoreWithoutLapsedLinks, stripLinksForPlan, type LinkStripDeps } from '../../lib/webApp/downgradeLinks.js';
import type { EntitlementRow } from '../../lib/webApp/stripeCore.js';
import type { WebSiteRow } from '../../lib/webApp/publishFlow.js';
import type { PendingSite } from '../../lib/publishSite.js';

const site = (over: Partial<WebSiteRow> = {}): WebSiteRow => ({
  slug: 'fresh-cuts', stripe_subscription_id: 'sub_1', user_id: 'u1', environment: 'live',
  published_at: '2026-10-01T00:00:00Z', taken_down_at: null, removed_at: null, ...over,
});
const ent = (tier: EntitlementRow['tier'], over: Partial<EntitlementRow> = {}): EntitlementRow => ({
  stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', site_slug: null, tier, billing_interval: 'month',
  status: 'active', environment: 'live', current_period_end: null, cancel_at_period_end: false, ...over,
});
const copy = (siteData: Record<string, unknown>): PendingSite => ({ siteData, version: 3, timestamp: 't3' } as any);
const WITH_LINKS = { shopName: 'Fresh Cuts', bookingUrl: '/book', shopUrl: '/shop' };

function fakes(o: { site?: WebSiteRow | null; ios?: boolean; ent?: EntitlementRow | null; pending?: PendingSite | null; publishOk?: boolean; stripErr?: Error } = {}) {
  const deps: LinkStripDeps = {
    siteOf: vi.fn(async () => (o.site === undefined ? site() : o.site)),
    iosOwnsSlug: vi.fn(async () => !!o.ios),
    entitlementOf: vi.fn(async () => (o.ent === undefined ? ent('website') : o.ent)),
    readPending: vi.fn(async () => (o.pending === undefined ? copy(WITH_LINKS) : o.pending)),
    publish: vi.fn(async (slug: string) => (o.publishOk === false ? { ok: false as const, siteId: slug, reason: 'deploy-failed' as const, error: 'vercel 500' } : { ok: true as const, siteId: slug })),
    stripStored: vi.fn(async () => { if (o.stripErr) throw o.stripErr; return true; }),
  };
  return deps;
}

describe('stripLinksForPlan', () => {
  it('Store -> Website: deploys a copy without Book and Shop, then strips the stored copy (deploy first)', async () => {
    const d = fakes();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const r = await stripLinksForPlan('u1', d);
    log.mockRestore();
    expect(r).toEqual({ outcome: 'stripped', slug: 'fresh-cuts', links: ['bookingUrl', 'shopUrl'], storedStripped: true });
    const [slug, opts] = (d.publish as any).mock.calls[0];
    expect(slug).toBe('fresh-cuts');
    expect(opts.force).toBe(true);
    expect(opts.pending.siteData).toEqual({ shopName: 'Fresh Cuts' });
    expect(opts.pending.version).toBe(3);
    // A newer copy landing during the deploy (written after the plan was read) is deployed as stored, never through the old plan's strip.
    expect(opts.transform(copy({ shopName: 'New', bookingUrl: '/book', shopUrl: '/shop' })).siteData).toEqual({ shopName: 'New', bookingUrl: '/book', shopUrl: '/shop' });
    expect(d.stripStored).toHaveBeenCalledWith('fresh-cuts', 'com.ibrahim1774.aibarber.hosting.monthly');
    expect((d.publish as any).mock.invocationCallOrder[0]).toBeLessThan((d.stripStored as any).mock.invocationCallOrder[0]);
  });

  it('Store -> Bookings: only the Shop link goes, Book stays', async () => {
    const d = fakes({ ent: ent('bookings', { billing_interval: 'year' }) });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const r = await stripLinksForPlan('u1', d);
    log.mockRestore();
    expect(r).toMatchObject({ outcome: 'stripped', links: ['shopUrl'] });
    expect((d.publish as any).mock.calls[0][1].pending.siteData).toEqual({ shopName: 'Fresh Cuts', bookingUrl: '/book' });
    expect(d.stripStored).toHaveBeenCalledWith('fresh-cuts', 'com.ibrahim1774.aibarber.bookings.yearly');
  });

  it('a Free floor (entitlementOf answers bookings for a hosting-only Free account) keeps Book', async () => {
    const d = fakes({ ent: ent('bookings'), pending: copy({ bookingUrl: '/book' }) });
    expect(await stripLinksForPlan('u1', d)).toEqual({ outcome: 'nothing-to-strip', slug: 'fresh-cuts' });
    expect(d.publish).not.toHaveBeenCalled();
  });

  it('a booking link that is not ours (Booksy) is never touched', async () => {
    const d = fakes({ pending: copy({ bookingUrl: 'https://booksy.com/x' }) });
    expect((await stripLinksForPlan('u1', d)).outcome).toBe('nothing-to-strip');
    expect(d.publish).not.toHaveBeenCalled();
  });

  it('the plan still covers both (Store): nothing is read or deployed', async () => {
    const d = fakes({ ent: ent('store') });
    expect((await stripLinksForPlan('u1', d)).outcome).toBe('covered');
    expect(d.readPending).not.toHaveBeenCalled();
    expect(d.publish).not.toHaveBeenCalled();
  });

  it('a taken-down, removed or never-published site is never redeployed (a forced publish would bring it back online)', async () => {
    for (const s of [site({ taken_down_at: '2026-11-01T00:00:00Z' }), site({ removed_at: '2026-11-01T00:00:00Z' }), site({ published_at: null })]) {
      const d = fakes({ site: s });
      expect((await stripLinksForPlan('u1', d)).outcome).toBe('not-live');
      expect(d.entitlementOf).not.toHaveBeenCalled();
      expect(d.publish).not.toHaveBeenCalled();
    }
  });

  it('no web site, or a slug an App Store purchase holds: nothing happens', async () => {
    const none = fakes({ site: null });
    expect((await stripLinksForPlan('u1', none)).outcome).toBe('no-site');
    const ios = fakes({ ios: true });
    expect((await stripLinksForPlan('u1', ios)).outcome).toBe('ios-owned');
    expect(ios.entitlementOf).not.toHaveBeenCalled();
    expect(ios.publish).not.toHaveBeenCalled();
  });

  it('no entitled plan: left to the lapse cron (it takes the site down), nothing deployed', async () => {
    for (const e of [null, ent('website', { status: 'canceled' }), ent('website', { status: 'invalid_price' })]) {
      const d = fakes({ ent: e });
      expect((await stripLinksForPlan('u1', d)).outcome).toBe('not-entitled');
      expect(d.publish).not.toHaveBeenCalled();
    }
  });

  it('a failed deploy leaves the stored copy untouched (the links stay as the retry signal) and is logged', async () => {
    const d = fakes({ publishOk: false });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await stripLinksForPlan('u1', d);
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
    expect(r).toEqual({ outcome: 'deploy-failed', slug: 'fresh-cuts', links: ['bookingUrl', 'shopUrl'], reason: 'deploy-failed vercel 500' });
    expect(d.stripStored).not.toHaveBeenCalled();
  });

  it('a stored-copy strip that keeps losing the race after a good deploy is logged, not thrown', async () => {
    const d = fakes({ stripErr: new Error('the stored copy kept changing; strip not applied') });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const r = await stripLinksForPlan('u1', d);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore(); log.mockRestore();
    expect(r).toMatchObject({ outcome: 'stripped', storedStripped: false });
  });

  it('no stored copy: nothing deployed', async () => {
    const d = fakes({ pending: null });
    expect((await stripLinksForPlan('u1', d)).outcome).toBe('no-copy');
    expect(d.publish).not.toHaveBeenCalled();
  });
});

describe('restoreWithoutLapsedLinks (the lapse restore publish)', () => {
  const restoreDeps = (o: Parameters<typeof fakes>[0] = {}) => {
    const d = fakes(o);
    const publishPlain = vi.fn(async (slug: string) => ({ ok: true as const, siteId: slug }));
    return { ...d, publishPlain };
  };
  const down = site({ taken_down_at: '2026-11-01T00:00:00Z' });

  it('paid again on a lower plan: restored without the links it no longer covers, then the stored copy is stripped', async () => {
    const d = restoreDeps();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const o = await restoreWithoutLapsedLinks(down, d);
    log.mockRestore();
    expect(o.ok).toBe(true);
    expect(d.publishPlain).not.toHaveBeenCalled();
    expect((d.publish as any).mock.calls[0][1]).toMatchObject({ force: true, pending: { siteData: { shopName: 'Fresh Cuts' } } });
    expect(d.stripStored).toHaveBeenCalledWith('fresh-cuts', 'com.ibrahim1774.aibarber.hosting.monthly');
  });

  it('nothing to strip, a plan covering both, or no plan read: exactly the old forced publish', async () => {
    for (const o of [{ pending: copy({ shopName: 'x' }) }, { ent: ent('store') }, { ent: null }, { pending: null }]) {
      const d = restoreDeps(o);
      await restoreWithoutLapsedLinks(down, d);
      expect(d.publishPlain).toHaveBeenCalledWith('fresh-cuts');
      expect(d.publish).not.toHaveBeenCalled();
      expect(d.stripStored).not.toHaveBeenCalled();
    }
  });

  it('a failed restore deploy is returned as is and the stored copy keeps its links', async () => {
    const d = restoreDeps({ publishOk: false });
    const o = await restoreWithoutLapsedLinks(down, d);
    expect(o.ok).toBe(false);
    expect(d.stripStored).not.toHaveBeenCalled();
  });
});

describe('sweepWebApp restore pass with restorePublish (switch on) and without (off)', () => {
  const baseDeps = async () => {
    const { sweepWebApp } = await import('../../lib/webApp/lapse.js');
    const down = site({ taken_down_at: '2026-11-01T00:00:00Z' });
    const deps: any = {
      takedownCandidates: vi.fn(async () => []), restoreCandidates: vi.fn(async () => [down]),
      iosOwnsSlug: vi.fn(async () => false), hasEntitledRow: vi.fn(async () => true),
      subscriptionStatus: vi.fn(), customerHasActive: vi.fn(), stampChecked: vi.fn(async () => {}),
      markTakenDown: vi.fn(), clearTakenDown: vi.fn(async () => {}), deployOffline: vi.fn(),
      publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug })), now: () => 0,
    };
    return { sweepWebApp, deps, down };
  };
  it('on: the restore goes through restorePublish (never the plain publish) and the site is restored', async () => {
    const { sweepWebApp, deps, down } = await baseDeps();
    deps.restorePublish = vi.fn(async (r: WebSiteRow) => ({ ok: true, siteId: r.slug }));
    const out = await sweepWebApp(deps);
    expect(deps.restorePublish).toHaveBeenCalledWith(down);
    expect(deps.publish).not.toHaveBeenCalled();
    expect(out.restored).toEqual(['fresh-cuts']);
  });
  it('on: a failed restorePublish keeps the flag (restoreFailed), as a failed publish always did', async () => {
    const { sweepWebApp, deps } = await baseDeps();
    deps.restorePublish = vi.fn(async (r: WebSiteRow) => ({ ok: false, siteId: r.slug, reason: 'deploy-failed' }));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await sweepWebApp(deps);
    err.mockRestore();
    expect(out.restoreFailed).toEqual(['fresh-cuts']);
    expect(deps.clearTakenDown).not.toHaveBeenCalled();
  });
  it('on: a restorePublish that throws (a plan or stored-copy read failed) keeps the flag (restoreFailed)', async () => {
    const { sweepWebApp, deps } = await baseDeps();
    deps.restorePublish = vi.fn(async () => { throw new Error('db down'); });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await sweepWebApp(deps);
    err.mockRestore();
    expect(out.restoreFailed).toEqual(['fresh-cuts']);
    expect(out.restored).toEqual([]);
    expect(deps.clearTakenDown).not.toHaveBeenCalled();
    expect(deps.publish).not.toHaveBeenCalled();
  });
  it('off (no restorePublish): publish(slug, { force: true }) exactly as before', async () => {
    const { sweepWebApp, deps } = await baseDeps();
    await sweepWebApp(deps);
    expect(deps.publish).toHaveBeenCalledWith('fresh-cuts', { force: true });
  });
});

describe('liveWebSweepDeps wiring', () => {
  it('restorePublish exists only with WEB_DOWNGRADE_STRIP_LINKS=1 (off: the restore is exactly the old publish)', async () => {
    const { liveWebSweepDeps } = await import('../../lib/webApp/lapse.js');
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    try {
      vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '');
      expect('restorePublish' in (await liveWebSweepDeps())).toBe(false);
      vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', 'true');
      expect('restorePublish' in (await liveWebSweepDeps())).toBe(false);
      vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '1');
      expect(typeof (await liveWebSweepDeps()).restorePublish).toBe('function');
    } finally { vi.unstubAllEnvs(); }
  });
});

describe('sweepDowngradedLinks (H99: the lapse cron backstop)', () => {
  const sweepDeps = async (o: { users: string[]; perUser?: Record<string, Parameters<typeof fakes>[0] | Error>; now?: number }) => {
    const { sweepDowngradedLinks } = await import('../../lib/webApp/downgradeLinks.js');
    const base = fakes();
    const pick = (uid: string) => o.perUser?.[uid];
    const deps = {
      ...base,
      siteOf: vi.fn(async (uid: string) => { const p = pick(uid); if (p instanceof Error) throw p; return p?.site === undefined ? site({ slug: `site-${uid}`, user_id: uid }) : p.site; }),
      entitlementOf: vi.fn(async (uid: string) => { const p = pick(uid); return p instanceof Error || p?.ent === undefined ? ent('website') : p.ent; }),
      readPending: vi.fn(async (slug: string) => { const p = pick(slug.replace('site-', '')); return p instanceof Error || p?.pending === undefined ? copy(WITH_LINKS) : p.pending; }),
      publish: vi.fn(async (slug: string) => { const p = pick(slug.replace('site-', '')); return !(p instanceof Error) && p?.publishOk === false ? { ok: false as const, siteId: slug, reason: 'deploy-failed' as const } : { ok: true as const, siteId: slug }; }),
      recentUsers: vi.fn(async () => o.users),
      now: () => o.now ?? 0,
    };
    return { run: (opts?: { maxDeploys?: number }) => sweepDowngradedLinks(deps, opts), deps };
  };
  const quiet = () => { const l = vi.spyOn(console, 'log').mockImplementation(() => {}); const e = vi.spyOn(console, 'error').mockImplementation(() => {}); return () => { l.mockRestore(); e.mockRestore(); }; };

  it('asks for accounts whose plan changed in the last day, and redeploys one that still shows uncovered links', async () => {
    const { run, deps } = await sweepDeps({ users: ['u1'], now: Date.parse('2026-12-02T12:00:00Z') });
    const restore = quiet();
    const out = await run();
    restore();
    expect(deps.recentUsers).toHaveBeenCalledWith('2026-12-01T12:00:00.000Z', LINK_STRIP_MAX_USERS);
    expect(LINK_STRIP_MAX_USERS).toBe(1000);
    expect(out).toEqual({ checked: 1, stripped: ['site-u1'], failed: [], lookupErrors: 0, deferred: 0 });
  });

  it('nothing left to strip (the webhook already did it) or a Store plan: checked, nothing deployed', async () => {
    const { run, deps } = await sweepDeps({ users: ['u1', 'u2'], perUser: { u1: { pending: copy({ shopName: 'x' }) }, u2: { ent: ent('store') } } });
    const out = await run();
    expect(out).toEqual({ checked: 2, stripped: [], failed: [], lookupErrors: 0, deferred: 0 });
    expect(deps.publish).not.toHaveBeenCalled();
  });

  it('at most one redeploy attempt per run; the rest wait (their stored copy still shows the links)', async () => {
    const { run, deps } = await sweepDeps({ users: ['u1', 'u2', 'u3'] });
    const restore = quiet();
    const out = await run();
    restore();
    expect(deps.publish).toHaveBeenCalledTimes(1);
    expect(out.checked).toBe(1); expect(out.deferred).toBe(2);
  });

  it('a site whose deploy keeps failing does not starve the others: the starting account rotates every run', async () => {
    const restore = quiet();
    const a = await sweepDeps({ users: ['u1', 'u2'], perUser: { u1: { publishOk: false } }, now: 0 });
    const first = await a.run();
    const b = await sweepDeps({ users: ['u1', 'u2'], perUser: { u1: { publishOk: false } }, now: 10 * 60 * 1000 });
    const second = await b.run();
    restore();
    expect(first.failed).toEqual(['site-u1']);
    expect(second.stripped).toEqual(['site-u2']);
  });

  it('a lookup error for one account is counted (no user id in the answer) and the next account is checked', async () => {
    const { run } = await sweepDeps({ users: ['u1', 'u2'], perUser: { u1: new Error('db down'), u2: { pending: copy({}) } } });
    const restore = quiet();
    const out = await run();
    restore();
    expect(out).toEqual({ checked: 2, stripped: [], failed: [], lookupErrors: 1, deferred: 0 });
    expect(JSON.stringify(out)).not.toContain('u1');
  });

  it('a taken-down site is never redeployed by the backstop either', async () => {
    const { run, deps } = await sweepDeps({ users: ['u1'], perUser: { u1: { site: site({ slug: 'site-u1', taken_down_at: '2026-11-01T00:00:00Z' }) } } });
    await run();
    expect(deps.publish).not.toHaveBeenCalled();
  });
});

describe('H7 review round 1: the plan is read once before a deploy that takes minutes', () => {
  const quiet = () => { const s = ['log', 'warn', 'error'].map((m) => vi.spyOn(console, m as 'log').mockImplementation(() => {})); return () => s.forEach((x) => x.mockRestore()); };
  const ok = (slug: string) => ({ ok: true as const, siteId: slug });

  it('the owner switches back to Store and publishes during the strip deploy: the newer copy goes live as stored (with Book and Shop), the stored copy is left alone', async () => {
    const d = fakes();
    const ownerCopy = copy({ shopName: 'Fresh Cuts v2', bookingUrl: '/book', shopUrl: '/shop' });
    let deployedLast: PendingSite | null = null;
    // publishSite: deploys `pending`, then finds the owner's newer stored copy and redeploys it through `transform`.
    d.publish = vi.fn(async (slug: string, opts: any) => { deployedLast = opts.pending; deployedLast = opts.transform(ownerCopy); return ok(slug); });
    (d.entitlementOf as any).mockResolvedValueOnce(ent('website')).mockResolvedValue(ent('store'));
    const restore = quiet();
    const r = await stripLinksForPlan('u1', d);
    restore();
    expect(deployedLast!.siteData).toEqual({ shopName: 'Fresh Cuts v2', bookingUrl: '/book', shopUrl: '/shop' });
    expect(d.stripStored).not.toHaveBeenCalled();
    // Round 2: changed on purpose (was 'stripped'): the live site is the owner's newer copy, not a stripped one.
    expect(r).toEqual({ outcome: 'superseded', slug: 'fresh-cuts', links: ['bookingUrl', 'shopUrl'] });
  });

  it('the plan goes back up to Store during the deploy (no newer copy): the stored copy is not stripped and the links go back on the live site', async () => {
    const d = fakes();
    (d.entitlementOf as any).mockResolvedValueOnce(ent('website')).mockResolvedValue(ent('store'));
    const restore = quiet();
    const r = await stripLinksForPlan('u1', d);
    restore();
    expect(r).toEqual({ outcome: 'plan-changed', slug: 'fresh-cuts', links: ['bookingUrl', 'shopUrl'] });
    expect(d.stripStored).not.toHaveBeenCalled();
    expect(d.publish).toHaveBeenCalledTimes(2);
    const second = (d.publish as any).mock.calls[1][1];
    expect(second).toMatchObject({ force: true, pending: { siteData: WITH_LINKS } });
    expect(second.transform(copy({ shopUrl: '/shop' })).siteData).toEqual({ shopUrl: '/shop' });
  });

  it('the plan goes up to Bookings during the deploy: Book goes back, Shop stays off', async () => {
    const d = fakes();
    (d.entitlementOf as any).mockResolvedValueOnce(ent('website')).mockResolvedValue(ent('bookings'));
    const restore = quiet();
    const r = await stripLinksForPlan('u1', d);
    restore();
    expect(r.outcome).toBe('plan-changed');
    expect((d.publish as any).mock.calls[1][1].pending.siteData).toEqual({ shopName: 'Fresh Cuts', bookingUrl: '/book' });
    expect(d.stripStored).not.toHaveBeenCalled();
  });

  it('the redeploy for the new plan fails, throws or finds no stored copy: still plan-changed, nothing thrown, the stored copy keeps its links', async () => {
    for (const second of ['fail', 'throw', 'no-copy'] as const) {
      const d = fakes();
      (d.entitlementOf as any).mockResolvedValueOnce(ent('website')).mockResolvedValue(ent('store'));
      if (second === 'no-copy') (d.readPending as any).mockResolvedValueOnce(copy(WITH_LINKS)).mockResolvedValue(null);
      else (d.publish as any).mockResolvedValueOnce(ok('fresh-cuts')).mockImplementation(async (slug: string) => {
        if (second === 'throw') throw new Error('vercel down');
        return { ok: false as const, siteId: slug, reason: 'deploy-failed' as const, error: 'vercel 500' };
      });
      const restore = quiet();
      const r = await stripLinksForPlan('u1', d);
      restore();
      expect(r).toEqual({ outcome: 'plan-changed', slug: 'fresh-cuts', links: ['bookingUrl', 'shopUrl'] });
      expect(d.stripStored).not.toHaveBeenCalled();
    }
  });

  it('restore: a plan that went up during the restore deploy keeps the restore good (its first deploy was good)', async () => {
    const d = { ...fakes(), publishPlain: vi.fn(async (slug: string) => ok(slug)) };
    (d.entitlementOf as any).mockResolvedValueOnce(ent('website')).mockResolvedValue(ent('store'));
    (d.publish as any).mockResolvedValueOnce(ok('fresh-cuts')).mockRejectedValue(new Error('vercel down'));
    const restore = quiet();
    const o = await restoreWithoutLapsedLinks(site({ taken_down_at: '2026-11-01T00:00:00Z' }), d);
    restore();
    expect(o.ok).toBe(true);
    expect(d.stripStored).not.toHaveBeenCalled();
  });

  it('the plan read after the deploy fails: the stored copy keeps its links (the next check decides again)', async () => {
    const d = fakes();
    (d.entitlementOf as any).mockResolvedValueOnce(ent('website')).mockRejectedValue(new Error('db down'));
    const restore = quiet();
    const r = await stripLinksForPlan('u1', d);
    restore();
    expect(r).toMatchObject({ outcome: 'stripped', storedStripped: false });
    expect(d.publish).toHaveBeenCalledTimes(1);
    expect(d.stripStored).not.toHaveBeenCalled();
  });

  it('the plan is unchanged after the deploy: the stored copy is stripped as before', async () => {
    const d = fakes();
    const restore = quiet();
    await stripLinksForPlan('u1', d);
    restore();
    expect(d.entitlementOf).toHaveBeenCalledTimes(2);
    expect(d.stripStored).toHaveBeenCalledWith('fresh-cuts', 'com.ibrahim1774.aibarber.hosting.monthly');
  });

  it('restore: a plan read that fails after a good deploy keeps the restore good, without stripping the stored copy', async () => {
    const d = { ...fakes(), publishPlain: vi.fn(async (slug: string) => ok(slug)) };
    (d.entitlementOf as any).mockResolvedValueOnce(ent('website')).mockRejectedValue(new Error('db down'));
    const restore = quiet();
    const o = await restoreWithoutLapsedLinks(site({ taken_down_at: '2026-11-01T00:00:00Z' }), d);
    restore();
    expect(o.ok).toBe(true);
    expect(d.stripStored).not.toHaveBeenCalled();
  });
});

describe('H7 review round 1: a second, lower plan never removes links the other plan covers', () => {
  it('bestEntitledRow: the highest entitled tier wins over a newer lower one; ended rows never count', () => {
    const store = ent('store', { stripe_subscription_id: 'sub_A' });
    const website = ent('website', { stripe_subscription_id: 'sub_B' });
    expect(bestEntitledRow([website, store])).toBe(store);
    expect(bestEntitledRow([website, ent('store', { status: 'canceled' })])).toBe(website);
    expect(bestEntitledRow([ent('store', { status: 'invalid_price' })])).toBeNull();
    expect(bestEntitledRow([])).toBeNull();
    const a = ent('bookings', { stripe_subscription_id: 'new' });
    expect(bestEntitledRow([a, ent('bookings', { stripe_subscription_id: 'old' })])).toBe(a);
  });
});

describe('H99 review round 1: the backstop stops starting checks after its time budget', () => {
  it('a plan-changed check counts as the run\'s one deploy', async () => {
    const { sweepDowngradedLinks } = await import('../../lib/webApp/downgradeLinks.js');
    const base = fakes();
    let reads = 0;
    // Each account: Website before its deploy, Store after it (a plan that went up during the deploy).
    (base.entitlementOf as any).mockImplementation(async () => (reads++ % 2 === 0 ? ent('website') : ent('store')));
    const deps = { ...base, recentUsers: vi.fn(async () => ['u1', 'u2']), now: () => 0 };
    const s = ['log', 'warn', 'error'].map((m) => vi.spyOn(console, m as 'log').mockImplementation(() => {}));
    const out = await sweepDowngradedLinks(deps);
    s.forEach((x) => x.mockRestore());
    expect(out).toEqual({ checked: 1, stripped: [], failed: [], lookupErrors: 0, deferred: 1 });
  });

  it('checks stop once the budget is spent; the rest are deferred', async () => {
    const { sweepDowngradedLinks } = await import('../../lib/webApp/downgradeLinks.js');
    let t = 0;
    const deps = {
      ...fakes({ pending: copy({ shopName: 'x' }) }),
      recentUsers: vi.fn(async () => ['u1', 'u2', 'u3', 'u4']),
      now: () => { const v = t; t += 20_000; return v; },
    };
    const out = await sweepDowngradedLinks(deps, { budgetMs: 45_000 });
    expect(out.checked).toBe(2);
    expect(out.deferred).toBe(2);
  });
});

describe('H7 review round 2: a newer stored copy that went live during the strip deploy is not reported as stripped', () => {
  const ownerPublishesDuringDeploy = (d: LinkStripDeps) => {
    const ownerCopy = copy({ shopName: 'Fresh Cuts v2', bookingUrl: '/book', shopUrl: '/shop' });
    d.publish = vi.fn(async (slug: string, opts: any) => { opts.transform(ownerCopy); return { ok: true as const, siteId: slug }; });
  };
  const capture = () => {
    const s = (['log', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    return { text: () => s.flatMap((x) => x.mock.calls.map((c) => c.map(String).join(' '))).join('\n'), restore: () => s.forEach((x) => x.mockRestore()) };
  };

  it('strip: no "redeployed without" line; the log says the newer copy went live as stored', async () => {
    const d = fakes();
    ownerPublishesDuringDeploy(d);
    const c = capture();
    const r = await stripLinksForPlan('u1', d);
    const text = c.text(); c.restore();
    expect(r.outcome).toBe('superseded');
    expect(text).not.toContain('redeployed without');
    expect(text).toContain('went live as stored');
    expect(d.entitlementOf).toHaveBeenCalledTimes(1);
  });

  it('backstop: the slug is not listed under stripped, and it still counts as the run\'s one deploy', async () => {
    const { sweepDowngradedLinks } = await import('../../lib/webApp/downgradeLinks.js');
    const base = fakes();
    ownerPublishesDuringDeploy(base);
    const deps = { ...base, recentUsers: vi.fn(async () => ['u1', 'u2']), now: () => 0 };
    const c = capture();
    const out = await sweepDowngradedLinks(deps);
    c.restore();
    expect(out).toEqual({ checked: 1, stripped: [], failed: [], lookupErrors: 0, deferred: 1 });
  });

  it('restore: a good restore still, but no "restored ... without" line when the newer copy went live', async () => {
    const d = { ...fakes(), publishPlain: vi.fn(async (slug: string) => ({ ok: true as const, siteId: slug })) };
    ownerPublishesDuringDeploy(d);
    const c = capture();
    const o = await restoreWithoutLapsedLinks(site({ taken_down_at: '2026-11-01T00:00:00Z' }), d);
    const text = c.text(); c.restore();
    expect(o.ok).toBe(true);
    expect(text).not.toMatch(/restored on .* without/);
    expect(text).toContain('went live as stored');
    expect(d.stripStored).not.toHaveBeenCalled();
  });
});
