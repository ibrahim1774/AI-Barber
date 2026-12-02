// GUARD_CARD_FIRST (2026-12-01 fixes, A1): the double-pay paths the one-site guard left open.
//  (a) an Apple purchase ALREADY tied to the account, when the account is now a web account with a live card plan (ONE_SITE_GUARD=1 only);
//  (b) a card plan paid but not recorded yet (the web webhook has not landed): Stripe is asked, only for an account with a web row.
// Switch off: the decision and every read are exactly today's. The flows (plan check, shop setup) run the REAL checkTie + mayTakePurchase over fakes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_CHECK_TIMEOUT_MS, PLAN_GET_CARD_CHECK_TIMEOUT_MS, checkTie, mayTakePurchase, refusedPlanLive, type MayTakeDeps, type MayTakeOptions, type RefusedPlanLiveDeps, type TieCheck } from '../../lib/account/mayTake.js';
import { guardMode, type AddressRow, type GuardMode } from '../../lib/account/sites.js';
import { cardFirstOn } from '../../lib/account/cardFirst.js';
import type { ApplePurchaseFact, EntitlementFact, StripeMode, WebSiteFact } from '../../lib/account/kind.js';
import { refreshPlan, type PlanDeps } from '../../lib/ios/planFlow.js';
import { setupShop } from '../../lib/bookings/ownerFlow.js';
import { runTransfer, type TransferDeps } from '../../lib/ios/transfer.js';
import { supabasePurchases, type PurchaseRow } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import { fakePurchasesDb } from '../ios/fakePurchasesDb.js';
import { world as bookingWorld, OWNER_USER, OTID as BOOKING_OTID } from '../bookings/fakeRepo.js';

const UID = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-11-18T12:00:00Z');
const FUTURE = new Date(NOW + 30 * 86_400_000).toISOString();
const HOSTING = 'com.ibrahim1774.aibarber.hosting.monthly';

const apple = (over: Partial<ApplePurchaseFact> & { original_transaction_id: string }): ApplePurchaseFact => ({
  product_id: HOSTING, environment: 'Production', expires_at: FUTURE, revoked_at: null, taken_down_at: null, site_slug: null, published_at: null, user_id: UID, ...over,
});
const webSite = (slug: string): WebSiteFact => ({ slug, published_at: '2026-10-01T00:00:00Z', removed_at: null, taken_down_at: null });
const card: EntitlementFact = { stripe_subscription_id: 'sub_1', status: 'active', tier: 'bookings' };
const ended: EntitlementFact = { stripe_subscription_id: 'sub_0', status: 'canceled', tier: 'bookings' };
const boom = (what: string) => vi.fn(async (..._a: any[]): Promise<any> => { throw new Error(`${what} must not be read`); });

interface W {
  web?: WebSiteFact[]; purchases?: ApplePurchaseFact[];
  /** Card plan rows by Stripe mode (Production purchases read 'live', Sandbox ones 'test'). */
  ents?: Partial<Record<StripeMode, EntitlementFact[]>>;
  row?: AddressRow | null; incoming?: { user_id: string | null; environment?: string };
  keyMode?: StripeMode | null; signal?: boolean | Error; paid?: boolean | Error; tied?: boolean | Error;
}
function world(o: W = {}) {
  const incoming = { original_transaction_id: 'NEW', user_id: null as string | null, environment: 'Production', ...(o.incoming ?? {}) };
  const reads: string[] = [];
  const spies = {
    stripeMode: vi.fn(() => (o.keyMode === undefined ? 'live' : o.keyMode)),
    webSignal: vi.fn(async (_u: string, mode: StripeMode) => { reads.push(`signal:${mode}`); if (o.signal instanceof Error) throw o.signal; return o.signal ?? false; }),
    paidCardPlan: vi.fn(async (_u: string, mode: StripeMode) => { reads.push(`stripe:${mode}`); if (o.paid instanceof Error) throw o.paid; return o.paid ?? false; }),
    shopTiedTo: vi.fn(async () => { reads.push('shopTied'); if (o.tied instanceof Error) throw o.tied; return o.tied ?? false; }),
  };
  const deps: MayTakeDeps = {
    kindDeps: {
      webSites: async () => { reads.push('webSites'); return o.web ?? []; },
      applePurchases: async () => { reads.push('applePurchases'); return o.purchases ?? []; },
      entitlements: async (_u, mode) => { reads.push(`entitlements:${mode}`); return o.ents?.[mode] ?? []; },
      now: () => NOW,
    },
    env: () => 'Production',
    address: async () => { reads.push('address'); return o.row ?? null; },
    purchase: async (otid) => (otid === 'NEW' ? incoming : (o.purchases ?? []).find((p) => p.original_transaction_id === otid) ?? null) as any,
    purchaseOfSlug: async (slug) => { const p = (o.purchases ?? []).find((x) => x.site_slug === slug); return p ? { original_transaction_id: p.original_transaction_id!, user_id: p.user_id ?? null } : null; },
    ...spies,
  };
  return { deps, spies, reads };
}
const ON_1: MayTakeOptions = { cardFirst: true, guard: 'enforce' };
const ON_ALERT: MayTakeOptions = { cardFirst: true, guard: 'alert' };
const OFF_1: MayTakeOptions = { cardFirst: false, guard: 'enforce' };
const noNewReads = (s: ReturnType<typeof world>['spies']) => {
  expect(s.stripeMode).not.toHaveBeenCalled(); expect(s.webSignal).not.toHaveBeenCalled(); expect(s.paidCardPlan).not.toHaveBeenCalled(); expect(s.shopTiedTo).not.toHaveBeenCalled();
};
// The linked purchase of (a): the account's own, lapsed and then resubscribed (live again), never published from the phone.
const linked = apple({ original_transaction_id: 'NEW', site_slug: null });
const linkedWorld = (o: W = {}) => world({ purchases: [linked], incoming: { user_id: UID }, ents: { live: [card] }, ...o });

