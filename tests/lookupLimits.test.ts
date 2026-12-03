// H75 (2026-12-01 review): the paid lookups (Google Places, Apify) could be run by anyone in a loop. LOOKUP_LIMITS=1
// adds a per-address limit to each route and one daily Apify budget; with it off nothing is counted. No network:
// Google, Apify and the shared limiter store are never reached (the store falls back to memory without Supabase).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({ calls: [] as { fn: string; url: string; opts: any }[] }));
vi.mock('../lib/scrapers/index.js', async (orig) => {
  const real: any = await orig();
  const fake = (fn: string, run: (u: string, o: any) => Promise<any>) => async (url: string, opts: any) => {
    seen.calls.push({ fn, url, opts });
    // A booking-platform address is answered here: the real adapters would go to the network.
    if (/booksy\.com/.test(url)) return { platform: 'booksy', shop: { shopName: 'Fade Lab', photos: [], services: [], reviews: [], hours: [], staff: [] } };
    return run(url, opts);
  };
  return { ...real, scrapeBookingUrl: fake('booking', real.scrapeBookingUrl), scrapeWebsiteUrl: fake('website', real.scrapeWebsiteUrl) };
});

import findBusiness from '../api/find-business';
import importBusiness from '../api/import-business';
import placesAutocomplete from '../api/places-autocomplete';
import importScrape from '../api/import-scrape';
import { DAY_MS, MINUTE_MS, abuseStore } from '../lib/abuseLimits';
import {
  APIFY_BUDGET_IMPORT, IMPORT_LIMITED, IMPORT_LIMITED_DAY, IMPORT_LIMITED_DAY_WEBSITE, LOOKUP_IP_LIMITS, SEARCH_LIMITED, SEARCH_LIMITED_DAY, lookupApifyAddressCap,
  lookupApifyDailyCap, lookupLimit, type LookupRoute,
} from '../lib/lookupLimits';

let ipSeq = 0;
/** A fresh address per test: the limiter windows live in module memory for the whole file. */
const freshIp = () => `198.51.100.${++ipSeq}`;

