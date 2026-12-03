// H7 (WEB_DOWNGRADE_STRIP_LINKS): the web-app webhook starts the Book / Shop link strip for the account after the row is stored.
// Off: never loaded, nothing new read. Never changes the 200.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  event: 'customer.subscription.updated', status: 'active', price: 'price_web', userId: 'u1' as string | undefined, sb: vi.fn(async (..._a: any[]): Promise<any> => []),
  strip: vi.fn(async (..._a: any[]): Promise<any> => ({ outcome: 'stripped' })), depsFor: vi.fn(async (m: string) => ({ mode: m })),
}));
vi.mock('../../lib/webApp/downgradeLinks.js', () => ({ downgradeStripOn: () => process.env.WEB_DOWNGRADE_STRIP_LINKS === '1', stripLinksForPlan: h.strip, liveLinkStripDeps: h.depsFor }));
vi.mock('../../lib/webApp/domainPlanEnd.js', () => ({ onPlanEnded: vi.fn(async () => {}), onPlanResumed: vi.fn(async () => {}), livePlanEndDeps: async (m: string) => ({ mode: m }) }));
vi.mock('../../lib/webApp/emails.js', () => ({ sendMail: vi.fn(), welcomeEmail: vi.fn() }));
vi.mock('../../lib/webApp/dunning.js', () => ({ contactFor: vi.fn(async () => ({ email: null, firstName: null })), resetDunning: vi.fn(async () => {}), sendFailedPaymentIfDue: vi.fn(), liveSiteUrlFor: vi.fn(async () => null) }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ handleDuplicates: vi.fn(async () => ({})), liveDupDeps: () => ({}) }));
vi.mock('../../lib/webApp/stripeCore.js', async (orig) => ({ ...(await orig<any>()), verifyStripeSignature: () => true }));
vi.mock('../../lib/webApp/userExists.js', () => ({ userExists: async () => true }));
vi.mock('../../lib/webApp/checkoutSessions.js', () => ({ expireSession: vi.fn(), forgetSession: vi.fn(), storedSessionId: async () => null }));
vi.mock('../../lib/webApp/serverPurchase.js', () => ({ sendServerPurchase: vi.fn(async () => {}) }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCheckoutOn: () => false, webAppEntitlementsOn: () => true,
  readRawBody: async () => JSON.stringify({ type: h.event, livemode: false, data: { object: { id: 'sub_1', metadata: { app: 'aibarber-app' } } } }),
  stripeCall: async () => ({ id: 'sub_1', status: h.status, customer: 'cus_1', description: 'x', metadata: { app: 'aibarber-app', ...(h.userId ? { user_id: h.userId } : {}), tier: 'store' }, items: { data: [{ price: { id: h.price } }] } }),
  sbRest: h.sb,
}));

import webhook from '../../api/web-app/webhook.js';
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const call = async () => { const r = res(); await webhook({ method: 'POST', headers: { 'stripe-signature': 'x' } }, r); return r; };

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('STRIPE_WEBAPP_WEBHOOK_SECRET', 'whsec');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH', 'price_web'); vi.stubEnv('STRIPE_WEBAPP_PRICE_STORE_MONTH', 'price_store');
  vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '1');
  h.event = 'customer.subscription.updated'; h.status = 'active'; h.price = 'price_web'; h.userId = 'u1';
  h.strip.mockClear(); h.depsFor.mockClear(); h.sb.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe('webhook: Book / Shop links after a plan change (WEB_DOWNGRADE_STRIP_LINKS)', () => {
  it('a switch to the Website plan in the portal: the strip runs for the account, in this Stripe mode, after the row is stored', async () => {
    const r = await call();
    expect(r.code).toBe(200);
    expect(h.strip).toHaveBeenCalledTimes(1);
    expect(h.strip.mock.calls[0][0]).toBe('u1');
    expect(h.depsFor).toHaveBeenCalledWith('test');
    const upsert = h.sb.mock.calls.findIndex((c) => String(c[0]).startsWith('web_app_entitlements?on_conflict='));
    expect(upsert).toBeGreaterThanOrEqual(0);
    expect(h.sb.mock.invocationCallOrder[upsert]).toBeLessThan(h.strip.mock.invocationCallOrder[0]);
  });

  it('a plan that ended (deleted event): the strip still asks, so a lower plan that stays is honoured (it decides from state)', async () => {
    h.event = 'customer.subscription.deleted'; h.status = 'canceled';
    expect((await call()).code).toBe(200);
    expect(h.strip).toHaveBeenCalledTimes(1);
  });

  it('an entitled Store plan covers both links: nothing is started', async () => {
    h.price = 'price_store';
    expect((await call()).code).toBe(200);
    expect(h.strip).not.toHaveBeenCalled();
  });

  it('a subscription with no account on it (no metadata.user_id): nothing is started', async () => {
    h.userId = undefined;
    expect((await call()).code).toBe(200);
    expect(h.strip).not.toHaveBeenCalled();
    expect(h.depsFor).not.toHaveBeenCalled();
  });

  it('a failing strip never changes the 200', async () => {
    h.strip.mockRejectedValueOnce(new Error('db down'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await call()).code).toBe(200);
    expect(err.mock.calls.some((c) => String(c[0]).includes('[web-app webhook links]'))).toBe(true);
    err.mockRestore();
  });

  it('switch off: never started; the switch adds no database call to the webhook itself', async () => {
    vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '');
    expect((await call()).code).toBe(200);
    expect(h.strip).not.toHaveBeenCalled();
    expect(h.depsFor).not.toHaveBeenCalled();
    const offCalls = h.sb.mock.calls.map((c) => String(c[0]));
    h.sb.mockClear();
    vi.stubEnv('WEB_DOWNGRADE_STRIP_LINKS', '1');
    await call();
    // The helper is mocked here, so with it on the webhook's own calls are the same: the switch adds no read to the webhook itself.
    expect(h.sb.mock.calls.map((c) => String(c[0]))).toEqual(offCalls);
  });
});
