// GUARD_CARD_FIRST live wiring: the readers in lib/account/cardFirst.ts and liveTie end to end. The fakes sit at the PostgREST, Stripe and
// auth-admin boundaries; mayTake, checkTie and the readers are the real code. No real network: sbRest, stripeCall and fetch are fakes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({
  sb: [] as string[], stripe: [] as string[],
  // PostgREST answers by table prefix. A function throws or answers per call.
  tables: {} as Record<string, any>,
  stripeAnswers: {} as Record<string, any>,
  user: { status: 200, body: { email: 'me@example.com' } as any },
  alerts: [] as string[], mails: [] as string[],
}));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    w.sb.push(`${init.method ?? 'GET'} ${path}`);
    if (init.method && init.method !== 'GET') return path.startsWith('blocked_purchases') ? [{}] : [];
    const key = Object.keys(w.tables).find((k) => path.startsWith(k));
    const v = key !== undefined ? w.tables[key] : [];
    if (v instanceof Error) throw v;
    return typeof v === 'function' ? v(path) : v;
  }),
  stripeCall: vi.fn(async (path: string, _b: unknown, method = 'POST') => {
    w.stripe.push(`${method} ${path}`);
    const key = Object.keys(w.stripeAnswers).find((k) => path.startsWith(k));
    const v = key !== undefined ? w.stripeAnswers[key] : { data: [] };
    if (v instanceof Error) throw v;
    return v;
  }),
}));
vi.mock('../../lib/webApp/emails.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/emails.js')>()),
  alertOwner: vi.fn(async (s: string) => { w.alerts.push(s); }),
  sendMail: vi.fn(async (to: string, m: any) => { w.mails.push(`${to}: ${m.subject}`); return 'id'; }),
}));
vi.mock('../../lib/webApp/suppressions.js', () => ({ isSuppressed: async () => false }));

import { liveTie } from '../../lib/account/mayTake.js';
import { livePaidCardPlan, liveShopTiedTo, liveWebSignal, type PaidCardDeps } from '../../lib/account/cardFirst.js';
import { resetFallbackAlerts } from '../../lib/account/blocked.js';
import { getPlan, livePlanDeps, type PlanDeps } from '../../lib/ios/planFlow.js';

const UID = '11111111-1111-4111-8111-111111111111';
const OTID = '2000000123';
const FUTURE = '2099-01-01T00:00:00Z';
const purchase = (o: any = {}) => ({ original_transaction_id: OTID, product_id: 'com.ibrahim1774.aibarber.hosting.monthly', environment: 'Production', expires_at: FUTURE, revoked_at: null, taken_down_at: null, site_slug: null, published_at: null, removed_at: null, last_notification: null, user_id: null, ...o });
const session = (o: any = {}) => ({ id: 'cs_1', status: 'complete', customer: 'cus_1', subscription: 'sub_1', metadata: { app: 'aibarber-app', user_id: UID }, ...o });
// A subscription as Stripe returns it (GET subscriptions/:id, or one item of a list): ours, on a price this server knows (stubbed below).
const PRICE = 'price_bookings_month';
const sub = (o: any = {}) => ({ id: 'sub_1', status: 'active', customer: 'cus_1', metadata: { app: 'aibarber-app', user_id: UID }, items: { data: [{ price: { id: PRICE } }] }, ...o });
const unknownPrice = (o: any = {}) => sub({ items: { data: [{ price: { id: 'price_removed' } }] }, ...o });

