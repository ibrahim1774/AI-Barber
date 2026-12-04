// H46 (BOOK_RESCHEDULE_OWN_SERVICE=1): the reschedule screen's days and times, asked with the booking's manage token, use
// the rule the reschedule itself uses (postManage): the booking's own service while it is active, bookable or not; a
// removed service lets any active barber take it; the length is the booking's own. Before, a service the barber removed
// or hid from booking answered 400 on /api/book/days, and the page showed "Couldn't load days. Retry" forever. A barber
// who can no longer take the booking (left, or no longer offers the service) is refused by the reschedule too, so the
// manage page no longer offers Reschedule and says to call the shop (rescheduleUnavailable).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createAppointment, getDays, getManage, getSlots, postManage } from '../../lib/bookings/publicFlow.js';
import { makeService, world } from './fakeRepo.js';

const T14 = '2026-11-03T19:00:00.000Z'; // Tue 2:00 PM EST
const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' };
const DATE = '2026-11-04';

async function setup() {
  const w = world();
  const r = await createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, start: T14, customer, pay: 'shop' }, w.deps);
  expect(r.status).toBe(201);
  const appt = w.state.appointments[0];
  const q = (over: Record<string, unknown> = {}) => ({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, token: appt.manage_token, ...over });
  const slots = (over: Record<string, unknown> = {}) => getSlots({ ...q(over), date: DATE }, w.deps);
  const days = (over: Record<string, unknown> = {}) => getDays({ ...q(over), month: '2026-11' }, w.deps);
  const manage = async () => (await getManage({ token: appt.manage_token }, w.deps)).body as any;
  return { w, appt, slots, days, manage };
}

type W = Awaited<ReturnType<typeof setup>>['w'];
const removed = (w: W) => { w.state.services[0].active = false; };
const hidden = (w: W) => { w.state.services[0].bookable = false; };
/** Mike now does only a beard trim (a link row for another active service). */
const noLongerOffered = (w: W) => {
  const beard = randomUUID();
  w.state.services.push(makeService({ id: beard, shop_id: w.ids.shopId, name: 'Beard', sort: 1 }));
  w.state.links.push({ service_id: beard, member_id: w.ids.mike, price_override_cents: null } as any);
};
const barberLeft = (w: W) => { w.state.members.find((m) => m.id === w.ids.mike)!.active = false; };

afterEach(() => vi.unstubAllEnvs());

describe('switch off: unchanged', () => {
  it.each([['removed', removed], ['hidden from booking', hidden]] as const)('service %s: days and slots answer 400 invalid serviceId, token or not', async (_n, change) => {
    const { w, slots, days, manage } = await setup();
    change(w);
    expect(await days()).toEqual({ status: 400, body: { error: 'invalid', field: 'serviceId' } });
    expect(await slots()).toEqual({ status: 400, body: { error: 'invalid', field: 'serviceId' } });
    const m = await manage();
    expect(m.canReschedule).toBe(true);
    expect(m).not.toHaveProperty('rescheduleUnavailable');
  });

  it('barber no longer offers it: canReschedule stays true and no new field', async () => {
    const { w, manage } = await setup();
    noLongerOffered(w);
    const m = await manage();
    expect(m.canReschedule).toBe(true);
    expect(m).not.toHaveProperty('rescheduleUnavailable');
  });
});

