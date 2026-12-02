// H1 (PLAN_MATCHES_GATE): a shop still tied to an Apple purchase that is not live. With GATE_ANY_SOURCE=1 the Bookings and Store gates
// (lib/webApp/entitlementGate.ts gateRow) fall back to the owner's live web plan; the plan answer (GET and POST /api/shop/plan) now shows
// the same plan. Switch off, GATE_ANY_SOURCE off, or anything the gates would not use: exactly the old answer.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { getPlan, refreshPlan, type PlanDeps } from '../../lib/ios/planFlow.js';
import { gateRow } from '../../lib/webApp/entitlementGate.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import type { PurchaseRow } from '../../lib/ios/purchases.js';

const P = 'com.ibrahim1774.aibarber.';
const NOW = Date.now();
const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const SHOP = '33333333-3333-4333-8333-333333333333';
const OTID = '2000000123456789';
const AUTH = 'Bearer owner-jwt';

// Lapsed in a way that does not depend on the clock (gateRow reads the real clock): revoked, or taken down.
const apple = (over: Partial<PurchaseRow> = {}): PurchaseRow => ({
  original_transaction_id: OTID, product_id: `${P}bookings.monthly`, environment: 'Production',
  site_slug: null, user_id: USER, expires_at: '2020-01-01T00:00:00.000Z', revoked_at: null, last_notification: null,
  published_at: null, taken_down_at: '2020-02-01T00:00:00.000Z', lapse_checked_at: null, ...over,
});
const liveApple = (over: Partial<PurchaseRow> = {}) => apple({ taken_down_at: null, expires_at: '2099-01-01T00:00:00.000Z', ...over });
const web = (over: Partial<PurchaseRow> = {}): PurchaseRow => ({
  original_transaction_id: 'web:sub_1', product_id: `${P}store.monthly`, environment: 'Production', site_slug: null, user_id: USER,
  expires_at: '2099-01-01T00:00:00.000Z', revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, ...over,
});

function fakes(o: { otid?: string | null; row?: PurchaseRow | null; web?: PurchaseRow | null | Error; verified?: VerifiedTx } = {}) {
  const shop = { id: SHOP, ios_otid: o.otid === undefined ? OTID : o.otid };
  const rows: Record<string, PurchaseRow> = {};
  const r = o.row === undefined ? apple() : o.row;
  if (r) rows[r.original_transaction_id] = r;
  const deps: PlanDeps = {
    getUser: vi.fn(async (jwt: string) => (jwt === 'owner-jwt' ? { id: USER, email: 'a@b.co', fullName: null } : null)),
    shopByOwner: vi.fn(async (uid: string) => (uid === USER ? { ...shop } : null)),
    purchase: vi.fn(async (otid: string) => (rows[otid] ? { ...rows[otid] } : null)),
    verify: vi.fn(async () => o.verified ?? ({ originalTransactionId: OTID, transactionId: '2000000555', productId: `${P}bookings.monthly`, environment: 'Production', expiresAt: Date.parse('2020-01-01T00:00:00.000Z'), revoked: false, status: 2 } as VerifiedTx)),
    upsertVerified: vi.fn(async (tx: VerifiedTx) => ({ ...(rows[tx.originalTransactionId] ?? apple({ original_transaction_id: tx.originalTransactionId })) })),
    setShopOtid: vi.fn(async (_id: string, otid: string | null) => { shop.ios_otid = otid; return 'ok' as const; }),
    setUserIfUnlinked: vi.fn(async () => false),
    webEntitlementOf: vi.fn(async () => { const w = o.web === undefined ? web() : o.web; if (w instanceof Error) throw w; return w ? { ...w } : null; }),
    now: () => NOW,
  };
  return { deps, shop };
}