beforeEach(() => {
  w.sb.length = 0; w.stripe.length = 0; w.alerts.length = 0; w.mails.length = 0; w.tables = {}; w.stripeAnswers = {};
  w.user = { status: 200, body: { email: 'me@example.com' } };
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('SUPABASE_URL', 'https://sb.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
  vi.stubEnv('STRIPE_WEBAPP_PRICE_BOOKINGS_MONTH', PRICE);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!String(url).includes('/auth/v1/admin/users/')) throw new Error(`no network in tests: ${url}`);
    return { ok: w.user.status === 200, status: w.user.status, json: async () => w.user.body };
  }));
  resetFallbackAlerts();
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('liveWebSignal', () => {
  it('asks the three web tables in this Stripe mode (sessions and customers by mode; price groups have none)', async () => {
    expect(await liveWebSignal(UID, 'live')).toBe(false);
    expect(w.sb.sort()).toEqual([
      `GET web_app_checkout_sessions?user_id=eq.${UID}&environment=eq.live&select=user_id&limit=1`,
      `GET web_app_customers?user_id=eq.${UID}&environment=eq.live&select=user_id&limit=1`,
      `GET web_app_price_groups?user_id=eq.${UID}&select=user_id&limit=1`,
    ]);
  });
  it('any row is a yes, even when another read failed; no row and a failed read throws', async () => {
    for (const t of ['web_app_checkout_sessions', 'web_app_customers', 'web_app_price_groups']) {
      w.tables = { [t]: [{ user_id: UID }], web_app_customers: t === 'web_app_customers' ? [{ user_id: UID }] : new Error('500') };
      expect(await liveWebSignal(UID, 'live')).toBe(true);
    }
    w.tables = { web_app_customers: new Error('supabase 500') };
    await expect(liveWebSignal(UID, 'live')).rejects.toThrow('supabase 500');
  });
});

