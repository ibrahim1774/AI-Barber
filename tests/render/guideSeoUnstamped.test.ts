// BYTE-IDENTICAL PROOF for the guide SEO stamp (plan 2026-11-29, section D).
//
// With GUIDE_SEO_PAGES unset there is no `seoGuides` stamp on any stored copy, and the renderer keys ONLY off that stamp. So a site without it must
// render exactly as origin/main 3d4be6a5 did. This test renders a wide matrix of sites (web-made, marked and unmarked iOS, pre-pages-v2, single page,
// non-barber, hidden / selected / overridden / switched-off guides; three designs; with and without a public base) and compares a SHA-1 of every
// output byte (pages, sitemap, robots, seo list) with hashes written from the UNCHANGED code of origin/main 3d4be6a5, before any guide change.
// The fixture is only ever written FROM THE BASELINE: GUIDE_BASELINE_WRITE=1 npx vitest run tests/render/guideSeoUnstamped.test.ts
// (never to make a failing run pass; a changed hash here means the unstamped output changed, which this work must not do).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderSiteBundle } from '../../lib/render/site';
import type { WebsiteData } from '../../types';

const svc = (title: string, extra: Record<string, unknown> = {}) => ({ title, subtitle: '', description: '', price: '$30', duration: '30 min', icon: 'scissors' as const, imageUrl: '', ...extra });
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => ({ day, open: '09:00', close: '17:00' }));
const SIX = ['Haircut', 'Skin Fade', 'Beard Trim', 'Kids Haircut', 'Line Up', 'Hot Towel Shave'];
const shop = (extra: Partial<WebsiteData> = {}): WebsiteData => ({
  shopName: 'Fresh Cuts', area: 'Brooklyn, NY', phone: '(512) 555-0100', bookingUrl: 'https://book.example.com/fresh', template: 'luxe',
  hero: { heading: 'Fresh Cuts', tagline: '', imageUrl: '' }, about: { heading: 'About', description: [], imageUrl: '' },
  services: [svc('Haircut'), svc('Skin Fade'), svc('Beard Trim')], gallery: [], hours: WEEK,
  contact: { address: '1 Main St, Brooklyn, NY 11201', email: '' }, pages: { order: [], hidden: [] },
  extraPages: { on: ['faq', 'first-visit'], serviceGuides: true, seed: 7 }, source: 'web-app',
  ...extra,
} as WebsiteData);
const six = (extra: Partial<WebsiteData> = {}) => shop({ services: SIX.map((t) => svc(t)), ...extra });
const ios = (extra: Partial<WebsiteData> = {}) => { const d = six(extra); delete (d as { source?: unknown }).source; return d; };

const SITES: Record<string, WebsiteData> = {
  web3: shop(),
  web6: six(),
  webNoAddress6: six({ hours: [], contact: { address: '', email: '' } }),
  webTiny: shop({ services: [svc('Haircut')], hours: [], contact: { address: '', email: '' }, bookingUrl: '', phone: '555 0100' }),
  webSolo: shop({ staff: [{ name: 'Sam', role: 'Barber', bio: 'Sam cuts hair.' }] } as Partial<WebsiteData>),
  webBook: shop({ bookingUrl: '/book', shopUrl: '/shop' }),
  webFade: six({ services: ['Skin Fade', 'Taper', 'Kids Cut', 'Hot Towel Shave', 'Beard Trim'].map((t) => svc(t)) }),
  webHidden: six({ extraPages: { on: ['faq', 'first-visit'], serviceGuides: true, seed: 7, guidesHidden: ['hair-types', 'new-barber', 'face-shape'] } }),
  webSel: six({ extraPages: { on: ['faq'], serviceGuides: true, seed: 3, guidesSel: ['new-barber', 'face-shape', 'hair-types'], pick: { 'guides.new-barber.intro': 2, 'guides.face-shape.tip': 1 } } }),
  webOff: six({ extraPages: { on: ['faq'], serviceGuides: true, seed: 7, guidesOff: true } }),
  webCopy: six({ copy: { 'guides.ask-for-the-cut.title': 'My own title', 'guides.ask-for-the-cut.intro': 'My own words.', 'guides.hub.title': 'My guides' } }),
  webNoSeed: six({ extraPages: { on: ['faq', 'first-visit'], serviceGuides: true } }),
  webNails: six({ niche: 'nails' } as Partial<WebsiteData>),
  webSingle: six({ pages: undefined, multiPage: false } as unknown as Partial<WebsiteData>),
  iosUnmarked6: ios(),
  iosUnmarked3: ios({ services: [svc('Haircut'), svc('Skin Fade'), svc('Beard Trim')] }),
  iosMarked6: ios({ extraPages: { on: ['faq', 'first-visit'], serviceGuides: true, seed: 7, searchPages: true } }),
  iosPicks: ios({ extraPages: { on: ['faq', 'first-visit', 'hair-care'], serviceGuides: true, seed: 12, pick: { 'guide.fade.what': 1 } }, copy: { 'guide.fade.what': 'Our words.' } }),
  preV2: ios({ extraPages: undefined }),
  preV2Web: six({ extraPages: undefined }),
};
const BASES: Record<string, { siteBaseUrl?: string }> = { base: { siteBaseUrl: 'https://fresh.example.com' }, nobase: {} };
const TEMPLATES = ['luxe', 'prime', 'euphoria'] as const;

const stamp = (s: string): string => s.replace(/published-at" content="\d+"/g, 'published-at" content="0"');
const hashOf = (d: WebsiteData, t: (typeof TEMPLATES)[number], base: { siteBaseUrl?: string }): string => {
  const b = renderSiteBundle({ ...d, template: t }, base);
  const h = createHash('sha1');
  for (const p of b.pages) h.update(`${p.path}\n${stamp(p.html)}\n\u0000`);
  h.update(`sitemap:${b.sitemap ?? 'null'}\nrobots:${b.robots ?? 'null'}\nseo:${JSON.stringify(b.seo)}\nset:${b.set.files.map((f) => f.path).join(',')}`);
  return `${b.pages.length}:${h.digest('hex')}`;
};

const FILE = join(__dirname, 'fixtures/guideSeoUnstamped.hashes.json');
const compute = (): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [name, d] of Object.entries(SITES)) for (const t of TEMPLATES) for (const [bn, base] of Object.entries(BASES)) out[`${name}.${t}.${bn}`] = hashOf(d, t, base);
  return out;
};

describe('unstamped sites render byte-for-byte as origin/main 3d4be6a5 did', () => {
  if (process.env.GUIDE_BASELINE_WRITE === '1' && !existsSync(FILE)) writeFileSync(FILE, `${JSON.stringify(compute(), null, 1)}\n`);
  const baseline = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>;
  const now = compute();
  it('covers the whole matrix', () => {
    expect(Object.keys(now).length).toBe(Object.keys(SITES).length * TEMPLATES.length * Object.keys(BASES).length);
    expect(Object.keys(baseline).sort()).toEqual(Object.keys(now).sort());
  });
  for (const key of Object.keys(now)) it(key, () => { expect(now[key]).toBe(baseline[key]); });
  it('the matrix really contains guide pages (the proof is not vacuous)', () => {
    expect(Number(now['web6.luxe.base'].split(':')[0])).toBeGreaterThanOrEqual(21);
    expect(Number(now['iosUnmarked6.luxe.base'].split(':')[0])).toBeLessThan(21);
  });
});
