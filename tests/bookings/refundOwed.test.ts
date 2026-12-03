// H156 (BOOK_REFUND_OWED=1): a cancel refund that fails is no longer silent. The cancel email says "Your refund of $X is
// being processed." (only while the sweep can still retry it: refund_due_cents recorded, a payment intent), the manage
// page gets refundPendingCents, the owner answers (ownerView) get refundPending / refundStuck as store orders already do,
// and when the sweep gives up after 23 hours the operator is alerted. Switch off: as at b2692669.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancelAppointment, manageView, ownerView, retryPendingRefunds } from '../../lib/bookings/core.js';
import { cancellationEmail, notify, type NotifyContext, type NotifyDeps } from '../../lib/bookings/notify.js';
import { createAppointment, getManage, postManage } from '../../lib/bookings/publicFlow.js';
import { cancelOwnerAppointment } from '../../lib/bookings/ownerFlow.js';
import { cancelledMoneyNote } from '../../src/book/logic';
import { baseCtx } from './flagOffCases.js';
import { world } from './fakeRepo.js';

const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' };
const AUTH = 'Bearer owner-jwt';
const on = () => vi.stubEnv('BOOK_REFUND_OWED', '1');
afterEach(() => vi.unstubAllEnvs());

async function paidCard(opts: { pi?: string | null } = {}) {
  const w = world({ shop: { stripe_account_id: 'acct_1', stripe_charges_enabled: true } });
  const r = await createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: '2026-11-03T15:00:00.000Z', customer, pay: 'card' }, w.deps);
  expect(r.status).toBe(201);
  Object.assign(w.state.appointments[0], { payment_status: 'paid', amount_paid_cents: 3000, stripe_payment_intent_id: opts.pi === undefined ? 'pi_1' : opts.pi });
  return { w, a: w.state.appointments[0] };
}
const cancelledEvent = (w: ReturnType<typeof world>) => w.notified.find((e) => e.kind === 'booking_cancelled') as any;