describe('livePaidCardPlan', () => {
  const deps = (o: Partial<PaidCardDeps> = {}): PaidCardDeps => ({
    rest: vi.fn(async () => []) as any, stripe: vi.fn(async () => ({ data: [] })) as any, adminUser: vi.fn(async () => ({ email: 'me@example.com' } as any)), ...o,
  });
  it('a completed Checkout whose subscription is live: yes', async () => {
    const stripe = vi.fn(async (p: string) => (p.startsWith('checkout/sessions') ? { data: [session()] } : p === 'subscriptions/sub_1' ? sub() : { data: [] }));
    expect(await livePaidCardPlan(UID, 'live', deps({ stripe: stripe as any }))).toBe(true);
    expect(stripe.mock.calls[0][0]).toBe('checkout/sessions?customer_details[email]=me%40example.com&limit=20');
  });
  it('a former card payer (completed Checkout, subscription canceled) is NOT a card plan', async () => {
    const stripe = vi.fn(async (p: string) => (p.startsWith('checkout/sessions') ? { data: [session()] } : p === 'subscriptions/sub_1' ? sub({ status: 'canceled' }) : { data: [sub({ status: 'canceled' })] }));
    expect(await livePaidCardPlan(UID, 'live', deps({ stripe: stripe as any }))).toBe(false);
  });
  it('sessions of another user, another app, or not complete do not count; a known customer with a live plan of ours does', async () => {
    const other = vi.fn(async (p: string) => (p.startsWith('checkout/sessions')
      ? { data: [session({ metadata: { app: 'aibarber-app', user_id: 'someone' } }), session({ metadata: { app: 'other', user_id: UID } }), session({ status: 'open' })] }
      : p.startsWith('subscriptions/') ? sub() : { data: [] }));
    expect(await livePaidCardPlan(UID, 'live', deps({ stripe: other as any }))).toBe(false);
    const rest = vi.fn(async () => [{ stripe_customer_id: 'cus_9' }]);
    const byCustomer = vi.fn(async (p: string) => (p === 'subscriptions?customer=cus_9&status=all&limit=20' ? { data: [sub({ status: 'trialing' })] } : { data: [] }));
    expect(await livePaidCardPlan(UID, 'live', deps({ rest: rest as any, stripe: byCustomer as any }))).toBe(true);
    expect((rest.mock.calls[0] as any)[0]).toBe(`web_app_customers?user_id=eq.${UID}&environment=eq.live&select=stripe_customer_id&limit=5`);
  });
  it('a known customer whose only live subscription is not ours (no app tag, or another app\'s) is NOT a card plan (the Stripe account is shared)', async () => {
    const rest = vi.fn(async () => [{ stripe_customer_id: 'cus_9' }]);
    const { metadata: _ours, ...bare } = sub();
    for (const metadata of [undefined, {}, { app: 'other' }]) {
      const stripe = vi.fn(async (p: string) => (p === 'subscriptions?customer=cus_9&status=all&limit=20' ? { data: [{ ...bare, ...(metadata ? { metadata } : {}), status: 'active' }] } : { data: [] }));
      expect(await livePaidCardPlan(UID, 'live', deps({ rest: rest as any, stripe: stripe as any }))).toBe(false);
      expect(stripe.mock.calls.map((c) => c[0])).toContain('subscriptions?customer=cus_9&status=all&limit=20');
    }
  });
  it('a live subscription on a price this server does not know is NOT a card plan, on the Checkout path and on the customer path (the webhook stores it as invalid_price, not a plan)', async () => {
    const bySession = vi.fn(async (p: string) => (p.startsWith('checkout/sessions') ? { data: [session()] } : p === 'subscriptions/sub_1' ? unknownPrice() : { data: [] }));
    expect(await livePaidCardPlan(UID, 'live', deps({ stripe: bySession as any }))).toBe(false);
    expect(bySession.mock.calls.map((c) => c[0])).toContain('subscriptions/sub_1');
    const rest = vi.fn(async () => [{ stripe_customer_id: 'cus_9' }]);
    const byCustomer = vi.fn(async (p: string) => (p === 'subscriptions?customer=cus_9&status=all&limit=20' ? { data: [unknownPrice(), unknownPrice({ status: 'trialing' })] } : { data: [] }));
    expect(await livePaidCardPlan(UID, 'live', deps({ rest: rest as any, stripe: byCustomer as any }))).toBe(false);
    expect(byCustomer.mock.calls.map((c) => c[0])).toContain('subscriptions?customer=cus_9&status=all&limit=20');
    // The price alone decides: the same subscriptions on the known price are card plans.
    vi.stubEnv('STRIPE_WEBAPP_PRICE_BOOKINGS_MONTH', 'price_removed');
    expect(await livePaidCardPlan(UID, 'live', deps({ stripe: bySession as any }))).toBe(true);
    expect(await livePaidCardPlan(UID, 'live', deps({ rest: rest as any, stripe: byCustomer as any }))).toBe(true);
  });
  it('no email: only the known customers are asked; the account gone: no; another key mode: nothing asked', async () => {
    const stripe = vi.fn(async () => ({ data: [] }));
    expect(await livePaidCardPlan(UID, 'live', deps({ stripe: stripe as any, adminUser: async () => ({ email: null } as any) }))).toBe(false);
    expect(stripe).not.toHaveBeenCalled();
    expect(await livePaidCardPlan(UID, 'live', deps({ stripe: stripe as any, adminUser: async () => null }))).toBe(false);
    const adminUser = vi.fn(async () => ({ email: 'me@example.com' } as any));
    expect(await livePaidCardPlan(UID, 'test', deps({ stripe: stripe as any, adminUser }))).toBe(false);
    expect(adminUser).not.toHaveBeenCalled(); expect(stripe).not.toHaveBeenCalled();
  });
  it('Stripe or the account email unreadable: throws', async () => {
    await expect(livePaidCardPlan(UID, 'live', deps({ stripe: (async () => { throw new Error('stripe down'); }) as any }))).rejects.toThrow('stripe down');
    await expect(livePaidCardPlan(UID, 'live', deps({ adminUser: async () => { throw new Error('admin lookup 500'); } }))).rejects.toThrow('admin lookup 500');
  });
});

describe('liveShopTiedTo', () => {
  it('asks for a shop of this owner tied to this purchase', async () => {
    w.tables = { ab_shops: [{ id: 's' }] };
    expect(await liveShopTiedTo(UID, OTID)).toBe(true);
    expect(w.sb).toEqual([`GET ab_shops?owner_id=eq.${UID}&ios_otid=eq.${OTID}&select=id&limit=1`]);
    w.tables = {};
    expect(await liveShopTiedTo(UID, OTID)).toBe(false);
  });
});

