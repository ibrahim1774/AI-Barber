// The `seoGuides` stamp and the stamped gate (plan 2026-11-29, sections D, E1 and I1). The renderer reads ONLY the stamp: no environment, no flag.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import { buildPageSet } from '../../lib/render/pages';
import { GUIDE_ADDED_CAP, cleanSeoGuides, inheritSeoGuides, guideSettings, guidesApply, guidesV2On, planGuides, seededOrder, seedOf, seoGuidesOf, stampSeoGuides } from '../../lib/render/guidePages';
import { GUIDE_ALL_IDS, GUIDE_PAGE_IDS, GUIDE_V2_IDS } from '../../lib/render/guideIds';
import { fnv1a } from '../../lib/render/guides';
import { searchPagesOn } from '../../lib/pagesV2';
import { GUIDE_LIBRARY_V2 } from '../../lib/render/guideLibraryV2';
import { fixtureDef, installV2 } from './helpers/guideV2Fixture';
import { IOS_SIX, plainSite, PRE_V2_SIX, stampedSite, svc, WEB_SIX, WEB_THREE, type SiteSpec } from './helpers/guideSites';
import type { WebsiteData } from '../../types';

const BASE = { siteBaseUrl: 'https://fresh.example.com' };
const bundle = (d: WebsiteData) => renderSiteBundle(d, BASE);
const paths = (d: WebsiteData) => bundle(d).pages.map((p) => p.path);
const guideFiles = (d: WebsiteData) => paths(d).filter((p) => p.startsWith('guides/'));
const stable = (d: WebsiteData) => bundle(d).pages.map((p) => ({ path: p.path, html: p.html.replace(/published-at" content="\d+"/, '') }));
const robots = (h: string) => /<meta name="robots" content="([^"]*)">/.exec(h)?.[1] ?? null;
const plan = (d: WebsiteData) => planGuides(d, buildPageSet(d));

describe('a stamped site reaches 21 pages whatever its origin', () => {
  const cases: [string, SiteSpec, number][] = [['web, 3 services', WEB_THREE, 21], ['web, 6 services', WEB_SIX, 21], ['unmarked iPhone, 6 services', IOS_SIX, 21], ['pre-pages-v2 multi-page', PRE_V2_SIX, 21]];
  for (const [name, spec, want] of cases) {
    it(name, () => {
      expect(paths(stampedSite(spec)).length).toBe(want);
      expect(guideFiles(stampedSite(spec)).length).toBeGreaterThan(1);
      expect(guideFiles(stampedSite(spec))[0]).toBe('guides/index.html');
    });
  }
  it('the unmarked iPhone site and the pre-v2 site stay below 21 and get no guide without the stamp', () => {
    expect(paths(plainSite(IOS_SIX)).length).toBe(13);
    expect(paths(plainSite(PRE_V2_SIX)).length).toBe(11);
    expect(guideFiles(plainSite(IOS_SIX))).toEqual([]);
    expect(guideFiles(plainSite(PRE_V2_SIX))).toEqual([]);
  });
  it('the stamp adds only guide pages: every other page path is the same, in the same order', () => {
    for (const spec of [WEB_SIX, IOS_SIX, PRE_V2_SIX]) {
      const before = paths(plainSite(spec));
      const after = paths(stampedSite(spec));
      expect(after.filter((p) => !p.startsWith('guides/'))).toEqual(before.filter((p) => !p.startsWith('guides/')));
    }
  });
  it('searchPagesOn is not widened: an unmarked iPhone site keeps its FAQ page and is still not a search-pages site', () => {
    const d = stampedSite(IOS_SIX);
    expect(searchPagesOn(d)).toBe(false);
    expect(paths(d)).toContain('faq/index.html');
    expect(bundle(d).robots).toBeNull(); // robots.txt stays with the seoV2 sites
  });
  it('it never needs pages v2 or the web origin: guidesV2On is true for a pre-v2 site, and the old gate alone is false there', () => {
    const d = stampedSite(PRE_V2_SIX);
    expect(guidesV2On(d, buildPageSet(d))).toBe(true);
    const u = plainSite(PRE_V2_SIX);
    expect(guidesApply(u, buildPageSet(u))).toBe(false);
  });
});

describe('the gate still keeps some sites out', () => {
  it('a single-page site stays single page, byte for byte, stamped or not (owner decision 2026-11-29)', () => {
    const d = { ...plainSite(WEB_SIX), pages: undefined, multiPage: false } as unknown as WebsiteData;
    expect(stable({ ...d })).toEqual(stable({ ...d, seoGuides: { v: 1, seed: 7 } } as WebsiteData));
    expect(paths({ ...d, seoGuides: { v: 1, seed: 7 } } as WebsiteData)).toEqual(['index.html']);
  });
  it('a non-barber niche is unchanged, byte for byte', () => {
    const d = { ...plainSite(WEB_SIX), niche: 'nails' } as unknown as WebsiteData;
    expect(stable({ ...d, seoGuides: { v: 1, seed: 7 } } as WebsiteData)).toEqual(stable(d));
  });
  it('a site with nothing but Home is unchanged', () => {
    const d = { ...plainSite(WEB_SIX), services: [], hours: [], phone: '', bookingUrl: '', contact: { address: '', email: '' } } as unknown as WebsiteData;
    expect(stable({ ...d, seoGuides: { v: 1, seed: 7 } } as WebsiteData)).toEqual(stable(d));
  });
  it('a stamp that is not version 1 or has no integer seed is no stamp at all', () => {
    for (const bad of [{ v: 2, seed: 7 }, { v: 1 }, { v: 1, seed: 1.5 }, { v: 1, seed: '7' }, [], 'x', 7, null]) {
      const d = { ...plainSite(IOS_SIX), seoGuides: bad } as unknown as WebsiteData;
      expect(seoGuidesOf(d)).toBeNull();
      expect(stable(d)).toEqual(stable(plainSite(IOS_SIX)));
    }
  });
});

describe('the owner stays in control', () => {
  const ids = (d: WebsiteData) => plan(d)!.shown;
  it('extraPages.guidesOff switches a stamped site off', () => {
    const d = stampedSite(WEB_SIX); (d.extraPages as { guidesOff?: boolean }).guidesOff = true;
    expect(guideFiles(d)).toEqual([]);
  });
  it('seoGuides.off switches off a site that has no extraPages (the pre-v2 control)', () => {
    const d = stampedSite(PRE_V2_SIX); (d.seoGuides as { off?: boolean }).off = true;
    expect(guideFiles(d)).toEqual([]);
    expect(guideSettings(d).off).toBe(true);
  });
  it('seoGuides.hidden hides a guide that keeps its slot (not backfilled), on a site without extraPages', () => {
    const d = stampedSite(PRE_V2_SIX);
    const first = ids(d)[0];
    (d.seoGuides as { hidden?: string[] }).hidden = [first];
    expect(ids(d)).not.toContain(first);
    expect(guideFiles(d).length).toBe(guideFiles(stampedSite(PRE_V2_SIX)).length - 1);
    expect(paths(d)).not.toContain(`guides/${first}/index.html`);
  });
  it('extraPages wins over the stamp where it carries the field: guidesHidden [] un-hides what seoGuides.hidden hid', () => {
    const d = stampedSite(WEB_SIX); (d.seoGuides as { hidden?: string[] }).hidden = ['hair-types'];
    (d.extraPages as { guidesHidden?: string[] }).guidesHidden = [];
    expect(guideSettings(d).hidden.size).toBe(0);
  });
  it('an owner who hid every guide the old selection offered still gets none, stamped or not', () => {
    for (const stamp of [false, true]) {
      const d = stampedSite(WEB_SIX); if (!stamp) delete (d as { seoGuides?: unknown }).seoGuides;
      (d.extraPages as { guidesHidden?: string[] }).guidesHidden = [...GUIDE_PAGE_IDS.slice(0, 17)];
      expect(guideFiles(d), `stamp ${stamp}`).toEqual([]);
    }
  });
  it('a stored selection comes first and the rest follow in the seeded order', () => {
    const d = stampedSite(WEB_SIX); (d.extraPages as { guidesSel?: string[] }).guidesSel = ['new-barber', 'face-shape'];
    expect(ids(d).slice(0, 2)).toEqual(['new-barber', 'face-shape']);
  });
});

describe('the topics a stamped site shows', () => {
  it('are a seeded shuffle: the plan is the same on every call, differs between seeds, and always fills the cap', () => {
    const a = ids(stampedSite(WEB_SIX, { seed: 1 }));
    expect(ids(stampedSite(WEB_SIX, { seed: 1 }))).toEqual(a);
    const sets = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) { const p = plan(stampedSite(WEB_SIX, { seed }))!; expect(p.shown.length).toBe(p.added - 1); expect(p.added).toBeLessThanOrEqual(GUIDE_ADDED_CAP); sets.add([...p.shown].sort().join('|')); }
    expect(sets.size).toBeGreaterThan(5);
    function ids(d: WebsiteData) { return plan(d)!.shown; }
  });
  it('seedOf: extraPages.seed wins, then the stamp, then 0', () => {
    expect(seedOf({ extraPages: { on: [], seed: 5 }, seoGuides: { v: 1, seed: 9 } } as unknown as WebsiteData)).toBe(5);
    expect(seedOf({ seoGuides: { v: 1, seed: 9 } } as unknown as WebsiteData)).toBe(9);
    expect(seedOf({} as WebsiteData)).toBe(0);
  });
  it('seededOrder is a stable permutation', () => {
    const o = seededOrder(GUIDE_ALL_IDS, 42);
    expect(o).toHaveLength(GUIDE_ALL_IDS.length);
    expect(new Set(o).size).toBe(GUIDE_ALL_IDS.length);
    expect(seededOrder(GUIDE_ALL_IDS, 42)).toEqual(o);
    expect(seededOrder(GUIDE_ALL_IDS, 43)).not.toEqual(o);
  });
  it('a V2-only topic with no written content is never planned (only the written ones can be); the V1 text of a V1 topic is used', () => {
    const written = Object.keys(GUIDE_LIBRARY_V2);
    for (let seed = 1; seed <= 30; seed++) for (const id of plan(stampedSite(WEB_SIX, { seed }))!.shown) if ((GUIDE_V2_IDS as readonly string[]).includes(id)) expect(written).toContain(id);
  });
  describe('with test content installed', () => {
    let remove = () => {};
    const writtenTopics = { ...GUIDE_LIBRARY_V2 };
    beforeAll(() => { for (const k of Object.keys(writtenTopics)) delete (GUIDE_LIBRARY_V2 as Record<string, unknown>)[k]; remove = installV2({ 'cut-aftercare': fixtureDef(), 'area-guide': fixtureDef({ when: 'areas' }) }); });
    afterAll(() => { remove(); Object.assign(GUIDE_LIBRARY_V2, writtenTopics); });
    it('a V2 topic joins the pool, and is chosen first when the owner selects it', () => {
      const d = stampedSite(WEB_SIX, { sel: ['cut-aftercare'] });
      expect(plan(d)!.shown[0]).toBe('cut-aftercare');
      expect(guideFiles(d)).toContain('guides/cut-aftercare/index.html');
    });
    it('area-guide exists only when the owner typed areas, never otherwise, and only once', () => {
      for (let seed = 1; seed <= 30; seed++) expect(plan(stampedSite(WEB_SIX, { seed }))!.shown).not.toContain('area-guide');
      const withAreas = (seed: number) => ({ ...stampedSite(WEB_SIX, { seed, sel: ['area-guide'] }), seoGuides: { v: 1, seed, areas: ['Park Slope', 'Williamsburg'] } }) as WebsiteData;
      const p = plan(withAreas(3))!;
      expect(p.shown.filter((x) => x === 'area-guide')).toHaveLength(1);
      expect(p.shown[0]).toBe('area-guide');
    });
    it('an unstamped site never offers a V2 topic, even when the owner selection names it', () => {
      const d = plainSite(WEB_SIX); (d.extraPages as { guidesSel?: string[] }).guidesSel = ['cut-aftercare'];
      expect(plan(d)!.shown).not.toContain('cut-aftercare');
    });
    it('removing the content removes the topic again', () => { remove(); expect(plan(stampedSite(WEB_SIX, { sel: ['cut-aftercare'] }))!.shown).not.toContain('cut-aftercare'); });
  });
});

describe('cleanSeoGuides and stampSeoGuides', () => {
  it('keeps up to 3 valid neighbourhood names: plain, no digits, at most 40 characters, distinct', () => {
    const c = cleanSeoGuides({ v: 1, seed: 3, areas: ['Park Slope', 'park slope', 'Zone 5', '', 'A'.repeat(41), 'Williamsburg', 'Red Hook', 'Bushwick', '<b>x</b>', 42] });
    expect(c?.areas).toEqual(['Park Slope', 'Williamsburg', 'Red Hook']);
  });
  it('keeps known hidden ids once and off only when true; drops everything else', () => {
    expect(cleanSeoGuides({ v: 1, seed: 3, hidden: ['new-barber', 'new-barber', 'nope', 7], off: 'yes', extra: 1 })).toEqual({ v: 1, seed: 3, hidden: ['new-barber'] });
    expect(cleanSeoGuides({ v: 1, seed: 3, off: true })).toEqual({ v: 1, seed: 3, off: true });
  });
  it('stamp on: seed = fnv1a(slug), the same on every publish, owner fields kept (cleaned), a client seed ignored', () => {
    const a = stampSeoGuides({ shopName: 'x' } as WebsiteData, true, 'fresh-cuts');
    expect(a.seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts') });
    expect(stampSeoGuides(a, true, 'fresh-cuts')).toEqual(a);
    const b = stampSeoGuides({ seoGuides: { v: 1, seed: 999, areas: ['Park Slope'], hidden: ['new-barber'], off: true } } as unknown as WebsiteData, true, 'fresh-cuts');
    expect(b.seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts'), areas: ['Park Slope'], hidden: ['new-barber'], off: true });
    expect(stampSeoGuides({ seoGuides: 'junk' } as unknown as WebsiteData, true, 'fresh-cuts').seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts') });
  });
  it('an incoming copy with no seoGuides key inherits the owner fields of the STORED stamp (an older app never wipes what an admin set); one that carries the key replaces them', () => {
    const stored = { seoGuides: { v: 1, seed: 1, off: true, hidden: ['new-barber'], areas: ['Park Slope'] } };
    expect(stampSeoGuides({ shopName: 'x' } as WebsiteData, true, 'fresh-cuts', stored).seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts'), off: true, hidden: ['new-barber'], areas: ['Park Slope'] });
    expect(stampSeoGuides({ seoGuides: { v: 1, seed: 9 } } as unknown as WebsiteData, true, 'fresh-cuts', stored).seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts') });
    expect(stampSeoGuides({ shopName: 'x' } as WebsiteData, false, 'fresh-cuts', stored).seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts'), off: true, hidden: ['new-barber'], areas: ['Park Slope'], active: false });
  });
  it('inheritSeoGuides (every non-owner writer): the stored stamp is kept, the client\'s is ignored, no stamp stays no stamp', () => {
    const stored = { seoGuides: { v: 1, seed: 4, off: true } };
    expect(inheritSeoGuides({ a: 1, seoGuides: { v: 1, seed: 99 } } as any, stored).seoGuides).toEqual({ v: 1, seed: 4, off: true });
    expect(inheritSeoGuides({ a: 1 } as any, stored).seoGuides).toEqual({ v: 1, seed: 4, off: true });
    expect('seoGuides' in inheritSeoGuides({ a: 1, seoGuides: { v: 1, seed: 99 } } as any, null)).toBe(false);
    expect('seoGuides' in inheritSeoGuides({ a: 1, seoGuides: { v: 1, seed: 99 } } as any, { seoGuides: 'junk' })).toBe(false);
    const d = { a: 1 } as any;
    expect(inheritSeoGuides(d, null)).toBe(d);
  });
  it('stamp off with owner fields: the stamp is KEPT but inactive (areas / hidden / off survive, nothing is switched on); with none it is removed', () => {
    const owned = stampSeoGuides({ seoGuides: { v: 1, seed: 9, areas: ['Park Slope'], hidden: ['new-barber'], off: true } } as unknown as WebsiteData, false, 'fresh-cuts');
    expect(owned.seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts'), areas: ['Park Slope'], hidden: ['new-barber'], off: true, active: false });
    const back = stampSeoGuides(owned, true, 'fresh-cuts');
    expect(back.seoGuides).toEqual({ v: 1, seed: fnv1a('fresh-cuts'), areas: ['Park Slope'], hidden: ['new-barber'], off: true });
    expect(stampSeoGuides({ shopName: 'x' } as WebsiteData, false, 'fresh-cuts', { seoGuides: { v: 1, seed: 1, areas: ['Park Slope'] } }).seoGuides).toMatchObject({ areas: ['Park Slope'], active: false });
    // an inactive stamp renders like no stamp (the old gate decides), and its off / hidden still apply
    const d = { ...plainSite(IOS_SIX), seoGuides: { v: 1, seed: 7, areas: ['Park Slope'], active: false } } as WebsiteData;
    expect(seoGuidesOf(d)).toBeNull();
    expect(stable(d)).toEqual(stable(plainSite(IOS_SIX)));
    expect(guideSettings({ seoGuides: { v: 1, seed: 7, hidden: ['new-barber'], off: true, active: false } } as unknown as WebsiteData).off).toBe(true);
    expect(inheritSeoGuides({ a: 1 } as any, { seoGuides: { v: 1, seed: 4, off: true, active: false } }).seoGuides).toEqual({ v: 1, seed: 4, off: true, active: false });
  });
  it('stamp off: the stamp is removed; a copy with none is returned as is', () => {
    const d = { shopName: 'x' } as WebsiteData;
    expect(stampSeoGuides(d, false, 'fresh-cuts')).toBe(d);
    const s = stampSeoGuides(d, true, 'fresh-cuts');
    const off = stampSeoGuides(s, false, 'fresh-cuts');
    expect('seoGuides' in off).toBe(false);
    expect(off).toEqual(d);
  });
});

describe('V1 text under the stamp', () => {
  it('is noindex,follow on every guide page and the hub, in no sitemap (V1 has no shop facts), but still counts toward 21', () => {
    // The written V2 topics are taken out for this test: it is about V1 text only.
    const saved = { ...GUIDE_LIBRARY_V2 };
    for (const k of Object.keys(saved)) delete (GUIDE_LIBRARY_V2 as Record<string, unknown>)[k];
    try {
    for (const spec of [WEB_SIX, IOS_SIX, PRE_V2_SIX]) {
      const d = stampedSite(spec);
      const b = bundle(d);
      const g = b.pages.filter((p) => p.path.startsWith('guides/'));
      expect(g.length).toBeGreaterThan(1);
      for (const p of g) expect(robots(p.html), p.path).toBe('noindex,follow');
      expect(b.sitemap ?? '').not.toContain('/guides/');
      expect(b.pages.length).toBe(21);
    }
    } finally { Object.assign(GUIDE_LIBRARY_V2, saved); }
  });
});
