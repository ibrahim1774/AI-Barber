// H100 / LAPSE_REREAD_STRIPE: the lapse cron re-reads Stripe for entitled web plans whose period end passed (renewal webhook missing)
// and moves the stored period end forward when Stripe says active/trialing. Fake Stripe and fake database only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ stripe: vi.fn(), sb: vi.fn(async (..._a: any[]): Promise<any> => []) }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({ stripeCall: st.stripe, sbRest: st.sb }));

import { rereadEndedPeriods, livePeriodRereadDeps, REREAD_MAX_STRIPE_CALLS, REREAD_CALL_TIMEOUT_MS, type EndedRow, type PeriodRereadDeps } from '../../lib/webApp/periodReread.js';
import { synthPurchaseRow, type WebEntitlementRecord } from '../../lib/webApp/entitlementGate.js';
import { purchaseLive, entitlementActive } from '../../lib/ios/lapse.js';

const ENV = { STRIPE_WEBAPP_PRICE_BOOKINGS_MONTH: 'price_bm', STRIPE_WEBAPP_PRICE_STORE_YEAR: 'price_sy' } as Record<string, string>;
const NOW = Date.parse('2026-12-02T12:00:00.000Z');
const H = 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();
const sec = (ms: number) => Math.floor(ms / 1000);

/** A Stripe subscription of ours (bookings monthly, test mode) with this status and period end. */
const sub = (id: string, status: string, endMs: number, over: any = {}) => ({
  id, object: 'subscription', status, livemode: false, customer: 'cus_1', cancel_at_period_end: false,
  metadata: { app: 'aibarber-app', user_id: 'u1', tier: 'bookings' },
  items: { data: [{ current_period_end: sec(endMs), price: { id: 'price_bm', recurring: { interval: 'month' } } }] },
  ...over,
});

function fakeDeps(rows: EndedRow[], subs: Record<string, any>, over: Partial<PeriodRereadDeps> = {}) {
  const stored = new Map(rows.map((r) => [r.stripe_subscription_id, { ...r }]));
  const deps: PeriodRereadDeps & { stored: typeof stored } = {
    mode: 'test',
    stored,
    endedRows: vi.fn(async (since: string, before: string, limit: number) => [...stored.values()]
      .filter((r) => ['active', 'trialing', 'past_due'].includes(r.status) && r.current_period_end >= since && r.current_period_end < before)
      .sort((a, b) => b.current_period_end.localeCompare(a.current_period_end)).slice(0, limit)),
    subscription: vi.fn(async (id: string) => {
      const s = subs[id];
      if (s instanceof Error) throw s;
      if (!s) throw Object.assign(new Error('No such subscription'), { status: 404 });
      return s;
    }),
    extend: vi.fn(async (id: string, endIso: string) => {
      const r = stored.get(id);
      if (!r || !['active', 'trialing', 'past_due'].includes(r.status) || !(r.current_period_end < endIso)) return 0;
      r.current_period_end = endIso; return 1;
    }),
    env: ENV,
    now: () => NOW,
    ...over,
  };
  return deps;
}