describe('liveTie end to end', () => {
  const newRows = (s: string[]) => s.filter((p) => /web_app_checkout_sessions|web_app_customers|web_app_price_groups|ab_shops\?owner_id/.test(p));
  it('switch off, guard 1: an unlinked purchase on an account with nothing reads no web row and never asks Stripe (today)', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { 'ios_purchases?original_transaction_id': [purchase()], web_app_checkout_sessions: [{ user_id: UID }] };
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
    expect(newRows(w.sb)).toEqual([]); expect(w.stripe).toEqual([]);
  });
  it('switch off, guard 1: a linked purchase on a card account is allowed with only the purchase read (today)', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { 'ios_purchases?original_transaction_id': [purchase({ user_id: UID })], web_app_entitlements: [{ stripe_subscription_id: 'sub_1', status: 'active' }] };
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
    expect(w.sb).toEqual([`GET ios_purchases?original_transaction_id=eq.${OTID}&select=original_transaction_id,user_id,environment&limit=1`]);
  });
  it('switch on: an Apple-only account (no web row) never asks Stripe and is allowed, at alert and at 1', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1');
    for (const g of ['alert', '1']) {
      vi.stubEnv('ONE_SITE_GUARD', g);
      w.tables = { 'ios_purchases?original_transaction_id': [purchase()] };
      w.stripeAnswers = { '': new Error('stripe must not be asked') };
      expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
      expect(w.stripe).toEqual([]);
    }
  });
  it('switch on, guard 1: a web row and a live card plan at Stripe refuses (web-account, plan live) and records it; Stripe down is unavailable', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { 'ios_purchases?original_transaction_id': [purchase()], web_app_checkout_sessions: [{ user_id: UID }] };
    w.stripeAnswers = { 'checkout/sessions': { data: [session()] }, 'subscriptions/sub_1': sub() };
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'refuse', reason: 'web-account', slug: '', planLive: true });
    expect(w.sb).toContain('POST blocked_purchases?on_conflict=original_transaction_id,user_id');
    expect(w.stripe.every((s) => s.startsWith('GET '))).toBe(true); // never a refund or a cancel
    w.stripeAnswers = { '': new Error('stripe down') };
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'unavailable' });
    vi.stubEnv('ONE_SITE_GUARD', 'alert');
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
  });
  it('switch on: a card plan the server recorded as not entitled (invalid_price: a price it does not know) never refuses, at alert and at 1, though Stripe says active', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1');
    for (const g of ['alert', '1']) {
      vi.stubEnv('ONE_SITE_GUARD', g);
      w.tables = { 'ios_purchases?original_transaction_id': [purchase()], web_app_checkout_sessions: [{ user_id: UID }], web_app_entitlements: [{ stripe_subscription_id: 'sub_1', status: 'invalid_price', tier: 'bookings' }] };
      w.stripeAnswers = { 'checkout/sessions': { data: [session()] }, 'subscriptions/sub_1': unknownPrice() };
      w.stripe.length = 0;
      expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
      expect(w.stripe).toContain('GET subscriptions/sub_1'); // Stripe was asked: the price rule, not a missing web row, allows it
    }
    expect(w.sb.filter((p) => p.startsWith('POST blocked_purchases'))).toEqual([]);
    expect(w.mails).toEqual([]);
  });
  it('switch on: a Sandbox purchase on a live key asks no web row and no Stripe', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { 'ios_purchases?original_transaction_id': [purchase({ environment: 'Sandbox' })], web_app_checkout_sessions: [{ user_id: UID }] };
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
    expect(newRows(w.sb)).toEqual([]); expect(w.stripe).toEqual([]);
  });
  it('switch on, guard 1: a linked purchase on a web account with a live card plan is refused unless a shop is already tied to it; no Stripe call', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { 'ios_purchases?original_transaction_id': [purchase({ user_id: UID })], 'ios_purchases?user_id': [purchase({ user_id: UID })], web_app_entitlements: [{ stripe_subscription_id: 'sub_1', status: 'active' }] };
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'refuse', reason: 'web-account', slug: '', planLive: true });
    expect(w.sb).toContain(`GET ab_shops?owner_id=eq.${UID}&ios_otid=eq.${OTID}&select=id&limit=1`);
    w.tables.ab_shops = [{ id: 'shop' }];
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
    expect(w.stripe).toEqual([]);
    // At alert the linked purchase is allowed at once, as today.
    vi.stubEnv('ONE_SITE_GUARD', 'alert'); w.sb.length = 0;
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'allow' });
    expect(w.sb).toEqual([`GET ios_purchases?original_transaction_id=eq.${OTID}&select=original_transaction_id,user_id,environment&limit=1`]);
  });
});

