// H152 review round 4: the server hands a card hold back (its own open Checkout) only to a retry that sends the hold's
// manage token as holdToken. The booking page keeps that token for the browser tab (sessionStorage) once it sends the
// customer to Checkout, per shop and start, so a retry of the same time from this tab can send it. Storage that is missing
// or throws (private browsing) only means no token is sent: the server then takes the release way.
import { describe, expect, it } from 'vitest';
import { bookWithHold, recallHold, rememberHold } from '../../src/book/logic';
import { ApiError } from '../../src/book/api';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}
const T10 = '2026-11-03T15:00:00.000Z';
const TOKEN = 'a'.repeat(40);
const url = `https://www.aibarber.org/book/manage/${TOKEN}`;

describe('rememberHold / recallHold', () => {
  it('keeps the token of the hold sent to Checkout, for that shop and start only', () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, url);
    expect(recallHold(s, 'fresh-cuts', T10)).toBe(TOKEN);
    expect(recallHold(s, 'fresh-cuts', '2026-11-03T16:00:00.000Z')).toBeUndefined();
    expect(recallHold(s, 'other-shop', T10)).toBeUndefined();
  });

  it('a newer hold at the same time replaces the older token', () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, url);
    rememberHold(s, 'fresh-cuts', T10, `https://www.aibarber.org/book/manage/${'b'.repeat(40)}?x=1`);
    expect(recallHold(s, 'fresh-cuts', T10)).toBe('b'.repeat(40));
  });

  it('no storage, or storage that throws: nothing kept, nothing sent, no error', () => {
    expect(() => rememberHold(null, 'fresh-cuts', T10, url)).not.toThrow();
    expect(recallHold(null, 'fresh-cuts', T10)).toBeUndefined();
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(() => rememberHold(broken, 'fresh-cuts', T10, url)).not.toThrow();
    expect(recallHold(broken, 'fresh-cuts', T10)).toBeUndefined();
  });

  it('a manage URL with no token keeps nothing', () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, 'https://www.aibarber.org/book/fresh-cuts');
    expect(s.m.size).toBe(0);
    expect(recallHold(s, 'fresh-cuts', T10)).toBeUndefined();
  });
});

// Review round 1 of round 4: the page's submit itself (recall, book, remember) is one function, so taking the token out of
// the request, or not keeping it after a card answer, fails here. A fake api records each request body.
describe('bookWithHold (the booking page submit)', () => {
  const T11 = '2026-11-03T16:00:00.000Z';
  const req = (pay: 'shop' | 'manual' | 'card', start = T10) => ({
    slug: 'fresh-cuts', serviceId: 'svc-1', memberId: 'any', start,
    customer: { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' }, note: undefined, pay,
  });
  const appointment = (token: string) => ({
    id: 'a1', start: T10, end: '2026-11-03T15:30:00.000Z', serviceName: 'Haircut', memberName: 'Mike', priceCents: 3000,
    depositCents: 0, manageUrl: `https://www.aibarber.org/book/manage/${token}`,
  });
  function fakeApi(answers: { appointment: ReturnType<typeof appointment>; checkoutUrl?: string }[]) {
    const sent: Record<string, unknown>[] = [];
    return { sent, book: async (b: any) => { sent.push(JSON.parse(JSON.stringify(b))); const a = answers.shift(); if (!a) throw new ApiError(409, 'duplicate', { error: 'duplicate', unpaid: true }); return a; } };
  }

  it('card: the first submit sends no token and keeps the hold\'s; a second card submit at the same time sends it', async () => {
    const s = memory();
    const api = fakeApi([
      { appointment: appointment(TOKEN), checkoutUrl: 'https://checkout.stripe.test/1' },
      { appointment: appointment(TOKEN), checkoutUrl: 'https://checkout.stripe.test/1' },
    ]);
    expect(await bookWithHold(api, s, req('card'))).toEqual({ checkoutUrl: 'https://checkout.stripe.test/1' });
    expect(api.sent[0]).toEqual({ slug: 'fresh-cuts', serviceId: 'svc-1', memberId: 'any', start: T10, customer: req('card').customer, pay: 'card' });
    expect(recallHold(s, 'fresh-cuts', T10)).toBe(TOKEN);
    expect(await bookWithHold(api, s, req('card'))).toEqual({ checkoutUrl: 'https://checkout.stripe.test/1' });
    expect(api.sent[1]).toEqual({ ...api.sent[0], holdToken: TOKEN });
  });

  it('a card answer for a new hold replaces the kept token; another time sends none', async () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, url);
    const api = fakeApi([
      { appointment: appointment('b'.repeat(40)), checkoutUrl: 'https://checkout.stripe.test/2' },
      { appointment: appointment('c'.repeat(40)), checkoutUrl: 'https://checkout.stripe.test/3' },
    ]);
    await bookWithHold(api, s, req('card'));
    expect(api.sent[0].holdToken).toBe(TOKEN);
    expect(recallHold(s, 'fresh-cuts', T10)).toBe('b'.repeat(40));
    await bookWithHold(api, s, req('card', T11));
    expect(api.sent[1]).not.toHaveProperty('holdToken');
    expect(recallHold(s, 'fresh-cuts', T11)).toBe('c'.repeat(40));
  });

  it('pay in shop or by app: never sends the kept token, keeps nothing, and returns the booking to show', async () => {
    const s = memory();
    rememberHold(s, 'fresh-cuts', T10, url);
    const api = fakeApi([{ appointment: appointment('d'.repeat(40)) }, { appointment: appointment('e'.repeat(40)), checkoutUrl: 'https://checkout.stripe.test/x' }]);
    expect(await bookWithHold(api, s, req('shop'))).toEqual({ appointment: appointment('d'.repeat(40)) });
    expect(await bookWithHold(api, s, { ...req('manual'), method: 'venmo' })).toEqual({ appointment: appointment('e'.repeat(40)) });
    expect(api.sent[0]).not.toHaveProperty('holdToken');
    expect(api.sent[1]).not.toHaveProperty('holdToken');
    expect(api.sent[1].method).toBe('venmo');
    expect(recallHold(s, 'fresh-cuts', T10)).toBe(TOKEN);
    expect(s.m.size).toBe(1);
  });

  it('a card answer with no Checkout keeps nothing and returns the booking; an api error is thrown as it came, nothing kept', async () => {
    const s = memory();
    const api = fakeApi([{ appointment: appointment(TOKEN) }]);
    expect(await bookWithHold(api, s, req('card'))).toEqual({ appointment: appointment(TOKEN) });
    expect(s.m.size).toBe(0);
    await expect(bookWithHold(api, s, req('card'))).rejects.toMatchObject({ status: 409, code: 'duplicate' });
    expect(s.m.size).toBe(0);
  });

  it('no storage: books without a token and still goes to Checkout', async () => {
    const api = fakeApi([{ appointment: appointment(TOKEN), checkoutUrl: 'https://checkout.stripe.test/1' }]);
    expect(await bookWithHold(api, null, req('card'))).toEqual({ checkoutUrl: 'https://checkout.stripe.test/1' });
    expect(api.sent[0]).not.toHaveProperty('holdToken');
  });
});
