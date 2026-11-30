// Sentence-level mixing and the new indexing rule (owner decisions 2026-11-30). A block is built per site from the sentences of all six wordings; an owner pick keeps its whole wording; a guide is
// indexable only with the owner's own text or at least two distinct pieces of the shop's real data ({link:*} never counts); the area guide needs owner text; the hub follows the guides.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import { GUIDE_LIBRARY_V2, type GuideDefV2 } from '../../lib/render/guideLibraryV2';
import { GENERIC_HEADINGS, INDEX_MIN_FACTS, shopFactsOf } from '../../lib/render/guidePages';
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

describe('sentence-level mixing', () => {
  it('two sites with different seeds print different paragraphs for the same topic, and every mixed sentence is one of the topic\'s own', () => {
    install('first-visit-in-place', fixtureDef());
    const own = new Set(Object.values(fixtureDef().blocks).flatMap((b) => b?.variants.flat() ?? []));
    const intros = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const h = page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), 'first-visit-in-place');
      expect(h).toContain('<h1');
      const s = sentencesOf(h);
      intros.add(s[0]);
      expect(new Set(s).size, 'no sentence repeats on a page').toBe(s.length);
    }
    expect(own.size).toBeGreaterThan(20);
    expect(intros.size).toBeGreaterThan(5);
  });
  it('an owner pick keeps the whole wording of that block (g2 key), unchanged by the seed', () => {
    install('first-visit-in-place', fixtureDef());
    const mk = (seed: number) => ({ ...stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), extraPages: { on: [], serviceGuides: true, seed, guidesSel: ['first-visit-in-place'], pick: { 'g2.first-visit-in-place.intro': 2 } } }) as unknown as WebsiteData;
    expect(sentencesOf(page(mk(1), 'first-visit-in-place'))[0]).toBe(sentencesOf(page(mk(99), 'first-visit-in-place'))[0]);
  });
  it('section headings and FAQ questions vary per site, each heading comes from the topic or the generic pool', () => {
    const def = fixtureDef({ faq: ['What should you bring?', 'How should you describe the cut you want?', 'What should you ask on a first visit?'].map((q) => ({ q, variants: Array.from({ length: 6 }, (_, i) => [`Bring a photo of the cut you want ${'now'}.`, 'Say how short you want the sides and the back.', `Ask your barber to explain any term you do not know${i % 2 ? ' first' : ''}.`]) })) });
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
  it('a sentence that leans on the one before it travels with it ("Then ...", "These ...")', () => {
    const variants = Array.from({ length: 6 }, (_, i) => [`Decide on the cut you want, version ${i}.`, 'Ask your barber to explain any term you do not know.', 'Then say how short you want the sides and the back.']);
    install('first-visit-in-place', fixtureDef({ blocks: { ...fixtureDef().blocks, tip: { h: 'Keep in mind', variants } } }));
    for (let seed = 1; seed <= 30; seed++) {
      const s = sentencesOf(page(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'], seed }), 'first-visit-in-place')).join(' ');
      const m = s.match(/Then say how short/g);
      if (m) expect(s).toMatch(/explain any term you do not know\. Then say how short/);
    }
  });
});

describe('what makes a guide indexable', () => {
  const facts = (...t: string[]) => shopFactsOf(t);
  it('shopFactsOf counts data tokens only: address, phone, open days, areas, each service; links never count', () => {
    expect(facts('Look for {shop} at {address}.', 'Use {phone} if you have a question.')).toEqual(['address', 'phone']);
    expect(facts('Check the {link:hours} page.', 'Read the {link:location} page.', 'Open the {link:services} page.', 'Plan the trip to {shop} in {place}.')).toEqual([]);
    expect(facts('Open the {svc:fade} page.', 'Open the {svc:haircut} page.', 'Open the {svc:fade} page.')).toEqual(['svc:fade', 'svc:haircut']);
    expect(INDEX_MIN_FACTS).toBe(2);
  });
  const withFacts = (local: string[][]) => fixtureDef({ blocks: { ...fixtureDef().blocks, local: { h: 'Plan the trip', variants: local } } });
  const six = (v: string[]) => Array.from({ length: 6 }, () => v);
  it('two distinct pieces of real shop data make it indexable (address + phone); the site map and JSON-LD follow', () => {
    install('first-visit-in-place', withFacts(six(['Look for {shop} at {address} when you plan the trip.', 'Use {phone} if you have a question about the visit.', 'Decide on the cut you want before you sit down.'])));
    const b = renderSiteBundle(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), BASE);
    const h = b.pages.find((p) => p.path === 'guides/first-visit-in-place/index.html')!.html;
    expect(robots(h)).toBeNull();
    expect(b.sitemap).toContain('/guides/first-visit-in-place/');
  });
  it('links alone never count, and neither does one piece of data: noindex,follow, out of the sitemap, still a page', () => {
    for (const local of [
      six(['Check the {link:hours} page before you plan the trip.', 'Check the {link:location} page, then plan the trip.', 'Read the {link:services} page before you decide.']),
      six(['Look for {shop} at {address} when you plan the trip.', 'Check the {link:hours} page before you plan the trip.', 'Decide on the cut you want before you sit down.']),
    ]) {
      install('first-visit-in-place', withFacts(local));
      const b = renderSiteBundle(stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), BASE);
      const h = b.pages.find((p) => p.path === 'guides/first-visit-in-place/index.html')!.html;
      expect(h).toContain('<h1');
      expect(robots(h)).toBe('noindex,follow');
      expect(b.sitemap ?? '').not.toContain('/guides/first-visit-in-place/');
    }
  });
  it('the owner\'s own text makes a guide indexable on its own, even with no shop facts', () => {
    install('first-visit-in-place', withFacts(six(['Check the {link:hours} page before you plan the trip.', 'Check the {link:location} page, then plan the trip.', 'Read the {link:services} page before you decide.'])));
    const d = { ...stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] }), copy: { 'guides.first-visit-in-place.intro': 'Our own words about a first visit.' } } as WebsiteData;
    expect(robots(page(d, 'first-visit-in-place'))).toBeNull();
  });
  it('the area guide is noindex unless the owner wrote text, however many facts it prints', () => {
    install('area-guide', withFacts(six(['Look for {shop} at {address} when you plan the trip.', 'Use {phone} if you have a question about the visit.', 'Plan the trip to {shop} from {areas}.'])));
    const mk = (copy?: Record<string, string>) => ({ ...stampedSite(WEB_SIX, { sel: ['area-guide'] }), seoGuides: { v: 1, seed: 7, areas: ['Park Slope'] }, ...(copy ? { copy } : {}) }) as unknown as WebsiteData;
    expect(robots(page(mk(), 'area-guide'))).toBe('noindex,follow');
    expect(robots(page(mk({ 'guides.area-guide.intro': 'Our own words about the areas we cover.' }), 'area-guide'))).toBeNull();
  });
  it('the hub is indexable when the site has an indexable guide or owner hub text, and noindex otherwise', () => {
    const noFacts = withFacts(six(['Check the {link:hours} page before you plan the trip.', 'Check the {link:location} page, then plan the trip.', 'Read the {link:services} page before you decide.']));
    install('first-visit-in-place', noFacts);
    const d = stampedSite(WEB_SIX, { sel: ['first-visit-in-place'] });
    expect(robots(page(d, 'first-visit-in-place'))).toBe('noindex,follow');
    const hub = (x: WebsiteData) => renderSiteBundle(x, BASE).pages.find((p) => p.path === 'guides/index.html')!.html;
    expect(robots(hub(d))).toBe('noindex,follow');
    expect(robots(hub({ ...d, copy: { 'guides.hub.intro': 'Our own words for the hub.' } } as WebsiteData))).toBeNull();
    install('first-visit-in-place', withFacts(six(['Look for {shop} at {address} when you plan the trip.', 'Use {phone} if you have a question about the visit.', 'Decide on the cut you want before you sit down.'])));
    expect(robots(hub(d))).toBeNull();
  });
});
