// H32: the per-purchase account cap (3 accounts per purchase per 24 hours) answers a plain 429 `rate-limited`, so the app says "Wait a minute"
// for a 24-hour limit. With SIGNUP_LIMIT_CODE=1 the cap answers 429 { error: 'signup-limit' } (the code the app already maps to its
// "Too many accounts have been created with this purchase" text). The IP / email limiter keeps 429 `rate-limited`. Switch off: unchanged.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { EMAIL_LOOKUP_TIMEOUT_MS, MAX_EMAIL_LOOKUPS_PER_PURCHASE, runSignup, signupLimitCodeOn, type SignupDeps } from '../../lib/ios/signup.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import { memoryStore } from '../../lib/bookings/rateLimit.js';

const NOW = 1_800_000_000_000;
const TX: VerifiedTx = { originalTransactionId: '2000000123', transactionId: '2000000555', productId: 'com.ibrahim1774.aibarber.store.monthly', environment: 'Production', expiresAt: NOW + 86_400_000, revoked: false, status: 1, productPurchasedAt: NOW - 1000 };
const good = { transactionId: '2000000555', name: 'Sam Cutter', email: 'sam@example.com', phone: '(555) 010-0199', password: 'correct horse' };

function deps(over: Partial<SignupDeps> = {}) {
  const created: unknown[] = [];
  const d: SignupDeps = {
    allow: async () => true,
    verify: async () => TX,
    getPurchase: async () => null,
    allowForPurchase: async () => true,
    now: () => NOW,
    createUser: async (u) => { created.push(u); return { exists: false }; },
    ...over,
  };
  return { d, created };
}

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H32: per-purchase signup cap code (SIGNUP_LIMIT_CODE)', () => {
  it('switch read as === "1", default off', () => {
    expect(signupLimitCodeOn({})).toBe(false);
    expect(signupLimitCodeOn({ SIGNUP_LIMIT_CODE: 'true' })).toBe(false);
    expect(signupLimitCodeOn({ SIGNUP_LIMIT_CODE: '1' })).toBe(true);
  });

  it('on: the per-purchase cap answers 429 signup-limit and creates nothing', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    const { d, created } = deps({ allowForPurchase: async () => false });
    expect(await runSignup(good, 'ip', d)).toEqual({ status: 429, body: { error: 'signup-limit' } });
    expect(created).toEqual([]);
  });

  it('on: the IP / email limiter still answers 429 rate-limited (a short wait is right there)', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    const { d, created } = deps({ allow: async () => false });
    expect(await runSignup(good, 'ip', d)).toEqual({ status: 429, body: { error: 'rate-limited' } });
    expect(created).toEqual([]);
  });

  it('off (unset, or any value but "1"): the per-purchase cap answers 429 rate-limited exactly as before', async () => {
    for (const v of [undefined, '0', 'true']) {
      vi.unstubAllEnvs();
      if (v !== undefined) vi.stubEnv('SIGNUP_LIMIT_CODE', v);
      const { d } = deps({ allowForPurchase: async () => false });
      expect(await runSignup(good, 'ip', d)).toEqual({ status: 429, body: { error: 'rate-limited' } });
    }
  });

  // The real cap: 3 hits per purchase per window, counted by the in-memory store (the same hit() contract as the shared one).
  function counted(existing: string[], over: Partial<SignupDeps> = {}) {
    const store = memoryStore();
    const hits = { n: 0 };
    const { d, created } = deps({
      allowForPurchase: async (otid) => { hits.n++; return store.hit(`signupTx:${otid}`, 3, 86_400_000, NOW); },
      createUser: async (u) => { if (existing.includes(u.email)) return { exists: true }; created.push(u); return { exists: false, userId: `u-${created.length}` }; },
      emailExists: async (e) => existing.includes(e),
      ...over,
    });
    return { d, created, hits };
  }
  const taken = ['a@example.com', 'b@example.com', 'c@example.com'];
  const tryEmail = (d: SignupDeps, email: string) => runSignup({ ...good, email }, 'ip', d);

  it('reproduced, off: three tries that end in email-exists use the cap up, so the fourth (a new email) is refused 429', async () => {
    const { d, created, hits } = counted(taken);
    for (const e of taken) expect(await tryEmail(d, e)).toEqual({ status: 409, body: { error: 'email-exists' } });
    expect(await tryEmail(d, 'new@example.com')).toEqual({ status: 429, body: { error: 'rate-limited' } });
    expect(created).toEqual([]);
    expect(hits.n).toBe(4);
  });

  it('on: an email that already has an account answers 409 without counting the cap, so a new email still gets its account', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    const { d, created, hits } = counted(taken);
    for (const e of taken) expect(await tryEmail(d, e)).toEqual({ status: 409, body: { error: 'email-exists' } });
    expect(hits.n).toBe(0);
    expect(await tryEmail(d, 'new@example.com')).toEqual({ status: 200, body: { ok: true, email: 'new@example.com' } });
    expect(created).toHaveLength(1);
  });

  it('on: the cap still stops the fourth account actually created (signup-limit)', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    const { d, created } = counted([]);
    for (const e of ['n1@example.com', 'n2@example.com', 'n3@example.com']) expect((await tryEmail(d, e)).status).toBe(200);
    expect(await tryEmail(d, 'n4@example.com')).toEqual({ status: 429, body: { error: 'signup-limit' } });
    expect(created).toHaveLength(3);
  });

  it('on: a failed email lookup keeps today\'s order (cap counted, then createUser decides); never a new 503', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { d, hits } = counted(taken, { emailExists: async () => { throw new Error('auth down'); } });
    expect(await tryEmail(d, 'a@example.com')).toEqual({ status: 409, body: { error: 'email-exists' } });
    expect(await tryEmail(d, 'new@example.com')).toEqual({ status: 200, body: { ok: true, email: 'new@example.com' } });
    expect(hits.n).toBe(2);
  });

  it('on: the lookup gets the lowercased, trimmed email; off: it is never called', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    const seen: string[] = [];
    const { d } = deps({ emailExists: async (e) => { seen.push(e); return false; } });
    await runSignup({ ...good, email: '  Sam@Example.COM ' }, 'ip', d);
    expect(seen).toEqual(['sam@example.com']);
    vi.unstubAllEnvs();
    const never = vi.fn(async () => { throw new Error('must not be called with the switch off'); });
    const off = deps({ emailExists: never });
    expect(await runSignup(good, 'ip', off.d)).toEqual({ status: 200, body: { ok: true, email: 'sam@example.com' } });
    expect(never).not.toHaveBeenCalled();
  });

  // Round 2: the lookups themselves are counted per purchase (10 per 24 hours), so the "has this email an account?" answer stays bounded.
  function lookupCounted(existing: string[], over: Partial<SignupDeps> = {}) {
    const store = memoryStore();
    const lookups = { counted: 0 };
    const c = counted(existing, {
      allowEmailLookup: async (otid) => { lookups.counted++; return store.hit(`signupLookup:${otid}`, MAX_EMAIL_LOOKUPS_PER_PURCHASE, 86_400_000, NOW); },
      ...over,
    });
    const emailExists = vi.fn(c.d.emailExists!);
    c.d.emailExists = emailExists;
    return { ...c, lookups, emailExists };
  }

  it('on: past 10 lookups per purchase there is no lookup and today\'s order decides, so the answer no longer depends on the email', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    expect(MAX_EMAIL_LOOKUPS_PER_PURCHASE).toBe(10);
    const many = Array.from({ length: 10 }, (_, i) => `t${i}@example.com`);
    const { d, created, hits, emailExists } = lookupCounted([...many, 'z@example.com']);
    for (const e of many) expect(await tryEmail(d, e)).toEqual({ status: 409, body: { error: 'email-exists' } });
    expect(emailExists).toHaveBeenCalledTimes(10);
    expect(hits.n).toBe(0);
    // The 11th try: no lookup; the cap is counted, then createUser answers email-exists (as before the switch).
    expect(await tryEmail(d, 'z@example.com')).toEqual({ status: 409, body: { error: 'email-exists' } });
    expect(emailExists).toHaveBeenCalledTimes(10);
    expect(hits.n).toBe(1);
    expect(await tryEmail(d, 'new1@example.com')).toEqual({ status: 200, body: { ok: true, email: 'new1@example.com' } });
    expect(await tryEmail(d, 'new2@example.com')).toEqual({ status: 200, body: { ok: true, email: 'new2@example.com' } });
    // The cap is used up: a taken email and a new one get the same answer.
    expect(await tryEmail(d, 'z@example.com')).toEqual({ status: 429, body: { error: 'signup-limit' } });
    expect(await tryEmail(d, 'new3@example.com')).toEqual({ status: 429, body: { error: 'signup-limit' } });
    expect(created).toHaveLength(2);
    expect(emailExists).toHaveBeenCalledTimes(10);
  });

  it('on: a lookup counts against the purchase whether or not the email has an account', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    const { d, lookups } = lookupCounted(taken);
    await tryEmail(d, 'a@example.com');
    await tryEmail(d, 'new@example.com');
    expect(lookups.counted).toBe(2);
  });

  it('on: a failed lookup count means no lookup and today\'s order; never a new 503', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { d, hits, emailExists } = lookupCounted(taken, { allowEmailLookup: async () => { throw new Error('store down'); } });
    expect(await tryEmail(d, 'a@example.com')).toEqual({ status: 409, body: { error: 'email-exists' } });
    expect(await tryEmail(d, 'new@example.com')).toEqual({ status: 200, body: { ok: true, email: 'new@example.com' } });
    expect(emailExists).not.toHaveBeenCalled();
    expect(hits.n).toBe(2);
  });

  it('on: a lookup slower than the cap counts as failed: today\'s order, no waiting on it', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      const { d, hits } = counted(taken, { emailExists: () => new Promise<boolean>(() => {}) });
      const r = tryEmail(d, 'a@example.com');
      await vi.advanceTimersByTimeAsync(EMAIL_LOOKUP_TIMEOUT_MS);
      expect(await r).toEqual({ status: 409, body: { error: 'email-exists' } });
      expect(hits.n).toBe(1);
    } finally { vi.useRealTimers(); }
  });

  it('off: the lookup count is never asked', async () => {
    const allowEmailLookup = vi.fn(async () => true);
    const { d } = counted(taken, { allowEmailLookup });
    expect(await tryEmail(d, 'a@example.com')).toEqual({ status: 409, body: { error: 'email-exists' } });
    expect(allowEmailLookup).not.toHaveBeenCalled();
  });

  it('live wiring: each lookup is counted in the strict store per purchase', () => {
    const src = readFileSync(new URL('../../api/ios/signup.ts', import.meta.url), 'utf8');
    expect(src).toContain("strictStore.hit(`signupLookup:${createHash('sha256').update(otid).digest('hex')}`, MAX_EMAIL_LOOKUPS_PER_PURCHASE, PURCHASE_WINDOW_MS, Date.now())");
  });

  it('on: a cap store failure still refuses with 503 (fail closed), unchanged', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { d } = deps({ allowForPurchase: async () => { throw new Error('store down'); } });
    expect(await runSignup(good, 'ip', d)).toEqual({ status: 503, body: { error: 'temporarily-unavailable' } });
  });
});
