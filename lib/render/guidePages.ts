// Guide pages and the floor of 21 pages (Step 8, and the SEO guide pages of plan 2026-11-29). Pure, no DOM; imports only other vendored modules.
//
// WHY. A multi-page barber site should reach AT LEAST PAGE_FLOOR (21) real pages even with a sparse profile. What the data cannot supply is made up with a
// Guides hub (/guides/) and guide pages from a reviewed library of evergreen advice (guideLibrary.ts, V1) or, on a stamped site, the shop-specific V2 library
// (guideLibraryV2.ts). They are not part of the PageSet (PAGE_KEYS / nav / files are untouched, so the iOS app and the Pages sheet see exactly what they saw
// before): site.ts appends their files after the real pages. They are linked from the footer, one line on the Services page and (stamped sites) from the
// service pages and Location; never from the menu.
//
// TWO WORLDS, ONE SWITCH (the `seoGuides` stamp).
//   UNSTAMPED (every site today): the guides are FILLER FOR VISITORS: `noindex,follow`, left out of sitemap.xml and the JSON-LD, V1 text only. Output is byte-identical
//   to before the stamp existed (tests/render/guideSeoUnstamped.test.ts).
//   STAMPED (`d.seoGuides`, written only by the two owner publish flows while the SEO-pages switch is on, never by the renderer): SEO pages. The gate no longer needs
//   searchPagesOn / pages v2, the topics are chosen by a seeded shuffle, V2 text (tokens, 6 wordings) is used where the library has it, a guide is indexable only
//   when it names a place AND resolved at least one shop-fact sentence (guideIndexable; otherwise `noindex,follow`, but it still counts toward 21), indexable guides
//   are in sitemap.xml and carry a BreadcrumbList + WebPage JSON-LD (jsonLd.ts guideJsonLd), service pages and Location link to them. The renderer reads the stamp only.
//
// THE ARITHMETIC (pinned in tests/render/guidePages.test.ts).
//   real  = countRealPages(set): the visible page files (Home, Services, each service page up to 12, About, Team, barber pages, Gallery, Reviews,
//           Hours, Location, Contact, FAQ, First visit, Hair care, Beard care ...) plus /book when it is in the nav plus /shop only when it is the
//           site's own proxied shop. A page the owner hid does not count; a thin (noindex) service page does.
//   need  = PAGE_FLOOR - real. need <= 0: no guides at all.
//   added = min(GUIDE_ADDED_CAP, need). The hub COUNTS INSIDE the cap: hub + guides <= GUIDE_ADDED_CAP.
//   guides = max(1, added - 1): a hub with no guide is pointless, so need = 1 gives hub + 1 guide (22 pages, the one case that overshoots).
//   THE CAP (2026-11-16, "every site reaches 20+ pages"): it used to be 12, which left a shop with 0 to 2 services at 16 to 18 pages. A site that
//   passes the gate has at least 2 real pages (Home plus one more: hasFilePages), so the most that can ever be needed is PAGE_FLOOR - 2 = 19 added
//   pages (hub + 18 guides). The cap is exactly that, and the library holds 20 general guides (18 + a margin of 2), so every case reaches 21 and a
//   hidden guide costs at most the pages it was (the owner's hide wins over the floor).
//   Not covered: a multi-page site with NOTHING but Home (no service, hours, phone, e-mail, address or booking link) has no file page, fails the gate and stays at 1.
// The plan is computed from `real` only (guides are not counted in it), so there is no feedback loop and the same data always gives the same plan.
//
// THE GATE.
//   old gate (unstamped): web-created (source 'web-app' or the extraPages.searchPages mark) AND pages v2 AND multi-page AND barber niche, not switched off.
//   stamped gate (guidesV2On): `seoGuides` AND multi-page AND file pages AND barber niche, not switched off. It does NOT need searchPagesOn or pages v2: searchPagesOn itself
//   is never widened, because it also removes the FAQ and drives the thin-page noindex, redirects and sanitizing. Single-page sites stay single page (owner decision 2026-11-29).
//   guidesApply = either. Non-barber niches (the library says "your barber") get no guides and may stay under 21.
//
// STORAGE (all additive, nothing is required):
//   extraPages.guidesSel     optional, the guide ids in the order they are offered (the "stored selection"). Absent = the library order (unstamped) or the seeded order (stamped).
//                            Ids it does not list follow it in that order (it is an order, not a whitelist; hiding is guidesHidden).
//   extraPages.guidesHidden  guide ids the owner removed. A hidden guide keeps its slot (it is not backfilled): the owner's choice wins over the floor.
//   extraPages.guidesOff     true = no guides.
//   seoGuides.hidden / .off  the same two controls for a site that has no extraPages object (read only where extraPages does not carry the field).
//   seoGuides.seed           fnv1a(slug), written by the publish flow; extraPages.seed wins when both exist (seedOf).
//   seoGuides.areas          up to 3 neighbourhood names the owner typed. They feed the ONE `area-guide` page (never one page per area, never guessed).
//   extraPages.pick["guides.<id>.<block>"]  the V1 wording (0..2) the owner chose; else variantIndex() from the stored seed. On a stamped site it still picks the matching
//                            V1 wording for that block (the owner's choice survives).
//   extraPages.pick["g2.<id>.<block>"]      the V2 wording (0..n-1) the owner chose; else guideVariant() from the seed. (A separate key space: the shared `% 3` picker is untouched.)
//   copy["guides.<id>.title|intro|points|tip"], copy["guides.hub.title|intro|line"]  the owner's own words, validated like the SEO texts
//                            (seoText.checkPlainLine), printed escaped, never linted and never token-processed; an invalid one is ignored (guideCopySanitize
//                            drops it at save). They live in their own key budget and never displace any other `copy` key.
import type { WebsiteData } from '../../types';
import { structuralGuide } from './familyKeywords.js';
import { GUIDE_ALL_IDS, GUIDE_PAGE_IDS, GUIDES_DIR, isGuidePageId, isLegacyGuideId, type GuidePageId, type LegacyGuideId } from './guideIds.js';
import { GUIDE_HUB, GUIDE_LIBRARY, GUIDE_UI, type GuideDef, type StyleId } from './guideLibrary.js';
import { GUIDE_HUB_V2, GUIDE_LIBRARY_V2, GUIDE_UI_V2, type GuideBlockV2, type GuideDefV2, type GuideWhenV2, type V2BlockId } from './guideLibraryV2.js';
import { guideSentenceProblems, guideV2SentenceProblems } from './guideLint.js';
import { fnv1a, resolveSentence, segsText, variantIndex, type CopyEnv, type Seg } from './guides.js';
import { nicheOf } from './honest.js';
import { buildPageSet, G2_PICK_CAP, hasFilePages, isMultiPage, plainText, type PageContext, type PageSet } from './pages.js';
import { checkPlainLine, type SeoFieldProblem, type SeoReason } from './seoText.js';
import { spliceable } from './spliceable.js';
import { hasPagesV2, searchPagesOn } from '../pagesV2.js';

export const PAGE_FLOOR = 21;
/** The hub and the guides together never add more than this many pages (see THE CAP above). */
export const GUIDE_ADDED_CAP = PAGE_FLOOR - 2;
/** The selection rules before 2026-11-16: the first 17 library ids and a cap of 12 (hub + 11 guides). Used only to tell what an owner was offered back then. */
const LEGACY_GUIDE_IDS: readonly GuidePageId[] = GUIDE_PAGE_IDS.slice(0, 17);
const LEGACY_ADDED_CAP = 12;

const own = (o: unknown, k: string): boolean => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);

// ── Counting ────────────────────────────────────────────────────────────────────────────────────

/** Real pages of a page set: visible page files, /book when in the nav, /shop only when it is the site's own shop page. Guides are never in a set. */
export function countRealPages(set: PageSet): number {
  return set.files.length + (set.nav.includes('book') ? 1 : 0) + (set.nav.includes('shop') && set.shopInternal ? 1 : 0);
}

/** The real page count of a site as it would be published (1 for a site that is not multi-page). */
export function countPages(d: WebsiteData, ctx?: PageContext): number {
  if (!isMultiPage(d)) return 1;
  return countRealPages(buildPageSet(d, ctx));
}

// ── The stamp (plan 2026-11-29, section D) ──────────────────────────────────────────────────────

export type SeoGuides = NonNullable<WebsiteData['seoGuides']>;
export const SEO_AREAS_MAX = 3;
export const SEO_AREA_LEN = 40;

const idList = (v: unknown): GuidePageId[] => {
  const out: GuidePageId[] = [];
  if (Array.isArray(v)) for (const x of v) if (isGuidePageId(x) && !out.includes(x)) out.push(x);
  return out;
};

/** An owner-typed neighbourhood name: plain text on the SEO text rules, no digits, 40 characters at most, and a name the splice whitelist accepts. Null = omitted, never repaired. */
function cleanArea(raw: unknown): string | null {
  const r = checkPlainLine(SEO_AREA_LEN, SEO_AREA_LEN * 2, raw);
  if (!r.ok || /\d/.test(r.text)) return null;
  return spliceable('name', r.text);
}

/**
 * The stamp as stored, cleaned (untrusted JSON): version 1 and an integer seed are required (else null = no stamp); `areas` keeps up to 3 valid distinct names,
 * `hidden` known ids once, `off` only when true. Nothing else is kept.
 */
