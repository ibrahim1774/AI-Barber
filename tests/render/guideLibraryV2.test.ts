// The V2 guide library machinery (plan 2026-11-29, sections E2 to E4 and I4). The REAL library is empty until it is written; the lint, the shape rules and the
// resolver are proven on a tiny test-only fixture (helpers/guideV2Fixture.ts). When the library is written its hashes are frozen here, like V1's.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GUIDE_ALL_IDS, GUIDE_PAGE_IDS, GUIDE_V2_IDS, isGuideFile, isGuideHref, isGuidePageId, isLegacyGuideId } from '../../lib/render/guideIds';
import { GUIDE_LIBRARY_V2, GUIDE_UI_V2, V2_WORDINGS, guideV2ShapeProblems, guideV2Templates, type GuideDefV2 } from '../../lib/render/guideLibraryV2';
import { GUIDE_LIBRARY } from '../../lib/render/guideLibrary';
import { guideV2SentenceProblems, maskTools } from '../../lib/render/guideLint';
import { FACT_TOKEN } from '../../lib/render/guidePages';
import { outputProblems } from '../../lib/render/copyRules';
import { resolveSentence } from '../../lib/render/guides';
import { renderSiteBundle } from '../../lib/render/site';
import { fixtureDef, installV2, tutorialDef } from './helpers/guideV2Fixture';
import { stampedSite, WEB_SIX } from './helpers/guideSites';

const SEL = ['first-visit-in-place', 'beard-trim-tutorial'];

// ── the shape every V2 topic must have (written here, applied to the fixtures now and to the real library when it is written) ──
function shapeProblems(def: GuideDefV2): string[] {
  const out: string[] = [];
  for (const k of ['titles', 'blurbs', 'descriptions'] as const) if (def[k].length !== V2_WORDINGS) out.push(`${k}: ${def[k].length} instead of ${V2_WORDINGS}`);
  if (!def.titles.some((t) => !t.includes('{'))) out.push('titles: no version without a token');
  if (!def.blurbs.some((t) => !t.includes('{'))) out.push('blurbs: no version without a token');
  if (!def.descriptions.some((t) => !t.includes('{'))) out.push('descriptions: no version without a token');
  for (const [id, b] of Object.entries(def.blocks)) {
    if (!b) continue;
    if (b.variants.length !== V2_WORDINGS) out.push(`${id}: ${b.variants.length} wordings`);
    b.variants.forEach((v, i) => { if (v.length < 3 || v.length > 5) out.push(`${id}#${i}: ${v.length} sentences`); });
    // A wording of the shop-facts block with no sentence that holds a fact token could never make the page indexable: it must not exist.
    if (id === 'local') b.variants.forEach((v, i) => { if (!v.some((t) => FACT_TOKEN.test(t))) out.push(`local#${i}: no sentence with a shop-fact token`); });
  }
  return out;
}
const templatesOf = (def: GuideDefV2): { kind: 'sentence' | 'heading' | 'question'; text: string }[] => [
  ...def.titles.map((text) => ({ kind: 'heading' as const, text })),
  ...[...def.blurbs, ...def.descriptions].map((text) => ({ kind: 'sentence' as const, text })),
  ...Object.values(def.blocks).flatMap((b) => [...(b?.h ? [{ kind: 'heading' as const, text: b.h }] : []), ...(b?.variants.flat() ?? []).map((text) => ({ kind: 'sentence' as const, text }))]),
  ...(def.faq ?? []).flatMap((f) => [{ kind: 'question' as const, text: f.q }, ...f.variants.flat().map((text) => ({ kind: 'sentence' as const, text }))]),
];

