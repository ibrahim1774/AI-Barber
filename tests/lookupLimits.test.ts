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
import { abuseStore } from '../lib/abuseLimits';
import { IMPORT_LIMITED, LOOKUP_IP_LIMITS, SEARCH_LIMITED, lookupApifyDailyCap } from '../lib/lookupLimits';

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
    vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', 'k');
    for (let i = 0; i < 70; i++) expect((await post(placesAutocomplete, { input: 'Fade' }, ip)).body.suggestions).toHaveLength(1);
    expect(hit).not.toHaveBeenCalled();
  });
  it('a used-up budget changes nothing: the Apify fallback still runs and the booking adapter still gets the token', async () => {
    vi.stubEnv('APIFY_TOKEN', 'apify-t');
    vi.stubEnv('LOOKUP_APIFY_DAILY_CAP', '0');
    const ip = freshIp();
    const r = await post(findBusiness, { query: 'Fade Lab' }, ip);
    expect(r.code).toBe(422); // the (stubbed) Apify run failed: the existing "Couldn't search" answer, not the 503
    expect(fetched.some((u) => /api\.apify\.com/.test(u))).toBe(true);
    await post(importScrape, { url: 'https://booksy.com/en-us/1_fade-lab' }, ip);
    expect(seen.calls.at(-1)!.opts.apifyToken).toBe('apify-t');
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
  it('import-scrape booking links: 6 a minute, then 429; website imports keep only their own limit', async () => {
    const ip = freshIp();
    for (let i = 0; i < LOOKUP_IP_LIMITS.bookingImport.perMinute; i++) expect((await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, ip)).code).toBe(422);
    const over = await post(importScrape, { url: 'https://example.com/not-a-booking-site' }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(IMPORT_LIMITED);
    // A website import from the same address is not stopped by the booking limit.
    const web = await post(importScrape, { url: 'https://booksy.com/en-us/2_other', source: 'website' }, ip);
    expect(web.code).toBe(200);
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
});
