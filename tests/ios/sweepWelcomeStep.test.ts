// H65: api/ios/sweep.ts welcome retry step. Only with IOS_EMAIL_WELCOME=1 and IOS_WELCOME_RETRY=1; after the takedown sweep; bounded.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { retryIosWelcomes, liveIosEmailDeps, order } = vi.hoisted(() => ({ retryIosWelcomes: vi.fn(), liveIosEmailDeps: vi.fn(), order: [] as string[] }));
vi.mock('../../lib/deploySite.js', () => ({ deployRenderedSite: vi.fn() }));
vi.mock('../../lib/ios/appleVerify.js', async (orig) => ({ ...(await orig<object>()), lazyDefaultVerifier: () => vi.fn() }));
vi.mock('../../lib/ios/purchases.js', () => ({
  supabasePurchases: () => ({
    unpublishedBound: vi.fn(async () => []), markPublished: vi.fn(async () => {}),
    restoreCandidates: vi.fn(async () => []),
    takedownCandidates: async () => { order.push('takedown'); return []; },
    markTakenDown: vi.fn(), clearTakenDown: vi.fn(), upsertVerified: vi.fn(), markLapseChecked: vi.fn(async () => {}),
  }),
}));
vi.mock('../../lib/ios/emailFlows.js', () => ({
  sweepIosNotLive: vi.fn(async () => ({ sent: 0 })),
  retryIosWelcomes: (...a: unknown[]) => { order.push('welcome'); return retryIosWelcomes(...a); },
  liveIosEmailDeps: (...a: unknown[]) => liveIosEmailDeps(...a),
}));

import handler, { WELCOME_RETRY_STEP_MS } from '../../api/ios/sweep.js';

const mkRes = () => { const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() }; return res; };
const cron = { headers: { 'user-agent': 'vercel-cron/1.0' } };

beforeEach(() => {
  delete process.env.CRON_SECRET; order.length = 0;
  retryIosWelcomes.mockReset().mockResolvedValue({ sent: 1, skipped: 0, errors: 0 });
  liveIosEmailDeps.mockReset().mockReturnValue({ fake: true });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('api/ios/sweep welcome retry step', () => {
  it.each([
    [{}], [{ IOS_EMAIL_WELCOME: '1' }], [{ IOS_WELCOME_RETRY: '1' }], [{ IOS_EMAIL_WELCOME: '1', IOS_WELCOME_RETRY: 'true' }],
  ])('%j: never reached, no iosWelcome key', async (env) => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string);
    const res = mkRes();
    await handler(cron, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(retryIosWelcomes).not.toHaveBeenCalled();
    expect('iosWelcome' in res.json.mock.calls[0][0]).toBe(false);
  });
  it('both on: after the takedown sweep, with per-request timeouts and a deadline under the step cap; the answer carries iosWelcome', async () => {
    vi.stubEnv('IOS_EMAIL_WELCOME', '1'); vi.stubEnv('IOS_WELCOME_RETRY', '1');
    const res = mkRes();
    await handler(cron, res);
    expect(order).toEqual(['takedown', 'welcome']);
    expect(liveIosEmailDeps).toHaveBeenCalledWith(undefined, undefined, { requestTimeoutMs: 10_000 });
    expect(retryIosWelcomes).toHaveBeenCalledWith({ fake: true }, { deadlineMs: WELCOME_RETRY_STEP_MS - 5_000 });
    expect(res.json.mock.calls[0][0]).toEqual(expect.objectContaining({ ok: true, iosWelcome: { sent: 1, skipped: 0, errors: 0 } }));
  });
  it('a hung step is cut off at the cap; a throwing step cannot fail the response', async () => {
    vi.stubEnv('IOS_EMAIL_WELCOME', '1'); vi.stubEnv('IOS_WELCOME_RETRY', '1');
    retryIosWelcomes.mockReturnValueOnce(new Promise(() => {}));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const res = mkRes();
    const done = handler(cron, res);
    await vi.advanceTimersByTimeAsync(WELCOME_RETRY_STEP_MS + 500);
    await done;
    expect(res.json.mock.calls[0][0]).toEqual(expect.objectContaining({ ok: true, iosWelcome: { timedOut: true } }));
    vi.useRealTimers();
    retryIosWelcomes.mockRejectedValueOnce(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res2 = mkRes();
    await handler(cron, res2);
    expect(res2.status).toHaveBeenCalledWith(200);
    expect('iosWelcome' in res2.json.mock.calls[0][0]).toBe(false);
  });
});
