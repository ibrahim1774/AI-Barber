// The closed set of guide page ids and the one directory they live in (Step 8: guide pages and the floor of 21 pages).
// Imports nothing, so pages.ts (assertSiteFilePath) and siteRedirects.ts can use it without a cycle.
//
// A guide page is `guides/<id>/index.html`; the hub is `guides/index.html`. The ids are the ONLY slugs that can ever appear under
// /guides/ (closed library ids, never owner text), so a path under /guides/ is either the hub or one of these.
export const GUIDES_DIR = 'guides';

/** The V1 library, in its fixed order = the order guides are chosen in (the first N that are eligible and not hidden). Frozen: ids are only ever added at the END of the list below. */
export const GUIDE_PAGE_IDS = [
  'ask-for-the-cut', 'hairstyle-ideas', 'fade-and-taper', 'barber-matters', 'gap-between-haircuts', 'prepare-your-visit',
  'child-first-haircut', 'face-shape', 'hair-types', 'hair-care-basics', 'beard-care-basics', 'shave-guide',
  'barber-words', 'choosing-a-length', 'styling-basics', 'between-visits', 'new-barber',
  // Appended 2026-11-16 (20+ pages): ids are only ever added at the END, so a stored selection and the first N picks of every existing site stay as they were.
  'beard-trim-prep', 'event-haircut', 'wavy-and-curly', 'long-hair-shape', 'after-a-long-break', 'active-routine',
] as const;
/**
 * Topics of the V2 library (plan 2026-11-29), appended AFTER the V1 ids and never inserted, because stored `guidesSel` lists, paths and redirects depend on the order.
 * They have no V1 text: a topic exists on a site only when GUIDE_LIBRARY_V2 holds content for it (guideLibraryV2.ts) AND the site carries the `seoGuides` stamp.
 */
export const GUIDE_V2_IDS = [
  'first-visit-in-place', 'haircut-tutorial-asking', 'beard-trim-tutorial', 'fade-aftercare', 'cut-aftercare', 'warm-weather-cuts', 'cold-weather-cuts',
  'kids-first-visit-in-place', 'styles-by-hair-type', 'line-up-upkeep', 'shave-aftercare', 'area-guide', 'clipper-cut-tutorial',
  'line-up-tutorial', 'kids-haircut-aftercare', 'styles-for-events', 'styles-for-thick-hair',
] as const;
/** Every topic id, V1 first then V2, in library order. */
export const GUIDE_ALL_IDS = [...GUIDE_PAGE_IDS, ...GUIDE_V2_IDS] as const;
export type LegacyGuideId = (typeof GUIDE_PAGE_IDS)[number];
export type GuidePageId = (typeof GUIDE_ALL_IDS)[number];
export const isGuidePageId = (v: unknown): v is GuidePageId => typeof v === 'string' && (GUIDE_ALL_IDS as readonly string[]).includes(v);
export const isLegacyGuideId = (v: unknown): v is LegacyGuideId => typeof v === 'string' && (GUIDE_PAGE_IDS as readonly string[]).includes(v);

/** `/guides/` or `/guides/<id>/` (root-absolute, trailing slash). */
export const isGuideHref = (p: unknown): boolean => {
  if (p === `/${GUIDES_DIR}/`) return true;
  const m = typeof p === 'string' ? new RegExp(`^/${GUIDES_DIR}/([a-z-]+)/$`).exec(p) : null;
  return !!m && isGuidePageId(m[1]);
};
/** `guides/index.html` or `guides/<id>/index.html`. */
export const isGuideFile = (p: unknown): boolean => {
  if (p === `${GUIDES_DIR}/index.html`) return true;
  const m = typeof p === 'string' ? new RegExp(`^${GUIDES_DIR}/([a-z-]+)/index\\.html$`).exec(p) : null;
  return !!m && isGuidePageId(m[1]);
};
