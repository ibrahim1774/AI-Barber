// H7 (WEB_DOWNGRADE_STRIP_LINKS): a web plan that no longer covers Bookings or Store redeploys the online site without the Book / Shop
// links, decided from state (the plan an owner publish uses + the stored copy), deploy first and strip the stored copy only after.
import { describe, it, expect, vi } from 'vitest';
import { restoreWithoutLapsedLinks, stripLinksForPlan, type LinkStripDeps } from '../../lib/webApp/downgradeLinks.js';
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
    // A newer copy landing during the deploy gets the same strip.
    expect(opts.transform(copy({ shopName: 'New', bookingUrl: '/book', shopUrl: '/shop' })).siteData).toEqual({ shopName: 'New' });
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
