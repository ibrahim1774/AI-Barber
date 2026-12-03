// H102: a paid web subscription on a price id this server does not know is stored as 'invalid_price' (not a plan). It is now logged
// (always) and, with INVALID_PRICE_ALERT=1, the owner is alerted once when a row BECOMES invalid_price. The missing-price and
// missing-portal answers of checkout and the portal are logged, naming the setting, never a value. Answers unchanged.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  status: 'active', price: 'price_unknown', deleted: false, storedStatus: null as string | null, readErr: false,
  sb: vi.fn(async (..._a: any[]): Promise<any> => []), alert: vi.fn(async (..._a: any[]) => {}),
}));
vi.mock('../../lib/webApp/emails.js', () => ({ sendMail: vi.fn(), welcomeEmail: vi.fn(), alertOwner: h.alert }));
vi.mock('../../lib/webApp/domainPlanEnd.js', () => ({ onPlanEnded: vi.fn(async () => {}), onPlanResumed: vi.fn(async () => {}), livePlanEndDeps: async () => ({}) }));
vi.mock('../../lib/webApp/dunning.js', () => ({ contactFor: vi.fn(async () => ({ email: null, firstName: null })), resetDunning: vi.fn(async () => {}), sendFailedPaymentIfDue: vi.fn(), liveSiteUrlFor: vi.fn(async () => null) }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ handleDuplicates: vi.fn(async () => ({})), liveDupDeps: () => ({}) }));
vi.mock('../../lib/webApp/stripeCore.js', async (orig) => ({ ...(await orig<any>()), verifyStripeSignature: () => true }));
vi.mock('../../lib/webApp/userExists.js', () => ({ userExists: async () => true }));
vi.mock('../../lib/webApp/checkoutSessions.js', () => ({ expireSession: vi.fn(), forgetSession: vi.fn(), storedSessionId: async () => null }));
vi.mock('../../lib/webApp/serverPurchase.js', () => ({ sendServerPurchase: vi.fn(async () => {}) }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCheckoutOn: () => false, webAppEntitlementsOn: () => true,
  readRawBody: async () => JSON.stringify({ type: h.deleted ? 'customer.subscription.deleted' : 'customer.subscription.updated', livemode: true, data: { object: { id: 'sub_9', metadata: { app: 'aibarber-app' } } } }),
  stripeCall: async () => ({ id: 'sub_9', status: h.status, customer: 'cus_9', metadata: { app: 'aibarber-app', user_id: 'u9', tier: 'store' }, items: { data: [{ price: { id: h.price } }] } }),
  sbRest: h.sb,
}));

import webhook from '../../api/web-app/webhook.js';
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const call = async () => { const r = res(); await webhook({ method: 'POST', headers: { 'stripe-signature': 'x' } }, r); return r; };
const upserted = () => h.sb.mock.calls.find((c) => String(c[0]).startsWith('web_app_entitlements?on_conflict='))?.[1]?.body;

let err: ReturnType<typeof vi.spyOn>;
const logged = () => err.mock.calls.map((c) => c.map(String).join(' ')).join('\n');

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_SECRETKEYVALUE'); vi.stubEnv('STRIPE_WEBAPP_WEBHOOK_SECRET', 'whsec');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_STORE_MONTH', 'price_store_live');
  vi.stubEnv('INVALID_PRICE_ALERT', '1');
  h.status = 'active'; h.price = 'price_unknown'; h.deleted = false; h.storedStatus = null; h.readErr = false;
  h.alert.mockClear(); h.sb.mockReset();
  h.sb.mockImplementation(async (path: string) => {
    if (String(path).startsWith('web_app_entitlements?stripe_subscription_id=eq.sub_9&select=status')) {
      if (h.readErr) throw new Error('db down');
      return h.storedStatus ? [{ status: h.storedStatus }] : [];
    }
    return [];
  });
  err = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); err.mockRestore(); });

describe('webhook: a paid plan on an unknown price', () => {
  it('stored as invalid_price as before, 200, logged without any setting value, and the owner is alerted once with what to check', async () => {
    const r = await call();
    expect(r.code).toBe(200);
    expect(upserted()).toMatchObject({ stripe_subscription_id: 'sub_9', status: 'invalid_price' });
    expect(logged()).toContain('invalid_price');
    expect(logged()).toContain('sub_9');
    expect(logged()).not.toContain('SECRETKEYVALUE');
    expect(logged()).not.toContain('price_store_live');
    expect(h.alert).toHaveBeenCalledTimes(1);
    const [subject, lines] = h.alert.mock.calls[0] as [string, string[]];
    expect(subject).toBe('Prime Barber web: a paid plan is on a price this server does not know');
    // Golden (proposed wording, owner-only mail).
    expect(lines).toEqual([
      'subscription: sub_9',
      'customer: cus_9',
      'account (user id): u9',
      'Stripe status: active',
      'price: price_unknown',
      'Stripe mode: live',
      'This price is not one of the STRIPE_WEBAPP_PRICE_* settings of this deployment, so the plan is stored as invalid_price: the customer is charged, but publishing, Bookings and Store treat them as not paying.',
      'Check the price settings for this mode in Vercel and the prices the Stripe customer portal offers. Nothing was cancelled or refunded and the customer was not emailed.',
    ]);
    const text = lines.join('\n');
    expect(text).not.toContain('SECRETKEYVALUE');
    expect(text).not.toContain('price_store_live');
    expect(text).not.toMatch(/—/);
  });

  it('a redelivery (the row is already invalid_price): logged again but no second alert', async () => {
    h.storedStatus = 'invalid_price';
    expect((await call()).code).toBe(200);
    expect(h.alert).not.toHaveBeenCalled();
    expect(logged()).toContain('invalid_price');
  });

  it('a paying row that becomes invalid_price (a portal switch to an unknown price) alerts', async () => {
    h.storedStatus = 'active';
    await call();
    expect(h.alert).toHaveBeenCalledTimes(1);
  });

  it('the stored row cannot be read: still alerts (better twice than never), answer unchanged', async () => {
    h.readErr = true;
    expect((await call()).code).toBe(200);
    expect(h.alert).toHaveBeenCalledTimes(1);
  });

  it('a failing alert never changes the 200', async () => {
    h.alert.mockRejectedValueOnce(new Error('mail down'));
    expect((await call()).code).toBe(200);
    expect(logged()).toContain('[web-app webhook invalid_price alert]');
  });

  it('a known price, or an ended or never-paid plan on an unknown price: no alert and no extra read', async () => {
    h.price = 'price_store_live';
    await call();
    h.price = 'price_unknown'; h.deleted = true; h.status = 'canceled';
    await call();
    h.deleted = false; h.status = 'incomplete_expired'; // never paid: nothing is being charged
    await call();
    expect(h.alert).not.toHaveBeenCalled();
    expect(h.sb.mock.calls.some((c) => String(c[0]).includes('&select=status'))).toBe(false);
  });

  it('switch off: no alert and no extra read (the log line still shows)', async () => {
    vi.stubEnv('INVALID_PRICE_ALERT', '');
    expect((await call()).code).toBe(200);
    expect(h.alert).not.toHaveBeenCalled();
    expect(h.sb.mock.calls.some((c) => String(c[0]).includes('&select=status'))).toBe(false);
    expect(logged()).toContain('invalid_price');
  });
});