export function cleanSeoGuides(raw: unknown): SeoGuides | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || typeof r.seed !== 'number' || !Number.isInteger(r.seed) || Math.abs(r.seed) > Number.MAX_SAFE_INTEGER) return null;
  const out: SeoGuides = { v: 1, seed: r.seed };
  if (Array.isArray(r.areas)) {
    const areas: string[] = [];
    for (const a of r.areas) {
      const c = cleanArea(a);
      if (c !== null && !areas.some((x) => x.toLowerCase() === c.toLowerCase())) areas.push(c);
      if (areas.length >= SEO_AREAS_MAX) break;
    }
    if (areas.length) out.areas = areas;
  }
  const hidden = idList(r.hidden);
  if (hidden.length) out.hidden = hidden;
  if (r.off === true) out.off = true;
  if (r.active === false) out.active = false;
  return out;
}

/** The cleaned stamp as stored, ACTIVE or not (null = no usable stamp). Not cached: the stamp is tiny and a cache keyed on the object would go stale when it is edited. */
export function seoGuidesRaw(d: { seoGuides?: unknown } | null | undefined): SeoGuides | null {
  const raw = d?.seoGuides;
  return raw && typeof raw === 'object' ? cleanSeoGuides(raw) : null;
}
/** The cleaned ACTIVE `seoGuides` stamp of a site, or null (no stamp, or an inactive one: the site renders exactly as it did before the stamp existed). */
export function seoGuidesOf(d: { seoGuides?: unknown } | null | undefined): SeoGuides | null {
  const s = seoGuidesRaw(d);
  return s && s.active !== false ? s : null;
}

/** The seed that picks wordings and the topic order: the site's `extraPages.seed`, else the stamp's, else 0. */
export function seedOf(d: Pick<WebsiteData, 'extraPages'> & { seoGuides?: unknown }): number {
  const e = (d.extraPages as { seed?: unknown } | undefined)?.seed;
  if (typeof e === 'number' && Number.isInteger(e)) return e;
  return seoGuidesOf(d)?.seed ?? 0;
}

/**
 * Stamps (on) or unstamps (off) a site for an OWNER publish; the only writer of a NEW stamp. On: the stamp carries seed = fnv1a(slug) (the same on every publish) and
 * the owner's cleaned `areas` / `hidden` / `off`: from the incoming copy when it carries a `seoGuides` key, else inherited from `previous` (the stored copy), so a publish from an
 * app that does not know the field never wipes what an admin or a newer app set. Off: the stamp is removed, so the owner's next publish rolls the site back. Returns the same object when nothing changes.
 */
export function stampSeoGuides<T extends { seoGuides?: unknown }>(sd: T, on: boolean, slug: string, previous?: { seoGuides?: unknown } | null): T {
  const source = 'seoGuides' in sd ? sd.seoGuides : previous?.seoGuides;
  const prev = cleanSeoGuides({ v: 1, seed: 0, ...(source && typeof source === 'object' && !Array.isArray(source) ? source : {}) });
  const { v: _v, seed: _seed, active: _active, ...own } = prev ?? { v: 1 as const, seed: 0 };
  if (!on) {
    // Switch off: the stamp stops switching anything on, but the owner's areas / hidden / off are KEPT (inactive stamp), so turning the switch back on loses nothing.
    const keep = Object.keys(own).length > 0;
    if (!keep) {
      if (!('seoGuides' in sd)) return sd;
      const { seoGuides: _drop, ...rest } = sd;
      return rest as T;
    }
    return { ...sd, seoGuides: { v: 1, seed: fnv1a(slug), ...own, active: false } };
  }
  return { ...sd, seoGuides: { v: 1, seed: fnv1a(slug), ...own } };
}

/**
 * For every writer of the stored copy that is NOT an owner publish (the web-edit deploy gate, a fresh checkout copy, save-pending-site): the client's `seoGuides` is ignored and the
 * STORED stamp (cleaned, active or inactive) is kept, so a client can neither switch the guides on nor lose the stamp. No environment is read: only an owner publish creates, activates or deactivates a stamp.
 */
export function inheritSeoGuides<T extends { seoGuides?: unknown }>(sd: T, previous: { seoGuides?: unknown } | null | undefined): T {
  const prev = seoGuidesRaw(previous);
  if (prev) return { ...sd, seoGuides: prev };
  if (!('seoGuides' in sd)) return sd;
  const { seoGuides: _drop, ...rest } = sd;
  return rest as T;
}

// ── Stored settings ─────────────────────────────────────────────────────────────────────────────

export interface GuideSettings { sel: GuidePageId[] | null; hidden: Set<GuidePageId>; off: boolean }

/** The owner's guide settings: extraPages first, then (where extraPages does not carry the field) the stamp's `hidden` / `off`. Known ids only, nothing else is read. */
export function guideSettings(d: Pick<WebsiteData, 'extraPages'> & { seoGuides?: unknown }): GuideSettings {
  const ep = d.extraPages as unknown;
  const e = (ep && typeof ep === 'object' && !Array.isArray(ep) ? ep : {}) as Record<string, unknown>;
  const sg = seoGuidesRaw(d); // an inactive stamp still carries the owner's hidden / off
  const sel = own(e, 'guidesSel') ? idList(e.guidesSel) : [];
  const hidden: GuidePageId[] = own(e, 'guidesHidden') ? idList(e.guidesHidden) : (sg?.hidden as GuidePageId[] | undefined) ?? [];
  const off = own(e, 'guidesOff') ? e.guidesOff === true : sg?.off === true;
  return { sel: sel.length ? sel : null, hidden: new Set(hidden), off };
}

// ── The gate ────────────────────────────────────────────────────────────────────────────────────

/** Is this site stamped for SEO guides AND does it pass the stamped gate? Multi-page, a file page besides Home, barber niche, not switched off. Never needs searchPagesOn or pages v2. */
export function guidesV2On(d: WebsiteData, set: PageSet): boolean {
  return !!seoGuidesOf(d) && isMultiPage(d) && hasFilePages(set) && nicheOf(d).key === 'barber' && !guideSettings(d).off;
}

/** Does this site get guide pages at all? The stamped gate, or the old one: web-created, pages v2, multi-page, barber niche, and not switched off. */
export function guidesApply(d: WebsiteData, set: PageSet): boolean {
  return guidesV2On(d, set) || (hasFilePages(set) && hasPagesV2(d) && searchPagesOn(d) && nicheOf(d).key === 'barber' && !guideSettings(d).off);
}

// ── Eligibility and the plan ────────────────────────────────────────────────────────────────────

/** The structural guides (familyKeywords.structuralGuide, the closed vocabulary) of the titled services. */
function serviceGuideIds(d: Pick<WebsiteData, 'services'>): Set<string> {
  const out = new Set<string>();
  for (const s of Array.isArray(d.services) ? d.services : []) {
    const t = plainText(s?.title);
    const g = t ? structuralGuide(t) : null;
    if (g) out.add(g);
  }
  return out;
}

/** Does any service name mention a beard or a shave (beard, shave, shaving, razor, goatee, moustache / mustache)? Names only, case-insensitive. */
const BEARD_SERVICE = /beard|shav(?:e|ing)|razor|goatee|mou?stache|mustache/i;
export function hasBeardService(d: Pick<WebsiteData, 'services'>): boolean {
  return (Array.isArray(d.services) ? d.services : []).some((s) => BEARD_SERVICE.test(plainText(s?.title)));
}

/** What a topic needs, from the V2 content when this is a stamped site and the library has it, else from V1. */
const whenOf = (id: GuidePageId, v2: boolean): GuideWhenV2 | undefined => {
  const def2 = v2 ? GUIDE_LIBRARY_V2[id] : undefined;
  if (def2) return def2.when;
  return isLegacyGuideId(id) ? GUIDE_LIBRARY[id].when : undefined;
};

/**
 * Is this guide offered to this site? A general guide always; a conditional one only when the closed vocabulary finds a matching service.
 * `v2` (a stamped site): a topic with V2 content is offered by its V2 conditions; a V2-only topic with no content is never offered; `area-guide` only when the owner typed areas.
 */
export function guideEligible(d: Pick<WebsiteData, 'services'> & { seoGuides?: unknown }, id: GuidePageId, seen: Set<string> = serviceGuideIds(d), set?: PageSet, v2 = false): boolean {
  if (!isLegacyGuideId(id) && !(v2 && GUIDE_LIBRARY_V2[id])) return false;
  // A real page on the same topic is never repeated by a guide: first visit -> prepare-your-visit, hair care -> hair-care-basics, beard care -> beard-care-basics.
  const covered = id === 'prepare-your-visit' ? 'first-visit' : id === 'hair-care-basics' ? 'hair-care' : id === 'beard-care-basics' ? 'beard-care' : null;
  if (covered && set?.files.some((f) => f.key === covered)) return false;
  // The ONE neighbourhood page exists only for areas the owner typed (never guessed).
  if (id === 'area-guide') return (seoGuidesOf(d)?.areas?.length ?? 0) > 0;
  const when = whenOf(id, v2);
  if (!when) return true;
  if (when === 'areas') return (seoGuidesOf(d)?.areas?.length ?? 0) > 0;
  if (when === 'fade-or-taper') return seen.has('fade') || seen.has('taper');
  if (when === 'kids-cut') return seen.has('kids-cut');
  if (when === 'beard-service') return hasBeardService(d);
  return seen.has('shave');
}

