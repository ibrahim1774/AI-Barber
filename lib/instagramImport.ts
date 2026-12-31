// "Start from Instagram" (POST /api/import-scrape with source 'instagram'). Steps and their budgets:
//   1. the handle is checked (no cost), then the limits below;
//   2. one paid Apify run reads the profile (35 s at most, lib/scrapers/instagram.ts);
//   3. at the same time: up to 13 photos are copied to our storage (20 s) and the bio link is followed (20 s).
// Worst case about 57 s. Step 3 can never fail the import.
//
// COST per import: ONE Apify run of apify/instagram-profile-scraper, plus at most one Google Places lookup when the bio
// led to a booking page (the normal booking import's gap filling). The booking page is read WITHOUT Apify: its web
// scraper run takes 30 to 90 s, so inside the 20 s budget it would be paid for and thrown away. The page's own data
// (services, prices, hours, reviews on most platforms) is used; Square pages that need a browser come back imported: false.
//
// LIMITS, always on (LOOKUP_LIMITS does not matter here): 5 per 10 minutes and 20 a day per address; per handle 3 reads a
// day that gave a usable profile (a failed read never uses these up) and 15 tries of any kind, to stop hammering;
// INSTAGRAM_IMPORT_DAILY_CAP a day in all (default 150; 0 switches the import off). Same shared store as the other public
// routes; while Supabase is down it counts in memory per instance (fails open).
import { createHash } from 'node:crypto';
import { DAY_MS, MINUTE_MS, abuseStore, envCount, retryAfterSeconds } from './abuseLimits.js';
import type { CountingRateStore } from './bookings/rateLimit.js';
import { COPY_BUDGET_MS, IMPORT_PHOTO_FOLDER, copyImportPhotos, photoStorageConfigured } from './copyImportPhotos.js';
import { imageSize } from './imageSize.js';
import { realRehostDeps, type RehostDeps } from './rehostImages.js';
import { detectPlatform, scrapeBookingUrl } from './scrapers/index.js';
import { INSTAGRAM_ERRORS, instagramError, parseInstagramHandle, readInstagramProfile, type InstagramProfile, type PostKind } from './scrapers/instagram.js';
import { classifyBioLink, pickBookingLink } from './scrapers/linkInBio.js';
import { MAX_IMAGE_BYTES, fetchPublicHtml, isPublicImageUrl } from './scrapers/safeFetch.js';
import { ScrapeError, type ScrapeOptions, type ScrapedShop } from './scrapers/types.js';
import { cleanPhotoUrls, finalize } from './scrapers/util.js';

export const BIO_BUDGET_MS = 20_000;
export const IP_WINDOW_MS = 10 * MINUTE_MS;
export const IP_PER_WINDOW = 5;
export const IP_PER_DAY = 20;
/** Reads of one handle a day that returned a usable profile. */
export const HANDLE_PER_DAY = 3;
/** Reads of one handle a day whatever came back. */
export const HANDLE_TRIES_PER_DAY = 15;
export const DEFAULT_DAILY_CAP = 150;
export const instagramDailyCap = (env: Record<string, string | undefined> = process.env) => envCount('INSTAGRAM_IMPORT_DAILY_CAP', DEFAULT_DAILY_CAP, env);

export const LIMITED_MESSAGES = {
  soon: 'Too many Instagram imports. Wait 10 minutes and try again, or start another way.',
  day: 'Too many Instagram imports today. Try again in 24 hours, or start another way.',
  handle: 'That Instagram was already imported a few times today. Try again in 24 hours, or start another way.',
  tries: 'That Instagram was tried too many times today. Try again in 24 hours, or start another way.',
  cap: 'Instagram imports are full for today. Try again in 24 hours, or start with your booking link or Google.',
} as const;
export const PHOTOS_NOTE = "We couldn't copy your Instagram photos this time. You can add your photos in the editor.";

export interface BioBooking { platform: string; url: string; imported: boolean }
export interface InstagramImport extends ScrapedShop {
  _platform: 'instagram';
  instagram: { handle: string; profileUrl: string; fullName: string; bio: string; category?: string; externalUrl?: string };
  /** Only when the bio leads to a booking page, or to a page of links that could not be opened (then imported: false). */
  bioBooking?: BioBooking;
  /** Why there are no Instagram photos, when there were some and none could be copied. */
  photosNote?: string;
}

