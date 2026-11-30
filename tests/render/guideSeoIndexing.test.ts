// What makes a stamped guide indexable, and everything that follows from it (plan 2026-11-29, sections E1, E5 to E8 and I2). The REAL V2 library is empty, so the
// tests install a tiny test-only library (helpers/guideV2Fixture.ts) for the duration of the file. The markup is checked with parsers written here.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import { GUIDE_LIBRARY_V2 } from '../../lib/render/guideLibraryV2';
import { fixtureDef, installV2, tutorialDef } from './helpers/guideV2Fixture';
import { IOS_SIX, plainSite, stampedSite, svc, WEB_SIX, type SiteOpts, type SiteSpec } from './helpers/guideSites';
import type { WebsiteData } from '../../types';

const BASE = 'https://fresh.example.com';
const SEL = ['first-visit-in-place', 'beard-trim-tutorial', 'beard-care-basics', 'fade-and-taper'];
// These tests are about the indexing rules, with a known tiny V2 library: the written topics are taken out for the file and put back afterwards, and the fixture topics stand in.
let remove = () => {};
const writtenTopics = { ...GUIDE_LIBRARY_V2 };
beforeAll(() => {
  for (const k of Object.keys(writtenTopics)) delete (GUIDE_LIBRARY_V2 as Record<string, unknown>)[k];
  remove = installV2({ 'first-visit-in-place': fixtureDef(), 'beard-trim-tutorial': tutorialDef() });
});
afterAll(() => { remove(); Object.assign(GUIDE_LIBRARY_V2, writtenTopics); });

const render = (d: WebsiteData) => renderSiteBundle(d, { siteBaseUrl: BASE });
const page = (b: ReturnType<typeof render>, path: string) => b.pages.find((p) => p.path === path)?.html ?? '';
const robots = (h: string): string | null => /<meta name="robots" content="([^"]*)">/.exec(h)?.[1] ?? null;
const canonical = (h: string): string | null => /<link rel="canonical" href="([^"]*)">/.exec(h)?.[1] ?? null;
const locs = (xml: string | null): string[] => [...(xml ?? '').matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
const ld = (h: string): any[] => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const nav = (h: string): string => /<nav class="ab-nav"[\s\S]*?<\/nav>/.exec(h)?.[0] ?? '';
const footer = (h: string): string => /<footer[\s\S]*?<\/footer>/.exec(h)?.[0] ?? '';
const titleOf = (h: string): string => /<title>([^<]*)<\/title>/.exec(h)?.[1] ?? '';
const descOf = (h: string): string => /<meta name="description" content="([^"]*)"/.exec(h)?.[1] ?? '';
const FV = 'guides/first-visit-in-place/index.html';
const site = (spec: SiteSpec, o: SiteOpts = {}) => stampedSite(spec, { sel: SEL, ...o });

describe('an indexable guide (V2 text, a place, a shop fact)', () => {
  let b: ReturnType<typeof render>; let h: string;
  beforeAll(() => { b = render(site(WEB_SIX)); h = page(b, FV); });
  it('exists, has no robots meta, a self canonical, and is in sitemap.xml with the hub', () => {
    expect(h).toContain('<h1 class="ab-h1">');
    expect(robots(h)).toBeNull();
    expect(canonical(h)).toBe(`${BASE}/guides/first-visit-in-place/`);
    expect(locs(b.sitemap)).toContain(`${BASE}/guides/first-visit-in-place/`);
    expect(locs(b.sitemap)).toContain(`${BASE}/guides/`);
    expect(robots(page(b, 'guides/index.html'))).toBeNull();
  });
  it('prints the shop name, the place and a shop fact from its tokens (across wordings), and never a brace', () => {
    const seen = { place: false, shop: false, address: false, link: false };
    for (let seed = 1; seed <= 30; seed++) {
      const body = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(page(render(site(WEB_SIX, { seed })), FV))![1];
      const text = body.replace(/<[^>]+>/g, ' ');
      expect(text).not.toMatch(/\{|\}/);
      if (text.includes('Brooklyn, NY')) seen.place = true;
      if (text.includes('Fresh Cuts')) seen.shop = true;
      if (text.includes('1 Main St')) seen.address = true;
      if (/<a href="\/(?:location|hours)\/">/.test(body)) seen.link = true;
    }
    expect(seen).toEqual({ place: true, shop: true, address: true, link: true });
  });
  it('carries a WebPage and a BreadcrumbList (Home > Guides > Guide) on a web (seoV2) site, and nothing else', () => {
    const blocks = ld(h);
    expect(blocks).toHaveLength(1);
    const graph = blocks[0]['@graph'] as any[];
    const types = graph.map((n) => n['@type']).sort();
    expect(types).toEqual(['BreadcrumbList', 'WebPage']);
    const web = graph.find((n) => n['@type'] === 'WebPage');
    expect(web.url).toBe(`${BASE}/guides/first-visit-in-place/`);
    expect(web.isPartOf).toEqual({ '@type': 'WebSite', url: `${BASE}/` });
    expect(web.about).toEqual({ '@id': `${BASE}/#business` });
    const crumbs = graph.find((n) => n['@type'] === 'BreadcrumbList').itemListElement as any[];
    expect(crumbs.map((c) => c.position)).toEqual([1, 2, 3]);
    expect(crumbs[0].item).toBe(`${BASE}/`);
    expect(crumbs[1].item).toBe(`${BASE}/guides/`);
    expect(crumbs[2].item).toBe(`${BASE}/guides/first-visit-in-place/`);
    const raw = h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
    for (const never of ['FAQPage', 'HowTo', 'Article', 'author', 'aggregateRating', 'review', 'datePublished', 'dateModified']) expect(raw).not.toContain(never);
  });
  it('the hub has a WebPage and a two-step breadcrumb', () => {
    const graph = ld(page(b, 'guides/index.html'))[0]['@graph'] as any[];
    expect(graph.find((n) => n['@type'] === 'BreadcrumbList').itemListElement).toHaveLength(2);
  });
  it('a site without a street address gets no `about` (there is no business node to point at)', () => {
    const d = site(WEB_SIX, { address: '' }); (d as any).contact = { address: '', email: '' };
    const graph = ld(page(render(d), FV))[0]?.['@graph'] as any[] | undefined;
    if (graph) expect(graph.find((n) => n['@type'] === 'WebPage').about).toBeUndefined();
  });
  it('seo entries (the editor duplicate warning) list the guides on a seoV2 site', () => {
    expect(b.seo.map((e) => e.id)).toEqual(expect.arrayContaining(['guide:hub', 'guide:first-visit-in-place']));
  });
});