export interface GuidePlan {
  /** Real pages counted. */
  real: number;
  /** Pages added (hub + guides, hidden ones included): 1 .. GUIDE_ADDED_CAP. */
  added: number;
  /** The guide ids that fill the slots, in order, before the owner's hides. */
  slots: GuidePageId[];
  /** slots minus the owner's hides: the guides that are files. */
  shown: GuidePageId[];
}

/** The ids in a seed-dependent order (stable: the same seed always gives the same order; ties keep library order). */
export function seededOrder<T extends string>(ids: readonly T[], seed: number): T[] {
  return ids.map((id, i) => ({ id, i, h: fnv1a(`${seed}:order:${id}`) })).sort((a, b) => a.h - b.h || a.i - b.i).map((x) => x.id);
}

/**
 * The guides of a site, or null (gate closed, floor already met, or nothing left to show). Deterministic: the same data always gives the same
 * plan, and it depends on `real` only, never on the guides themselves.
 * A stamped site chooses among all eligible topics by a seeded shuffle, so sites do not all show the same ones; an unstamped site uses the library order.
 */
export function planGuides(d: WebsiteData, set: PageSet): GuidePlan | null {
  if (!guidesApply(d, set)) return null;
  const real = countRealPages(set);
  const need = PAGE_FLOOR - real;
  if (need <= 0) return null;
  const added = Math.min(GUIDE_ADDED_CAP, need);
  const want = Math.max(1, added - 1);
  const v2 = !!seoGuidesOf(d);
  const st = guideSettings(d);
  const seen = serviceGuideIds(d);
  // The stored selection of an unstamped site can only name V1 topics (a V2-only id is never offered there).
  const sel = st.sel ? (v2 ? st.sel : st.sel.filter(isLegacyGuideId)) : null;
  // A stored selection is an ORDER, not a whitelist: ids it does not list (a partial list, or guides added to the library later) follow it in library
  // order, so a site never ends under the floor because of a short list. Removing a guide is `guidesHidden`, which stays hidden either way.
  const after = (base: readonly GuidePageId[]): GuidePageId[] => (sel ? [...sel, ...base.filter((id) => !sel.includes(id))] : [...base]);
  const legacyOrder = after(GUIDE_PAGE_IDS);
  const order = v2 ? after(seededOrder(GUIDE_ALL_IDS, seedOf(d))) : legacyOrder;
  // The owner chose the beard guide by name in the saved selection: keep it even without a beard service.
  const offeredAs = (id: GuidePageId, asV2: boolean): boolean => guideEligible(d, id, seen, set, asV2) || (whenOf(id, asV2) === 'beard-service' && !!sel?.includes(id) && (isLegacyGuideId(id) || (asV2 && !!GUIDE_LIBRARY_V2[id])));
  const offered = (id: GuidePageId): boolean => offeredAs(id, v2);
  // HIDDEN STAYS HIDDEN (2026-11-17): an owner who hid every guide the old selection offered (first 17 ids, cap 12) switched the guides off in effect.
  // The guides added later were never hidden, so they must not come back: nothing is added for that site.
  if (st.hidden.size) {
    const oldWant = Math.max(1, Math.min(LEGACY_ADDED_CAP, need) - 1);
    const legacy = legacyOrder.filter((id) => LEGACY_GUIDE_IDS.includes(id) && offeredAs(id, false)).slice(0, oldWant);
    if (legacy.length && legacy.every((id) => st.hidden.has(id))) return null;
  }
  const slots = order.filter(offered).slice(0, want);
  const shown = slots.filter((id) => !st.hidden.has(id));
  if (!shown.length) return null;
  return { real, added, slots, shown };
}

export const guideHref = (id?: GuidePageId): string => (id ? `/${GUIDES_DIR}/${id}/` : `/${GUIDES_DIR}/`);
export const guidePath = (id?: GuidePageId): string => (id ? `${GUIDES_DIR}/${id}/index.html` : `${GUIDES_DIR}/index.html`);

// ── The owner's words (copy keys) ───────────────────────────────────────────────────────────────

export const GUIDE_TITLE_MAX = 60;
export const GUIDE_TEXT_MAX = 600;
export const GUIDE_LINE_MAX = 300;
/** The most `guides.*` keys a site may carry and the most characters they may hold in total. */
export const MAX_GUIDE_KEYS = 100;
export const GUIDE_COPY_TOTAL_MAX = 30000;
const GUIDE_KEY_MAX = 60;

type KeyKind = 'title' | 'block' | 'line';
export interface GuideKey { target: 'hub' | GuidePageId; part: 'title' | 'intro' | 'points' | 'tip' | 'line'; kind: KeyKind; max: number }

/** `guides.<id>.title|intro|points|tip` or `guides.hub.title|intro|line`; null for anything else. */
export function parseGuideKey(key: unknown): GuideKey | null {
  if (typeof key !== 'string' || key.length > GUIDE_KEY_MAX) return null;
  const m = /^guides\.([a-z-]+)\.(title|intro|points|tip|line)$/.exec(key);
  if (!m) return null;
  const part = m[2] as GuideKey['part'];
  if (m[1] === 'hub') {
    if (part === 'title') return { target: 'hub', part, kind: 'title', max: GUIDE_TITLE_MAX };
    if (part === 'intro') return { target: 'hub', part, kind: 'block', max: GUIDE_HUB.introMax };
    if (part === 'line') return { target: 'hub', part, kind: 'line', max: GUIDE_HUB.servicesLineMax };
    return null;
  }
  if (!isGuidePageId(m[1]) || part === 'line') return null;
  return { target: m[1], part, kind: part === 'title' ? 'title' : 'block', max: part === 'title' ? GUIDE_TITLE_MAX : GUIDE_TEXT_MAX };
}
export const isGuideKey = (key: unknown): boolean => parseGuideKey(key) !== null;
/** Every key the editor may write for guides. */
export const GUIDE_COPY_KEYS: readonly string[] = [
  'guides.hub.title', 'guides.hub.intro', 'guides.hub.line',
  ...GUIDE_ALL_IDS.flatMap((id) => (['title', 'intro', 'points', 'tip'] as const).map((p) => `guides.${id}.${p}`)),
];

