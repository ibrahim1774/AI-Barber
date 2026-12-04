import { describe, expect, it } from 'vitest';
import { DateTime } from 'luxon';
import {
  buildIcs, cashAppLink, formatTime, formatWhen, manualAmountCents, manualLink, monthGrid, nextStep, onAccent,
  parseRoute, parseCheckout, shouldKeepPolling, resolveIds, paypalLink, payOptions, prevStep, progress, safeAccent, shiftMonth, barberFromSearch, preferredFor, priceWithDeposit, serviceLabel, shownDeposit, cancelNote, todayKey, tokenFromManageUrl, venmoLink, dateKey, eligibleMembers,
  paymentRows, cardRowDetail, cardOnlyFor, forcedKey, CARD_REQUIRED_ERROR, CARD_ONLY_UNAVAILABLE,
} from '../../src/book/logic';
import { PAYMENT_CASES } from '../bookings/paymentCases';

describe('shop-timezone formatting', () => {
  // 2026-07-10T18:00Z = 2:00 PM New York (EDT), 11:00 AM Los Angeles
  it('formats in the shop tz regardless of the runtime tz', () => {
    expect(formatTime('2026-07-10T18:00:00Z', 'America/New_York')).toBe('2:00 PM');
    expect(formatTime('2026-07-10T18:00:00Z', 'America/Los_Angeles')).toBe('11:00 AM');
    expect(formatWhen('2026-07-10T18:00:00Z', 'America/New_York')).toBe('Fri, Jul 10 at 2:00 PM');
  });
  it('handles winter offset and date rollover', () => {
    expect(formatTime('2026-01-10T18:00:00Z', 'America/New_York')).toBe('1:00 PM');
    expect(dateKey('2026-07-11T02:30:00Z', 'America/New_York')).toBe('2026-07-10');
  });
  it('todayKey uses shop tz', () => {
    const now = DateTime.fromISO('2026-07-11T02:30:00Z');
    expect(todayKey('America/New_York', now)).toBe('2026-07-10');
    expect(todayKey('Asia/Tokyo', now)).toBe('2026-07-11');
  });
});

