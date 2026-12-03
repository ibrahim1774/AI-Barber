// H98: one lost cancellation webhook must not leave a web site live and publishable for a non-payer. LAPSE_REREAD_ENDED=1:
// the takedown pass re-reads Stripe for a still-"entitled" row whose period ended over an hour ago and, only when Stripe says
// the subscription is no longer entitled, stores Stripe's status; the site then goes through the usual Stripe-checked takedown.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sbRest = vi.hoisted(() => vi.fn(async (..._a: any[]): Promise<any> => []));
const stripeCall = vi.hoisted(() => vi.fn(async (..._a: any[]): Promise<any> => ({})));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({ ...(await orig<any>()), sbRest, stripeCall }));

import { sweepWebApp, type WebSweepDeps } from '../../lib/webApp/lapse.js';
import { makeEndedReread, liveEndedRereadDeps, ENDED_GRACE_MS, ENDED_MAX_STRIPE_CALLS, ENDED_CALL_TIMEOUT_MS, type EndedRereadDeps, type StaleEntitledRow } from '../../lib/webApp/endedReread.js';
import type { WebSiteRow } from '../../lib/webApp/publishFlow.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const site = (over: Partial<WebSiteRow> = {}): WebSiteRow => ({
  slug: 's1', stripe_subscription_id: 'sub_1', user_id: 'u1', environment: 'live',
  published_at: '2026-10-01T00:00:00Z', taken_down_at: null, removed_at: null, ...over,
});

