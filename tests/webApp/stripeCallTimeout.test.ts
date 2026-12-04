// H95: stripeCall's opt-in timeout (only the delete path with APP_DELETE_STRIPE_ONCE=1 passes it). Without it, the fetch is exactly as before.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { stripeCall } from '../../lib/webApp/webAppServer.js';

const ok = () => ({ ok: true, status: 200, json: async () => ({ id: 'x' }) });

beforeEach(() => { vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('stripeCall timeoutMs', () => {
  it('no timeout asked: the fetch has no signal (as before)', async () => {
    const f = vi.fn(async (..._a: any[]) => ok());
    vi.stubGlobal('fetch', f);
    expect(await stripeCall('customers/cus_1', null, 'GET')).toEqual({ id: 'x' });
    expect('signal' in (f.mock.calls[0][1] as object)).toBe(false);
    await stripeCall('customers/cus_1', null, 'GET', { idempotencyKey: 'k' });
    expect('signal' in (f.mock.calls[1][1] as object)).toBe(false);
  });
  it('timeoutMs: the fetch gets an abort signal, and a Stripe that never answers rejects once it fires', async () => {
    const f = vi.fn((_u: string, init: any) => new Promise((_, rej) => { init.signal.addEventListener('abort', () => rej(init.signal.reason)); }));
    vi.stubGlobal('fetch', f);
    const t0 = Date.now();
    await expect(stripeCall('subscriptions/sub_1', null, 'DELETE', { timeoutMs: 50 })).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(Date.now() - t0).toBeLessThan(5000);
    expect(f.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