/** An owner text for a block: paragraphs / list items one per line, each line plain text under the SEO text rules. Never repaired. */
function checkBlock(raw: unknown, max: number): { ok: true; text: string } | { ok: false; reason: SeoReason } {
  if (typeof raw !== 'string') return { ok: false, reason: 'not_text' };
  if (raw.length > max * 2) return { ok: false, reason: 'too_long_raw' };
  const out: string[] = [];
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim())) {
    if (line === '') { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    const r = checkPlainLine(max, max * 2, line);
    if (!r.ok) return r;
    out.push(r.text);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  if (!out.length) return { ok: false, reason: 'too_few_letters' };
  const text = out.join('\n');
  if (Array.from(text).length > max) return { ok: false, reason: 'too_long' };
  return { ok: true, text };
}

/** The text to print for an owner value under `key`, or the reason it cannot be used. */
export function checkGuideCopy(key: string, raw: unknown): { ok: true; text: string } | { ok: false; reason: SeoReason } {
  const k = parseGuideKey(key);
  if (!k) return { ok: false, reason: 'bad_key' };
  if (k.kind === 'block') return checkBlock(raw, k.max);
  return checkPlainLine(k.max, k.max * 2, raw);
}

const OVERRIDES = new WeakMap<object, Map<string, string>>();
/** The owner's guide texts that count: known keys, valid values, capped in number and in total length. */
export function guideOverrides(d: Pick<WebsiteData, 'copy'>): Map<string, string> {
  const raw = d.copy;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return new Map();
  const hit = OVERRIDES.get(raw);
  if (hit) return hit;
  const out = new Map<string, string>();
  let total = 0;
  for (const key of GUIDE_COPY_KEYS) {
    if (out.size >= MAX_GUIDE_KEYS) break;
    if (!own(raw, key)) continue;
    const r = checkGuideCopy(key, (raw as Record<string, unknown>)[key]);
    if (!r.ok) continue;
    total += r.text.length;
    if (total > GUIDE_COPY_TOTAL_MAX) break;
    out.set(key, r.text);
  }
  OVERRIDES.set(raw, out);
  return out;
}

/**
 * Keeps an invalid `guides.*` copy value out of the stored draft (the same contract as seoSanitize): a value that is not text, too long, not plain text,
 * a key the renderer does not know, or past MAX_GUIDE_KEYS is dropped and listed; the rest of the data is untouched and a save is never blocked.
 * Empty text ("no override") is kept. Never mutates; returns the same object when nothing is dropped.
 */
export function guideCopySanitize<T>(sd: T): { siteData: T; problems: SeoFieldProblem[] } {
  const copy = (sd as { copy?: unknown } | null | undefined)?.copy;
  if (!copy || typeof copy !== 'object' || Array.isArray(copy)) return { siteData: sd, problems: [] };
  const drop = new Map<string, SeoFieldProblem>();
  let kept = 0;
  for (const key of Object.keys(copy)) {
    if (!key.startsWith('guides.')) continue;
    const v = (copy as Record<string, unknown>)[key];
    const k = parseGuideKey(key);
    const where = { page: k ? `guide:${k.target}` : key.slice(0, GUIDE_KEY_MAX), field: null, key: key.slice(0, GUIDE_KEY_MAX) };
    let reason: SeoReason | null = null;
    if (!k) reason = 'bad_key';
    else if (typeof v !== 'string') reason = 'not_text';
    else if (v.trim() !== '') { const r = checkGuideCopy(key, v); if ('reason' in r) reason = r.reason; }
    if (!reason && ++kept > MAX_GUIDE_KEYS) reason = 'too_many';
    if (reason) drop.set(key, { ...where, reason });
  }
  if (!drop.size) return { siteData: sd, problems: [] };
  // defineProperty, not assignment: an own `__proto__` key stays an own entry and never changes the prototype of the rebuilt object.
  const next: Record<string, unknown> = {};
  for (const key of Object.keys(copy)) if (!drop.has(key)) Object.defineProperty(next, key, { value: (copy as Record<string, unknown>)[key], enumerable: true, writable: true, configurable: true });
  return { siteData: { ...sd, copy: next }, problems: [...drop.values()] };
}

// ── Resolving the text of a guide ───────────────────────────────────────────────────────────────

const lintMemo = new Map<string, boolean>();
const sentenceOk = (s: string, def: GuideDef): boolean => {
  const k = `${def.allow.join(',')}|${s}`;
  let v = lintMemo.get(k);
  if (v === undefined) { v = guideSentenceProblems(s, def.allow).length === 0; lintMemo.set(k, v); }
  return v;
};

type SeededSite = Pick<WebsiteData, 'extraPages'> & { seoGuides?: unknown };

/** An owner pick stored under `key` (a non-negative integer), or null. */
function readPick(d: Pick<WebsiteData, 'extraPages'>, key: string): number | null {
  const pick = (d.extraPages as { pick?: unknown } | undefined)?.pick;
  if (!pick || typeof pick !== 'object' || !Object.prototype.hasOwnProperty.call(pick, key)) return null;
  const v = (pick as Record<string, unknown>)[key];
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
}

/**
 * The V1 wording (0..2) of a block. UNSTAMPED: variantIndex (the stored seed, or 0 with none), exactly as before. STAMPED: the owner's pick (0..2) else a hash of the
 * site's seed (extraPages.seed or the stamp's), so a pre-v2 site with no seed of its own still varies. An owner's existing pick is the same in both worlds.
 */
function wording(d: SeededSite, key: string): 0 | 1 | 2 {
  if (!seoGuidesOf(d)) return variantIndex(d, key);
  const p = readPick(d, key);
  if (p !== null && p <= 2) return p as 0 | 1 | 2;
  return (fnv1a(`${seedOf(d)}:${key}`) % 3) as 0 | 1 | 2;
}

/** The V2 wording (0..n-1) of a block / title / blurb / description, in its own key space `extraPages.pick["g2.<key>"]` (the shared `% 3` picker is left alone). */
export function guideVariant(d: SeededSite, key: string, n: number): number {
  if (n <= 1) return 0;
  const p = readPick(d, `g2.${key}`);
  if (p !== null && p < n && p <= G2_PICK_CAP) return p;
  return fnv1a(`${seedOf(d)}:g2.${key}`) % n;
}

/** Did the owner pick a V1 wording (0..2) for this block? It then keeps rendering that wording on a stamped site. */
const hasLegacyPick = (d: Pick<WebsiteData, 'extraPages'>, id: GuidePageId, blockId: string): boolean => {
  if (!isLegacyGuideId(id)) return false;
  const p = readPick(d, `guides.${id}.${blockId}`);
  return p !== null && p <= 2;
};

/** The picked wording of a library block with every sentence re-linted (a failing sentence is dropped, never repaired); the next wording when none is left. */
function libraryBlock(d: SeededSite, id: LegacyGuideId, blockId: 'intro' | 'points' | 'tip'): { sentences: string[]; styles: StyleId[] | null } {
  const def = GUIDE_LIBRARY[id];
  const block = def.blocks.find((b) => b.id === blockId)!;
  const first = wording(d, `guides.${id}.${blockId}`);
  for (const v of [first, ...[0, 1, 2].filter((i) => i !== first)]) {
    const sentences: string[] = [];
    const styles: StyleId[] = [];
    block.variants[v].forEach((s, j) => { if (sentenceOk(s, def)) { sentences.push(s); if (block.styleOf) styles.push(block.styleOf[v][j]); } });
    if (sentences.length) return { sentences, styles: block.styleOf ? styles : null };
  }
  return { sentences: [], styles: null };
}

/**
 * Hairstyle ideas for a shop that really offers cuts of this list: when 2 or more styles match the titles of the shop's service pages (styleMatchesTitle),
 * only those styles are described, using the matching sentence of every wording (deduped, library order). Fewer than 2 matches: null, and the picked general wording shows.
 * Never claims the shop offers a style: the words only describe the style.
 */
function shopStyles(d: Pick<WebsiteData, 'extraPages'>, id: LegacyGuideId, titles: readonly string[]): { sentences: string[]; styles: StyleId[] | null } | null {
  const def = GUIDE_LIBRARY[id];
  const block = def.blocks.find((b) => b.id === 'points')!;
  if (!block.styleOf) return null;
  const hit = new Map<StyleId, boolean>();
  const matches = (st: StyleId): boolean => { let v = hit.get(st); if (v === undefined) { v = titles.some((t) => styleMatchesTitle(st, t)); hit.set(st, v); } return v; };
  const sentences: string[] = [];
  const styles: StyleId[] = [];
  for (let v = 0; v < 3; v++) block.variants[v].forEach((s, j) => {
    const st = block.styleOf![v][j];
    if (matches(st) && !sentences.includes(s) && sentenceOk(s, def)) { sentences.push(s); styles.push(st); }
  });
  return new Set(styles).size >= 2 ? { sentences, styles } : null;
}

const paragraphs = (text: string): string[] => text.split(/\n\s*\n/).map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean);
const lines = (text: string): string[] => text.split('\n').map((l) => l.trim()).filter(Boolean);

/** One resolved V2 block: sentences as segments (a link or a service name inside a sentence stays a link). */
export interface GuideBlockView { id: V2BlockId; h: string; kind: 'p' | 'list' | 'step'; items: Seg[][] }

export interface GuideView {
  id: GuidePageId;
  title: string;
  intro: string[];
  pointsHeading: string;
  points: string[];
  /** The style each point defines (hairstyle ideas, library wording only); null when the owner's own list is shown. */
  styles: StyleId[] | null;
  tipHeading: string;
  tip: string[];
  /** V2 only (a stamped site, a topic with V2 content, and an env): the resolved blocks and what the SEO rules need. */
  v2?: {
    description: string;
    blocks: GuideBlockView[];
    faq: { q: string; items: Seg[][] }[];
    /** The shop has a place to name (pgPlace). */
    place: boolean;
    /** The distinct pieces of the shop's own data printed on the page: address, phone, openDays, areas, and one per service named ({svc:x}). {link:*} never counts. */
    facts: string[];
    /** structuralGuide() ids of the services this topic links to. */
    svcGuides: readonly string[];
  };
}

// ── V2 text: templates with tokens, six wordings ────────────────────────────────────────────────

const V2_BLOCK_KIND: Record<V2BlockId, GuideBlockView['kind']> = { intro: 'p', points: 'list', steps: 'step', local: 'p', tip: 'p' };
const V2_OWN_KEYS: readonly V2BlockId[] = ['intro', 'points', 'tip'];
const GUIDE_TITLE_V2_MAX = 80;

const v2Memo = new Map<string, boolean>();
/** A template passes every layer (guideV2SentenceProblems), checked again at render time and memoised: a bad string can never reach a page. */
function v2Ok(tpl: string, def: GuideDefV2, kind: 'sentence' | 'question' | 'heading'): boolean {
  const k = `${kind}|${def.allow.join(',')}|${(def.allowTools ?? []).join(',')}|${tpl}`;
  let v = v2Memo.get(k);
  if (v === undefined) { v = guideV2SentenceProblems(tpl, def.allow, def.allowTools ?? [], kind).length === 0; v2Memo.set(k, v); }
  return v;
}
const v2Resolve = (env: CopyEnv, tpl: string, def: GuideDefV2, kind: 'sentence' | 'question' | 'heading'): Seg[] | null =>
  v2Ok(tpl, def, kind) ? resolveSentence(env, tpl, def.allow, null, true, def.allowTools ?? []) : null;

/** The order the wordings are tried in: the picked one, then the rest (the data decides which resolve, never the seed). */
const tryOrder = (first: number, n: number): number[] => [first, ...Array.from({ length: n }, (_, i) => i).filter((i) => i !== first)];

/** One short text (title, blurb, description): the first wording, from the picked one, that resolves and fits `max`. '' when none does. */
function v2Line(env: CopyEnv, d: SeededSite, key: string, list: readonly string[] | undefined, def: GuideDefV2, kind: 'sentence' | 'heading', max: number): string {
  if (!list?.length) return '';
  for (const i of tryOrder(guideVariant(d, key, list.length), list.length)) {
    const segs = v2Resolve(env, list[i], def, kind);
    const text = segs ? segsText(segs).replace(/\s+/g, ' ').trim() : '';
    if (text && Array.from(text).length <= max) return text;
  }
  return '';
}

