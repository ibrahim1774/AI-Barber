// How alike two sites' guide pages are (plan 2026-11-29, section G and I3). Measured on guide BODY text only (header, footer and menu stripped), as the Jaccard
// similarity of word 5-shingles. The thresholds below are asserted only once the V2 library is written (>= READY_TOPICS topics); until then they are skipped, because
// the V1 library has three wordings per block and no tokens, so every site shows the same sentences (that is the problem the V2 library solves). The harness, the
// metric and a small run on the test-only fixture are always on.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import { GUIDE_LIBRARY_V2 } from '../../lib/render/guideLibraryV2';
import { fixtureDef, installV2 } from './helpers/guideV2Fixture';
import { stampedSite, svc, type SiteSpec } from './helpers/guideSites';
import type { WebsiteData } from '../../types';

const READY_TOPICS = 20;
const N_SITES = Number(process.env.GUIDE_OVERLAP_SITES ?? 200);

// ── the metric ──
export const words = (t: string): string[] => t.toLowerCase().replace(/&#39;/g, "'").replace(/&amp;/g, '&').match(/[a-z0-9']+/g) ?? [];
export const shingles = (t: string, k = 5): Set<string> => { const w = words(t); const out = new Set<string>(); for (let i = 0; i + k <= w.length; i++) out.add(w.slice(i, i + k).join(' ')); return out; };
export const jaccard = (a: Set<string>, b: Set<string>): number => { if (!a.size && !b.size) return 1; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); };
/** The text of a guide page body: the first content section, tags removed, optionally with the shop name and place masked. */
export function bodyText(html: string, mask: string[] = []): string {
  let t = (/<section class="ab-sec">([\s\S]*?)<\/section>/.exec(html)?.[1] ?? '').replace(/<[^>]+>/g, ' ');
  for (const m of mask) if (m) t = t.split(m).join(' ');
  return t.replace(/\s+/g, ' ').trim();
}
const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// ── a deterministic random source and the site generator ──
function rng(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0x100000000; }; }
const CITIES = ['Brooklyn, NY', 'Austin, TX', 'Denver, CO', 'Tampa, FL', 'Portland, OR', 'Atlanta, GA', 'Phoenix, AZ', 'Chicago, IL', 'Houston, TX', 'Boston, MA', 'Seattle, WA', 'Miami, FL', 'Dallas, TX', 'Nashville, TN', 'Columbus, OH', 'Oakland, CA', 'Memphis, TN', 'Raleigh, NC', 'Tucson, AZ', 'Omaha, NE'];
const NAMES = ['Sharp Edge', 'Crown Cuts', 'Old Oak Barbers', 'The Fade Room', 'Corner Chair', 'Blue Pole', 'Iron Comb', 'Fresh Lines', 'Gentry Cuts', 'North Star Barbers', 'Maple Chair', 'Cedar Cuts', 'Union Barbers', 'Steel City Cuts', 'Hatch Barbers', 'Rook Cuts', 'Alder Chair', 'Pine Street Barbers', 'Harbor Cuts', 'Ridge Barbers'];
const SERVICES = ['Haircut', 'Skin Fade', 'Taper Fade', 'Beard Trim', 'Kids Haircut', 'Line Up', 'Hot Towel Shave', 'Buzz Cut', 'Crew Cut', "Men's Haircut", 'Beard Shape Up', 'Senior Haircut'];
export function genSite(i: number): WebsiteData {
  const r = rng(i * 7919 + 13);
  const pool = [...SERVICES]; const n = 2 + Math.floor(r() * 7);
  const services: string[] = []; while (services.length < n) services.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const city = CITIES[Math.floor(r() * CITIES.length)];
  const spec: SiteSpec = { kind: r() < 0.5 ? 'web' : 'ios', services };
  const d = stampedSite(spec, { seed: Math.floor(r() * 1e9), area: city, shopName: `${NAMES[Math.floor(r() * NAMES.length)]} ${i}`, sel: undefined });
  (d as any).services = services.map((t) => svc(t));
  return d;
}

export interface GuideTexts { city: string; shop: string; pages: Map<string, string> }
export function guideTexts(d: WebsiteData, masked: boolean): GuideTexts {
  const city = d.area ?? '';
  const b = renderSiteBundle(d, { siteBaseUrl: 'https://x.example.com' });
  const pages = new Map<string, string>();
  for (const p of b.pages) if (/^guides\/[^/]+\/index\.html$/.test(p.path)) pages.set(p.path.split('/')[1], bodyText(p.html, masked ? [d.shopName, city, city.split(',')[0]] : []));
  return { city, shop: d.shopName, pages };
}
/** Per-page similarities of two sites, over the topics both show. */
export function pairSimilarities(a: GuideTexts, b: GuideTexts): number[] {
  const out: number[] = [];
  for (const [id, ta] of a.pages) { const tb = b.pages.get(id); if (tb !== undefined) out.push(jaccard(shingles(ta), shingles(tb))); }
  return out;
}
/** The share of a site's guide sentences that also appear on at least one other site. */
export function sharedSentenceShare(sites: GuideTexts[]): number {
  const sentences = (t: string): string[] => t.split(/(?<=[.!?])\s+/).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 20);
  const count = new Map<string, number>();
  const per = sites.map((s) => new Set([...s.pages.values()].flatMap(sentences)));
  for (const set of per) for (const x of set) count.set(x, (count.get(x) ?? 0) + 1);
  const shares = per.map((set) => (set.size ? [...set].filter((x) => count.get(x)! > 1).length / set.size : 0));
  return shares.reduce((a, b) => a + b, 0) / shares.length;
}

