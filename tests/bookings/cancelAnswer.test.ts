// H53: the manage page told a customer "$X will be refunded to your card" from the GET it made before the cancel, so a
// cancel confirmed after the cutoff (the server kept the deposit) still promised a refund. The cancel answer now carries
// refundedCents (additive): what THIS cancel refunded, 0 when nothing was (kept, nothing paid, refund failed, already
// cancelled). The page shows that, and the appointment in the same answer (keptNote), never the earlier read.
import { describe, expect, it } from 'vitest';
import { createAppointment, getManage, postManage } from '../../lib/bookings/publicFlow.js';
import { refundAfterCancel } from '../../src/book/logic';
import { world } from './fakeRepo.js';

const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' };

async function paidCard(status: 'paid' | 'deposit', cents: number) {
  const w = world({ shop: { stripe_account_id: 'acct_1', stripe_charges_enabled: true } });
  const r = await createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: '2026-11-03T15:00:00.000Z', customer, pay: 'card' }, w.deps);
  expect(r.status).toBe(201);
  Object.assign(w.state.appointments[0], { payment_status: status, amount_paid_cents: cents, stripe_payment_intent_id: 'pi_1' });
  return { w, token: w.state.appointments[0].manage_token };
}

describe('POST /api/book/manage cancel: refundedCents', () => {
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
