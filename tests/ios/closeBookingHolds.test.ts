// H112: a card booking whose Checkout the customer paid seconds before the account delete (the webhook has not recorded it yet).
// Switch DELETE_CLOSURE_V2 off: cancelled at once as an unpaid hold, exactly as before (the late payment then has no row to land on once the account is gone).
// Switch on: the closure asks Stripe first (closeCheckoutSession, as the order lane does); 'complete' holds the delete until the webhook records
// the payment, and the retry then refunds it through the normal cancel. A webhook that never comes is let go after 6 hours with the money recorded.
// bookingLane, closeShopForDeletion and cancelAppointment are the REAL code over an in-memory booking repo.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { closeShopForDeletion, bookingLane } from '../../lib/ios/closeShop.js';
import { cancellationEmail, notify, type NotifyContext } from '../../lib/bookings/notify.js';
import { closureEnv, owedFields, SIX_H } from './closureHarness.js';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const H = 3600_000;
const iso = (ms: number) => new Date(ms).toISOString();

function hold(id: string, over: Record<string, any> = {}) {
  return {
    id, shop_id: 'shop1', member_id: 'm1', service_id: null, start_at: iso(NOW + 48 * H), end_at: iso(NOW + 49 * H),
    service_name: 'Fade', price_cents: 3000, duration_min: 60, customer_name: 'Cust', customer_phone: null,
    customer_email: `${id}@example.test`, note: null, status: 'booked', cancelled_by: null, cancelled_at: null,
    reminder_sent_at: null, payment_status: 'awaiting', payment_method: 'card', amount_paid_cents: 0, amount_refunded_cents: 0,
    stripe_payment_intent_id: null, stripe_checkout_session_id: `cs_${id}`, manage_token: 'tok'.repeat(12), source: 'online',
    customer_says_paid_at: null, shop_rescheduled_at: null, refund_due_cents: 0, refund_stuck_at: null, ...over,
  } as any;
}

/** `paid`: what Stripe says the paid Checkout charged (the paidCheckout port); left out = a fake without that port. */
function world(rows: any[], session: 'expired' | 'complete' | 'unknown' = 'expired', paid?: { amountCents: number; paymentIntentId: string | null } | null) {
  const db = new Map<string, any>(rows.map((r) => [r.id, r]));
  const notified: any[] = [];
  const shop = { id: 'shop1', name: 'Fade Lab', cancel_cutoff_min: 0, stripe_account_id: 'acct', stripe_charges_enabled: true };
  const repo: any = {
    appointmentById: async (id: string) => (db.has(id) ? { ...db.get(id) } : null),
    shopById: async (id: string) => (id === 'shop1' ? shop : null),
    refundAttempts: async () => 0,
    logEvent: async () => {},
    updateAppointment: async (id: string, patch: any, expect?: any) => {
      const cur = db.get(id);
      if (!cur) return { ok: false, reason: 'stale' };
      if (typeof expect === 'string' && cur.status !== expect) return { ok: false, reason: 'stale' };
      if (expect && typeof expect === 'object') {
        if (expect.status && cur.status !== expect.status) return { ok: false, reason: 'stale' };
        if (expect.refundedLte != null && cur.amount_refunded_cents > expect.refundedLte) return { ok: false, reason: 'stale' };
      }
      const row = { ...cur, ...patch };
      db.set(id, row);
      return { ok: true, row: { ...row } };
    },
  };
  const payments: any = {
    expireCheckoutSession: vi.fn(async () => true),
    closeCheckoutSession: vi.fn(async () => session),
    refundAppointment: vi.fn(async (_s: any, _a: any, cents: number) => ({ refundedCents: cents })),
    ...(paid !== undefined ? { paidCheckout: vi.fn(async () => paid) } : {}),
  };
  const flow: any = { repo, payments, notify: async (e: any) => { notified.push(e); }, now: () => NOW, baseUrl: 'https://x.test' };
  const queries = {
    upcomingIds: async (shopId: string, nowIso: string, limit: number) =>
      [...db.values()].filter((r) => r.shop_id === shopId && r.status === 'booked' && r.start_at > nowIso).slice(0, limit).map((r) => r.id),
    recentCancelledIds: async (shopId: string, sinceIso: string, limit: number, offset = 0) =>
      [...db.values()].filter((r) => r.shop_id === shopId && r.status === 'cancelled' && r.cancelled_by === 'shop' && (r.cancelled_at ?? '') >= sinceIso && r.amount_paid_cents > 0)
        .slice(offset, offset + limit).map((r) => r.id),
    owingCardIds: async (shopId: string, limit: number) =>
      [...db.values()].filter((r) => r.shop_id === shopId && r.status === 'cancelled' && r.payment_method === 'card' && r.refund_due_cents > r.amount_refunded_cents).slice(0, limit).map((r) => r.id),
  };
  return { db, notified, payments, flow, queries };
}
const run = (x: ReturnType<typeof world>, e = closureEnv(NOW)) =>
  closeShopForDeletion('u1', { shopIdFor: async () => 'shop1', now: e.env.now, env: e.env, lanes: () => [bookingLane(x.flow, 'shop1', x.queries, e.env)] });
