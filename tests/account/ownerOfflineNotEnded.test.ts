// H2 (OWNER_OFFLINE_NOT_ENDED): an Apple purchase whose owner used "Take my website offline" (removed_at + taken_down_at) has not ENDED while
// Apple still bills it. The plan answer's holderPurchaseEnded and /me viewOnly.planActive stop saying so; viewOnly says the site is offline.
// The gates are unchanged (taking the site offline pauses Bookings and Store). Switch off: every answer exactly as before.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { accountKindReading, type ApplePurchaseFact, type EntitlementFact, type WebSiteFact } from '../../lib/account/kind.js';
import { accountPlan, type PlanDeps } from '../../lib/account/plan.js';
import { viewOnlyOf, type ViewOnlyDeps } from '../../lib/account/webViewOnly.js';
import { offlineByOwnerStillPaid } from '../../lib/account/ownerOffline.js';
import { purchaseLive, GRACE_MS } from '../../lib/ios/lapse.js';

const P = 'com.ibrahim1774.aibarber.';
const NOW = Date.parse('2026-12-02T12:00:00Z');
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const UID = '11111111-1111-4111-8111-111111111111';

const holder = (o: Partial<ApplePurchaseFact> = {}): ApplePurchaseFact => ({
  original_transaction_id: '2000000000001', product_id: `${P}bookings.monthly`, environment: 'Production', user_id: UID,
  site_slug: 'fresh-cuts', published_at: iso(NOW - 30 * DAY), expires_at: iso(NOW + 20 * DAY), revoked_at: null, taken_down_at: null, removed_at: null, last_notification: null, ...o,
});
// "Take my website offline": removed_at and taken_down_at stamped together; Apple keeps billing (expiry in the future).
const offline = (o: Partial<ApplePurchaseFact> = {}) => holder({ removed_at: iso(NOW - DAY), taken_down_at: iso(NOW - DAY), ...o });

function deps(apple: ApplePurchaseFact[], o: { cards?: EntitlementFact[]; sites?: WebSiteFact[] } = {}): ViewOnlyDeps & PlanDeps {
  return {
    webSites: async () => o.sites ?? [], applePurchases: async () => apple, entitlements: async () => o.cards ?? [], now: () => NOW,
    isFree: async () => false, legacyOwner: async () => false, oldDraft: async () => false,
  };
}
const on = () => vi.stubEnv('OWNER_OFFLINE_NOT_ENDED', '1');
afterEach(() => vi.unstubAllEnvs());

describe('the plan answer (lib/account/plan.ts)', () => {
  it('taken offline by its owner, still billing: on, not ended and offline; off, ended as today and no new key', async () => {
    const off = await accountPlan(UID, 'Production', deps([offline()]));
    expect(off.holderPurchaseEnded).toBe(true);
    expect(off).not.toHaveProperty('holderOffline');
    on();
    const p = await accountPlan(UID, 'Production', deps([offline()]));
    expect(p.holderPurchaseEnded).toBe(false);
    expect(p.holderOffline).toBe(true);
    // Nothing else moves: the plan is still not active for the gates, the address and the kind are the same.
    const { holderPurchaseEnded: _a, holderOffline: _b, ...rest } = p;
    const { holderPurchaseEnded: _c, ...restOff } = off;
    expect(rest).toEqual(restOff);
    expect(p).toMatchObject({ kind: 'apple', active: false, site: { slug: 'fresh-cuts', holder: 'apple' } });
  });

  // [name, holder, ended with the switch on]
  const ENDED: Array<[string, ApplePurchaseFact, boolean]> = [
    ['taken offline, then refunded', offline({ revoked_at: iso(NOW - DAY / 2) }), true],
    ['taken offline, and the subscription expired over an hour ago (no renewal came)', offline({ expires_at: iso(NOW - GRACE_MS - 1000) }), true],
    ['taken offline, expiry passed less than an hour ago (a renewal may still land)', offline({ expires_at: iso(NOW - GRACE_MS / 2) }), false],
    ['lapsed first (the sweep took it down), then the owner took it offline', offline({ taken_down_at: iso(NOW - 10 * DAY), removed_at: iso(NOW - DAY), expires_at: iso(NOW - 12 * DAY) }), true],
    ['taken down by the sweep, not by the owner (no removed_at), expiry in the future: ended as today', holder({ taken_down_at: iso(NOW - DAY) }), true],
    ['revoked, not removed: ended as today', holder({ revoked_at: iso(NOW - DAY) }), true],
    ['live: not ended', holder(), false],
    ['taken offline, then published again (removed_at and taken_down_at cleared): not ended', holder(), false],
  ];
  for (const [name, h, want] of ENDED) {
    it(`${name}`, async () => {
      on();
      const p = await accountPlan(UID, 'Production', deps([h]));
      expect(p.holderPurchaseEnded).toBe(want);
      expect(p.holderOffline).toBe(!purchaseLive(h, NOW) && !want);
    });
  }

  it('a Sandbox holder on Production is not the address holder (decision reading), switch or not', async () => {
    on();
    const p = await accountPlan(UID, 'Production', deps([offline({ environment: 'Sandbox' })]));
    expect(p.site).toBeNull();
    expect(p).toMatchObject({ holderPurchaseEnded: false, holderOffline: false });
  });

  it('no Apple address: holderOffline false', async () => {
    on();
    const p = await accountPlan(UID, 'Production', deps([], { cards: [{ stripe_subscription_id: 'sub_1', status: 'active', tier: 'bookings', billing_interval: 'month' }] }));
    expect(p).toMatchObject({ kind: 'web', holderPurchaseEnded: false, holderOffline: false });
  });
});

