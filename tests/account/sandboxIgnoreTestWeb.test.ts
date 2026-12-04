// H85 SANDBOX_IGNORE_TEST_WEB: on a live-key (production) deployment a Sandbox Apple purchase was judged against the account's Stripe TEST-mode web
// rows (the staging web app), which the production plan answer never shows, so it was refused there for a site nobody sees. With the switch those
// rows (and a Sandbox address row held by the web) are left out. All four combinations with H3 SANDBOX_TIE_RULES are pinned here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mayTakePurchase, type MayTakeDeps } from '../../lib/account/mayTake.js';
import { sandboxIgnoreTestWebOn } from '../../lib/account/sandboxTieRules.js';
import type { AddressRow } from '../../lib/account/sites.js';
import type { ApplePurchaseFact, EntitlementFact, KindEnv, StripeMode, WebSiteFact } from '../../lib/account/kind.js';

const UID = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-11-18T12:00:00Z');
const FUTURE = new Date(NOW + 30 * 86_400_000).toISOString();
const HOSTING = 'com.ibrahim1774.aibarber.hosting.monthly';
const web = (slug: string): WebSiteFact => ({ slug, published_at: '2026-10-01T00:00:00Z', removed_at: null, taken_down_at: null });
const card: EntitlementFact = { stripe_subscription_id: 'sub_test', status: 'active', tier: 'bookings' };
const apple = (over: Partial<ApplePurchaseFact> & { original_transaction_id: string }): ApplePurchaseFact => ({
  product_id: HOSTING, environment: 'Sandbox', expires_at: FUTURE, revoked_at: null, taken_down_at: null, site_slug: null, published_at: null, user_id: UID, ...over,
});

type ModeFacts = { web?: WebSiteFact[]; ents?: EntitlementFact[] };
function world(o: { live?: ModeFacts; test?: ModeFacts; rows?: Partial<Record<KindEnv, AddressRow>>; purchases?: ApplePurchaseFact[]; key?: StripeMode | null; incomingEnv?: 'Production' | 'Sandbox'; linked?: boolean }) {
  const deps: MayTakeDeps = {
    kindDeps: {
      webSites: async (_u, mode) => o[mode]?.web ?? [],
      applePurchases: async () => o.purchases ?? [],
      entitlements: async (_u, mode) => o[mode]?.ents ?? [],
      now: () => NOW,
    },
    env: () => 'Production',
    address: async (_u, env) => o.rows?.[env] ?? null,
    purchase: async (otid) => (otid === 'NEW' ? { original_transaction_id: 'NEW', user_id: o.linked ? UID : null, environment: o.incomingEnv ?? 'Sandbox' } : (o.purchases ?? []).find((p) => p.original_transaction_id === otid) as any ?? null),
    purchaseOfSlug: async (slug) => { const p = (o.purchases ?? []).find((x) => x.site_slug === slug); return p ? { original_transaction_id: p.original_transaction_id!, user_id: p.user_id ?? null } : null; },
    isFree: async () => false,
    stripeMode: () => (o.key === undefined ? 'live' : o.key),
  };
  return deps;
}
const STAGING = { test: { web: [web('staging-cuts')] } };
const PROD = { live: { web: [web('cuts')] } };
const opts = (h3: boolean, h85: boolean) => ({ ...(h3 ? { sandboxTieRules: true } : {}), ...(h85 ? { sandboxIgnoreTestWeb: true } : {}) });

afterEach(() => vi.restoreAllMocks());