// The GET signal for (a): after a POST refused a purchase already tied to the account, GET /api/shop/plan must not say "none" (the app would
// clear its Settings row while the barber still pays Apple and the card plan). The live ledger reader with the real mayTake readers.
describe('(a) GET /api/shop/plan after a refusal of a purchase already tied to the account', () => {
  const ledgerRow = { original_transaction_id: OTID, reason: 'web-account', first_seen_at: '2026-11-18T12:00:00Z' };
  // A web account with a live card plan whose own Apple purchase (no address) was renewed; no shop points at it.
  const cardAccount = (o: { purchase?: any; ents?: any } = {}): Record<string, any> => ({
    'ios_purchases?original_transaction_id': [purchase({ user_id: UID, ...(o.purchase ?? {}) })],
    'ios_purchases?user_id': [purchase({ user_id: UID, ...(o.purchase ?? {}) })],
    web_app_entitlements: o.ents ?? [{ stripe_subscription_id: 'sub_1', status: 'active' }],
  });
  const reader = () => (livePlanDeps() as any).blockedPurchase as (u: string, n: number) => Promise<any>;
  const plan = (dep: PlanDeps['blockedPurchase']) => getPlan('Bearer x', {
    getUser: async () => ({ id: UID, email: 'me@example.com', fullName: null }), shopByOwner: async () => ({ id: 'shop', ios_otid: null }),
    purchase: async () => null, now: () => Date.now(), blockedPurchase: dep, planLive: async () => true,
  } as unknown as PlanDeps) as Promise<{ status: number; body: any }>;

  it('switch on, guard 1: the POST refuses and records it; the next GET still carries it (web-account, plan live), never asking Stripe', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = cardAccount();
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'refuse', reason: 'web-account', slug: '', planLive: true });
    expect(w.sb).toContain('POST blocked_purchases?on_conflict=original_transaction_id,user_id');
    w.tables.blocked_purchases = [ledgerRow]; // the row that POST wrote
    expect(await reader()(UID, Date.now())).toEqual({ reason: 'web-account', originalTransactionId: OTID });
    const r = await plan(reader());
    expect(r.status).toBe(200);
    expect(r.body.blockedPurchaseChecked).toBe(true);
    expect(r.body.blockedPurchase).toEqual({ reason: 'web-account', originalTransactionId: OTID, accountEmail: 'me@example.com', planLive: true });
    expect(w.stripe).toEqual([]);
  });
  it('the ledger reason is not trusted for this case: an older row with another reason is shown as web-account', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1');
    w.tables = { ...cardAccount(), blocked_purchases: [{ ...ledgerRow, reason: 'mixed' }] };
    expect(await reader()(UID, Date.now())).toEqual({ reason: 'web-account', originalTransactionId: OTID });
  });
  it('resolved (none) once it no longer holds: a shop points at it, the card plan ended, the account holds an Apple address on it, or the purchase ran out', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1');
    const cases: Record<string, any>[] = [
      { ...cardAccount(), ab_shops: [{ id: 'shop', ios_otid: OTID }] },
      cardAccount({ ents: [{ stripe_subscription_id: 'sub_1', status: 'canceled' }] }),
      cardAccount({ ents: [] }),
      cardAccount({ purchase: { site_slug: 'apple-site', published_at: '2026-10-01T00:00:00Z' } }),
      cardAccount({ purchase: { expires_at: '2020-01-01T00:00:00Z' } }),
      cardAccount({ purchase: { revoked_at: '2026-11-01T00:00:00Z' } }),
    ];
    for (const t of cases) {
      w.tables = { ...t, blocked_purchases: [ledgerRow] };
      expect(await reader()(UID, Date.now())).toBeNull();
    }
    // Tied to ANOTHER account: never this account's signal.
    w.tables = { ...cardAccount({ purchase: { user_id: 'someone-else' } }), blocked_purchases: [ledgerRow] };
    expect(await reader()(UID, Date.now())).toBeNull();
    expect(w.stripe).toEqual([]);
  });
  it('a failed account read for this check: the GET leaves out blockedPurchaseChecked (the app keeps its row), never a 5xx', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { ...cardAccount(), web_app_entitlements: new Error('supabase 500'), blocked_purchases: [ledgerRow] };
    await expect(reader()(UID, Date.now())).rejects.toThrow('supabase 500');
    const r = await plan(reader());
    expect(r.status).toBe(200);
    expect('blockedPurchaseChecked' in r.body).toBe(false); expect('blockedPurchase' in r.body).toBe(false);
  });
  it('an unlinked refused purchase still comes first by date, as today', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1');
    const other = { original_transaction_id: '2000000999', reason: 'other-apple-id', first_seen_at: '2026-11-19T12:00:00Z' };
    w.tables = {
      // First, so this more specific prefix wins over cardAccount's (the fake picks the first matching key).
      'ios_purchases?original_transaction_id=in': [purchase({ user_id: UID }), purchase({ original_transaction_id: '2000000999' })],
      ...cardAccount(),
      blocked_purchases: [other, ledgerRow],
    };
    expect(await reader()(UID, Date.now())).toEqual({ reason: 'other-apple-id', originalTransactionId: '2000000999' });
  });
  it('switch off: today\'s answer (resolved, so "none") and exactly today\'s reads', async () => {
    w.tables = { ...cardAccount(), blocked_purchases: [ledgerRow] };
    expect(await reader()(UID, Date.now())).toBeNull();
    expect(w.sb).toEqual([
      `GET blocked_purchases?user_id=eq.${UID}&select=original_transaction_id,reason,first_seen_at&order=first_seen_at.desc&limit=20`,
      `GET ios_purchases?original_transaction_id=in.(${OTID})&environment=eq.Production&select=original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at,user_id`,
      `GET ab_shops?ios_otid=in.(${OTID})&select=ios_otid`,
    ]);
    expect(w.stripe).toEqual([]);
  });
});