const mkRes = () => {
  const r: any = { code: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.end = () => r;
  return r;
};
const post = async (h: any, body: any, ip: string) => { const res = mkRes(); await h({ method: 'POST', headers: { 'x-real-ip': ip }, body }, res); return res; };

const NO_APIFY_SEARCH = "Business search is temporarily unavailable. Use the manual form below and we'll build your site from what you type.";
const NO_APIFY_IMPORT = "We can't reach Google right now. Use the manual form below and we'll build your site from what you type.";

let fetched: string[] = [];
beforeEach(() => {
  fetched = [];
  seen.calls = [];
  vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', '');
  vi.stubEnv('GOOGLE_PLACES_KEY', '');
  vi.stubEnv('APIFY_TOKEN', '');
  vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '');
  vi.stubGlobal('fetch', async (u: any) => {
    fetched.push(String(u));
    if (/places\.googleapis\.com/.test(String(u))) {
      return { ok: true, status: 200, json: async () => ({ suggestions: [{ placePrediction: { placeId: 'p1', structuredFormat: { mainText: { text: 'Fade Lab' }, secondaryText: { text: 'Austin, TX' } } } }] }), text: async () => '' };
    }
    return { ok: false, status: 500, json: async () => ({}), text: async () => 'down' };
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('LOOKUP_LIMITS off (unset): nothing is counted, every answer as before', () => {
  it('no limiter call on any of the four routes, and no 429 however many requests one address makes', async () => {
    const hit = vi.spyOn(abuseStore, 'hit');
    const ip = freshIp();
    for (let i = 0; i < 15; i++) {
      expect((await post(findBusiness, { query: 'Fade Lab' }, ip)).code).toBe(503);
      expect((await post(importBusiness, { url: 'Fade Lab, Austin' }, ip)).code).toBe(422);
      expect((await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, ip)).code).toBe(422);
    }
    // A website import of a booking-platform address (review round 2): only the website route's own 6 a minute, as before.
    for (let i = 0; i < 6; i++) expect((await post(importScrape, { url: 'https://booksy.com/en-us/5_fade-lab', source: 'website' }, ip)).code).toBe(200);
    vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', 'k');
    for (let i = 0; i < 70; i++) expect((await post(placesAutocomplete, { input: 'Fade' }, ip)).body.suggestions).toHaveLength(1);
    expect(hit).not.toHaveBeenCalled();
  });
  it('a used-up budget changes nothing: the Apify fallback still runs and the booking adapter still gets the token', async () => {
    vi.stubEnv('APIFY_TOKEN', 'apify-t');
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    vi.stubEnv('LOOKUP_APIFY_ADDRESS_DAILY_CAP', '0');
    const hit = vi.spyOn(abuseStore, 'hit');
    const ip = freshIp();
    const r = await post(findBusiness, { query: 'Fade Lab' }, ip);
    expect(r.code).toBe(422); // the (stubbed) Apify run failed: the existing "Couldn't search" answer, not the 503
    expect(fetched.some((u) => /api\.apify\.com/.test(u))).toBe(true);
    await post(importScrape, { url: 'https://booksy.com/en-us/1_fade-lab' }, ip);
    expect(seen.calls.at(-1)!.opts.apifyToken).toBe('apify-t');
    // Review round 3: import-business too. The (stubbed) Apify run fails, so its existing "took a little too long"
    // 422, not the manual-form 422 a used-up budget would give.
    fetched = [];
    const b = await post(importBusiness, { url: 'Fade Lab, Austin' }, ip);
    expect(fetched.some((u) => /api\.apify\.com/.test(u))).toBe(true);
    expect(b.code).toBe(422);
    expect(b.body).not.toEqual({ error: NO_APIFY_IMPORT });
    expect(b.body.error).toMatch(/^Google took a little too long to answer for "Fade Lab, Austin"/);
    expect(hit).not.toHaveBeenCalled();
  });
});

describe('LOOKUP_LIMITS=1: per-address limits', () => {
  beforeEach(() => { vi.stubEnv('LOOKUP_LIMITS', '1'); });

  it('find-business: 10 a minute, then 429 rate_limited with Retry-After; another address is not affected', async () => {
    const ip = freshIp();
    for (let i = 0; i < LOOKUP_IP_LIMITS.findBusiness.perMinute; i++) expect((await post(findBusiness, { query: 'Fade Lab' }, ip)).code).toBe(503);
    const over = await post(findBusiness, { query: 'Fade Lab' }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(SEARCH_LIMITED);
    expect(over.headers['Retry-After']).toBe('60');
    expect((await post(findBusiness, { query: 'Fade Lab' }, freshIp())).code).toBe(503);
  });
  it('the GET warm-up pings are never counted', async () => {
    const hit = vi.spyOn(abuseStore, 'hit');
    for (const h of [findBusiness, importBusiness, placesAutocomplete]) {
      const res = mkRes();
      await h({ method: 'GET', headers: { 'x-real-ip': freshIp() } } as any, res);
      expect(res.body).toEqual({ ok: true, warm: true });
    }
    expect(hit).not.toHaveBeenCalled();
  });
  it('import-business: 10 a minute, then 429 with the import wording', async () => {
    const ip = freshIp();
    for (let i = 0; i < LOOKUP_IP_LIMITS.importBusiness.perMinute; i++) expect((await post(importBusiness, { url: 'Fade Lab, Austin' }, ip)).code).toBe(422);
    const over = await post(importBusiness, { url: 'Fade Lab, Austin' }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(IMPORT_LIMITED);
  });
  it('places-autocomplete: 60 a minute; over it the usual never-fails answer (200, no suggestions) and Google is not called', async () => {
    vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', 'k');
    const ip = freshIp();
    for (let i = 0; i < LOOKUP_IP_LIMITS.autocomplete.perMinute; i++) expect((await post(placesAutocomplete, { input: 'Fade' }, ip)).body.suggestions).toHaveLength(1);
    const before = fetched.length;
    const over = await post(placesAutocomplete, { input: 'Fade' }, ip);
    expect(over.code).toBe(200);
    expect(over.body.suggestions).toEqual([]);
    expect(over.body.error).toMatch(/^Name suggestions are unavailable right now/);
    expect(fetched.length).toBe(before);
  });
  it('places-autocomplete: input too short and a missing key are answered without counting', async () => {
    const hit = vi.spyOn(abuseStore, 'hit');
    await post(placesAutocomplete, { input: 'Fa' }, freshIp()); // no key at all
    vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', 'k');
    await post(placesAutocomplete, { input: 'Fa' }, freshIp());
    expect(hit).not.toHaveBeenCalled();
  });
  it('import-scrape booking links: 6 a minute, then 429; a website import of a booking-platform address counts as a booking import, a plain shop site keeps only its own limit', async () => {
    const ip = freshIp();
    for (let i = 0; i < LOOKUP_IP_LIMITS.bookingImport.perMinute; i++) expect((await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, ip)).code).toBe(422);
    const over = await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(IMPORT_LIMITED);
    // Review round 2: a website import of a booking-platform address goes to the same adapter (and the daily Apify
    // budget), so the booking limit stops it too, before the budget is counted.
    const hit = vi.spyOn(abuseStore, 'hit');
    const web = await post(importScrape, { url: 'https://booksy.com/en-us/2_other', source: 'website' }, ip);
    expect(web.code).toBe(429);
    expect(web.body).toEqual(IMPORT_LIMITED);
    expect(web.headers['Retry-After']).toBe('60');
    expect(hit.mock.calls.some((c) => c[0] === 'lookup-apify-daily')).toBe(false);
    // A plain shop site (no booking adapter) is not counted against the booking limit: here the website reader's own
    // answer for a private address (no network).
    hit.mockClear();
    const plain = await post(importScrape, { url: 'http://10.0.0.1/', source: 'website' }, ip);
    expect(plain.code).toBe(422);
    expect(plain.body.code).toBe('blocked_url');
    expect(hit.mock.calls.some((c) => String(c[0]).startsWith('lookup-booking-import:'))).toBe(false);
  });
});

describe('LOOKUP_LIMITS=1: the daily Apify budget', () => {
  beforeEach(() => { vi.stubEnv('LOOKUP_LIMITS', '1'); vi.stubEnv('APIFY_TOKEN', 'apify-t'); });

  it('default budget is 300 a day; the variable can change it', () => {
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '');
    expect(lookupApifyDailyCap()).toBe(300);
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '25');
    expect(lookupApifyDailyCap()).toBe(25);
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', 'lots');
    expect(lookupApifyDailyCap()).toBe(300);
  });
  it('review round 3: each address may use 20 units a day; the variable can change it', () => {
    vi.stubEnv('LOOKUP_APIFY_ADDRESS_DAILY_CAP', '');
    expect(lookupApifyAddressCap()).toBe(20);
    vi.stubEnv('LOOKUP_APIFY_ADDRESS_DAILY_CAP', '50');
    expect(lookupApifyAddressCap()).toBe(50);
    vi.stubEnv('LOOKUP_APIFY_ADDRESS_DAILY_CAP', 'lots');
    expect(lookupApifyAddressCap()).toBe(20);
  });
  it('used up: find-business answers exactly as with no token (503, manual form) and Apify is not called', async () => {
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    const r = await post(findBusiness, { query: 'Fade Lab' }, freshIp());
    expect(r.code).toBe(503);
    expect(r.body).toEqual({ error: NO_APIFY_SEARCH });
    expect(fetched.some((u) => /apify/.test(u))).toBe(false);
  });
  it('used up: import-business answers exactly as with no token (422, manual form) and Apify is not called', async () => {
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    const r = await post(importBusiness, { url: 'Fade Lab, Austin' }, freshIp());
    expect(r.code).toBe(422);
    expect(r.body).toEqual({ error: NO_APIFY_IMPORT });
    expect(fetched.some((u) => /apify/.test(u))).toBe(false);
  });
  it('within the budget the Apify fallback still runs', async () => {
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '1000');
    await post(findBusiness, { query: 'Fade Lab' }, freshIp());
    expect(fetched.some((u) => /api\.apify\.com/.test(u))).toBe(true);
  });
  it('a Places answer never counts against the budget', async () => {
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', 'k');
    vi.stubGlobal('fetch', async (u: any) => {
      fetched.push(String(u));
      return { ok: true, status: 200, json: async () => ({ places: [{ id: 'p1', displayName: { text: 'Fade Lab' }, formattedAddress: '1 Main St, Austin, TX' }] }), text: async () => '' };
    });
    const hit = vi.spyOn(abuseStore, 'hit');
    const r = await post(findBusiness, { query: 'Fade Lab' }, freshIp());
    expect(r.code).toBe(200);
    expect(hit.mock.calls.some((c) => c[0] === 'lookup-apify-daily')).toBe(false);
  });
  it('booking-platform imports get the token only within the budget (booking link and website import alike)', async () => {
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    let r = await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab' }, freshIp());
    expect(r.code).toBe(200);
    expect(seen.calls.at(-1)!.opts.apifyToken).toBeUndefined();
    r = await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab', source: 'website' }, freshIp());
    expect(r.code).toBe(200);
    expect(seen.calls.at(-1)!.opts.apifyToken).toBeUndefined();
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '1000');
    await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab' }, freshIp());
    expect(seen.calls.at(-1)!.opts.apifyToken).toBe('apify-t');
  });
  it('an address no adapter handles never counts (it cannot start an Apify run)', async () => {
    const hit = vi.spyOn(abuseStore, 'hit');
    await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, freshIp());
    expect(hit.mock.calls.some((c) => c[0] === 'lookup-apify-daily')).toBe(false);
  });
  it('review round 2: every unit of the budget writes one "[Apify budget]" log line (also a booking import that never runs Apify), and a refused one says so', async () => {
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '100000');
    const log = vi.spyOn(console, 'log');
    const lines = () => log.mock.calls.map((c) => c.join(' ')).filter((l) => l.startsWith('[Apify budget]'));
    await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab' }, freshIp()); // the stubbed Booksy page never runs Apify
    await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab', source: 'website' }, freshIp());
    await post(findBusiness, { query: 'Fade Lab' }, freshIp());
    await post(importBusiness, { url: 'Fade Lab, Austin' }, freshIp());
    expect(lines()).toEqual([
      '[Apify budget] import-scrape: unit used',
      '[Apify budget] import-scrape: unit used',
      '[Apify budget] find-business: unit used',
      '[Apify budget] import-business: unit used',
    ]);
    log.mockClear();
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    await post(findBusiness, { query: 'Fade Lab' }, freshIp());
    await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab' }, freshIp());
    expect(lines()).toEqual(['[Apify budget] find-business: over the cap', '[Apify budget] import-scrape: over the cap']);
    log.mockClear();
    await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, freshIp()); // no adapter: no unit, no line
    expect(lines()).toEqual([]);
  });
});