describe.each([['off', false], ['on', true]] as const)('BOOK_RESCHEDULE_OWN_SERVICE=1 (BOOK_RESCHEDULE_OWN_SLOT %s)', (_label, ownSlot) => {
  const on = () => {
    vi.stubEnv('BOOK_RESCHEDULE_OWN_SERVICE', '1');
    if (ownSlot) vi.stubEnv('BOOK_RESCHEDULE_OWN_SLOT', '1');
  };

  it.each([['removed', removed], ['hidden from booking', hidden]] as const)('service %s: days and slots answer, and every time offered is accepted by the reschedule', async (_n, change) => {
    on();
    const { w, appt, slots, days, manage } = await setup();
    change(w);
    const d = await days();
    expect(d.status).toBe(200);
    expect((d.body as any).days).toHaveProperty(DATE, true);
    const s = await slots();
    expect(s.status).toBe(200);
    const offered = (s.body as any).slots as { start: string; memberId: string }[];
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.every((x) => x.memberId === w.ids.mike)).toBe(true);
    for (const x of offered) {
      const r = await postManage({ token: appt.manage_token, action: 'reschedule', start: x.start, memberId: x.memberId }, w.deps);
      expect([x.start, r.status]).toEqual([x.start, 200]);
    }
    const m = await manage();
    expect(m.canReschedule).toBe(true);
    expect(m.rescheduleUnavailable).toBe(false);
  });

  // Review round 3: this path sets excludeId itself, so it must keep H154's gate. The booking's own time (and a day whose
  // only opening is that booking) is offered only when BOOK_RESCHEDULE_OWN_SLOT=1; turning on H46 alone must not turn on H154.
  it(`service removed: the booking's own time is ${ownSlot ? 'offered' : 'still busy'} (BOOK_RESCHEDULE_OWN_SLOT decides)`, async () => {
    on();
    const { w, appt, days } = await setup();
    removed(w);
    const s = await getSlots({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, token: appt.manage_token, date: '2026-11-03' }, w.deps);
    expect(s.status).toBe(200);
    const starts = ((s.body as any).slots as { start: string }[]).map((x) => x.start);
    expect(starts.length).toBeGreaterThan(0);
    if (ownSlot) expect(starts).toContain(T14);
    else expect(starts).not.toContain(T14);
    // Mike works only Tue 2:00-2:30 PM: the own 30-minute booking fills it.
    w.state.availability = [{ member_id: w.ids.mike, weekday: 1, start_min: 840, end_min: 870, break_start_min: null, break_end_min: null }];
    const d = await days();
    expect(d.status).toBe(200);
    if (ownSlot) expect((d.body as any).days).toHaveProperty('2026-11-03', true);
    else expect((d.body as any).days).not.toHaveProperty('2026-11-03');
  });

  it('the serviceId sent is not what decides: the booking\'s own service is used', async () => {
    on();
    const { w, slots } = await setup();
    removed(w);
    const s = await slots({ serviceId: randomUUID() });
    expect(s.status).toBe(200);
    expect((s.body as any).slots.length).toBeGreaterThan(0);
  });

  it('the length is the booking\'s own, not the service\'s current one', async () => {
    on();
    const { w, appt, slots } = await setup();
    // Mike works only Wed 9:00-9:30 now; the service has since become 60 minutes; the booking is 30.
    w.state.availability = w.state.availability.filter((a) => a.member_id !== w.ids.mike);
    w.state.availability.push({ member_id: w.ids.mike, weekday: 2, start_min: 540, end_min: 570, break_start_min: null, break_end_min: null });
    w.state.services[0].duration_min = 60;
    const offered = ((await slots()).body as any).slots as { start: string; memberId: string }[];
    expect(offered.map((x) => x.start)).toEqual(['2026-11-04T14:00:00.000Z']);
    const r = await postManage({ token: appt.manage_token, action: 'reschedule', start: offered[0].start, memberId: w.ids.mike }, w.deps);
    expect(r.status).toBe(200);
    // Without the token it is the public answer: the 60-minute service does not fit.
    expect(((await getSlots({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, date: DATE }, w.deps)).body as any).slots).toEqual([]);
  });

  it.each([['no longer offers the service', noLongerOffered], ['left the shop', barberLeft]] as const)('barber %s: no Reschedule on the manage page (the reschedule refuses it too)', async (_n, change) => {
    on();
    const { w, appt, days, manage } = await setup();
    change(w);
    const m = await manage();
    expect(m.canReschedule).toBe(false);
    expect(m.rescheduleUnavailable).toBe(true);
    expect(m.canCancel).toBe(true);
    expect(await days()).toEqual({ status: 400, body: { error: 'invalid', field: 'memberId' } });
    const r = await postManage({ token: appt.manage_token, action: 'reschedule', start: '2026-11-04T15:00:00.000Z' }, w.deps);
    expect(r).toEqual({ status: 400, body: { error: 'invalid', field: 'memberId' } });
  });

  it('too late to reschedule: rescheduleUnavailable stays false (the time rule says why)', async () => {
    on();
    const { w, manage } = await setup();
    noLongerOffered(w);
    w.setNow('2026-11-03T18:30:00Z'); // 30 min before, inside the 2 h cutoff
    const m = await manage();
    expect(m.canReschedule).toBe(false);
    expect(m.rescheduleUnavailable).toBe(false);
  });

  it('a bad, foreign or finished token gets the public answer', async () => {
    on();
    const { w, appt, slots } = await setup();
    removed(w);
    expect((await slots({ token: 'x'.repeat(40) })).status).toBe(400);
    w.state.appointments[0].shop_id = 'other-shop';
    expect((await slots()).status).toBe(400);
    w.state.appointments[0].shop_id = w.ids.shopId;
    w.state.appointments[0].status = 'done';
    expect((await slots({ token: appt.manage_token })).status).toBe(400);
  });

  it('bookings paused: 423 paused, as the public answer', async () => {
    on();
    const { w, slots } = await setup();
    w.state.shops[0].bookings_enabled = false;
    expect((await slots()).status).toBe((await getSlots({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: w.ids.mike, date: DATE }, w.deps)).status);
  });
});