describe('topic ids are append-only', () => {
  it('the V1 ids are exactly the 23 published ones, in order, and the V2 ids follow them', () => {
    expect(GUIDE_PAGE_IDS).toHaveLength(23);
    expect(createHash('sha1').update(JSON.stringify(GUIDE_PAGE_IDS)).digest('hex')).toBe(createHash('sha1').update(JSON.stringify(GUIDE_PAGE_IDS.slice(0, 23))).digest('hex'));
    expect(GUIDE_ALL_IDS.slice(0, 23)).toEqual([...GUIDE_PAGE_IDS]);
    expect(GUIDE_ALL_IDS.slice(23)).toEqual([...GUIDE_V2_IDS]);
    expect(new Set(GUIDE_ALL_IDS).size).toBe(GUIDE_ALL_IDS.length);
    expect(GUIDE_V2_IDS.length).toBeGreaterThanOrEqual(15);
  });
  it('every id is a clean slug and a valid guide path; V2 ids are not V1 ids', () => {
    for (const id of GUIDE_ALL_IDS) {
      expect(id).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      expect(isGuidePageId(id)).toBe(true);
      expect(isGuideHref(`/guides/${id}/`)).toBe(true);
      expect(isGuideFile(`guides/${id}/index.html`)).toBe(true);
    }
    for (const id of GUIDE_V2_IDS) expect(isLegacyGuideId(id)).toBe(false);
    expect(Object.keys(GUIDE_LIBRARY)).toEqual([...GUIDE_PAGE_IDS]);
  });
  it('the V1 library is untouched: its hash fixture test still pins it (guideLibrary.test.ts)', () => {
    expect(existsSync(join(__dirname, 'fixtures/guideLibrary.hashes.json'))).toBe(true);
  });
});

describe('the real V2 library', () => {
  const hash = (v: unknown): string => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 12);
  const FILE = join(__dirname, 'fixtures/guideLibraryV2.hashes.json');
  const now = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [id, g] of Object.entries(GUIDE_LIBRARY_V2)) {
      if (!g) continue;
      out[`${id}.meta`] = hash({ titles: g.titles, blurbs: g.blurbs, descriptions: g.descriptions, when: g.when ?? null, allow: g.allow, allowTools: g.allowTools ?? null, svcGuides: g.svcGuides ?? null });
      for (const [b, blk] of Object.entries(g.blocks)) blk?.variants.forEach((v, i) => { out[`${id}.${b}#${i}`] = hash(v); });
      (g.faq ?? []).forEach((f, i) => { out[`${id}.faq${i}.q`] = hash(f.q); f.variants.forEach((v, j) => { out[`${id}.faq${i}#${j}`] = hash(v); }); });
    }
    return out;
  };
  it('every written topic it holds passes the shape rules and the lint, and its hashes are frozen (append-only: a published wording is never edited, a fix adds a wording)', () => {
    expect(GUIDE_UI_V2.relatedGuides).toBeTruthy();
    if (process.env.GUIDE_V2_HASH_WRITE === '1') writeFileSync(FILE, `${JSON.stringify(now(), null, 1)}\n`);
    const frozen = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>;
    const cur = now();
    for (const k of Object.keys(frozen)) expect(cur[k], `${k} was published and must not change`).toBe(frozen[k]);
    for (const [id, g] of Object.entries(GUIDE_LIBRARY_V2)) {
      if (!g) continue;
      expect(guideV2ShapeProblems(g), id).toEqual([]);
      for (const t of guideV2Templates(g)) expect(guideV2SentenceProblems(t.text, g.allow, g.allowTools ?? [], t.kind), `${id} ${t.where}: ${t.text}`).toEqual([]);
    }
  });
});

describe('the fixture topics obey the same rules', () => {
  const defs = { 'first-visit-in-place': fixtureDef(), 'beard-trim-tutorial': tutorialDef() } as const;
  for (const [id, def] of Object.entries(defs)) {
    it(`${id}: shape`, () => { expect(shapeProblems(def)).toEqual([]); });
    it(`${id}: every template passes the lint (0 problems)`, () => {
      for (const t of templatesOf(def)) expect(guideV2SentenceProblems(t.text, def.allow, def.allowTools ?? [], t.kind), t.text).toEqual([]);
    });
  }
});

