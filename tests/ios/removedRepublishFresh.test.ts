// H123 (REMOVED_REPUBLISH_FRESH): with SAFE_TAKE_OFFLINE=1 an Apple take offline keeps the stored copy and the slug stays bound to the
// purchase. A new site built on the same purchase then publishes onto that slug; when the last write of the kept copy was an admin edit the
// publish was refused 409 site-updated with the OLD copy, which the phone adopts and shows as live while the address shows the offline page.
// With the switch on, a publish of a purchase whose owner removed the site (removed_at) is a first publish of that slug: no admin refusal,
// nothing inherited from the old copy (its guide settings, its live address). The version still counts up and the admin version is still
// carried, so a stale second phone stays refused. Switch off: exactly today's answers.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildImageUrlMap, toPendingSiteData, runIosPublish, type PublishDeps } from '../../lib/ios/publishFlow.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import type { PurchaseRow, PurchasesRepo } from '../../lib/ios/purchases.js';
import type { PendingSite } from '../../lib/publishSite.js';
import type { WebsiteData } from '../../types.js';

const NOW = 1_800_000_000_000;
const OTID = 'o-999';
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const SLUG = 'old-cuts-ab12';
const REMOVED = '2026-11-20T00:00:00.000Z';

function site(over: Partial<WebsiteData> = {}): WebsiteData {
  return {
    shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100',
    hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
    about: { heading: 'A', description: ['d'], imageUrl: '' },
    services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: 'https://img.example/svc.jpg' } as any],
    gallery: ['https://img.example/g0.jpg'], craftImages: ['https://img.example/c0.jpg'], staff: [{ name: 'Sam', photo: 'https://img.example/s0.jpg' }],
    contact: { address: '1 Main St', email: 'a@b.co' },
    ...over,
  } as WebsiteData;
}
const tx = (): VerifiedTx => ({ originalTransactionId: OTID, transactionId: 't-123', productId: 'com.ibrahim1774.aibarber.hosting.monthly', environment: 'Production', expiresAt: NOW + 86_400_000, revoked: false });
const row = (over: Partial<PurchaseRow> = {}): PurchaseRow => ({
  original_transaction_id: OTID, product_id: 'com.ibrahim1774.aibarber.hosting.monthly', environment: 'Production', site_slug: SLUG, user_id: USER,
  expires_at: null, revoked_at: null, last_notification: null, published_at: '2026-10-01T00:00:00.000Z', taken_down_at: REMOVED, lapse_checked_at: null, removed_at: REMOVED, ...over,
});
/** The copy kept by a SAFE_TAKE_OFFLINE take offline: the OLD site, last written by an admin edit. */
const kept = (over: Partial<PendingSite> = {}): PendingSite => {
  const sd = site({ shopName: 'Old Copy', seoGuides: { v: 1, seed: 0, areas: ['Old Town'] } } as any);
  const map = buildImageUrlMap(sd);
  return { siteId: SLUG, siteData: toPendingSiteData(sd, map), imageUrlMap: map, deployedUrl: `https://${SLUG}.vercel.app`, version: 5, editedBy: 'admin', editedAt: '2026-11-01T00:00:00.000Z', adminVersion: 5, ...over } as PendingSite;
};

function fakes(existing: PurchaseRow, stored: PendingSite | null) {
  const rows = new Map<string, PurchaseRow>([[OTID, { ...existing }]]);
  const pending = new Map<string, PendingSite>(stored ? [[SLUG, stored]] : []);
  const repo = {
    get: vi.fn(async (otid: string) => (rows.has(otid) ? { ...rows.get(otid)! } : null)),
    upsertVerified: vi.fn(async (t: VerifiedTx) => ({ ...rows.get(t.originalTransactionId)!, product_id: t.productId })),
    bindSlug: vi.fn(async () => false),
    slugTaken: vi.fn(async () => false),
    markPublished: vi.fn(async () => {}),
    setUserIfUnlinked: vi.fn(async () => false),
    applyNotification: vi.fn(async () => {}),
    unpublishedBound: vi.fn(async () => []), takedownCandidates: vi.fn(async () => []), restoreCandidates: vi.fn(async () => []),
    markTakenDown: vi.fn(async () => {}),
    clearTakenDown: vi.fn(async (otid: string) => { rows.get(otid)!.taken_down_at = null; }),
    markRemoved: vi.fn(async () => {}),
    clearRemoved: vi.fn(async (otid: string, at: string) => { const r = rows.get(otid)!; if (r.removed_at === at) r.removed_at = null; }),
    markLapseChecked: vi.fn(async () => {}),
    findBySlug: vi.fn(async () => null),
  } as unknown as PurchasesRepo;
  const deps: PublishDeps = {
    verify: vi.fn(async () => tx()),
    repo,
    isTaken: vi.fn(async () => false),
    writePending: vi.fn(async (slug: string, p: PendingSite) => { pending.set(slug, p); }),
    publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false })),
    readPending: vi.fn(async (slug: string) => pending.get(slug) ?? null),
    userOf: vi.fn(async (t: string) => (t === 'tok-user' ? { id: USER } : null)),
    now: () => NOW,
  };
  return { deps, rows, pending };
}

