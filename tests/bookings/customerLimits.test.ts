// H153 (BOOK_CUSTOMER_LIMITS=1): one phone number or one email address can make at most CUSTOMER_BOOKING_LIMIT online
// bookings an hour, across every shop, so a single identity can no longer fill a calendar or send "You're booked" emails
// to one address over and over; a refused customer never uses up the shop's own hourly budget. Switch off: only the shop
// cap, exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { createAppointment, postManage } from '../../lib/bookings/publicFlow.js';
import { CUSTOMER_BOOKING_LIMIT, CUSTOMER_WINDOW_MS, SHOP_BOOKING_LIMIT, SHOP_OVERFLOW_LIMIT, SHOP_WINDOW_MS, memoryStore, shopBookingLimiter, type RateLimitStore } from '../../lib/bookings/rateLimit.js';
import { world } from './fakeRepo.js';

const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'Sam@Example.com ' };
const at = (h: number, m = 0) => `2026-11-03T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`; // 14:00Z = 9:00 EST
const book = (w: ReturnType<typeof world>, over: Record<string, unknown> = {}) =>
  createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: 'any', start: at(15), customer, pay: 'shop', ...over }, w.deps);

afterEach(() => vi.unstubAllEnvs());

function counting() {
  const shop: string[] = [];
  const cust: [string, string][] = [];
  const over: string[] = []; // review round 1 of round 4: the shop's overflow counter
  let custAllow = true;
  let shopAllow = true;
  let overAllow = true;
  return {
    shop, cust, over,
    set: (o: { cust?: boolean; shop?: boolean; over?: boolean }) => {
      if (o.cust != null) custAllow = o.cust; if (o.shop != null) shopAllow = o.shop; if (o.over != null) overAllow = o.over;
    },
    limits: {
      shopBooking: async (id: string) => { shop.push(id); return shopAllow; },
      customerBooking: async (phone: string, email: string) => { cust.push([phone, email]); return custAllow; },
      shopBookingOverflow: async (id: string) => { over.push(id); return overAllow; },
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
// made in the last hour still count (repo countsTowardShopCap, review round 1: a booker's own cancel still counts), so a
// booking the owner cancelled, a card hold let go with nothing paid and every refused try stop shutting real customers out,
// up to the overflow counter (review round 1; see switches.ts customerLimitsOn). Never more refusals than the counter alone.
describe('BOOK_CUSTOMER_LIMITS=1, round 4: the shop cap is decided by the bookings made in the last hour that still count', () => {
  const on = () => vi.stubEnv('BOOK_CUSTOMER_LIMITS', '1');
  const reads = (w: ReturnType<typeof world>) => {
    const calls: [string, string][] = [];
    const real = w.deps.repo.acceptedOnlineBookingsSince!.bind(w.deps.repo);
    w.deps.repo.acceptedOnlineBookingsSince = async (shopId, sinceIso) => { calls.push([shopId, sinceIso]); return real(shopId, sinceIso); };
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

  it('not counted: bookings the owner cancelled, walk-ins, another shop, and bookings made more than an hour ago', async () => {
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
    w.deps.repo.acceptedOnlineBookingsSince = async () => { throw new Error('db down'); };
    expect((await book(w)).status).toBe(429);
    expect(w.state.appointments).toHaveLength(0);
    expect(errLog).toHaveBeenCalled();
    errLog.mockRestore();
  });

  it('a repo without acceptedOnlineBookingsSince (older wiring) keeps the 429', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    delete (w.deps.repo as any).acceptedOnlineBookingsSince;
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

// Review round 1 of the round 4 fix (H153, BOOK_CUSTOMER_LIMITS=1). Round 4 counted only the bookings still live, so a
// booker who cancels each booking at once with the manage link its 201 carried freed the room again, and every loop sent a
// "You're booked" and a cancellation email to whatever address was typed. And the count was read before the insert, so a
// burst sent at the same moment all saw room. Now the count keeps every online booking made in the last hour except the
// ones the owner cancelled and the card holds let go with nothing paid (nobody was told of those), and a second hourly
// counter, asked only when that count says room, bounds a burst.
describe('BOOK_CUSTOMER_LIMITS=1, round 4 review: a cancel by the booker still uses up the shop, and a burst is bounded', () => {
  const on = () => vi.stubEnv('BOOK_CUSTOMER_LIMITS', '1');
  const bot = (i: number) => ({ name: `Bot ${i}`, phone: `555200${String(i).padStart(4, '0')}`, email: `bot${i}@example.com` });
  const tokenOf = (r: { body: unknown }) => String((r.body as any).appointment.manageUrl).split('/').pop()!;
  const kinds = (w: ReturnType<typeof world>, kind: string) => w.notified.filter((e) => e.kind === kind).length;

  /** The review probe: `n` times, book (a new phone and email each time) and at once cancel with the 201's manage link. */
  async function bookAndCancel(w: ReturnType<typeof world>, n: number, pay: 'shop' | 'card' = 'shop') {
    const out = { ok: 0, refused: 0 };
    for (let i = 0; i < n; i++) {
      const r = await book(w, { customer: bot(i), pay });
      if (r.status === 429) { out.refused++; continue; }
      expect(r.status).toBe(201);
      out.ok++;
      expect((await postManage({ token: tokenOf(r), action: 'cancel' }, w.deps)).status).toBe(200);
    }
    return out;
  }

  it('the review probe: 200 times book in shop then cancel with its own manage link, with the real limiter: the shop takes SHOP_BOOKING_LIMIT in the hour, not 200 (switch off: the same)', async () => {
    const run = async () => {
      const w = world();
      w.deps.limits = shopBookingLimiter(memoryStore(), () => 0);
      const out = await bookAndCancel(w, 200);
      return { ...out, created: kinds(w, 'booking_created'), cancelled: kinds(w, 'booking_cancelled') };
    };
    const off = await run();
    expect(off).toEqual({ ok: SHOP_BOOKING_LIMIT, refused: 200 - SHOP_BOOKING_LIMIT, created: SHOP_BOOKING_LIMIT, cancelled: SHOP_BOOKING_LIMIT });
    on();
    expect(await run()).toEqual(off);
  });

  it('the same loop with card holds cancelled on the manage page still uses up the shop (that cancel is told to the shop and the customer)', async () => {
    on();
    const w = world({ shop: { stripe_account_id: 'acct_1', stripe_charges_enabled: true } });
    w.deps.limits = shopBookingLimiter(memoryStore(), () => 0);
    expect(await bookAndCancel(w, SHOP_BOOKING_LIMIT + 5, 'card')).toEqual({ ok: SHOP_BOOKING_LIMIT, refused: 5 });
    expect(kinds(w, 'booking_cancelled')).toBe(SHOP_BOOKING_LIMIT);
  });

  it('the review burst: 160 bookings sent at the same moment (a new phone and email each) with the real limiter: at most twice SHOP_BOOKING_LIMIT get in, every other one is the 429 (switch off: SHOP_BOOKING_LIMIT)', async () => {
    const days = [3, 4, 5, 6, 7];
    const times = days.flatMap((d) => [14, 15, 16, 17, 18, 19, 20, 21, 22].flatMap((h) => [0, 30].map((m) =>
      `2026-11-0${d}T${h}:${m === 0 ? '00' : '30'}:00.000Z`)));
    const run = async () => {
      const w = world();
      w.deps.limits = shopBookingLimiter(memoryStore(), () => 0);
      const rs = await Promise.all(Array.from({ length: 160 }, (_, i) => book(w, { start: times[Math.floor(i / 2)], customer: bot(i) })));
      const made = rs.filter((r) => r.status === 201).length;
      expect(rs.every((r) => r.status === 201 || r.status === 429)).toBe(true);
      expect(w.state.appointments.filter((a) => a.status !== 'cancelled')).toHaveLength(made);
      expect(kinds(w, 'booking_created')).toBe(made);
      return made;
    };
    expect(await run()).toBe(SHOP_BOOKING_LIMIT);
    on();
    const made = await run();
    expect(made).toBeGreaterThanOrEqual(SHOP_BOOKING_LIMIT);
    expect(made).toBeLessThanOrEqual(SHOP_BOOKING_LIMIT + SHOP_OVERFLOW_LIMIT);
  });

  it('what counts: every online booking made in the last hour, cancelled by the booker or not (in shop or a card hold); not a booking the owner cancelled or a card hold let go with nothing paid', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    const card = { payment_method: 'card', stripe_checkout_session_id: 'cs_x' };
    fill(w, 20, 10 * 60_000, { status: 'cancelled', cancelled_by: 'customer' }); // in shop, cancelled with the manage link
    fill(w, 18, 10 * 60_000, { ...card, payment_status: 'awaiting', status: 'cancelled', cancelled_by: 'customer' }); // hold cancelled on the manage page
    fill(w, 1, 10 * 60_000, { ...card, payment_status: 'none', amount_paid_cents: 3000, status: 'cancelled', cancelled_by: 'customer' }); // paid after it was let go
    fill(w, SHOP_BOOKING_LIMIT, 10 * 60_000, { status: 'cancelled', cancelled_by: 'shop' }); // the owner cancelled
    fill(w, SHOP_BOOKING_LIMIT, 10 * 60_000, { ...card, payment_status: 'awaiting', status: 'cancelled', cancelled_by: 'shop' }); // the owner cancelled a hold
    fill(w, SHOP_BOOKING_LIMIT, 10 * 60_000, { ...card, payment_status: 'none', status: 'cancelled', cancelled_by: 'customer' }); // let go, nothing paid
    expect((await book(w)).status).toBe(201); // SHOP_BOOKING_LIMIT - 1 counted
    expect((await book(w, { start: at(15, 30) })).status).toBe(429); // now SHOP_BOOKING_LIMIT
    expect(c.over).toEqual([w.ids.shopId]); // asked only for the one the count let through
  });

  it('the overflow counter is asked only after the count says room, and its "over" is the 429 with nothing made or sent', async () => {
    on();
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    expect((await book(w)).status).toBe(201); // counter under: neither the count nor the overflow counter is asked
    expect(c.over).toEqual([]);
    c.set({ shop: false });
    fill(w, SHOP_BOOKING_LIMIT);
    expect((await book(w, { start: at(16) })).status).toBe(429); // count full: not asked
    expect(c.over).toEqual([]);
    w.state.appointments = w.state.appointments.slice(0, 1);
    c.set({ over: false });
    const made = w.state.appointments.length;
    const r = await book(w, { start: at(16) });
    expect(r).toEqual({ status: 429, body: { error: 'rate-limited', message: 'This shop is getting a lot of bookings right now. Please try again in a few minutes.' }, headers: { 'Retry-After': '300' } });
    expect(c.over).toEqual([w.ids.shopId]);
    expect(w.state.appointments).toHaveLength(made);
    expect(w.notified.filter((e) => e.kind === 'booking_created')).toHaveLength(1); // the first booking only
    c.set({ over: true });
    expect((await book(w, { start: at(16) })).status).toBe(201);
    expect(c.over).toEqual([w.ids.shopId, w.ids.shopId]);
  });

  it('a try no free barber can take with its way to pay (card required) never uses up the overflow counter: after 80 such tries a real card booking still gets in (switch off: refused, as before)', async () => {
    const run = async () => {
      const w = world({ shop: { stripe_account_id: 'acct_1', stripe_charges_enabled: true, require_card: true } });
      w.deps.limits = shopBookingLimiter(memoryStore(), () => 0);
      const tries: number[] = [];
      for (let i = 0; i < SHOP_BOOKING_LIMIT + SHOP_OVERFLOW_LIMIT; i++) tries.push((await book(w, { customer: bot(i) })).status);
      const real = await book(w, { customer: { name: 'Real Person', phone: '5552223333', email: 'real@example.com' }, pay: 'card' });
      return { tries: [...new Set(tries.slice(SHOP_BOOKING_LIMIT))], first: [...new Set(tries.slice(0, SHOP_BOOKING_LIMIT))], real: real.status };
    };
    // switch off: the refused tries filled the shop counter, so the 41st try on and the real booking are the 429, as at b2692669
    expect(await run()).toEqual({ first: [400], tries: [429], real: 429 });
    on();
    expect(await run()).toEqual({ first: [400], tries: [400], real: 201 });
  });

  it('switch off, or limits with no overflow counter (older wiring): the counter alone decides', async () => {
    const w = world();
    const c = counting();
    w.deps.limits = c.limits;
    c.set({ shop: false });
    expect((await book(w)).status).toBe(429);
    expect(c.over).toEqual([]);
    on();
    delete (w.deps.limits as any).shopBookingOverflow;
    expect((await book(w)).status).toBe(429);
    expect(w.state.appointments).toHaveLength(0);
  });
});

// Review round 2 of the round 4 fix: the contract (switches.ts customerLimitsOn) says the shop takes at most
// SHOP_BOOKING_LIMIT + SHOP_OVERFLOW_LIMIT online bookings in a clock hour, and that once the overflow counter is used up a
// try gets the shop 429 even when the last-hour count is under SHOP_BOOKING_LIMIT. This walks the reviewer's example
// with the real limiter and names the gate that refused each try.
describe('BOOK_CUSTOMER_LIMITS=1, review round 2: the hard ceiling of the shop gate in a clock hour', () => {
  it('40 bots fill the shop, the owner cancels them, 40 more get in through the overflow counter, the owner cancels them too: the next try is the 429 from the overflow counter with nothing counted, and the next clock hour books again (switch off: 40, then the 429)', async () => {
    const times = [3, 4, 5, 6, 7].flatMap((d) => [14, 15, 16, 17, 18, 19, 20, 21, 22].flatMap((h) => [0, 30].map((m) =>
      `2026-11-0${d}T${h}:${m === 0 ? '00' : '30'}:00.000Z`)));
    const bot = (i: number) => ({ start: times[Math.floor(i / 2)], customer: { name: `Bot ${i}`, phone: `555300${String(i).padStart(4, '0')}`, email: `bot${i}@example.com` } });
    const real = { start: times[60], customer: { name: 'Real Person', phone: '5552223333', email: 'real@example.com' } }; // no bot books that time
    const run = async () => {
      let clock = 0;
      const mem = memoryStore();
      const hits: string[] = [];
      const spy: RateLimitStore = { hit: (k, l, wnd, n) => { const ok = mem.hit(k, l, wnd, n) as boolean; hits.push(`${k.split(':')[0]}:${ok}`); return ok; } };
      const w = world();
      w.deps.limits = shopBookingLimiter(spy, () => clock);
      /** The status of one try and the counter hits it made (customer keys left out). */
      const tryOne = async (over: Record<string, unknown>) => {
        const from = hits.length;
        const status = (await book(w, over)).status;
        return { status, gates: hits.slice(from).filter((h) => h.startsWith('shop-')) };
      };
      const ownerCancelsAll = () => { for (const a of w.state.appointments) Object.assign(a, { status: 'cancelled', cancelled_by: 'shop' }); };
      const counted = () => w.deps.repo.acceptedOnlineBookingsSince!(w.ids.shopId, new Date(w.deps.now() - SHOP_WINDOW_MS).toISOString());
      const first: number[] = [];
      for (let i = 0; i < SHOP_BOOKING_LIMIT; i++) first.push((await tryOne(bot(i))).status);
      const full = await tryOne(real);
      ownerCancelsAll();
      const second: number[] = [];
      for (let i = SHOP_BOOKING_LIMIT; i < SHOP_BOOKING_LIMIT + SHOP_OVERFLOW_LIMIT; i++) second.push((await tryOne(bot(i))).status);
      ownerCancelsAll();
      const countAfter = await counted();
      const spent = await tryOne(real);
      const made = w.state.appointments.length;
      clock = SHOP_WINDOW_MS; // the next clock hour
      w.setNow(new Date(w.deps.now() + SHOP_WINDOW_MS).toISOString());
      const next = await tryOne(real);
      return { first: [...new Set(first)], full, second: [...new Set(second)], countAfter, spent, made, next: next.status };
    };
    // switch off (as at b2692669): the counter alone, 40 in the clock hour, then the 429 until the next one
    expect(await run()).toEqual({
      first: [201], full: { status: 429, gates: ['shop-book:false'] }, second: [429], countAfter: 0,
      spent: { status: 429, gates: ['shop-book:false'] }, made: SHOP_BOOKING_LIMIT, next: 201,
    });
    vi.stubEnv('BOOK_CUSTOMER_LIMITS', '1');
    expect(await run()).toEqual({
      first: [201],
      full: { status: 429, gates: ['shop-book:false'] }, // the count is full, so the overflow counter is not asked
      second: [201], // through the overflow counter, the count going from 0 to 39
      countAfter: 0,
      spent: { status: 429, gates: ['shop-book:false', 'shop-book-over:false'] }, // nothing counted, the overflow counter used up
      made: SHOP_BOOKING_LIMIT + SHOP_OVERFLOW_LIMIT,
      next: 201,
    });
  });
});

describe('shopBookingOverflow limiter', () => {
  it('its own key per shop, SHOP_OVERFLOW_LIMIT a clock hour, apart from the shop counter; errors fail open', async () => {
    let now = 0;
    const keys: string[] = [];
    const mem = memoryStore();
    const spy: RateLimitStore = { hit: (k, l, wnd, n) => { keys.push(`${k}|${l}|${wnd}`); return mem.hit(k, l, wnd, n); } };
    const lim = shopBookingLimiter(spy, () => now);
    for (let i = 0; i < SHOP_BOOKING_LIMIT; i++) expect(await lim.shopBooking('s1')).toBe(true);
    expect(await lim.shopBooking('s1')).toBe(false);
    for (let i = 0; i < SHOP_OVERFLOW_LIMIT; i++) expect(await lim.shopBookingOverflow('s1')).toBe(true);
    expect(await lim.shopBookingOverflow('s1')).toBe(false);
    expect(await lim.shopBookingOverflow('s2')).toBe(true);
    expect(keys).toContain(`shop-book-over:s1|${SHOP_OVERFLOW_LIMIT}|${SHOP_WINDOW_MS}`);
    now = SHOP_WINDOW_MS;
    expect(await lim.shopBookingOverflow('s1')).toBe(true);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = shopBookingLimiter({ hit: async () => { throw new Error('db down'); } }, () => 0);
    expect(await broken.shopBookingOverflow('s1')).toBe(true);
    err.mockRestore();
  });
});