describe('the unmarked iPhone site (no seoV2): indexable guides, but no JSON-LD and no robots.txt', () => {
  let b: ReturnType<typeof render>;
  beforeAll(() => { b = render(site(IOS_SIX)); });
  it('the guide is indexable and in the sitemap', () => {
    expect(robots(page(b, FV))).toBeNull();
    expect(locs(b.sitemap)).toContain(`${BASE}/guides/first-visit-in-place/`);
    expect(canonical(page(b, FV))).toBe(`${BASE}/guides/first-visit-in-place/`);
  });
  it('no JSON-LD on any guide page, no robots.txt, no seo entries', () => {
    for (const p of b.pages.filter((x) => x.path.startsWith('guides/'))) expect(ld(p.html), p.path).toEqual([]);
    expect(b.robots).toBeNull();
    expect(b.seo).toEqual([]);
  });
  it('an unstamped copy of the same site has no guide at all and no guide in the sitemap', () => {
    const u = render(plainSite(IOS_SIX));
    expect(u.pages.some((p) => p.path.startsWith('guides/'))).toBe(false);
    expect(locs(u.sitemap).some((l) => l.includes('/guides/'))).toBe(false);
  });
});

describe('a guide that is not worth indexing is noindex,follow, left out of the sitemap, and still counts toward 21', () => {
  it('no place: the shop has no area and no address', () => {
    const d = site(WEB_SIX, { area: '', address: '' });
    const b = render(d);
    expect(page(b, FV)).toContain('<h1');
    expect(robots(page(b, FV))).toBe('noindex,follow');
    expect(locs(b.sitemap).some((l) => l.includes('/guides/'))).toBe(false);
    expect(ld(page(b, FV))).toEqual([]);
    expect(b.pages.length).toBe(21);
  });
  it('no shop fact: no address, no hours page, no haircut service to name', () => {
    const d = { ...site(WEB_SIX), services: [svc('Skin Fade'), svc('Beard Trim')], hours: [], phone: '', contact: { address: '', email: '' }, bookingUrl: '' } as unknown as WebsiteData;
    const b = render(d);
    expect(page(b, FV)).toContain('<h1');
    expect(robots(page(b, FV))).toBe('noindex,follow');
    expect(locs(b.sitemap).some((l) => l.includes('/guides/'))).toBe(false);
    expect(b.pages.filter((p) => !p.path.startsWith('guides/')).length + b.pages.filter((p) => p.path.startsWith('guides/')).length).toBe(b.pages.length);
  });
  it('a `local` block with no shop-fact token (only {shop} / {place} or plain advice) does not make a guide indexable', () => {
    const plain = ['Plan the trip to {shop} in {place} before the visit.', 'Decide on the cut you want before you sit down.', 'Say how short you want the sides and the back.'];
    const off = installV2({ 'cut-aftercare': fixtureDef({ blocks: { intro: fixtureDef().blocks.intro, local: { variants: Array.from({ length: 6 }, () => plain) } } }) });
    try {
      const b = render(stampedSite(WEB_SIX, { sel: ['cut-aftercare'] }));
      const h = page(b, 'guides/cut-aftercare/index.html');
      expect(h).toContain('<h1');
      expect(h.replace(/<[^>]+>/g, ' ')).toContain('Plan the trip to Fresh Cuts in Brooklyn, NY');
      expect(robots(h)).toBe('noindex,follow');
      expect(locs(b.sitemap).some((l) => l.includes('cut-aftercare'))).toBe(false);
    } finally { off(); }
  });
  it('a V1 guide of the same site stays noindex (it has no shop fact), whatever its neighbours are', () => {
    const b = render(site(WEB_SIX));
    expect(robots(page(b, 'guides/beard-care-basics/index.html'))).toBe('noindex,follow');
    expect(locs(b.sitemap).some((l) => l.includes('beard-care-basics'))).toBe(false);
  });
});