function sweepFakes(o: { entitled?: boolean[]; fixed?: number | Error | 'absent'; status?: string } = {}) {
  const ent = [...(o.entitled ?? [true, false])];
  const deps: WebSweepDeps = {
    takedownCandidates: vi.fn(async () => [site()]),
    restoreCandidates: vi.fn(async () => []),
    iosOwnsSlug: vi.fn(async () => false),
    hasEntitledRow: vi.fn(async () => (ent.length > 1 ? ent.shift()! : ent[0])),
    subscriptionStatus: vi.fn(async () => o.status ?? 'canceled'),
    customerHasActive: vi.fn(async () => false),
    stampChecked: vi.fn(async () => {}),
    markTakenDown: vi.fn(async () => {}),
    clearTakenDown: vi.fn(async () => {}),
    deployOffline: vi.fn(async () => {}),
    publish: vi.fn(async (slug) => ({ ok: true, siteId: slug })),
    ...(o.fixed === 'absent' ? {} : { rereadEnded: vi.fn(async (_u: string): Promise<number> => { if (o.fixed instanceof Error) throw o.fixed; return (o.fixed as number | undefined) ?? 1; }) }),
    now: () => 0,
  };
  return deps;
}

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); sbRest.mockReset(); stripeCall.mockReset(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('H98 takedown pass with the ended re-read', () => {
  it('the stale row is corrected: the site goes on to the Stripe-checked takedown', async () => {
    const d = sweepFakes();
    const r = await sweepWebApp(d);
    expect(d.rereadEnded).toHaveBeenCalledWith('u1');
    expect(d.subscriptionStatus).toHaveBeenCalledWith('sub_1');
    expect(r.takenDown).toEqual(['s1']); expect(r.stillActive).toEqual([]);
    expect(r.endedReread).toEqual(['s1']);
  });
  it('Stripe still says entitled at the final check: the site stays up (the takedown keeps its own Stripe check)', async () => {
    const d = sweepFakes({ status: 'active' });
    const r = await sweepWebApp(d);
    expect(r.stillActive).toEqual(['s1']); expect(d.markTakenDown).not.toHaveBeenCalled();
  });
  it('nothing corrected: still active, no Stripe check, no takedown', async () => {
    const d = sweepFakes({ fixed: 0 });
    const r = await sweepWebApp(d);
    expect(r.stillActive).toEqual(['s1']); expect(d.subscriptionStatus).not.toHaveBeenCalled(); expect(d.markTakenDown).not.toHaveBeenCalled();
    expect(r.endedReread).toEqual([]);
  });
  it('the re-read throws: still active, nothing taken down', async () => {
    const d = sweepFakes({ fixed: new Error('db 500') });
    const r = await sweepWebApp(d);
    expect(r.stillActive).toEqual(['s1']); expect(r.takedownFailed).toEqual([]); expect(d.markTakenDown).not.toHaveBeenCalled();
  });
  it('a row corrected but the user is still entitled (another paid row, or Free): still active', async () => {
    const d = sweepFakes({ entitled: [true, true] });
    const r = await sweepWebApp(d);
    expect(r.stillActive).toEqual(['s1']); expect(d.subscriptionStatus).not.toHaveBeenCalled();
  });
  it('switch off (dep absent): exactly as before, no new summary key', async () => {
    const d = sweepFakes({ fixed: 'absent' });
    const r = await sweepWebApp(d);
    expect(r.stillActive).toEqual(['s1']); expect(d.subscriptionStatus).not.toHaveBeenCalled();
    expect('endedReread' in r).toBe(false);
    expect(d.hasEntitledRow).toHaveBeenCalledTimes(1);
  });
});

function rereadFakes(o: { rows?: StaleEntitledRow[]; sub?: any | Error; demoted?: number | Error } = {}) {
  const rows = o.rows ?? [{ stripe_subscription_id: 'sub_1', current_period_end: '2026-11-30T00:00:00+00:00', status: 'active' }];
  const deps: EndedRereadDeps = {
    mode: 'live',
    staleRows: vi.fn(async () => rows),
    subscription: vi.fn(async (id: string) => { if (o.sub instanceof Error) throw o.sub; return o.sub ?? { id, status: 'canceled', livemode: true, metadata: { app: 'aibarber-app' } }; }),
    demote: vi.fn(async () => { if (o.demoted instanceof Error) throw o.demoted; return o.demoted ?? 1; }),
    now: () => NOW,
  };
  return deps;
}

describe('H98 makeEndedReread', () => {
  it('Stripe says canceled: the stored status is set to canceled with the period end that was read (guard)', async () => {
    const d = rereadFakes();
    expect(await makeEndedReread(d)('u1')).toBe(1);
    expect(d.staleRows).toHaveBeenCalledWith('u1', new Date(NOW - ENDED_GRACE_MS).toISOString(), 5);
    expect(d.demote).toHaveBeenCalledWith('sub_1', '2026-11-30T00:00:00+00:00', 'canceled');
  });
  it.each(['unpaid', 'incomplete_expired', 'paused'])('Stripe says %s: stored as is', async (status) => {
    const d = rereadFakes({ sub: { id: 'sub_1', status, livemode: true, metadata: { app: 'aibarber-app' } } });
    expect(await makeEndedReread(d)('u1')).toBe(1);
    expect(d.demote).toHaveBeenCalledWith('sub_1', expect.any(String), status);
  });
  it.each([
    ['active (renewed: H100 extends it, never this)', { id: 'sub_1', status: 'active', livemode: true, metadata: { app: 'aibarber-app' } }],
    ['trialing', { id: 'sub_1', status: 'trialing', livemode: true, metadata: { app: 'aibarber-app' } }],
    ['past_due (retries still running)', { id: 'sub_1', status: 'past_due', livemode: true, metadata: { app: 'aibarber-app' } }],
    ['another subscription id', { id: 'sub_2', status: 'canceled', livemode: true, metadata: { app: 'aibarber-app' } }],
    ['another app tag', { id: 'sub_1', status: 'canceled', livemode: true, metadata: { app: 'other' } }],
    ['the other Stripe mode', { id: 'sub_1', status: 'canceled', livemode: false, metadata: { app: 'aibarber-app' } }],
    ['no status', { id: 'sub_1', livemode: true, metadata: { app: 'aibarber-app' } }],
  ])('Stripe says %s: nothing written', async (_l, sub) => {
    const d = rereadFakes({ sub });
    expect(await makeEndedReread(d)('u1')).toBe(0);
    expect(d.demote).not.toHaveBeenCalled();
  });
  it('a Stripe error, 404 or timeout: nothing written, no throw', async () => {
    const d = rereadFakes({ sub: Object.assign(new Error('stripe 404'), { status: 404 }) });
    expect(await makeEndedReread(d)('u1')).toBe(0);
    expect(d.demote).not.toHaveBeenCalled();
  });
  it('the guarded write changed nothing (a webhook got there first), or failed: 0, no throw', async () => {
    expect(await makeEndedReread(rereadFakes({ demoted: 0 }))('u1')).toBe(0);
    expect(await makeEndedReread(rereadFakes({ demoted: new Error('db') }))('u1')).toBe(0);
  });
  it('the row lookup failing throws (the sweep then keeps the site up)', async () => {
    const d = rereadFakes(); (d.staleRows as any).mockRejectedValueOnce(new Error('db 500'));
    await expect(makeEndedReread(d)('u1')).rejects.toThrow('db 500');
  });
  it('at most ENDED_MAX_STRIPE_CALLS Stripe calls per run, across users', async () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({ stripe_subscription_id: `sub_${i}`, current_period_end: '2026-11-30T00:00:00Z', status: 'active' }));
    const d = rereadFakes({ rows, sub: undefined });
    (d.subscription as any).mockImplementation(async (id: string) => ({ id, status: 'canceled', livemode: true, metadata: { app: 'aibarber-app' } }));
    const fix = makeEndedReread(d);
    for (let u = 0; u < 10; u++) await fix(`u${u}`);
    expect(d.subscription).toHaveBeenCalledTimes(ENDED_MAX_STRIPE_CALLS);
  });
});

