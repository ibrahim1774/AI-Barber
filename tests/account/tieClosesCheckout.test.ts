// H97 (2026-12-01 bug hunt): an open web Checkout page stayed payable after the same account tied an Apple purchase on the phone.
// WEB_CHECKOUT_FIXES=1: every tie point asks liveTie first; an 'allow' is the tie, and the account's stored Checkout session is expired.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeCheckoutOnTie, webCheckoutFixesOn, type TieCloseDeps } from '../../lib/webApp/checkoutFixes.js';
import { checkTie, closeCheckoutAfterTie, type MayTake, type TieDeps } from '../../lib/account/mayTake.js';
import type { GuardMode } from '../../lib/account/sites.js';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

const future = () => new Date(Date.now() + 30 * 86_400_000).toISOString();
const deps = (over: Partial<TieCloseDeps> & { stored?: string | null; env?: string | null; mode?: 'live' | 'test' | null; row?: any } = {}) => {
  const expire = vi.fn(async (_id: string) => {});
  const storedSession = vi.fn(async () => (over.stored === undefined ? 'cs_open' : over.stored));
  const purchase = vi.fn(async () => (over.row !== undefined ? over.row : { environment: over.env === undefined ? 'Production' : over.env, expires_at: future(), revoked_at: null }));
  const d: TieCloseDeps = { stripeMode: () => (over.mode === undefined ? 'live' : over.mode), storedSession, purchase, expire, ...over };
  return { d, expire, storedSession, purchase };
};

describe('closeCheckoutOnTie', () => {
  it('a Production purchase on a live deployment with a stored session: the session is expired', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const { d, expire } = deps();
    expect(await closeCheckoutOnTie('u1', 'otid1', d)).toBe('closed');
    expect(expire).toHaveBeenCalledWith('cs_open');
  });

  it('a Sandbox purchase on a test deployment: expired too', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const { d, expire } = deps({ mode: 'test', env: 'Sandbox' });
    expect(await closeCheckoutOnTie('u1', 'otid1', d)).toBe('closed');
    expect(expire).toHaveBeenCalledTimes(1);
  });

  it('a Sandbox purchase never closes a live page (and a Production one never a test page); an unknown environment closes nothing', async () => {
    for (const [mode, env] of [['live', 'Sandbox'], ['test', 'Production'], ['live', null]] as const) {
      const { d, expire } = deps({ mode, env });
      expect(await closeCheckoutOnTie('u1', 'otid1', d)).toBe('other-mode');
      expect(expire).not.toHaveBeenCalled();
    }
  });

  it('an Apple-only account (no stored session) never reaches Stripe and reads no purchase', async () => {
    const { d, expire, purchase } = deps({ stored: null });
    expect(await closeCheckoutOnTie('u1', 'otid1', d)).toBe('none');
    expect(expire).not.toHaveBeenCalled(); expect(purchase).not.toHaveBeenCalled();
  });

  it('no purchase row: nothing is closed', async () => {
    const { d, expire } = deps({ row: null });
    expect(await closeCheckoutOnTie('u1', 'otid1', d)).toBe('other-mode');
    expect(expire).not.toHaveBeenCalled();
  });

  it('an ended purchase (revoked, or expired past the 1-hour grace) closes nothing; one inside the grace still does', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    for (const row of [{ environment: 'Production', expires_at: future(), revoked_at: ago(1000) }, { environment: 'Production', expires_at: ago(2 * 3_600_000), revoked_at: null }]) {
      const { d, expire } = deps({ row });
      expect(await closeCheckoutOnTie('u1', 'otid1', d)).toBe('not-live');
      expect(expire).not.toHaveBeenCalled();
    }
    const inGrace = deps({ row: { environment: 'Production', expires_at: ago(10 * 60_000), revoked_at: null } });
    expect(await closeCheckoutOnTie('u1', 'otid1', inGrace.d)).toBe('closed');
  });

  it('no usable Stripe key: nothing is read', async () => {
    const { d, storedSession } = deps({ mode: null });
    expect(await closeCheckoutOnTie('u1', 'otid1', d)).toBe('none');
    expect(storedSession).not.toHaveBeenCalled();
  });

  it('Stripe refuses or a read fails: failed, never thrown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = deps({ expire: async () => { throw Object.assign(new Error('stripe 400'), { status: 400 }); } });
    expect(await closeCheckoutOnTie('u1', 'otid1', a.d)).toBe('failed');
    const b = deps({ purchase: async () => { throw new Error('supabase 500'); } });
    expect(await closeCheckoutOnTie('u1', 'otid1', b.d)).toBe('failed');
  });

  it('a Stripe call that hangs holds the tie point at most the cap', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers();
    const { d } = deps({ expire: () => new Promise<void>(() => {}) });
    const p = closeCheckoutOnTie('u1', 'otid1', d, 4_000);
    await vi.advanceTimersByTimeAsync(4_001);
    expect(await p).toBe('failed');
  });
});

