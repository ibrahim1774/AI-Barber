// Shared by the overlap and coherence tests: the similarity metric, the prose extractor and a varied site generator (street, phone, hours, services, areas all differ).
import { renderSiteBundle } from '../../../lib/render/site';
import { stampedSite, svc, type SiteSpec } from './guideSites';
import type { WebsiteData } from '../../../types';

// ── the metric ──
export const words = (t: string): string[] => t.toLowerCase().replace(/&#39;/g, "'").replace(/&amp;/g, '&').match(/[a-z0-9']+/g) ?? [];
export const shingles = (t: string, k = 5): Set<string> => { const w = words(t); const out = new Set<string>(); for (let i = 0; i + k <= w.length; i++) out.add(w.slice(i, i + k).join(' ')); return out; };
export const jaccard = (a: Set<string>, b: Set<string>): number => { if (!a.size && !b.size) return 1; let n = 0; const [s, l] = a.size <= b.size ? [a, b] : [b, a]; for (const x of s) if (l.has(x)) n++; return n / (a.size + b.size - n); };
export const pct = (xs: number[], q: number): number => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; };

/** The prose of a guide page: no links, no chips, no "On this site" list, no Book button, no back link; the shop's own data masked. */
export function proseOf(html: string, mask: string[] = []): string {
  let t = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(html)?.[1] ?? '';
  t = t.replace(/<div class="ab-actions">[\s\S]*?<\/div>/g, ' ')
    .replace(/<h2 class="ab-h2"[^>]*>More guides<\/h2><div class="ab-chips">[\s\S]*?<\/div>/g, ' ')
    .replace(/<h3 class="ab-copy-h">On this site<\/h3><ul class="ab-copy">[\s\S]*?<\/ul>/g, ' ')
    .replace(/<a [^>]*>[\s\S]*?<\/a>/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  for (const m of mask) if (m) t = t.split(m).join(' ');
  return t.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

// ── a deterministic random source and a varied site generator (street, phone, hours, services, areas all differ) ──
function rng(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0x100000000; }; }
const CITIES = ['Brooklyn, NY', 'Austin, TX', 'Denver, CO', 'Tampa, FL', 'Portland, OR', 'Atlanta, GA', 'Phoenix, AZ', 'Chicago, IL', 'Houston, TX', 'Boston, MA', 'Seattle, WA', 'Miami, FL', 'Dallas, TX', 'Nashville, TN', 'Columbus, OH', 'Oakland, CA', 'Memphis, TN', 'Raleigh, NC', 'Tucson, AZ', 'Omaha, NE'];
const NAMES = ['Sharp Edge', 'Crown Cuts', 'Old Oak Barbers', 'The Fade Room', 'Corner Chair', 'Blue Pole', 'Iron Comb', 'Fresh Lines', 'Gentry Cuts', 'North Star Barbers', 'Maple Chair', 'Cedar Cuts', 'Union Barbers', 'Steel City Cuts', 'Hatch Barbers', 'Rook Cuts', 'Alder Chair', 'Pine Street Barbers', 'Harbor Cuts', 'Ridge Barbers'];
const STREETS = ['Main St', 'Oak Ave', 'Elm St', 'Maple Dr', 'Cedar Ln', 'Park Blvd', 'Lake Rd', 'Hill St', 'River Rd', 'Spring St', 'Church St', 'Mill Rd'];
const SERVICES = ['Haircut', 'Skin Fade', 'Taper Fade', 'Beard Trim', 'Kids Haircut', 'Line Up', 'Hot Towel Shave', 'Buzz Cut', 'Crew Cut', "Men's Haircut", 'Beard Shape Up', 'Senior Haircut'];
const AREAS = ['Park Slope', 'Riverside', 'Old Town', 'The Heights', 'Eastside', 'Midtown', 'Lakeview', 'Hyde Park', 'Oak Hill', 'Westgate'];
export function genSite(i: number): WebsiteData {
  const r = rng(i * 7919 + 13);
  const pool = [...SERVICES]; const n = 2 + Math.floor(r() * 7);
  const services: string[] = []; while (services.length < n) services.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const city = CITIES[Math.floor(r() * CITIES.length)];
  const spec: SiteSpec = { kind: r() < 0.5 ? 'web' : 'ios', services };
  const street = `${100 + Math.floor(r() * 9000)} ${STREETS[Math.floor(r() * STREETS.length)]}`;
  const d = stampedSite(spec, { seed: Math.floor(r() * 1e9), area: city, address: `${street}, ${city} ${10000 + Math.floor(r() * 80000)}`, shopName: `${NAMES[Math.floor(r() * NAMES.length)]} ${i}`, sel: undefined });
  (d as any).services = services.map((t) => svc(t));
  (d as any).phone = `(${200 + Math.floor(r() * 700)}) 555-${String(1000 + Math.floor(r() * 8999))}`;
  const open = 7 + Math.floor(r() * 3); const close = 16 + Math.floor(r() * 5);
  (d as any).hours = r() < 0.15 ? [] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].slice(0, 5 + Math.floor(r() * 3)).map((day) => ({ day, open: `0${open}:00`, close: `${close}:00` }));
  if (r() < 0.3) (d as any).seoGuides = { ...(d as any).seoGuides, areas: [AREAS[Math.floor(r() * AREAS.length)], AREAS[Math.floor(r() * AREAS.length)]].filter((a, k, arr) => arr.indexOf(a) === k) };
  return d;
}