export interface InstagramImportDeps {
  store: CountingRateStore;
  apifyToken: string | undefined;
  placeLookup: ScrapeOptions['placeLookup'];
  readProfile(handle: string, token: string): Promise<InstagramProfile>;
  /** Storage for the photos, or null when it is not configured. */
  photoDeps(): Promise<RehostDeps | null>;
  fetchPage(url: string): Promise<{ html: string }>;
  scrapeBooking: typeof scrapeBookingUrl;
  now(): number;
  copyBudgetMs: number;
  bioBudgetMs: number;
}

const liveDeps = (): InstagramImportDeps => ({
  store: abuseStore,
  apifyToken: process.env.APIFY_TOKEN,
  placeLookup: null,
  readProfile: readInstagramProfile,
  photoDeps: async () => (photoStorageConfigured() ? realRehostDeps() : null),
  fetchPage: fetchPublicHtml,
  scrapeBooking: scrapeBookingUrl,
  now: Date.now,
  copyBudgetMs: COPY_BUDGET_MS,
  bioBudgetMs: BIO_BUDGET_MS,
});

export type InstagramImportAnswer =
  | { status: 200; body: InstagramImport }
  | { status: 422; body: { error: string; code: string } }
  | { status: 429; body: { error: string; code: 'limited' }; retryAfter: number };

const handleReads = (handle: string) => `instagram-import:handle:${handle}`;

async function limitHit(ip: string, handle: string, d: InstagramImportDeps): Promise<InstagramImportAnswer | null> {
  const now = d.now();
  const refuse = (why: keyof typeof LIMITED_MESSAGES): InstagramImportAnswer => ({
    status: 429, body: { error: LIMITED_MESSAGES[why], code: 'limited' },
    retryAfter: why === 'soon' ? Math.max(1, Math.ceil((IP_WINDOW_MS - (now % IP_WINDOW_MS)) / 1000)) : retryAfterSeconds('day', now),
  });
  // Narrowest first, the shared cap last: a request one address or handle is refused never uses up everyone's cap.
  if (!(await d.store.hit(`instagram-import:10min:${ip}`, IP_PER_WINDOW, IP_WINDOW_MS, now))) return refuse('soon');
  if (!(await d.store.hit(`instagram-import:day:${ip}`, IP_PER_DAY, DAY_MS, now))) return refuse('day');
  if ((await d.store.used(handleReads(handle), DAY_MS, now)) >= HANDLE_PER_DAY) return refuse('handle'); // counted after a good read
  if (!(await d.store.hit(`instagram-import:tries:${handle}`, HANDLE_TRIES_PER_DAY, DAY_MS, now))) return refuse('tries');
  if (!(await d.store.hit('instagram-import-daily', instagramDailyCap(), DAY_MS, now))) return refuse('cap');
  return null;
}

/** Rejects after `ms`, even when the work itself cannot be stopped (the booking adapters take no signal). */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new ScrapeError('over budget', 'over_budget')), Math.max(0, ms));
    work.then(resolve, reject).finally(() => clearTimeout(t));
  });
}

/** For the logs: the kind of error, never its text, which could carry an address or something from the profile. */
const errorKind = (e: unknown): string => String((e as any)?.code || (e instanceof ScrapeError ? 'unreadable' : (e as Error)?.name) || 'error');

const hostName = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'link'; } };