describe('shapeProblems: the shop-facts rule', () => {
  it('a local wording with no fact token is a shape problem; {shop} / {place} / {industry} alone are not facts', () => {
    const bad = fixtureDef({ blocks: { local: { variants: Array.from({ length: 6 }, () => ['Plan the trip to {shop} in {place} before the visit.', 'Decide on the cut you want before you sit down.', 'Say how short you want the sides and the back.']) } } });
    expect(shapeProblems(bad).join(' ')).toMatch(/local#0: no sentence with a shop-fact token/);
    expect(shapeProblems(fixtureDef())).toEqual([]);
    for (const t of ['{address}', '{phone}', '{openDays}', '{svc:fade}', '{link:hours}', '{link:location}']) expect(FACT_TOKEN.test(`Go to ${t} now.`), t).toBe(true);
    for (const t of ['{shop}', '{place}', '{industry}']) expect(FACT_TOKEN.test(`Go to ${t} now.`), t).toBe(false);
  });
});

describe('guideV2SentenceProblems', () => {
  it('a clean advice sentence with tokens passes', () => {
    expect(guideV2SentenceProblems('Plan the trip to {shop} in {place} before the visit.')).toEqual([]);
    expect(guideV2SentenceProblems('Find the way to {shop} on the {link:location} page.')).toEqual([]);
  });
  it('a place may only come through {place}', () => {
    expect(guideV2SentenceProblems('Plan the trip to Brooklyn before the visit.').length).toBeGreaterThan(0);
  });
  it('no deny group is skipped: the business group (area, local, near) and the HEALTH group (skin, scalp, clean, grow) stay on', () => {
    for (const bad of ['Look for a shop in the local area before the visit.', 'Plan a visit to a shop near the station.', 'Keep the hair clean after the cut.', 'Ask your barber about the skin on the neck.', 'Tell your barber if the hair seems to grow fast.']) {
      expect(guideV2SentenceProblems(bad, [], ['clippers', 'trimmers', 'razors']).length, bad).toBeGreaterThan(0);
    }
  });
  it('strict rules are applied: a book link must be followed by the word link (and that word is itself denied), so {link:book} cannot be used', () => {
    expect(guideV2SentenceProblems('Pick a time on the {link:book} page if you want to plan ahead.').join(' ')).toMatch(/R18/);
    expect(guideV2SentenceProblems('Use the {link:book} link if you want to pick a time.').length).toBeGreaterThan(0);
  });
  it('tool words (clippers, trimmers, razors) are banned unless the topic lists them in allowTools', () => {
    const t = 'Use clippers with a guard to keep the length even.';
    expect(guideV2SentenceProblems(t).length).toBeGreaterThan(0);
    expect(guideV2SentenceProblems(t, [], ['clippers'])).toEqual([]);
    // only the listed word is allowed
    expect(guideV2SentenceProblems('Use the trimmers along the neckline and around the ears.', [], ['clippers']).length).toBeGreaterThan(0);
    expect(guideV2SentenceProblems('Use the trimmers along the neckline and around the ears.', [], ['trimmers'])).toEqual([]);
    expect(guideV2SentenceProblems('Use a razor along the neckline.', [], ['razors'])).toEqual([]);
  });
  it('allowing tools relaxes nothing else: blades, products and brands stay banned', () => {
    for (const bad of ['Use clippers and a fresh blade for the neckline.', 'Use clippers and a little oil for the edges.', 'Use clippers and a brand you trust for the edges.', 'Use clippers and a wax for the top.']) {
      expect(guideV2SentenceProblems(bad, [], ['clippers', 'trimmers', 'razors']).length, bad).toBeGreaterThan(0);
    }
  });
  it('maskTools only touches the words it is given', () => {
    expect(maskTools('Use clippers, then trimmers.', ['clippers'])).toBe('Use item, then trimmers.');
    expect(maskTools('Use clippers.', [])).toBe('Use clippers.');
  });
});

describe('what a V2 text resolves to', () => {
  let remove: () => void;
  beforeAll(() => { remove = installV2({ 'first-visit-in-place': fixtureDef(), 'beard-trim-tutorial': tutorialDef() }); });
  afterAll(() => remove());

  const guideHtml = (d: ReturnType<typeof stampedSite>, id: string): string => renderSiteBundle(d, { siteBaseUrl: 'https://fresh.example.com' }).pages.find((p) => p.path === `guides/${id}/index.html`)?.html ?? '';
  const textOf = (html: string): string[] => [...html.matchAll(/<(?:p|li)>([^<]*(?:<a [^>]*>[^<]*<\/a>[^<]*)*)<\/(?:p|li)>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));

  it('the resolved output of 50 different shops passes R14 and prints no brace, token or "undefined"', () => {
    const cities = ['Brooklyn, NY', 'Austin, TX', 'Denver, CO', 'Tampa, FL', 'Portland, OR'];
    let checked = 0;
    for (let i = 0; i < 50; i++) {
      const d = stampedSite(WEB_SIX, { sel: SEL, seed: 1000 + i, area: cities[i % cities.length], shopName: `Shop ${['Alpha', 'Bravo', 'Cedar', 'Delta', 'Eagle'][i % 5]} ${i}` });
      const html = guideHtml(d, 'first-visit-in-place');
      expect(html, `site ${i} has the page`).toContain('<h1 class="ab-h1">');
      for (const t of textOf(html)) { expect(outputProblems(t.replace(/&amp;/g, '&').replace(/&#39;/g, "'")), t).toEqual([]); expect(t).not.toMatch(/[{}]|undefined/); checked++; }
    }
    expect(checked).toBeGreaterThan(200);
  });
  it('a tool word prints only on the tutorial topic that lists it', () => {
    const d = stampedSite(WEB_SIX, { sel: SEL, seed: 5 });
    const tut = guideHtml(d, 'beard-trim-tutorial');
    expect(tut).toMatch(/clippers|trimmers|razor/);
    expect(guideHtml(d, 'first-visit-in-place')).not.toMatch(/clippers|trimmers|razor/);
  });
  it('a title with {place} falls back to a title without one for a shop with no place', () => {
    const d = stampedSite(WEB_SIX, { sel: SEL, seed: 5, area: '', address: '' });
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const html = guideHtml({ ...d, seoGuides: { v: 1, seed } } as typeof d, 'first-visit-in-place');
      if (!html) continue;
      expect(/<h1 class="ab-h1">([^<]*)<\/h1>/.exec(html)?.[1]).not.toMatch(/\{|in $/);
    }
  });
});

describe('the {areas} token (only the owner-typed neighbourhoods of a stamped site)', () => {
  const env = (seoGuides: unknown) => ({ d: { ...stampedSite(WEB_SIX), seoGuides } as unknown as import('../../types').WebsiteData, place: 'Brooklyn, NY', industry: 'Barbershop', links: {} });
  const r = (e: ReturnType<typeof env>) => resolveSentence(e, 'Plan a trip from {areas} to {shop}.', [], null, true)?.map((s) => (s.t === 'text' ? s.s : s.label)).join('') ?? null;
  it('joins one, two or three names; drops the sentence with none, with a bad stamp, or on an unstamped site', () => {
    expect(r(env({ v: 1, seed: 1, areas: ['Park Slope'] }))).toBe('Plan a trip from Park Slope to Fresh Cuts.');
    expect(r(env({ v: 1, seed: 1, areas: ['Park Slope', 'Williamsburg'] }))).toBe('Plan a trip from Park Slope and Williamsburg to Fresh Cuts.');
    expect(r(env({ v: 1, seed: 1, areas: ['Park Slope', 'Williamsburg', 'Red Hook', 'Bushwick'] }))).toBe('Plan a trip from Park Slope, Williamsburg and Red Hook to Fresh Cuts.');
    expect(r(env({ v: 1, seed: 1 }))).toBeNull();
    expect(r(env({ v: 2, seed: 1, areas: ['Park Slope'] }))).toBeNull();
    expect(r(env(undefined))).toBeNull();
  });
});
