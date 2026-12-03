// H153 (BOOK_CUSTOMER_LIMITS=1): one phone number or one email address can make at most CUSTOMER_BOOKING_LIMIT online
// bookings an hour, across every shop, so a single identity can no longer fill a calendar or send "You're booked" emails
// to one address over and over; a refused customer never uses up the shop's own hourly budget. Switch off: only the shop
// cap, exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { createAppointment } from '../../lib/bookings/publicFlow.js';
import { CUSTOMER_BOOKING_LIMIT, CUSTOMER_WINDOW_MS, SHOP_BOOKING_LIMIT, SHOP_WINDOW_MS, memoryStore, shopBookingLimiter, type RateLimitStore } from '../../lib/bookings/rateLimit.js';
import { world } from './fakeRepo.js';

const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'Sam@Example.com ' };
const at = (h: number, m = 0) => `2026-11-03T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`; // 14:00Z = 9:00 EST
const book = (w: ReturnType<typeof world>, over: Record<string, unknown> = {}) =>
  createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: 'any', start: at(15), customer, pay: 'shop', ...over }, w.deps);

afterEach(() => vi.unstubAllEnvs());

function counting() {
  const shop: string[] = [];
  const cust: [string, string][] = [];
  let custAllow = true;
  let shopAllow = true;
  return {
    shop, cust,
    set: (o: { cust?: boolean; shop?: boolean }) => { if (o.cust != null) custAllow = o.cust; if (o.shop != null) shopAllow = o.shop; },
    limits: {
      shopBooking: async (id: string) => { shop.push(id); return shopAllow; },
      customerBooking: async (phone: string, email: string) => { cust.push([phone, email]); return custAllow; },
    },
  };
}

const NOW = Date.parse('2026-11-02T12:00:00Z'); // world()'s clock
/** `n` bookings of this shop made `agoMs` before now (online and live unless `over` says otherwise), on Wednesday. */
function fill(w: ReturnType<typeof world>, n: number, agoMs = 10 * 60_000, over: Record<string, unknown> = {}) {
  for (let i = 0; i < n; i++) {
    const start = Date.parse('2026-11-04T14:00:00Z') + i * 60_000;
    w.state.appointments.push({
      id: randomUUID(), shop_id: w.ids.shopId, member_id: w.ids.mike, service_id: w.ids.cut,
      start_at: new Date(start).toISOString(), end_at: new Date(start + 60_000).toISOString(), service_name: 'Haircut',
      price_cents: 3000, duration_min: 30, customer_name: `Fake ${i}`, customer_phone: `555000${String(i).padStart(4, '0')}`,
      customer_email: `fake${i}@example.com`, note: null, payment_status: 'none', payment_method: 'shop', source: 'online',
      status: 'booked', cancelled_by: null, cancelled_at: null, reminder_sent_at: null, amount_paid_cents: 0,
      amount_refunded_cents: 0, stripe_payment_intent_id: null, stripe_checkout_session_id: null, manage_token: 't'.repeat(39) + (i % 10),
      customer_says_paid_at: null, shop_rescheduled_at: null, refund_due_cents: 0, refund_stuck_at: null,
      created_at: new Date(NOW - agoMs).toISOString(), updated_at: new Date(NOW - agoMs).toISOString(), ...over,
    } as any);
  }
}

describe('switch off: unchanged', () => {
  it('the customer limit is never asked; only the shop cap counts', async () => {
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ cust: false });
    expect((await book(w)).status).toBe(201);
    expect(c.cust).toEqual([]);
    expect(c.shop).toEqual([w.ids.shopId]);
  });
});

