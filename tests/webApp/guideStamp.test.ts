import { afterEach, describe, it, expect, vi } from 'vitest';
import { runWebPublish, webProductId, type WebPublishDeps, type WebSiteRow } from '../../lib/webApp/publishFlow.js';
import { tierOf } from '../../lib/ios/tiers.js';
import type { EntitlementRow } from '../../lib/webApp/stripeCore.js';
import { renderPendingBundle, type PendingSite, type PublishOutcome } from '../../lib/publishSite.js';
import type { SiteOwnerRow } from '../../lib/siteOwners.js';
import type { WebsiteData } from '../../types.js';
import { fnv1a } from '../../lib/render/guides.js';

const NOW = 1_800_000_000_000;
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const OTHER = '9a9a9a9a-5d4a-4b6f-9e2d-1a2b3c4d5e6f';

const site = (over: Partial<WebsiteData> = {}): WebsiteData => ({
  shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100',
  hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
  about: { heading: 'A', description: ['d'], imageUrl: '' },
  services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: 'https://img.example/svc.jpg' } as any],
  gallery: ['https://img.example/g0.jpg'], craftImages: [], staff: [],
  contact: { address: '1 Main St', email: 'a@b.co' },
  ...over,
} as WebsiteData);

const ent = (over: Partial<EntitlementRow> = {}): EntitlementRow => ({
  stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: USER, site_slug: null, tier: 'website',
  billing_interval: 'month', status: 'active', environment: 'live', current_period_end: null, cancel_at_period_end: false, ...over,
});

