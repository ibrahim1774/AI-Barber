// H154 (BOOK_RESCHEDULE_OWN_SLOT=1): the reschedule screen asks /api/book/days and /api/book/slots with the booking's
// manage token, and the customer's own booking no longer hides the times around it (the reschedule itself already
// ignores it). A 60-minute cut at 2:00 with 30-minute steps can move to 1:30 or 2:30. Switch off, or no / a foreign /
// a finished booking's token: the public answer exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppointment, getDays, getSlots, postManage } from '../../lib/bookings/publicFlow.js';
import { world } from './fakeRepo.js';

const T14 = '2026-11-03T19:00:00.000Z'; // Tue 2:00 PM EST
const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' };

async function setup() {
  const w = world({ shop: { slot_step_min: 30 } });
  w.state.services[0].duration_min = 60;
  const r = await createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: T14, customer, pay: 'shop' }, w.deps);
  expect(r.status).toBe(201);
  const appt = w.state.appointments[0];
  const slots = async (token?: string) => {
    const s = await getSlots({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, date: '2026-11-03', ...(token !== undefined ? { token } : {}) }, w.deps);
    expect(s.status).toBe(200);
    return ((s.body as any).slots as { start: string }[]).map((x) => x.start);
  };
  return { w, appt, slots };
}

afterEach(() => vi.unstubAllEnvs());

describe('switch off: unchanged', () => {
  it('the own booking still hides 1:30 and 2:30, token or not', async () => {
    const { appt, slots } = await setup();
    const plain = await slots();
    expect(plain).not.toContain('2026-11-03T18:30:00.000Z');
    expect(plain).not.toContain('2026-11-03T19:30:00.000Z');
    expect(await slots(appt.manage_token)).toEqual(plain);
  });
});

describe('BOOK_RESCHEDULE_OWN_SLOT=1', () => {
  const on = () => vi.stubEnv('BOOK_RESCHEDULE_OWN_SLOT', '1');

  it('slots with the manage token offer 1:30 and 2:30, and the reschedule to 1:30 is accepted', async () => {
    on();
    const { w, appt, slots } = await setup();
    const plain = await slots();
    const mine = await slots(appt.manage_token);
    expect(plain).not.toContain('2026-11-03T18:30:00.000Z');
    expect(mine).toContain('2026-11-03T18:30:00.000Z');
    expect(mine).toContain('2026-11-03T19:30:00.000Z');
    expect(mine.length).toBeGreaterThan(plain.length);
    // Round 2: a real move, so the row must change (a no-op that answered 200 for every same-barber move would pass a
    // status-only check). The reminder was sent for the old time, so it is cleared; the shop is told once.
    w.state.appointments[0].reminder_sent_at = '2026-11-02T11:00:00.000Z';
    w.notified.length = 0;
    const r = await postManage({ token: appt.manage_token, action: 'reschedule', start: '2026-11-03T18:30:00.000Z', memberId: w.ids.mike }, w.deps);
    expect(r.status).toBe(200);
    expect((r.body as any).appointment).toMatchObject({ id: appt.id, start: '2026-11-03T18:30:00.000Z' });
    expect(w.state.appointments).toHaveLength(1);
    expect(w.state.appointments[0]).toMatchObject({
      start_at: '2026-11-03T18:30:00.000Z',
      end_at: '2026-11-03T19:30:00.000Z',
      member_id: w.ids.mike,
      reminder_sent_at: null,
    });
    expect(w.notified).toEqual([{ kind: 'booking_rescheduled', appointmentId: appt.id, by: 'customer' }]);
  });

  it("another customer's booking still blocks", async () => {
    on();
    const { w, slots } = await setup();
    await createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: '2026-11-03T21:00:00.000Z', customer: { ...customer, phone: '5550001111' }, pay: 'shop' }, w.deps);
    const mine = await slots(w.state.appointments[0].manage_token);
    expect(mine).not.toContain('2026-11-03T20:30:00.000Z'); // 3:30 overlaps the other customer's 4:00
    expect(mine).not.toContain('2026-11-03T21:00:00.000Z');
  });

  it('a cancelled booking, a booking of another shop, or a bad token change nothing (still 200)', async () => {
    on();
    const { w, appt, slots } = await setup();
    const plain = await slots();
    expect(await slots('not-a-token')).toEqual(plain);
    expect(await slots('x'.repeat(40))).toEqual(plain);
    w.state.appointments[0].shop_id = 'other-shop';
    expect(await slots(appt.manage_token)).toEqual(plain);
    w.state.appointments[0].shop_id = w.ids.shopId;
    w.state.appointments[0].status = 'done';
    expect(await slots(appt.manage_token)).toEqual(plain);
  });

  it('days: a day whose only opening is the own booking is offered with the token', async () => {
    on();
    const { w, appt } = await setup();
    // Mike works only Tue 2:00-3:00 PM: the own 60-minute booking fills it.
    w.state.availability = [{ member_id: w.ids.mike, weekday: 1, start_min: 840, end_min: 900, break_start_min: null, break_end_min: null }];
    const days = async (token?: string) =>
      ((await getDays({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, month: '2026-11', ...(token ? { token } : {}) }, w.deps)).body as any).days;
    expect(await days()).not.toHaveProperty('2026-11-03');
    expect(await days(appt.manage_token)).toHaveProperty('2026-11-03', true);
    vi.unstubAllEnvs();
    expect(await days(appt.manage_token)).not.toHaveProperty('2026-11-03');
  });
});