/** The sentences of one block: the picked wording with every sentence resolved (a sentence with a missing value is dropped); the next wording when none is left. */
function v2Sentences(env: CopyEnv, d: SeededSite, key: string, variants: readonly (readonly string[])[], def: GuideDefV2, onTemplate?: (tpl: string) => void): Seg[][] {
  if (!variants.length) return [];
  for (const i of tryOrder(guideVariant(d, key, variants.length), variants.length)) {
    const out: Seg[][] = [];
    const used: string[] = [];
    for (const tpl of variants[i]) { const segs = v2Resolve(env, tpl, def, 'sentence'); if (segs) { out.push(segs); used.push(tpl); } }
    if (out.length) { used.forEach((t) => onTemplate?.(t)); return out; }
  }
  return [];
}

// ── Sentence-level mixing (owner decision 2026-11-30) ───────────────────────────────────────────
// Whole wordings made every site with the same wording pick a near-copy of another. So unless the owner PICKED a wording (extraPages.pick["g2.<id>.<block>"]), each block is
// built per site from the sentences of all six wordings: an opener drawn from the wordings' first sentences, a closer from their last, and the middle from the rest, in a seeded order
// (a list block is drawn from one pool; `steps` keep the order of their original positions). A sentence that leans on the one before it ("Then ...", "These ...") travels with it.
// Sentences whose token has no value are skipped and the next candidate is tried, so a block is never half-filled.
/**
 * A sentence that reads as dependent: it points back at something said before it (it, they, them, those, these, that, this, both, one, "the rest", "that part", "if not", "also", "then",
 * "next", "the same", "which one", "the other", "either way", "that way" ...). Anywhere in the sentence, not only at the start. A dependent sentence is only ever printed right after its
 * ORIGINAL predecessor (mixUnits merges them); the first sentence of a wording is written as an opener and always stands alone.
 */
export const DEPENDENT = new RegExp([
  // a pronoun or connective that opens the sentence needs the one before it
  "^(?:it|its|they|them|those|these|that|this|both|either|then|so|and|but|also|the rest|the same|one|neither|instead|otherwise|if not|if you do not|if you don't|if so|next)\\b",
  // a reference back, anywhere in the sentence
  "\\b(?:the one|which one|wear one|have one|pick one|choose one|about it|describe it|say it|listen to it|ask it|show it|use it|bring it|keep it|check it|give it|try it|leave it|take those|using both|both|those|these|that part|the occasion|the rest|either way|that way|the two jobs|the other|the same|also|then|if not|if you do not|if you don't|if so|do the same)\\b",
  "\\bnext\\.$",
].join('|'), 'i');
export const isDependentSentence = (t: string): boolean => DEPENDENT.test(t.replace(/\{[^{}]*\}/g, ' tok '));
interface MixUnit { tpls: string[]; rel: number }
function mixUnits(variants: readonly (readonly string[])[]): { first: MixUnit[]; last: MixUnit[]; mid: MixUnit[]; all: MixUnit[] } {
  const first: MixUnit[] = []; const last: MixUnit[] = []; const mid: MixUnit[] = []; const all: MixUnit[] = [];
  for (const w of variants) {
    const units: string[][] = [];
    w.forEach((t, j) => { if (j > 0 && isDependentSentence(t)) units[units.length - 1].push(t); else units.push([t]); });
    units.forEach((tpls, k) => {
      const u: MixUnit = { tpls, rel: units.length > 1 ? k / (units.length - 1) : 0 };
      all.push(u);
      if (k === 0) first.push(u); else if (k === units.length - 1) last.push(u); else mid.push(u);
    });
  }
  return { first, last, mid, all };
}

/** The sentences of one block, mixed per site. `kind` p: opener + middle + closer; list / step: one pool (steps ordered by original position). `needFact`: keep at least one fact-token sentence. */
function v2Mixed(env: CopyEnv, d: SeededSite, key: string, variants: readonly (readonly string[])[], def: GuideDefV2, kind: 'p' | 'list' | 'step', onTemplate: ((tpl: string) => void) | undefined, needFact = false, avoid: readonly string[] = [], page: { texts: Set<string>; facts: Set<string> } = { texts: new Set(), facts: new Set() }): Seg[][] {
  const seed = seedOf(d);
  const h = (label: string, t: string): number => fnv1a(`${seed}:mix:${key}:${label}:${t}`);
  const shuffled = (label: string, us: MixUnit[]): MixUnit[] => [...us].sort((a, b) => h(label, a.tpls[0]) - h(label, b.tpls[0]));
  const resolveUnit = (u: MixUnit): Seg[][] | null => { const out: Seg[][] = []; for (const t of u.tpls) { const r = v2Resolve(env, t, def, 'sentence'); if (!r) return null; out.push(r); } return out; };
  const { first, last, mid, all } = mixUnits(variants);
  const target = 3 + (h('len', '') % 3);
  const chosen: { u: MixUnit; segs: Seg[][]; where: 'first' | 'mid' | 'last' }[] = [];
  const seen = new Set<string>(avoid); // sentences already printed in another block of this page are never repeated
  const count = () => chosen.reduce((n, c) => n + c.segs.length, 0);
  const take = (label: string, pool: MixUnit[], where: 'first' | 'mid' | 'last', room: number): boolean => {
    for (const u of shuffled(label, pool)) {
      if (u.tpls.some((t) => seen.has(t))) continue;
      // The same piece of the shop's data (address, phone, open days, areas, one service) is never printed twice on a page, and neither is the same resolved sentence.
      if (shopFactsOf(u.tpls).some((f) => page.facts.has(f))) continue;
      const segs = resolveUnit(u);
      if (!segs || segs.length > room) continue;
      if (segs.some((sg) => page.texts.has(segsText(sg)))) continue;
      u.tpls.forEach((t) => seen.add(t));
      segs.forEach((sg) => page.texts.add(segsText(sg)));
      shopFactsOf(u.tpls).forEach((f) => page.facts.add(f));
      chosen.push({ u, segs, where });
      return true;
    }
    return false;
  };
  if (kind === 'p') {
    take('first', first, 'first', target);
    take('last', last, 'last', target - count());
    while (count() < target && take(`mid${count()}`, mid, 'mid', target - count())) { /* fill */ }
    if (count() < 3) while (count() < target && take(`any${count()}`, all, 'mid', target - count())) { /* fall back to any unit */ }
  } else {
    while (count() < target && take(`pool${count()}`, all, 'mid', target - count())) { /* draw */ }
  }
  if (needFact && !chosen.some((c) => c.u.tpls.some((t) => FACT_TOKEN.test(t)))) {
    // The local block keeps at least one sentence that points at the shop's own pages or data.
    const factUnits = all.filter((u) => u.tpls.some((t) => FACT_TOKEN.test(t)));
    const drop = [...chosen].reverse().find((c) => c.where === 'mid') ?? chosen[chosen.length - 1];
    for (const u of shuffled('fact', factUnits)) {
      if (shopFactsOf(u.tpls).some((f) => page.facts.has(f))) continue;
      const segs = resolveUnit(u);
      if (!segs || seen.has(u.tpls[0]) || segs.some((sg) => page.texts.has(segsText(sg)))) continue;
      if (drop) chosen.splice(chosen.indexOf(drop), 1);
      u.tpls.forEach((t) => seen.add(t));
      segs.forEach((sg) => page.texts.add(segsText(sg)));
      shopFactsOf(u.tpls).forEach((f) => page.facts.add(f));
      chosen.push({ u, segs, where: 'mid' });
      break;
    }
  }
  const order = (c: { u: MixUnit; where: string }): number => (c.where === 'first' ? -1 : c.where === 'last' ? 2 : kind === 'step' ? c.u.rel : kind === 'list' ? h('order', c.u.tpls[0]) / 4294967296 : c.u.rel);
  chosen.sort((a, b) => order(a) - order(b));
  const used = chosen.flatMap((c) => c.u.tpls);
  const segs = chosen.flatMap((c) => c.segs);
  if (!segs.length) return v2Sentences(env, d, key, variants, def, onTemplate);
  used.forEach((t) => onTemplate?.(t));
  return segs;
}

/** Heading pools (varied per site): the topic's own heading plus these neutral ones, each meaning something that fits any body of that block. All are checked by the V2 lint in the tests. */
export const GENERIC_HEADINGS: Record<'points' | 'steps' | 'local' | 'tip', readonly string[]> = {
  points: ['Good to know', 'A few pointers'],
  steps: ['Step by step', 'The steps in order'],
  local: [], // the local block keeps the topic's own heading: its sentences differ too much for a shared one to fit
  tip: ['Keep in mind', 'One more thing', 'A last word'],
};

/** The distinct real shop data the printed templates carry: {address}, {phone}, {openDays}, {areas} and each {svc:x}. Links to the shop's own pages are navigation, not data, and never count. */
export function shopFactsOf(tpls: readonly string[]): string[] {
  const out = new Set<string>();
  for (const t of tpls) for (const m of t.matchAll(/\{(address|phone|openDays|areas|svc:[a-z-]+)\}/g)) out.add(m[1]);
  return [...out];
}

