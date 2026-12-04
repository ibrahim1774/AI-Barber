// H53: the manage page told a customer "$X will be refunded to your card" from the GET it made before the cancel, so a
// cancel confirmed after the cutoff (the server kept the deposit) still promised a refund. The cancel answer now carries
// refundedCents (additive): what THIS cancel refunded, 0 when nothing was (kept, nothing paid, refund failed, already
// cancelled). The page shows that, and the appointment in the same answer (keptNote), never the earlier read.
// Review round 1: behind its own switch BOOK_CANCEL_ANSWER (off: the answers and the page as at b2692669).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppointment, getManage, postManage } from '../../lib/bookings/publicFlow.js';
import { cancelledMoneyNote, hasCancelAnswer, refundAfterCancel, rereadOnCancelOpen } from '../../src/book/logic';
import { world } from './fakeRepo.js';

const on = () => vi.stubEnv('BOOK_CANCEL_ANSWER', '1');
afterEach(() => vi.unstubAllEnvs());

const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' };

async function paidCard(status: 'paid' | 'deposit', cents: number) {
  const w = world({ shop: { stripe_account_id: 'acct_1', stripe_charges_enabled: true } });
  const r = await createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: '2026-11-03T15:00:00.000Z', customer, pay: 'card' }, w.deps);
  expect(r.status).toBe(201);
  Object.assign(w.state.appointments[0], { payment_status: status, amount_paid_cents: cents, stripe_payment_intent_id: 'pi_1' });
  return { w, token: w.state.appointments[0].manage_token };
}

describe('switch off: as at b2692669', () => {
  it('no refundedCents on any cancel answer, no cancelAnswer on the GET; the page keeps its earlier read', async () => {
    const { w, token } = await paidCard('deposit', 1000);
    w.setNow('2026-11-03T12:00:00Z');
    const before = (await getManage({ token }, w.deps)).body as any;
    expect(before).not.toHaveProperty('cancelAnswer');
    expect(rereadOnCancelOpen(before)).toBe(false);
    w.setNow('2026-11-03T14:00:00Z');
    const r = await postManage({ token, action: 'cancel' }, w.deps);
    expect(r.status).toBe(200);
    expect(Object.keys(r.body as object)).toEqual(['appointment']);
    expect(hasCancelAnswer(r.body)).toBe(false);
    expect(refundAfterCancel(r.body, before.refundCentsIfCancelled)).toBe(1000);
    const again = await postManage({ token, action: 'cancel' }, w.deps);
    expect(Object.keys(again.body as object)).toEqual(['appointment']);
  });
});

describe('BOOK_CANCEL_ANSWER=1: the GET says so', () => {
  it('cancelAnswer true, so the page reads again as the cancel step opens', async () => {
    on();
    const { w, token } = await paidCard('deposit', 1000);
    const g = (await getManage({ token }, w.deps)).body as any;
    expect(g.cancelAnswer).toBe(true);
    expect(rereadOnCancelOpen(g)).toBe(true);
  });
});

describe('POST /api/book/manage cancel: refundedCents (BOOK_CANCEL_ANSWER=1)', () => {
  beforeEach(on);
  it('stale read: the GET before the cutoff says 1000, the cancel after it refunds nothing and says why', async () => {
    const { w, token } = await paidCard('deposit', 1000);
    w.setNow('2026-11-03T12:00:00Z'); // 3 h before, cutoff 2 h
    const before = (await getManage({ token }, w.deps)).body as any;
    expect(before.refundCentsIfCancelled).toBe(1000);
    w.setNow('2026-11-03T14:00:00Z'); // the customer confirms 1 h before
    const r = await postManage({ token, action: 'cancel' }, w.deps);
    expect(r.status).toBe(200);
    expect((r.body as any).refundedCents).toBe(0);
    expect((r.body as any).appointment.keptNote).toMatch(/^Your \$10 deposit was kept/);
    expect(w.payments.refundAppointment).not.toHaveBeenCalled();
    // The page announces the server's 0, not the earlier 1000.
    expect(refundAfterCancel(r.body, before.refundCentsIfCancelled)).toBe(0);
  });

  it('in time: refundedCents is the refund made', async () => {
    const { w, token } = await paidCard('paid', 3000);
    const r = await postManage({ token, action: 'cancel' }, w.deps);
    expect((r.body as any).refundedCents).toBe(3000);
    expect((r.body as any).appointment).toMatchObject({ status: 'cancelled', amountRefundedCents: 3000 });
  });

  it('refund failed at Stripe: refundedCents 0 (no promise of money that did not move)', async () => {
    const { w, token } = await paidCard('paid', 3000);
    w.payments.refundAppointment.mockRejectedValueOnce(new Error('stripe down'));
    const r = await postManage({ token, action: 'cancel' }, w.deps);
    expect(r.status).toBe(200);
    expect((r.body as any).refundedCents).toBe(0);
  });

  it('already cancelled (a second tap): refundedCents 0, the first answer had the refund', async () => {
    const { w, token } = await paidCard('paid', 3000);
    expect(((await postManage({ token, action: 'cancel' }, w.deps)).body as any).refundedCents).toBe(3000);
    const again = await postManage({ token, action: 'cancel' }, w.deps);
    expect(again.status).toBe(200);
    expect((again.body as any).refundedCents).toBe(0);
    expect((again.body as any).appointment.amountRefundedCents).toBe(3000);
  });

  it('too late (after the start): still the plain 403', async () => {
    const { w, token } = await paidCard('deposit', 1000);
    w.setNow('2026-11-03T15:00:00Z');
    expect(await postManage({ token, action: 'cancel' }, w.deps)).toEqual({ status: 403, body: { error: 'too-late' } });
  });
});

// Review round 1: H53 must go live with (or after) H156's BOOK_REFUND_OWED. Alone, a cancel whose refund failed says
// nothing about the money; with both, the answer's appointment carries the "being processed" sentence.
describe('rollout: BOOK_CANCEL_ANSWER with and without BOOK_REFUND_OWED (refund failed at Stripe)', () => {
  async function failedCancel() {
    const { w, token } = await paidCard('paid', 3000);
    w.payments.refundAppointment.mockRejectedValueOnce(new Error('stripe down'));
    const r = await postManage({ token, action: 'cancel' }, w.deps);
    expect(r.status).toBe(200);
    return r.body as any;
  }
  // The banner: refund > 0 ? "$X will be refunded" : the note from the answer's appointment.
  const banner = (answer: any) => refundAfterCancel(answer, 3000) > 0 ? 'refund' : cancelledMoneyNote(answer.appointment);

  it('BOOK_CANCEL_ANSWER alone: no money line at all (why the two go on together)', async () => {
    on();
    expect(banner(await failedCancel())).toBeNull();
  });

  it('both on: the pending sentence', async () => {
    on();
    vi.stubEnv('BOOK_REFUND_OWED', '1');
    expect(banner(await failedCancel())).toBe('Your refund of $30 is being processed.');
  });
});

describe('page: refundAfterCancel', () => {
  it('uses the answer; an older server without the field keeps the earlier read', () => {
    expect(refundAfterCancel({ refundedCents: 0 }, 1000)).toBe(0);
    expect(refundAfterCancel({ refundedCents: 2500 }, 1000)).toBe(2500);
    expect(refundAfterCancel({ appointment: {} }, 1000)).toBe(1000);
    expect(refundAfterCancel(undefined, 1000)).toBe(1000);
    expect(refundAfterCancel({ refundedCents: -5 }, 1000)).toBe(1000);
    expect(refundAfterCancel({ refundedCents: 'x' }, 1000)).toBe(1000);
  });
});