/** The booking page behind the bio links, read with the normal booking import. Never throws. */
async function followBio(p: InstagramProfile, d: InstagramImportDeps): Promise<{ bioBooking?: BioBooking; shop?: ScrapedShop }> {
  const links = p.links.map(classifyBioLink);
  let url = '';
  for (const l of links) if (l.action === 'booking') { url = l.url; break; }
  let at = url;
  try {
    return await within(d.bioBudgetMs, (async () => {
      if (!url) {
        const page = links.find((l) => l.action === 'linkpage');
        if (!page || page.action !== 'linkpage') return {};
        at = page.url;
        url = pickBookingLink((await d.fetchPage(page.url)).html);
        if (!url) return {}; // a page of links with no booking page on it: nothing to report
        at = url;
      }
      const { platform, shop } = await d.scrapeBooking(url, { placeLookup: d.placeLookup });
      return { bioBooking: { platform, url, imported: true }, shop };
    })());
  } catch (e) {
    console.warn(`[import-instagram] @${p.handle}: bio link not read (${errorKind(e)})`);
    return { bioBooking: { platform: detectPlatform(at).adapter?.id || hostName(at), url: at, imported: false } };
  }
}

type CopiedPost = { url: string; kind: PostKind; text: boolean };
/** What was read from a picture's own bytes. `side` (the shorter one) and `detail` are missing without a header. */
type PhotoFacts = { side?: number; detail?: number; hash: string };

/** A photo with a shorter side of SHARP or more is tier A; from SMALL, or unread, tier B; smaller, tier C. */
const SHARP_SIDE = 1000;
const SMALL_SIDE = 700;
/** A photo with under this share of the typical bytes per pixel is mostly blur: not the hero while another will do. */
const LOW_DETAIL_SHARE = 0.6;
/** With this many real photos the graphics and the profile picture are not shown at all. */
const ENOUGH_REAL_PHOTOS = 6;
/** Booking photos are linked, not copied, so they are downloaded only to be measured: at most this many, this long. */
export const BOOKED_MEASURED = 12;
export const MEASURE_BUDGET_MS = 5_000;

function factsOf(bytes: Buffer): PhotoFacts {
  const size = imageSize(bytes);
  const hash = createHash('sha256').update(bytes).digest('hex');
  return size ? { side: Math.min(size.width, size.height), detail: bytes.length / (size.width * size.height), hash } : { hash };
}