describe('H85: a Sandbox purchase on production ignores the staging (test-mode) web rows', () => {
  it('switch read as === "1"', () => {
    expect(sandboxIgnoreTestWebOn({})).toBe(false);
    expect(sandboxIgnoreTestWebOn({ SANDBOX_IGNORE_TEST_WEB: 'yes' })).toBe(false);
    expect(sandboxIgnoreTestWebOn({ SANDBOX_IGNORE_TEST_WEB: '1' })).toBe(true);
  });

  // [H3, H85] -> [staging-only account, production-web account]
  const table: [boolean, boolean, string, string][] = [
    [false, false, 'refused', 'allowed'], // today (reproduced: the staging site refuses, the production web payer is tied)
    [true, false, 'refused', 'refused'],
    [false, true, 'allowed', 'allowed'],
    [true, true, 'allowed', 'refused'], // judged by production web facts only
  ];
  for (const [h3, h85, staging, prod] of table) {
    it(`H3 ${h3 ? 'on' : 'off'}, H85 ${h85 ? 'on' : 'off'}: staging-only account ${staging}, production web account ${prod}`, async () => {
      const a = await mayTakePurchase(UID, 'NEW', world(STAGING), opts(h3, h85));
      const b = await mayTakePurchase(UID, 'NEW', world(PROD), opts(h3, h85));
      expect(a.may ? 'allowed' : 'refused').toBe(staging);
      expect(b.may ? 'allowed' : 'refused').toBe(prod);
      if (!a.may) expect(a).toMatchObject({ reason: 'web-account', slug: 'staging-cuts', environment: 'Sandbox' });
      if (!b.may) expect(b).toMatchObject({ reason: 'web-account', slug: 'cuts', environment: 'Sandbox' });
    });
  }

  it('on: a staging test card plan and a Sandbox address row held by the web no longer refuse', async () => {
    const row: AddressRow = { user_id: UID, environment: 'Sandbox', slug: 'staging-cuts', holder: 'web', published_once: true };
    expect(await mayTakePurchase(UID, 'NEW', world({ test: { ents: [card] }, rows: { Sandbox: row } }))).toMatchObject({ may: false, reason: 'web-account' });
    expect(await mayTakePurchase(UID, 'NEW', world({ test: { ents: [card] }, rows: { Sandbox: row } }), opts(false, true))).toEqual({ may: true });
  });

  it('on: a Sandbox address row held by another Apple purchase still refuses (other-apple-id)', async () => {
    const p = apple({ original_transaction_id: 'OLD', site_slug: 'apple-site', published_at: '2026-10-01T00:00:00Z' });
    const row: AddressRow = { user_id: UID, environment: 'Sandbox', slug: 'apple-site', holder: 'apple', published_once: true };
    expect(await mayTakePurchase(UID, 'NEW', world({ purchases: [p], rows: { Sandbox: row } }), opts(false, true))).toMatchObject({ may: false, reason: 'other-apple-id', slug: 'apple-site' });
  });

  it('on: a test-key deployment (staging itself) and an unknown key keep today\'s answer', async () => {
    for (const key of ['test', null] as const) {
      expect(await mayTakePurchase(UID, 'NEW', world({ ...STAGING, key }), opts(false, true))).toMatchObject({ may: false, reason: 'web-account', slug: 'staging-cuts' });
    }
  });

  it('on: a Production purchase is decided exactly as with the switch off', async () => {
    for (const f of [STAGING, PROD, { live: { ents: [card] } }]) {
      const w = { ...f, incomingEnv: 'Production' as const };
      expect(await mayTakePurchase(UID, 'NEW', world(w), opts(false, true))).toEqual(await mayTakePurchase(UID, 'NEW', world(w)));
    }
  });

  it('on: GUARD_CARD_FIRST (a) for an already-linked Sandbox purchase ignores a staging card plan too', async () => {
    const linked = { test: { ents: [card] }, linked: true };
    expect(await mayTakePurchase(UID, 'NEW', world(linked), { cardFirst: true, guard: 'enforce' })).toMatchObject({ may: false, reason: 'web-account' });
    expect(await mayTakePurchase(UID, 'NEW', world(linked), { cardFirst: true, guard: 'enforce', sandboxIgnoreTestWeb: true })).toEqual({ may: true });
  });
});