// (b) on the plan GET: after (b) refused a purchase because Stripe shows a card plan the server has not recorded yet (POST: "already has a
// plan", planLive true), the next GET must not say the web plan has ended (the app would keep the "has ended" text in Settings until the
// webhook lands). The live ledger reader and the LIVE planLive dep, over the same fakes.
describe('(b) GET /api/shop/plan after a (b) refusal: planLive', () => {
  const ledgerRow = { original_transaction_id: OTID, reason: 'web-account', first_seen_at: '2026-11-18T12:00:00Z' };
  const plan = () => {
    const live = livePlanDeps();
    return getPlan('Bearer x', {
      getUser: async () => ({ id: UID, email: 'me@example.com', fullName: null }), shopByOwner: async () => ({ id: 'shop', ios_otid: null }),
      purchase: async () => null, now: () => Date.now(), blockedPurchase: live.blockedPurchase, planLive: live.planLive,
    } as unknown as PlanDeps) as Promise<{ status: number; body: any }>;
  };
  // An unlinked live purchase; a Checkout session row (the card plan was paid, the webhook has not landed); nothing recorded.
  const paidNotRecorded = (): Record<string, any> => ({ 'ios_purchases?original_transaction_id': [purchase()], web_app_checkout_sessions: [{ user_id: UID }] });
  const webRowReads = (s: string[]) => s.filter((p) => /web_app_checkout_sessions|web_app_customers|select=user_id&limit=1/.test(p));

  it('switch on, guard 1: the POST refuses (plan live) and the next GET says the plan is live too, not ended', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = paidNotRecorded();
    w.stripeAnswers = { 'checkout/sessions': { data: [session()] }, 'subscriptions/sub_1': sub() };
    expect(await liveTie(UID, OTID, 'shop/plan')).toEqual({ action: 'refuse', reason: 'web-account', slug: '', planLive: true });
    w.tables.blocked_purchases = [ledgerRow]; // the row that POST wrote
    const r = await plan();
    expect(r.status).toBe(200);
    expect(r.body.blockedPurchaseChecked).toBe(true);
    expect(r.body.blockedPurchase).toEqual({ reason: 'web-account', originalTransactionId: OTID, accountEmail: 'me@example.com', planLive: true });
    expect(w.stripe.every((s) => s.startsWith('GET '))).toBe(true); // never a refund or a cancel
  });
  it('switch on: the web plan really ended (a web row, nothing live at Stripe): planLive stays false, so the "has ended" text is kept', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { ...paidNotRecorded(), web_app_customers: [{ user_id: UID, stripe_customer_id: 'cus_1' }], web_app_entitlements: [{ stripe_subscription_id: 'sub_1', status: 'canceled' }], blocked_purchases: [ledgerRow] };
    w.stripeAnswers = { 'checkout/sessions': { data: [session()] }, 'subscriptions/sub_1': sub({ status: 'canceled' }), 'subscriptions?customer=': { data: [sub({ status: 'canceled' })] } };
    const r = await plan();
    expect(r.body.blockedPurchase).toEqual({ reason: 'web-account', originalTransactionId: OTID, accountEmail: 'me@example.com', planLive: false });
    expect(w.stripe).toContain('GET subscriptions/sub_1'); // Stripe was asked, and said ended
  });
  it('switch on: a card plan the server recorded (live), or Free: planLive true from the rows, Stripe never asked', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.stripeAnswers = { '': new Error('stripe must not be asked') };
    for (const t of [{ web_app_entitlements: [{ stripe_subscription_id: 'sub_1', status: 'active' }] }, { web_app_price_groups: [{ user_id: UID, price_group: 'free' }] }]) {
      w.tables = { ...paidNotRecorded(), ...t, blocked_purchases: [ledgerRow] };
      expect((await plan()).body.blockedPurchase.planLive).toBe(true);
    }
    expect(w.stripe).toEqual([]);
  });
  it('switch on: no web row: Stripe is never asked and the rows\' answer (false) stands', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { 'ios_purchases?original_transaction_id': [purchase()], blocked_purchases: [ledgerRow] };
    w.stripeAnswers = { '': new Error('stripe must not be asked') };
    expect((await plan()).body.blockedPurchase.planLive).toBe(false);
    expect(w.stripe).toEqual([]);
  });
  it('switch on: Stripe down, or the web rows unreadable: planLive true (never "ended" on a guess), 200', async () => {
    vi.stubEnv('GUARD_CARD_FIRST', '1'); vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { ...paidNotRecorded(), blocked_purchases: [ledgerRow] };
    w.stripeAnswers = { '': new Error('stripe down') };
    let r = await plan();
    expect(r.status).toBe(200); expect(r.body.blockedPurchase.planLive).toBe(true);
    w.tables = { 'ios_purchases?original_transaction_id': [purchase()], web_app_checkout_sessions: new Error('supabase 500'), blocked_purchases: [ledgerRow] };
    w.stripe.length = 0;
    r = await plan();
    expect(r.status).toBe(200); expect(r.body.blockedPurchase.planLive).toBe(true);
    expect(w.stripe).toEqual([]);
  });
  it('switch off: today\'s planLive (false here) with exactly today\'s reads: no web row read, no Stripe', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    w.tables = { ...paidNotRecorded(), blocked_purchases: [ledgerRow] };
    w.stripeAnswers = { '': new Error('stripe must not be asked') };
    expect((await plan()).body.blockedPurchase).toEqual({ reason: 'web-account', originalTransactionId: OTID, accountEmail: 'me@example.com', planLive: false });
    expect(webRowReads(w.sb)).toEqual([]);
    expect(w.stripe).toEqual([]);
  });
});
