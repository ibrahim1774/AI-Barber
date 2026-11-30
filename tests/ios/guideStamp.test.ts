import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  buildImageUrlMap,
  toPendingSiteData,
  runIosPublish,
  runIosSiteLookup,
  type PublishDeps,
} from '../../lib/ios/publishFlow.js';
import { VerifyFailure, makeVerifier, type VerifiedTx } from '../../lib/ios/appleVerify.js';
import { makeIsTaken, vercelProjectExists } from '../../lib/ios/slug.js';
import type { PurchaseRow, PurchasesRepo } from '../../lib/ios/purchases.js';
import type { PendingSite, PublishOutcome } from '../../lib/publishSite.js';
import type { WebsiteData } from '../../types.js';
import { fnv1a } from '../../lib/render/guides.js';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const NOW = 1_800_000_000_000;
const OTID = 'o-999'; // deliberately different from the transactionId the app sends
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
/** What a publish over a copy with no version writes and returns. */
const OWNER_V1 = { version: 1, editedBy: 'owner', editedAt: new Date(NOW).toISOString() };

function site(over: Partial<WebsiteData> = {}): WebsiteData {
  return {
    shopName: 'Fresh Cuts',
    area: 'Brooklyn',
    phone: '555-0100',
    hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
    about: { heading: 'A', description: ['d'], imageUrl: '' },
    services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: 'https://img.example/svc.jpg' } as any],
    gallery: ['https://img.example/g0.jpg', '', 'http://img.example/g2.jpg'],
    craftImages: ['https://img.example/c0.jpg'],
    staff: [{ name: 'Sam', photo: 'https://img.example/s0.jpg' }, { name: 'Lee', photo: '' }],
    // Renderable (the publish dry-renders before storing, e2e I3).
    contact: { address: '1 Main St', email: 'a@b.co' },
    ...over,
  } as WebsiteData;
}

function tx(over: Partial<VerifiedTx> = {}): VerifiedTx {
  return {
    originalTransactionId: OTID,
    transactionId: 't-123',
    productId: 'com.ibrahim1774.aibarber.hosting.monthly',
    environment: 'Production',
    expiresAt: NOW + 86_400_000,
    revoked: false,
    ...over,
  };
}

function row(over: Partial<PurchaseRow> = {}): PurchaseRow {
  return {
    original_transaction_id: OTID, product_id: 'com.ibrahim1774.aibarber.hosting.monthly', environment: 'Production',
    site_slug: null, user_id: null, expires_at: null, revoked_at: null, last_notification: null, published_at: null,
    taken_down_at: null, lapse_checked_at: null,
    ...over,
  };
}

interface FakeOpts {
  verified?: VerifiedTx | VerifyFailure | Error;
  existing?: PurchaseRow | null;
  taken?: string[];
  outcome?: (slug: string) => PublishOutcome;
  /** Simulates a concurrent request winning the bind with this slug. */
  bindLoses?: string | null;
  pending?: Record<string, PendingSite>;
}