let warn: ReturnType<typeof vi.spyOn>; let err: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); err = vi.spyOn(console, 'error').mockImplementation(() => {});
  st.stripe.mockReset(); st.sb.mockReset(); st.sb.mockResolvedValue([]);
});
afterEach(() => { warn.mockRestore(); err.mockRestore(); vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('rereadEndedPeriods', () => {
  it('renewed in Stripe but the webhook never came: the stored period end moves forward and the gate stays open', async () => {
    const oldEnd = NOW - 30 * 60 * 1000; // ended 30 minutes ago
    const newEnd = oldEnd + 30 * 24 * H;
    const d = fakeDeps([{ stripe_subscription_id: 'sub_1', current_period_end: iso(oldEnd), status: 'active' }], { sub_1: sub('sub_1', 'active', newEnd) });
    const out = await rereadEndedPeriods(d);
    expect(out).toMatchObject({ checked: 1, extended: 1, notRenewed: 0, stripeUnavailable: 0 });
    expect(d.extend).toHaveBeenCalledWith('sub_1', iso(newEnd));
    expect(d.stored.get('sub_1')!.current_period_end).toBe(iso(newEnd));
    expect(d.stored.get('sub_1')!.status).toBe('active');
    expect(warn.mock.calls.flat().join(' ')).toMatch(/sub_1.*moved forward/);
  });

  it('trialing in Stripe extends too', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_t', current_period_end: iso(NOW - H / 2), status: 'trialing' }], { sub_t: sub('sub_t', 'trialing', NOW + 7 * 24 * H) });
    expect((await rereadEndedPeriods(d)).extended).toBe(1);
  });

  it('a past_due row Stripe now says is active gets the new end, and its status is NOT written', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_p', current_period_end: iso(NOW - H / 2), status: 'past_due' }], { sub_p: sub('sub_p', 'active', NOW + 30 * 24 * H) });
    expect((await rereadEndedPeriods(d)).extended).toBe(1);
    expect(d.stored.get('sub_p')!.status).toBe('past_due');
    expect((d.extend as any).mock.calls[0]).toHaveLength(2); // (id, end): no status, nothing else
  });

  it.each([
    ['past_due (a failed renewal charge)', 'past_due'],
    ['canceled', 'canceled'],
    ['unpaid', 'unpaid'],
    ['incomplete_expired', 'incomplete_expired'],
  ])('Stripe says %s: nothing is written (the gate closes as before)', async (_l, status) => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_x', current_period_end: iso(NOW - H / 2), status: 'active' }], { sub_x: sub('sub_x', status, NOW + 30 * 24 * H) });
    const out = await rereadEndedPeriods(d);
    expect(out).toMatchObject({ checked: 1, extended: 0, notRenewed: 1 });
    expect(d.extend).not.toHaveBeenCalled();
  });

  it('active but Stripe has not moved the period yet (same or earlier end, or an end still in the past): nothing is written', async () => {
    const end = NOW - H / 2;
    for (const s of [sub('sub_s', 'active', end), sub('sub_s', 'active', end - 1000), sub('sub_s', 'active', NOW - 1000), sub('sub_s', 'active', NaN, { items: { data: [{ price: { id: 'price_bm' } }] } })]) {
      const d = fakeDeps([{ stripe_subscription_id: 'sub_s', current_period_end: iso(end), status: 'active' }], { sub_s: s });
      expect((await rereadEndedPeriods(d)).notRenewed).toBe(1);
      expect(d.extend).not.toHaveBeenCalled();
    }
  });

  it('not ours, another mode, an unknown price, or a different id: nothing is written', async () => {
    const end = NOW - H / 2; const later = NOW + 30 * 24 * H;
    for (const s of [
      sub('sub_o', 'active', later, { metadata: { app: 'something-else' } }),
      sub('sub_o', 'active', later, { livemode: true }),
      sub('sub_o', 'active', later, { items: { data: [{ current_period_end: sec(later), price: { id: 'price_unknown' } }] } }),
      sub('sub_other', 'active', later),
    ]) {
      const d = fakeDeps([{ stripe_subscription_id: 'sub_o', current_period_end: iso(end), status: 'active' }], { sub_o: s });
      expect((await rereadEndedPeriods(d)).notRenewed).toBe(1);
      expect(d.extend).not.toHaveBeenCalled();
    }
  });

  it('Stripe fails (error, 404): nothing is written, counted as stripeUnavailable, the next row still runs', async () => {
    const d = fakeDeps([
      { stripe_subscription_id: 'sub_e', current_period_end: iso(NOW - 10 * 60 * 1000), status: 'active' },
      { stripe_subscription_id: 'sub_404', current_period_end: iso(NOW - 20 * 60 * 1000), status: 'active' },
      { stripe_subscription_id: 'sub_ok', current_period_end: iso(NOW - 30 * 60 * 1000), status: 'active' },
    ], { sub_e: new Error('stripe 500'), sub_ok: sub('sub_ok', 'active', NOW + 30 * 24 * H) });
    const out = await rereadEndedPeriods(d);
    expect(out).toMatchObject({ checked: 3, stripeUnavailable: 2, extended: 1 });
    expect(d.extend).toHaveBeenCalledTimes(1);
  });

  it('the guarded write changed nothing (webhook got there first / row ended meanwhile): unchanged, no error', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_r', current_period_end: iso(NOW - H / 2), status: 'active' }], { sub_r: sub('sub_r', 'active', NOW + 30 * 24 * H) }, { extend: vi.fn(async () => 0) });
    expect(await rereadEndedPeriods(d)).toMatchObject({ extended: 0, unchanged: 1, writeFailed: 0 });
  });

  it('a failed write is logged and counted; the pass goes on', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_w', current_period_end: iso(NOW - H / 2), status: 'active' }], { sub_w: sub('sub_w', 'active', NOW + 30 * 24 * H) }, { extend: vi.fn(async () => { throw new Error('supabase 500'); }) });
    expect(await rereadEndedPeriods(d)).toMatchObject({ extended: 0, writeFailed: 1 });
    expect(err).toHaveBeenCalled();
  });

  it('periods that have not ended, and periods that ended more than 3 days ago, are not asked about', async () => {
    const d = fakeDeps([
      { stripe_subscription_id: 'sub_future', current_period_end: iso(NOW + H), status: 'active' },
      { stripe_subscription_id: 'sub_old', current_period_end: iso(NOW - 4 * 24 * H), status: 'active' },
      { stripe_subscription_id: 'sub_canceled', current_period_end: iso(NOW - H / 2), status: 'canceled' },
    ], {});
    expect((await rereadEndedPeriods(d)).checked).toBe(0);
    expect(d.subscription).not.toHaveBeenCalled();
  });

  it('bounded: never more than REREAD_MAX_STRIPE_CALLS Stripe calls in one run', async () => {
    const rows: EndedRow[] = Array.from({ length: REREAD_MAX_STRIPE_CALLS + 15 }, (_, i) => ({ stripe_subscription_id: `sub_${i}`, current_period_end: iso(NOW - (i + 1) * 60 * 1000), status: 'active' }));
    const d = fakeDeps(rows, {});
    await rereadEndedPeriods(d);
    expect(d.subscription).toHaveBeenCalledTimes(REREAD_MAX_STRIPE_CALLS);
    expect((d.endedRows as any).mock.calls[0][2]).toBe(REREAD_MAX_STRIPE_CALLS);
  });

  it('no starvation: more dead rows than the cap, ended earlier, never hide a renewal that just happened (newest-ended first)', async () => {
    const dead: EndedRow[] = Array.from({ length: REREAD_MAX_STRIPE_CALLS + 5 }, (_, i) => ({ stripe_subscription_id: `sub_dead${i}`, current_period_end: iso(NOW - 2 * H - i * 60 * 1000), status: 'active' }));
    const fresh = { stripe_subscription_id: 'sub_fresh', current_period_end: iso(NOW - 5 * 60 * 1000), status: 'active' };
    const subs: Record<string, any> = { sub_fresh: sub('sub_fresh', 'active', NOW + 30 * 24 * H) };
    for (const r of dead) subs[r.stripe_subscription_id] = sub(r.stripe_subscription_id, 'canceled', NOW + 30 * 24 * H);
    const d = fakeDeps([...dead, fresh], subs);
    for (let run = 0; run < 3; run++) await rereadEndedPeriods(d); // the dead rows stay candidates run after run
    expect(d.stored.get('sub_fresh')!.current_period_end).toBe(iso(NOW + 30 * 24 * H));
    expect((d.subscription as any).mock.calls[0][0]).toBe('sub_fresh');
  });

  it('deadline: rows not reached in time are deferred, not asked', async () => {
    let t = NOW;
    const d = fakeDeps([
      { stripe_subscription_id: 'sub_a', current_period_end: iso(NOW - 60_000), status: 'active' },
      { stripe_subscription_id: 'sub_b', current_period_end: iso(NOW - 120_000), status: 'active' },
    ], { sub_a: sub('sub_a', 'active', NOW + 30 * 24 * H), sub_b: sub('sub_b', 'active', NOW + 30 * 24 * H) }, {
      now: () => t,
      subscription: vi.fn(async (id: string) => { t += 61_000; return sub(id, 'active', NOW + 30 * 24 * H); }),
    });
    const out = await rereadEndedPeriods(d);
    expect(out).toMatchObject({ checked: 1, extended: 1, deferred: 1 });
    expect(d.subscription).toHaveBeenCalledTimes(1);
  });
});