/** A template that carries a fact of the SHOP (its address, phone, open days, one of its services, a page of its own site): the only kind that makes a guide worth indexing. {shop}, {place} and {industry} alone are not facts. */
export const FACT_TOKEN = /\{(?:address|phone|openDays|areas|svc:[a-z-]+|link:[a-z]+)\}/;

const textSegs = (t: string): Seg[] => [{ t: 'text', s: t }];
/** A paragraph block's sentences as ONE item (joined by a space, like V1), a list's as one item each. */
const asItems = (kind: GuideBlockView['kind'], sentences: Seg[][]): Seg[][] =>
  kind === 'p' && sentences.length ? [sentences.reduce<Seg[]>((acc, segs, i) => (i === 0 ? [...segs] : [...acc, { t: 'text' as const, s: ' ' }, ...segs]), [])] : sentences;

/** The title of a topic as the pages print it: the owner's own words, else (stamped, V2 content, env) the first V2 title that resolves, else the V1 title. */
export function guideTitleOf(d: Pick<WebsiteData, 'copy' | 'extraPages'> & { seoGuides?: unknown }, id: GuidePageId, env?: CopyEnv): string {
  const own = guideOverrides(d).get(`guides.${id}.title`);
  if (own !== undefined) return own;
  const def2 = env && seoGuidesOf(d) ? GUIDE_LIBRARY_V2[id] : undefined;
  const t2 = def2 && env ? v2Line(env, d, `${id}.title`, def2.titles, def2, 'heading', GUIDE_TITLE_V2_MAX) : '';
  return t2 || (isLegacyGuideId(id) ? GUIDE_LIBRARY[id].title : '');
}
/** The one line the hub prints under a title. */
export function guideBlurbOf(d: SeededSite, id: GuidePageId, env?: CopyEnv): string {
  const def2 = env && seoGuidesOf(d) ? GUIDE_LIBRARY_V2[id] : undefined;
  const b2 = def2 && env ? v2Line(env, d, `${id}.blurb`, def2.blurbs, def2, 'sentence', 200) : '';
  return b2 || (isLegacyGuideId(id) ? GUIDE_LIBRARY[id].blurb : '');
}

function resolveGuideV2(d: Pick<WebsiteData, 'extraPages' | 'copy'> & { seoGuides?: unknown }, id: GuidePageId, def: GuideDefV2, env: CopyEnv): GuideView {
  const ov = guideOverrides(d);
  const blocks: GuideBlockView[] = [];
  const used: string[] = []; // every template printed
  const pageState = { texts: new Set<string>(), facts: new Set<string>() }; // resolved sentences and shop data already printed on this page
  const present = (['intro', 'points', 'steps', 'local', 'tip'] as const).filter((b) => def.blocks[b] || (V2_OWN_KEYS.includes(b) && ov.has(`guides.${id}.${b}`)));
  for (const b of present) {
    const blk: GuideBlockV2 | undefined = def.blocks[b];
    const kind = V2_BLOCK_KIND[b];
    const h = blk?.h ?? (isLegacyGuideId(id) ? GUIDE_LIBRARY[id].blocks.find((x) => x.id === b)?.h ?? '' : '');
    const mine = V2_OWN_KEYS.includes(b) ? ov.get(`guides.${id}.${b}`) : undefined;
    let items: Seg[][];
    if (mine !== undefined) items = (kind === 'list' ? lines(mine) : paragraphs(mine)).map(textSegs);
    else if (isLegacyGuideId(id) && V2_OWN_KEYS.includes(b) && hasLegacyPick(d, id, b)) items = asItems(kind, libraryBlock(d, id, b as 'intro' | 'points' | 'tip').sentences.map(textSegs));
    else {
      const key = `${id}.${b}`;
      const variants = blk?.variants ?? [];
      const picked = readPick(d, `g2.${key}`);
      const useTpl = (tpl: string): void => { used.push(tpl); };
      // An owner pick keeps its whole wording; otherwise the block is mixed from all six (sentence level).
      items = asItems(kind, picked !== null && picked < variants.length ? v2Sentences(env, d, key, variants, def, useTpl) : v2Mixed(env, d, key, variants, def, kind, useTpl, b === 'local', [...used], pageState));
    }
    const hpool = b === 'intro' ? [h] : [h, ...GENERIC_HEADINGS[b]].filter(Boolean);
    const heading = hpool.length > 1 && h !== '' && mine === undefined ? hpool[fnv1a(`${seedOf(d)}:g2.${id}.${b}.h`) % hpool.length] : h;
    if (items.length) blocks.push({ id: b, h: heading, kind, items });
  }
  // The order of the two list blocks varies by site (seeded, two orders): points then steps, or steps then points.
  const pi = blocks.findIndex((x) => x.id === 'points');
  const si = blocks.findIndex((x) => x.id === 'steps');
  if (pi >= 0 && si >= 0 && fnv1a(`${seedOf(d)}:g2.${id}.order`) % 2 === 1) [blocks[pi], blocks[si]] = [blocks[si], blocks[pi]];
  // Which questions a site shows, and in which order, varies by seed (two or three of the topic's questions); each answer is mixed like any block.
  const questions = (def.faq ?? []).map((f, i) => ({ f, i })).sort((a, b) => fnv1a(`${seedOf(d)}:g2.${id}.faqq.${a.i}`) - fnv1a(`${seedOf(d)}:g2.${id}.faqq.${b.i}`));
  const faqCount = questions.length > 2 ? 2 + (fnv1a(`${seedOf(d)}:g2.${id}.faqn`) % 2) : questions.length;
  const faq = questions.slice(0, faqCount).flatMap(({ f, i }) => {
    const q = v2Resolve(env, f.q, def, 'question');
    const key = `${id}.faq${i}`;
    const picked = readPick(d, `g2.${key}`);
    const items = q ? asItems('p', picked !== null && picked < f.variants.length ? v2Sentences(env, d, key, f.variants, def, (t) => used.push(t)) : v2Mixed(env, d, key, f.variants, def, 'p', (t) => used.push(t), false, [...used], pageState)) : [];
    return q && items.length ? [{ q: segsText(q).trim(), items }] : [];
  });
  const text = (b: V2BlockId): string[] => blocks.find((x) => x.id === b)?.items.map((it) => segsText(it)) ?? [];
  const intro = text('intro');
  const title = guideTitleOf(d, id, env);
  const description = v2Line(env, d, `${id}.description`, def.descriptions, def, 'sentence', 155);
  return {
    id,
    title,
    intro,
    pointsHeading: blocks.find((x) => x.id === 'points')?.h ?? '',
    points: text('points'),
    styles: null,
    tipHeading: blocks.find((x) => x.id === 'tip')?.h ?? '',
    tip: text('tip'),
    v2: { description, blocks, faq, place: env.place !== '', facts: shopFactsOf(used), svcGuides: def.svcGuides ?? [] },
  };
}

/**
 * The text of one guide as the page prints it: the owner's words where they wrote some, else the picked library wording. On a stamped site a topic with V2 content
 * (and an `env` to resolve its tokens in) uses the V2 text; every other topic uses V1. A V2-only topic with no content resolves to an empty view (it is never planned).
 */
export function resolveGuide(d: Pick<WebsiteData, 'extraPages' | 'copy'> & { seoGuides?: unknown }, id: GuidePageId, shopTitles?: readonly string[], env?: CopyEnv): GuideView {
  const def2 = env && seoGuidesOf(d) ? GUIDE_LIBRARY_V2[id] : undefined;
  if (def2 && env) return resolveGuideV2(d, id, def2, env);
  if (!isLegacyGuideId(id)) return { id, title: '', intro: [], pointsHeading: '', points: [], styles: null, tipHeading: '', tip: [] };
  const def = GUIDE_LIBRARY[id];
  const ov = guideOverrides(d);
  const lib = (b: 'intro' | 'points' | 'tip') => libraryBlock(d, id, b);
  const intro = ov.get(`guides.${id}.intro`);
  const pts = ov.get(`guides.${id}.points`);
  const tip = ov.get(`guides.${id}.tip`);
  const pl = pts === undefined ? (id === 'hairstyle-ideas' && shopTitles ? shopStyles(d, id, shopTitles) ?? lib('points') : lib('points')) : null;
  return {
    id,
    title: ov.get(`guides.${id}.title`) ?? def.title,
    intro: intro !== undefined ? paragraphs(intro) : [lib('intro').sentences.join(' ')].filter(Boolean),
    pointsHeading: def.blocks.find((b) => b.id === 'points')!.h ?? '',
    points: pts !== undefined ? lines(pts) : pl!.sentences,
    styles: pl ? pl.styles : null,
    tipHeading: def.blocks.find((b) => b.id === 'tip')!.h ?? '',
    tip: tip !== undefined ? paragraphs(tip) : [lib('tip').sentences.join(' ')].filter(Boolean),
  };
}

/** Does the owner have their own words for this guide (or the hub, id `hub`)? Any valid `guides.<id>.*` copy key counts. */
export function hasOwnerGuideText(d: Pick<WebsiteData, 'copy'>, id: GuidePageId | 'hub'): boolean {
  for (const k of guideOverrides(d).keys()) if (k.startsWith(`guides.${id}.`)) return true;
  return false;
}
/** The most guides, besides the ones the owner edited, a site may have indexable. */
export const INDEX_EXTRA_MAX = 3;

