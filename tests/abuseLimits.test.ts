// H75 / H171 / H174 review round 1: the per-address count behind every limited public route (lookups, uploads, ad
// relays). Each route has a minute and a day limit; a day refusal must be told apart from a minute one, so the caller
// gets the day wording and a Retry-After that runs to the end of the day window, not "Wait a minute" / 60.
// Pure: an in-memory store and an injected clock, no Supabase.
import { describe, expect, it } from 'vitest';
import { memoryStore } from '../lib/bookings/rateLimit';
import { DAY_MS, MINUTE_MS, ipLimit, retryAfterSeconds, sendLimited } from '../lib/abuseLimits';

const T0 = Date.UTC(2026, 11, 2, 10, 0, 0);
const LIM = { perMinute: 3, perDay: 5 };

describe('ipLimit', () => {
  it('past the minute limit it answers "minute", and those refusals are not counted against the day', async () => {
    const store = memoryStore();
    for (let i = 0; i < LIM.perMinute; i++) expect(await ipLimit('t', '192.0.2.1', LIM, T0 + i, store)).toBeNull();
    for (let i = 0; i < 20; i++) expect(await ipLimit('t', '192.0.2.1', LIM, T0 + 100 + i, store)).toBe('minute');
    // Next minute: 3 counted today, so 2 more pass before the day limit refuses.
    expect(await ipLimit('t', '192.0.2.1', LIM, T0 + MINUTE_MS, store)).toBeNull();
    expect(await ipLimit('t', '192.0.2.1', LIM, T0 + MINUTE_MS + 1, store)).toBeNull();
    expect(await ipLimit('t', '192.0.2.1', LIM, T0 + MINUTE_MS + 2, store)).toBe('day');
  });

  it('perDay requests spread over minutes pass; the next is refused as "day" in a fresh minute; another address and the next day pass', async () => {
    const store = memoryStore();
    const lim = { perMinute: 10, perDay: 40 };
    for (let i = 0; i < lim.perDay; i++) {
      expect(await ipLimit('t', '192.0.2.2', lim, T0 + Math.floor(i / lim.perMinute) * MINUTE_MS + i, store)).toBeNull();
    }
    const fresh = T0 + 10 * MINUTE_MS; // a minute window with nothing counted in it yet
    expect(await ipLimit('t', '192.0.2.2', lim, fresh, store)).toBe('day');
    expect(await ipLimit('t', '192.0.2.2', lim, fresh + 5 * MINUTE_MS, store)).toBe('day');
    expect(await ipLimit('t', '192.0.2.3', lim, fresh, store)).toBeNull();
    expect(await ipLimit('other', '192.0.2.2', lim, fresh, store)).toBeNull();
    expect(await ipLimit('t', '192.0.2.2', lim, T0 + DAY_MS, store)).toBeNull();
  });
});

describe('retryAfterSeconds', () => {
  it('60 for the minute limit; for the day limit, the seconds left until 00:00 UTC (the shared store\'s day window)', () => {
    expect(retryAfterSeconds('minute', T0)).toBe(60);
    expect(retryAfterSeconds('day', Date.UTC(2026, 11, 2, 23, 0, 0))).toBe(3600);
    expect(retryAfterSeconds('day', Date.UTC(2026, 11, 2, 23, 59, 59, 500))).toBe(1);
    expect(retryAfterSeconds('day', Date.UTC(2026, 11, 3))).toBe(86_400);
    expect(retryAfterSeconds('day', T0)).toBe(14 * 3600);
  });
});

describe('sendLimited', () => {
  const mkRes = () => {
    const r: any = { code: 0, body: undefined, headers: {} as Record<string, string> };
    r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
    r.status = (c: number) => { r.code = c; return r; };
    r.json = (b: any) => { r.body = b; return r; };
    return r;
  };
  it('a minute refusal: 429, the minute body, Retry-After 60', () => {
    const res = mkRes();
    sendLimited(res, 'minute', { error: 'm' }, { error: 'd' }, T0);
    expect(res).toMatchObject({ code: 429, body: { error: 'm' }, headers: { 'Retry-After': '60' } });
  });
  it('a day refusal: 429, the day body, Retry-After to the end of the UTC day', () => {
    const res = mkRes();
    sendLimited(res, 'day', { error: 'm' }, { error: 'd' }, T0);
    expect(res).toMatchObject({ code: 429, body: { error: 'd' }, headers: { 'Retry-After': String(14 * 3600) } });
  });
  it('one body for both when no day body is given', () => {
    const res = mkRes();
    sendLimited(res, 'day', { error: 'rate_limited' }, undefined, T0);
    expect(res.body).toEqual({ error: 'rate_limited' });
  });
});
