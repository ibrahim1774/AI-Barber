// Per-IP and global counts for the public routes that need no sign-in and cost money or storage (2026-12-01
// review: H75 paid lookups, H171 photo uploads, H174 ad-event relays). Each route reads its own switch first; with
// the switch off nothing here is called and the route answers as at b2692669.
//
// Counts live in the shared Supabase store (ab_rate_hit, migration 006) so they hold across instances. When that
// store fails, the in-memory store of the instance is used and the failure is logged: the limit fails open and
// never turns a real customer's request into a 500.
import { supabaseRateStore, withFallback, type RateLimitStore } from './bookings/rateLimit.js';
import { serviceClient } from './bookings/repo.js';

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

/** Cross-instance store, in-memory fallback. The Supabase client is created on first use. */
export const abuseStore: RateLimitStore = withFallback(supabaseRateStore(() => serviceClient()));

export interface IpLimit { perMinute: number; perDay: number }

/**
 * Counts one request from `ip` (a clientIp() value) for `scope` (a fixed, colon-free name chosen by the server) and
 * says whether it is within both the minute and the day limit. Both counts are always made.
 */
export async function allowIp(scope: string, ip: string, limit: IpLimit, now = Date.now(), store: RateLimitStore = abuseStore): Promise<boolean> {
  const [minute, day] = await Promise.all([
    store.hit(`${scope}:min:${ip}`, limit.perMinute, MINUTE_MS, now),
    store.hit(`${scope}:day:${ip}`, limit.perDay, DAY_MS, now),
  ]);
  return minute && day;
}

/** A whole number >= 0 from the environment variable `name`, else `fallback` (unset, empty or not a number). */
export function envCount(name: string, fallback: number, env: Record<string, string | undefined> = process.env): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}
