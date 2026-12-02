// H166: a web welcome whose send failed was released to null and sent on whatever subscription event came next (renewal, cancel).
// WEB_WELCOME_RETRY=1: only a young plan is welcomed, a failed send is marked for the lapse cron, and the cron retries inside the window.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as any[],
  sub: {} as any,
  claim: true,
  send: vi.fn(async (): Promise<any> => 'id'),
  welcome: vi.fn((i: any) => ({ subject: 's', html: '', text: '', i })),
  purchase: vi.fn(async () => {}),
}));
vi.mock('../../lib/webApp/emails.js', () => ({ sendMail: h.send, welcomeEmail: h.welcome }));
vi.mock('../../lib/webApp/serverPurchase.js', () => ({ sendServerPurchase: h.purchase }));
vi.mock('../../lib/webApp/duplicates.js', () => ({ handleDuplicates: vi.fn(async () => ({})), liveDupDeps: () => ({}) }));
vi.mock('../../lib/ios/siteUrlFor.js', () => ({ stampedSiteUrl: async (s: string) => `https://${s}.vercel.app` }));
vi.mock('../../lib/webApp/stripeCore.js', async (orig) => ({ ...(await orig<any>()), verifyStripeSignature: () => true }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  webAppCheckoutOn: () => false, webAppEntitlementsOn: () => true,
  readRawBody: async () => JSON.stringify({ type: 'customer.subscription.updated', livemode: false, data: { object: { id: 'sub_1', metadata: { app: 'aibarber-app' } } } }),
  stripeCall: async () => h.sub,
  sbRest: async (path: string, init: any = {}) => {
    h.calls.push({ path, ...init });
    if (path.includes('welcome_sent_at=is.null')) return h.claim ? [{}] : [];
    return [];
  },
}));

import webhook from '../../api/web-app/webhook.js';
import { WELCOME_FAILED_MARK, WELCOME_WINDOW_MS, liveWelcomeRetryDeps, retryWebWelcomes, webWelcomeRetryOn, welcomeStillDue, type WelcomeRetryDeps, type WelcomeRow } from '../../lib/webApp/welcomeRetry.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const sec = (ms: number) => Math.floor(ms / 1000);
const mkSub = (over: Record<string, unknown> = {}) => ({
  id: 'sub_1', status: 'active', customer: 'cus_1', livemode: false, created: sec(Date.now() - 3600_000), cancel_at_period_end: false,
  metadata: { app: 'aibarber-app', user_id: 'u1', tier: 'bookings' }, items: { data: [{ price: { id: 'price_x' } }] }, ...over,
});
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const post = async () => { const r = res(); await webhook({ method: 'POST', headers: { 'stripe-signature': 't' } }, r); return r; };
const releases = () => h.calls.filter((c) => c.method === 'PATCH' && /^web_app_entitlements\?stripe_subscription_id=eq\.sub_1$/.test(c.path) && c.body && 'welcome_sent_at' in c.body);

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('STRIPE_WEBAPP_WEBHOOK_SECRET', 'whsec');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_BOOKINGS_MONTH', 'price_x');
  vi.stubEnv('SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ email: 'a@b.co', user_metadata: {} }) })));
  h.calls.length = 0; h.send.mockReset(); h.send.mockResolvedValue('id'); h.welcome.mockClear(); h.purchase.mockClear();
  h.sub = mkSub(); h.claim = true;
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Stripe webhook welcome, WEB_WELCOME_RETRY off (unchanged)', () => {
  it('a failed send is released to null (a later event retries it)', async () => {
    h.send.mockRejectedValueOnce(new Error('resend 429'));
    expect((await post()).code).toBe(200);
    expect(releases().map((c) => c.body)).toEqual([{ welcome_sent_at: null }]);
  });
  it('a plan a month old that is claimed now is still welcomed (the H166 bug)', async () => {
    h.sub = mkSub({ created: sec(Date.now() - 30 * 86_400_000) });
    await post();
    expect(h.send).toHaveBeenCalledTimes(1);
  });
});