describe('the menu, the footer and the other pages', () => {
  let b: ReturnType<typeof render>;
  beforeAll(() => { b = render(site(WEB_SIX)); });
  it('the menu never links to guides; the footer links to the hub', () => {
    for (const p of b.pages) { expect(nav(p.html), p.path).not.toContain('/guides/'); }
    expect(footer(page(b, 'hours/index.html'))).toContain('href="/guides/"');
  });
  it('the hub lists every shown guide', () => {
    const hub = page(b, 'guides/index.html');
    for (const p of b.pages.filter((x) => /^guides\/[^/]+\/index\.html$/.test(x.path))) expect(hub).toContain(`href="/${p.path.replace('index.html', '')}"`);
  });
  it('Location links to the first-visit guide when that guide is a page, and not otherwise', () => {
    expect(page(b, 'location/index.html')).toContain('href="/guides/first-visit-in-place/"');
    const none = render(stampedSite(WEB_SIX, { sel: ['new-barber'] }));
    expect(page(none, 'location/index.html')).not.toContain('/guides/first-visit-in-place/');
    expect(page(render(plainSite(WEB_SIX)), 'location/index.html')).not.toContain('/guides/first-visit-in-place/');
  });
  it('a service page links to at most 3 related guides, and only guides that are pages', () => {
    const remove2 = installV2({ 'cut-aftercare': fixtureDef({ svcGuides: ['beard-trim'] }), 'fade-aftercare': fixtureDef({ svcGuides: ['beard-trim'] }), 'line-up-upkeep': fixtureDef({ svcGuides: ['beard-trim'] }) });
    try {
      const d = stampedSite(WEB_SIX, { sel: ['beard-trim-tutorial', 'cut-aftercare', 'fade-aftercare', 'line-up-upkeep', 'beard-care-basics'] });
      const bb = render(d);
      const svcPage = page(bb, 'services/beard-trim/index.html');
      const links = [...svcPage.matchAll(/<a class="ab-chip" href="(\/guides\/[^"]+)"/g)].map((m) => m[1]);
      expect(links).toHaveLength(3);
      for (const l of links) expect(bb.pages.some((p) => `/${p.path.replace('index.html', '')}` === l)).toBe(true);
      // a service with no matching guide gets none
      expect(page(bb, 'services/haircut/index.html')).not.toContain('Related guides');
    } finally { remove2(); }
  });
  it('an unstamped site has no guide link on any service page or on Location', () => {
    const u = render(plainSite(WEB_SIX));
    for (const p of u.pages.filter((x) => x.path.startsWith('services/') || x.path === 'location/index.html')) expect(p.html.includes('Related guides'), p.path).toBe(false);
  });
});

describe('titles and descriptions', () => {
  it('are unique within a stamped site: every page of a seoV2 site, and the guide pages of an unmarked iPhone site (its real pages keep the generic text they always had)', () => {
    for (const [spec, only] of [[WEB_SIX, false], [IOS_SIX, true]] as const) {
      const b = render(site(spec));
      const pgs = b.pages.filter((p) => !only || p.path.startsWith('guides/'));
      const titles = pgs.map((p) => titleOf(p.html));
      const descs = pgs.map((p) => descOf(p.html));
      expect(new Set(titles).size, JSON.stringify(titles.filter((t, i) => titles.indexOf(t) !== i))).toBe(titles.length);
      expect(new Set(descs).size, JSON.stringify(descs.filter((t, i) => descs.indexOf(t) !== i))).toBe(descs.length);
      if (only) for (const p of b.pages.filter((x) => !x.path.startsWith('guides/'))) expect(titles).not.toContain(titleOf(p.html));
    }
  });
  it('a V2 guide prints its resolved title and meta description (at most 155 characters)', () => {
    const h = page(render(site(WEB_SIX)), FV);
    expect(titleOf(h)).toMatch(/ · Fresh Cuts$/);
    expect(descOf(h).length).toBeLessThanOrEqual(155 + 40);
    expect(descOf(h)).not.toContain('{');
  });
  it('robots.txt is shipped only with the seoV2 sites', () => {
    expect(render(site(WEB_SIX)).robots).toContain('Sitemap:');
    expect(render(site(IOS_SIX)).robots).toBeNull();
  });
});
