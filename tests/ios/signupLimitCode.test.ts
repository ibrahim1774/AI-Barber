// H32: the per-purchase account cap (3 accounts per purchase per 24 hours) answers a plain 429 `rate-limited`, so the app says "Wait a minute"
// for a 24-hour limit. With SIGNUP_LIMIT_CODE=1 the cap answers 429 { error: 'signup-limit' } (the code the app already maps to its
// "Too many accounts have been created with this purchase" text). The IP / email limiter keeps 429 `rate-limited`. Switch off: unchanged.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runSignup, signupLimitCodeOn, type SignupDeps } from '../../lib/ios/signup.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';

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

  it('on: a cap store failure still refuses with 503 (fail closed), unchanged', async () => {
    vi.stubEnv('SIGNUP_LIMIT_CODE', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { d } = deps({ allowForPurchase: async () => { throw new Error('store down'); } });
    expect(await runSignup(good, 'ip', d)).toEqual({ status: 503, body: { error: 'temporarily-unavailable' } });
  });
});