const on = () => { vi.stubEnv('PLAN_MATCHES_GATE', '1'); vi.stubEnv('GATE_ANY_SOURCE', '1'); };
beforeEach(() => vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'));
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const NONE = { hosting: false, bookings: false, store: false };
/** Today's answer for a shop tied to the lapsed purchase. */
const oldBody = {
  linked: true, tier: 'bookings', entitlements: NONE, active: false, expiresAt: '2020-01-01T00:00:00.000Z',
  takenDownAt: '2020-02-01T00:00:00.000Z', revoked: false, purchaseAccount: 'self',
};

describe('GET /api/shop/plan, shop tied to an Apple purchase that is not live, owner pays on the web', () => {
  it('on: the plan answer is the web plan the gates use, in the same shape as for a shop with no Apple link', async () => {
    on();
    const tied = fakes();
    const r = await getPlan(AUTH, tied.deps);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      linked: false, tier: 'store', entitlements: { hosting: true, bookings: true, store: true }, active: true,
      expiresAt: '2099-01-01T00:00:00.000Z', takenDownAt: null, revoked: false, purchaseAccount: 'self',
    });
    // The same body a shop with no Apple link gets for the same web plan.
    const unlinked = fakes({ otid: null });
    expect((await getPlan(AUTH, unlinked.deps)).body).toEqual(r.body);
    // And it is exactly the row the gates use.
    const g = await gateRow({ purchase: tied.deps.purchase, webEntitlementOf: tied.deps.webEntitlementOf }, { ios_otid: OTID, owner_id: USER });
    expect(g).toEqual(web());
  });

  it('on: a Free web plan (the in-memory free row) is shown as the gates use it', async () => {
    on();
    const free = web({ original_transaction_id: `web:free:${USER}`, product_id: `${P}bookings.yearly` });
    const r = await getPlan(AUTH, fakes({ web: free }).deps);
    expect(r.body).toMatchObject({ tier: 'bookings', active: true, entitlements: { hosting: true, bookings: true, store: false }, purchaseAccount: 'self', linked: false });
  });

  it('on: a revoked Apple purchase is looked past too', async () => {
    on();
    const r = await getPlan(AUTH, fakes({ row: apple({ taken_down_at: null, revoked_at: '2020-03-01T00:00:00.000Z' }) }).deps);
    expect(r.body).toMatchObject({ tier: 'store', active: true });
  });

  it('on: the tied purchase row is missing: the gates fall back, so does the answer', async () => {
    on();
    const r = await getPlan(AUTH, fakes({ row: null }).deps);
    expect(r.body).toMatchObject({ tier: 'store', active: true, linked: false });
  });

  it('on: a tied purchase linked to ANOTHER account that is not live: the owner\'s own web plan (what the gates use), no move hint', async () => {
    on();
    const r = await getPlan(AUTH, fakes({ row: apple({ user_id: OTHER }) }).deps);
    expect(r.body).toMatchObject({ tier: 'store', active: true, purchaseAccount: 'self' });
    expect(r.body).not.toHaveProperty('ownerHint');
  });

  it('on, with ACCOUNT_PLAN_V2: an Apple account (lapsed holder) that pays a card plan sees the card plan; the kind stays apple', async () => {
    on();
    vi.stubEnv('ACCOUNT_PLAN_V2', '1');
    const { deps } = fakes({ row: apple({ site_slug: 'fresh-cuts', published_at: '2026-01-01T00:00:00.000Z' }) });
    deps.accountPlan = vi.fn(async () => ({ kind: 'apple', source: 'stripe', status: 'active', site: { slug: 'fresh-cuts', url: 'https://fresh-cuts.vercel.app', holder: 'apple' }, legacy: false, holderPurchaseEnded: true, siteMode: 'device' }) as any);
    const r = await getPlan(AUTH, deps);
    expect(r.body).toMatchObject({ tier: 'store', active: true, kind: 'apple', capabilities: { siteMode: 'device' } });
  });

  const unchanged: Array<[string, () => void, Parameters<typeof fakes>[0]]> = [
    ['switch off', () => vi.stubEnv('GATE_ANY_SOURCE', '1'), {}],
    ['switch on, GATE_ANY_SOURCE off', () => vi.stubEnv('PLAN_MATCHES_GATE', '1'), {}],
    ['switch set to something other than 1', () => { vi.stubEnv('PLAN_MATCHES_GATE', 'true'); vi.stubEnv('GATE_ANY_SOURCE', '1'); }, {}],
    ['on, WEB_APP_ENTITLEMENTS off', () => { on(); vi.stubEnv('WEB_APP_ENTITLEMENTS', ''); }, {}],
    ['on, the web plan has ended', on, { web: web({ taken_down_at: '2020-01-01T00:00:00.000Z' }) }],
    ['on, no web plan', on, { web: null }],
  ];
  for (const [name, setup, opts] of unchanged) {
    it(`${name}: today's answer`, async () => {
      setup();
      const r = await getPlan(AUTH, fakes(opts).deps);
      expect(r.body).toEqual(oldBody);
    });
  }

  it('switch off: the web plan is never read for a tied shop', async () => {
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    const { deps } = fakes();
    await getPlan(AUTH, deps);
    expect(deps.webEntitlementOf).not.toHaveBeenCalled();
  });

  it('on, the web read fails: today\'s answer (logged), never a 5xx', async () => {
    on();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await getPlan(AUTH, fakes({ web: new Error('db down') }).deps);
    expect(r.status).toBe(200);
    expect(r.body).toEqual(oldBody);
    expect(err).toHaveBeenCalled();
  });

  it('on: a LIVE tied Apple purchase is never looked past, even with GATE_BEST_SOURCE and a higher web tier (contract 6d: the plan answer does not change for it)', async () => {
    on();
    vi.stubEnv('GATE_BEST_SOURCE', '1');
    const { deps } = fakes({ row: liveApple() });
    const r = await getPlan(AUTH, deps);
    expect(r.body).toMatchObject({ tier: 'bookings', active: true, linked: true });
    expect(deps.webEntitlementOf).not.toHaveBeenCalled();
  });

  it('on: a shop with no Apple link is unchanged (the web branch as before)', async () => {
    const before = await getPlan(AUTH, fakes({ otid: null }).deps);
    on();
    expect((await getPlan(AUTH, fakes({ otid: null }).deps)).body).toEqual(before.body);
  });
});

