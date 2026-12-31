import type { VercelRequest, VercelResponse } from '@vercel/node';
import { detectPlatform, scrapeBookingUrl, scrapeWebsiteUrl, ScrapeError } from '../lib/scrapers/index.js';
import { createHash } from 'node:crypto';
import { clientIp, supabaseRateStore, withFallback } from '../lib/bookings/rateLimit.js';
import { serviceClient } from '../lib/bookings/repo.js';
import { webAppCors } from '../lib/webApp/webAppServer.js';
import { logoDataUrlOf } from '../lib/scrapers/logoDataUrl.js';
import { placesKey, searchPlacesForEnrichment } from '../lib/gbp/gbpPlaces.js';
import { APIFY_BUDGET_IMPORT, IMPORT_LIMITED, IMPORT_LIMITED_DAY, IMPORT_LIMITED_DAY_WEBSITE, allowLookupApify, lookupLimit, lookupLimitsOn } from '../lib/lookupLimits.js';
import { sendLimited } from '../lib/abuseLimits.js';
import { importInstagram } from '../lib/instagramImport.js';

// Generic booking-platform scrape endpoint. Replaces api/booksy-scrape.
// Dispatches to the right adapter based on URL hostname:
//   booksy.com  → JSON-LD (+ Apify enrichment for services/extra photos)
//   fresha.com  → JSON-LD
//   styleseat / vagaro / theCut / Square / Squire / GlossGenius / Acuity / Goldie / Setmore: see lib/scrapers/*
//
// COST (see the PR): Apify runs happen only inside lib/scrapers (runApifyWebScraper, at most one per import, only with
// APIFY_TOKEN); one Google Places Text Search happens in lib/scrapers/enrich.ts, only when the page lacked hours,
// phone, address or rating and GOOGLE_PLACES_SERVER_KEY is set.
//
// Returns 200 with the scraped shop, or 422 with a friendly message
// when the platform isn't supported / the URL doesn't have shop data.

// source 'instagram' (a profile link or @handle) is a separate flow with its own limits, budgets and answers: see
// lib/instagramImport.ts. It answers only 200, 422 { error, code } or 429 { error, code: 'limited' }.

// The web app waits up to 100 s. Covers the slowest path (a booking import with its Apify run, up to about 95 s); the
// Instagram path is budgeted to about 57 s.
export const config = { maxDuration: 120 };

// Website imports can cost an Apify run, and the endpoint has no login. Shared store (Supabase, in-memory fallback, fails
// open) so the limits hold across instances:
//   - per IP: 6 imports a minute;
//   - global: WEBSITE_IMPORT_APIFY_DAILY_CAP Apify fallback runs a day (default 100); over it the fallback is skipped;
//   - per URL: the fallback runs at most 3 times per 24 h for a URL (a hashed-URL key), so a page that came back no_data
//     is not paid for again. (The store can only count, so the mark is made when the run is allowed, not after it.)
const WEBSITE_PER_MINUTE = 6;
const DAY_MS = 86_400_000;
const URL_RUNS_PER_DAY = 3;
const store = withFallback(supabaseRateStore(() => serviceClient()));

export function apifyDailyCap(): number {
  const n = Number(process.env.WEBSITE_IMPORT_APIFY_DAILY_CAP);
  return Number.isFinite(n) && n >= 0 && process.env.WEBSITE_IMPORT_APIFY_DAILY_CAP !== undefined && process.env.WEBSITE_IMPORT_APIFY_DAILY_CAP !== '' ? Math.floor(n) : 100;
}