describe('Stripe webhook welcome, WEB_WELCOME_RETRY=1', () => {
  beforeEach(() => vi.stubEnv('WEB_WELCOME_RETRY', '1'));
  it('a young plan is welcomed once; the Purchase still fires on the claim', async () => {
    expect((await post()).code).toBe(200);
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.purchase).toHaveBeenCalledTimes(1);
    expect(releases()).toEqual([]);
  });
  it('a failed send is marked for the cron, never released to null', async () => {
    h.send.mockRejectedValueOnce(new Error('resend 500'));
    expect((await post()).code).toBe(200);
    expect(releases().map((c) => c.body)).toEqual([{ welcome_sent_at: WELCOME_FAILED_MARK }]);
  });
  it.each([
    ['over a day old (a renewal)', { created: sec(Date.now() - WELCOME_WINDOW_MS - 60_000) }],
    ['set to end (the customer cancelled)', { cancel_at_period_end: true }],
    ['trial over a day old', { status: 'trialing', created: sec(Date.now() - 2 * 86_400_000) }],
    ['no created time', { created: undefined }],
  ])('%s: no welcome, the claim stays (nothing released), the Purchase is unchanged', async (_n, over) => {
    h.sub = mkSub(over);
    expect((await post()).code).toBe(200);
    expect(h.send).not.toHaveBeenCalled();
    expect(releases()).toEqual([]);
    expect(h.purchase).toHaveBeenCalledTimes(1);
  });
  it('no claim (already sent, or marked for the cron): nothing sent', async () => {
    h.claim = false;
    await post();
    expect(h.send).not.toHaveBeenCalled();
    expect(h.purchase).not.toHaveBeenCalled();
  });
});

describe('welcomeStillDue and the switch', () => {
  it('young, active or trialing, not ending', () => {
    expect(welcomeStillDue({ status: 'active', created: sec(NOW - 1000), cancel_at_period_end: false }, NOW)).toBe(true);
    expect(welcomeStillDue({ status: 'trialing', created: sec(NOW - WELCOME_WINDOW_MS + 5000) }, NOW)).toBe(true);
    expect(welcomeStillDue({ status: 'past_due', created: sec(NOW - 1000) }, NOW)).toBe(false);
    expect(welcomeStillDue({ status: 'active', created: sec(NOW - WELCOME_WINDOW_MS) }, NOW)).toBe(false);
    expect(welcomeStillDue({ status: 'active', created: sec(NOW - 1000), cancel_at_period_end: true }, NOW)).toBe(false);
    expect(welcomeStillDue({ status: 'active', created: '2026' }, NOW)).toBe(false);
  });
  it('WEB_WELCOME_RETRY is on only for "1"', () => {
    expect(webWelcomeRetryOn({})).toBe(false);
    expect(webWelcomeRetryOn({ WEB_WELCOME_RETRY: 'true' })).toBe(false);
    expect(webWelcomeRetryOn({ WEB_WELCOME_RETRY: '1' })).toBe(true);
  });
});

