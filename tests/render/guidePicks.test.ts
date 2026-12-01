// Owner picks and owner words on a stamped site (plan 2026-11-29, E1 and I5): a V1 pick keeps its V1 wording, the V2 key space `g2.*` is honoured within 0..n-1,
// and the owner's own copy always wins. The V2 content is the test-only fixture.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import { cleanExtraPages, PICK_KEY_MAX } from '../../lib/render/pages';
import { guideVariant } from '../../lib/render/guidePages';
import { GUIDE_LIBRARY } from '../../lib/render/guideLibrary';
import { fixtureDef, installV2 } from './helpers/guideV2Fixture';
import { plainSite, stampedSite, WEB_SIX } from './helpers/guideSites';
import type { WebsiteData } from '../../types';

let remove = () => {};
beforeAll(() => { remove = installV2({ 'first-visit-in-place': fixtureDef(), 'ask-for-the-cut': fixtureDef() }); });
afterAll(() => remove());

const BASE = { siteBaseUrl: 'https://fresh.example.com' };
const guide = (d: WebsiteData, id: string): string => renderSiteBundle(d, BASE).pages.find((p) => p.path === `guides/${id}/index.html`)?.html ?? '';
const bodyOf = (h: string): string => /<section class="ab-sec">([\s\S]*?)<\/section>/.exec(h)?.[1] ?? '';
const paras = (h: string): string[] => [...bodyOf(h).matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
const withPick = (d: WebsiteData, pick: Record<string, number>): WebsiteData => ({ ...d, extraPages: { ...(d.extraPages as object), pick } }) as WebsiteData;
const withSel = (id: string, o: { seed?: number } = {}) => stampedSite(WEB_SIX, { sel: [id], ...o });

describe('V1 picks survive on a stamped site', () => {
  it('a topic with V2 content: a pick on a block keeps the matching V1 wording for that block, the other blocks use V2', () => {
    const d = withPick(withSel('ask-for-the-cut'), { 'guides.ask-for-the-cut.intro': 2 });
    const v1 = GUIDE_LIBRARY['ask-for-the-cut'].blocks[0].variants[2].join(' ');
    expect(paras(guide(d, 'ask-for-the-cut'))[0]).toBe(v1);
    // without the pick the intro is V2 text (not the V1 wording)
    expect(paras(guide(withSel('ask-for-the-cut'), 'ask-for-the-cut'))[0]).not.toBe(v1);
    // the points block was not picked: it is V2 text, not any V1 wording of that block
    const points = [...bodyOf(guide(d, 'ask-for-the-cut')).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
    for (const w of GUIDE_LIBRARY['ask-for-the-cut'].blocks[1].variants) expect(points).not.toEqual(w);
  });
  it('a topic with no V2 content keeps its V1 wording (pick or seed), exactly as on any site', () => {
    const d = withPick(withSel('new-barber'), { 'guides.new-barber.tip': 1 });
    const v1 = GUIDE_LIBRARY['new-barber'].blocks[2].variants[1].join(' ');
    expect(paras(guide(d, 'new-barber'))).toContain(v1);
  });
  it('a stamped pre-v2 site (no seed of its own) still varies its V1 wording by the stamp seed', () => {
    const intros = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) intros.add(paras(guide(stampedSite({ kind: 'preV2', services: WEB_SIX.services }, { sel: ['new-barber'], seed }), 'new-barber'))[0]);
    expect(intros.size).toBeGreaterThan(1);
  });
});

describe('the V2 key space g2.<id>.<block>', () => {
  const key = 'g2.first-visit-in-place.intro';
  const intro = (d: WebsiteData) => paras(guide(d, 'first-visit-in-place'))[0];
  it('an owner pick of 0..5 chooses that wording: six different paragraphs, and the same one on sites with different seeds', () => {
    const six = [0, 1, 2, 3, 4, 5].map((n) => intro(withPick(withSel('first-visit-in-place', { seed: 11 }), { [key]: n })));
    expect(new Set(six).size).toBe(6);
    const other = [0, 1, 2, 3, 4, 5].map((n) => intro(withPick(withSel('first-visit-in-place', { seed: 99 }), { [key]: n })));
    expect(other).toEqual(six);
  });
  it('a pick outside 0..n-1 is ignored (the seed decides), and the shared 0..2 pick range is not widened', () => {
    const d = withSel('first-visit-in-place', { seed: 11 });
    expect(intro(withPick(d, { [key]: 6 }))).toBe(intro(d));
    expect(intro(withPick(d, { [key]: -1 }))).toBe(intro(d));
    expect(intro(withPick(d, { [key]: 1.5 }))).toBe(intro(d));
    expect(guideVariant(d, 'first-visit-in-place.intro', 6)).toBe(guideVariant(withPick(d, { [key]: 6 }), 'first-visit-in-place.intro', 6));
  });
  it('without a pick the wording is a stable hash of the seed, spread over all six', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) seen.add(guideVariant(withSel('first-visit-in-place', { seed }), 'first-visit-in-place.intro', 6));
    expect(seen.size).toBe(6);
    expect(guideVariant(withSel('first-visit-in-place', { seed: 3 }), 'x.y', 6)).toBe(guideVariant(withSel('first-visit-in-place', { seed: 3 }), 'x.y', 6));
  });
  it('the g2 pick is kept by cleanExtraPages up to 15; every other key keeps 0..2', () => {
    const c = cleanExtraPages({ on: [], pick: { [key]: 5, 'g2.a.b': 15, 'g2.a.c': 16, 'guides.a.intro': 3, 'guides.a.tip': 2, [`g2.${'x'.repeat(PICK_KEY_MAX)}`]: 1 } });
    expect(c.pick).toEqual({ [key]: 5, 'g2.a.b': 15, 'guides.a.tip': 2 });
  });
});

describe('the owner\'s own words always win', () => {
  it('copy["guides.<id>.intro|title"] replaces the V2 text, printed as written (escaped, never linted or token-processed)', () => {
    const d = { ...withSel('first-visit-in-place'), copy: { 'guides.first-visit-in-place.intro': 'Our regulars park round the back & wait.', 'guides.first-visit-in-place.title': 'My first visit page' } } as WebsiteData;
    const h = guide(d, 'first-visit-in-place');
    expect(paras(h)[0]).toBe('Our regulars park round the back & wait.');
    expect(h).toContain('<h1 class="ab-h1">My first visit page</h1>');
    expect(h).toContain('park round the back &amp; wait.');
  });
  it('an owner text for a block the V2 topic does not have is still shown', () => {
    const d = { ...withSel('first-visit-in-place'), copy: { 'guides.first-visit-in-place.points': 'One thing\nAnother thing' } } as WebsiteData;
    const h = guide(d, 'first-visit-in-place');
    expect(h).toContain('<li>One thing</li><li>Another thing</li>');
  });
  it('an unstamped site is unchanged by all of this: its picks and copy behave as before', () => {
    const d = { ...plainSite(WEB_SIX), copy: { 'guides.ask-for-the-cut.intro': 'Own words here.' } } as WebsiteData;
    (d.extraPages as { guidesSel?: string[] }).guidesSel = ['ask-for-the-cut'];
    expect(paras(guide(d, 'ask-for-the-cut'))[0]).toBe('Own words here.');
  });
});