describe('BOOK_CUSTOMER_LIMITS=1', () => {
  const on = () => vi.stubEnv('BOOK_CUSTOMER_LIMITS', '1');

  it('asks with the normalized phone and the lowercased email, before the shop cap, only for bookable requests', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    expect((await book(w, { start: '2026-11-08T15:00:00.000Z' })).status).toBe(409); // closed day: not counted
    expect(c.cust).toEqual([]);
    expect((await book(w)).status).toBe(201);
    expect(c.cust).toEqual([['5551234567', 'sam@example.com']]);
    expect(c.shop).toEqual([w.ids.shopId]);
  });

  it('over the customer limit: 429 with a plain message, nothing inserted, nothing sent, the shop budget untouched', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ cust: false });
    const r = await book(w);
    expect(r.status).toBe(429);
    expect(r.body).toEqual({ error: 'rate-limited', message: 'Too many booking tries in the last hour. Please try again later.' });
    expect(r.headers).toEqual({ 'Retry-After': '3600' });
    expect(w.state.appointments).toHaveLength(0);
    expect(w.notified).toHaveLength(0);
    expect(c.shop).toEqual([]);
  });

  // Review round 1: a try that no free barber can take with this way to pay is refused before it counts.
  it('a try refused for the way to pay (card required) is not counted against the customer', async () => {
    on();
    const w = world({ shop: { stripe_account_id: 'acct_1', stripe_charges_enabled: true, require_card: true } });
    const c = counting();
    w.deps.limits = c.limits;
    for (let i = 0; i < CUSTOMER_BOOKING_LIMIT + 1; i++) {
      expect(await book(w)).toEqual({ status: 400, body: { error: 'card-required', field: 'pay' } });
    }
    expect(c.cust).toEqual([]);
    expect(c.shop).toHaveLength(CUSTOMER_BOOKING_LIMIT + 1); // the shop cap counts as before (unchanged)
  });

  it('the shop cap still applies after the customer check', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    fill(w, SHOP_BOOKING_LIMIT); // round 4: the counter's "over" stands only while the last hour's live bookings fill the shop
    const r = await book(w);
    expect(r.status).toBe(429);
    expect(r.body).toEqual({ error: 'rate-limited', message: expect.stringMatching(/try again in a few minutes/) });
    expect(c.cust).toHaveLength(1);
  });

  it('deps without customerBooking (older wiring) keep the shop cap only', async () => {
    on();
    const w = world();
    const shop: string[] = [];
    w.deps.limits = { shopBooking: async (id) => { shop.push(id); return true; } };
    expect((await book(w)).status).toBe(201);
    expect(shop).toEqual([w.ids.shopId]);
  });

  it('end to end with the real limiter: the next booking by the same phone (any email) or the same email (any phone) is refused', async () => {
    on();
    const w = world();
    w.deps.limits = shopBookingLimiter(memoryStore(), () => 0);
    w.state.shops[0].lead_days = 60;
    const times = [14, 15, 16, 17, 18, 19, 20, 21].flatMap((h) => [at(h), at(h, 30)]);
    for (let i = 0; i < CUSTOMER_BOOKING_LIMIT; i++) {
      expect((await book(w, { start: times[i], customer: { ...customer, email: i % 2 ? customer.email : `sam${i}@example.com` } })).status).toBe(201);
    }
    // same phone, fresh email
    expect((await book(w, { start: times[CUSTOMER_BOOKING_LIMIT], customer: { ...customer, email: 'fresh@example.com' } })).status).toBe(429);
    // fresh phone, an email already used CUSTOMER_BOOKING_LIMIT/2 times stays allowed; a fresh pair is allowed
    expect((await book(w, { start: times[CUSTOMER_BOOKING_LIMIT + 1], customer: { name: 'Al', phone: '5550009999', email: 'al@example.com' } })).status).toBe(201);
  });
});

describe('customerBooking limiter', () => {
  it('counts phone and email separately, hashed, per hour across shops; errors fail open', async () => {
    let now = 0;
    const keys: string[] = [];
    const mem = memoryStore();
    const spy: RateLimitStore = { hit: (k, l, wnd, n) => { keys.push(`${k}|${l}|${wnd}`); return mem.hit(k, l, wnd, n); } };
    const lim = shopBookingLimiter(spy, () => now);
    for (let i = 0; i < CUSTOMER_BOOKING_LIMIT; i++) expect(await lim.customerBooking('5551234567', `a${i}@x.co`)).toBe(true);
    expect(await lim.customerBooking('5551234567', 'new@x.co')).toBe(false); // phone over
    expect(await lim.customerBooking('5550000000', 'a0@x.co')).toBe(true); // that email has 1 hit
    for (let i = 0; i < CUSTOMER_BOOKING_LIMIT; i++) await lim.customerBooking(`55500000${10 + i}`, 'same@x.co');
    expect(await lim.customerBooking('5550000099', 'same@x.co')).toBe(false); // email over
    const sha = (s: string) => createHash('sha256').update(s).digest('hex');
    expect(keys).toContain(`book-phone:${sha('5551234567')}|${CUSTOMER_BOOKING_LIMIT}|${CUSTOMER_WINDOW_MS}`);
    expect(keys).toContain(`book-email:${sha('same@x.co')}|${CUSTOMER_BOOKING_LIMIT}|${CUSTOMER_WINDOW_MS}`);
    expect(keys.some((k) => k.includes('5551234567') && !k.startsWith('book-phone:'))).toBe(false);
    expect(keys.join(' ')).not.toMatch(/@/);
    now = CUSTOMER_WINDOW_MS;
    expect(await lim.customerBooking('5551234567', 'new@x.co')).toBe(true);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = shopBookingLimiter({ hit: async () => { throw new Error('db down'); } }, () => 0);
    expect(await broken.customerBooking('5551234567', 'a@x.co')).toBe(true);
    err.mockRestore();
  });
});