function fakes(o: FakeOpts = {}) {
  const rows = new Map<string, PurchaseRow>();
  if (o.existing) rows.set(o.existing.original_transaction_id, { ...o.existing });
  const pending = new Map<string, PendingSite>(Object.entries(o.pending || {}));

  const repo: PurchasesRepo = {
    get: vi.fn(async (otid: string) => (rows.has(otid) ? { ...rows.get(otid)! } : null)),
    upsertVerified: vi.fn(async (t: VerifiedTx) => {
      const prev = rows.get(t.originalTransactionId) || row({ original_transaction_id: t.originalTransactionId });
      const next = { ...prev, product_id: t.productId, environment: t.environment };
      rows.set(t.originalTransactionId, next);
      return { ...next };
    }),
    bindSlug: vi.fn(async (otid: string, slug: string) => {
      const r = rows.get(otid)!;
      if (o.bindLoses !== undefined) {
        if (o.bindLoses) r.site_slug = o.bindLoses;
        return false;
      }
      if (r.site_slug) return false;
      r.site_slug = slug;
      return true;
    }),
    slugTaken: vi.fn(async () => false),
    markPublished: vi.fn(async (otid: string) => { rows.get(otid)!.published_at = new Date(NOW).toISOString(); }),
    setUserIfUnlinked: vi.fn(async (otid: string, userId: string) => { const r = rows.get(otid); if (!r || r.user_id) return false; r.user_id = userId; return true; }),
    applyNotification: vi.fn(async () => {}),
    unpublishedBound: vi.fn(async () => []),
    takedownCandidates: vi.fn(async () => []),
    restoreCandidates: vi.fn(async () => []),
    markTakenDown: vi.fn(async (otid: string, at: number) => { rows.get(otid)!.taken_down_at = new Date(at).toISOString(); }),
    clearTakenDown: vi.fn(async (otid: string) => { rows.get(otid)!.taken_down_at = null; }),
    markRemoved: vi.fn(async (otid: string, at: number) => { const r = rows.get(otid)!; if (!r.removed_at) r.removed_at = new Date(at).toISOString(); }),
    clearRemoved: vi.fn(async (otid: string, at: string) => { const r = rows.get(otid)!; if (r.removed_at === at) r.removed_at = null; }),
    markLapseChecked: vi.fn(async () => {}),
    findBySlug: vi.fn(async (slug: string) => [...rows.values()].find((r) => r.site_slug === slug) ?? null),
  };

  const deps: PublishDeps = {
    verify: vi.fn(async () => {
      const v = o.verified ?? tx();
      if (v instanceof Error) throw v;
      return v;
    }),
    repo,
    isTaken: vi.fn(async (s: string) => (o.taken || []).includes(s)),
    writePending: vi.fn(async (slug: string, p: PendingSite) => { pending.set(slug, p); }),
    publish: vi.fn(async (slug: string) =>
      o.outcome ? o.outcome(slug) : { ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }),
    readPending: vi.fn(async (slug: string) => pending.get(slug) ?? null),
    userOf: vi.fn(async (t: string) => (t === 'tok-user' ? { id: USER } : null)),
    now: () => NOW,
  };
  return { deps, repo, rows, pending };
}

const input = (over: Record<string, unknown> = {}) => ({ transactionId: 't-123', siteData: site(), ...over }) as any;

// Guide SEO stamp (plan 2026-11-29, section D / I6): written only by the owner publish flows, only while GUIDE_SEO_PAGES=1.
const prevEnv = process.env.GUIDE_SEO_PAGES;
afterEach(() => { if (prevEnv === undefined) delete process.env.GUIDE_SEO_PAGES; else process.env.GUIDE_SEO_PAGES = prevEnv; });

