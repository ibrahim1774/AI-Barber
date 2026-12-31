// Per-IP and global counts for the public routes that need no sign-in and cost money or storage (2026-12-01
// review: H75 paid lookups, H171 photo uploads, H174 ad-event relays). Each route reads its own switch first; with
// the switch off nothing here is called and the route answers as at b2692669.
//
// Counts live in the shared Supabase store (ab_rate_hit, migration 006) so they hold across instances. When that
// store fails, the in-memory store of the instance is used and the failure is logged: the limit fails open and
// never turns a real customer's request into a 500.
import { supabaseRateStore, withFallback, type CountingRateStore, type RateLimitStore } from './bookings/rateLimit.js';
import { serviceClient } from './bookings/repo.js';

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

/** Cross-instance store, in-memory fallback. The Supabase client is created on first use. */
export const abuseStore: CountingRateStore = withFallback(supabaseRateStore(() => serviceClient()));

export interface IpLimit { perMinute: number; perDay: number }

/** The limit that refused a request. */
export type LimitWindow = 'minute' | 'day';

/**
 * Counts one request from `ip` (a clientIp() value) for `scope` (a fixed, colon-free name chosen by the server) and
 * says which limit refused it, or null while it is within both. The minute count is made first and the day count only
 * for a request the minute limit let through, so retries refused within a minute never use up the day's allowance.
 */
export async function ipLimit(scope: string, ip: string, limit: IpLimit, now = Date.now(), store: RateLimitStore = abuseStore): Promise<LimitWindow | null> {
  if (!(await store.hit(`${scope}:min:${ip}`, limit.perMinute, MINUTE_MS, now))) return 'minute';
  if (!(await store.hit(`${scope}:day:${ip}`, limit.perDay, DAY_MS, now))) return 'day';
  return null;
}

/**
 * Retry-After for a refusal: 60 for the minute limit; for the day limit the seconds left until the shared store's day
 * window ends. ab_rate_hit (migration 006) aligns its windows to the epoch, so that is 00:00 UTC. (The in-memory
 * fallback's day window starts at its first hit instead and can end later; the header is advice only.)
 */
export function retryAfterSeconds(window: LimitWindow, now = Date.now()): number {
  return window === 'minute' ? 60 : Math.max(1, Math.ceil((DAY_MS - (now % DAY_MS)) / 1000));
}

/** The 429 for a refused request: Retry-After as above and the body for the limit that refused it. */
export function sendLimited<R>(
  res: { setHeader(name: string, value: string): unknown; status(code: number): { json(body: unknown): R } },
  window: LimitWindow,
  minuteBody: object,
  dayBody: object = minuteBody,
  now = Date.now(),
): R {
  res.setHeader('Retry-After', String(retryAfterSeconds(window, now)));
  return res.status(429).json(window === 'day' ? dayBody : minuteBody);
}

/** A whole number >= 0 from the environment variable `name`, else `fallback` (unset, empty or not a number). */
export function envCount(name: string, fallback: number, env: Record<string, string | undefined> = process.env): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}
