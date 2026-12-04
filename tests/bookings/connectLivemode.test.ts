// H157 (CONNECT_LIVEMODE_CHECK=1), the part that can be shown here: the Connect webhook never reads event.livemode, so
// an event from the other Stripe mode is acted on by this deployment, against the shared ab_shops / ab_appointments /
// ab_orders rows. Example: a test-mode account.application.deauthorized (the barber disconnects the app in test mode
// while trying staging) reaching the live-key deployment clears that shop's live Stripe connection, and a test-mode
// account.updated flips its card payments. With the switch on, an event whose livemode (a boolean) differs from the mode
// of STRIPE_CONNECT_SECRET_KEY is answered 'ignored:other-mode' and not acted on or recorded. Unknown key mode or no
// livemode on the event: handled as before. Switch off: as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleConnectEvent, type WebhookDeps } from '../../lib/bookings/payments.js';

afterEach(() => vi.unstubAllEnvs());
const on = () => vi.stubEnv('CONNECT_LIVEMODE_CHECK', '1');

function mkDeps() {
  const deps = {
    eventProcessed: vi.fn(async () => false),
    recordEvent: vi.fn(async () => {}),
    setChargesEnabledForAccount: vi.fn(async () => {}),
    disconnectAccount: vi.fn(async () => true),
    notify: vi.fn(async () => {}),
    now: () => Date.UTC(2026, 11, 2, 12),
  };
  return deps as unknown as WebhookDeps & typeof deps;
}
const deauth = (livemode?: boolean) => ({
  id: 'evt_d', type: 'account.application.deauthorized', account: 'acct_1', data: { object: { id: 'ca_1' } },
  ...(livemode === undefined ? {} : { livemode }),
});
const updated = (livemode: boolean) => ({
  id: 'evt_u', type: 'account.updated', account: 'acct_1', livemode, data: { object: { id: 'acct_1', charges_enabled: false } },
});

describe('switch off: unchanged (the gap)', () => {
  it('a test-mode deauthorize reaching the live-key deployment disconnects the shop', async () => {
    vi.stubEnv('CONNECT_LIVEMODE_CHECK', '');
    vi.stubEnv('STRIPE_CONNECT_SECRET_KEY', 'sk_live_x');
    const d = mkDeps();
    expect(await handleConnectEvent(deauth(false) as any, d)).toBe('account:deauthorized');
    expect(d.disconnectAccount).toHaveBeenCalledWith('acct_1', 'evt_d');
  });
});

describe('switch on', () => {
  it.each([
    ['sk_live_x', false],
    ['rk_live_x', false],
    ['sk_test_x', true],
  ] as const)('key %s, event livemode %s: ignored, nothing written, not recorded', async (key, livemode) => {
    on();
    vi.stubEnv('STRIPE_CONNECT_SECRET_KEY', key);
    const d = mkDeps();
    expect(await handleConnectEvent(deauth(livemode) as any, d)).toBe('ignored:other-mode');
    expect(await handleConnectEvent(updated(livemode) as any, d)).toBe('ignored:other-mode');
    expect(d.disconnectAccount).not.toHaveBeenCalled();
    expect(d.setChargesEnabledForAccount).not.toHaveBeenCalled();
    expect(d.recordEvent).not.toHaveBeenCalled();
  });

  it('an event in the key mode is handled as before', async () => {
    on();
    vi.stubEnv('STRIPE_CONNECT_SECRET_KEY', 'sk_live_x');
    const d = mkDeps();
    expect(await handleConnectEvent(deauth(true) as any, d)).toBe('account:deauthorized');
    expect(await handleConnectEvent(updated(true) as any, d)).toBe('account:disabled');
    expect(d.recordEvent).toHaveBeenCalledTimes(2);
  });

  it('no livemode on the event, or a key whose mode is unknown: handled as before', async () => {
    on();
    vi.stubEnv('STRIPE_CONNECT_SECRET_KEY', 'sk_live_x');
    expect(await handleConnectEvent(deauth() as any, mkDeps())).toBe('account:deauthorized');
    vi.stubEnv('STRIPE_CONNECT_SECRET_KEY', '');
    expect(await handleConnectEvent(deauth(false) as any, mkDeps())).toBe('account:deauthorized');
  });
});