describe('the overlap metric', () => {
  it('shingles and Jaccard behave', () => {
    expect(jaccard(shingles('one two three four five six'), shingles('one two three four five six'))).toBe(1);
    expect(jaccard(shingles('one two three four five six'), shingles('alpha beta gamma delta epsilon zeta'))).toBe(0);
    expect(jaccard(shingles('a b c d e f g'), shingles('a b c d e x y'))).toBeCloseTo(1 / 5);
  });
  it('bodyText drops the page shell and masks the shop name and place', () => {
    const h = '<html><nav>MENU</nav><section class="ab-sec"><div><h1>Plan at Fresh Cuts</h1><p>Visit Fresh Cuts in Brooklyn, NY today</p></div></section><footer>FOOT</footer></html>';
    expect(bodyText(h)).toBe('Plan at Fresh Cuts Visit Fresh Cuts in Brooklyn, NY today');
    expect(bodyText(h, ['Fresh Cuts', 'Brooklyn, NY'])).toBe('Plan at Visit in today');
  });
  it('the site generator is deterministic and varied', () => {
    expect(JSON.stringify(genSite(5))).toBe(JSON.stringify(genSite(5)));
    expect(new Set(Array.from({ length: 40 }, (_, i) => genSite(i).area)).size).toBeGreaterThan(8);
    expect(new Set(Array.from({ length: 40 }, (_, i) => genSite(i).services.length)).size).toBeGreaterThan(4);
  });
});

describe('the harness on the test-only fixture library (invariants, always on)', () => {
  let remove = () => {};
  beforeAll(() => { remove = installV2({ 'first-visit-in-place': fixtureDef() }); });
  afterAll(() => remove());
  it('the same page on two sites with different seeds differs, and a masked page never carries the shop or the city', () => {
    const sites = Array.from({ length: 12 }, (_, i) => genSite(i)).map((d) => { (d.extraPages as any) && ((d.extraPages as any).guidesSel = ['first-visit-in-place']); (d as any).seoGuides = { ...(d as any).seoGuides }; return d; });
    const texts = sites.map((d) => guideTexts(d, true));
    for (const t of texts) { const p = t.pages.get('first-visit-in-place'); if (p) { expect(p).not.toContain(t.shop); expect(p).not.toContain(t.city); } }
    const sims = texts.flatMap((a, i) => texts.slice(i + 1).flatMap((b) => { const x = a.pages.get('first-visit-in-place'); const y = b.pages.get('first-visit-in-place'); return x && y ? [jaccard(shingles(x), shingles(y))] : []; }));
    expect(sims.length).toBeGreaterThan(5);
    expect(Math.min(...sims)).toBeLessThan(1);
  });
});

describe.skipIf(Object.keys(GUIDE_LIBRARY_V2).length < READY_TOPICS)('section G thresholds on the written V2 library', () => {
  const sites = Array.from({ length: N_SITES }, (_, i) => genSite(i));
  it(`${N_SITES} generated sites: different cities, median per-page <= 0.25 and max <= 0.45`, () => {
    const texts = sites.map((d) => guideTexts(d, false));
    const sims: number[] = [];
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < Math.min(texts.length, i + 6); j++) if (texts[i].city !== texts[j].city) sims.push(...pairSimilarities(texts[i], texts[j]));
    console.log(`[overlap] different-city pairs: n=${sims.length} median=${median(sims).toFixed(3)} max=${Math.max(...sims).toFixed(3)}`);
    expect(median(sims)).toBeLessThanOrEqual(0.25);
    expect(Math.max(...sims)).toBeLessThanOrEqual(0.45);
  });
  it('same city, different shops, {shop} and {place} masked: median <= 0.30, max <= 0.50', () => {
    const texts = sites.map((d) => guideTexts(d, true));
    const sims: number[] = [];
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (texts[i].city === texts[j].city) sims.push(...pairSimilarities(texts[i], texts[j]));
    console.log(`[overlap] same-city pairs: n=${sims.length} median=${median(sims).toFixed(3)} max=${Math.max(...sims).toFixed(3)}`);
    expect(sims.length).toBeGreaterThan(50);
    expect(median(sims)).toBeLessThanOrEqual(0.30);
    expect(Math.max(...sims)).toBeLessThanOrEqual(0.50);
  });
  it('across the whole set at most 35% of a site\'s guide sentences also appear on a second site', () => {
    const share = sharedSentenceShare(sites.map((d) => guideTexts(d, true)));
    console.log(`[overlap] shared sentence share: ${(share * 100).toFixed(1)}%`);
    expect(share).toBeLessThanOrEqual(0.35);
  });
});