describe('switch off: unchanged', () => {
  it('failed refund: no pending field on the event, the views or the email', async () => {
    const { w, a } = await paidCard();
    w.payments.refundAppointment.mockRejectedValueOnce(new Error('stripe down'));
    const r = await cancelOwnerAppointment(AUTH, a.id, w.deps);
    expect(cancelledEvent(w)).toEqual({ kind: 'booking_cancelled', appointmentId: a.id, by: 'shop', refundedCents: 0 });
    expect((r.body as any).appointment).not.toHaveProperty('refundPending');
    expect((r.body as any).appointment).not.toHaveProperty('refundStuck');
    const g = (await getManage({ token: a.manage_token }, w.deps)).body as any;
    expect(g.appointment).not.toHaveProperty('refundPendingCents');
  });

  it('the stuck sweep alerts nobody', async () => {
    const { w, a } = await paidCard();
    w.payments.refundAppointment.mockRejectedValue(new Error('stripe down'));
    await postManage({ token: a.manage_token, action: 'cancel' }, w.deps);
    const alert = vi.fn(async () => {});
    w.setNow('2026-11-03T12:00:00Z');
    expect(await retryPendingRefunds({ ...w.deps, alert }, Date.parse('2026-11-03T12:00:00Z'))).toMatchObject({ stuck: 1 });
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('BOOK_REFUND_OWED=1', () => {
  it('shop cancel whose refund fails: the email is told the refund is being processed, the app sees refundPending', async () => {
    on();
    const { w, a } = await paidCard();
    w.payments.refundAppointment.mockRejectedValueOnce(new Error('stripe down'));
    const r = await cancelOwnerAppointment(AUTH, a.id, w.deps);
    expect(r.status).toBe(200);
    expect(cancelledEvent(w)).toEqual({ kind: 'booking_cancelled', appointmentId: a.id, by: 'shop', refundedCents: 0, refundPendingCents: 3000 });
    expect((r.body as any).appointment).toMatchObject({ status: 'cancelled', refundPending: true, refundStuck: false });
    const g = (await getManage({ token: a.manage_token }, w.deps)).body as any;
    expect(g.appointment.refundPendingCents).toBe(3000);
    expect(cancelledMoneyNote(g.appointment)).toBe('Your refund of $30 is being processed.');
  });

  it('customer cancel in time whose refund fails: same, and the cancel answer says 0 refunded', async () => {
    on();
    vi.stubEnv('BOOK_CANCEL_ANSWER', '1'); // refundedCents is H53's field (review round 1: behind its own switch)
    const { w, a } = await paidCard();
    w.payments.refundAppointment.mockRejectedValueOnce(new Error('stripe down'));
    const r = await postManage({ token: a.manage_token, action: 'cancel' }, w.deps);
    expect((r.body as any).refundedCents).toBe(0);
    expect((r.body as any).appointment.refundPendingCents).toBe(3000);
    expect(cancelledEvent(w).refundPendingCents).toBe(3000);
  });

  it('refund made: nothing pending anywhere', async () => {
    on();
    const { w, a } = await paidCard();
    const r = await cancelOwnerAppointment(AUTH, a.id, w.deps);
    expect(cancelledEvent(w)).toEqual({ kind: 'booking_cancelled', appointmentId: a.id, by: 'shop', refundedCents: 3000 });
    expect((r.body as any).appointment).toMatchObject({ refundPending: false, refundStuck: false });
    expect(((await getManage({ token: a.manage_token }, w.deps)).body as any).appointment.refundPendingCents).toBe(0);
  });

  it('no payment intent (the sweep cannot retry it): no promise in the email', async () => {
    on();
    const { w, a } = await paidCard({ pi: null });
    w.payments.refundAppointment.mockRejectedValueOnce(new Error('no intent'));
    const r = await cancelOwnerAppointment(AUTH, a.id, w.deps);
    expect(cancelledEvent(w)).not.toHaveProperty('refundPendingCents');
    expect(((await getManage({ token: a.manage_token }, w.deps)).body as any).appointment.refundPendingCents).toBe(0);
    expect((r.body as any).appointment.refundPending).toBe(true); // the barber still sees the money is owed
  });

  it('the refund due could not be recorded: no promise (nothing will retry it)', async () => {
    on();
    const { w, a } = await paidCard();
    w.payments.refundAppointment.mockRejectedValueOnce(new Error('stripe down'));
    const real = w.deps.repo.updateAppointment;
    w.deps.repo.updateAppointment = vi.fn(async (id, patch, g) => {
      if ('refund_due_cents' in (patch as any)) throw new Error('db down');
      return real(id, patch, g);
    }) as any;
    const out = await cancelAppointment(w.deps, w.state.shops[0], { ...a }, 'shop');
    expect(out.refundedCents).toBe(0);
    expect(cancelledEvent(w)).not.toHaveProperty('refundPendingCents');
  });

  it('a retry that fails again alerts nobody; the sweep gives up: refundStuck true and one operator alert', async () => {
    on();
    const { w, a } = await paidCard();
    w.payments.refundAppointment.mockRejectedValue(new Error('stripe down'));
    await postManage({ token: a.manage_token, action: 'cancel' }, w.deps);
    const alert = vi.fn(async (_s: string, _l: string[]) => {});
    w.setNow('2026-11-02T13:00:00Z');
    await retryPendingRefunds({ ...w.deps, alert }, Date.parse('2026-11-02T13:00:00Z'));
    expect(alert).not.toHaveBeenCalled();
    w.setNow('2026-11-03T12:00:00Z');
    expect(await retryPendingRefunds({ ...w.deps, alert }, Date.parse('2026-11-03T12:00:00Z'))).toMatchObject({ stuck: 1 });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe('Prime Barber: booking refund stuck');
    expect(alert.mock.calls[0][1].join('\n')).toContain(a.id);
    // A second run does not alert again (the row is marked).
    await retryPendingRefunds({ ...w.deps, alert }, Date.parse('2026-11-03T12:30:00Z'));
    expect(alert).toHaveBeenCalledTimes(1);
    const row = w.state.appointments[0];
    expect(ownerView(row, 'Mike')).toMatchObject({ refundPending: false, refundStuck: true });
    expect(manageView(row, 'Mike', w.state.shops[0]).refundPendingCents).toBe(0);
  });

  it('a failing alert never stops the sweep', async () => {
    on();
    const { w, a } = await paidCard();
    w.payments.refundAppointment.mockRejectedValue(new Error('stripe down'));
    await postManage({ token: a.manage_token, action: 'cancel' }, w.deps);
    const alert = vi.fn(async () => { throw new Error('smtp down'); });
    w.setNow('2026-11-03T12:00:00Z');
    expect(await retryPendingRefunds({ ...w.deps, alert }, Date.parse('2026-11-03T12:00:00Z'))).toMatchObject({ stuck: 1 });
  });
});

describe('cancel email wording', () => {
  it('pending: the plan\'s sentence; nothing pending: byte-identical to before', () => {
    const c = baseCtx({ status: 'cancelled', payment_status: 'paid', payment_method: 'card', amount_paid_cents: 3000 });
    const pending = cancellationEmail(c, 'shop', 0, 1, false, 3000);
    expect(pending.text.split('\n').slice(0, 2)).toEqual(['Fade Factory had to cancel your appointment. Sorry about that.', 'Your refund of $30 is being processed.']);
    expect(pending.html).toContain('Your refund of $30 is being processed.');
    expect(cancellationEmail(c, 'shop', 0, 1, false, 0)).toEqual(cancellationEmail(c, 'shop', 0, 1));
    expect(cancellationEmail(c, 'customer', 3000, 1, false, 0)).toEqual(cancellationEmail(c, 'customer', 3000, 1));
  });
});

describe('page: cancelledMoneyNote', () => {
  it('pending first; without the field (older server, switch off) as before', () => {
    expect(cancelledMoneyNote({ amountRefundedCents: 0, keptNote: null, refundPendingCents: 2250 })).toBe('Your refund of $22.50 is being processed.');
    expect(cancelledMoneyNote({ amountRefundedCents: 0, keptNote: null })).toBeNull();
    expect(cancelledMoneyNote({ amountRefundedCents: 3000, keptNote: null, refundPendingCents: 0 })).toBe('You were refunded $30.');
  });
});

// Review round 1: the event's refundPendingCents must reach the customer email through notify() itself (not only through a
// direct cancellationEmail call), and a closed business (delete-account) keeps "Contact ... to confirm your refund".
describe('notify(): the pending refund reaches the customer email', () => {
  const PAID = { status: 'cancelled', payment_status: 'paid', payment_method: 'card', amount_paid_cents: 3000 } as const;
  function mkDeps(c: NotifyContext) {
    return {
      loadContext: vi.fn(async () => c),
      sendEmail: vi.fn(async (_m: { to: string; subject: string; text: string; html: string }) => 'sent' as const),
      push: vi.fn(async () => ({})),
      emailOwner: vi.fn(async () => 'sent' as const),
      ownerHasWebPlan: vi.fn(async () => true),
      now: () => Date.UTC(2026, 9, 21, 12),
    } satisfies NotifyDeps;
  }
  const customerText = (d: ReturnType<typeof mkDeps>) => {
    const sent = d.sendEmail.mock.calls.map((c) => c[0]).filter((m) => m.to === 'sam@example.com');
    expect(sent).toHaveLength(1);
    return sent[0].text;
  };

  it('a shop cancel whose refund failed: the customer email says the refund is being processed', async () => {
    const d = mkDeps(baseCtx({ ...PAID, cancelled_by: 'shop' }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by: 'shop', refundedCents: 0, refundPendingCents: 3000 }, d);
    expect(customerText(d)).toContain('Your refund of $30 is being processed.');
  });

  it('a customer cancel whose refund failed: the same sentence', async () => {
    const d = mkDeps(baseCtx({ ...PAID, cancelled_by: 'customer' }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by: 'customer', refundedCents: 0, refundPendingCents: 3000 }, d);
    expect(customerText(d)).toContain('Your refund of $30 is being processed.');
  });

  it('a closed business (delete-account) with a refund still owed: "Contact ... to confirm your refund", no pending sentence', async () => {
    const d = mkDeps(baseCtx({ ...PAID, cancelled_by: 'shop' }));
    await notify({ kind: 'booking_cancelled', appointmentId: 'appt-1', by: 'shop', refundedCents: 0, refundPendingCents: 3000, closed: true }, d);
    const text = customerText(d);
    expect(text).toContain('Contact Fade Factory to confirm your refund.');
    expect(text).not.toContain('being processed');
  });
});