describe('POST /api/shop/plan: "the current plan comes back" answers follow the same rule', () => {
  it('an Apple transaction that is not active: on, the web plan the gates use; off, today\'s answer', async () => {
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    const off = await refreshPlan(AUTH, { transactionId: '2000000555' }, fakes().deps);
    expect(off.body).toEqual(oldBody);
    on();
    const r = await refreshPlan(AUTH, { transactionId: '2000000555' }, fakes().deps);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ tier: 'store', active: true, linked: false, purchaseAccount: 'self' });
  });

  // A live purchase on another Apple ID (o-new) while the shop is still tied to the lapsed one: the tie point (ONE_SITE_GUARD) decides.
  const NEW = 'o-new';
  const newTx = { originalTransactionId: NEW, transactionId: '2000000777', productId: `${P}bookings.monthly`, environment: 'Production', expiresAt: Date.parse('2099-01-01T00:00:00.000Z'), revoked: false, status: 1 } as VerifiedTx;
  const withNewPurchase = (tie: PlanDeps['tie']) => {
    const f = fakes({ verified: newTx });
    const lapsed = apple();
    const fresh = liveApple({ original_transaction_id: NEW, user_id: null });
    f.deps.purchase = vi.fn(async (otid: string) => (otid === OTID ? { ...lapsed } : otid === NEW ? { ...fresh } : null));
    f.deps.upsertVerified = vi.fn(async () => ({ ...fresh }));
    f.deps.setUserIfUnlinked = vi.fn(async () => true);
    f.deps.tie = tie;
    return f;
  };
  const refuse = vi.fn(async () => ({ action: 'refuse' as const, reason: 'web-account' as const, slug: '', planLive: true }));
  const allow = vi.fn(async () => ({ action: 'allow' as const }));

  it('ONE_SITE_GUARD=1, the tie is refused (the current plan comes back with blockedPurchase): on, the web plan; off, today\'s answer', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    const off = withNewPurchase(refuse);
    const r0 = await refreshPlan(AUTH, { transactionId: '2000000777' }, off.deps);
    expect(r0.body).toEqual({ ...oldBody, blockedPurchaseChecked: true, blockedPurchase: { reason: 'web-account', originalTransactionId: NEW, accountEmail: 'a@b.co', planLive: true } });
    on();
    const f = withNewPurchase(refuse);
    const r = await refreshPlan(AUTH, { transactionId: '2000000777' }, f.deps);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      linked: false, tier: 'store', entitlements: { hosting: true, bookings: true, store: true }, active: true, expiresAt: '2099-01-01T00:00:00.000Z', takenDownAt: null, revoked: false, purchaseAccount: 'self',
      blockedPurchaseChecked: true, blockedPurchase: { reason: 'web-account', originalTransactionId: NEW, accountEmail: 'a@b.co', planLive: true },
    });
    expect(f.deps.setShopOtid).not.toHaveBeenCalled();
  });

  it('ONE_SITE_GUARD=alert, the tie is allowed (alert only records): the new live purchase is tied and shown, as today, switch on or off', async () => {
    vi.stubEnv('ONE_SITE_GUARD', 'alert');
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    const off = withNewPurchase(allow);
    const r0 = await refreshPlan(AUTH, { transactionId: '2000000777' }, off.deps);
    on();
    const f = withNewPurchase(allow);
    const r = await refreshPlan(AUTH, { transactionId: '2000000777' }, f.deps);
    expect(r.body).toEqual(r0.body);
    expect(r.body).toMatchObject({ linked: true, tier: 'bookings', active: true, purchaseAccount: 'self' });
    expect(f.deps.setShopOtid).toHaveBeenCalledWith(SHOP, NEW);
    expect(f.deps.webEntitlementOf).not.toHaveBeenCalled();
  });

  it('a live, just-verified purchase is answered as before', async () => {
    on();
    const live = liveApple();
    const { deps } = fakes({ row: live, verified: { originalTransactionId: OTID, transactionId: '2000000555', productId: `${P}bookings.monthly`, environment: 'Production', expiresAt: Date.parse('2099-01-01T00:00:00.000Z'), revoked: false, status: 1 } as VerifiedTx });
    const r = await refreshPlan(AUTH, { transactionId: '2000000555' }, deps);
    expect(r.body).toMatchObject({ tier: 'bookings', active: true, linked: true });
    expect(deps.webEntitlementOf).not.toHaveBeenCalled();
  });
});