// Review round 4 (H153, BOOK_CUSTOMER_LIMITS=1): the shop's hourly counter counts every request that reached it in a clock
// hour, refused ones too. When it says over, the shop is let through while fewer than SHOP_BOOKING_LIMIT online bookings
// made in the last hour are still live (not cancelled), so a booking the owner cancelled, a card hold that lapsed and every
// refused try stop shutting real customers out until the next clock hour. Never more refusals than the counter alone.
describe('BOOK_CUSTOMER_LIMITS=1, round 4: the shop cap is decided by the bookings made and still live in the last hour', () => {
  const on = () => vi.stubEnv('BOOK_CUSTOMER_LIMITS', '1');
  const reads = (w: ReturnType<typeof world>) => {
    const calls: [string, string][] = [];
    const real = w.deps.repo.liveOnlineBookingsSince!.bind(w.deps.repo);
    w.deps.repo.liveOnlineBookingsSince = async (shopId, sinceIso) => { calls.push([shopId, sinceIso]); return real(shopId, sinceIso); };
    return calls;
  };

  it('counter over, fewer than SHOP_BOOKING_LIMIT live online bookings in the last hour: the booking goes ahead', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    fill(w, SHOP_BOOKING_LIMIT - 1);
    const calls = reads(w);
    expect((await book(w)).status).toBe(201);
    expect(calls).toEqual([[w.ids.shopId, new Date(NOW - SHOP_WINDOW_MS).toISOString()]]);
    expect(c.shop).toEqual([w.ids.shopId]);
  });

  it('counter over and SHOP_BOOKING_LIMIT live online bookings in the last hour: the 429 as before, nothing inserted', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    fill(w, SHOP_BOOKING_LIMIT);
    const r = await book(w);
    expect(r).toEqual({ status: 429, body: { error: 'rate-limited', message: 'This shop is getting a lot of bookings right now. Please try again in a few minutes.' }, headers: { 'Retry-After': '300' } });
    expect(w.state.appointments).toHaveLength(SHOP_BOOKING_LIMIT);
    expect(w.notified).toEqual([]);
  });

  it('not counted: cancelled bookings, walk-ins, another shop, and bookings made more than an hour ago', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    fill(w, SHOP_BOOKING_LIMIT, 10 * 60_000, { status: 'cancelled', cancelled_by: 'shop' });
    fill(w, SHOP_BOOKING_LIMIT, 10 * 60_000, { source: 'walk_in' });
    fill(w, SHOP_BOOKING_LIMIT, 10 * 60_000, { shop_id: randomUUID() });
    fill(w, SHOP_BOOKING_LIMIT, SHOP_WINDOW_MS + 1);
    fill(w, SHOP_BOOKING_LIMIT - 1, SHOP_WINDOW_MS); // exactly an hour ago: still counted
    expect((await book(w)).status).toBe(201);
    expect((await book(w, { start: at(15, 30) })).status).toBe(429); // now SHOP_BOOKING_LIMIT live in the window
  });

  it('counter under: the bookings are not read at all', async () => {
    on();
    const w = world();
    w.deps.limits = counting().limits;
    fill(w, SHOP_BOOKING_LIMIT);
    const calls = reads(w);
    expect((await book(w)).status).toBe(201);
    expect(calls).toEqual([]);
  });

  it('the read fails: the 429 is kept (logged)', async () => {
    on();
    const errLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    w.deps.repo.liveOnlineBookingsSince = async () => { throw new Error('db down'); };
    expect((await book(w)).status).toBe(429);
    expect(w.state.appointments).toHaveLength(0);
    expect(errLog).toHaveBeenCalled();
    errLog.mockRestore();
  });

  it('a repo without liveOnlineBookingsSince (older wiring) keeps the 429', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    delete (w.deps.repo as any).liveOnlineBookingsSince;
    expect((await book(w)).status).toBe(429);
  });

  it('switch off: the counter alone decides, and the bookings are never read', async () => {
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    const calls = reads(w);
    expect((await book(w)).status).toBe(429);
    expect(calls).toEqual([]);
  });

  it('the review flood, end to end with the real limiter: 40 bookings with a new phone and email each fill the shop; once the owner cancels them a real customer books in the same clock hour (switch off: still refused)', async () => {
    const run = async () => {
      const w = world();
      w.deps.limits = shopBookingLimiter(memoryStore(), () => 0);
      const times = [3, 4].flatMap((d) => [14, 15, 16, 17, 18, 19, 20, 21, 22].flatMap((h) => [0, 30].map((m) =>
        `2026-11-0${d}T${h}:${m === 0 ? '00' : '30'}:00.000Z`)));
      for (let i = 0; i < SHOP_BOOKING_LIMIT; i++) {
        const r = await book(w, { start: times[Math.floor(i / 2)], customer: { name: `Bot ${i}`, phone: `555100${String(i).padStart(4, '0')}`, email: `bot${i}@example.com` } });
        expect(r.status).toBe(201);
      }
      const real = { start: times[30], customer: { name: 'Real Person', phone: '5552223333', email: 'real@example.com' } };
      expect((await book(w, real)).status).toBe(429);
      for (const a of w.state.appointments) Object.assign(a, { status: 'cancelled', cancelled_by: 'shop' });
      return (await book(w, real)).status;
    };
    expect(await run()).toBe(429); // switch off: shut out until the next clock hour
    on();
    expect(await run()).toBe(201);
  });
});
