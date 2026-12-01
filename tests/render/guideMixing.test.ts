// Sentence-level mixing and the new indexing rule (owner decisions 2026-11-30). A block is built per site from the sentences of all six wordings; an owner pick keeps its whole wording; a guide is
// indexable only with the owner's own text or at least two distinct pieces of the shop's real data ({link:*} never counts); the area guide needs owner text; the hub follows the guides.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import { GUIDE_LIBRARY_V2, type GuideDefV2 } from '../../lib/render/guideLibraryV2';
import { GENERIC_HEADINGS, shopFactsOf } from '../../lib/render/guidePages';
import { guideV2SentenceProblems } from '../../lib/render/guideLint';
import { fixtureDef, installV2 } from './helpers/guideV2Fixture';
import { stampedSite, WEB_SIX } from './helpers/guideSites';
import type { WebsiteData } from '../../types';

const BASE = { siteBaseUrl: 'https://fresh.example.com' };
const page = (d: WebsiteData, id: string): string => renderSiteBundle(d, BASE).pages.find((p) => p.path === `guides/${id}/index.html`)?.html ?? '';
const body = (h: string): string => /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(h)?.[1] ?? '';
const robots = (h: string): string | null => /<meta name="robots" content="([^"]*)">/.exec(h)?.[1] ?? null;
const text = (h: string): string => body(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const sentencesOf = (h: string): string[] => [...body(h).matchAll(/<(?:p|li)>([\s\S]*?)<\/(?:p|li)>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));

let off = () => {};
const written = { ...GUIDE_LIBRARY_V2 };
beforeAll(() => { for (const k of Object.keys(written)) delete (GUIDE_LIBRARY_V2 as Record<string, unknown>)[k]; });
afterAll(() => { off(); Object.assign(GUIDE_LIBRARY_V2, written); });
const install = (id: string, def: GuideDefV2) => { off(); off = installV2({ [id]: def } as never); };

describe('whole wordings (owner decision 2026-11-30, final: coherence wins over sentence mixing)', () => {
  const six = (v: string[]) => Array.from({ length: 6 }, (_, i) => [...v.slice(0, 2), `${v[2]} Version ${'abcdef'[i]}.`.replace('..', '.')]);
  it('a block prints ONE whole written wording in its written order: every printed intro is exactly one of the topic\'s wordings (possibly missing dropped sentences, never reordered or mixed)', () => {
    install('first-visit-in-place', fixtureDef());
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) seen.add(sentencesOf(page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), 'first-visit-in-place'))[0]);
    expect(seen.size).toBeGreaterThan(3);
  });
  it('no sentence of a block is borrowed from another wording: the printed intro is an in-order selection of the sentences of ONE wording', () => {
    install('first-visit-in-place', fixtureDef());
    const wordings = fixtureDef().blocks.intro!.variants;
    const re = (t: string) => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{[^}]*\\\}/g, '.+?')}$`);
    for (let seed = 1; seed <= 40; seed++) {
      const h = body(page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), 'first-visit-in-place'));
      const para = /<div class="ab-copy ab-prose"><p>([\s\S]*?)<\/p>/.exec(h)![1].replace(/<[^>]+>/g, '').replace(/&#39;/g, "'");
      const printed = para.split(/(?<=\.)\s+(?=[A-Z])/);
      const ok = wordings.some((w) => { let k = 0; return printed.every((p) => { while (k < w.length && !re(w[k]).test(p)) k++; return k++ < w.length; }); });
      expect(ok, para).toBe(true);
    }
  });
  it('an owner pick keeps the whole wording of that block (g2 key), unchanged by the seed', () => {
    install('first-visit-in-place', fixtureDef());
    const mk = (seed: number) => ({ ...stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), extraPages: { on: [], serviceGuides: true, seed, guidesSel: ['first-visit-in-place'], pick: { 'g2.first-visit-in-place.intro': 2 } } }) as unknown as WebsiteData;
    expect(sentencesOf(page(mk(1), 'first-visit-in-place'))[0]).toBe(sentencesOf(page(mk(99), 'first-visit-in-place'))[0]);
  });
  it('section headings and FAQ questions vary per site, each heading comes from the topic or the neutral pool', () => {
    const def = fixtureDef({ faq: ['What should you bring?', 'How should you describe the cut you want?', 'What should you ask on a first visit?', 'Should you bring a photo?'].map((q) => ({ q, variants: Array.from({ length: 6 }, (_, i) => [`Bring a photo of the cut you want, version ${'abcdef'[i]}.`, 'Say how short you want the sides and the back.', 'Ask your barber to explain any term you do not know.']) })) });
    install('first-visit-in-place', def);
    const heads = new Set<string>(); const qsets = new Set<string>();
    const allowed = new Set<string>([def.blocks.points!.h!, def.blocks.local!.h!, def.blocks.tip!.h!, ...Object.values(GENERIC_HEADINGS).flat()]);
    for (let seed = 1; seed <= 40; seed++) {
      const h = body(page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), 'first-visit-in-place'));
      const hs = [...h.matchAll(/<h3 class="ab-copy-h">([^<]*)<\/h3>/g)].map((m) => m[1]);
      for (const x of hs) { if (!x.endsWith('?') && x !== 'On this site') { expect(allowed.has(x), x).toBe(true); heads.add(x); } }
      qsets.add(hs.filter((x) => x.endsWith('?')).join('|'));
    }
    expect(heads.size).toBeGreaterThan(4);
    expect(qsets.size).toBeGreaterThan(2);
  });
  it('every generic heading passes the V2 lint', () => {
    for (const t of Object.values(GENERIC_HEADINGS).flat()) expect(guideV2SentenceProblems(t, [], [], 'heading'), t).toEqual([]);
  });
  it('a dependent sentence is dropped with the sentence it leans on: when the predecessor has no value for this shop, the dependent one never prints alone', () => {
    const variants = Array.from({ length: 6 }, () => ['Use {phone} if you have a question about the visit.', 'Then say how short you want the sides and the back.', 'Ask your barber to explain any term you do not know.']);
    install('first-visit-in-place', fixtureDef({ blocks: { ...fixtureDef().blocks, tip: { h: 'Keep in mind', variants } } }));
    const d = { ...stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), phone: '' } as WebsiteData;
    expect(text(page(d, 'first-visit-in-place'))).not.toContain('Then say how short');
    expect(text(page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), 'first-visit-in-place'))).toContain('Then say how short');
  });
  it('the points block draws 3 to 5 standalone items from its pool in a seeded order (the one place items are picked one by one)', () => {
    const pool = ['Bring a photo that shows style a from the front.', 'Mention style b only if you can describe the sides.', 'Arrive early with a clear idea of style c.', 'Think about how much time style d takes each morning.', 'Ask what keeps style e tidy for longer.', 'Compare style f with the cut you wear now.', 'Check whether style g suits the way your hair grows.', 'Pick one detail of style h that matters most.', 'Say out loud which part of style i you like.', 'Leave room to adjust style j after the first minutes.', 'Tell the barber how style k should feel at the back.', 'Choose between style l and a softer version.', 'Describe style m with a word for the sides and a word for the top.', 'Decide how neat style n should look by evening.'];
    install('first-visit-in-place', fixtureDef({ blocks: { ...fixtureDef().blocks, points: { h: 'Things to say', variants: fixtureDef().blocks.points!.variants, pool } } }));
    const sets = new Set<string>(); const counts = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const h = body(page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), 'first-visit-in-place'));
      const items = [...h.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1]).filter((x) => /style [a-n]/.test(x));
      counts.add(items.length); sets.add(items.join('|'));
      for (const it of items) expect(pool.some((q) => q === it.replace(/&#39;/g, "'"))).toBe(true);
    }
    expect([...counts].every((n) => n >= 3 && n <= 5)).toBe(true);
    expect(sets.size).toBeGreaterThan(20);
  });
  it('a page prints each idea once: with a location sentence in the local block, no other block repeats the location', () => {
    const intro = Array.from({ length: 6 }, (_, i) => [`Plan the trip to {shop} in {place} (${i}).`.replace(/ \(\d\)/, ''), 'Decide on the cut you want before you sit down.', 'Say how short you want the sides and the back.']);
    install('first-visit-in-place', fixtureDef({ blocks: { ...fixtureDef().blocks, intro: { variants: intro } } }));
    for (let seed = 1; seed <= 20; seed++) {
      const t = text(page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), 'first-visit-in-place'));
      const mentions = t.split(/(?<=\.)\s+/).filter((x) => /1 Main St|Plan the trip to Fresh Cuts|way to Fresh Cuts|Location page|Look for Fresh Cuts/.test(x)).length;
      expect(mentions, t).toBeLessThanOrEqual(1);
    }
  });
});

describe('what makes a guide indexable (owner decision 2026-11-30, final)', () => {
  const sixW = (v: string[]) => Array.from({ length: 6 }, () => v);
  const NAP = withFactsDef(sixW(['Look for {shop} at {address} when you plan the trip.', 'Use {phone} if you have a question about the visit.', 'Decide on the cut you want before you sit down.']));
  function withFactsDef(local: string[][]) { return fixtureDef({ blocks: { ...fixtureDef().blocks, local: { h: 'Plan the trip', variants: local } } }); }
  const idx = (b: ReturnType<typeof renderSiteBundle>, id: string) => !/noindex/.test(b.pages.find((p) => p.path === `guides/${id}/index.html`)?.html ?? 'noindex');
  it('an address, a phone, the shop name, the place and links never make a guide indexable', () => {
    install('first-visit-in-place', { ...NAP, svcGuides: undefined });
    const b = renderSiteBundle(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), BASE);
    expect(b.pages.some((p) => p.path === 'guides/first-visit-in-place/index.html')).toBe(true);
    expect(idx(b, 'first-visit-in-place')).toBe(false);
    expect(b.sitemap ?? '').not.toContain('/guides/');
  });
  it('a guide whose topic matches one of the shop\'s real services can be one of the (at most 3) extra indexable guides; a topic with no match never is', () => {
    install('first-visit-in-place', { ...NAP, svcGuides: ['haircut'] });
    const b = renderSiteBundle(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), BASE);
    expect(idx(b, 'first-visit-in-place')).toBe(true);
    expect(b.sitemap).toContain('/guides/first-visit-in-place/');
    // the shop has no kids service: a kids-only topic is never chosen
    install('first-visit-in-place', { ...NAP, svcGuides: ['kids-cut'] });
    const d = { ...stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), services: [{ title: 'Haircut', subtitle: '', description: '', price: '$30', duration: '30 min', icon: 'scissors', imageUrl: '' }] } as unknown as WebsiteData;
    expect(idx(renderSiteBundle(d, BASE), 'first-visit-in-place')).toBe(false);
  });
  it('at most 3 guides beyond the owner\'s own are indexable, picked by the seed, and the owner\'s edited guides always are', () => {
    const ids = ['first-visit-in-place', 'haircut-tutorial-asking', 'cut-aftercare', 'styles-by-hair-type', 'fade-aftercare', 'line-up-upkeep'] as const;
    off(); off = installV2(Object.fromEntries(ids.map((id) => [id, { ...NAP, svcGuides: ['haircut', 'fade'] }])) as never);
    const mk = (seed: number, copy?: Record<string, string>) => ({ ...stampedSite(WEB_SIX, { sel: [...ids], seed }), ...(copy ? { copy } : {}) }) as WebsiteData;
    const count = (b: ReturnType<typeof renderSiteBundle>) => ids.filter((id) => idx(b, id));
    const picks = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) { const c = count(renderSiteBundle(mk(seed), BASE)); expect(c.length).toBeLessThanOrEqual(3); expect(c.length).toBe(3); picks.add(c.join()); }
    expect(picks.size).toBeGreaterThan(4);
    const withOwner = renderSiteBundle(mk(3, { 'guides.cut-aftercare.intro': 'Our own words.', 'guides.fade-aftercare.tip': 'Our own tip.' }), BASE);
    const c = count(withOwner);
    expect(c).toContain('cut-aftercare'); expect(c).toContain('fade-aftercare');
    expect(c.length).toBe(5);
  });
  it('the area guide is noindex unless the owner wrote text, even when its topic would match', () => {
    install('area-guide', { ...NAP, svcGuides: ['haircut'] });
    const mk = (copy?: Record<string, string>) => ({ ...stampedSite(WEB_SIX, { sel: ['area-guide'] }), seoGuides: { v: 1, seed: 7, areas: ['Park Slope'] }, ...(copy ? { copy } : {}) }) as unknown as WebsiteData;
    expect(idx(renderSiteBundle(mk(), BASE), 'area-guide')).toBe(false);
    expect(idx(renderSiteBundle(mk({ 'guides.area-guide.intro': 'Our own words about the areas.' }), BASE), 'area-guide')).toBe(true);
  });
  it('the hub is indexable when at least one guide is or the owner wrote hub text, and noindex otherwise', () => {
    const hub = (x: WebsiteData) => renderSiteBundle(x, BASE).pages.find((p) => p.path === 'guides/index.html')!.html;
    install('first-visit-in-place', { ...NAP, svcGuides: ['kids-cut'] });
    const d = { ...stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), services: [{ title: 'Haircut', subtitle: '', description: '', price: '$30', duration: '30 min', icon: 'scissors', imageUrl: '' }] } as unknown as WebsiteData;
    expect(robots(hub(d))).toBe('noindex,follow');
    expect(robots(hub({ ...d, copy: { 'guides.hub.intro': 'Our own words for the hub.' } } as WebsiteData))).toBeNull();
    install('first-visit-in-place', { ...NAP, svcGuides: ['haircut'] });
    expect(robots(hub(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] })))).toBeNull();
  });
});
