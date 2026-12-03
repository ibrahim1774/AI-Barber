// H75 (2026-12-01 review): the business lookups cost money on every call (Google Places, Apify runs) and need no
// sign-in, because the old aibarber.org importer page and every iPhone build (1.0 and 1.1 included) call them
// signed out. So they are limited per IP address, and the Apify runs they start share one daily budget.
//
// LOOKUP_LIMITS=1 (off when unset; read at each request; with it off nothing here is called and every route
// answers as at b2692669):
//   - per IP, a minute and a day limit for each route (POST only; the GET warm-up pings are never counted):
//       /api/places-autocomplete  60 a minute, 600 a day   (one call per pause in typing)
//       /api/find-business        10 a minute, 100 a day
//       /api/import-business      10 a minute, 100 a day
//       /api/import-scrape        booking links: 6 a minute (as website imports already are), 100 a day
//     Over the limit: 429 { error, code: 'rate_limited' } with Retry-After 60. places-autocomplete instead keeps its
//     own rule of never failing: 200 with no suggestions and the message it already gives when Google is not reached.
//   - one daily budget of Apify runs, LOOKUP_APIFY_DAILY_CAP (default 300), counted for: the Apify fallback of
//     find-business and of import-business (only when it is about to run), and every booking-platform import while
//     APIFY_TOKEN is set (a booking adapter may start up to two runs; the count is made before the scrape because the
//     adapters cannot be asked one by one). When the budget is used up each route answers exactly as it does with no
//     APIFY_TOKEN: find-business 503 and import-business 422 (both point to the manual form), and a booking import
//     runs without Apify (the page's own data, or the adapter's no-Apify message). The website importer keeps its own
//     budget (WEBSITE_IMPORT_APIFY_DAILY_CAP) and is not counted here.
// Not covered: Google Places itself has no global daily cap here; set a quota on the server key in Google Cloud.
import { DAY_MS, abuseStore, allowIp, envCount, type IpLimit } from './abuseLimits.js';

export const lookupLimitsOn = (env: Record<string, string | undefined> = process.env) => env.LOOKUP_LIMITS === '1';

export const LOOKUP_IP_LIMITS = {
  autocomplete: { perMinute: 60, perDay: 600 },
  findBusiness: { perMinute: 10, perDay: 100 },
  importBusiness: { perMinute: 10, perDay: 100 },
  bookingImport: { perMinute: 6, perDay: 100 },
} as const satisfies Record<string, IpLimit>;

export type LookupRoute = keyof typeof LOOKUP_IP_LIMITS;

const SCOPE: Record<LookupRoute, string> = {
  autocomplete: 'lookup-autocomplete',
  findBusiness: 'lookup-find-business',
  importBusiness: 'lookup-import-business',
  bookingImport: 'lookup-booking-import',
};

/** One request from `ip` on `route`: true while within that route's per-IP limits. */
export function allowLookup(route: LookupRoute, ip: string, now = Date.now()): Promise<boolean> {
  return allowIp(SCOPE[route], ip, LOOKUP_IP_LIMITS[route], now);
}

export const LOOKUP_APIFY_DEFAULT_CAP = 300;
export const lookupApifyDailyCap = (env: Record<string, string | undefined> = process.env) =>
  envCount('LOOKUP_APIFY_DAILY_CAP', LOOKUP_APIFY_DEFAULT_CAP, env);

/** Counts one Apify run (or booking import) against the shared daily budget; false once the budget is used up. */
export function allowLookupApify(now = Date.now()): Promise<boolean> {
  return Promise.resolve(abuseStore.hit('lookup-apify-daily', lookupApifyDailyCap(), DAY_MS, now));
}

/** The 429 the lookup routes answer once an address is over its limit. */
export const SEARCH_LIMITED = { error: 'Too many searches. Wait a minute and try again.', code: 'rate_limited' } as const;
export const IMPORT_LIMITED = { error: 'Too many imports. Wait a minute and try again.', code: 'rate_limited' } as const;
