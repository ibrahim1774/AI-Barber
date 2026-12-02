// H100 / LAPSE_REREAD_STRIPE: the lapse cron re-reads Stripe for entitled web plans whose period end passed (renewal webhook missing)
// and moves the stored period end forward when Stripe says active/trialing. Fake Stripe and fake database only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ stripe: vi.fn(), sb: vi.fn(async (..._a: any[]): Promise<any> => []) }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({ stripeCall: st.stripe, sbRest: st.sb }));

import { rereadEndedPeriods, livePeriodRereadDeps, REREAD_MAX_STRIPE_CALLS, REREAD_CALL_TIMEOUT_MS, REREAD_PROVISIONAL_MS, REREAD_PROVISIONAL_SPAN_MS, type EndedRow, type PeriodRereadDeps } from '../../lib/webApp/periodReread.js';
import { synthPurchaseRow, type WebEntitlementRecord } from '../../lib/webApp/entitlementGate.js';
import { purchaseLive, entitlementActive, GRACE_MS } from '../../lib/ios/lapse.js';

const ENV = { STRIPE_WEBAPP_PRICE_BOOKINGS_MONTH: 'price_bm', STRIPE_WEBAPP_PRICE_BOOKINGS_YEAR: 'price_by', STRIPE_WEBAPP_PRICE_STORE_MONTH: 'price_sm', STRIPE_WEBAPP_PRICE_STORE_YEAR: 'price_sy' } as Record<string, string>;
const NOW = Date.parse('2026-12-02T12:00:00.000Z');
const H = 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();
const sec = (ms: number) => Math.floor(ms / 1000);

/** A Stripe subscription of ours (bookings monthly, test mode) with this status and period end. Its new period began
 *  30 minutes ago and its latest invoice (the renewal, expanded) is paid, unless `over` says otherwise. */
const sub = (id: string, status: string, endMs: number, over: any = {}) => ({
  id, object: 'subscription', status, livemode: false, customer: 'cus_1', cancel_at_period_end: false,
  metadata: { app: 'aibarber-app', user_id: 'u1', tier: 'bookings' },
  items: { data: [{ current_period_start: sec(NOW - H / 2), current_period_end: sec(endMs), price: { id: 'price_bm', recurring: { interval: 'month' } } }] },
  latest_invoice: { id: 'in_1', object: 'invoice', status: 'paid', created: sec(NOW - H / 2) },
  ...over,
});
/** The same subscription on another price (tier / interval), period start and end as given. */
const items = (price: string, startMs: number, endMs: number) => ({ data: [{ current_period_start: sec(startMs), current_period_end: sec(endMs), price: { id: price } }] });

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
    extend: vi.fn(async (id: string, endIso: string, plan?: { tier: string; billing_interval: string }) => {
      const r = stored.get(id);
      if (!r || !['active', 'trialing', 'past_due'].includes(r.status) || !(r.current_period_end < endIso)) return 0;
      r.current_period_end = endIso; if (plan) Object.assign(r, plan); return 1;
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
    expect(path).toContain('select=stripe_subscription_id,current_period_end,status,tier,billing_interval');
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

  it('extend with a plan change: the same guarded PATCH also writes tier and billing_interval (never status)', async () => {
    st.sb.mockResolvedValueOnce([{ stripe_subscription_id: 'sub_1' }]);
    expect(await livePeriodRereadDeps('test').extend('sub_1', '2027-01-02T12:00:00.000Z', { tier: 'bookings', billing_interval: 'month' })).toBe(1);
    const [path, init] = st.sb.mock.calls[0] as any[];
    expect(path).toContain(`current_period_end=lt.${encodeURIComponent('2027-01-02T12:00:00.000Z')}`);
    expect(path).toContain('status=in.(active,trialing,past_due)');
    expect(init.body).toEqual({ current_period_end: '2027-01-02T12:00:00.000Z', tier: 'bookings', billing_interval: 'month' });
  });

  it('subscription: a GET of the subscription; a hung Stripe call gives up after REREAD_CALL_TIMEOUT_MS', async () => {
    st.stripe.mockResolvedValueOnce({ id: 'sub_1' });
    expect(await livePeriodRereadDeps('test').subscription('sub_1')).toEqual({ id: 'sub_1' });
    expect(st.stripe).toHaveBeenCalledWith('subscriptions/sub_1?expand[0]=latest_invoice', null, 'GET');
    vi.useFakeTimers();
    st.stripe.mockReturnValueOnce(new Promise(() => {}));
    const p = livePeriodRereadDeps('test').subscription('sub_2');
    const caught = p.catch((e) => e);
    await vi.advanceTimersByTimeAsync(REREAD_CALL_TIMEOUT_MS + 1);
    expect(String((await caught)?.message)).toMatch(/timed out/);
  });
});

