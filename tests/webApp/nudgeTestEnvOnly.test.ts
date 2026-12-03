// H61: a staging (test Stripe key) run of the sign-up reminder sweep must not mail real production sign-ups.
// Staging and production share one Supabase project, so the shared auth user list and the environment-less web signal
// lookups made every production sign-up look like a staging web sign-up. NUDGE_TEST_ENV_ONLY=1: in test mode only a
// test-environment signal counts (drafts, customers, checkout sessions of environment test; the price-group row has no
// environment and is ignored). Live mode is unchanged with the switch on or off.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { liveSignupNudgeDeps } from '../../lib/webApp/signupNudges.js';

afterEach(() => { vi.unstubAllEnvs(); });

const OLD_QUERIES = [
  'web_app_price_groups?user_id=eq.u1&select=user_id&limit=1',
  'web_app_drafts?user_id=eq.u1&select=user_id&limit=1',
  'web_app_customers?user_id=eq.u1&select=user_id&limit=1',
  'web_app_checkout_sessions?user_id=eq.u1&select=user_id&limit=1',
];

/** A production sign-up seen from staging: a price-group row plus live-environment draft, customer and checkout rows. */
const productionOnly = () => vi.fn(async (p: string) => {
  if (p.startsWith('web_app_price_groups')) return [{ user_id: 'u1' }];
  if (/environment=eq\.test/.test(p)) return [];
  return [{ user_id: 'u1' }];
});

describe('H61 hasWebSignal in test mode (NUDGE_TEST_ENV_ONLY)', () => {
  it('switch on, test mode: a production-only sign-up has no web signal here (it is stopped as not_web, never mailed)', async () => {
    vi.stubEnv('NUDGE_TEST_ENV_ONLY', '1');
    const rest = productionOnly();
    expect(await liveSignupNudgeDeps('test', rest as any).hasWebSignal('u1')).toBe(false);
    expect(rest.mock.calls.map((c: any[]) => String(c[0]))).toEqual([
      'web_app_drafts?user_id=eq.u1&environment=eq.test&select=user_id&limit=1',
      'web_app_customers?user_id=eq.u1&environment=eq.test&select=user_id&limit=1',
      'web_app_checkout_sessions?user_id=eq.u1&environment=eq.test&select=user_id&limit=1',
    ]);
  });
  it('switch on, test mode: a staging sign-up with a test draft, customer or checkout session still has its signal', async () => {
    vi.stubEnv('NUDGE_TEST_ENV_ONLY', '1');
    for (const table of ['web_app_drafts', 'web_app_customers', 'web_app_checkout_sessions']) {
      const rest = vi.fn(async (p: string) => (p.startsWith(table) && p.includes('environment=eq.test') ? [{ user_id: 'u1' }] : []));
      expect(await liveSignupNudgeDeps('test', rest as any).hasWebSignal('u1')).toBe(true);
    }
  });
  it('switch on, test mode: a lookup error still throws (nothing sent, the row is not stopped)', async () => {
    vi.stubEnv('NUDGE_TEST_ENV_ONLY', '1');
    const rest = vi.fn(async () => { throw Object.assign(new Error('db'), { status: 500 }); });
    await expect(liveSignupNudgeDeps('test', rest as any).hasWebSignal('u1')).rejects.toThrow('db');
  });
  it('switch off (unset or not "1"), test mode: the same four queries as before, so a production sign-up still counts', async () => {
    for (const v of ['', '0', 'true']) {
      vi.stubEnv('NUDGE_TEST_ENV_ONLY', v);
      const rest = vi.fn(async () => []);
      expect(await liveSignupNudgeDeps('test', rest as any).hasWebSignal('u1')).toBe(false);
      expect(rest.mock.calls.map((c: any[]) => String(c[0]))).toEqual(OLD_QUERIES);
      expect(await liveSignupNudgeDeps('test', productionOnly() as any).hasWebSignal('u1')).toBe(true);
    }
  });
  it('live mode is unchanged with the switch on: the price-group row still counts and the queries are the old ones', async () => {
    vi.stubEnv('NUDGE_TEST_ENV_ONLY', '1');
    const rest = vi.fn(async () => []);
    expect(await liveSignupNudgeDeps('live', rest as any).hasWebSignal('u1')).toBe(false);
    expect(rest.mock.calls.map((c: any[]) => String(c[0]))).toEqual(OLD_QUERIES);
    const pg = vi.fn(async (p: string) => (p.startsWith('web_app_price_groups') ? [{ user_id: 'u1' }] : []));
    expect(await liveSignupNudgeDeps('live', pg as any).hasWebSignal('u1')).toBe(true);
  });
});
