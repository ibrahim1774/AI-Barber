// H155 (BOOK_FINISH_PAYMENT=1): a customer who left Stripe Checkout without paying gets back to the same Checkout from
// the manage page (the link Stripe's back button returns to). getManage says canPay; POST /api/book/manage
// { action: 'pay' } hands back the session's URL while Stripe still has it open. Switch off: no canPay, 'pay' is an
// invalid action, exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppointment, getManage, postManage } from '../../lib/bookings/publicFlow.js';
import { checkoutSessionLink } from '../../lib/bookings/payments.js';
import { world } from './fakeRepo.js';

const T10 = '2026-11-03T15:00:00.000Z'; // Tue 10:00 EST
const customer = { name: 'Sam Lee', phone: '(555) 123-4567', email: 'sam@example.com' };
const cardShop = { stripe_account_id: 'acct_1', stripe_charges_enabled: true };
type Link = { state: 'open' | 'complete' | 'expired' | 'unknown'; url: string | null };

function mk(link: Link = { state: 'open', url: 'https://checkout.stripe.test/open' }) {
  const w = world({ shop: cardShop });
  const openCheckoutUrl = vi.fn(async (_s: unknown, _id: string): Promise<Link> => link);
  Object.assign(w.payments, { openCheckoutUrl });
  return { ...w, openCheckoutUrl };
}
async function hold(w: ReturnType<typeof mk>, pay = 'card') {
  const r = await createAppointment({ slug: 'fresh-cuts', serviceId: w.ids.cut, memberId: 'any', start: T10, customer, pay }, w.deps);
  expect(r.status).toBe(201);
  return w.state.appointments[0];
}

afterEach(() => vi.unstubAllEnvs());

describe('switch off: unchanged', () => {
  it('getManage has no canPay and pay is an invalid action', async () => {
    const w = mk();
    const a = await hold(w);
    const r = await getManage({ token: a.manage_token }, w.deps);
    expect(r.status).toBe(200);
    expect(Object.keys(r.body as object).sort()).toEqual(['appointment', 'canCancel', 'canReschedule', 'refundCentsIfCancelled']);
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 400, body: { error: 'invalid', field: 'action' } });
    expect(w.openCheckoutUrl).not.toHaveBeenCalled();
  });
});

describe('BOOK_FINISH_PAYMENT=1', () => {
  const on = () => vi.stubEnv('BOOK_FINISH_PAYMENT', '1');

  it('canPay is true only for a live unpaid card hold with a session', async () => {
    on();
    const w = mk();
    const a = await hold(w);
    expect(((await getManage({ token: a.manage_token }, w.deps)).body as any).canPay).toBe(true);
    w.state.appointments[0].stripe_checkout_session_id = null;
    expect(((await getManage({ token: a.manage_token }, w.deps)).body as any).canPay).toBe(false);
    Object.assign(w.state.appointments[0], { stripe_checkout_session_id: 'cs_x', payment_status: 'paid', amount_paid_cents: 3000 });
    expect(((await getManage({ token: a.manage_token }, w.deps)).body as any).canPay).toBe(false);
    Object.assign(w.state.appointments[0], { payment_status: 'awaiting', amount_paid_cents: 0, status: 'cancelled' });
    expect(((await getManage({ token: a.manage_token }, w.deps)).body as any).canPay).toBe(false);
  });

  it('canPay is false for an in-shop booking', async () => {
    on();
    const w = mk();
    const a = await hold(w, 'shop');
    expect(((await getManage({ token: a.manage_token }, w.deps)).body as any).canPay).toBe(false);
  });

  it('pay hands back the open Checkout URL of this hold; nothing is written', async () => {
    on();
    const w = mk();
    const a = await hold(w);
    const before = JSON.stringify(w.state.appointments);
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 200, body: { checkoutUrl: 'https://checkout.stripe.test/open' } });
    expect(w.openCheckoutUrl).toHaveBeenCalledWith(expect.objectContaining({ id: w.ids.shopId }), `cs_${a.id}`);
    expect(JSON.stringify(w.state.appointments)).toBe(before);
    expect(w.payments.createCardCheckout).toHaveBeenCalledTimes(1);
  });

  it('an expired session answers 409 checkout-expired', async () => {
    on();
    const w = mk({ state: 'expired', url: null });
    const a = await hold(w);
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 409, body: { error: 'checkout-expired' } });
  });

  it('a session Stripe says is complete answers 409 not-awaiting-payment (the webhook records it)', async () => {
    on();
    const w = mk({ state: 'complete', url: null });
    const a = await hold(w);
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 409, body: { error: 'not-awaiting-payment' } });
  });

  it('Stripe cannot say, or the call throws, or the deps lack it: 502 payment-unavailable', async () => {
    on();
    const w = mk({ state: 'unknown', url: null });
    const a = await hold(w);
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 502, body: { error: 'payment-unavailable' } });
    w.openCheckoutUrl.mockRejectedValueOnce(new Error('boom'));
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 502, body: { error: 'payment-unavailable' } });
    w.openCheckoutUrl.mockResolvedValueOnce({ state: 'open', url: null });
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 502, body: { error: 'payment-unavailable' } });
    delete (w.payments as any).openCheckoutUrl;
    expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 502, body: { error: 'payment-unavailable' } });
  });

  it('not an unpaid card hold (paid, cancelled, in shop, no session): 409 not-awaiting-payment, Stripe not asked', async () => {
    on();
    const w = mk();
    const a = await hold(w);
    const row = w.state.appointments[0];
    for (const over of [
      { payment_status: 'paid', amount_paid_cents: 3000 },
      { status: 'cancelled' },
      { payment_method: 'shop', payment_status: 'none' },
      { stripe_checkout_session_id: null },
    ]) {
      const keep = { ...row };
      Object.assign(row, over);
      expect(await postManage({ token: a.manage_token, action: 'pay' }, w.deps)).toEqual({ status: 409, body: { error: 'not-awaiting-payment' } });
      Object.assign(row, keep);
    }
    expect(w.openCheckoutUrl).not.toHaveBeenCalled();
  });

  it('an unknown token is 404', async () => {
    on();
    const w = mk();
    expect((await postManage({ token: 'x'.repeat(40), action: 'pay' }, w.deps)).status).toBe(404);
  });
});