// ---- Review round 1 ----
const DAY = 24 * H;
const gateRecord = (r: { current_period_end: string; tier?: string; billing_interval?: string }): WebEntitlementRecord => ({
  stripe_subscription_id: 'sub_g', stripe_customer_id: 'cus_1', user_id: 'u1', site_slug: null, tier: (r.tier ?? 'bookings') as any, billing_interval: (r.billing_interval ?? 'month') as any,
  status: 'active', environment: 'test', current_period_end: r.current_period_end, cancel_at_period_end: false, updated_at: iso(NOW - 30 * DAY),
});

describe('round 1: an unpaid renewal never opens a full period', () => {
  /** A Store yearly subscription whose new period began at `startMs`, ending a year later, latest invoice as given. */
  const storeYear = (id: string, status: string, startMs: number, invoice: any) => sub(id, status, startMs + 365 * DAY, {
    metadata: { app: 'aibarber-app', user_id: 'u1', tier: 'store' }, items: items('price_sy', startMs, startMs + 365 * DAY), latest_invoice: invoice,
  });

  it('reviewer scenario: active with a new year but the renewal invoice is a draft, then the card fails and Stripe cancels: Stripe is asked again and the Store gate closes', async () => {
    let t = NOW;
    const oldEnd = NOW - 10 * 60 * 1000; // the stored end passed 10 minutes ago (the renewal rolled over then)
    const live: Record<string, any> = { sub_y: storeYear('sub_y', 'active', oldEnd, { id: 'in_2', object: 'invoice', status: 'draft', created: sec(oldEnd) }) };
    const d = fakeDeps([{ stripe_subscription_id: 'sub_y', current_period_end: iso(oldEnd), status: 'active', tier: 'store', billing_interval: 'year' }], live, { now: () => t });
    const r1 = await rereadEndedPeriods(d);
    expect(r1).toMatchObject({ checked: 1, extended: 0, provisional: 1 });
    const stored1 = Date.parse(d.stored.get('sub_y')!.current_period_end);
    expect(stored1).toBeLessThan(oldEnd + 365 * DAY); // never the full year
    expect(stored1).toBe(NOW + REREAD_PROVISIONAL_MS);
    expect(entitlementActive(synthPurchaseRow(gateRecord({ ...d.stored.get('sub_y')!, tier: 'store', billing_interval: 'year' }), null), 'store', t)).toBe(true); // a paying shop is not paused while Stripe collects

    // The charge fails and dunning cancels; no webhook stores any of it.
    live.sub_y = storeYear('sub_y', 'canceled', oldEnd, { id: 'in_2', object: 'invoice', status: 'uncollectible', created: sec(oldEnd) });
    for (const step of [H, REREAD_PROVISIONAL_MS + 10 * 60 * 1000, REREAD_PROVISIONAL_MS + GRACE_MS + 20 * 60 * 1000, 200 * DAY]) {
      t = NOW + step;
      await rereadEndedPeriods(d);
    }
    expect((d.subscription as any).mock.calls.length).toBeGreaterThanOrEqual(2); // asked again once the short extension passed
    expect(d.stored.get('sub_y')!.current_period_end).toBe(iso(NOW + REREAD_PROVISIONAL_MS));
    const rec = gateRecord({ ...d.stored.get('sub_y')!, tier: 'store', billing_interval: 'year' });
    expect(entitlementActive(synthPurchaseRow(rec, null), 'store', NOW + REREAD_PROVISIONAL_MS + GRACE_MS + 20 * 60 * 1000)).toBe(false);
    expect(entitlementActive(synthPurchaseRow(rec, null), 'store', NOW + 200 * DAY)).toBe(false);
  });

  it('active with an open (unpaid) invoice and the charge then fails (past_due): the short extension is not renewed', async () => {
    let t = NOW;
    const oldEnd = NOW - 10 * 60 * 1000;
    const live: Record<string, any> = { sub_o: storeYear('sub_o', 'active', oldEnd, { id: 'in_3', object: 'invoice', status: 'open', created: sec(oldEnd) }) };
    const d = fakeDeps([{ stripe_subscription_id: 'sub_o', current_period_end: iso(oldEnd), status: 'active', tier: 'store', billing_interval: 'year' }], live, { now: () => t });
    expect(await rereadEndedPeriods(d)).toMatchObject({ provisional: 1, extended: 0 });
    live.sub_o = storeYear('sub_o', 'past_due', oldEnd, { id: 'in_3', object: 'invoice', status: 'open', created: sec(oldEnd) });
    t = NOW + REREAD_PROVISIONAL_MS + 10 * 60 * 1000;
    expect(await rereadEndedPeriods(d)).toMatchObject({ checked: 1, notRenewed: 1, provisional: 0, extended: 0 });
    expect(d.stored.get('sub_o')!.current_period_end).toBe(iso(NOW + REREAD_PROVISIONAL_MS));
  });

  it('active and unpaid, then the renewal is paid: the next run moves the end to the full new period', async () => {
    let t = NOW;
    const oldEnd = NOW - 10 * 60 * 1000;
    const live: Record<string, any> = { sub_p: storeYear('sub_p', 'active', oldEnd, { id: 'in_4', object: 'invoice', status: 'draft', created: sec(oldEnd) }) };
    const d = fakeDeps([{ stripe_subscription_id: 'sub_p', current_period_end: iso(oldEnd), status: 'active', tier: 'store', billing_interval: 'year' }], live, { now: () => t });
    expect(await rereadEndedPeriods(d)).toMatchObject({ provisional: 1 });
    live.sub_p = storeYear('sub_p', 'active', oldEnd, { id: 'in_4', object: 'invoice', status: 'paid', created: sec(oldEnd) });
    t = NOW + REREAD_PROVISIONAL_MS + 10 * 60 * 1000;
    expect(await rereadEndedPeriods(d)).toMatchObject({ extended: 1, provisional: 0 });
    expect(d.stored.get('sub_p')!.current_period_end).toBe(iso(oldEnd + 365 * DAY));
  });

  it('the short extension is bounded: once the new period is older than REREAD_PROVISIONAL_SPAN_MS and still unpaid, nothing is written', async () => {
    const start = NOW - REREAD_PROVISIONAL_SPAN_MS - 60_000;
    const d = fakeDeps([{ stripe_subscription_id: 'sub_b', current_period_end: iso(NOW - H / 2), status: 'active', tier: 'store', billing_interval: 'year' }],
      { sub_b: storeYear('sub_b', 'active', start, { id: 'in_5', object: 'invoice', status: 'draft', created: sec(start) }) });
    expect(await rereadEndedPeriods(d)).toMatchObject({ checked: 1, notRenewed: 1, provisional: 0, extended: 0 });
    expect(d.extend).not.toHaveBeenCalled();
  });

  it('a short extension never goes past the new period end Stripe reports', async () => {
    const start = NOW - 10 * 60 * 1000; const end = NOW + H; // a period shorter than the short extension
    const d = fakeDeps([{ stripe_subscription_id: 'sub_c', current_period_end: iso(start), status: 'active' }],
      { sub_c: sub('sub_c', 'active', end, { items: items('price_bm', start, end), latest_invoice: { id: 'in_6', object: 'invoice', status: 'draft', created: sec(start) } }) });
    expect(await rereadEndedPeriods(d)).toMatchObject({ provisional: 1 });
    expect(d.extend).toHaveBeenCalledWith('sub_c', iso(end));
  });

  it.each([
    ['no latest invoice', null],
    ['the invoice id only (not expanded)', 'in_7'],
    ['an invoice that was voided', { id: 'in_7', object: 'invoice', status: 'void', created: sec(NOW - H / 2) }],
    ['a paid invoice from before the new period (not the renewal)', { id: 'in_7', object: 'invoice', status: 'paid', created: sec(NOW - 30 * DAY) }],
  ])('active with %s: not a paid renewal, no full period', async (_l, invoice) => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_n', current_period_end: iso(NOW - H / 2), status: 'active' }], { sub_n: sub('sub_n', 'active', NOW + 30 * DAY, { latest_invoice: invoice }) });
    const out = await rereadEndedPeriods(d);
    expect(out.extended).toBe(0);
    expect(d.stored.get('sub_n')!.current_period_end).not.toBe(iso(NOW + 30 * DAY));
  });

  it('period fields on the subscription itself (API 2024-06-20 shape, none on the item): paid gives the full end, a draft gives the short one', async () => {
    const start = NOW - 10 * 60 * 1000; const end = start + 30 * DAY;
    const topLevel = (status: string) => sub('sub_top', 'active', end, {
      current_period_start: sec(start), current_period_end: sec(end),
      items: { data: [{ price: { id: 'price_bm', recurring: { interval: 'month' } } }] },
      latest_invoice: { id: 'in_8', object: 'invoice', status, created: sec(start) },
    });
    const paid = fakeDeps([{ stripe_subscription_id: 'sub_top', current_period_end: iso(start), status: 'active' }], { sub_top: topLevel('paid') });
    expect(await rereadEndedPeriods(paid)).toMatchObject({ extended: 1 });
    expect(paid.stored.get('sub_top')!.current_period_end).toBe(iso(end));
    const draft = fakeDeps([{ stripe_subscription_id: 'sub_top', current_period_end: iso(start), status: 'active' }], { sub_top: topLevel('draft') });
    expect(await rereadEndedPeriods(draft)).toMatchObject({ provisional: 1 });
    expect(draft.stored.get('sub_top')!.current_period_end).toBe(iso(NOW + REREAD_PROVISIONAL_MS));
  });

  it('a short extension with a plan change writes the plan Stripe now bills too (the charge is still being collected)', async () => {
    const start = NOW - 10 * 60 * 1000;
    const d = fakeDeps([{ stripe_subscription_id: 'sub_pc', current_period_end: iso(start), status: 'active', tier: 'store', billing_interval: 'month' }],
      { sub_pc: sub('sub_pc', 'active', start + 30 * DAY, { items: items('price_bm', start, start + 30 * DAY), latest_invoice: { id: 'in_9', object: 'invoice', status: 'draft', created: sec(start) } }) });
    expect(await rereadEndedPeriods(d)).toMatchObject({ provisional: 1 });
    expect(d.extend).toHaveBeenCalledWith('sub_pc', iso(NOW + REREAD_PROVISIONAL_MS), { tier: 'bookings', billing_interval: 'month' });
  });

  it('trialing needs no paid invoice: the full trial end is written', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_t2', current_period_end: iso(NOW - H / 2), status: 'trialing' }], { sub_t2: sub('sub_t2', 'trialing', NOW + 7 * DAY, { latest_invoice: null }) });
    expect(await rereadEndedPeriods(d)).toMatchObject({ extended: 1 });
    expect(d.stored.get('sub_t2')!.current_period_end).toBe(iso(NOW + 7 * DAY));
  });
});

