// Removed guide pages on a STAMPED site (plan 2026-11-29, E11): the path record and the hub redirect reach stamped sites too, for /guides/* paths ONLY. A site that
// reaches them through the stamp alone (no pages v2 / search-pages rules) never starts redirecting service pages or /faq/.
import { describe, expect, it } from 'vitest';
import { guidesOnlyRedirects, planPublishedPaths, redirectRules, redirectsApply, type PublishedPaths } from '../lib/siteRedirects';
import { plainSite, stampedSite, IOS_SIX, PRE_V2_SIX, WEB_SIX } from './render/helpers/guideSites';
import { renderSiteBundle } from '../lib/render/site';
import type { SiteFile } from '../lib/render/pages';

const files = (paths: string[]): SiteFile[] => paths.map((path) => ({ path, html: '' }));
const FILES = files(['index.html', 'services/index.html']);
const prev = (paths: string[], redirects: { from: string; to: string }[] = []): PublishedPaths => ({ v: 1, paths, redirects });
const LIVE = ['/', '/faq/', '/guides/', '/guides/new-barber/', '/services/', '/services/fade/'];

describe('who tracks paths', () => {
  it('a stamped site does, whatever its origin; an unstamped unmarked iPhone or pre-v2 site does not', () => {
    for (const spec of [IOS_SIX, PRE_V2_SIX]) {
      expect(redirectsApply(stampedSite(spec), FILES), spec.kind).toBe(true);
      expect(redirectsApply(plainSite(spec), FILES), spec.kind).toBe(false);
    }
  });
  it('web sites keep tracking exactly as before, stamped or not', () => {
    expect(redirectsApply(plainSite(WEB_SIX), FILES)).toBe(true);
    expect(redirectsApply(stampedSite(WEB_SIX), FILES)).toBe(true);
  });
  it('a single page (one file) never tracks', () => {
    expect(redirectsApply(stampedSite(IOS_SIX), files(['index.html']))).toBe(false);
  });
  it('guides-only is true for a stamped site that has no pages v2 / search-pages rules, false for every site that tracked before', () => {
    expect(guidesOnlyRedirects(stampedSite(IOS_SIX))).toBe(true);
    expect(guidesOnlyRedirects(stampedSite(PRE_V2_SIX))).toBe(true);
    expect(guidesOnlyRedirects(plainSite(WEB_SIX))).toBe(false);
    expect(guidesOnlyRedirects(stampedSite(WEB_SIX))).toBe(false);
    expect(guidesOnlyRedirects(plainSite(IOS_SIX, { searchPages: true }))).toBe(false);
  });
});

describe('planPublishedPaths with guidesOnly', () => {
  const now = ['/', '/faq/', '/guides/', '/services/'];
  it('a removed guide page goes to the hub, as for every site', () => {
    for (const guidesOnly of [false, true]) {
      const plan = planPublishedPaths(prev(LIVE), now, new Map(), { guidesOnly });
      expect(plan.redirects).toContainEqual({ from: '/guides/new-barber/', to: '/guides/' });
    }
  });
  it('a removed service page is redirected for a full site and NOT for a guides-only site', () => {
    expect(planPublishedPaths(prev(LIVE), now).redirects).toContainEqual({ from: '/services/fade/', to: '/services/' });
    expect(planPublishedPaths(prev(LIVE), now, new Map(), { guidesOnly: true }).redirects.map((r) => r.from)).not.toContain('/services/fade/');
  });
  it('with no record at all, a guides-only site gets no /faq/ redirect (a full site gets it)', () => {
    expect(planPublishedPaths(null, ['/', '/guides/', '/services/']).redirects).toContainEqual({ from: '/faq/', to: '/guides/' });
    expect(planPublishedPaths(null, ['/', '/guides/', '/services/'], new Map(), { guidesOnly: true }).redirects).toEqual([]);
  });
  it('no previous record: nothing can be told to be gone, so no guide redirect either', () => {
    expect(planPublishedPaths(null, now, new Map(), { guidesOnly: true }).redirects).toEqual([]);
  });
  it('the Vercel rules of a guide redirect are 308s with and without the slash and /index.html', () => {
    const rules = redirectRules([{ from: '/guides/new-barber/', to: '/guides/' }]);
    expect(rules.map((r) => r.source)).toEqual(['/guides/new-barber', '/guides/new-barber/', '/guides/new-barber/index.html']);
    expect(rules.every((r) => r.permanent && r.destination === '/guides/')).toBe(true);
  });
  it('a stamped site\'s rendered paths feed the record: the guide pages are tracked, and a later publish with fewer guides redirects the missing ones to the hub', () => {
    const paths = (d: any) => renderSiteBundle(d, { siteBaseUrl: 'https://fresh.example.com' }).pages.map((p) => (p.path === 'index.html' ? '/' : `/${p.path.replace('index.html', '')}`));
    const full = paths(stampedSite(IOS_SIX));
    expect(full).toContain('/guides/');
    const hiddenOne = full.filter((p) => p.startsWith('/guides/') && p !== '/guides/')[0];
    const reduced = full.filter((p) => p !== hiddenOne);
    const plan = planPublishedPaths(prev(full), reduced, new Map(), { guidesOnly: true });
    expect(plan.redirects).toEqual([{ from: hiddenOne, to: '/guides/' }]);
  });
});
