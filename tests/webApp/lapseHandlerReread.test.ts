// H100 / LAPSE_REREAD_STRIPE in the /api/web-app/lapse cron: off = not loaded and the answer is exactly as before;
// on = the re-read runs first, its summary is added as `periodReread`, and a failure never fails the sweep.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const order = vi.hoisted(() => [] as string[]);
const sweepWebApp = vi.hoisted(() => vi.fn(async () => { order.push('sweep'); return { checked: 0 }; }));
vi.mock('../../lib/webApp/lapse.js', () => ({
  sweepWebApp, liveWebSweepDeps: vi.fn(async () => ({})),
  sweepIosOverlap: vi.fn(async () => ({ checked: 0 })), liveIosOverlapDeps: vi.fn(() => ({})),
}));
vi.mock('../../lib/webApp/dunning.js', () => ({ sweepDunning: vi.fn(async () => ({ due: 0, sent: 0 })) }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ sweepDuplicates: vi.fn(async () => ({ found: 0, alerted: 0, refunded: 0, errors: 0 })) }));
vi.mock('../../lib/webApp/domainPlanEnd.js', () => ({ sweepDomainRenewal: vi.fn(async () => ({ checked: 0 })), livePlanEndDeps: vi.fn(async () => ({})) }));
vi.mock('../../lib/account/maintenance.js', () => ({ runAccountMaintenance: vi.fn(async () => ({ ran: false })) }));

const SUMMARY = { checked: 1, extended: 1, provisional: 0, notRenewed: 0, stripeUnavailable: 0, unchanged: 0, writeFailed: 0, deferred: 0 };
const reread = vi.hoisted(() => ({ run: vi.fn(), deps: vi.fn((mode: string) => ({ mode })) }));
vi.mock('../../lib/webApp/periodReread.js', () => ({ rereadEndedPeriods: reread.run, livePeriodRereadDeps: reread.deps }));

import handler from '../../api/web-app/lapse.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const call = async () => { const r = res(); await handler({ headers: { authorization: 'Bearer s3cret' } }, r); return r; };

beforeEach(() => {
  order.length = 0; sweepWebApp.mockClear(); reread.run.mockReset(); reread.deps.mockClear();
  reread.run.mockImplementation(async () => { order.push('reread'); return SUMMARY; });
  vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('CRON_SECRET', 's3cret');
  vi.stubEnv('LAPSE_REREAD_STRIPE', '');
});
afterEach(() => vi.unstubAllEnvs());

describe.each(['', 'alert', '1'])('/api/web-app/lapse and LAPSE_REREAD_STRIPE (ONE_SITE_GUARD=%s)', (guard) => {
  beforeEach(() => vi.stubEnv('ONE_SITE_GUARD', guard));

  it.each(['', '0', 'true', 'yes'])('switch %j (not "1"): the re-read never runs and the answer has no periodReread key', async (v) => {
    vi.stubEnv('LAPSE_REREAD_STRIPE', v);
    const r = await call();
    expect(r.code).toBe(200); expect(r.body.ok).toBe(true);
    expect(reread.run).not.toHaveBeenCalled(); expect(reread.deps).not.toHaveBeenCalled();
    expect('periodReread' in r.body).toBe(false);
    expect(sweepWebApp).toHaveBeenCalledTimes(1);
  });

  it('switch "1": the re-read runs once, BEFORE the site sweep, in this key\'s Stripe mode, and its summary is in the answer', async () => {
    vi.stubEnv('LAPSE_REREAD_STRIPE', '1');
    const r = await call();
    expect(r.code).toBe(200); expect(r.body.ok).toBe(true);
    expect(reread.deps).toHaveBeenCalledWith('test');
    expect(reread.run).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['reread', 'sweep']);
    expect(r.body.periodReread).toEqual(SUMMARY);
  });

  it('switch "1", the re-read throws: logged, periodReread null, the sweep still runs and answers 200', async () => {
    vi.stubEnv('LAPSE_REREAD_STRIPE', '1');
    reread.run.mockRejectedValueOnce(new Error('supabase 500'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await call();
    expect(r.code).toBe(200); expect(r.body.ok).toBe(true); expect(r.body.periodReread).toBeNull();
    expect(sweepWebApp).toHaveBeenCalledTimes(1);
    expect(err.mock.calls.flat().join(' ')).toMatch(/period reread.*supabase 500/);
    err.mockRestore();
  });

  it('switch "1" without a usable Stripe key: nothing is read, periodReread null', async () => {
    vi.stubEnv('LAPSE_REREAD_STRIPE', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', '');
    const r = await call();
    expect(r.code).toBe(200); expect(r.body.periodReread).toBeNull();
    expect(reread.run).not.toHaveBeenCalled();
  });

  it('switch "1" with WEB_APP_ENTITLEMENTS off: 200 skipped exactly as before, nothing runs', async () => {
    vi.stubEnv('LAPSE_REREAD_STRIPE', '1'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '');
    const r = await call();
    expect(r.body).toEqual({ skipped: true });
    expect(reread.run).not.toHaveBeenCalled();
  });
});
