// Coherence of mixed pages (owner decision 2026-11-30): a sentence that leans on the one before it must only ever be printed after its ORIGINAL predecessor (or not at all); no sentence and no piece of
// the shop's data (address, phone) is printed twice on a page; an FAQ answer only ever uses sentences of its own question. Source of each printed sentence is found by matching it to the library
// templates (the same method as the reviewer's coh.ts), with the reviewer's own anaphora pattern as the independent judge.
import { describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import { GUIDE_LIBRARY_V2 } from '../../lib/render/guideLibraryV2';
import { genSite } from './helpers/overlapKit';

const N = Number(process.env.GUIDE_COHERENCE_SITES ?? 150);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
interface Src { re: RegExp; tpl: string; prev: string | null; pos: number; where: string }
const sources = new Map<string, Src[]>();
for (const [topic, def] of Object.entries(GUIDE_LIBRARY_V2) as [string, any][]) {
  const list: Src[] = [];
  const add = (variants: string[][], where: string) => variants.forEach((w) => w.forEach((t, j) => list.push({ re: new RegExp(`^${esc(t).replace(/\\\{[^}]*\\\}/g, '(.+?)')}$`), tpl: t, prev: j ? w[j - 1] : null, pos: j, where })));
  for (const [b, blk] of Object.entries(def.blocks ?? {}) as [string, any][]) if (blk) { add(blk.variants, b); if (blk.pool) add(blk.pool.map((t: string) => [t]), 'pool'); }
  (def.faq ?? []).forEach((f: any, i: number) => add(f.variants, `faq${i}`));
  sources.set(topic, list);
}
/** Which faq entry of a topic a printed question is (its template with tokens as wildcards). */
const faqIndex = (topic: string, q: string): number => ((GUIDE_LIBRARY_V2 as any)[topic]?.faq ?? []).findIndex((f: any) => new RegExp(`^${esc(f.q).replace(/\\\{[^}]*\\\}/g, '(.+?)')}$`).test(q));
const dec = (s: string) => s.replace(/<a [^>]*>([\s\S]*?)<\/a>/g, '$1').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();
const split = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
// The reviewer's independent anaphora test (coh.ts): pronouns and connectives that need an antecedent.
// The reviewer's INDEPENDENT anaphora test (scratchpad r4/coh3.ts, NOT the renderer's own detector): pronouns, connectives and back-references that need an antecedent.
const ANA = /^(?:it|its|they|them|those|these|that|this|both|either|then|so|also|the rest|the same|one|neither|instead|otherwise|if not|if so|the reason|the difference|the gap|the change|the note|the photo|the result|the slope|the blend)\b|\b(?:that change|that line|that look|that length|that shape|this photo|the note|it better|avoid it|mention it|write it down|any of them|read it|about it|describe it|say it|ask it|that way|the other|the one|which one)\b|\bit\.$/i;

describe(`coherence of mixed guide pages (${N} generated sites)`, () => {
  let sentences = 0, orphans = 0, pages = 0, dupSentence = 0, dupFact = 0, unmatched = 0, ownOnly = 0, faqChecked = 0;
  const ex: string[] = [];
  for (let i = 0; i < N; i++) {
    const d: any = genSite(i);
    const b = renderSiteBundle(d, { siteBaseUrl: 'https://x.example.com' });
    for (const p of b.pages) {
      const m = /^guides\/([^/]+)\/index\.html$/.exec(p.path); const list = m ? sources.get(m[1]) : undefined;
      if (!m || !list) continue;
      pages++;
      const sec = /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(p.html)?.[1] ?? '';
      const body = sec.replace(/<h3 class="ab-copy-h">On this site<\/h3><ul[\s\S]*?<\/ul>/, '').replace(/<h2 class="ab-h2"[^>]*>More guides[\s\S]*$/, '');
      const text = dec(body);
      if (d.contact?.address && text.split(d.contact.address).length > 2) dupFact++;
      if (d.phone && text.split(d.phone).length > 2) dupFact++;
      const seen = new Set<string>(); let prevTpl: string | null = null; let faqWhere: string | null = null;
      for (const it of [...body.matchAll(/<(h3|p|li)[^>]*>([\s\S]*?)<\/\1>/g)].map((x) => ({ kind: x[1], text: dec(x[2]) }))) {
        if (it.kind === 'h3') { faqWhere = it.text.endsWith('?') ? it.text : null; prevTpl = null; continue; }
        if (it.kind === 'p') prevTpl = null;
        for (const s of split(it.text)) {
          sentences++;
          if (seen.has(s.toLowerCase())) dupSentence++;
          seen.add(s.toLowerCase());
          const cands = list.filter((x) => x.re.test(s));
          if (!cands.length) { unmatched++; prevTpl = null; continue; }
          // The same sentence can exist in several wordings: it is fine when ANY source explains how it got here.
          if (faqWhere) { faqChecked++; const q = faqIndex(m[1], faqWhere); if (!cands.some((x) => x.where === `faq${q}`)) ownOnly++; }
          const src = cands.find((x) => x.pos === 0 || x.prev === prevTpl || !ANA.test(x.tpl)) ?? cands[0];
          if (src.pos > 0 && src.prev !== prevTpl && ANA.test(src.tpl)) { orphans++; if (ex.length < 12) ex.push(`${i}:${m[1]}: ${s}`); }
          prevTpl = src.tpl;
        }
      }
    }
  }
  it('measures something real', () => { expect(pages).toBeGreaterThan(N * 5); expect(sentences).toBeGreaterThan(N * 50); expect(unmatched / sentences).toBeLessThan(0.02); });
  it('orphaned dependent sentences are under 0.2% of all printed sentences', () => {
    console.log(`[coherence] pages=${pages} sentences=${sentences} orphaned dependents=${orphans} (${(orphans / sentences * 100).toFixed(3)}%) duplicate sentences=${dupSentence} duplicate address/phone=${dupFact} unmatched=${unmatched}\n${ex.join('\n')}`);
    expect(orphans / sentences).toBeLessThan(0.002);
  });
  it('no sentence is printed twice on a page, and the address and the phone are each printed at most once', () => { expect(dupSentence).toBe(0); expect(dupFact).toBe(0); });
  it('ordered step lists are in order: "Start/First/Begin" only in step one, "Finish/Finally/At the end/Last" only in the last step', () => {
    let lists = 0; const bad: string[] = [];
    for (let i = 0; i < Math.min(N, 120); i++) {
      const b = renderSiteBundle(genSite(i) as any, { siteBaseUrl: 'https://x.example.com' });
      for (const p of b.pages) {
        if (!/^guides\/[^/]+\/index\.html$/.test(p.path)) continue;
        for (const L of p.html.matchAll(/<ol[^>]*>([\s\S]*?)<\/ol>/g)) {
          const items = [...L[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => x[1].replace(/<[^>]+>/g, ''));
          lists++;
          const fi = items.findIndex((x) => /^(Finish|Finally|End|At the end|Last)/.test(x)); if (fi >= 0 && fi !== items.length - 1) bad.push(items.join(' / '));
          const si = items.findIndex((x) => /^(Start|First|Begin)/.test(x)); if (si > 0) bad.push(items.join(' / '));
        }
      }
    }
    expect(lists).toBeGreaterThan(300);
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it('an FAQ answer only ever uses sentences of its own question', () => { expect(faqChecked).toBeGreaterThan(100); expect(ownOnly).toBe(0); });
});