// Review round 1: the picker now offers the booking's own time. Picking it (same barber, same start) is no move: nothing is
// written, the reminder stays sent, nobody is told. Another barber at the same start is still a real move.
describe('a reschedule to the booking\'s own time', () => {
  const on = () => vi.stubEnv('BOOK_RESCHEDULE_OWN_SLOT', '1');
  const SENT = '2026-11-02T11:00:00.000Z';
  async function booked() {
    const s = await setup();
    s.w.state.appointments[0].reminder_sent_at = SENT;
    s.w.notified.length = 0;
    return s;
  }

  it('switch off: unchanged (written again, the reminder cleared, everyone told)', async () => {
    const { w, appt } = await booked();
    const r = await postManage({ token: appt.manage_token, action: 'reschedule', start: T14, memberId: w.ids.mike }, w.deps);
    expect(r.status).toBe(200);
    expect(w.state.appointments[0].reminder_sent_at).toBeNull();
    expect(w.notified).toEqual([{ kind: 'booking_rescheduled', appointmentId: appt.id, by: 'customer' }]);
  });

  it.each([
    ['the same barber', (w: Awaited<ReturnType<typeof setup>>['w']) => ({ memberId: w.ids.mike })],
    ['no barber named (defaults to the same one)', () => ({})],
    ['"any", when the own barber is the first free one', () => ({ memberId: 'any' })],
  ])('switch on, %s: 200 with the booking as it is, nothing written, nobody told', async (_n, member) => {
    on();
    const { w, appt } = await booked();
    const before = { ...w.state.appointments[0] };
    const r = await postManage({ token: appt.manage_token, action: 'reschedule', start: T14, ...member(w) }, w.deps);
    expect(r.status).toBe(200);
    expect((r.body as any).appointment).toMatchObject({ id: appt.id, start: T14, memberName: 'Mike' });
    expect(w.state.appointments[0]).toEqual(before);
    expect(w.notified).toEqual([]);
  });

  it('switch on, another barber at the same start: a real move, told as before', async () => {
    on();
    const { w, appt } = await booked();
    const r = await postManage({ token: appt.manage_token, action: 'reschedule', start: T14, memberId: w.ids.jay }, w.deps);
    expect(r.status).toBe(200);
    expect(w.state.appointments[0]).toMatchObject({ member_id: w.ids.jay, reminder_sent_at: null });
    expect(w.notified).toEqual([{ kind: 'booking_rescheduled', appointmentId: appt.id, by: 'customer' }]);
  });
});
