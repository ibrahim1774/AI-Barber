// H99 (WEB_DOWNGRADE_STRIP_LINKS): the 10-minute lapse cron re-checks recently changed plans for Book / Shop links the plan no longer
// covers. Off: never loaded and no new key in the answer.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  sweepLinks: vi.fn(async (..._a: any[]): Promise<any> => ({ checked: 1, stripped: [], failed: [], lookupErrors: 0, deferred: 0 })),
  depsFor: vi.fn(async (m: string) => ({ mode: m })),
}));
vi.mock('../../lib/webApp/downgradeLinks.js', () => ({ sweepDowngradedLinks: h.sweepLinks, liveLinkStripDeps: h.depsFor }));
vi.mock('../../lib/webApp/lapse.js', () => ({
  sweepWebApp: vi.fn(async () => ({ checked: 0 })), liveWebSweepDeps: vi.fn(async () => ({})),
  sweepIosOverlap: vi.fn(async () => ({ checked: 0 })), liveIosOverlapDeps: vi.fn(() => ({})),
}));
vi.mock('../../lib/webApp/dunning.js', () => ({ sweepDunning: vi.fn(async () => ({ due: 0, sent: 0 })) }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ sweepDuplicates: vi.fn(async () => ({ found: 0 })) }));
vi.mock('../../lib/webApp/domainPlanEnd.js', () => ({ sweepDomainRenewal: vi.fn(async () => ({ checked: 0 })), livePlanEndDeps: vi.fn(async () => ({})) }));
vi.mock('../../lib/account/maintenance.js', () => ({ runAccountMaintenance: vi.fn(async () => null) }));

import handler from '../../api/web-app/lapse.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const call = async () => { const r = res(); await handler({ headers: { authorization: 'Bearer s3cret' } }, r); return r; };

beforeEach(() => {
  h.sweepLinks.mockClear(); h.depsFor.mockClear();
  vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('CRON_SECRET', 's3cret');
  vi.stubEnv('LAPSE_REREAD_STRIPE', '');
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('/api/web-app/lapse: link strip backstop', () => {
  it('off: not run, and the answer has no linkStrip key', async () => {
    vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '');
    const r = await call();
    expect(r.code).toBe(200);
    expect(h.sweepLinks).not.toHaveBeenCalled();
    expect('linkStrip' in r.body).toBe(false);
  });

  it('on: runs once in this Stripe mode and reports its summary', async () => {
    vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '1');
    const r = await call();
    expect(r.code).toBe(200);
    expect(h.depsFor).toHaveBeenCalledWith('live');
    expect(h.sweepLinks).toHaveBeenCalledTimes(1);
    expect(r.body.linkStrip).toEqual({ checked: 1, stripped: [], failed: [], lookupErrors: 0, deferred: 0 });
  });

  it('on: a failing backstop never fails the cron (200, linkStrip null)', async () => {
    vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '1');
    h.sweepLinks.mockRejectedValueOnce(new Error('db down'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await call();
    err.mockRestore();
    expect(r.code).toBe(200);
    expect(r.body.linkStrip).toBeNull();
  });

  it('on: a run that already took a minute skips it (a redeploy could outlast the function)', async () => {
    vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '1');
    const { sweepDunning } = await import('../../lib/webApp/dunning.js');
    const t0 = Date.now();
    const spy = vi.spyOn(Date, 'now');
    spy.mockReturnValue(t0);
    (sweepDunning as any).mockImplementationOnce(async () => { spy.mockReturnValue(t0 + 61_000); return { due: 0, sent: 0 }; });
    const r = await call();
    spy.mockRestore();
    expect(h.sweepLinks).not.toHaveBeenCalled();
    expect(r.body.linkStrip).toEqual({ skipped: 'late' });
  });
});