describe('cardFirstOn', () => {
  it("reads GUARD_CARD_FIRST as === '1' (unset, '0', 'true' are off)", () => {
    expect(cardFirstOn({ GUARD_CARD_FIRST: '1' })).toBe(true);
    for (const v of [undefined, '', '0', 'true', 'on']) expect(cardFirstOn({ GUARD_CARD_FIRST: v })).toBe(false);
  });
});

describe('(a) a purchase already tied to the account', () => {
  it('switch on, guard 1: a web account with a live card plan is refused web-account (plan live), only after checking no shop is already tied to it', async () => {
    const w = linkedWorld();
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toEqual({ may: false, reason: 'web-account', kind: 'web', slug: null, environment: 'Production', planLive: true });
    expect(w.spies.shopTiedTo).toHaveBeenCalledWith(UID, 'NEW');
    // The account's own web address is the slug, when it has one.
    expect(await mayTakePurchase(UID, 'NEW', linkedWorld({ web: [webSite('cuts')] }).deps, ON_1)).toMatchObject({ may: false, reason: 'web-account', slug: 'cuts', planLive: true });
  });
  it('never asks Stripe and never reads the web rows of (b) (the local card plan rows decide)', async () => {
    const w = linkedWorld({ ents: {}, signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toEqual({ may: true });
    expect(w.spies.webSignal).not.toHaveBeenCalled(); expect(w.spies.paidCardPlan).not.toHaveBeenCalled();
  });
  it('a shop of the account already tied to this purchase: allowed (nothing new is tied)', async () => {
    expect(await mayTakePurchase(UID, 'NEW', linkedWorld({ tied: true }).deps, ON_1)).toEqual({ may: true });
  });
  it('allowed as today when the account is not a web account with a live card plan', async () => {
    // Apple account: its address sits on this purchase (Apple wins over the card plan).
    expect(await mayTakePurchase(UID, 'NEW', world({ purchases: [{ ...linked, site_slug: 'apple-site' }], incoming: { user_id: UID }, ents: { live: [card] } }).deps, ON_1)).toEqual({ may: true });
    // Web address, card plan ended (no live card plan).
    expect(await mayTakePurchase(UID, 'NEW', linkedWorld({ web: [webSite('cuts')], ents: { live: [ended] } }).deps, ON_1)).toEqual({ may: true });
    // Mixed (a web address and an Apple address on another purchase): today's behaviour, never refused here.
    const mixed = linkedWorld({ web: [webSite('cuts')], purchases: [linked, apple({ original_transaction_id: 'OLD', site_slug: 'apple-site' })] });
    expect(await mayTakePurchase(UID, 'NEW', mixed.deps, ON_1)).toEqual({ may: true });
    // Nothing on the web side at all.
    expect(await mayTakePurchase(UID, 'NEW', linkedWorld({ ents: {} }).deps, ON_1)).toEqual({ may: true });
  });
  it('a Sandbox purchase never sees the live card plan (Apple Sandbox never changes a production decision)', async () => {
    const w = world({ purchases: [{ ...linked, environment: 'Sandbox' }], incoming: { user_id: UID, environment: 'Sandbox' }, ents: { live: [card] } });
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toEqual({ may: true });
    expect(w.reads).toContain('entitlements:test');
  });
  it('switch off, or the guard at alert: allowed at once, nothing is read (today)', async () => {
    for (const opts of [undefined, OFF_1, ON_ALERT, { cardFirst: true }, { cardFirst: false, guard: 'alert' as GuardMode }]) {
      const w = linkedWorld();
      expect(await mayTakePurchase(UID, 'NEW', w.deps, opts)).toEqual({ may: true });
      expect(w.reads).toEqual([]);
      noNewReads(w.spies);
    }
  });
  it('a failed account read keeps today\'s answer (allowed, no 503 for anyone); a failed shop read on a known card account throws (503 at 1)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = linkedWorld();
    w.deps.kindDeps.entitlements = boom('entitlements');
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toEqual({ may: true });
    await expect(mayTakePurchase(UID, 'NEW', linkedWorld({ tied: new Error('db') }).deps, ON_1)).rejects.toThrow('db');
    vi.restoreAllMocks();
  });
});

describe('(b) a card plan paid but not recorded yet', () => {
  it('an account with nothing recorded, a web row and a live card plan at Stripe: refused web-account (plan live, no slug)', async () => {
    const w = world({ signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toEqual({ may: false, reason: 'web-account', kind: 'web', slug: null, environment: 'Production', planLive: true });
    expect(w.spies.webSignal).toHaveBeenCalledWith(UID, 'live');
    expect(w.spies.paidCardPlan).toHaveBeenCalledWith(UID, 'live');
    // The same at alert (checkTie then only records and alerts).
    expect(await mayTakePurchase(UID, 'NEW', world({ signal: true, paid: true }).deps, ON_ALERT)).toMatchObject({ may: false, reason: 'web-account' });
  });
  it('a live Apple purchase with no address on the account does not win over a card plan: refused too', async () => {
    const w = world({ purchases: [apple({ original_transaction_id: 'OLD' })], signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toMatchObject({ may: false, reason: 'web-account', planLive: true });
  });
  it('Apple-only account (no web row): Stripe is never asked, allowed, at alert and at 1', async () => {
    for (const opts of [ON_1, ON_ALERT]) {
      const w = world({ signal: false, paid: new Error('stripe must not be asked') });
      expect(await mayTakePurchase(UID, 'NEW', w.deps, opts)).toEqual({ may: true });
      expect(w.spies.webSignal).toHaveBeenCalledTimes(1);
      expect(w.spies.paidCardPlan).not.toHaveBeenCalled();
    }
  });
  it('a failed read of the web rows counts as none: allowed, no Stripe call, no throw (never a 503 from this check)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = world({ signal: new Error('supabase 500'), paid: true });
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toEqual({ may: true });
    expect(w.spies.paidCardPlan).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
  it('a web row and Stripe cannot be asked: the error propagates (checkTie: 503 at 1, allow at alert)', async () => {
    await expect(mayTakePurchase(UID, 'NEW', world({ signal: true, paid: new Error('stripe down') }).deps, ON_1)).rejects.toThrow('stripe down');
  });
  it('a Stripe check slower than the cap throws like a Stripe error (no request hangs): 503 at 1, allow at alert', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const [mode, want] of [['enforce', { action: 'unavailable' }], ['alert', { action: 'allow' }]] as const) {
        const w = world({ signal: true });
        w.deps.paidCardPlan = vi.fn(() => new Promise<boolean>(() => {})); // Stripe never answers
        const p = checkTie(UID, 'NEW', 'shop/plan', { mode: () => mode, mayTake: (u, o, m) => mayTakePurchase(u, o, w.deps, { cardFirst: true, guard: m }), report: async () => {} });
        await vi.advanceTimersByTimeAsync(CARD_CHECK_TIMEOUT_MS + 10);
        expect(await p).toEqual(want);
      }
    } finally { vi.useRealTimers(); vi.restoreAllMocks(); }
  });
  it('a former card payer (web row, nothing live at Stripe) is allowed', async () => {
    expect(await mayTakePurchase(UID, 'NEW', world({ ents: { live: [ended] }, signal: true, paid: false }).deps, ON_1)).toEqual({ may: true });
  });
  it('Stripe is asked only in its own mode: a Sandbox purchase on a live key, or no key, reads nothing new', async () => {
    const sbx = world({ incoming: { user_id: null, environment: 'Sandbox' }, signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', sbx.deps, ON_1)).toEqual({ may: true });
    expect(sbx.spies.webSignal).not.toHaveBeenCalled(); expect(sbx.spies.paidCardPlan).not.toHaveBeenCalled();
    const noKey = world({ keyMode: null, signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', noKey.deps, ON_1)).toEqual({ may: true });
    expect(noKey.spies.webSignal).not.toHaveBeenCalled();
  });
  it('the purchase\'s own environment still decides with the switch on (B6): env() is never consulted', async () => {
    const w = world({ signal: true, paid: true });
    w.deps.env = () => { throw new Error('STRIPE_WEBAPP_SECRET_KEY missing'); };
    expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toMatchObject({ may: false, reason: 'web-account' });
  });
  it('asked only when every local check allows and a card plan could change the answer', async () => {
    // Already a web account (recorded card plan, or a web address): refused as today, Stripe never asked.
    for (const o of [{ ents: { live: [card] } }, { web: [webSite('cuts')] }] as W[]) {
      const w = world({ ...o, signal: true, paid: true });
      expect(await mayTakePurchase(UID, 'NEW', w.deps, ON_1)).toMatchObject({ may: false, reason: 'web-account' });
      expect(w.spies.paidCardPlan).not.toHaveBeenCalled();
    }
    // The account's Apple address sits on THIS purchase (Apple wins), by its purchases or by its address row: allowed, never asked.
    const own = world({ purchases: [apple({ original_transaction_id: 'NEW', site_slug: 'apple-site', user_id: UID })], signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', own.deps, ON_1)).toEqual({ may: true });
    const row: AddressRow = { user_id: UID, environment: 'Production', slug: 'apple-site', holder: 'apple', published_once: true };
    const byRow = world({ row, purchases: [apple({ original_transaction_id: 'NEW', site_slug: 'apple-site', user_id: null })], signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', byRow.deps, ON_1)).toEqual({ may: true });
    // Another Apple ID: today's refusal, never asked.
    const other = world({ purchases: [apple({ original_transaction_id: 'OLD', site_slug: 'apple-site' })], signal: true, paid: true });
    expect(await mayTakePurchase(UID, 'NEW', other.deps, ON_1)).toMatchObject({ may: false, reason: 'other-apple-id' });
    for (const w of [own, byRow, other]) expect(w.spies.paidCardPlan).not.toHaveBeenCalled();
  });
  it('switch off: no new read, today\'s answer', async () => {
    for (const opts of [undefined, OFF_1, { cardFirst: false, guard: 'alert' as GuardMode }]) {
      const w = world({ signal: true, paid: true });
      expect(await mayTakePurchase(UID, 'NEW', w.deps, opts)).toEqual({ may: true });
      noNewReads(w.spies);
    }
  });
});

// The plan GET's planLive for a refused purchase: after (b) refused with "already has a plan" (planLive true), the GET must not say "ended"
// while the card plan is paid but not recorded. The server's rows first; with the switch on, the same (b) question; unreadable = live.
describe('(b) the plan GET\'s planLive (refusedPlanLive)', () => {
  const gets = (o: { recorded?: boolean; keyMode?: StripeMode | null; signal?: boolean | Error; paid?: boolean | Error | 'hang' } = {}) => {
    const calls: string[] = [];
    const deps: RefusedPlanLiveDeps = {
      recorded: vi.fn(async (_u: string, env: string) => { calls.push(`recorded:${env}`); return o.recorded ?? false; }),
      stripeMode: vi.fn(() => (o.keyMode === undefined ? 'live' : o.keyMode)),
      webSignal: vi.fn(async (_u: string, mode: StripeMode) => { calls.push(`signal:${mode}`); if (o.signal instanceof Error) throw o.signal; return o.signal ?? false; }),
      paidCardPlan: vi.fn(async (_u: string, mode: StripeMode) => { calls.push(`stripe:${mode}`); if (o.paid === 'hang') return new Promise<boolean>(() => {}); if (o.paid instanceof Error) throw o.paid; return o.paid ?? false; }),
    };
    return { deps, calls };
  };
  it('the rows say live (a recorded card plan or Free): true, nothing else asked, switch on or off', async () => {
    for (const on of [true, false]) {
      const g = gets({ recorded: true, signal: true, paid: true });
      expect(await refusedPlanLive(UID, 'Production', g.deps, on)).toBe(true);
      expect(g.calls).toEqual(['recorded:Production']); expect(g.deps.stripeMode).not.toHaveBeenCalled();
    }
  });
  it('switch off: the rows\' answer (false), no web row read, no Stripe (today)', async () => {
    const g = gets({ signal: true, paid: true });
    expect(await refusedPlanLive(UID, 'Production', g.deps, false)).toBe(false);
    expect(g.calls).toEqual(['recorded:Production']); expect(g.deps.stripeMode).not.toHaveBeenCalled();
  });
  it('switch on: paid at Stripe, not recorded, with a web row: true (as the refusal said)', async () => {
    const g = gets({ signal: true, paid: true });
    expect(await refusedPlanLive(UID, 'Production', g.deps, true)).toBe(true);
    expect(g.calls).toEqual(['recorded:Production', 'signal:live', 'stripe:live']);
  });
  it('switch on: a web row and nothing live at Stripe: false (the plan really ended)', async () => {
    const g = gets({ signal: true, paid: false });
    expect(await refusedPlanLive(UID, 'Production', g.deps, true)).toBe(false);
  });
  it('switch on: no web row (an Apple-only account included): Stripe never asked, false', async () => {
    const g = gets({ signal: false, paid: new Error('stripe must not be asked') });
    expect(await refusedPlanLive(UID, 'Production', g.deps, true)).toBe(false);
    expect(g.deps.paidCardPlan).not.toHaveBeenCalled();
  });
  it('switch on: a key of another mode, or no key: nothing asked, the rows\' answer stands', async () => {
    for (const keyMode of ['test', null] as const) {
      const g = gets({ keyMode, signal: true, paid: true });
      expect(await refusedPlanLive(UID, 'Production', g.deps, true)).toBe(false);
      expect(g.calls).toEqual(['recorded:Production']);
    }
    const sbx = gets({ keyMode: 'test', signal: true, paid: true });
    expect(await refusedPlanLive(UID, 'Sandbox', sbx.deps, true)).toBe(true);
    expect(sbx.calls).toEqual(['recorded:Sandbox', 'signal:test', 'stripe:test']);
  });
  it('switch on: the web rows unreadable, or Stripe down: true (never "ended" on a guess), never throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const rows = gets({ signal: new Error('supabase 500'), paid: true });
      expect(await refusedPlanLive(UID, 'Production', rows.deps, true)).toBe(true);
      expect(rows.deps.paidCardPlan).not.toHaveBeenCalled();
      expect(await refusedPlanLive(UID, 'Production', gets({ signal: true, paid: new Error('stripe down') }).deps, true)).toBe(true);
    } finally { vi.restoreAllMocks(); }
  });
  it('switch on: Stripe slower than the cap: true once the cap passes, not before', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(PLAN_GET_CARD_CHECK_TIMEOUT_MS).toBeLessThan(CARD_CHECK_TIMEOUT_MS);
      let got: boolean | null = null;
      void refusedPlanLive(UID, 'Production', gets({ signal: true, paid: 'hang' }).deps, true).then((v) => { got = v; });
      await vi.advanceTimersByTimeAsync(PLAN_GET_CARD_CHECK_TIMEOUT_MS - 10);
      expect(got).toBeNull();
      await vi.advanceTimersByTimeAsync(20);
      expect(got).toBe(true);
    } finally { vi.useRealTimers(); vi.restoreAllMocks(); }
  });
});

describe('checkTie passes its own guard mode to mayTake', () => {
  it('the same mode decides (a) and the refusal', async () => {
    const mayTake = vi.fn(async () => ({ may: true as const }));
    for (const mode of ['alert', 'enforce'] as const) await checkTie(UID, 'NEW', 'x', { mode: () => mode, mayTake, report: async () => {} });
    expect(mayTake.mock.calls).toEqual([[UID, 'NEW', 'alert'], [UID, 'NEW', 'enforce']]);
  });
});

// ---- The flows, with the REAL checkTie and mayTakePurchase (the live wiring: the switch and the guard read from the environment). ----
const tieWith = (d: MayTakeDeps, report = vi.fn(async () => {})): TieCheck => (uid, otid, where) =>
  checkTie(uid, otid, where, { mode: () => guardMode(), mayTake: (u, o, m) => mayTakePurchase(u, o, d, { cardFirst: cardFirstOn(), guard: m }), report });
const envs = (guard: string, first: string) => { vi.stubEnv('ONE_SITE_GUARD', guard); vi.stubEnv('GUARD_CARD_FIRST', first); };

const P_OTID = '2000000123';
const P_TX: VerifiedTx = { originalTransactionId: P_OTID, transactionId: '2000000555', latestTransactionId: '2000000555', productId: HOSTING, environment: 'Production', expiresAt: Date.parse('2027-01-01T00:00:00Z'), revoked: false, status: 1, productPurchasedAt: NOW - 1000 };
const P_ROW = { original_transaction_id: P_OTID, product_id: HOSTING, environment: 'Production', site_slug: null, user_id: null as string | null, expires_at: '2027-01-01T00:00:00.000Z', revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null };
const SHOP = '33333333-3333-4333-8333-333333333333';
// The account's facts for the real mayTake: the purchase as the plan check stored it, a card plan (or none).
const accountDeps = (rows: Record<string, PurchaseRow>, o: { card?: boolean; signal?: boolean; paid?: boolean | Error; tied?: () => boolean } = {}) => {
  const paid = vi.fn(async () => { if (o.paid instanceof Error) throw o.paid; return o.paid ?? false; });
  const d: MayTakeDeps = {
    kindDeps: { webSites: async () => [], applePurchases: async (u) => Object.values(rows).filter((r) => r.user_id === u) as any, entitlements: async (_u, m) => (o.card && m === 'live' ? [card] : []), now: () => NOW },
    env: () => 'Production', address: async () => null,
    purchase: async (otid) => (rows[otid] ? { ...rows[otid] } : null) as any, purchaseOfSlug: async () => null,
    stripeMode: () => 'live', webSignal: async () => !!o.signal, paidCardPlan: paid, shopTiedTo: async () => (o.tied ? o.tied() : false),
  };
  return { d, paid };
};
function planWorld(o: { shopOtid?: string | null; hasShop?: boolean; rowUser?: string | null; card?: boolean; signal?: boolean; paid?: boolean | Error; shopReadFails?: boolean }) {
  const shop = { id: SHOP, ios_otid: o.shopOtid ?? null };
  const rows: Record<string, PurchaseRow> = { [P_OTID]: { ...P_ROW, user_id: o.rowUser ?? null } as any };
  const shopRead = vi.fn(() => { if (o.shopReadFails) throw new Error('ab_shops 500'); return shop.ios_otid === P_OTID; });
  const acct = accountDeps(rows, { ...o, tied: shopRead });
  const report = vi.fn(async () => {});
  const tie = vi.fn(tieWith(acct.d, report));
  const deps: PlanDeps = {
    getUser: vi.fn(async () => ({ id: UID, email: 'me@example.com', fullName: null })),
    shopByOwner: vi.fn(async () => (o.hasShop === false ? null : { ...shop })),
    purchase: vi.fn(async (otid: string) => (rows[otid] ? { ...rows[otid] } : null)),
    verify: vi.fn(async () => P_TX), upsertVerified: vi.fn(async () => ({ ...rows[P_OTID] })),
    setShopOtid: vi.fn(async (_id: string, otid: string | null) => { shop.ios_otid = otid; return 'ok' as const; }),
    setUserIfUnlinked: vi.fn(async (otid: string, uid: string) => { if (rows[otid].user_id) return false; rows[otid].user_id = uid; return true; }),
    now: () => NOW, tie: tie as unknown as TieCheck,
  };
  return { deps, shop, rows, tie, report, paid: acct.paid, shopRead };
}
const refresh = (deps: PlanDeps) => refreshPlan('Bearer x', { transactionId: '2000000555' }, deps) as Promise<{ status: number; body: any }>;

describe('plan check (POST /api/shop/plan) with the real guard', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  it('(a) switch on, guard 1: an own linked purchase on a card account is not tied to the shop; the answer carries blockedPurchase (web-account, plan live)', async () => {
    envs('1', '1');
    const w = planWorld({ rowUser: UID, card: true });
    const r = await refresh(w.deps);
    expect(r.status).toBe(200);
    expect(w.deps.setShopOtid).not.toHaveBeenCalled();
    expect(w.shop.ios_otid).toBeNull();
    expect(r.body.blockedPurchase).toEqual({ reason: 'web-account', originalTransactionId: P_OTID, accountEmail: 'me@example.com', planLive: true });
    expect(w.report).toHaveBeenCalledWith(expect.objectContaining({ otid: P_OTID, uid: UID, reason: 'web-account', email: true, where: 'shop/plan' }));
  });
  it('(a) switch off (guard 1), or guard alert (switch on): the shop is tied as today', async () => {
    for (const [g, f] of [['1', ''], ['alert', '1'], ['alert', '']]) {
      envs(g, f);
      const w = planWorld({ rowUser: UID, card: true });
      const r = await refresh(w.deps);
      expect(r.status).toBe(200);
      expect(w.shop.ios_otid).toBe(P_OTID);
      expect('blockedPurchase' in r.body).toBe(false);
      expect(w.report).not.toHaveBeenCalled();
    }
  });
  it('(a) a shop that already points at the linked purchase is never asked, switch on or off (nothing new is tied)', async () => {
    for (const f of ['1', '']) {
      envs('1', f);
      const w = planWorld({ shopOtid: P_OTID, rowUser: UID, card: true });
      expect((await refresh(w.deps)).status).toBe(200);
      expect(w.tie).not.toHaveBeenCalled();
    }
  });
  it('(a) no shop: an own linked purchase is never asked (refreshNoShop ties nothing new), switch on', async () => {
    envs('1', '1');
    const w = planWorld({ hasShop: false, rowUser: UID, card: true });
    expect((await refresh(w.deps)).status).toBe(200);
    expect(w.tie).not.toHaveBeenCalled();
  });
  it('(a) switch on, guard 1: the shop-link read fails on a card account: 503 temporarily-unavailable, nothing tied, nothing recorded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    envs('1', '1');
    const w = planWorld({ rowUser: UID, card: true, shopReadFails: true });
    const r = await refresh(w.deps);
    expect(r).toEqual({ status: 503, body: { error: 'temporarily-unavailable' } });
    expect(w.shopRead).toHaveBeenCalled();
    expect(w.deps.setShopOtid).not.toHaveBeenCalled(); expect(w.shop.ios_otid).toBeNull();
    expect(w.report).not.toHaveBeenCalled();
  });
  it('(a) the shop-link read is reached only for a web account with a live card plan: an account without one, or the guard at alert, is tied as today even when that read would fail', async () => {
    for (const [g, card] of [['1', false], ['alert', true]] as const) {
      envs(g, '1');
      const w = planWorld({ rowUser: UID, card, shopReadFails: true });
      const r = await refresh(w.deps);
      expect(r.status).toBe(200);
      expect(w.shopRead).not.toHaveBeenCalled();
      expect(w.shop.ios_otid).toBe(P_OTID);
    }
  });
  it('(b) switch on, guard 1: paid at Stripe, webhook not landed: nothing tied, blockedPurchase; at alert: tied as today', async () => {
    envs('1', '1');
    const w = planWorld({ signal: true, paid: true });
    const r = await refresh(w.deps);
    expect(r.status).toBe(200);
    expect(w.rows[P_OTID].user_id).toBeNull(); expect(w.shop.ios_otid).toBeNull();
    expect(r.body.blockedPurchase).toMatchObject({ reason: 'web-account', planLive: true });
    envs('alert', '1');
    const a = planWorld({ signal: true, paid: true });
    expect((await refresh(a.deps)).status).toBe(200);
    expect(a.rows[P_OTID].user_id).toBe(UID); expect(a.shop.ios_otid).toBe(P_OTID);
    expect(a.report).toHaveBeenCalledWith(expect.objectContaining({ reason: 'web-account', email: false }));
  });
  it('(b) a web row and Stripe down: 503 at 1 with nothing tied (shop and no shop); tied at alert', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    envs('1', '1');
    for (const hasShop of [true, false]) {
      const w = planWorld({ hasShop, signal: true, paid: new Error('stripe down') });
      expect((await refresh(w.deps)).status).toBe(503);
      expect(w.rows[P_OTID].user_id).toBeNull(); expect(w.deps.setShopOtid).not.toHaveBeenCalled();
    }
    envs('alert', '1');
    const a = planWorld({ signal: true, paid: new Error('stripe down') });
    expect((await refresh(a.deps)).status).toBe(200);
    expect(a.rows[P_OTID].user_id).toBe(UID);
  });
  it('(b) Apple-only caller (no web row): Stripe is never asked and it is never a 503, at alert and at 1, shop or not', async () => {
    for (const g of ['alert', '1']) for (const hasShop of [true, false]) {
      envs(g, '1');
      const w = planWorld({ hasShop, signal: false, paid: new Error('stripe must not be asked') });
      const r = await refresh(w.deps);
      expect(r.status).toBe(200);
      expect(w.paid).not.toHaveBeenCalled();
      expect(w.rows[P_OTID].user_id).toBe(UID);
    }
  });
});

describe('shop setup (POST /api/shop/setup) with the real guard', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  const body = { siteId: '44444444-4444-4444-8444-444444444444', name: 'Kings Cuts', timezone: 'America/Chicago', address: '9 Elm', phone: '555-0100', transactionId: '2000000555', services: [] };
  function setup(shopOtid: string | null, o: { shopReadFails?: boolean } = {}) {
    const w = bookingWorld({ shop: { ios_otid: shopOtid } });
    w.state.purchases[BOOKING_OTID] = { ...w.state.purchases[BOOKING_OTID], user_id: OWNER_USER, product_id: HOSTING, revoked_at: null, taken_down_at: null, site_slug: null } as any;
    const rows: Record<string, PurchaseRow> = { [BOOKING_OTID]: { ...P_ROW, original_transaction_id: BOOKING_OTID, user_id: OWNER_USER } as any };
    const acct = accountDeps(rows, { card: true, tied: () => { if (o.shopReadFails) throw new Error('ab_shops 500'); return w.state.shops.some((s: any) => s.owner_id === OWNER_USER && s.ios_otid === BOOKING_OTID); } });
    w.deps.tie = tieWith(acct.d);
    return w;
  }
  it('(a) switch on, guard 1: the shop is set up but not tied to the own linked purchase (purchaseLinked false)', async () => {
    envs('1', '1');
    const w = setup(null);
    const r: any = await setupShop('Bearer owner-jwt', body, w.deps);
    expect(r.status).toBe(200);
    expect(r.body.shop.purchaseLinked).toBe(false);
    expect(w.shop().ios_otid).toBeNull();
  });
  it('(a) a shop already tied to that purchase stays tied and is allowed (no refusal, nothing new)', async () => {
    envs('1', '1');
    const w = setup(BOOKING_OTID);
    const r: any = await setupShop('Bearer owner-jwt', body, w.deps);
    expect(r.status).toBe(200);
    expect(r.body.shop.purchaseLinked).toBe(true);
    expect(w.shop().ios_otid).toBe(BOOKING_OTID);
  });
  it('(a) switch on, guard 1: the shop-link read fails on a card account: 503 temporarily-unavailable and the shop stays untied', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    envs('1', '1');
    const w = setup(null, { shopReadFails: true });
    const r: any = await setupShop('Bearer owner-jwt', body, w.deps);
    expect(r).toEqual({ status: 503, body: { error: 'temporarily-unavailable' } });
    expect(w.shop().ios_otid).toBeNull();
  });
  it('(a) switch off: tied as today', async () => {
    envs('1', '');
    const w = setup(null);
    const r: any = await setupShop('Bearer owner-jwt', body, w.deps);
    expect(r.body.shop.purchaseLinked).toBe(true);
    expect(w.shop().ios_otid).toBe(BOOKING_OTID);
  });
});

describe('transfer: a purchase already linked to the caller never reaches the check', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('switch on, guard 1: 200 linked, tie never asked', async () => {
    envs('1', '1');
    const A = 'bbbbbbbb-2222-4222-8222-222222222222';
    const db = fakePurchasesDb([{ ...P_ROW, user_id: A }]);
    const tie = vi.fn(async () => ({ action: 'refuse' as const, reason: 'web-account' as const, slug: '' }));
    const deps: TransferDeps = {
      verify: async () => P_TX, repo: supabasePurchases(db.client), userOf: async () => ({ id: A }), allow: async () => true, now: () => NOW,
      shopSummary: async () => ({ hasShop: false }), shopOf: async () => null,
      intents: { begin: async () => {}, find: async () => null, pendingFor: async () => [], pendingFrom: async () => [], pendingForOtid: async () => [], finish: async () => {}, cancel: async () => {} } as any,
      moveBusiness: async () => {}, decodeProof: async () => ({}) as any, bundleId: 'com.ibrahim1774.aibarber', requireProof: false, ownerToken: (o, t) => `tok:${o}:${t}`, tie,
    };
    expect(await runTransfer({ transactionId: '1' }, deps, { authorization: 'Bearer ta' })).toEqual({ status: 200, body: { moved: false, linked: true } });
    expect(tie).not.toHaveBeenCalled();
  });
});