describe('retryWebWelcomes (lapse cron)', () => {
  const row = (over: Partial<WelcomeRow> = {}): WelcomeRow => ({
    stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', site_slug: 'fade', tier: 'bookings', environment: 'test',
    status: 'active', cancel_at_period_end: false, created_at: new Date(NOW - 3600_000).toISOString(), ...over,
  });
  const mk = (rows: WelcomeRow[], over: Partial<WelcomeRetryDeps> = {}) => {
    const d: WelcomeRetryDeps = {
      due: vi.fn(async () => rows), claim: vi.fn(async () => true), release: vi.fn(async () => {}),
      contact: vi.fn(async () => ({ email: 'a@b.co', firstName: 'Al' })), siteUrl: vi.fn(async () => 'https://fade.example'),
      welcome: vi.fn((i: any) => ({ subject: 'Welcome', html: '', text: '', i }) as any), send: vi.fn(async () => 'id'), ...over,
    };
    return d;
  };
  it('reads only marked rows inside the window and sends the same welcome the webhook sends', async () => {
    const d = mk([row()]);
    expect(await retryWebWelcomes(d, 'test', NOW)).toEqual({ due: 1, sent: 1, noAddress: 0, failed: 0 });
    expect(d.due).toHaveBeenCalledWith('test', new Date(NOW - WELCOME_WINDOW_MS).toISOString(), 20);
    expect(d.claim).toHaveBeenCalledWith('sub_1', new Date(NOW).toISOString());
    expect(d.welcome).toHaveBeenCalledWith({ email: 'a@b.co', firstName: 'Al', siteUrl: 'https://fade.example', tier: 'bookings' });
    expect(d.send).toHaveBeenCalledTimes(1);
  });
  it('a failed send gives the claim back to the mark (this run\'s claim only)', async () => {
    const d = mk([row()], { send: vi.fn(async () => { throw new Error('resend 500'); }) });
    expect(await retryWebWelcomes(d, 'test', NOW)).toMatchObject({ failed: 1, sent: 0 });
    expect(d.release).toHaveBeenCalledWith('sub_1', new Date(NOW).toISOString());
  });
  it('re-checks in code: out of the window, other mode, not active, set to end: no claim, no send', async () => {
    const d = mk([
      row({ created_at: new Date(NOW - WELCOME_WINDOW_MS).toISOString() }), row({ environment: 'live' }),
      row({ status: 'past_due' }), row({ cancel_at_period_end: true }), row({ created_at: 'x' }),
    ]);
    await retryWebWelcomes(d, 'test', NOW);
    expect(d.claim).not.toHaveBeenCalled();
    expect(d.send).not.toHaveBeenCalled();
  });
  it('another run holds it: skipped; no address: the claim stays, nothing sent; the deadline stops new rows', async () => {
    const lost = mk([row()], { claim: vi.fn(async () => false) });
    await retryWebWelcomes(lost, 'test', NOW);
    expect(lost.send).not.toHaveBeenCalled();
    const none = mk([row()], { contact: vi.fn(async () => ({ email: null, firstName: null })) });
    expect(await retryWebWelcomes(none, 'test', NOW)).toMatchObject({ noAddress: 1 });
    expect(none.release).not.toHaveBeenCalled();
    const late = mk([row()]);
    await retryWebWelcomes(late, 'test', NOW, { deadline: 5, clock: () => 5 });
    expect(late.claim).not.toHaveBeenCalled();
  });
});

describe('liveWelcomeRetryDeps queries', () => {
  it('due: the mark, the mode, active/trialing, not ending, created after the window start; claim and release are compare-and-set', async () => {
    const d = await liveWelcomeRetryDeps();
    h.calls.length = 0;
    await d.due('live', '2026-12-01T12:00:00.000Z', 20);
    await d.claim('sub_9', '2026-12-02T12:00:00.000Z');
    await d.release('sub_9', '2026-12-02T12:00:00.000Z');
    const [due, claim, rel] = h.calls;
    const mark = encodeURIComponent(WELCOME_FAILED_MARK);
    expect(due.path).toContain(`welcome_sent_at=eq.${mark}`);
    expect(due.path).toContain('environment=eq.live');
    expect(due.path).toContain('status=in.(active,trialing)');
    expect(due.path).toContain('cancel_at_period_end=is.false');
    expect(due.path).toContain(`created_at=gt.${encodeURIComponent('2026-12-01T12:00:00.000Z')}`);
    expect(due.path).toContain('limit=20');
    expect(claim).toMatchObject({ method: 'PATCH', body: { welcome_sent_at: '2026-12-02T12:00:00.000Z' } });
    expect(claim.path).toBe(`web_app_entitlements?stripe_subscription_id=eq.sub_9&welcome_sent_at=eq.${mark}`);
    expect(rel).toMatchObject({ method: 'PATCH', body: { welcome_sent_at: WELCOME_FAILED_MARK } });
    expect(rel.path).toBe(`web_app_entitlements?stripe_subscription_id=eq.sub_9&welcome_sent_at=eq.${encodeURIComponent('2026-12-02T12:00:00.000Z')}`);
  });
});