describe('runIosPublish and the seoGuides stamp', () => {
  it('with GUIDE_SEO_PAGES unset the stored copy carries no stamp (even when the app sent one)', async () => {
    delete process.env.GUIDE_SEO_PAGES;
    const { deps, pending } = fakes();
    expect((await runIosPublish(input({ siteData: { ...site(), seoGuides: { v: 1, seed: 5 } } as any }), deps)).status).toBe(200);
    expect('seoGuides' in pending.get('fresh-cuts')!.siteData).toBe(false);
  });
  it('with GUIDE_SEO_PAGES=1 the stored copy is stamped with seed = fnv1a(slug)', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const { deps, pending } = fakes();
    expect((await runIosPublish(input(), deps)).status).toBe(200);
    expect((pending.get('fresh-cuts')!.siteData as any).seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts') });
  });
  it('the seed is the same on every publish, and a client-sent seed is ignored; the owner\'s areas / hidden / off are kept (cleaned)', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const { deps, pending } = fakes();
    await runIosPublish(input(), deps);
    const first = (pending.get('fresh-cuts')!.siteData as any).seoGuides;
    const again = fakes({ existing: row({ site_slug: 'fresh-cuts', published_at: new Date(NOW).toISOString() }), pending: { 'fresh-cuts': pending.get('fresh-cuts')! } });
    await runIosPublish(input({ siteData: { ...site(), seoGuides: { v: 1, seed: 12345, areas: ['Park Slope', 'Zone 5'], hidden: ['new-barber', 'nope'], off: true } } as any }), again.deps);
    const next = (again.pending.get('fresh-cuts')!.siteData as any).seoGuides;
    expect(next.seed).toBe(first.seed);
    expect(next).toEqual({ v: 1, seed: first.seed, areas: ['Park Slope'], hidden: ['new-barber'], off: true });
  });
  it('switching it off removes the stamp at the owner\'s next publish', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const a = fakes();
    await runIosPublish(input(), a.deps);
    expect((a.pending.get('fresh-cuts')!.siteData as any).seoGuides).toBeDefined();
    delete process.env.GUIDE_SEO_PAGES;
    const b = fakes({ existing: row({ site_slug: 'fresh-cuts', published_at: new Date(NOW).toISOString() }), pending: { 'fresh-cuts': a.pending.get('fresh-cuts')! } });
    await runIosPublish(input({ siteData: { ...site(), ...(a.pending.get('fresh-cuts')!.siteData as any) } as any }), b.deps);
    expect('seoGuides' in b.pending.get('fresh-cuts')!.siteData).toBe(false);
  });
  it('a publish from an app that does not send the field keeps what is stored (an admin\'s off), seed unchanged', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const stored = { ...site(), seoGuides: { v: 1, seed: fnv1a('fresh-cuts'), off: true, hidden: ['new-barber'] } } as any;
    const { deps, pending } = fakes({ existing: row({ site_slug: 'fresh-cuts', published_at: new Date(NOW).toISOString() }), pending: { 'fresh-cuts': { siteId: 'fresh-cuts', siteData: stored, imageUrlMap: {}, timestamp: 1, version: 3, editedBy: 'owner' } as any } });
    await runIosPublish(input({ siteData: site() }), deps);
    expect((pending.get('fresh-cuts')!.siteData as any).seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts'), off: true, hidden: ['new-barber'] });
  });
  it('the stamped copy is dry-rendered with the REAL slug seed (after the plain pre-check) when the switch is on, and only the plain one when it is off', async () => {
    const seen: unknown[] = [];
    process.env.GUIDE_SEO_PAGES = '1';
    const a = fakes(); (a.deps as any).render = (p: any) => { seen.push(p.siteData.seoGuides); return []; };
    await runIosPublish(input(), a.deps);
    delete process.env.GUIDE_SEO_PAGES;
    const b = fakes(); (b.deps as any).render = (p: any) => { seen.push(p.siteData.seoGuides); return []; };
    await runIosPublish(input({ siteData: { ...site(), seoGuides: { v: 1, seed: 5 } } as any }), b.deps);
    expect(seen).toEqual([undefined, { v: 1, seed: fnv1a('fresh-cuts') }, { v: 1, seed: 5 }]); // the last one is the plain pre-check of a copy the client stamped: it is never stored
  });
  it('a site that opts in through the stamp gets its guide text cleaned like a search-pages site (invalid guides.* copy is dropped), without the search-pages mark', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const { deps, pending } = fakes();
    await runIosPublish(input({ siteData: site({ copy: { 'guides.new-barber.intro': 'Fine words here.', 'guides.new-barber.tip': 'x'.repeat(900) } } as any) }), deps);
    const copy = (pending.get('fresh-cuts')!.siteData as any).copy;
    expect(copy['guides.new-barber.intro']).toBe('Fine words here.');
    expect(copy['guides.new-barber.tip']).toBeUndefined();
  });
  it('with the switch off a site without the mark is not cleaned (nothing changes for it)', async () => {
    delete process.env.GUIDE_SEO_PAGES;
    const { deps, pending } = fakes();
    await runIosPublish(input({ siteData: site({ copy: { 'guides.new-barber.tip': 'x'.repeat(900) } } as any) }), deps);
    expect((pending.get('fresh-cuts')!.siteData as any).copy['guides.new-barber.tip']).toHaveLength(900);
  });
});

describe('the switch is read in the two owner publish flows only', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') || p.endsWith('.tsx') ? [p] : []; });
  it('GUIDE_SEO_PAGES appears in lib/ios/publishFlow.ts and lib/webApp/publishFlow.ts and nowhere else in the server code (never in lib/render)', () => {
    const root = join(__dirname, '../..');
    const hits = ['lib', 'api', 'services', 'components', 'hooks'].flatMap((d) => { try { return walk(join(root, d)); } catch { return []; } }).filter((f) => readFileSync(f, 'utf8').includes('GUIDE_SEO_PAGES')).map((f) => f.slice(root.length + 1)).sort();
    expect(hits).toEqual(['lib/ios/publishFlow.ts', 'lib/webApp/publishFlow.ts']);
    expect(readFileSync(join(root, 'lib/render/guidePages.ts'), 'utf8')).not.toMatch(/process\.env/);
    for (const f of walk(join(root, 'lib/render'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/process\.env/);
  });
});