export interface GuidePage { site: number; topic: string; indexable: boolean; prose: string; sh: Set<string>; sents: Set<string> }
export const sentencesOfProse = (t: string): string[] => t.split(/(?<=[.!?])\s+/).map((x) => x.trim().toLowerCase()).filter((x) => x.length > 20);
export function guidePagesOf(d: WebsiteData, site: number): GuidePage[] {
  const b = renderSiteBundle(d, { siteBaseUrl: 'https://x.example.com' });
  const city = (d.area ?? '').split(',');
  const mask = [d.shopName, d.area ?? '', city[0], city[1]?.trim() ?? '', d.contact?.address ?? '', (d.contact?.address ?? '').split(',')[0], d.phone ?? '', ...((d.services ?? []).map((s: any) => s.title)), ...(((d as any).seoGuides?.areas as string[] | undefined) ?? [])].filter((x) => x && x.length > 2).sort((a, b2) => b2.length - a.length);
  const out: GuidePage[] = [];
  for (const p of b.pages) {
    const m = /^guides\/([^/]+)\/index\.html$/.exec(p.path);
    if (!m) continue;
    const prose = proseOf(p.html, mask);
    out.push({ site, topic: m[1], indexable: !/<meta name="robots" content="noindex/.test(p.html), prose, sh: shingles(prose), sents: new Set(sentencesOfProse(prose)) });
  }
  return out;
}

export interface Twin { page: GuidePage; best: number }
/** For every page, the highest similarity with the same topic's page on another site. */
export function twinsOf(pages: GuidePage[]): Twin[] {
  const byTopic = new Map<string, GuidePage[]>();
  for (const p of pages) { const a = byTopic.get(p.topic) ?? []; a.push(p); byTopic.set(p.topic, a); }
  const out: Twin[] = [];
  for (const list of byTopic.values()) for (const p of list) { let best = 0; for (const q of list) if (q.site !== p.site) best = Math.max(best, jaccard(p.sh, q.sh)); out.push({ page: p, best }); }
  return out;
}
export const rateAbove = (t: Twin[], x: number): number => (t.length ? t.filter((y) => y.best > x).length / t.length : 0);

/** Plan G: the share of one site's guide sentences that also appear on a SECOND site, averaged over pairs of sites. */
export function sharedSentenceShare(pages: GuidePage[], sites: number, pairs = 800): number {
  const sentences = (t: string): string[] => t.split(/(?<=[.!?])\s+/).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 20);
  const per = new Map<number, Set<string>>();
  for (const p of pages) { const s = per.get(p.site) ?? new Set<string>(); for (const x of sentences(p.prose)) s.add(x); per.set(p.site, s); }
  let total = 0; let n = 0;
  for (let i = 0; i < sites && n < pairs; i++) for (let j = i + 1; j < Math.min(sites, i + 5) && n < pairs; j++) {
    const a = per.get(i); const b = per.get(j);
    if (!a || !b || !a.size) continue;
    total += [...a].filter((x) => b.has(x)).length / a.size; n++;
  }
  return n ? total / n : 0;
}


/** For each page: the share of its sentences found on ONE other page of the same topic (the best single match), and the share found on ANY other site's page of that topic. */
export function sentenceShares(pages: GuidePage[]): { page: GuidePage; one: number; any: number }[] {
  const byTopic = new Map<string, GuidePage[]>();
  for (const p of pages) { const a = byTopic.get(p.topic) ?? []; a.push(p); byTopic.set(p.topic, a); }
  const out: { page: GuidePage; one: number; any: number }[] = [];
  for (const list of byTopic.values()) for (const p of list) {
    if (!p.sents.size) continue;
    let one = 0; const union = new Set<string>();
    for (const q of list) {
      if (q.site === p.site) continue;
      let n = 0; for (const x of p.sents) if (q.sents.has(x)) { n++; union.add(x); }
      one = Math.max(one, n / p.sents.size);
    }
    out.push({ page: p, one, any: union.size / p.sents.size });
  }
  return out;
}