describe('month grid', () => {
  it('pads to weekday, greys unlisted and past days', () => {
    const g = monthGrid('2026-07', { '2026-07-09': true, '2026-07-10': true, '2026-07-11': true }, '2026-07-10');
    expect(g.filter((c) => c === null).length).toBe(3); // Jul 1 2026 is Wednesday
    const by = (d: number) => g.find((c) => c?.day === d)!;
    expect(by(9)!.enabled).toBe(false);
    expect(by(10)!.enabled).toBe(true);
    expect(by(12)!.enabled).toBe(false);
    expect(g.filter(Boolean).length).toBe(31);
  });
  it('shifts months across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('deep links', () => {
  it('cash app', () => {
    expect(cashAppLink('$barber', 3000)).toBe('https://cash.app/$barber/30.00');
    expect(cashAppLink('barber', null)).toBe('https://cash.app/$barber');
    expect(cashAppLink('https://cash.app/$barber', 1250)).toBe('https://cash.app/$barber/12.50');
  });
  it('venmo', () => {
    expect(venmoLink('@barber', 3000, 'Cut')).toBe('https://venmo.com/barber?txn=pay&amount=30.00&note=Cut');
    expect(venmoLink('venmo.com/u/barber', null)).toBe('https://venmo.com/barber?txn=pay');
  });
  it('paypal', () => {
    expect(paypalLink('barber', 3000)).toBe('https://paypal.me/barber/30.00USD');
    expect(paypalLink('https://www.paypal.me/barber', null)).toBe('https://paypal.me/barber');
  });
  it('zelle has no link; unknown handle chars are encoded', () => {
    expect(manualLink('zelle', '555-1212', 3000)).toBeNull();
    expect(cashAppLink('a b/evil', 100)).toBe('https://cash.app/$a%20b/1.00');
  });
  it('manual amount prefers deposit', () => {
    expect(manualAmountCents(4500, 1000)).toBe(1000);
    expect(manualAmountCents(4500, 0)).toBe(4500);
    expect(manualAmountCents(null, 0)).toBeNull();
  });
});

describe('step state machine', () => {
  const multi = { barberCount: 2, payOptionCount: 2 };
  const single = { barberCount: 1, payOptionCount: 1 };
  it('walks the full flow', () => {
    const seq = ['service', 'barber', 'day', 'time', 'details', 'payment', 'confirmed'];
    let s: any = 'service';
    for (let i = 1; i < seq.length; i++) { s = nextStep(s, multi); expect(s).toBe(seq[i]); }
  });
  it('skips barber and payment when there is no choice', () => {
    expect(nextStep('service', single)).toBe('day');
    expect(nextStep('details', single)).toBe('confirmed');
    expect(prevStep('day', single)).toBe('service');
    expect(prevStep('day', multi)).toBe('barber');
  });
  it('progress counts only visible steps', () => {
    expect(progress('day', single)).toEqual({ index: 2, total: 4 });
    expect(progress('payment', multi)).toEqual({ index: 6, total: 6 });
  });
  it('eligible members respect serviceIds', () => {
    const ms = [{ id: 'a', serviceIds: null }, { id: 'b', serviceIds: ['s1'] }, { id: 'c', serviceIds: ['s2'] }] as any;
    expect(eligibleMembers(ms, 's1').map((m) => m.id)).toEqual(['a', 'b']);
  });
  it('payOptions defaults to shop', () => {
    expect(payOptions({ inShop: false, card: false, manual: {} })).toEqual(['shop']);
    expect(payOptions({ inShop: true, card: true, manual: { venmo: 'x' } })).toEqual(['shop', 'card', 'manual']);
  });
  it('payOptions hides card for a service whose charge is under 50 cents', () => {
    const all = { inShop: true, card: true, manual: { venmo: 'x' } };
    expect(payOptions(all, { priceCents: null, depositCents: 0 })).toEqual(['shop', 'manual']);
    expect(payOptions(all, { priceCents: 49, depositCents: 0 })).toEqual(['shop', 'manual']);
    expect(payOptions(all, { priceCents: 50, depositCents: 0 })).toEqual(['shop', 'card', 'manual']);
    // The deposit is what's charged when there is one.
    expect(payOptions(all, { priceCents: 3000, depositCents: 40 })).toEqual(['shop', 'manual']);
    expect(payOptions(all, { priceCents: null, depositCents: 500 })).toEqual(['shop', 'manual']); // a deposit needs a price
    // No service picked yet: card stays.
    expect(payOptions(all, null)).toEqual(['shop', 'card', 'manual']);
    // Card-only shop + ask-priced service: nothing to offer (the page asks them to call).
    expect(payOptions({ inShop: false, card: true, manual: {} }, { priceCents: null, depositCents: 0 })).toEqual([]);
    // Nothing configured still falls back to in shop.
    expect(payOptions({ inShop: false, card: false, manual: {} }, { priceCents: null, depositCents: 0 })).toEqual(['shop']);
  });
});

describe('misc', () => {
  it('routes', () => {
    expect(parseRoute('/book/demo')).toEqual({ kind: 'book', slug: 'demo' });
    expect(parseRoute('/book/manage/tok123')).toEqual({ kind: 'manage', token: 'tok123' });
    expect(parseRoute('/book/manage')).toEqual({ kind: 'none' });
    expect(parseRoute('/')).toEqual({ kind: 'none' });
    expect(tokenFromManageUrl('https://www.aibarber.org/book/manage/abc-123?x=1')).toBe('abc-123');
  });
  it('accent safety', () => {
    expect(safeAccent('#abc')).toBe('#aabbcc');
    expect(safeAccent('red;}body{')).toBe('#c9a24b');
    expect(onAccent('#ffffff')).toBe('#111111');
    expect(onAccent('#101010')).toBe('#ffffff');
  });
  it('ics', () => {
    const ics = buildIcs({ id: 'x', start: '2026-07-10T18:00:00Z', end: '2026-07-10T18:30:00Z', summary: 'Cut, fade', location: '1 Main St' });
    expect(ics).toContain('DTSTART:20260710T180000Z');
    expect(ics).toContain('SUMMARY:Cut\\, fade');
    expect(ics).toContain('\r\nEND:VCALENDAR');
  });
});

describe('checkout return and reschedule ids', () => {
  it('parses ?checkout=', () => {
    expect(parseCheckout('?checkout=success')).toBe('success');
    expect(parseCheckout('?checkout=cancelled')).toBe('cancelled');
    expect(parseCheckout('?checkout=x')).toBeNull();
    expect(parseCheckout('')).toBeNull();
  });
  it('polls while awaiting, up to 30 s', () => {
    expect(shouldKeepPolling('awaiting', 0)).toBe(true);
    expect(shouldKeepPolling('awaiting', 29999)).toBe(true);
    expect(shouldKeepPolling('awaiting', 30000)).toBe(false);
    expect(shouldKeepPolling('paid', 0)).toBe(false);
    expect(shouldKeepPolling('deposit', 0)).toBe(false);
  });
  const shop = { services: [{ id: 's9', name: 'Cut' }], members: [{ id: 'm9', name: 'Dre' }] } as any;
  it('uses API ids, falls back to names', () => {
    expect(resolveIds({ serviceId: 's1', memberId: 'm1', serviceName: 'Cut', memberName: 'Dre' }, shop)).toEqual({ serviceId: 's1', memberId: 'm1' });
    expect(resolveIds({ serviceId: null, serviceName: 'Cut', memberName: 'Dre' }, shop)).toEqual({ serviceId: 's9', memberId: 'm9' });
    expect(resolveIds({ serviceId: null, serviceName: 'Nope', memberName: 'Dre' }, shop)).toBeNull();
  });
});

import { manageChangeNote } from '../../src/book/logic';
describe('H46: manage page note when a change is not possible online', () => {
  it('rescheduleUnavailable: the call-the-shop note, whatever else is allowed', () => {
    expect(manageChangeNote({ canCancel: true, canReschedule: false, rescheduleUnavailable: true })).toBe('reschedule-unavailable');
    expect(manageChangeNote({ canCancel: false, canReschedule: false, rescheduleUnavailable: true })).toBe('reschedule-unavailable');
  });
  it('without the field (older server, switch off) or false: as before', () => {
    expect(manageChangeNote({ canCancel: false, canReschedule: false })).toBe('too-close');
    expect(manageChangeNote({ canCancel: false, canReschedule: false, rescheduleUnavailable: false })).toBe('too-close');
    expect(manageChangeNote({ canCancel: true, canReschedule: false })).toBeNull();
    expect(manageChangeNote({ canCancel: true, canReschedule: true, rescheduleUnavailable: false })).toBeNull();
  });
});

import { bookingErrorMessage, rescheduleErrorMessage, sentErrorMessage, manualMethods, payErrorMessage } from '../../src/book/logic';
import { mockFetch } from '../../src/book/mock';
import { createApi, ApiError } from '../../src/book/api';

describe('friendly API errors', () => {
  it('rate-limited uses the server message, else the fallback', () => {
    expect(bookingErrorMessage({ status: 429, code: 'rate-limited', serverMessage: 'Slow down, please.' })).toBe('Slow down, please.');
    expect(bookingErrorMessage({ status: 429, code: 'rate-limited' })).toBe('Too many bookings right now. Please try again in a few minutes.');
    expect(bookingErrorMessage({ status: 429, code: 'rate-limited', serverMessage: '  ' })).toBe('Too many bookings right now. Please try again in a few minutes.');
    expect(bookingErrorMessage({ status: 423, code: 'bookings-paused' })).toBe("This shop isn't taking online bookings right now.");
    expect(bookingErrorMessage({ status: 502, code: 'payment-unavailable' })).toBe("Card payments aren't available right now. Please choose another way to pay.");
    expect(bookingErrorMessage({ status: 502, code: 'bad-gateway' })).toBe('Something went wrong. Please try again.');
  });
  it('400 on method asks to choose a payment method, with no raw code', () => {
    const m = bookingErrorMessage({ status: 400, code: 'invalid', field: 'method' });
    expect(m).toBe('Please choose how you want to send payment.');
    expect(m).not.toMatch(/invalid|method/);
  });
  it('H152: a duplicate that is an unfinished card payment never points at an email', () => {
    expect(bookingErrorMessage({ status: 409, code: 'duplicate' })).toBe('You already have a booking at that time. Check your email for the manage link.');
    expect(bookingErrorMessage({ status: 409, code: 'duplicate', body: { error: 'duplicate' } })).toBe('You already have a booking at that time. Check your email for the manage link.');
    const m = bookingErrorMessage({ status: 409, code: 'duplicate', body: { error: 'duplicate', unpaid: true } });
    expect(m).toBe("That time is held for a payment that wasn't finished. Pick another time, or try again in 30 minutes.");
    expect(m).not.toMatch(/email/i);
    expect(bookingErrorMessage(new ApiError(409, 'duplicate', { error: 'duplicate', unpaid: true }))).toBe(m);
  });
  it('H152 round 2: a hold too young to release says when to try again, never 30 minutes', () => {
    const young = (retryAfterSec: unknown) =>
      bookingErrorMessage(new ApiError(409, 'duplicate', { error: 'duplicate', unpaid: true, retryAfterSec }));
    expect(young(20)).toBe('You just started a card payment for that time. Please try again in 20 seconds.');
    expect(young(1)).toBe('You just started a card payment for that time. Please try again in 1 second.');
    expect(young(2.2)).toBe('You just started a card payment for that time. Please try again in 3 seconds.');
    expect(young(20)).not.toMatch(/minute|email/i);
    // No usable wait: the round 1 words.
    for (const bad of [0, -5, '20', null, undefined, Number.NaN]) {
      expect(young(bad)).toBe("That time is held for a payment that wasn't finished. Pick another time, or try again in 30 minutes.");
    }
    // retryAfterSec without unpaid (never sent today) is a plain duplicate.
    expect(bookingErrorMessage({ status: 409, code: 'duplicate', body: { error: 'duplicate', retryAfterSec: 20 } }))
      .toBe('You already have a booking at that time. Check your email for the manage link.');
  });
  it('reschedule 409 variants', () => {
    expect(rescheduleErrorMessage({ status: 409, code: 'duplicate' })).toBe('You already have a booking at that time.');
    expect(rescheduleErrorMessage({ status: 409, code: 'appointment-changed' })).toBe('This booking was just changed. Reload to see the latest.');
    expect(rescheduleErrorMessage({ status: 409, code: 'slot-taken' })).toBe('Sorry, that time was just taken.');
  });
  it('H155: Finish payment errors', () => {
    expect(payErrorMessage({ status: 409, code: 'checkout-expired' })).toBe('The time to pay ran out. Please book again.');
    expect(payErrorMessage({ status: 409, code: 'not-awaiting-payment' })).toBe('This booking was just changed. Reload to see the latest.');
    expect(payErrorMessage({ status: 502, code: 'payment-unavailable' })).toBe("Card payments aren't available right now. Please try again in a few minutes.");
    expect(payErrorMessage({ status: 500, code: 'error' })).toBe('Something went wrong. Please try again.');
    expect(payErrorMessage(null)).toBe('Something went wrong. Please try again.');
  });
  it('H154: days and slots carry the manage token only when given', async () => {
    const urls: string[] = [];
    const api = createApi(async (url) => { urls.push(url); return new Response(JSON.stringify({ days: {}, slots: [], timezone: 'UTC' }), { status: 200 }); });
    await api.days('demo', 's1', 'any', '2026-12');
    await api.slots('demo', 's1', 'any', '2026-12-01');
    await api.days('demo', 's1', 'm1', '2026-12', 'tok_123');
    await api.slots('demo', 's1', 'm1', '2026-12-01', 'tok_123');
    expect(urls).toEqual([
      '/api/book/days?slug=demo&serviceId=s1&memberId=any&month=2026-12',
      '/api/book/slots?slug=demo&serviceId=s1&memberId=any&date=2026-12-01',
      '/api/book/days?slug=demo&serviceId=s1&memberId=m1&month=2026-12&token=tok_123',
      '/api/book/slots?slug=demo&serviceId=s1&memberId=m1&date=2026-12-01&token=tok_123',
    ]);
  });
  it('H155: api.pay posts the pay action to the manage route', async () => {
    const calls: { url: string; init: any }[] = [];
    const api = createApi(async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ checkoutUrl: 'https://checkout.stripe.com/c/cs_1' }), { status: 200 }); });
    await expect(api.pay('tok')).resolves.toEqual({ checkoutUrl: 'https://checkout.stripe.com/c/cs_1' });
    expect(calls[0].url).toBe('/api/book/manage');
    expect(JSON.parse(calls[0].init.body)).toEqual({ token: 'tok', action: 'pay' });
  });
  it('sent not-awaiting-payment', () => {
    expect(sentErrorMessage({ status: 409, code: 'not-awaiting-payment' })).toBe("This booking doesn't need a payment sent.");
    expect(sentErrorMessage({ status: 500, code: 'error' })).toBe("Couldn't record that. Try again.");
    expect(sentErrorMessage(null)).toBe("Couldn't record that. Try again.");
  });
});