/** Does this topic match one of the shop's real services? Through the topic's `svcGuides` (structuralGuide ids of the services it links to) or its `when` condition. General topics match nothing. */
export function topicMatchesServices(d: Pick<WebsiteData, 'services'>, id: GuidePageId): boolean {
  const seen = serviceGuideIds(d);
  const def2 = GUIDE_LIBRARY_V2[id];
  const sg = def2?.svcGuides?.length ? def2.svcGuides : LEGACY_LINK_SETS[id];
  if (sg?.some((g) => seen.has(g))) return true;
  const when = whenOf(id, true);
  if (when === 'fade-or-taper') return seen.has('fade') || seen.has('taper');
  if (when === 'kids-cut') return seen.has('kids-cut');
  if (when === 'shave') return seen.has('shave');
  if (when === 'beard-service') return hasBeardService(d);
  return false;
}

/**
 * Which guides of a STAMPED site are indexable (owner decision 2026-11-30, final): every guide the owner edited with their own text (copy["guides.<id>.*"]), PLUS at most INDEX_EXTRA_MAX others,
 * chosen by the site's seed among the planned guides whose topic matches one of the shop's real services. The shop's address, phone, name and place, its links and its service names inside
 * a sentence never make a guide "unique". The area guide is indexable with the owner's text only. Every other guide is `noindex,follow`, out of the sitemap, and still counts toward 21.
 */
export function indexableGuideIds(d: WebsiteData, plan: GuidePlan): Set<GuidePageId> {
  const out = new Set<GuidePageId>(plan.shown.filter((id) => hasOwnerGuideText(d, id)));
  const seed = seedOf(d);
  // Only guides with V2 text qualify: V1 text is the same on every site.
  const extra = plan.shown.filter((id) => !out.has(id) && id !== 'area-guide' && !!GUIDE_LIBRARY_V2[id] && topicMatchesServices(d, id)).sort((a, b) => fnv1a(`${seed}:idx:${a}`) - fnv1a(`${seed}:idx:${b}`) || a.localeCompare(b)).slice(0, INDEX_EXTRA_MAX);
  extra.forEach((id) => out.add(id));
  return out;
}

export interface HubView { title: string; intro: string[]; line: string }
/** The fixed rules a hub text passes (it has no service words and no tools): the same V2 guide lint as a topic with an empty `allow`. */
const HUB_DEF: GuideDefV2 = { titles: [], blurbs: [], descriptions: [], allow: [], blocks: {} };
/**
 * The hub text. A STAMPED site with an `env` gets the V2 text (GUIDE_HUB_V2: tokens, six wordings, the first that resolves from the site's pick); every other site gets the V1 text exactly
 * as before. The owner's own words (copy["guides.hub.*"]) win in both.
 */
export function resolveHub(d: Pick<WebsiteData, 'extraPages' | 'copy'> & { seoGuides?: unknown }, env?: CopyEnv): HubView {
  const ov = guideOverrides(d);
  const v2 = !!env && !!seoGuidesOf(d);
  const pick = (key: string, variants: readonly (readonly string[])[]): string => {
    const first = wording(d, key);
    for (const v of [first, ...[0, 1, 2].filter((i) => i !== first)]) {
      const ok = variants[v].filter((s) => guideSentenceProblems(s, []).length === 0);
      if (ok.length) return ok.join(' ');
    }
    return '';
  };
  const pick2 = (key: string, variants: readonly (readonly string[])[]): string => {
    const text = v2Sentences(env!, d, key, variants, HUB_DEF);
    return text.map((segs) => segsText(segs)).join(' ');
  };
  const intro = ov.get('guides.hub.intro');
  const title = ov.get('guides.hub.title') ?? (v2 ? v2Line(env!, d, 'hub.title', GUIDE_HUB_V2.titles, HUB_DEF, 'heading', GUIDE_TITLE_V2_MAX) : '') ?? '';
  const introV2 = v2 ? pick2('hub.intro', GUIDE_HUB_V2.intro) : '';
  const lineV2 = v2 ? pick2('hub.line', GUIDE_HUB_V2.servicesLine) : '';
  return {
    title: title || GUIDE_HUB.title,
    intro: intro !== undefined ? paragraphs(intro) : [introV2 || pick('guides.hub.intro', GUIDE_HUB.intro)].filter(Boolean),
    line: ov.get('guides.hub.line') ?? (lineV2 || pick('guides.hub.line', GUIDE_HUB.servicesLine)),
  };
}

// ── Links to the shop's own service pages (closed vocabulary only) ──────────────────────────────

const GENERIC_TITLE_WORDS = new Set([
  "men's", 'mens', 'men', 'gentlemen', 'gentlemens', "gentlemen's", 'gents', "gent's", 'gent', "women's", 'womens', 'women', 'ladies', 'adult', 'adults', 'senior', 'seniors',
  'regular', 'standard', 'basic', 'classic', 'for', 'hair', 'short', 'long',
]);
/** The whole-token forms of a title (after the audience / level words are dropped) that ARE the style, for the named cuts the closed vocabulary knows. */
const STYLE_FORMS: Partial<Record<StyleId, readonly string[]>> = {
  'buzz-cut': ['buzz cut', 'buzz cuts', 'buzzcut', 'buzzcuts'],
  'crew-cut': ['crew cut', 'crew cuts', 'crewcut', 'crewcuts'],
  mohawk: ['mohawk', 'mohawks', 'mohawk cut', 'mohawk cuts', 'mohawk haircut', 'mohawk haircuts'],
  mullet: ['mullet', 'mullets', 'mullet cut', 'mullet cuts', 'mullet haircut', 'mullet haircuts'],
  undercut: ['undercut', 'undercuts', 'under cut', 'under cuts', 'undercut haircut', 'undercut haircuts'],
  caesar: ['caesar', 'caesars', 'caesar cut', 'caesar cuts', 'caesar haircut', 'caesar haircuts'],
};

