// H100: the web-app webhook's misconfigured and bad_signature answers are logged (console.error), with no secret and no body in the log.
// The real verifyStripeSignature is used here (other webhook harnesses mock it to true).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ body: '', stripe: vi.fn(), sb: vi.fn(async (..._a: any[]): Promise<any> => []) }));
vi.mock('../../lib/webApp/emails.js', () => ({ sendMail: vi.fn(), welcomeEmail: vi.fn(), alertOwner: vi.fn() }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ handleDuplicates: vi.fn(), liveDupDeps: () => ({}) }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCheckoutOn: () => true, webAppEntitlementsOn: () => true,
  readRawBody: async () => st.body, stripeCall: st.stripe, sbRest: st.sb,
}));

import crypto from 'node:crypto';
import webhook from '../../api/web-app/webhook.js';

const SECRET = 'whsec_TOPSECRETVALUE123';
const KEY = 'sk_test_KEYVALUE456';
const BODY = JSON.stringify({ type: 'customer.subscription.updated', livemode: false, data: { object: { id: 'sub_BODYMARKER', metadata: { app: 'aibarber-app', user_id: 'u-BODYMARKER' } } } });

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const post = async (headers: Record<string, string>) => { const r = res(); await webhook({ method: 'POST', headers }, r); return r; };
const sign = (secret: string, raw: string, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${raw}`, 'utf8').digest('hex')}`;

let err: ReturnType<typeof vi.spyOn>;
const logged = () => err.mock.calls.map((c) => c.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')).join('\n');
const noLeaks = (text: string) => {
  for (const s of [SECRET, 'TOPSECRETVALUE', KEY, 'KEYVALUE', 'BODYMARKER', 'v1=']) expect(text).not.toContain(s);
};

beforeEach(() => {
  st.body = BODY; st.stripe.mockReset(); st.sb.mockClear();
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', KEY); vi.stubEnv('STRIPE_WEBAPP_WEBHOOK_SECRET', SECRET);
  err = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); err.mockRestore(); });

describe('web-app webhook: misconfigured is logged', () => {
  it('no signing secret: 500 misconfigured (unchanged) and one console.error naming the setting, never a value', async () => {
    vi.stubEnv('STRIPE_WEBAPP_WEBHOOK_SECRET', '');
    const r = await post({ 'stripe-signature': sign(SECRET, BODY) });
    expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'misconfigured' });
    expect(err).toHaveBeenCalledTimes(1);
    expect(logged()).toMatch(/\[web-app webhook\] misconfigured/);
    expect(logged()).toContain('STRIPE_WEBAPP_WEBHOOK_SECRET');
    noLeaks(logged());
    expect(st.stripe).not.toHaveBeenCalled(); expect(st.sb).not.toHaveBeenCalled();
  });
  it('no usable Stripe key: 500 misconfigured (unchanged) and one console.error naming the key setting, never its value', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'pk_live_KEYVALUE456');
    const r = await post({ 'stripe-signature': sign(SECRET, BODY) });
    expect(r.code).toBe(500); expect(r.body).toEqual({ error: 'misconfigured' });
    expect(err).toHaveBeenCalledTimes(1);
    expect(logged()).toContain('STRIPE_WEBAPP_SECRET_KEY');
    expect(logged()).not.toContain('STRIPE_WEBAPP_WEBHOOK_SECRET missing');
    noLeaks(logged());
  });
});

describe('web-app webhook: bad_signature is logged', () => {
  it('signed with another secret (the wrong signing secret in Vercel): 400 bad_signature (unchanged), one console.error, no secret or body', async () => {
    const r = await post({ 'stripe-signature': sign('whsec_some_other_endpoint', BODY) });
    expect(r.code).toBe(400); expect(r.body).toEqual({ error: 'bad_signature' });
    expect(err).toHaveBeenCalledTimes(1);
    expect(logged()).toMatch(/\[web-app webhook\] bad_signature/);
    expect(logged()).toMatch(/header present/);
    noLeaks(logged());
    expect(st.stripe).not.toHaveBeenCalled(); expect(st.sb).not.toHaveBeenCalled();
  });
  it('no signature header: 400 bad_signature (unchanged) and the log says the header was missing', async () => {
    const r = await post({});
    expect(r.code).toBe(400); expect(r.body).toEqual({ error: 'bad_signature' });
    expect(err).toHaveBeenCalledTimes(1);
    expect(logged()).toMatch(/header missing/);
    noLeaks(logged());
  });
  it('a correctly signed event is not logged as bad_signature', async () => {
    st.body = JSON.stringify({ type: 'some.other.event', livemode: false, data: { object: {} } });
    const r = await post({ 'stripe-signature': sign(SECRET, st.body) });
    expect(r.code).toBe(200); expect(r.body).toEqual({ ignored: true });
    expect(logged()).not.toMatch(/bad_signature|misconfigured/);
  });
});
