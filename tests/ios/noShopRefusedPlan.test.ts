// H130: an account with no shop that already pays (its own live Apple purchase, or a web plan) buys an upgrade with a second Apple ID.
// The one-site guard refuses the tie (ONE_SITE_GUARD=1), and POST /api/shop/plan answered an EMPTY plan (no tier, nothing active), so the app
// unlocked or showed a wrong card while the server kept the account's real plan. With NO_SHOP_REFUSED_KEEPS_PLAN=1 the refused POST answers what
// GET answers for that account (its own newest live purchase, else its web plan), plus the blockedPurchase fields as before.
// At ONE_SITE_GUARD=alert the guard never refuses, so nothing changes there. Switch off: exactly today's answer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPlan, refreshPlan, type PlanDeps } from '../../lib/ios/planFlow.js';
import { checkTie, type MayTake, type TieCheck } from '../../lib/account/mayTake.js';
import { guardMode } from '../../lib/account/sites.js';
import type { PurchaseRow } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';

const NOW = 1_800_000_000_000;
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const NEW = '2000000123'; // the second Apple ID's purchase
const OWN = '2000000777'; // the account's own Apple purchase (first Apple ID)
const BOOKINGS = 'com.ibrahim1774.aibarber.bookings.monthly';
const STORE = 'com.ibrahim1774.aibarber.store.monthly';
const EXPIRES = new Date(NOW + 20 * 86_400_000).toISOString();
const base = { product_id: STORE, environment: 'Production', site_slug: null, user_id: null, expires_at: EXPIRES, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null };
const newRow = (): PurchaseRow => ({ ...base, original_transaction_id: NEW } as any);
const ownRow = (): PurchaseRow => ({ ...base, original_transaction_id: OWN, product_id: BOOKINGS, user_id: USER, site_slug: 'fresh-cuts', published_at: '2026-10-01T00:00:00Z' } as any);
const webRow = (): PurchaseRow => ({ ...base, original_transaction_id: 'sub_web1', product_id: BOOKINGS, user_id: USER } as any);
const TX: VerifiedTx = { originalTransactionId: NEW, transactionId: '2000000555', latestTransactionId: '2000000555', productId: STORE, environment: 'Production', expiresAt: Date.parse(EXPIRES), revoked: false, status: 1, productPurchasedAt: NOW - 1000 };

const refusing = (reason: 'other-apple-id' | 'web-account'): MayTake => ({ may: false, reason, kind: reason === 'web-account' ? 'web' : 'apple', slug: 'fresh-cuts', environment: 'Production', ...(reason === 'web-account' ? { planLive: true } : {}) });
/** The real checkTie (reads ONE_SITE_GUARD through guardMode) over a refusing decision. */
const tieFor = (reason: 'other-apple-id' | 'web-account'): TieCheck => (u, o, w) => checkTie(u, o, w, { mode: () => guardMode(), mayTake: async () => refusing(reason), report: async () => {} });