/** What the checkout.session.completed webhook writes for a live booking. */
const webhookLands = (x: ReturnType<typeof world>, id: string) =>
  Object.assign(x.db.get(id), { payment_status: 'paid', amount_paid_cents: 3000, stripe_payment_intent_id: `pi_${id}` });

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H112: DELETE_CLOSURE_V2 off: a paid-but-unrecorded hold is cancelled at once as unpaid, exactly as before', () => {
  it('Stripe is not asked first; the booking is cancelled with no refund', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const x = world([hold('h1')], 'complete');
    const r = await run(x);
    expect(r).toMatchObject({ ok: true, bookingsCancelled: 1, needsRefund: [] });
    expect(x.payments.closeCheckoutSession).not.toHaveBeenCalled();
    expect(x.payments.expireCheckoutSession).toHaveBeenCalledTimes(1);
    expect(x.db.get('h1').status).toBe('cancelled');
    expect(x.payments.refundAppointment).not.toHaveBeenCalled();
  });
});

describe('H112: DELETE_CLOSURE_V2=1, a card hold whose Checkout state decides', () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');

  it('complete: the delete waits (booking still booked, nobody emailed); once the webhook records the payment the retry refunds it in full and emails', async () => {
    on();
    const x = world([hold('h1')], 'complete');
    const e = closureEnv(NOW);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = await run(x, e);
    expect(a).toMatchObject({ ok: false, bookingsCancelled: 0 });
    expect(x.db.get('h1').status).toBe('booked');
    expect(x.notified).toEqual([]);
    expect(e.owed.size).toBe(0);
    webhookLands(x, 'h1');
    const b = await run(x, e);
    err.mockRestore();
    expect(b).toMatchObject({ ok: true, bookingsCancelled: 1, needsRefund: [] });
    expect(x.db.get('h1')).toMatchObject({ status: 'cancelled', amount_refunded_cents: 3000 });
    expect(x.payments.refundAppointment).toHaveBeenCalledTimes(1);
    expect(x.notified).toEqual([expect.objectContaining({ kind: 'booking_cancelled', appointmentId: 'h1', closed: true, refundedCents: 3000 })]);
  });

  it('complete and the webhook never comes: held for 6 hours, then cancelled, the customer emailed, the money recorded and flagged', async () => {
    on();
    const x = world([hold('h1')], 'complete');
    const e = closureEnv(NOW);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await run(x, e)).ok).toBe(false);
    e.clock.now += 5_000;
    expect((await run(x, e)).ok).toBe(false);
    expect(x.db.get('h1').status).toBe('booked');
    e.clock.now += SIX_H;
    const r = await run(x, e);
    err.mockRestore();
    expect(r).toMatchObject({ ok: true, bookingsCancelled: 1, needsRefund: ['booking:h1'] });
    expect(x.db.get('h1').status).toBe('cancelled');
    expect(x.notified).toEqual([expect.objectContaining({ kind: 'booking_cancelled', appointmentId: 'h1', closed: true })]);
    expect([...e.owed.values()].map(owedFields)).toEqual([{ stripe_account_id: 'acct', payment_intent_id: null, owed_cents: 3000, row_id: 'h1' }]);
    expect([...e.owed.values()][0].reason).toBe('paid-hold-unrecorded');
    expect(JSON.stringify([...e.owed.values()])).not.toContain('example.test');
  });

  it('complete, 6 hours, and the record cannot be saved: nothing is cancelled and the call stays retryable', async () => {
    on();
    const x = world([hold('h1')], 'complete');
    const e = closureEnv(NOW);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await run(x, e);
    e.clock.now += SIX_H + 1000;
    e.flags.failRecord = true;
    expect((await run(x, e)).ok).toBe(false);
    err.mockRestore();
    expect(x.db.get('h1').status).toBe('booked');
    expect(x.notified).toEqual([]);
  });

  it('expired or unknown: cancelled at once as an unpaid hold, as before', async () => {
    on();
    for (const s of ['expired', 'unknown'] as const) {
      const x = world([hold('h1')], s);
      const r = await run(x);
      expect(r, s).toMatchObject({ ok: true, bookingsCancelled: 1, needsRefund: [] });
      expect(x.payments.closeCheckoutSession, s).toHaveBeenCalledTimes(1);
      expect(x.db.get('h1').status, s).toBe('cancelled');
    }
  });

  it('only holds are checked: a paid card booking, a hold with no session and a pay-in-shop booking never ask Stripe for the session', async () => {
    on();
    const x = world([
      hold('paid', { payment_status: 'paid', amount_paid_cents: 3000, stripe_payment_intent_id: 'pi_paid' }),
      hold('nosession', { stripe_checkout_session_id: null }),
      hold('inshop', { payment_method: 'shop', payment_status: 'none', stripe_checkout_session_id: null }),
    ], 'complete');
    const r = await run(x);
    expect(r).toMatchObject({ ok: true, bookingsCancelled: 3 });
    expect(x.payments.closeCheckoutSession).not.toHaveBeenCalled();
  });
});

