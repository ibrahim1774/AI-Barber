// api/verify-stripe-session (H71, 2026-12-01 review). Always: the id must look like a Checkout Session id
// (cs_test_ / cs_live_ + letters and digits) and is URL-encoded, so nothing but a session can be read. With
// RECOVER_SITE_V2=1 only site checkouts (metadata.app 'aibarber') are answered, with only the fields the
// legacy return page (App.tsx handleStripeReturn, fireCustomDesignPixels) reads.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../api/verify-stripe-session.js';

const legacyPaid = (extra: any = {}) => ({
  id: 'cs_test_legacy1', payment_status: 'paid', status: 'complete', mode: 'subscription', amount_total: 900, currency: 'usd',
  metadata: { app: 'aibarber', siteId: 'fresh-cuts', plan: 'monthly' },
  customer_details: { email: 'jo@example.com', phone: '+15550001111', name: 'Jo Barber', address: { city: 'Queens', state: 'NY', postal_code: '11101', country: 'US' } },
  ...extra,
});

let sessions: Record<string, any> = {};
const urls: string[] = [];
const fetchMock = vi.fn(async (input: any) => {
  const url = String(input);
  urls.push(url);
  const m = url.match(/^https:\/\/api\.stripe\.com\/v1\/checkout\/sessions\/([^/?#]+)$/);
  const s = m ? sessions[decodeURIComponent(m[1])] : undefined;
  return s
    ? new Response(JSON.stringify(s), { status: 200 })
    : new Response(JSON.stringify({ error: { message: 'No such checkout.session' } }), { status: 404 });
});

function res() {
  const r: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
const call = async (body: any) => { const r = res(); await handler({ method: 'POST', body, headers: {} }, r); return r; };

beforeEach(() => {
  sessions = {};
  urls.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  delete process.env.RECOVER_SITE_V2;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RECOVER_SITE_V2;
});

describe('api/verify-stripe-session with RECOVER_SITE_V2 off: as at b2692669 (pinned on the untouched tree)', () => {
  it('a paid session: verified with the buyer details, amount, currency and plan', async () => {
    sessions = { cs_test_legacy1: legacyPaid() };
    const r = await call({ sessionId: 'cs_test_legacy1' });
    expect(r.statusCode).toBe(200);
    expect(r.body).toEqual({
      verified: true, customerEmail: 'jo@example.com', customerPhone: '+15550001111', customerName: 'Jo Barber',
      customerAddress: { city: 'Queens', state: 'NY', zip: '11101', country: 'US' }, amountTotal: 9, currency: 'USD', plan: 'monthly',
    });
    expect(urls).toEqual(['https://api.stripe.com/v1/checkout/sessions/cs_test_legacy1']);
  });

  it('an unpaid session: not verified, with the amount, currency and plan', async () => {
    sessions = { cs_test_open1: legacyPaid({ id: 'cs_test_open1', payment_status: 'unpaid' }) };
    const r = await call({ sessionId: 'cs_test_open1' });
    expect(r).toMatchObject({ statusCode: 200, body: { verified: false, reason: 'Payment status: unpaid', amountTotal: 9, currency: 'USD', plan: 'monthly' } });
    expect(Object.keys(r.body).sort()).toEqual(['amountTotal', 'currency', 'plan', 'reason', 'verified']);
  });

  it('Stripe refuses the id → 400 Invalid session; no id → 400 Missing sessionId', async () => {
    expect(await call({ sessionId: 'cs_test_unknown' })).toMatchObject({ statusCode: 400, body: { verified: false, reason: 'Invalid session' } });
    expect(await call({})).toMatchObject({ statusCode: 400, body: { verified: false, reason: 'Missing sessionId' } });
  });

  it('a session of another product (the web app) is answered with its buyer details', async () => {
    sessions = { cs_test_webapp1: legacyPaid({ id: 'cs_test_webapp1', metadata: { app: 'aibarber-app', user_id: 'u1' } }) };
    const r = await call({ sessionId: 'cs_test_webapp1' });
    expect(r).toMatchObject({ statusCode: 200, body: { verified: true, customerName: 'Jo Barber', customerAddress: { zip: '11101' } } });
  });
});

describe('api/verify-stripe-session: the id must be a Checkout Session id (always, switch or not)', () => {
  it('anything else gets the same 400 a Stripe refusal gives, and Stripe is never called', async () => {
    sessions = { cs_test_legacy1: legacyPaid() };
    for (const bad of ['cs_test_legacy1/../../customers/cus_1', 'cs_test_legacy1?expand[]=customer', 'cs_test_legacy1#x', '../customers/cus_1', 'pi_123', 'cs_x_abc', 'cs_test_', ' cs_test_legacy1', 123, { id: 'cs_test_legacy1' }, ['cs_test_legacy1']]) {
      expect(await call({ sessionId: bad })).toEqual(expect.objectContaining({ statusCode: 400, body: { verified: false, reason: 'Invalid session' } }));
    }
    expect(urls).toEqual([]);
  });

  it('a valid test or live id is read as before (path-encoded)', async () => {
    sessions = { cs_test_a1B2c3: legacyPaid({ id: 'cs_test_a1B2c3' }), cs_live_Z9y8: legacyPaid({ id: 'cs_live_Z9y8' }) };
    expect(await call({ sessionId: 'cs_test_a1B2c3' })).toMatchObject({ statusCode: 200, body: { verified: true } });
    expect(await call({ sessionId: 'cs_live_Z9y8' })).toMatchObject({ statusCode: 200, body: { verified: true } });
    expect(urls).toEqual(['https://api.stripe.com/v1/checkout/sessions/cs_test_a1B2c3', 'https://api.stripe.com/v1/checkout/sessions/cs_live_Z9y8']);
  });
});

describe('api/verify-stripe-session with RECOVER_SITE_V2=1', () => {
  beforeEach(() => { process.env.RECOVER_SITE_V2 = '1'; });

  it('a paid site checkout: exactly the fields the legacy return page reads (no plan)', async () => {
    sessions = { cs_test_legacy1: legacyPaid() };
    const r = await call({ sessionId: 'cs_test_legacy1' });
    expect(r.statusCode).toBe(200);
    expect(r.body).toEqual({
      verified: true, customerEmail: 'jo@example.com', customerPhone: '+15550001111', customerName: 'Jo Barber',
      customerAddress: { city: 'Queens', state: 'NY', zip: '11101', country: 'US' }, amountTotal: 9, currency: 'USD',
    });
  });

  it('a funnel checkout (custom design) is a site checkout too: fireCustomDesignPixels still gets its amount', async () => {
    sessions = { cs_test_funnel1: legacyPaid({ id: 'cs_test_funnel1', amount_total: 2900, metadata: { app: 'aibarber', siteId: 'custom-design-request', plan: 'custom' } }) };
    expect(await call({ sessionId: 'cs_test_funnel1' })).toMatchObject({ statusCode: 200, body: { verified: true, amountTotal: 29 } });
  });

  it('an unpaid site checkout: not verified, reason, amount and currency (no plan)', async () => {
    sessions = { cs_test_open1: legacyPaid({ id: 'cs_test_open1', payment_status: 'unpaid' }) };
    const r = await call({ sessionId: 'cs_test_open1' });
    expect(r).toMatchObject({ statusCode: 200 });
    expect(r.body).toEqual({ verified: false, reason: 'Payment status: unpaid', amountTotal: 9, currency: 'USD' });
  });

  it('any other session (web app, bookings, domain, untagged) gets the same 400 an unknown id gets: nothing about the buyer', async () => {
    sessions = {
      cs_test_webapp1: legacyPaid({ id: 'cs_test_webapp1', metadata: { app: 'aibarber-app', user_id: 'u1' } }),
      cs_test_book1: legacyPaid({ id: 'cs_test_book1', mode: 'payment', metadata: { app: 'aibarber-bookings' } }),
      cs_test_untagged: legacyPaid({ id: 'cs_test_untagged', metadata: { plan: 'monthly' } }),
      cs_test_unpaidweb: legacyPaid({ id: 'cs_test_unpaidweb', payment_status: 'unpaid', metadata: { app: 'aibarber-app' } }),
    };
    for (const id of Object.keys(sessions)) {
      expect(await call({ sessionId: id })).toEqual(expect.objectContaining({ statusCode: 400, body: { verified: false, reason: 'Invalid session' } }));
    }
  });
});