function fakes(o: { ent?: EntitlementRow | null; env?: 'live' | 'test'; user?: { id: string; email: string | null } | null; sites?: WebSiteRow[]; owners?: SiteOwnerRow[]; taken?: string[]; pending?: Record<string, PendingSite>; outcome?: PublishOutcome } = {}) {
  const sites = new Map<string, WebSiteRow>((o.sites ?? []).map((s) => [s.slug, { ...s }]));
  const owners = new Map<string, SiteOwnerRow>((o.owners ?? []).map((s) => [s.slug, { ...s }]));
  const pending = new Map<string, PendingSite>(Object.entries(o.pending ?? {}));
  const env = o.env ?? 'live';
  const purchasesWrite = vi.fn(); // stands in for ios_purchases: must never be touched
  const deps: WebPublishDeps & { _sites: typeof sites; _owners: typeof owners; _pending: typeof pending } = {
    environment: env,
    userOf: vi.fn(async () => (o.user === undefined ? { id: USER, email: 'Owner@Example.com' } : o.user)),
    entitlementOf: vi.fn(async () => (o.ent === undefined ? ent({ environment: env }) : o.ent)),
    sites: {
      byUser: vi.fn(async (u, e) => [...sites.values()].find((s) => s.user_id === u && s.environment === e) ?? null),
      get: vi.fn(async (s) => sites.get(s) ?? null),
      insertIfAbsent: vi.fn(async (r) => { if (sites.has(r.slug)) return false; sites.set(r.slug, { ...r, published_at: null, taken_down_at: null, removed_at: null }); return true; }),
      releaseUnpublished: vi.fn(async (s) => { if (!sites.get(s)?.published_at) sites.delete(s); }),
      markPublished: vi.fn(async (s, sub) => { const r = sites.get(s)!; r.published_at = new Date(NOW).toISOString(); r.stripe_subscription_id = sub; }),
    },
    owners: {
      get: vi.fn(async (s) => owners.get(s) ?? null),
      insertIfAbsent: vi.fn(async (r) => { if (owners.has(r.slug)) return false; owners.set(r.slug, r); return true; }),
    },
    isTaken: vi.fn(async (s) => (o.taken ?? []).includes(s)),
    readPending: vi.fn(async (s) => pending.get(s) ?? null),
    writePending: vi.fn(async (s, p) => { pending.set(s, p); }),
    publish: vi.fn(async (slug) => o.outcome ?? { ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app` }),
    render: () => [],
    rememberSlug: vi.fn(async () => {}),
    now: () => NOW,
  } as any;
  deps._sites = sites; deps._owners = owners; deps._pending = pending;
  return { deps, purchasesWrite };
}

const AUTH = 'Bearer tok';
const bound = (over: Partial<WebSiteRow> = {}): WebSiteRow => ({ slug: 'fresh-cuts', stripe_subscription_id: 'sub_1', user_id: USER, environment: 'live', published_at: '2026-10-01T00:00:00Z', taken_down_at: null, removed_at: null, ...over });
const ownerRow = (over: Partial<SiteOwnerRow> = {}): SiteOwnerRow => ({ slug: 'fresh-cuts', user_id: USER, claim_email: null, owner_email: 'owner@example.com', source: 'checkout', checkout_session_id: 'webapp:sub_1', ...over });

// Guide SEO stamp (plan 2026-11-29, section D / I6): written only by the owner publish flow, only while GUIDE_SEO_PAGES=1.
const prevEnv = process.env.GUIDE_SEO_PAGES;
afterEach(() => { if (prevEnv === undefined) delete process.env.GUIDE_SEO_PAGES; else process.env.GUIDE_SEO_PAGES = prevEnv; });
const stored = (deps: any, slug = 'fresh-cuts') => (deps._pending.get(slug) as PendingSite).siteData as any;

describe('runWebPublish and the seoGuides stamp', () => {
  it('with GUIDE_SEO_PAGES unset the stored copy carries no stamp, even when the browser sent one', async () => {
    delete process.env.GUIDE_SEO_PAGES;
    const { deps } = fakes();
    expect((await runWebPublish({ siteData: { ...site(), seoGuides: { v: 1, seed: 5 } } }, deps, { authorization: AUTH })).status).toBe(200);
    expect('seoGuides' in stored(deps)).toBe(false);
  });
  it('with GUIDE_SEO_PAGES=1 the stored copy is stamped with seed = fnv1a(slug)', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const { deps } = fakes();
    expect((await runWebPublish({ siteData: site() }, deps, { authorization: AUTH })).status).toBe(200);
    expect(stored(deps).seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts') });
    expect(stored(deps).source).toBe('web-app');
  });
  it('the seed is the same on every publish, a client seed is ignored, and the owner\'s areas are kept (cleaned)', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const { deps } = fakes();
    await runWebPublish({ siteData: site() }, deps, { authorization: AUTH });
    const first = stored(deps).seoGuides.seed;
    const again = fakes({ sites: [bound()], owners: [ownerRow()], pending: { 'fresh-cuts': deps._pending.get('fresh-cuts') } });
    await runWebPublish({ siteData: { ...site(), seoGuides: { v: 1, seed: 424242, areas: ['Park Slope', 'Zone 5'] } } }, again.deps, { authorization: AUTH });
    expect(stored(again.deps).seoGuides).toEqual({ v: 1, seed: first, areas: ['Park Slope'] });
  });
  it('switching it off removes the stamp at the owner\'s next publish', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const a = fakes();
    await runWebPublish({ siteData: site() }, a.deps, { authorization: AUTH });
    delete process.env.GUIDE_SEO_PAGES;
    const b = fakes({ sites: [bound()], owners: [ownerRow()], pending: { 'fresh-cuts': a.deps._pending.get('fresh-cuts') } });
    await runWebPublish({ siteData: { ...site(), seoGuides: stored(a.deps).seoGuides } }, b.deps, { authorization: AUTH });
    expect('seoGuides' in stored(b.deps)).toBe(false);
  });
  it('a publish from a browser that does not send the field keeps what is stored (an admin\'s off), seed unchanged', async () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const storedCopy = { siteId: 'fresh-cuts', siteData: { ...site(), source: 'web-app', seoGuides: { v: 1, seed: fnv1a('fresh-cuts'), off: true } }, imageUrlMap: {}, timestamp: 1, version: 2, editedBy: 'owner' } as any;
    const { deps } = fakes({ sites: [bound()], owners: [ownerRow()], pending: { 'fresh-cuts': storedCopy } });
    await runWebPublish({ siteData: site() }, deps, { authorization: AUTH });
    expect(stored(deps).seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts'), off: true });
  });
  it('the stamped copy is dry-rendered with the REAL slug seed (after the plain pre-check) when the switch is on, and only the plain one when it is off', async () => {
    const seen: unknown[] = [];
    process.env.GUIDE_SEO_PAGES = '1';
    const a = fakes(); (a.deps as any).render = (p: any) => { seen.push(p.siteData.seoGuides); return []; };
    await runWebPublish({ siteData: site() }, a.deps, { authorization: AUTH });
    delete process.env.GUIDE_SEO_PAGES;
    const b = fakes(); (b.deps as any).render = (p: any) => { seen.push(p.siteData.seoGuides); return []; };
    await runWebPublish({ siteData: { ...site(), seoGuides: { v: 1, seed: 5 } } }, b.deps, { authorization: AUTH });
    expect(seen).toEqual([undefined, { v: 1, seed: fnv1a('fresh-cuts') }, { v: 1, seed: 5 }]); // the last one is the plain pre-check of a copy the client stamped: it is never stored
  });
  it('an admin or sweep redeploy of an unstamped copy renders the old output: the renderer never reads the switch', () => {
    process.env.GUIDE_SEO_PAGES = '1';
    const unstamped = { siteData: site({ extraPages: { on: [], serviceGuides: true, seed: 7 } } as any), imageUrlMap: {}, siteId: 'x', timestamp: 1 } as any;
    const on = renderPendingBundle({ ...unstamped, siteData: { ...unstamped.siteData, source: 'web-app' } }, { siteBaseUrl: 'https://x.example.com' });
    delete process.env.GUIDE_SEO_PAGES;
    const off = renderPendingBundle({ ...unstamped, siteData: { ...unstamped.siteData, source: 'web-app' } }, { siteBaseUrl: 'https://x.example.com' });
    const strip = (r: typeof on) => r.pages.map((p) => ({ path: p.path, html: p.html.replace(/published-at" content="\d+"/, '') }));
    expect(strip(on)).toEqual(strip(off));
    expect(on.sitemap).toBe(off.sitemap);
  });
  it('the dry render and the stored copy: a stamped copy renders guide pages, an unstamped one does not (unmarked pre-v2 shape)', () => {
    const base = { siteData: { ...site({ services: ['Haircut', 'Skin Fade', 'Beard Trim', 'Kids Haircut'].map((t) => ({ title: t, price: '$30' })) } as any), pages: { order: [], hidden: [] }, hours: [{ day: 'Mon', open: '09:00', close: '17:00' }] }, imageUrlMap: {}, siteId: 'x', timestamp: 1 } as any;
    const plain = renderPendingBundle(base, { siteBaseUrl: 'https://x.example.com' });
    const stamped = renderPendingBundle({ ...base, siteData: { ...base.siteData, seoGuides: { v: 1, seed: 3 } } }, { siteBaseUrl: 'https://x.example.com' });
    expect(plain.pages.some((p) => p.path.startsWith('guides/'))).toBe(false);
    expect(stamped.pages.some((p) => p.path.startsWith('guides/'))).toBe(true);
  });
});