describe('closeCheckoutAfterTie (liveTie wiring) at ONE_SITE_GUARD alert and 1', () => {
  const refused: MayTake = { may: false, reason: 'web-account', kind: 'web', slug: 'shop', environment: 'Production', planLive: true };
  const tieDeps = (mode: GuardMode, d: MayTake | Error): TieDeps => ({
    mode: () => mode,
    mayTake: async () => { if (d instanceof Error) throw d; return d; },
    report: async () => {},
  });
  const decide = (mode: GuardMode, d: MayTake | Error) => checkTie('u1', 'otid1', 'shop/plan', tieDeps(mode, d));

  for (const mode of ['alert', 'enforce'] as const) {
    it(`${mode === 'enforce' ? '1' : 'alert'}: an allowed tie closes the page; the decision is unchanged`, async () => {
      const close = vi.fn(async () => 'closed');
      const got = await closeCheckoutAfterTie(decide(mode, { may: true }), 'u1', 'otid1', close, () => true);
      expect(got).toEqual({ action: 'allow' });
      expect(close).toHaveBeenCalledWith('u1', 'otid1');
    });
  }

  it('alert: a refusal is recorded and the purchase is tied as before, so the page is closed', async () => {
    const close = vi.fn(async () => 'closed');
    expect(await closeCheckoutAfterTie(decide('alert', refused), 'u1', 'otid1', close, () => true)).toEqual({ action: 'allow' });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('1: a refusal ties nothing and closes nothing', async () => {
    const close = vi.fn(async () => 'closed');
    const got = await closeCheckoutAfterTie(decide('enforce', refused), 'u1', 'otid1', close, () => true);
    expect(got.action).toBe('refuse');
    expect(close).not.toHaveBeenCalled();
  });

  it('1: an unreadable account (unavailable) closes nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const close = vi.fn(async () => 'closed');
    expect(await closeCheckoutAfterTie(decide('enforce', new Error('supabase 500')), 'u1', 'otid1', close, () => true)).toEqual({ action: 'unavailable' });
    expect(close).not.toHaveBeenCalled();
  });

  it('switch off: never closes, the decision is exactly checkTie\'s', async () => {
    for (const mode of ['off', 'alert', 'enforce'] as const) {
      const close = vi.fn(async () => 'closed');
      expect(await closeCheckoutAfterTie(decide(mode, { may: true }), 'u1', 'otid1', close, () => false)).toEqual({ action: 'allow' });
      expect(close).not.toHaveBeenCalled();
    }
  });

  it('a close step that throws never changes the decision', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const got = await closeCheckoutAfterTie(decide('enforce', { may: true }), 'u1', 'otid1', async () => { throw new Error('boom'); }, () => true);
    expect(got).toEqual({ action: 'allow' });
  });

  it('the switch reads WEB_CHECKOUT_FIXES === "1" only', () => {
    expect(webCheckoutFixesOn({})).toBe(false);
    expect(webCheckoutFixesOn({ WEB_CHECKOUT_FIXES: 'true' })).toBe(false);
    expect(webCheckoutFixesOn({ WEB_CHECKOUT_FIXES: '1' })).toBe(true);
  });
});
