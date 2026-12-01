// How alike two sites' guide pages are (plan 2026-11-29 section G, replaced 2026-11-30 after the Opus review). Measured on PROSE only: the page shell, the links, the chips, the "On this
// site" list and the Book button are stripped, and the shop name, the place, the address, the phone and the service titles are masked, so only the library's own sentences remain.
// The metric is the TWIN RATE: for every guide page, the highest Jaccard similarity (word 5-shingles) with the same topic's page on any OTHER site. An indexable page with a twin over 0.45
// is a near-copy Google could fold together, so the assertions are on INDEXABLE pages: at most 5% have such a twin and no pair is above 0.9. The numbers over ALL guide pages (indexable or not) are
// printed for information. The pairwise sentence share (the share of one site's guide sentences that also appear on a second site, averaged over pairs) must be at most 35%.
import { beforeAll, describe, expect, it } from 'vitest';
import { genSite, guidePagesOf, jaccard, pct, proseOf, rateAbove, sentenceShares, sharedSentenceShare, shingles, twinsOf, type GuidePage, type Twin } from './helpers/overlapKit';

const N_SITES = Number(process.env.GUIDE_OVERLAP_SITES ?? 500);

describe('the overlap metric', () => {
  it('shingles and Jaccard behave', () => {
    expect(jaccard(shingles('one two three four five six'), shingles('one two three four five six'))).toBe(1);
    expect(jaccard(shingles('one two three four five six'), shingles('alpha beta gamma delta epsilon zeta'))).toBe(0);
    expect(jaccard(shingles('a b c d e f g'), shingles('a b c d e x y'))).toBeCloseTo(1 / 5);
  });
  it('proseOf drops the shell, links, chips, the "On this site" list and the Book button, and masks the shop data', () => {
    const h = '<section class="ab-sec"><div class="ab-wrap"><a class="ab-back" href="/guides/">Back to guides</a><h1 class="ab-h1">Plan at Fresh Cuts</h1><div class="ab-copy ab-prose"><p>Visit <a href="/x/">Haircut</a> in Brooklyn, NY today</p></div><h3 class="ab-copy-h">On this site</h3><ul class="ab-copy"><li><a href="/s/">Skin Fade</a></li></ul><div class="ab-actions"><a class="ab-btn" href="/b">Book now</a></div><h2 class="ab-h2" style="margin-top:32px">More guides</h2><div class="ab-chips"><a class="ab-chip" href="/g/">Another guide</a></div></div></section>';
    expect(proseOf(h, ['Fresh Cuts', 'Brooklyn, NY'])).toBe('Plan at Visit in today');
  });
  it('the generator is deterministic and varied (streets, phones, hours, services, areas)', () => {
    expect(JSON.stringify(genSite(5))).toBe(JSON.stringify(genSite(5)));
    const sites = Array.from({ length: 60 }, (_, i) => genSite(i));
    expect(new Set(sites.map((s) => s.contact?.address)).size).toBeGreaterThan(55);
    expect(new Set(sites.map((s) => (s as any).phone)).size).toBeGreaterThan(55);
    expect(new Set(sites.map((s) => s.services.length)).size).toBeGreaterThan(4);
    expect(sites.some((s) => (s as any).seoGuides?.areas)).toBe(true);
  });
});

describe(`section G on ${N_SITES} generated sites (prose only, nearest neighbour of the same topic)`, () => {
  let pages: GuidePage[] = [];
  let indexable: GuidePage[] = [];
  let twinsAll: Twin[] = [];
  let twinsIdx: Twin[] = [];
  beforeAll(() => {
    for (let i = 0; i < N_SITES; i++) pages.push(...guidePagesOf(genSite(i), i));
    indexable = pages.filter((p) => p.indexable);
    twinsAll = twinsOf(pages);
    twinsIdx = twinsAll.filter((t) => t.page.indexable);
    const f = (t: Twin[]) => `pages=${t.length} p50=${pct(t.map((x) => x.best), 0.5).toFixed(3)} p90=${pct(t.map((x) => x.best), 0.9).toFixed(3)} p99=${pct(t.map((x) => x.best), 0.99).toFixed(3)} max=${Math.max(0, ...t.map((x) => x.best)).toFixed(3)} twin>0.45=${(rateAbove(t, 0.45) * 100).toFixed(1)}% pairs>0.9=${t.filter((x) => x.best > 0.9).length}`;
    console.log(`[overlap] INDEXABLE pages: ${f(twinsIdx)}`);
    console.log(`[overlap] ALL guide pages (info): ${f(twinsAll)}`);
    console.log(`[overlap] indexable guides per site: mean=${(indexable.length / N_SITES).toFixed(2)} of ${(pages.length / N_SITES).toFixed(1)} guide pages (incl. hub excluded); sites with none=${new Set(Array.from({ length: N_SITES }, (_, i) => i)).size - new Set(indexable.map((p) => p.site)).size}`);
  }, 600000);
  it('there are indexable pages to measure', () => { expect(twinsIdx.length).toBeGreaterThan(N_SITES * 0.9); });
  it('the median nearest-neighbour similarity of INDEXABLE pages is at most 0.25 and the maximum at most 0.45 (masked, prose only)', () => {
    expect(pct(twinsIdx.map((t) => t.best), 0.5)).toBeLessThanOrEqual(0.25);
    expect(Math.max(...twinsIdx.map((t) => t.best))).toBeLessThanOrEqual(0.45);
  });
  it('at most 5% of INDEXABLE guide pages have a same-topic twin above 0.45', () => { expect(rateAbove(twinsIdx, 0.45)).toBeLessThanOrEqual(0.05); });
  it('per page, the share of its sentences found on ONE other same-topic page is at most 0.55 at the 90th percentile (the any-site share is printed)', () => {
    const sh = sentenceShares(indexable);
    const one = sh.map((x) => x.one); const any = sh.map((x) => x.any);
    console.log(`[overlap] indexable pages, sentences found on ONE other page: p50=${pct(one, 0.5).toFixed(3)} p90=${pct(one, 0.9).toFixed(3)} max=${Math.max(...one).toFixed(3)}; on ANY other site: p50=${pct(any, 0.5).toFixed(3)} p90=${pct(any, 0.9).toFixed(3)}`);
    expect(pct(one, 0.9)).toBeLessThanOrEqual(0.55);
  });
  it('no pair of INDEXABLE guide pages of the same topic is above 0.9', () => { expect(twinsIdx.filter((t) => t.best > 0.9).length).toBe(0); });
  it('the pairwise sentence share (one site\'s guide sentences that also appear on a second site) is at most 35% on average', () => {
    const share = sharedSentenceShare(pages, N_SITES);
    console.log(`[overlap] pairwise shared sentence share: ${(share * 100).toFixed(1)}%`);
    expect(share).toBeLessThanOrEqual(0.35);
  });
}, 600000);