describe('the gate before and after the re-read', () => {
  const record = (endMs: number): WebEntitlementRecord => ({
    stripe_subscription_id: 'sub_g', stripe_customer_id: 'cus_1', user_id: 'u1', site_slug: null, tier: 'bookings', billing_interval: 'month',
    status: 'active', environment: 'test', current_period_end: iso(endMs), cancel_at_period_end: false, updated_at: iso(endMs - 30 * 24 * H),
  });
  it('61 minutes after the stored end the Bookings gate is closed; after the re-read moved the end it is open again', async () => {
    const oldEnd = NOW - 61 * 60 * 1000; const newEnd = oldEnd + 30 * 24 * H;
    expect(purchaseLive(synthPurchaseRow(record(oldEnd), null), NOW)).toBe(false);
    expect(entitlementActive(synthPurchaseRow(record(oldEnd), null), 'bookings', NOW)).toBe(false);
    const d = fakeDeps([{ stripe_subscription_id: 'sub_g', current_period_end: iso(oldEnd), status: 'active' }], { sub_g: sub('sub_g', 'active', newEnd) });
    await rereadEndedPeriods(d);
    const after = record(Date.parse(d.stored.get('sub_g')!.current_period_end));
    expect(purchaseLive(synthPurchaseRow(after, null), NOW)).toBe(true);
    expect(entitlementActive(synthPurchaseRow(after, null), 'bookings', NOW)).toBe(true);
  });
});