// ---------- review round 1: the day limits, and a Square link once the Apify budget is used up ----------

/**
 * Counts a full day's allowance for `ip` on `route` through the route's own helper, one minute window at a time, ending
 * more than a minute ago: the address is then over its day limit while its minute window is fresh.
 */
async function useUpDay(route: LookupRoute, ip: string) {
  const { perMinute, perDay } = LOOKUP_IP_LIMITS[route];
  const minutes = Math.ceil(perDay / perMinute);
  const t0 = Date.now() - (minutes + 2) * MINUTE_MS;
  for (let i = 0; i < perDay; i++) expect(await lookupLimit(route, ip, t0 + Math.floor(i / perMinute) * MINUTE_MS)).toBeNull();
}
const retryAfter = (r: any) => Number(r.headers['Retry-After']);

/** Noon UTC: 12 hours left in the shared store's day window, whatever time the tests run. */
const NOON = Date.UTC(2026, 11, 2, 12, 0, 0);
/** Review round 3: the day answer of a website import (source 'website'): the day sentence with no code. */
const WEBSITE_DAY = { error: IMPORT_LIMITED_DAY.error };
/** Review round 3: units of the daily Apify budget one address may use a day (LOOKUP_APIFY_ADDRESS_DAILY_CAP unset). */
const APIFY_PER_ADDRESS = 20;