const publish = (deps: PublishDeps, over: Record<string, unknown> = {}) => runIosPublish({ transactionId: 't-123', siteData: site(), ...over } as any, deps, { authorization: 'Bearer tok-user' });
afterEach(() => vi.unstubAllEnvs());

describe('publish of a purchase whose owner took the site offline, over a kept admin copy', () => {
  for (const guard of ['alert', '1']) {
    for (const [name, over] of [['no baseVersion (a new site record)', {}], ['baseVersion older than the admin edit', { baseVersion: 1 }]] as const) {
      it(`ONE_SITE_GUARD=${guard}, ${name}: off, 409 site-updated with the old copy; on, published as a first publish of the slug`, async () => {
        vi.stubEnv('ONE_SITE_GUARD', guard);
        const off = fakes(row(), kept());
        const r0: any = await publish(off.deps, over);
        expect(r0.status).toBe(409);
        expect(r0.body).toMatchObject({ error: 'site-updated', site: { siteId: SLUG, editedBy: 'admin', deployedUrl: `https://${SLUG}.vercel.app` } });
        expect(r0.body.site.siteData.shopName).toBe('Old Copy');
        expect(off.deps.publish).not.toHaveBeenCalled();

        vi.stubEnv('REMOVED_REPUBLISH_FRESH', '1');
        const on = fakes(row(), kept());
        const r: any = await publish(on.deps, over);
        expect(r.status).toBe(200);
        expect(r.body).toMatchObject({ siteId: SLUG, deployedUrl: `https://${SLUG}.vercel.app`, version: 6, editedBy: 'owner' });
        expect(on.deps.publish).toHaveBeenCalledWith(SLUG, { force: true });
        const w = on.pending.get(SLUG)!;
        expect(w.siteData.shopName).toBe('Fresh Cuts');
        // Nothing inherited from the old copy: no guide settings, no live address. The version counts up and the admin version is carried.
        expect((w.siteData as any).seoGuides?.areas).toBeUndefined();
        expect(w.deployedUrl).toBeUndefined();
        expect(w).toMatchObject({ version: 6, editedBy: 'owner', adminVersion: 5 });
        // The owner's publish lifted the removal, as before.
        expect(on.rows.get(OTID)).toMatchObject({ removed_at: null, taken_down_at: null });
      });
    }
  }

  it('on: a stale second phone is still refused after the new site went live (the admin version is carried)', async () => {
    vi.stubEnv('REMOVED_REPUBLISH_FRESH', '1');
    const { deps, pending } = fakes(row(), kept());
    expect((await publish(deps)).status).toBe(200);
    const stale = fakes(row({ removed_at: null, taken_down_at: null }), pending.get(SLUG)!);
    const r: any = await publish(stale.deps, { baseVersion: 3 });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: 'site-updated', site: { version: 6, editedBy: 'owner' } });
  });

  it('on: a site that was NOT taken offline is refused exactly as before', async () => {
    vi.stubEnv('REMOVED_REPUBLISH_FRESH', '1');
    for (const over of [{}, { baseVersion: 1 }]) {
      const { deps } = fakes(row({ removed_at: null, taken_down_at: null }), kept());
      const r: any = await publish(deps, over);
      expect(r.status).toBe(409);
      expect(r.body.site.siteData.shopName).toBe('Old Copy');
    }
  });

  it('on: over a kept OWNER copy the old guide settings and live address are not carried either; off, they are (today)', async () => {
    const ownerCopy = () => kept({ editedBy: 'owner', adminVersion: undefined } as any);
    const off = fakes(row(), ownerCopy());
    expect((await publish(off.deps)).status).toBe(200);
    expect((off.pending.get(SLUG)!.siteData as any).seoGuides?.areas).toEqual(['Old Town']);
    expect(off.pending.get(SLUG)!.deployedUrl).toBe(`https://${SLUG}.vercel.app`);
    vi.stubEnv('REMOVED_REPUBLISH_FRESH', '1');
    const on = fakes(row(), ownerCopy());
    expect((await publish(on.deps)).status).toBe(200);
    expect((on.pending.get(SLUG)!.siteData as any).seoGuides?.areas).toBeUndefined();
    expect(on.pending.get(SLUG)!.deployedUrl).toBeUndefined();
    expect(on.pending.get(SLUG)!.version).toBe(6);
  });

  it('on: guide settings the new site itself carries are kept', async () => {
    vi.stubEnv('REMOVED_REPUBLISH_FRESH', '1');
    const { deps, pending } = fakes(row(), kept());
    expect((await publish(deps, { siteData: site({ seoGuides: { v: 1, seed: 0, areas: ['New Town'] } } as any) })).status).toBe(200);
    expect((pending.get(SLUG)!.siteData as any).seoGuides?.areas).toEqual(['New Town']);
  });
});