describe('livePeriodRereadDeps (fake sbRest / stripeCall)', () => {
  it('endedRows: this mode, entitled, no free rows, period end in the window, newest-ended first, the limit', async () => {
    st.sb.mockResolvedValueOnce([{ stripe_subscription_id: 'sub_1', current_period_end: 'x', status: 'active' }]);
    const rows = await livePeriodRereadDeps('live').endedRows('2026-11-29T12:00:00.000Z', '2026-12-02T12:00:00.000Z', 20);
    expect(rows).toHaveLength(1);
    const path = String(st.sb.mock.calls[0][0]);
    expect(path).toMatch(/^web_app_entitlements\?/);
    expect(path).toContain('environment=eq.live');
    expect(path).toContain('status=in.(active,trialing,past_due)');
    expect(path).toContain('stripe_subscription_id=not.like.free:*');
    expect(path).toContain(`current_period_end=gte.${encodeURIComponent('2026-11-29T12:00:00.000Z')}`);
    expect(path).toContain(`current_period_end=lt.${encodeURIComponent('2026-12-02T12:00:00.000Z')}`);
    expect(path).toContain('order=current_period_end.desc');
    expect(path).toContain('limit=20');
    expect(st.sb.mock.calls[0][1]).toBeUndefined(); // a GET
  });

  it('extend: one guarded PATCH of current_period_end only (still entitled, same mode, stored end earlier); returns rows changed', async () => {
    st.sb.mockResolvedValueOnce([{ stripe_subscription_id: 'sub_1' }]);
    const n = await livePeriodRereadDeps('test').extend('sub_1', '2027-01-02T12:00:00.000Z');
    expect(n).toBe(1);
    const [path, init] = st.sb.mock.calls[0] as any[];
    expect(path).toContain('stripe_subscription_id=eq.sub_1');
    expect(path).toContain('environment=eq.test');
    expect(path).toContain('status=in.(active,trialing,past_due)');
    expect(path).toContain(`current_period_end=lt.${encodeURIComponent('2027-01-02T12:00:00.000Z')}`);
    expect(init.method).toBe('PATCH');
    expect(init.body).toEqual({ current_period_end: '2027-01-02T12:00:00.000Z' });
    expect(init.prefer).toBe('return=representation');
    st.sb.mockResolvedValueOnce([]);
    expect(await livePeriodRereadDeps('test').extend('sub_1', '2027-01-02T12:00:00.000Z')).toBe(0);
  });

  it('subscription: a GET of the subscription; a hung Stripe call gives up after REREAD_CALL_TIMEOUT_MS', async () => {
    st.stripe.mockResolvedValueOnce({ id: 'sub_1' });
    expect(await livePeriodRereadDeps('test').subscription('sub_1')).toEqual({ id: 'sub_1' });
    expect(st.stripe).toHaveBeenCalledWith('subscriptions/sub_1', null, 'GET');
    vi.useFakeTimers();
    st.stripe.mockReturnValueOnce(new Promise(() => {}));
    const p = livePeriodRereadDeps('test').subscription('sub_2');
    const caught = p.catch((e) => e);
    await vi.advanceTimersByTimeAsync(REREAD_CALL_TIMEOUT_MS + 1);
    expect(String((await caught)?.message)).toMatch(/timed out/);
  });
});