describe('LOOKUP_LIMITS=1: the per-day limits', () => {
  beforeEach(() => {
    vi.stubEnv('LOOKUP_LIMITS', '1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOON);
  });
  afterEach(() => { vi.useRealTimers(); });

  it('lookupLimit: each route\'s day allowance spread over minutes passes, the next is refused as "day", another address passes', async () => {
    for (const route of Object.keys(LOOKUP_IP_LIMITS) as LookupRoute[]) {
      const ip = freshIp();
      await useUpDay(route, ip);
      expect(await lookupLimit(route, ip), route).toBe('day');
      expect(await lookupLimit(route, freshIp()), route).toBeNull();
    }
  });

  it('find-business: the 101st search of the day (10 a minute) gets the day wording and a Retry-After to the end of the UTC day; the next day it answers again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const day0 = Date.UTC(2026, 11, 2, 15, 0, 0);
      const ip = freshIp();
      const { perMinute, perDay } = LOOKUP_IP_LIMITS.findBusiness;
      for (let i = 0; i < perDay; i++) {
        vi.setSystemTime(day0 + Math.floor(i / perMinute) * MINUTE_MS + i);
        expect((await post(findBusiness, { query: 'Fade Lab' }, ip)).code).toBe(503);
      }
      vi.setSystemTime(day0 + (perDay / perMinute) * MINUTE_MS + 5_000); // a fresh minute: only the day limit is in the way
      const over = await post(findBusiness, { query: 'Fade Lab' }, ip);
      expect(over.code).toBe(429);
      expect(over.body).toEqual(SEARCH_LIMITED_DAY);
      expect(over.body.error).not.toMatch(/minute/i);
      expect(retryAfter(over)).toBe(Math.ceil((DAY_MS - (Date.now() % DAY_MS)) / 1000));
      expect(retryAfter(over)).toBeGreaterThan(60);
      vi.setSystemTime(day0 + DAY_MS + 1_000);
      expect((await post(findBusiness, { query: 'Fade Lab' }, ip)).code).toBe(503);
    } finally {
      vi.useRealTimers();
    }
  });

  it('import-business and booking imports: over the day limit, the day wording (the minute wording stays for the minute limit)', async () => {
    let ip = freshIp();
    await useUpDay('importBusiness', ip);
    let over = await post(importBusiness, { url: 'Fade Lab, Austin' }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(IMPORT_LIMITED_DAY);
    expect(over.headers['Retry-After']).toBe('43200');

    ip = freshIp();
    await useUpDay('bookingImport', ip);
    over = await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(IMPORT_LIMITED_DAY);
    expect(over.headers['Retry-After']).toBe('43200');
    // Review round 2: a website import of a booking-platform address from that address is over the same day limit.
    // Review round 3: its answer carries the day sentence with no code (WEBSITE_DAY below).
    const web = await post(importScrape, { url: 'https://booksy.com/en-us/4_other', source: 'website' }, ip);
    expect(web.code).toBe(429);
    expect(web.body).toStrictEqual(WEBSITE_DAY);
    expect(web.headers['Retry-After']).toBe('43200');
    // A plain shop site from that address is not.
    expect((await post(importScrape, { url: 'http://10.0.0.1/', source: 'website' }, ip)).body.code).toBe('blocked_url');
  });

  it('review round 2: one address sending website imports of a booking-platform address (6 a minute) stops at 100 a day; review round 3: only the first 20 of them use the daily Apify budget', async () => {
    vi.stubEnv('APIFY_TOKEN', 'apify-t');
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '100000'); // the budget itself never refuses here: only the per-address limits are tested
    const hit = vi.spyOn(abuseStore, 'hit');
    const ip = freshIp();
    const { perMinute, perDay } = LOOKUP_IP_LIMITS.bookingImport;
    for (let i = 0; i < perDay; i++) {
      vi.setSystemTime(NOON + Math.floor(i / perMinute) * MINUTE_MS + i);
      const r = await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab', source: 'website' }, ip);
      expect(r.code, `import ${i + 1}`).toBe(200);
      // Review round 3: the address's own Apify allowance (20 a day) runs out first; later imports run without Apify.
      expect(seen.calls.at(-1)!.opts.apifyToken, `import ${i + 1}`).toBe(i < APIFY_PER_ADDRESS ? 'apify-t' : undefined);
    }
    const units = () => hit.mock.calls.filter((c) => c[0] === 'lookup-apify-daily').length;
    expect(units()).toBe(APIFY_PER_ADDRESS);
    vi.setSystemTime(NOON + Math.ceil(perDay / perMinute + 1) * MINUTE_MS); // a fresh minute: only the day limit is in the way
    const before = seen.calls.length;
    const over = await post(importScrape, { url: 'https://booksy.com/en-us/3_fade-lab', source: 'website' }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toStrictEqual(WEBSITE_DAY);
    expect(over.headers['Retry-After']).toBe(String(Math.ceil((DAY_MS - (Date.now() % DAY_MS)) / 1000)));
    expect(units()).toBe(APIFY_PER_ADDRESS); // the refused import did not use a unit
    expect(seen.calls.length).toBe(before); // and nothing was scraped
  });

  it('review round 3: a website import refused by the day limit gets the day sentence with no code, so the web app shows it as written and offers the manual form; a booking link and the minute answer keep the code', async () => {
    const ip = freshIp();
    await useUpDay('bookingImport', ip);
    const web = await post(importScrape, { url: 'https://booksy.com/en-us/7_fade-lab', source: 'website' }, ip);
    expect(web.code).toBe(429);
    expect(web.body).toStrictEqual({ error: 'Too many imports today. Try again in 24 hours, or type your details in instead.' });
    expect(web.body).not.toHaveProperty('code');
    expect(web.headers['Retry-After']).toBe('43200');
    // The web app (src/lib/api.ts post(), isReadable) shows a 4xx server error as written when it is at most 140
    // characters, has a space, does not start like "word:" and has no braces or angle brackets.
    const e = web.body.error as string;
    expect(e.length).toBeLessThanOrEqual(140);
    expect(e).toMatch(/\s/);
    expect(e).not.toMatch(/^[\w.-]+:/);
    expect(e).not.toMatch(/[{}<>]/);
    // A booking link (no source) from that address keeps the coded day answer: the app shows its sentence as written.
    const booking = await post(importScrape, { url: 'https://booksy.com/en-us/7_fade-lab' }, ip);
    expect(booking.code).toBe(429);
    expect(booking.body).toEqual(IMPORT_LIMITED_DAY);
    // The minute answer of a website import is unchanged ("Wait a minute" is true there).
    const ip2 = freshIp();
    for (let i = 0; i < LOOKUP_IP_LIMITS.bookingImport.perMinute; i++) await post(importScrape, { url: 'https://booksy.com/en-us/7_fade-lab' }, ip2);
    const minute = await post(importScrape, { url: 'https://booksy.com/en-us/7_fade-lab', source: 'website' }, ip2);
    expect(minute.code).toBe(429);
    expect(minute.body).toEqual(IMPORT_LIMITED);
    expect(minute.headers['Retry-After']).toBe('60');
  });

  it('review round 3: one address uses at most 20 units of the daily Apify budget across find-business, import-business and booking imports; past that each route gives its no-Apify answer, and another address still gets Apify', async () => {
    vi.stubEnv('APIFY_TOKEN', 'apify-t');
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '100000'); // the global budget never refuses here: only the per-address allowance is tested
    const hit = vi.spyOn(abuseStore, 'hit');
    const log = vi.spyOn(console, 'log');
    const units = () => hit.mock.calls.filter((c) => c[0] === 'lookup-apify-daily').length;
    const apifyRuns = () => fetched.filter((u) => /api\.apify\.com/.test(u)).length;
    const budgetLines = () => log.mock.calls.map((c) => c.join(' ')).filter((l) => l.startsWith('[Apify budget]'));
    const ip = freshIp();
    // 8 + 8 + 4 = 20 units, each route within its minute limit (10, 10 and 6). The stubbed Apify run fails, so the
    // lookups answer their existing "Apify failed" 422s (not the manual-form answers).
    for (let i = 0; i < 8; i++) {
      const r = await post(findBusiness, { query: 'Fade Lab' }, ip);
      expect(r.code).toBe(422);
      expect(r.body.error).toMatch(/^Couldn't search for "Fade Lab" right now/);
    }
    for (let i = 0; i < 8; i++) {
      const r = await post(importBusiness, { url: 'Fade Lab, Austin' }, ip);
      expect(r.code).toBe(422);
      expect(r.body.error).toMatch(/^Google took a little too long to answer/);
    }
    for (let i = 0; i < 4; i++) {
      expect((await post(importScrape, { url: 'https://booksy.com/en-us/8_fade-lab' }, ip)).code).toBe(200);
      expect(seen.calls.at(-1)!.opts.apifyToken).toBe('apify-t');
    }
    expect(units()).toBe(APIFY_PER_ADDRESS);
    const ran = apifyRuns();
    expect(ran).toBe(16);
    log.mockClear();
    // The address's allowance is used up: each route answers exactly as with no APIFY_TOKEN, and takes no unit.
    const f = await post(findBusiness, { query: 'Fade Lab' }, ip);
    expect(f.code).toBe(503);
    expect(f.body).toEqual({ error: NO_APIFY_SEARCH });
    const b = await post(importBusiness, { url: 'Fade Lab, Austin' }, ip);
    expect(b.code).toBe(422);
    expect(b.body).toEqual({ error: NO_APIFY_IMPORT });
    expect((await post(importScrape, { url: 'https://booksy.com/en-us/8_fade-lab' }, ip)).code).toBe(200);
    expect(seen.calls.at(-1)!.opts.apifyToken).toBeUndefined();
    expect(units()).toBe(APIFY_PER_ADDRESS);
    expect(apifyRuns()).toBe(ran);
    expect(budgetLines()).toEqual([
      '[Apify budget] find-business: over the address allowance',
      '[Apify budget] import-business: over the address allowance',
      '[Apify budget] import-scrape: over the address allowance',
    ]);
    // Another address is not affected.
    expect((await post(findBusiness, { query: 'Fade Lab' }, freshIp())).code).toBe(422);
    expect(apifyRuns()).toBe(ran + 1);
    expect(units()).toBe(APIFY_PER_ADDRESS + 1);
  });

  it('places-autocomplete: over the day limit, still the never-fails answer and Google is not called', async () => {
    vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', 'k');
    const ip = freshIp();
    await useUpDay('autocomplete', ip);
    const before = fetched.length;
    const over = await post(placesAutocomplete, { input: 'Fade' }, ip);
    expect(over.code).toBe(200);
    expect(over.body.suggestions).toEqual([]);
    expect(fetched.length).toBe(before);
  });

  it('every new answer is short enough for the app to show as written (at most 140 characters, no dash)', () => {
    for (const b of [SEARCH_LIMITED_DAY, IMPORT_LIMITED_DAY, IMPORT_LIMITED_DAY_WEBSITE, APIFY_BUDGET_IMPORT]) {
      expect(b.error.length).toBeLessThanOrEqual(140);
      expect(b.error).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe('a Square link that needs Apify, once the daily Apify budget is used up', () => {
  const SQUARE = 'https://book.squareup.com/appointments/abc123/location/xyz/services';
  const SQUARE_NO_APIFY = "Couldn't read that Square booking link. Make sure it's the public booking URL the merchant uses (app.squareup.com/appointments/... or book.squareup.com/appointments/...) and that the booking page loads in an incognito browser without sign-in.";

  it('LOOKUP_LIMITS=1, budget used up: 422 that says we cannot read it right now (not that the link is wrong); Apify is not called', async () => {
    vi.stubEnv('LOOKUP_LIMITS', '1');
    vi.stubEnv('APIFY_TOKEN', 'apify-t');
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    const r = await post(importScrape, { url: SQUARE }, freshIp());
    expect(r.code).toBe(422);
    expect(r.body).toEqual(APIFY_BUDGET_IMPORT);
    expect(fetched.some((u) => /apify/.test(u))).toBe(false);
    // The same for a website import of that address.
    const w = await post(importScrape, { url: SQUARE, source: 'website' }, freshIp());
    expect(w.code).toBe(422);
    expect(w.body).toEqual(APIFY_BUDGET_IMPORT);
  });
  it('with no budget refusal (switch off, no token) the Square answer is exactly as before', async () => {
    const r = await post(importScrape, { url: SQUARE }, freshIp());
    expect(r.code).toBe(422);
    expect(r.body).toEqual({ error: SQUARE_NO_APIFY });
    vi.stubEnv('LOOKUP_LIMITS', '1'); // on, but no APIFY_TOKEN: nothing was withheld by the budget
    expect((await post(importScrape, { url: SQUARE }, freshIp())).body).toEqual({ error: SQUARE_NO_APIFY });
  });
  it('an adapter whose own no-Apify message already points elsewhere (Squire) keeps it', async () => {
    vi.stubEnv('LOOKUP_LIMITS', '1');
    vi.stubEnv('APIFY_TOKEN', 'apify-t');
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    vi.stubGlobal('fetch', async (u: any) => {
      fetched.push(String(u));
      return { ok: false, status: 403, url: String(u), json: async () => ({}), text: async () => '<title>Just a moment</title>' };
    });
    const r = await post(importScrape, { url: 'https://getsquire.com/booking/book/fade-lab' }, freshIp());
    expect(r.code).toBe(422);
    expect(r.body.error).toMatch(/^Squire doesn't let us read its pages directly/);
  });
});