// Emoji, pictographs and their joiners, flags, keycaps and other drawn symbols. Never digits or letters.
const DECORATION = /[0-9#*]\uFE0F?\u20E3|[\p{Extended_Pictographic}\p{Regional_Indicator}\p{So}\p{Emoji_Modifier}\u200D\uFE0E\uFE0F\u20E3\u{E0020}-\u{E007F}]/gu;
const EDGES = /^[\s|·•\-–—~*_:;,=+<>/\\]+|[\s|·•\-–—~*_:;,=+<>/\\]+$/g;

/** A profile's display name as a shop name: decoration off, the words untouched. '' when no word is left. */
export function cleanShopName(name: string): string {
  const out = name.replace(DECORATION, ' ').replace(/\(\s*\)|\[\s*\]|\{\s*\}/g, ' ').replace(/\s+/g, ' ').replace(EDGES, '');
  return /[\p{L}\p{N}]/u.test(out) ? out : '';
}

const CLASS_ORDER = { photo: 0, other: 1, booked: 2, video: 3 } as const;

/** 0, 1, 2 for tiers A, B, C. A video cover is a low quality still, often with effects or captions: always C. */
function tierOf(kind: keyof typeof CLASS_ORDER, side: number | undefined): number {
  if (kind === 'video') return 2;
  if (side === undefined) return 1;
  return side >= SHARP_SIDE ? 0 : side >= SMALL_SIDE ? 1 : 2;
}

/**
 * The site's photos, best first: by tier, then the shop's own, other accounts' posts on its grid, the booking page's.
 * The first is the full-width hero and the second the About picture; for those two, within a tier, a picture with text
 * in it and then a very low detail one are passed over while another remains. Graphics and then the profile picture
 * come only when there are too few real photos. The same picture is listed once.
 */
function pickPhotos(posts: CopiedPost[], booked: string[], avatar: string | undefined, facts: Map<string, PhotoFacts>): string[] {
  const seen = new Set<string>();
  const all = [...posts, ...booked.map((url) => ({ url, kind: 'booked' as const, text: false }))].filter((x) => {
    const keys = [x.url, facts.get(x.url)?.hash].filter((k): k is string => !!k);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
  const real = all.flatMap((x) => (x.kind === 'graphic' ? [] : [{ url: x.url, kind: x.kind, text: x.text }]));
  const details = real.flatMap((x) => (x.kind === 'video' ? [] : facts.get(x.url)?.detail ?? [])).sort((a, b) => a - b);
  const floor = (details[Math.floor(details.length / 2)] ?? 0) * LOW_DETAIL_SHARE;
  type Real = (typeof real)[number];
  const tier = (x: Real) => tierOf(x.kind, facts.get(x.url)?.side);
  const lowDetail = (x: Real) => (facts.get(x.url)?.detail ?? floor) < floor;
  const ranked = [...real].sort((a, b) => tier(a) - tier(b) || CLASS_ORDER[a.kind] - CLASS_ORDER[b.kind]);
  const lead = [...ranked].sort((a, b) => tier(a) - tier(b) || Number(a.text) - Number(b.text) || Number(lowDetail(a)) - Number(lowDetail(b))).slice(0, 2);
  const fill = real.length >= ENOUGH_REAL_PHOTOS ? [] : [...all.filter((x) => x.kind === 'graphic').map((x) => x.url), ...(avatar ? [avatar] : [])];
  return [...lead, ...ranked.filter((x) => !lead.includes(x))].map((x) => x.url).concat(fill);
}

/** The booking page's photos, downloaded to be looked at. What is not read in time stays unknown. Never throws. */
async function measureBooked(urls: string[], d: InstagramImportDeps, budgetMs: number): Promise<Map<string, PhotoFacts>> {
  const facts = new Map<string, PhotoFacts>();
  const list = urls.filter(isPublicImageUrl).slice(0, BOOKED_MEASURED);
  if (!list.length || budgetMs <= 0) return facts;
  const controller = new AbortController();
  try {
    const deps = await d.photoDeps();
    if (!deps) return facts;
    await within(budgetMs, Promise.all(list.map(async (url) => {
      const img = await deps.fetchImage(url, { signal: controller.signal, timeoutMs: budgetMs, maxBytes: MAX_IMAGE_BYTES }).catch(() => null);
      if (img) facts.set(url, factsOf(img.buffer));
    })));
  } catch (e) {
    console.warn(`[import-instagram] booking photos not all measured (${errorKind(e)})`);
  }
  controller.abort();
  return new Map(facts);
}

/**
 * Instagram's name, bio, address and post photos first; the booking page's services, hours, reviews, team, rating and
 * phone. photos[0] is the site's full-width first image and photos[1] the About one (lib/buildSiteFromScrape.ts), and
 * the gallery is the first eight. The profile picture cannot be the site logo: that takes only a file the app uploaded
 * to the site's own logo folder, with its size (lib/logoUrl.ts).
 */
function merge(p: InstagramProfile, posts: CopiedPost[], avatar: string | undefined, facts: Map<string, PhotoFacts>, booking?: ScrapedShop): ScrapedShop {
  const b: Partial<ScrapedShop> = booking ?? {};
  const shop = finalize({
    // A display name made of emoji only is the handle, not the booking page's name.
    shopName: p.fullName ? cleanShopName(p.fullName) || p.handle : cleanShopName(b.shopName || '') || p.handle,
    area: p.area || b.area || '',
    address: p.address || b.address || '',
    phone: b.phone || p.phone,
    description: p.bio || b.description || '',
    hours: b.hours,
    aggregateRating: b.aggregateRating,
    staff: b.staff,
    services: b.services || [],
    photos: pickPhotos(posts, cleanPhotoUrls(b.photos), avatar, facts),
    reviews: b.reviews || [],
  });
  // Which fields Google filled on the booking page, minus those Instagram's own value replaced.
  const { address, area, ...rest } = b.enriched ?? {};
  const enriched = { ...rest, ...(address && !p.address ? { address } : {}), ...(area && !p.area ? { area } : {}) };
  return Object.keys(enriched).length ? { ...shop, enriched } : shop;
}

/** The whole import. Never throws. */
export async function importInstagram(rawUrl: unknown, ip: string, overrides: Partial<InstagramImportDeps> = {}): Promise<InstagramImportAnswer> {
  const d = { ...liveDeps(), ...overrides };
  const fail = (e: ScrapeError): InstagramImportAnswer => ({ status: 422, body: { error: e.message, code: e.code || 'ig_unavailable' } });
  const handle = parseInstagramHandle(rawUrl);
  if (!handle) return fail(instagramError('ig_invalid'));
  const started = d.now();
  const steps: string[] = [];
  const timed = async <T>(name: string, work: Promise<T>): Promise<T> => {
    const t = d.now();
    try { return await work; } finally { steps.push(`${name}=${d.now() - t}ms`); }
  };
  const done = (outcome: string) => console.log(`[import-instagram] @${handle} ${outcome} ${steps.join(' ')} total=${d.now() - started}ms`);
  try {
    if (!d.apifyToken) { done('no_token'); return fail(instagramError('ig_unavailable')); }
    const refused = await limitHit(ip, handle, d);
    if (refused) { done('limited'); return refused; }

    const p = await timed('profile', d.readProfile(handle, d.apifyToken));
    await d.store.hit(handleReads(handle), HANDLE_PER_DAY, DAY_MS, d.now()); // only a usable profile gets here
    const facts = new Map<string, PhotoFacts>();
    const [photos, bio] = await Promise.all([
      timed('photos', copyPhotos(p, d, facts)),
      // Measuring shares the bio link's budget, so it never makes an import longer than that budget allows.
      timed('bio', (async () => {
        const t = d.now();
        const found = await followBio(p, d);
        const measured = await measureBooked(cleanPhotoUrls(found.shop?.photos), d, Math.min(MEASURE_BUDGET_MS, d.bioBudgetMs - (d.now() - t)));
        measured.forEach((f, url) => facts.set(url, f));
        return found;
      })()),
    ]);
    const sources = photoSources(p);
    const posts = p.postPhotos.flatMap((u) => {
      const url = photos.get(u);
      return url ? [{ url, kind: p.photoKinds[u] ?? 'photo', text: p.textPhotos.includes(u) }] : [];
    });
    done(`ok photos=${photos.size}/${sources.length} booking=${bio.bioBooking ? `${bio.bioBooking.platform}:${bio.bioBooking.imported ? 'imported' : 'failed'}` : 'none'}`);
    return {
      status: 200,
      body: {
        ...merge(p, posts, photos.get(p.avatar), facts, bio.shop),
        _platform: 'instagram',
        instagram: {
          handle, profileUrl: p.profileUrl, fullName: p.fullName, bio: p.bio,
          ...(p.category ? { category: p.category } : {}), ...(p.externalUrl ? { externalUrl: p.externalUrl } : {}),
        },
        ...(bio.bioBooking ? { bioBooking: bio.bioBooking } : {}),
        ...(sources.length && !photos.size ? { photosNote: PHOTOS_NOTE } : {}),
      },
    };
  } catch (e) {
    if (e instanceof ScrapeError && e.code && e.code in INSTAGRAM_ERRORS) { done(e.code); return fail(e); }
    console.error(`[import-instagram] @${handle} unexpected: ${errorKind(e)}`);
    done('error');
    return fail(instagramError('ig_unavailable'));
  }
}

const photoSources = (p: InstagramProfile): string[] => [...new Set([...p.postPhotos, p.avatar])].filter(Boolean);

/** `facts` is filled by each copy's address. */
async function copyPhotos(p: InstagramProfile, d: InstagramImportDeps, facts: Map<string, PhotoFacts>): Promise<Map<string, string>> {
  const sources = photoSources(p);
  if (!sources.length) return new Map();
  try {
    const deps = await d.photoDeps();
    if (!deps) { console.warn('[import-instagram] photo storage is not configured: import without photos'); return new Map(); }
    const read = new Map<string, PhotoFacts>();
    const copies = await copyImportPhotos(`${IMPORT_PHOTO_FOLDER}/${p.handle}`, sources, deps, d.copyBudgetMs, (src, bytes) => read.set(src, factsOf(bytes)));
    copies.forEach((url, src) => { const f = read.get(src); if (f) facts.set(url, f); });
    return copies;
  } catch (e) {
    console.warn(`[import-instagram] @${p.handle}: photos not copied (${errorKind(e)})`);
    return new Map();
  }
}