export async function allowApifyFallback(url: string, now = Date.now()): Promise<boolean> {
  let key = url;
  try { const u = new URL(url); key = `${u.hostname}${u.pathname.replace(/\/$/, '')}`; } catch { /* hash as typed */ }
  const hash = createHash('sha256').update(key.toLowerCase()).digest('hex').slice(0, 32);
  if (!(await store.hit(`website-apify-url:${hash}`, URL_RUNS_PER_DAY, DAY_MS, now))) return false;
  return store.hit('website-apify-daily', apifyDailyCap(), DAY_MS, now);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS headers are set up front so they ride on every reply (success and error); no Origin header (phone app) = none added.
  if (webAppCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = (req.body || {}) as { url?: string; source?: string };
  if (body.source === 'instagram') {
    const answer = await importInstagram(body.url, clientIp(req.headers as any), {
      placeLookup: placesKey() ? (q) => searchPlacesForEnrichment(q, placesKey()) : null,
    });
    if (answer.status === 429) res.setHeader('Retry-After', String(answer.retryAfter));
    return res.status(answer.status).json(answer.body);
  }
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (!url) return res.status(400).json({ error: 'Missing URL' });
  const isWebsite = body.source === 'website';

  if (isWebsite && !(await store.hit(`website-import:${clientIp(req.headers as any)}`, WEBSITE_PER_MINUTE, 60_000, Date.now()))) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: 'Too many imports. Wait a minute and try again.', code: 'rate_limited' });
  }
  // H75: LOOKUP_LIMITS=1 (lib/lookupLimits.ts; off = nothing counted, everything as before). Booking links get a
  // per-address limit of their own, and any import a booking-platform adapter handles (also a website import of a
  // booking-platform address, which the website budget above never sees) uses Apify only within the daily budget.
  // A website import of a booking-platform address goes to that same adapter, so it counts against the booking
  // limit too (one count per address for both kinds), before the budget is counted. A plain shop site does not.
  // Over the day limit a website import gets the day sentence with no code (review round 3): the web app shows its
  // own "Wait a minute" text for code 'rate_limited' there and hides the manual form.
  const limits = lookupLimitsOn();
  const bookingAdapter = limits && !!detectPlatform(url).adapter;
  const refused = limits && (!isWebsite || bookingAdapter) ? await lookupLimit('bookingImport', clientIp(req.headers as any)) : null;
  if (refused) return sendLimited(res, refused, IMPORT_LIMITED, isWebsite ? IMPORT_LIMITED_DAY_WEBSITE : IMPORT_LIMITED_DAY);
  let apifyToken = process.env.APIFY_TOKEN;
  let apifyWithheld = false;
  if (limits && apifyToken && bookingAdapter && !(await allowLookupApify('import-scrape', clientIp(req.headers as any)))) {
    console.warn('[Import] Apify budget refused (daily cap, or this address used its own allowance): booking import without Apify');
    apifyToken = undefined;
    apifyWithheld = true;
  }

  console.log('[Import] Scraping', isWebsite ? '(website)' : '', url);

  try {
    const scrape = isWebsite ? scrapeWebsiteUrl : scrapeBookingUrl;
    const { platform, shop } = await scrape(url, {
      apifyToken,
      apifyTestEventCode: process.env.APIFY_TEST_EVENT_CODE,
      // One Google Places Text Search at most, only for fields the page lacked; absent key = no lookup.
      apifyAllow: isWebsite ? (u) => allowApifyFallback(u) : undefined,
      placeLookup: placesKey() ? (q) => searchPlacesForEnrichment(q, placesKey()) : null,
    });
    if (isWebsite) {
      // The old site's logo URL is never returned: the app re-uploads these bytes to our own storage (or shows the name).
      const { logo, ...rest } = shop as typeof shop & { logo?: string };
      const logoDataUrl = await logoDataUrlOf(logo);
      return res.status(200).json({ ...rest, ...(logoDataUrl ? { logoDataUrl } : {}), _platform: platform });
    }
    return res.status(200).json({ ...shop, _platform: platform });
  } catch (error: any) {
    if (error instanceof ScrapeError) {
      // H75: the page could only be read through Apify and the daily budget withheld it. The adapter's own message
      // would blame the barber's link, so say what happened and point to typing the details in.
      if (apifyWithheld && error.needsApify) return res.status(422).json(APIFY_BUDGET_IMPORT);
      return res.status(422).json(error.code ? { error: error.message, code: error.code } : { error: error.message });
    }
    console.error('[Import] Unexpected error:', error?.message || error);
    return res.status(500).json({ error: 'Scrape failed', details: String(error?.message || error) });
  }
}
