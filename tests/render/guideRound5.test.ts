// Round 5 acceptance (reviewer scans, made real): over 150 varied stamped sites (some with no address, no phone, no area, owner areas)
//  1. an indexed guide always matches a real service of the shop by a STRICT mapping (beard topics: a beard service, never just a shave; long hair: a long-hair or scissor service; kids: a kids service);
//  2. no printed guide refers to "the photo / your note / the plan" before anything named it;
//  3. no two sentences on a page say nearly the same thing;
//  4. no sentence sends the reader to the shop when the site has no address or location page; no title, hub blurb or meta description is a navigation line;
//  5. a drawn list of points has a generic heading; the area guide names the owner's areas; a printed local block has at least two sentences.
import { describe, expect, it } from 'vitest';
import { site5, bundle } from './helpers/r5Sites';
import { GUIDE_LIBRARY_V2 } from '../../lib/render/guideLibraryV2';
import { GENERIC_HEADINGS, nearDuplicate } from '../../lib/render/guidePages';

const N = 500;
const dec = (s: string) => s.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const wordsOf = (t: string) => t.toLowerCase().match(/[a-z']+/g) ?? [];
const key = (t: string) => { const w = wordsOf(t); const sh = new Set<string>(); for (let i = 0; i + 2 < w.length; i++) sh.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`); return { words: new Set(w), shingles: sh }; };
const NAV_LINE = /\b(?:plan (?:the|a) (?:first )?(?:haircut )?(?:trip|visit) to|find the way (?:back )?to|look for [A-Z][^.]* at |visit (?:the )?[A-Z])/;
const BEARD = /\bbeard\b|\bgoatee\b|\bmou?stache\b/i;

interface Sc { idxBadService: string[]; dangling: string[]; nearDup: string[]; navNoWhere: string[]; navHeader: string[]; hubNav: string[]; headings: string[]; areaUnnamed: string[]; localThin: string[]; pages: number; idx: number; shortSteps: string[]; shortFaq: string[]; shortIntro: string[]; floor: string[] }
const sc: Sc = { idxBadService: [], dangling: [], nearDup: [], navNoWhere: [], navHeader: [], hubNav: [], headings: [], areaUnnamed: [], localThin: [], pages: 0, idx: 0, shortSteps: [], shortFaq: [], shortIntro: [], floor: [] };
const localHeads = new Set(Object.values(GUIDE_LIBRARY_V2).map((d) => d.blocks.local?.h).filter(Boolean) as string[]);
const poolTopics = new Set(Object.entries(GUIDE_LIBRARY_V2).filter(([, d]) => d.blocks.points?.pool?.length).map(([id]) => id));

for (let i = 0; i < N; i++) {
  const d = site5(i); const b = bundle(d); const titles: string[] = d.services.map((s: any) => s.title);
  if (b.pages.length < 21) sc.floor.push(`${i}: ${b.pages.length}`);
  const hasWhere = !!d.contact.address || b.pages.some((p: any) => p.path === 'location/index.html');
  for (const p of b.pages) {
    if (p.path === 'guides/index.html') {
      const text = dec(p.html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' '));
      const n = [...text.matchAll(/plan (?:the trip|a first visit) to|find the way to/gi)].length;
      if (n > 1) sc.hubNav.push(`${i}: ${n}`);
      continue;
    }
    const m = /^guides\/([^/]+)\/index\.html$/.exec(p.path); if (!m) continue;
    sc.pages++;
    const idx = !/content="noindex/.test(p.html); if (idx) sc.idx++;
    const topic = m[1];
    if (idx) {
      const ok = BEARD.test(topic) ? titles.some((t) => BEARD.test(t))
        : topic === 'long-hair-shape' ? titles.some((t) => /\blong\b/i.test(t))
        : /^kids|child/.test(topic) ? titles.some((t) => /kid|child|boy|junior|youth/i.test(t))
        : /shave/.test(topic) ? titles.some((t) => /shav|razor/i.test(t))
        : true;
      if (!ok) sc.idxBadService.push(`${i}:${topic}: ${titles.join(',')}`);
    }
    const desc = dec(/name="description" content="([^"]*)/.exec(p.html)?.[1] ?? '');
    if (NAV_LINE.test(desc) || /^(?:[^,]*, )?(?:plan (?:the trip|a first visit) to|find the way to)/i.test(desc)) sc.navHeader.push(`${i}:${topic}: ${desc}`);
    const sec = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(p.html)?.[1] ?? '';
    const units = [...sec.matchAll(/<(h1|h2|h3|p|li|summary)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((u) => ({ h: /^h\d$/.test(u[1]) && !/\?$/.test(u[2].replace(/<[^>]+>/g, '').trim()), t: dec(u[2].replace(/<[^>]+>/g, '')).trim() }));
    const sents = units.filter((u) => !u.h).flatMap((u) => u.t.split(/(?<=[.?!])\s+(?=[A-Z])/));
    // 2. dangling definite references, in reading order
    for (const [ref, intro] of [[/\b(?:the|your|that) photo\b|\bthe picture\b/i, /\bphotos?\b|\bpicture\b/i], [/\b(?:the|your|that) (?:note|notes|list)\b/i, /\bnotes?\b|\blist\b|\bwrite\b|\bwritten\b/i], [/\bthe plan\b/i, /\bplan\b/i]] as [RegExp, RegExp][]) {
      let seen = false;
      for (const s of sents) { const rest = s.replace(new RegExp(ref.source, 'gi'), ''); if (ref.test(s) && !seen && !intro.test(rest)) { sc.dangling.push(`${i}:${topic}: ${s}`); break; } if (intro.test(s)) seen = true; }
    }
    // 3. near-duplicate sentences
    const prose = sents.filter((x) => !x.endsWith('?'));
    const keys = prose.map(key);
    outer: for (let a = 0; a < prose.length; a++) for (let c = a + 1; c < prose.length; c++) if (nearDuplicate(keys[a], keys[c])) { sc.nearDup.push(`${i}:${topic}: "${prose[a]}" ~ "${prose[c]}"`); break outer; }
    // 4. nowhere to go
    if (!hasWhere) for (const s of sents) if (new RegExp(`^(?:[^,]*, )?(?:find the way(?: back)? to|plan a first visit to|visit|plan the trip to|plan a trip to|look for) ${d.shopName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(s)) { sc.navNoWhere.push(`${i}:${topic}: ${s}`); break; }
    // minimum sizes: intro of two sentences, steps of three, an FAQ answer of two
    const intro = /<h1[^>]*>[^<]*<\/h1><div class="ab-copy ab-prose"><p>([\s\S]*?)<\/p>/.exec(sec)?.[1];
    if (intro !== undefined && dec(intro.replace(/<[^>]+>/g, '')).split(/(?<=[.?!])\s+(?=[A-Z])/).length < 2) sc.shortIntro.push(`${i}:${topic}: ${intro}`);
    for (const o of sec.matchAll(/<ol class="ab-copy">([\s\S]*?)<\/ol>/g)) if ((o[1].match(/<li>/g) ?? []).length < 3) sc.shortSteps.push(`${i}:${topic}: ${o[1]}`);
    for (const q of sec.matchAll(/<h3 class="ab-copy-h">([^<]*\?)<\/h3><p>([\s\S]*?)<\/p>/g)) if (dec(q[2].replace(/<[^>]+>/g, '')).split(/(?<=[.?!])\s+(?=[A-Z])/).length < 2) sc.shortFaq.push(`${i}:${topic}: ${q[1]} ${q[2]}`);
    // 5. headings, area guide, local block
    if (poolTopics.has(topic)) {
      const hs = units.filter((u) => u.h).map((u) => u.t);
      const own = GUIDE_LIBRARY_V2[topic as keyof typeof GUIDE_LIBRARY_V2]?.blocks.points?.h ?? '';
      if (own && hs.includes(own) && !GENERIC_HEADINGS.points.includes(own)) sc.headings.push(`${i}:${topic}: "${own}"`);
    }
    if (topic === 'area-guide') { const body = sec.replace(/<[^>]+>/g, ' '); if (!(d.seoGuides?.areas ?? []).some((a: string) => body.includes(a))) sc.areaUnnamed.push(`${i}`); }
    for (const l of sec.matchAll(/<h2[^>]*>([^<]*)<\/h2>\s*<div class="ab-copy ab-prose"><p>([\s\S]*?)<\/p>/g)) if (localHeads.has(dec(l[1]))) { const n = dec(l[2].replace(/<[^>]+>/g, '')).split(/(?<=[.?!])\s+(?=[A-Z])/).length; if (n < 2) sc.localThin.push(`${i}:${topic}: ${l[2]}`); }
  }
}

describe('guide round 5 acceptance scans', () => {
  it('scanned pages', () => { expect(sc.pages).toBeGreaterThan(500); expect(sc.idx).toBeGreaterThan(100); });
  it('every indexed guide matches a real service, strictly', () => { expect(sc.idxBadService).toEqual([]); });
  it('no printed guide refers to the photo, the note or the plan before naming it', () => { expect(sc.dangling.slice(0, 5)).toEqual([]); });
  it('no two sentences on a page say nearly the same thing', () => { expect(sc.nearDup.slice(0, 5)).toEqual([]); });
  it('no sentence sends the reader to a shop that has no address or Location page', () => { expect(sc.navNoWhere.slice(0, 5)).toEqual([]); });
  it('no meta description is a navigation line; at most one navigation line per hub', () => { expect(sc.navHeader.slice(0, 5)).toEqual([]); expect(sc.hubNav).toEqual([]); });
  it('a drawn list of points has a generic heading', () => { expect(sc.headings.slice(0, 5)).toEqual([]); });
  it('the area guide names the owner areas at least once', () => { expect(sc.areaUnnamed).toEqual([]); });
  it('no one- or two-item step list, no one-sentence FAQ answer, no one-sentence intro; every site keeps its 21 pages', () => { expect(sc.shortSteps.slice(0, 5)).toEqual([]); expect(sc.shortFaq.slice(0, 5)).toEqual([]); expect(sc.shortIntro.slice(0, 5)).toEqual([]); expect(sc.floor.slice(0, 5)).toEqual([]); });
  it('a printed local block has at least two sentences', () => { expect(sc.localThin.slice(0, 5)).toEqual([]); });
});