describe('round 1: a plan change Stripe made but the webhook never stored is written with the new end', () => {
  const paidOn = (id: string, price: string, endMs: number) => sub(id, 'active', endMs, { items: items(price, NOW - H / 2, endMs) });

  it('Store monthly downgraded to Bookings in Stripe: the row becomes Bookings, the Store gate closes and Bookings stays open', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_g', current_period_end: iso(NOW - 61 * 60 * 1000), status: 'active', tier: 'store', billing_interval: 'month' }],
      { sub_g: paidOn('sub_g', 'price_bm', NOW + 30 * DAY) });
    expect(await rereadEndedPeriods(d)).toMatchObject({ extended: 1 });
    expect(d.extend).toHaveBeenCalledWith('sub_g', iso(NOW + 30 * DAY), { tier: 'bookings', billing_interval: 'month' });
    const row = d.stored.get('sub_g')!;
    expect(row).toMatchObject({ tier: 'bookings', billing_interval: 'month', status: 'active' });
    const gate = synthPurchaseRow(gateRecord(row), null);
    expect(entitlementActive(gate, 'store', NOW)).toBe(false);
    expect(entitlementActive(gate, 'bookings', NOW)).toBe(true);
    expect(warn.mock.calls.flat().join(' ')).toMatch(/sub_g.*store.*bookings/);
  });

  it('Bookings monthly upgraded to Store yearly in Stripe: the row becomes Store yearly', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_u', current_period_end: iso(NOW - H / 2), status: 'active', tier: 'bookings', billing_interval: 'month' }],
      { sub_u: paidOn('sub_u', 'price_sy', NOW + 365 * DAY) });
    await rereadEndedPeriods(d);
    expect(d.extend).toHaveBeenCalledWith('sub_u', iso(NOW + 365 * DAY), { tier: 'store', billing_interval: 'year' });
    expect(entitlementActive(synthPurchaseRow(gateRecord(d.stored.get('sub_u')!), null), 'store', NOW)).toBe(true);
  });

  it('same tier, monthly to yearly: only the interval is different, both are written', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_i', current_period_end: iso(NOW - H / 2), status: 'active', tier: 'bookings', billing_interval: 'month' }],
      { sub_i: paidOn('sub_i', 'price_by', NOW + 365 * DAY) });
    await rereadEndedPeriods(d);
    expect(d.extend).toHaveBeenCalledWith('sub_i', iso(NOW + 365 * DAY), { tier: 'bookings', billing_interval: 'year' });
  });

  it('same tier and interval: the write is the end only (two arguments)', async () => {
    const d = fakeDeps([{ stripe_subscription_id: 'sub_s2', current_period_end: iso(NOW - H / 2), status: 'active', tier: 'bookings', billing_interval: 'month' }],
      { sub_s2: paidOn('sub_s2', 'price_bm', NOW + 30 * DAY) });
    await rereadEndedPeriods(d);
    expect((d.extend as any).mock.calls[0]).toEqual(['sub_s2', iso(NOW + 30 * DAY)]);
  });
});
