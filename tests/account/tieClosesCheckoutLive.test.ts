// H97 live wiring: liveTie (what every tie point calls) closes the stored web Checkout session through the real readers, with
// WEB_CHECKOUT_FIXES=1 only. The guard is left off here so the decision itself reads nothing (the decision paths at alert and 1 are
// covered with fakes in tieClosesCheckout.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const io = vi.hoisted(() => ({ sb: [] as string[], stripe: [] as { path: string; method: string }[], stored: 'cs_open' as string | null, env: 'Production' as string | null }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  sbRest: async (path: string) => {
    io.sb.push(path);
    if (path.startsWith('web_app_checkout_sessions')) return io.stored ? [{ stripe_session_id: io.stored }] : [];
    if (path.startsWith('ios_purchases')) return io.env ? [{ environment: io.env, expires_at: new Date(Date.now() + 86_400_000).toISOString(), revoked_at: null }] : [];
    return [];
  },
  stripeCall: async (path: string, _body: any, method = 'POST') => { io.stripe.push({ path, method }); return {}; },
}));

import { livePublishTie, liveTie } from '../../lib/account/mayTake.js';

beforeEach(() => {
  io.sb = []; io.stripe = []; io.stored = 'cs_open'; io.env = 'Production';
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x');
  vi.stubEnv('ONE_SITE_GUARD', '');
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('liveTie with WEB_CHECKOUT_FIXES', () => {
  it('on: the stored session of the live mode is expired at Stripe; the decision is allow', async () => {
    vi.stubEnv('WEB_CHECKOUT_FIXES', '1');
    expect(await liveTie('u1', 'otid1', 'shop/plan')).toEqual({ action: 'allow' });
    expect(io.sb.some((p) => p.startsWith('web_app_checkout_sessions?user_id=eq.u1&environment=eq.live'))).toBe(true);
    expect(io.sb.some((p) => p.startsWith('ios_purchases?original_transaction_id=eq.otid1&select=environment,expires_at,revoked_at'))).toBe(true);
    expect(io.stripe).toEqual([{ path: 'checkout/sessions/cs_open/expire', method: 'POST' }]);
  });

  it('on: a Sandbox purchase on the live deployment never touches the live session', async () => {
    vi.stubEnv('WEB_CHECKOUT_FIXES', '1');
    io.env = 'Sandbox';
    expect(await liveTie('u1', 'otid1', 'ios/publish')).toEqual({ action: 'allow' });
    expect(io.stripe).toEqual([]);
  });

  it('on: an account with no stored session (Apple only) makes no Stripe call', async () => {
    vi.stubEnv('WEB_CHECKOUT_FIXES', '1');
    io.stored = null;
    expect(await liveTie('u1', 'otid1', 'shop/setup')).toEqual({ action: 'allow' });
    expect(io.stripe).toEqual([]);
    expect(io.sb.some((p) => p.startsWith('ios_purchases'))).toBe(false);
  });

  it('on: POST /api/ios/publish\'s livePublishTie (H85) closes the stored session too; off: nothing read (Release 2 merge)', async () => {
    vi.stubEnv('WEB_CHECKOUT_FIXES', '1');
    expect(await livePublishTie('u1', 'otid1', 'ios/publish')).toEqual({ action: 'allow' });
    expect(io.stripe).toEqual([{ path: 'checkout/sessions/cs_open/expire', method: 'POST' }]);
    vi.stubEnv('WEB_CHECKOUT_FIXES', '');
    io.sb = []; io.stripe = [];
    expect(await livePublishTie('u1', 'otid1', 'ios/publish')).toEqual({ action: 'allow' });
    expect(io.sb).toEqual([]); expect(io.stripe).toEqual([]);
  });

  it('off (unset, or not "1"): nothing is read and nothing is expired', async () => {
    for (const v of ['', 'true', '0']) {
      vi.stubEnv('WEB_CHECKOUT_FIXES', v);
      io.sb = []; io.stripe = [];
      expect(await liveTie('u1', 'otid1', 'shop/plan')).toEqual({ action: 'allow' });
      expect(io.sb).toEqual([]); expect(io.stripe).toEqual([]);
    }
  });
});