const titleTokens = (title: string): string[] =>
  title.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’‘`´]/g, "'").toLowerCase().replace(/[-/.,]/g, ' ').match(/[a-z]+(?:'[a-z]+)?|&|\+/g) ?? [];

/**
 * Does this service title ARE this style? Only through the closed vocabulary: the title must get its guide from structuralGuide (every token vetted), and
 * - fade / taper: that guide is 'fade' / 'taper' (any fade type is a fade);
 * - a named cut (buzz cut, crew cut, mohawk, mullet, undercut, caesar): the guide is 'haircut' AND the core phrase is the whole title as tokens once the
 *   audience and level words are dropped ("Men's Buzz Cut" yes, "Haircut" no, "Buzz Cut & Beard Trim" no, "Mohawk Fade" no);
 * - every other style (side part, pompadour, quiff, slick back, comb over, textured crop) has no vocabulary core: never linked.
 */
export function styleMatchesTitle(style: StyleId, title: unknown): boolean {
  const t = plainText(title);
  if (!t) return false;
  const g = structuralGuide(t);
  if (style === 'fade') return g === 'fade';
  if (style === 'taper') return g === 'taper';
  const forms = STYLE_FORMS[style];
  if (!forms || g !== 'haircut') return false;
  const core = titleTokens(t).filter((w) => !GENERIC_TITLE_WORDS.has(w)).join(' ');
  return forms.includes(core);
}

export interface RelatedLink { href: string; label: string }

/** structuralGuide() ids of the shop's services each V1 topic links to ("On this site"). V2 topics list theirs in their own def (svcGuides). */
const LEGACY_LINK_SETS: Partial<Record<GuidePageId, readonly string[]>> = {
  'fade-and-taper': ['fade', 'taper'], 'child-first-haircut': ['kids-cut'], 'shave-guide': ['shave'], 'beard-care-basics': ['beard-trim', 'cut-beard'],
};
const linkSetOf = (id: GuidePageId, view?: Pick<GuideView, 'v2'>): readonly string[] | undefined => view?.v2?.svcGuides.length ? view.v2.svcGuides : LEGACY_LINK_SETS[id];

/**
 * The shop's own service pages that belong to this guide, for the "On this site" list: only services that have a page in the set, matched through the
 * closed vocabulary, labelled with the title exactly as typed when it passes the name whitelist (spliceable; otherwise the link is omitted, never repaired).
 * At most 6; each service once; barber order.
 */
export function relatedLinks(d: Pick<WebsiteData, 'services'>, set: PageSet, view: GuideView): RelatedLink[] {
  const withPage = new Map(set.services.map((c) => [c.index, c.slug]));
  const services = (Array.isArray(d.services) ? d.services : []).map((s, index) => ({ index, title: plainText(s?.title) })).filter((s) => s.title && withPage.has(s.index));
  const hit = new Set<number>();
  if (view.id === 'hairstyle-ideas') {
    for (const style of view.styles ?? []) {
      const s = services.find((x) => styleMatchesTitle(style, x.title));
      if (s) hit.add(s.index);
    }
  } else {
    const want = linkSetOf(view.id, view);
    if (want) for (const s of services) { const g = structuralGuide(s.title); if (g && want.includes(g)) hit.add(s.index); }
  }
  const out: RelatedLink[] = [];
  for (const s of services) {
    if (!hit.has(s.index) || out.length >= 6) continue;
    const label = spliceable('name', s.title);
    if (label !== null) out.push({ href: `/services/${withPage.get(s.index)}/`, label });
  }
  return out;
}

/** Most guide links a service page carries. */
export const SERVICE_GUIDE_LINKS_MAX = 3;

/**
 * The reverse mapping, for a service page of a STAMPED site: up to 3 of the planned guides that belong to this service (closed vocabulary: the service's
 * structuralGuide() is in the topic's link set), labelled with the guide's title, in plan order. Empty for an unstamped site or a service that matches nothing.
 */
export function guideLinksForService(d: Pick<WebsiteData, 'services' | 'copy' | 'extraPages'> & { seoGuides?: unknown }, plan: GuidePlan | null | undefined, serviceIndex: number, env?: CopyEnv): RelatedLink[] {
  if (!plan || !seoGuidesOf(d)) return [];
  const title = plainText((Array.isArray(d.services) ? d.services : [])[serviceIndex]?.title);
  const g = title ? structuralGuide(title) : null;
  if (!g) return [];
  const out: RelatedLink[] = [];
  for (const id of plan.shown) {
    const def2 = GUIDE_LIBRARY_V2[id];
    const set = def2?.svcGuides?.length ? def2.svcGuides : LEGACY_LINK_SETS[id];
    if (!set?.includes(g)) continue;
    const label = guideTitleOf(d, id, env);
    if (label) out.push({ href: guideHref(id), label });
    if (out.length >= SERVICE_GUIDE_LINKS_MAX) break;
  }
  return out;
}

// ── Markup ──────────────────────────────────────────────────────────────────────────────────────

const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const clip = (s: string, n: number): string => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };
const segsHtml = (segs: readonly Seg[]): string => segs.map((g) => (g.t === 'text' ? esc(g.s) : `<a href="${esc(g.href)}"${g.newTab ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(g.label)}</a>`)).join('');

export interface GuideRenderCtx {
  d: WebsiteData;
  set: PageSet;
  plan: GuidePlan;
  /** The Book button markup (already escaped), or ''. Built by the caller from the booking link, like every other page. */
  bookBtn: string;
  /** Stamped sites: the environment V2 sentences resolve in (place, industry, links, service hrefs), built by site.ts like pageBodies builds it. Absent = V1 text only. */
  env?: CopyEnv;
  /** Stamped sites: links to the practical pages the site has (Location, Hours), added to "On this site". */
  pageLinks?: RelatedLink[];
}
export interface GuideBody { heading: string; description: string; body: string; /** The page may be indexed (stamped site, V2 text with a place and a shop fact). Always false for V1. */ indexable: boolean }

const shellWrap = (inner: string): string => `<section class="ab-sec"><div class="ab-wrap">${inner}</div></section>`;
const moreChips = (plan: GuidePlan, d: WebsiteData, except?: GuidePageId, env?: CopyEnv): string => {
  const ids = plan.shown.filter((x) => x !== except);
  if (!ids.length) return '';
  return `<h2 class="ab-h2" style="margin-top:32px">${esc(GUIDE_UI.more)}</h2><div class="ab-chips">${ids.map((x) => `<a class="ab-chip" href="${esc(guideHref(x))}">${esc(guideTitleOf(d, x, env))}</a>`).join('')}</div>`;
};

/** Is this hub worth indexing? A stamped site whose hub lists at least one indexable guide (the hub itself has only library text). */
export const hubIndexable = (anyGuideIndexable: boolean): boolean => anyGuideIndexable;

/** The hub page body (/guides/). `indexable` is set by the caller (site.ts) once the guides are rendered; here it is always false. */
export function renderHubBody(ctx: GuideRenderCtx): GuideBody {
  const hub = resolveHub(ctx.d, ctx.env);
  const cards = ctx.plan.shown.map((id) => `<div class="ab-card"><div class="ab-card-top"><h3><a href="${esc(guideHref(id))}">${esc(guideTitleOf(ctx.d, id, ctx.env))}</a></h3></div><p>${esc(guideBlurbOf(ctx.d, id, ctx.env))}</p></div>`);
  return {
    heading: hub.title,
    description: clip(hub.intro[0] ?? hub.title, 155),
    body: shellWrap(`<h1 class="ab-h1">${esc(hub.title)}</h1><div class="ab-copy ab-prose">${hub.intro.map((p) => `<p>${esc(p)}</p>`).join('')}</div><div class="ab-grid" style="margin-top:24px">${cards.join('')}</div>`),
    indexable: false,
  };
}

const blockHtmlV2 = (b: GuideBlockView): string => {
  const head = b.h ? `<h3 class="ab-copy-h">${esc(b.h)}</h3>` : '';
  if (b.kind === 'list') return `${head}<ul class="ab-copy">${b.items.map((it) => `<li>${segsHtml(it)}</li>`).join('')}</ul>`;
  if (b.kind === 'step') return `${head}<ol class="ab-copy">${b.items.map((it) => `<li>${segsHtml(it)}</li>`).join('')}</ol>`;
  return `<div class="ab-copy ab-prose">${head}${b.items.map((it) => `<p>${segsHtml(it)}</p>`).join('')}</div>`;
};

/** One guide page body. */
export function renderGuideBody(ctx: GuideRenderCtx, id: GuidePageId): GuideBody {
  const withPage = new Set(ctx.set.services.map((c) => c.index));
  const titles = (Array.isArray(ctx.d.services) ? ctx.d.services : []).flatMap((x, i) => (withPage.has(i) ? [plainText(x?.title)] : [])).filter(Boolean);
  const v = resolveGuide(ctx.d, id, titles, ctx.env);
  const services = relatedLinks(ctx.d, ctx.set, v);
  const related = v.v2 ? [...services, ...(ctx.pageLinks ?? [])] : services;
  const relatedHtml = related.length
    ? `<h3 class="ab-copy-h">${esc(GUIDE_UI.onThisSite)}</h3><ul class="ab-copy">${related.map((r) => `<li><a href="${esc(r.href)}">${esc(r.label)}</a></li>`).join('')}</ul>`
    : '';
  const tail = `${ctx.bookBtn ? `<div class="ab-actions">${ctx.bookBtn}</div>` : ''}${moreChips(ctx.plan, ctx.d, id, ctx.env)}`;
  if (v.v2) {
    const before = v.v2.blocks.filter((b) => b.id !== 'tip');
    const tipB = v.v2.blocks.find((b) => b.id === 'tip');
    const faqHtml = v.v2.faq.length ? v.v2.faq.map((f) => `<div class="ab-copy ab-prose"><h3 class="ab-copy-h">${esc(f.q)}</h3>${f.items.map((it) => `<p>${segsHtml(it)}</p>`).join('')}</div>`).join('') : '';
    return {
      heading: v.title,
      description: v.v2.description || clip(v.intro[0] ?? v.title, 155),
      body: shellWrap(`<a class="ab-back" href="${esc(guideHref())}">${esc(GUIDE_UI.back)}</a><h1 class="ab-h1">${esc(v.title)}</h1>${before.map(blockHtmlV2).join('')}${relatedHtml}${tipB ? blockHtmlV2(tipB) : ''}${faqHtml}${tail}`),
      indexable: false,
    };
  }
  const pointsHtml = v.points.length ? `${v.pointsHeading ? `<h3 class="ab-copy-h">${esc(v.pointsHeading)}</h3>` : ''}<ul class="ab-copy">${v.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '';
  const tipHtml = v.tip.length ? `<div class="ab-copy ab-prose">${v.tipHeading ? `<h3 class="ab-copy-h">${esc(v.tipHeading)}</h3>` : ''}${v.tip.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : '';
  return {
    heading: v.title,
    description: clip(v.intro[0] ?? v.title, 155),
    body: shellWrap(
      `<a class="ab-back" href="${esc(guideHref())}">${esc(GUIDE_UI.back)}</a><h1 class="ab-h1">${esc(v.title)}</h1>`
      + `<div class="ab-copy ab-prose">${v.intro.map((p) => `<p>${esc(p)}</p>`).join('')}</div>${pointsHtml}${relatedHtml}${tipHtml}`
      + tail,
    ),
    indexable: false,
  };
}

/** The one line on the Services page: a library sentence and the link to the hub. */
export function servicesLineHtml(d: WebsiteData, plan: GuidePlan | null, env?: CopyEnv): string {
  if (!plan) return '';
  const hub = resolveHub(d, env);
  return `<p class="ab-muted" data-guides-line>${hub.line ? `${esc(hub.line)} ` : ''}<a href="${esc(guideHref())}">${esc(hub.title)}</a></p>`;
}

/** The files of the guides, in order: the hub first. `render` gives each page its shell. */
export function guideFiles(plan: GuidePlan): { path: string; href: string; id: GuidePageId | null }[] {
  return [{ path: guidePath(), href: guideHref(), id: null }, ...plan.shown.map((id) => ({ path: guidePath(id), href: guideHref(id), id }))];
}

/** The sitemap entries of the guides: the hub (when any guide is indexable) and every indexable guide, hub first. Nothing for an unstamped site (nothing is indexable there). */
export function guideSitemapHrefs(rendered: readonly { href: string; indexable: boolean }[]): string[] {
  const guides = rendered.filter((r) => r.indexable && r.href !== guideHref()).map((r) => r.href);
  return guides.length ? [guideHref(), ...guides] : [];
}