function deps(o: { own?: PurchaseRow[] | 'throws'; web?: PurchaseRow | null | 'throws'; reason?: 'other-apple-id' | 'web-account' } = {}) {
  const rows: Record<string, PurchaseRow> = { [NEW]: newRow() };
  const d: PlanDeps = {
    getUser: vi.fn(async () => ({ id: USER, email: 'sam@example.com', fullName: null })),
    shopByOwner: vi.fn(async () => null),
    purchase: vi.fn(async (otid: string) => (rows[otid] ? { ...rows[otid] } : null)),
    purchasesOfUser: vi.fn(async () => { if (o.own === 'throws') throw new Error('db'); return (o.own ?? []).map((r) => ({ ...r })); }),
    webEntitlementOf: vi.fn(async () => { if (o.web === 'throws') throw new Error('db'); return o.web ?? null; }),
    verify: vi.fn(async () => TX),
    upsertVerified: vi.fn(async () => ({ ...rows[NEW] })),
    setShopOtid: vi.fn(async () => 'ok' as const),
    setUserIfUnlinked: vi.fn(async (otid: string, uid: string) => { if (rows[otid].user_id) return false; rows[otid].user_id = uid; return true; }),
    now: () => NOW,
    tie: tieFor(o.reason ?? 'other-apple-id'),
  };
  return { d, rows };
}
const post = (d: PlanDeps) => refreshPlan('Bearer x', { transactionId: '2000000555' }, d);
const withoutBlocked = (b: any) => { const { blockedPurchase: _b, blockedPurchaseChecked: _c, ...rest } = b; return rest; };
const EMPTY = { linked: false, tier: null, entitlements: { hosting: false, bookings: false, store: false }, active: false, expiresAt: null, takenDownAt: null, revoked: false, purchaseAccount: null };

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H130: a refused tie with no shop answers the plan GET gives (NO_SHOP_REFUSED_KEEPS_PLAN)', () => {
  it('reproduced, switch off, ONE_SITE_GUARD=1: the refused POST answers an empty plan although the account pays (today)', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const { d, rows } = deps({ own: [ownRow()] });
    const r = await post(d);
    expect(r.status).toBe(200);
    expect(withoutBlocked(r.body)).toEqual(EMPTY);
    expect((r.body as any).blockedPurchase).toMatchObject({ reason: 'other-apple-id', originalTransactionId: NEW });
    expect(rows[NEW].user_id).toBeNull();
    // ...while GET answers the account's own Bookings plan.
    expect(((await getPlan('Bearer x', d)).body as any)).toMatchObject({ tier: 'bookings', active: true, purchaseAccount: 'self' });
  });

  it('on, ONE_SITE_GUARD=1: the refused POST answers exactly what GET answers (own live purchase), plus the blocked fields; nothing tied', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    vi.stubEnv('NO_SHOP_REFUSED_KEEPS_PLAN', '1');
    const { d, rows } = deps({ own: [ownRow()] });
    const r = await post(d);
    const g = await getPlan('Bearer x', d);
    expect(r.status).toBe(200);
    expect(withoutBlocked(r.body)).toEqual(g.body);
    expect(r.body).toMatchObject({ linked: false, tier: 'bookings', active: true, purchaseAccount: 'self', entitlements: { hosting: true, bookings: true, store: false } });
    expect((r.body as any).blockedPurchase).toEqual({ reason: 'other-apple-id', originalTransactionId: NEW, accountEmail: 'sam@example.com' });
    expect((r.body as any).blockedPurchaseChecked).toBe(true);
    expect(rows[NEW].user_id).toBeNull();
    expect(d.setUserIfUnlinked).not.toHaveBeenCalled();
  });

  it('on, ONE_SITE_GUARD=1: a web payer with no Apple purchase gets its web plan (WEB_APP_ENTITLEMENTS=1), as GET', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    vi.stubEnv('NO_SHOP_REFUSED_KEEPS_PLAN', '1');
    vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
    const { d } = deps({ web: webRow(), reason: 'web-account' });
    const r = await post(d);
    expect(withoutBlocked(r.body)).toEqual((await getPlan('Bearer x', d)).body);
    expect(r.body).toMatchObject({ linked: false, tier: 'bookings', active: true, purchaseAccount: 'self' });
    expect((r.body as any).blockedPurchase).toMatchObject({ reason: 'web-account' });
  });

  it('on, ONE_SITE_GUARD=1: an account with no plan at all still answers the empty plan', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    vi.stubEnv('NO_SHOP_REFUSED_KEEPS_PLAN', '1');
    const { d } = deps({});
    expect(withoutBlocked((await post(d)).body)).toEqual(EMPTY);
  });

  it('on, ONE_SITE_GUARD=1: a failed read of the account\'s plan falls back to today\'s empty plan, never a 5xx', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    vi.stubEnv('NO_SHOP_REFUSED_KEEPS_PLAN', '1');
    vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const o of [{ own: 'throws' as const }, { web: 'throws' as const }]) {
      const r = await post(deps(o).d);
      expect(r.status).toBe(200);
      expect(withoutBlocked(r.body)).toEqual(EMPTY);
      expect((r.body as any).blockedPurchase).toMatchObject({ reason: 'other-apple-id' });
    }
  });

  it('on, ONE_SITE_GUARD=alert: the guard never refuses, so the purchase is tied as before', async () => {
    vi.stubEnv('ONE_SITE_GUARD', 'alert');
    vi.stubEnv('NO_SHOP_REFUSED_KEEPS_PLAN', '1');
    const { d, rows } = deps({ own: [ownRow()] });
    const r = await post(d);
    expect(rows[NEW].user_id).toBe(USER);
    expect(r.body).toMatchObject({ tier: 'store', active: true, purchaseAccount: 'self' });
    expect((r.body as any).blockedPurchase).toBeUndefined();
  });

  it('switch read as === "1": any other value keeps today\'s empty answer', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    for (const v of ['0', 'true']) {
      vi.stubEnv('NO_SHOP_REFUSED_KEEPS_PLAN', v);
      expect(withoutBlocked((await post(deps({ own: [ownRow()] }).d)).body)).toEqual(EMPTY);
    }
  });
});
