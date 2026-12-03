// H75 (2026-12-01 review): the business lookups cost money on every call (Google Places, Apify runs) and need no
// sign-in, because the old aibarber.org importer page and every iPhone build (1.0 and 1.1 included) call them
// signed out. So they are limited per IP address, and their use of Apify shares one daily budget.
//
// LOOKUP_LIMITS=1 (off when unset; read at each request; with it off nothing here is called and every route
// answers as at b2692669):
//   - per IP, a minute and a day limit for each route (POST only; the GET warm-up pings are never counted):
//       /api/places-autocomplete  60 a minute, 600 a day   (one call per pause in typing)
//       /api/find-business        10 a minute, 100 a day
//       /api/import-business      10 a minute, 100 a day
//       /api/import-scrape        booking links, and website imports of an address a booking-platform adapter
//                                 handles (one count for both): 6 a minute, 100 a day. A website import of a plain
//                                 shop site keeps only the website route's own 6 a minute.
//     Over the minute limit: 429 { error, code: 'rate_limited' } ("Wait a minute") with Retry-After 60. Over the day
//     limit: the same 429 with the day wording (SEARCH_LIMITED_DAY / IMPORT_LIMITED_DAY) and Retry-After until the
//     day window ends (00:00 UTC). A request the minute limit refuses is not counted against the day. One exception:
//     a website import (source 'website') over the day limit gets IMPORT_LIMITED_DAY_WEBSITE, the day sentence with
//     no code, because the web app shows its own "Wait a minute" text for code 'rate_limited' there.
//     places-autocomplete instead keeps its own rule of never failing: 200 with no suggestions and the message it
//     already gives when Google is not reached.
//   - one daily Apify budget, LOOKUP_APIFY_DAILY_CAP (default 300 units), one unit for: the Apify fallback of
//     find-business and of import-business (only when it is about to run), and every booking-platform import while
//     APIFY_TOKEN is set, whether or not that import then runs Apify (a booking adapter may start none, one or two
//     runs; the count is made before the scrape because the adapters cannot be asked one by one). So a unit is not
//     an Apify run: count the "[Apify budget]" log lines (one per unit asked for) to size the cap, not the "[Apify]"
//     lines. Each address may use LOOKUP_APIFY_ADDRESS_DAILY_CAP units a day (default 20, the three routes together),
//     counted before the budget, so while that is below the cap one address cannot use up the budget alone; a unit
//     it is refused uses none of the budget and gets the same answers as a used-up budget. When the budget is used up
//     each route answers exactly as it does with no APIFY_TOKEN: find-business
//     503 and import-business 422 (both point to the manual form), and a booking import runs without Apify (the
//     page's own data, or the adapter's no-Apify message). One exception: when the page can only be read through
//     Apify (a Square page the adapter marks needsApify), the adapter's own message would blame the link, so the
//     import answers 422 APIFY_BUDGET_IMPORT instead. A website import of a plain shop site keeps its own budget
//     (WEBSITE_IMPORT_APIFY_DAILY_CAP) and is not counted here.
// Not covered: Google Places itself has no global daily cap here; set a quota on the server key in Google Cloud.
import { DAY_MS, abuseStore, envCount, ipLimit, type IpLimit, type LimitWindow } from './abuseLimits.js';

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

/** One request from `ip` on `route`: the per-IP limit that refused it ('minute' or 'day'), or null while within both. */
export function lookupLimit(route: LookupRoute, ip: string, now = Date.now()): Promise<LimitWindow | null> {
  return ipLimit(SCOPE[route], ip, LOOKUP_IP_LIMITS[route], now);
}

export const LOOKUP_APIFY_DEFAULT_CAP = 300;
export const lookupApifyDailyCap = (env: Record<string, string | undefined> = process.env) =>
  envCount('LOOKUP_APIFY_DAILY_CAP', LOOKUP_APIFY_DEFAULT_CAP, env);

/** Units of the daily budget one address may use a day, the three routes together (review round 3). */
export const LOOKUP_APIFY_DEFAULT_ADDRESS_CAP = 20;
export const lookupApifyAddressCap = (env: Record<string, string | undefined> = process.env) =>
  envCount('LOOKUP_APIFY_ADDRESS_DAILY_CAP', LOOKUP_APIFY_DEFAULT_ADDRESS_CAP, env);

/** The routes that count against the daily Apify budget (named in its log line). */
export type ApifyBudgetSource = 'find-business' | 'import-business' | 'import-scrape';

/**
 * Counts one unit against the shared daily Apify budget (a lookup fallback about to run, or one booking-platform
 * import, which may or may not run Apify) for a request from `ip` (a clientIp() value); false once that address has
 * used its own allowance for the day (LOOKUP_APIFY_ADDRESS_DAILY_CAP, the three routes together) or the budget is used
 * up. The address's count is made first, so a unit it is refused never uses the shared budget. Writes one log line per
 * unit asked for, "[Apify budget] <route>: unit used", "...: over the cap" or "...: over the address allowance", so a
 * day's demand can be counted from the logs.
 */
export async function allowLookupApify(source: ApifyBudgetSource, ip: string, now = Date.now()): Promise<boolean> {
  if (!(await abuseStore.hit(`lookup-apify:day:${ip}`, lookupApifyAddressCap(), DAY_MS, now))) {
    console.log(`[Apify budget] ${source}: over the address allowance`);
    return false;
  }
  const ok = await abuseStore.hit('lookup-apify-daily', lookupApifyDailyCap(), DAY_MS, now);
  console.log(`[Apify budget] ${source}: ${ok ? 'unit used' : 'over the cap'}`);
  return ok;
}

/** The 429 the lookup routes answer once an address is over its minute limit. */
export const SEARCH_LIMITED = { error: 'Too many searches. Wait a minute and try again.', code: 'rate_limited' } as const;
export const IMPORT_LIMITED = { error: 'Too many imports. Wait a minute and try again.', code: 'rate_limited' } as const;
/** The same, over the day limit (the window ends at 00:00 UTC, so "in 24 hours" is always true). */
export const SEARCH_LIMITED_DAY = { error: 'Too many searches today. Try again in 24 hours, or type your details in instead.', code: 'rate_limited' } as const;
export const IMPORT_LIMITED_DAY = { error: 'Too many imports today. Try again in 24 hours, or type your details in instead.', code: 'rate_limited' } as const;
/**
 * The day answer for a website import (`source: 'website'`), review round 3: the same sentence with no `code`. The web
 * app's website import maps code 'rate_limited' to its own "Wait a minute" text and then hides the manual form; with
 * no code it shows this sentence as written and offers the manual form.
 */
export const IMPORT_LIMITED_DAY_WEBSITE = { error: IMPORT_LIMITED_DAY.error } as const;

/** A booking import whose page can only be read through Apify, while the daily Apify budget is used up (422). */
export const APIFY_BUDGET_IMPORT = { error: "We can't read this booking link right now. Try again later, or type your details in instead." } as const;