describe('H112 review round 1: the give-up after 6 hours tells the customer to contact the shop, and records what the Checkout charged', () => {
  const on = () => vi.stubEnv('DELETE_CLOSURE_V2', '1');
  /** Held, then 6 hours later let go. */
  async function giveUp(x: ReturnType<typeof world>) {
    const e = closureEnv(NOW);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await run(x, e)).ok).toBe(false);
    e.clock.now += SIX_H + 1000;
    const r = await run(x, e);
    err.mockRestore();
    return { r, e };
  }

  it('the closed-account cancel event says the refund is owed (refundOwed), so the email tells the customer to contact the shop', async () => {
    on();
    const x = world([hold('h1')], 'complete');
    const { r } = await giveUp(x);
    expect(r).toMatchObject({ ok: true, needsRefund: ['booking:h1'] });
    expect(x.notified).toEqual([{ kind: 'booking_cancelled', appointmentId: 'h1', by: 'shop', refundedCents: 0, closed: true, refundOwed: true }]);
  });

  it('owed_cents and the payment intent come from the paid Checkout (a deposit smaller than the price, a booking with no price)', async () => {
    on();
    let x = world([hold('h1')], 'complete', { amountCents: 1500, paymentIntentId: 'pi_dep' });
    let { e } = await giveUp(x);
    expect(x.payments.paidCheckout).toHaveBeenCalledWith(expect.objectContaining({ id: 'shop1' }), 'cs_h1');
    expect([...e.owed.values()].map(owedFields)).toEqual([{ stripe_account_id: 'acct', payment_intent_id: 'pi_dep', owed_cents: 1500, row_id: 'h1' }]);
    x = world([hold('h2', { price_cents: null })], 'complete', { amountCents: 1000, paymentIntentId: 'pi_np' });
    ({ e } = await giveUp(x));
    expect([...e.owed.values()].map(owedFields)).toEqual([{ stripe_account_id: 'acct', payment_intent_id: 'pi_np', owed_cents: 1000, row_id: 'h2' }]);
  });

  it('Stripe cannot say what was charged: the booking\'s price, as before', async () => {
    on();
    const x = world([hold('h1')], 'complete', null);
    const { e } = await giveUp(x);
    expect([...e.owed.values()].map(owedFields)).toEqual([{ stripe_account_id: 'acct', payment_intent_id: null, owed_cents: 3000, row_id: 'h1' }]);
  });

  it('the Checkout is asked only when letting go: never while the delete is still waiting for the webhook', async () => {
    on();
    const x = world([hold('h1')], 'complete', { amountCents: 1500, paymentIntentId: 'pi_dep' });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await run(x)).ok).toBe(false);
    err.mockRestore();
    expect(x.payments.paidCheckout).not.toHaveBeenCalled();
  });

  const ctx = (over: Record<string, unknown> = {}): NotifyContext => ({
    appt: { ...hold('h1'), status: 'cancelled', cancelled_by: 'shop', ...over },
    shop: { id: 'shop1', name: 'Fade Lab', slug: 'fade-lab', timezone: 'America/New_York', owner_id: 'o' } as any,
    memberName: 'Mike', memberUserId: null, ownerEmail: 'owner@example.test',
  } as any);

  it('golden: the closed-account email with the refund owed and nothing recorded as paid uses the existing contact sentence', () => {
    const m = cancellationEmail(ctx(), 'shop', 0, NOW, true, 0, true); // Release 2 merge: refundOwed is the 7th parameter (H156's pendingCents is the 6th)
    expect(m.text).toBe('Fade Lab has closed its account, so your appointment is cancelled. Sorry about that.\nContact Fade Lab to confirm your refund.\nFade, Thursday, December 3 at 7:00 AM.');
    expect(m.html).toContain('Contact Fade Lab to confirm your refund.');
    expect(m.text).not.toContain('\u2014');
    // Without the flag the email is exactly as before.
    expect(cancellationEmail(ctx(), 'shop', 0, NOW, true).text).toBe('Fade Lab has closed its account, so your appointment is cancelled. Sorry about that.\nFade, Thursday, December 3 at 7:00 AM.');
    // A refund that was sent still says so (the flag never adds a second money line).
    expect(cancellationEmail(ctx({ amount_paid_cents: 3000 }), 'shop', 3000, NOW, true, 0, true).text).not.toContain('Contact Fade Lab');
  });

  it('notify routes the flag to the customer email; without it the email is as before', async () => {
    const send = async (event: any) => {
      const sendEmail = vi.fn(async () => 'sent' as const);
      await notify(event, { loadContext: async () => ctx(), sendEmail, push: vi.fn(async () => ({})), now: () => NOW } as any);
      return (sendEmail.mock.calls[0] as any[])[0].text as string;
    };
    expect(await send({ kind: 'booking_cancelled', appointmentId: 'h1', by: 'shop', refundedCents: 0, closed: true, refundOwed: true })).toContain('Contact Fade Lab to confirm your refund.');
    expect(await send({ kind: 'booking_cancelled', appointmentId: 'h1', by: 'shop', refundedCents: 0, closed: true })).not.toContain('Contact Fade Lab');
  });
});