describe('the account kind reading (lib/account/kind.ts)', () => {
  it('appleOfflineByOwner: on, true for a still-billing purchase the owner took offline; off, absent; the kind never changes', async () => {
    const off = await accountKindReading(UID, 'Production', deps([offline()]));
    expect(off).not.toHaveProperty('appleOfflineByOwner');
    on();
    const r = await accountKindReading(UID, 'Production', deps([offline()]));
    expect(r).toMatchObject({ kind: 'apple', liveApplePurchase: false, appleOfflineByOwner: true });
    const { appleOfflineByOwner: _x, ...rest } = r;
    expect(rest).toEqual(off);
    expect((await accountKindReading(UID, 'Production', deps([offline({ revoked_at: iso(NOW) })]))).appleOfflineByOwner).toBe(false);
    expect((await accountKindReading(UID, 'Production', deps([holder({ taken_down_at: iso(NOW - DAY) })]))).appleOfflineByOwner).toBe(false);
    // A Sandbox row on Production is not counted (DECISION reading).
    expect((await accountKindReading(UID, 'Production', deps([offline({ environment: 'Sandbox' })]))).appleOfflineByOwner).toBe(false);
    // A live purchase answers through liveApplePurchase, not this.
    expect((await accountKindReading(UID, 'Production', deps([holder(), offline({ original_transaction_id: '2' })]))).appleOfflineByOwner).toBe(false);
  });
});

describe('/me viewOnly (lib/account/webViewOnly.ts)', () => {
  it('on: planActive true, no live address, siteOffline true; off: today\'s "plan has ended" answer with the address', async () => {
    const off = await viewOnlyOf(UID, 'Production', deps([offline()]));
    expect(off).toEqual({ reason: 'apple', site: { slug: 'fresh-cuts', url: expect.any(String) }, planActive: false, tier: 'bookings', cardPlan: false, oldDraft: false });
    on();
    const v = await viewOnlyOf(UID, 'Production', deps([offline()]));
    expect(v).toEqual({ reason: 'apple', site: null, planActive: true, tier: 'bookings', cardPlan: false, oldDraft: false, siteOffline: true });
  });

  it('on: a live site and an ended plan keep today\'s answer, with siteOffline false', async () => {
    on();
    expect(await viewOnlyOf(UID, 'Production', deps([holder()]))).toMatchObject({ site: { slug: 'fresh-cuts' }, planActive: true, siteOffline: false });
    expect(await viewOnlyOf(UID, 'Production', deps([offline({ revoked_at: iso(NOW) })]))).toMatchObject({ site: { slug: 'fresh-cuts' }, planActive: false, siteOffline: false });
  });
});

describe('offlineByOwnerStillPaid', () => {
  it('needs removed_at, no refund, a site product and an expiry that has not lapsed', () => {
    const base = { removed_at: iso(NOW), revoked_at: null, product_id: `${P}hosting.yearly`, expires_at: iso(NOW + DAY) };
    expect(offlineByOwnerStillPaid(base, NOW)).toBe(true);
    expect(offlineByOwnerStillPaid({ ...base, removed_at: null }, NOW)).toBe(false);
    expect(offlineByOwnerStillPaid({ ...base, revoked_at: iso(NOW) }, NOW)).toBe(false);
    expect(offlineByOwnerStillPaid({ ...base, product_id: `${P}domain.yearly` }, NOW)).toBe(false);
    expect(offlineByOwnerStillPaid({ ...base, expires_at: iso(NOW - 2 * GRACE_MS) }, NOW)).toBe(false);
  });
});