describe('H98 live wiring', () => {
  it('liveWebSweepDeps carries rereadEnded only with LAPSE_REREAD_ENDED=1', async () => {
    const { liveWebSweepDeps } = await import('../../lib/webApp/lapse.js');
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    for (const v of ['', '0', 'true']) { vi.stubEnv('LAPSE_REREAD_ENDED', v); expect('rereadEnded' in (await liveWebSweepDeps())).toBe(false); }
    vi.stubEnv('LAPSE_REREAD_ENDED', '1');
    expect(typeof (await liveWebSweepDeps()).rereadEnded).toBe('function');
  });
  it('reads only entitled, non-free rows of this user and mode ended before the cut-off; the write is guarded on status and the period end read', async () => {
    sbRest.mockResolvedValueOnce([{ stripe_subscription_id: 'sub_1', current_period_end: '2026-11-30T00:00:00+00:00', status: 'active' }]);
    stripeCall.mockResolvedValueOnce({ id: 'sub_1', status: 'canceled', livemode: true, metadata: { app: 'aibarber-app' } });
    sbRest.mockResolvedValueOnce([{ stripe_subscription_id: 'sub_1' }]);
    expect(await makeEndedReread(liveEndedRereadDeps('live'))('u1')).toBe(1);
    const read = String(sbRest.mock.calls[0][0]);
    expect(read).toMatch(/^web_app_entitlements\?user_id=eq\.u1&environment=eq\.live&status=in\.\(active,trialing,past_due\)&stripe_subscription_id=not\.like\.free:\*&current_period_end=lt\./);
    expect(stripeCall).toHaveBeenCalledWith('subscriptions/sub_1', null, 'GET');
    const [path, init] = sbRest.mock.calls[1] as any[];
    expect(path).toBe('web_app_entitlements?stripe_subscription_id=eq.sub_1&environment=eq.live&status=in.(active,trialing,past_due)&current_period_end=eq.2026-11-30T00%3A00%3A00%2B00%3A00&select=stripe_subscription_id');
    expect(init.method).toBe('PATCH'); expect(Object.keys(init.body).sort()).toEqual(['status', 'updated_at']); expect(init.body.status).toBe('canceled');
  });
  it('a Stripe read that never answers is cut off at ENDED_CALL_TIMEOUT_MS: the re-read gives 0 and writes nothing', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(NOW);
      sbRest.mockResolvedValueOnce([{ stripe_subscription_id: 'sub_1', current_period_end: '2026-11-30T00:00:00+00:00', status: 'active' }]);
      stripeCall.mockReturnValueOnce(new Promise(() => {}));
      let settled = false; let result: number | undefined;
      void makeEndedReread(liveEndedRereadDeps('live'))('u1').then((n) => { settled = true; result = n; });
      await vi.advanceTimersByTimeAsync(0);
      expect(stripeCall).toHaveBeenCalledTimes(1);
      expect(stripeCall).toHaveBeenCalledWith('subscriptions/sub_1', null, 'GET');
      await vi.advanceTimersByTimeAsync(ENDED_CALL_TIMEOUT_MS - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
      expect(result).toBe(0);
      expect(sbRest).toHaveBeenCalledTimes(1);
      expect((console.warn as any).mock.calls.map((c: any[]) => c.map(String).join(' ')).join('\n')).toContain(`timed out after ${ENDED_CALL_TIMEOUT_MS} ms`);
    } finally {
      vi.useRealTimers();
    }
  });
});