describe('mock API with manual method', () => {
  // The mock reads location.search for the checkout flag.
  (globalThis as any).location ??= { search: '' };
  const api = createApi(mockFetch);
  const base = { slug: 'demo', serviceId: 's1', memberId: 'any', start: '2026-12-01T15:00:00Z', customer: { name: 'Sam', phone: '5550102030', email: 's@x.co' } };
  it('books with a method and accepts /sent for the same method only', async () => {
    const r = await api.book({ ...base, pay: 'manual', method: 'venmo' });
    expect(r.appointment.id).toBe('a1');
    await expect(api.sent('t', 'venmo')).resolves.toEqual({});
    await expect(api.sent('t', 'zelle')).rejects.toMatchObject({ status: 409, code: 'not-awaiting-payment' });
  });
  it('rejects a method with the wrong pay type or an unknown handle', async () => {
    await expect(api.book({ ...base, pay: 'shop', method: 'venmo' })).rejects.toMatchObject({ status: 400, field: 'method' });
    await expect(api.book({ ...base, pay: 'manual', method: 'bitcoin' as any })).rejects.toMatchObject({ status: 400, field: 'method' });
  });
  it('returns 429 with a message and surfaces it on ApiError', async () => {
    const e = await api.book({ ...base, customer: { ...base.customer, name: 'ratelimit' }, pay: 'shop' }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(429);
    expect(bookingErrorMessage(e)).toBe(e.serverMessage);
  });
  it('reschedule duplicate / appointment-changed', async () => {
    const at = (h: number) => DateTime.fromISO('2026-12-01', { zone: 'America/New_York' }).set({ hour: h }).toUTC().toISO()!;
    await expect(api.reschedule('t', at(16))).rejects.toMatchObject({ status: 409, code: 'duplicate' });
    await expect(api.reschedule('t', at(17))).rejects.toMatchObject({ status: 409, code: 'appointment-changed' });
    await expect(api.reschedule('t', at(10))).resolves.toBeTruthy();
  });
  it('one payment row per manual method', () => {
    expect(manualMethods({ venmo: '@a', zelle: '1', cashapp: ' ' })).toEqual(['venmo', 'zelle']);
  });
});

describe('?barber= preselect', () => {
  const A = '3f2b8c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b';
  const B = '0a1b2c3d-1111-4222-8333-444455556666';
  const members = [{ id: A, serviceIds: null }, { id: B, serviceIds: ['svc1'] }] as any[];
  it('accepts a UUID that is a member of the shop', () => {
    expect(barberFromSearch(`?barber=${A}`, members)).toBe(A);
    expect(barberFromSearch(`barber=${A.toUpperCase()}`, members)).toBe(A);
    expect(barberFromSearch(`?x=1&barber=${B}`, members)).toBe(B);
  });
  it.each([
    ['', 'none'],
    ['?barber=', 'empty'],
    ['?barber=any', 'not a uuid'],
    ['?barber=../../x', 'path-ish'],
    ['?barber=<script>', 'markup'],
    [`?barber=${A}x`, 'trailing junk'],
    ['?barber=11111111-2222-4333-8444-555555555555', 'uuid but not a member'],
    [`?barber=${A}&barber=${B}`, 'repeated'],
  ])('falls back to any for %s (%s)', (search) => {
    expect(barberFromSearch(search, members)).toBe('any');
  });
  it('keeps the barber only for a service they do', () => {
    expect(preferredFor(B, members, 'svc1')).toBe(B);
    expect(preferredFor(B, members, 'svc2')).toBe('any');
    expect(preferredFor(A, members, 'svc2')).toBe(A);
    expect(preferredFor('any', members, 'svc1')).toBe('any');
  });
});

describe('price and deposit line', () => {
  const svc = (priceCents: number | null, depositCents: number, uniformPrice = true) => ({ id: 's', name: 'Cut', priceCents, durationMin: 30, description: null, photoUrl: null, depositCents, uniformPrice });
  it('price and deposit when card is on', () => {
    expect(priceWithDeposit(svc(3000, 1000))).toBe('$30 · $10 deposit now · $20 at the shop');
    // a barber has their own price (or the payload does not say): no balance claim
    expect(priceWithDeposit(svc(3000, 1000, false))).toBe('$30 · $10 deposit now');
    expect(priceWithDeposit({ priceCents: 3000, depositCents: 1000 })).toBe('$30 · $10 deposit now');
    expect(serviceLabel(svc(3000, 1000))).toBe('$30 · 30 min · $10 deposit');
  });
  it('"Price at shop" only when there is no price', () => {
    expect(priceWithDeposit(svc(null, 0))).toBe('Price at shop');
    expect(priceWithDeposit(svc(null, 1000))).toBe('Price at shop'); // a deposit needs a price
    expect(priceWithDeposit(svc(3000, 0))).toBe('$30');
  });
  it('no deposit is implied when card is off, even if one were sent', () => {
    expect(priceWithDeposit(svc(3000, 1000), false)).toBe('$30');
    expect(serviceLabel(svc(3000, 1000), false)).toBe('$30 · 30 min');
    expect(shownDeposit(svc(3000, 1000), false)).toBe(0);
  });
  it('a stale deposit above the price never prints nonsense', () => {
    expect(priceWithDeposit(svc(600, 1000))).toBe('$6 · $6 deposit now');
    expect(shownDeposit(svc(600, 1000))).toBe(600);
    expect(shownDeposit(svc(null, 1000))).toBe(0);
    expect(manualAmountCents(600, 1000)).toBe(600);
    expect(manualAmountCents(null, 1000)).toBeNull();
  });
});

describe('cancel dialog note', () => {
  it('refund line when a refund is due', () => expect(cancelNote(2500, 2500)).toBe("You'll be refunded $25."));
  it('"No payment will be refunded." only when a payment was captured', () => expect(cancelNote(0, 1000)).toBe('No payment will be refunded.'));
  it('nothing paid: no refund line at all', () => expect(cancelNote(0, 0)).toBeNull());
});

describe('require card (card-only services)', () => {
  const pay = { inShop: true, card: true, manual: { cashapp: '$x', venmo: 'y' } };
  const svc = { priceCents: 4500, depositCents: 2250 };
  it('payOptions is unchanged without cardOnly', () => {
    expect(payOptions(pay, svc)).toEqual(['shop', 'card', 'manual']);
    expect(payOptions(pay, { ...svc, cardOnly: false })).toEqual(['shop', 'card', 'manual']);
  });
  it('cardOnly leaves only card', () => {
    expect(payOptions(pay, { ...svc, cardOnly: true })).toEqual(['card']);
  });
  it('cardOnly never invents card when card is off (a shop is never unbookable)', () => {
    expect(payOptions({ ...pay, card: false }, { ...svc, cardOnly: true })).toEqual(['shop', 'manual']);
  });
  it('the error messages', () => {
    expect(bookingErrorMessage({ status: 400, code: 'card-required', field: 'pay' })).toBe(CARD_REQUIRED_ERROR);
    expect(CARD_REQUIRED_ERROR).toBe('This booking needs card payment. Please pay online by card.');
    expect(bookingErrorMessage({ status: 400, code: 'invalid', field: 'pay' })).toBe('Please check your pay.');
    expect(bookingErrorMessage({ status: 502, code: 'payment-unavailable' })).toBe("Card payments aren't available right now. Please choose another way to pay.");
    expect(bookingErrorMessage({ status: 502, code: 'payment-unavailable' }, { cardOnly: true })).toBe(CARD_ONLY_UNAVAILABLE);
    expect(CARD_ONLY_UNAVAILABLE).toBe("Card payments aren't available right now. Please try again in a few minutes or call the shop.");
  });
});

describe('deposit and balance wording', () => {
  it('pay step lines', () => {
    expect(priceWithDeposit({ priceCents: 4500, depositCents: 2250, uniformPrice: true })).toBe('$45 · $22.50 deposit now · $22.50 at the shop');
    expect(priceWithDeposit({ priceCents: 4500, depositCents: 2250, uniformPrice: false })).toBe('$45 · $22.50 deposit now');
    expect(priceWithDeposit({ priceCents: 3000, depositCents: 0 })).toBe('$30');
    expect(cardRowDetail({ priceCents: 4500, depositCents: 2250 })).toBe('$22.50 deposit now, secure checkout');
    expect(cardRowDetail({ priceCents: 3000, depositCents: 0 })).toBe('Card or Apple Pay, secure checkout');
  });
  for (const c of PAYMENT_CASES) {
    it(`paymentRows: ${c.name}`, () => {
      expect(paymentRows(c.input)).toEqual(c.rows);
    });
  }
});

describe('card-only for the chosen barber', () => {
  const base = { cardOnly: false as boolean | undefined, cardOnlyMemberIds: undefined as string[] | undefined };
  it('cardOnly applies to everyone, including "any"', () => {
    expect(cardOnlyFor({ ...base, cardOnly: true }, 'any')).toBe(true);
    expect(cardOnlyFor({ ...base, cardOnly: true }, 'jay')).toBe(true);
  });
  it('only some barbers: card-only just for those once chosen; "any" keeps pay-in-shop (the server tries the next barber)', () => {
    const s = { ...base, cardOnlyMemberIds: ['mike'] };
    expect(cardOnlyFor(s, 'mike')).toBe(true);
    expect(cardOnlyFor(s, 'jay')).toBe(false);
    expect(cardOnlyFor(s, 'any')).toBe(false);
  });
  it('nothing in the payload: not card-only; a server refusal forces it', () => {
    expect(cardOnlyFor(base, 'jay')).toBe(false);
    expect(cardOnlyFor(base, 'jay', true)).toBe(true);
  });
  it('the forced key is service + barber', () => {
    expect(forcedKey('s1', 'jay')).not.toBe(forcedKey('s1', 'mike'));
    expect(forcedKey('s1', 'jay')).not.toBe(forcedKey('s2', 'jay'));
  });
  it('payOptions follows the per-barber decision', () => {
    const pay = { inShop: true, card: true, manual: {} };
    const s = { priceCents: 3000, depositCents: 0, cardOnlyMemberIds: ['mike'] };
    expect(payOptions(pay, { ...s, cardOnly: cardOnlyFor(s, 'mike') })).toEqual(['card']);
    expect(payOptions(pay, { ...s, cardOnly: cardOnlyFor(s, 'jay') })).toEqual(['shop', 'card']);
  });
});