describe('checkoutSessionLink (GET the session on the connected account)', () => {
  const shop = { id: 'shop-1', stripe_account_id: 'acct_123', platform_fee_bps: 200 };
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });
  const fake = (r: { status?: number; body: any }) => {
    const calls: { url: string; init: any }[] = [];
    const f = vi.fn(async (url: string, init: any) => {
      calls.push({ url, init });
      const status = r.status ?? 200;
      return { ok: status < 400, status, json: async () => r.body };
    });
    return { f, calls };
  };

  it('open with a url; read-only GET with the account header', async () => {
    process.env.STRIPE_CONNECT_SECRET_KEY = 'sk_test_connect';
    const { f, calls } = fake({ body: { id: 'cs_1', status: 'open', url: 'https://checkout.stripe.com/c/cs_1' } });
    expect(await checkoutSessionLink(shop, 'cs_1', { fetch: f })).toEqual({ state: 'open', url: 'https://checkout.stripe.com/c/cs_1' });
    expect(calls[0].url).toBe('https://api.stripe.com/v1/checkout/sessions/cs_1');
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].init.headers['Stripe-Account']).toBe('acct_123');
  });

  it('complete / expired give no url; anything else is unknown; never throws', async () => {
    process.env.STRIPE_CONNECT_SECRET_KEY = 'sk_test_connect';
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await checkoutSessionLink(shop, 'cs_1', { fetch: fake({ body: { status: 'complete', url: null } }).f })).toEqual({ state: 'complete', url: null });
    expect(await checkoutSessionLink(shop, 'cs_1', { fetch: fake({ body: { status: 'expired', url: null } }).f })).toEqual({ state: 'expired', url: null });
    expect(await checkoutSessionLink(shop, 'cs_1', { fetch: fake({ body: { status: 'open', url: 'javascript:alert(1)' } }).f })).toEqual({ state: 'unknown', url: null });
    expect(await checkoutSessionLink(shop, 'cs_1', { fetch: fake({ status: 500, body: { error: { message: 'down' } } }).f })).toEqual({ state: 'unknown', url: null });
    expect(await checkoutSessionLink({ ...shop, stripe_account_id: null }, 'cs_1', { fetch: fake({ body: {} }).f })).toEqual({ state: 'unknown', url: null });
    vi.restoreAllMocks();
  });
});
