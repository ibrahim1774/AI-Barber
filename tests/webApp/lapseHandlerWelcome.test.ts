// H166 / WEB_WELCOME_RETRY in the /api/web-app/lapse cron: off = not loaded and no welcomeRetry key; on = runs in this key's mode.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../lib/webApp/lapse.js', () => ({
  sweepWebApp: vi.fn(async () => ({ checked: 0 })), liveWebSweepDeps: vi.fn(async () => ({})),
  sweepIosOverlap: vi.fn(async () => ({ checked: 0 })), liveIosOverlapDeps: vi.fn(() => ({})),
}));
vi.mock('../../lib/webApp/dunning.js', () => ({ sweepDunning: vi.fn(async () => ({ due: 0, sent: 0 })) }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ sweepDuplicates: vi.fn(async () => ({ found: 0 })) }));
vi.mock('../../lib/webApp/domainPlanEnd.js', () => ({ sweepDomainRenewal: vi.fn(async () => ({ checked: 0 })), livePlanEndDeps: vi.fn(async () => ({})) }));
vi.mock('../../lib/account/maintenance.js', () => ({ runAccountMaintenance: vi.fn(async () => ({ ran: false })) }));
const w = vi.hoisted(() => ({ run: vi.fn(async () => ({ due: 1, sent: 1, noAddress: 0, failed: 0 })), deps: vi.fn(async () => ({ live: true })) }));
vi.mock('../../lib/webApp/welcomeRetry.js', () => ({ retryWebWelcomes: w.run, liveWelcomeRetryDeps: w.deps }));

import handler, { WELCOME_RETRY_STEP_MS, WELCOME_RETRY_CUTOFF_MS, raceWelcomeRetry } from '../../api/web-app/lapse.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const call = async () => { const r = res(); await handler({ headers: { authorization: 'Bearer s3cret' } }, r); return r; };

beforeEach(() => {
  w.run.mockClear(); w.deps.mockClear();
  vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('CRON_SECRET', 's3cret');
  vi.stubEnv('WEB_WELCOME_RETRY', '');
});
afterEach(() => vi.unstubAllEnvs());

describe.each(['', 'alert', '1'])('/api/web-app/lapse and WEB_WELCOME_RETRY (ONE_SITE_GUARD=%s)', (guard) => {
  beforeEach(() => vi.stubEnv('ONE_SITE_GUARD', guard));
  it.each(['', '0', 'true'])('switch %j: not run, no welcomeRetry key', async (v) => {
    vi.stubEnv('WEB_WELCOME_RETRY', v);
    const r = await call();
    expect(r.code).toBe(200);
    expect(w.run).not.toHaveBeenCalled();
    expect('welcomeRetry' in r.body).toBe(false);
  });
  it('switch "1": runs once in this key\'s mode with a deadline; its summary is in the answer', async () => {
    vi.stubEnv('WEB_WELCOME_RETRY', '1');
    const before = Date.now();
    const r = await call();
    expect(r.code).toBe(200);
    expect(w.run).toHaveBeenCalledWith({ live: true }, 'test', expect.any(Number), { deadline: expect.any(Number) });
    const dl = (w.run.mock.calls[0] as any)[3].deadline;
    expect(dl).toBeGreaterThanOrEqual(before + WELCOME_RETRY_STEP_MS);
    expect(r.body.welcomeRetry).toEqual({ due: 1, sent: 1, noAddress: 0, failed: 0 });
  });
  it('switch "1", it throws: welcomeRetry null, still 200', async () => {
    vi.stubEnv('WEB_WELCOME_RETRY', '1');
    w.run.mockRejectedValueOnce(new Error('db'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await call();
    expect(r.code).toBe(200);
    expect(r.body.welcomeRetry).toBeNull();
    err.mockRestore();
  });
});

describe('merge fix (H166 x H99): a hung welcome send cannot hold the run', () => {
  it('the step is cut off a little past its deadline and answers timedOut; a finished step is passed through', async () => {
    expect(WELCOME_RETRY_CUTOFF_MS).toBeGreaterThan(WELCOME_RETRY_STEP_MS);
    vi.useFakeTimers();
    try {
      const hung = raceWelcomeRetry(new Promise<never>(() => {}));
      await vi.advanceTimersByTimeAsync(WELCOME_RETRY_CUTOFF_MS);
      await expect(hung).resolves.toEqual({ timedOut: true });
    } finally { vi.useRealTimers(); }
    await expect(raceWelcomeRetry(Promise.resolve({ due: 1, sent: 1 }))).resolves.toEqual({ due: 1, sent: 1 });
  });
  it('switch "1" with a send that never ends: the handler still answers, with welcomeRetry timedOut', async () => {
    vi.stubEnv('WEB_WELCOME_RETRY', '1');
    w.run.mockImplementationOnce(() => new Promise(() => {}) as any);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const p = call();
      await vi.advanceTimersByTimeAsync(WELCOME_RETRY_CUTOFF_MS);
      const r = await p;
      expect(r.code).toBe(200);
      expect(r.body.welcomeRetry).toEqual({ timedOut: true });
    } finally { vi.useRealTimers(); }
  });
});
