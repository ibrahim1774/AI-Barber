// H3 SANDBOX_TIE_RULES: a Sandbox Apple purchase on a live-key (production) deployment was judged only against Stripe test-mode rows, so it was
// tied to an account that is a paying web account in production (and its booking shop). With the switch it is also judged against the account's
// Production web facts. And (b) a Sandbox site never refuses a Production purchase at the one-site check of publish and transfer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkTie, mayTakePurchase, type MayTakeDeps } from '../../lib/account/mayTake.js';
import { sandboxTieRulesOn, sitesCountedFor } from '../../lib/account/sandboxTieRules.js';
import { guardMode, type AddressRow } from '../../lib/account/sites.js';
import type { ApplePurchaseFact, EntitlementFact, KindEnv, StripeMode, WebSiteFact } from '../../lib/account/kind.js';
import { runIosPublish, type PublishDeps } from '../../lib/ios/publishFlow.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import { fakePurchasesDb } from '../ios/fakePurchasesDb.js';

const UID = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-11-18T12:00:00Z');
const FUTURE = new Date(NOW + 30 * 86_400_000).toISOString();
const HOSTING = 'com.ibrahim1774.aibarber.hosting.monthly';
const web = (slug: string): WebSiteFact => ({ slug, published_at: '2026-10-01T00:00:00Z', removed_at: null, taken_down_at: null });
const card: EntitlementFact = { stripe_subscription_id: 'sub_1', status: 'active', tier: 'bookings' };
const apple = (over: Partial<ApplePurchaseFact> & { original_transaction_id: string }): ApplePurchaseFact => ({
  product_id: HOSTING, environment: 'Production', expires_at: FUTURE, revoked_at: null, taken_down_at: null, site_slug: null, published_at: null, user_id: UID, ...over,
});

type ModeFacts = { web?: WebSiteFact[]; ents?: EntitlementFact[] };
/** Web facts by Stripe mode, address rows by environment, the deployment key's mode, and the incoming purchase's environment. */
function world(o: { live?: ModeFacts; test?: ModeFacts; rows?: Partial<Record<KindEnv, AddressRow>>; purchases?: ApplePurchaseFact[]; key?: StripeMode | null | 'throws'; incomingEnv?: 'Production' | 'Sandbox'; liveFails?: boolean; isFree?: boolean }) {
  const reads: string[] = [];
  const deps: MayTakeDeps = {
    kindDeps: {
      webSites: async (_u, mode) => { reads.push(`web:${mode}`); if (mode === 'live' && o.liveFails) throw new Error('db'); return o[mode]?.web ?? []; },
      applePurchases: async () => o.purchases ?? [],
      entitlements: async (_u, mode) => { reads.push(`ents:${mode}`); return o[mode]?.ents ?? []; },
      now: () => NOW,
    },
    env: () => 'Production',
    address: async (_u, env) => { reads.push(`row:${env}`); return o.rows?.[env] ?? null; },
    purchase: async (otid) => (otid === 'NEW' ? { original_transaction_id: 'NEW', user_id: null, environment: o.incomingEnv ?? 'Sandbox' } : null),
    purchaseOfSlug: async () => null,
    isFree: async () => o.isFree ?? false,
    ...(o.key === undefined ? {} : { stripeMode: () => { if (o.key === 'throws') throw new Error('bad key'); return o.key as StripeMode | null; } }),
  };
  return { deps, reads };
}
const on = { sandboxTieRules: true };

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H3 (a): a Sandbox purchase on a live-key deployment, judged by Production web facts too', () => {
  it('reproduced, switch off: a production web payer (live site and card plan) may take a Sandbox purchase', async () => {
    const { deps } = world({ live: { web: [web('cuts')], ents: [card] }, key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps)).toEqual({ may: true });
  });

  it('on: a live published web site refuses it as web-account (environment Sandbox, so never emailed)', async () => {
    const { deps } = world({ live: { web: [web('cuts')] }, key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toEqual({ may: false, reason: 'web-account', kind: 'web', slug: 'cuts', environment: 'Sandbox', planLive: false });
  });

  it('on: a live card plan alone refuses it (planLive true)', async () => {
    const { deps } = world({ live: { ents: [card] }, key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toMatchObject({ may: false, reason: 'web-account', slug: null, planLive: true });
  });

  it('on: a live web site plus a Production Apple address is mixed', async () => {
    const { deps } = world({ live: { web: [web('cuts')] }, purchases: [apple({ original_transaction_id: 'OLD', site_slug: 'apple-site', published_at: '2026-10-01T00:00:00Z' })], key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toMatchObject({ may: false, reason: 'mixed', kind: 'mixed', slug: 'cuts', environment: 'Sandbox' });
  });

  it('on: a Production address row published by the web refuses it', async () => {
    const row: AddressRow = { user_id: UID, environment: 'Production', slug: 'cuts', holder: 'web', published_once: true };
    const { deps } = world({ rows: { Production: row }, key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toMatchObject({ may: false, reason: 'web-account', slug: 'cuts' });
  });

  it('on: Free alone never refuses (Free is left out of tie decisions)', async () => {
    const { deps } = world({ isFree: true, key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toEqual({ may: true });
  });

  it('on: an Apple-only account (Production Apple purchase, no web) is not refused by this check', async () => {
    const { deps } = world({ purchases: [apple({ original_transaction_id: 'OLD' })], key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toEqual({ may: true });
  });

  it('on: a test-key deployment, an unknown key, a throwing key reader or no reader: today\'s answer, no Production read', async () => {
    for (const key of ['test', null, 'throws', undefined] as const) {
      const { deps, reads } = world({ live: { web: [web('cuts')], ents: [card] }, key });
      expect(await mayTakePurchase(UID, 'NEW', deps, on)).toEqual({ may: true });
      expect(reads).not.toContain('web:live');
      expect(reads).not.toContain('row:Production');
    }
  });

  it('on: a failed Production read keeps today\'s answer (never a new 503)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { deps } = world({ live: { web: [web('cuts')] }, key: 'live', liveFails: true });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toEqual({ may: true });
  });

  it('on: a Production purchase is decided exactly as with the switch off, with no extra read', async () => {
    const cases: { live?: ModeFacts }[] = [{ live: { web: [web('cuts')] } }, { live: { ents: [card] } }, {}];
    for (const facts of cases) {
      const a = world({ ...facts, key: 'live', incomingEnv: 'Production' });
      const b = world({ ...facts, key: 'live', incomingEnv: 'Production' });
      expect(await mayTakePurchase(UID, 'NEW', a.deps, on)).toEqual(await mayTakePurchase(UID, 'NEW', b.deps));
      expect(a.reads).toEqual(b.reads);
    }
  });

  it('on: the Sandbox reading\'s own refusals still come first (test rows today)', async () => {
    const { deps } = world({ test: { web: [web('staging-cuts')] }, live: { web: [web('cuts')] }, key: 'live' });
    expect(await mayTakePurchase(UID, 'NEW', deps, on)).toMatchObject({ may: false, reason: 'web-account', slug: 'staging-cuts' });
  });

  it('through checkTie: refused at ONE_SITE_GUARD=1, allowed (recorded) at alert; the report is a Sandbox one, so never emailed', async () => {
    for (const g of ['1', 'alert'] as const) {
      vi.stubEnv('ONE_SITE_GUARD', g);
      const { deps } = world({ live: { web: [web('cuts')] }, key: 'live' });
      const report = vi.fn(async () => {});
      const d = await checkTie(UID, 'NEW', 'shop/plan', { mode: () => guardMode(), mayTake: (u, t) => mayTakePurchase(u, t, deps, on), report });
      expect(d).toEqual(g === '1' ? { action: 'refuse', reason: 'web-account', slug: 'cuts', planLive: false } : { action: 'allow' });
      expect(report).toHaveBeenCalledWith(expect.objectContaining({ reason: 'web-account', environment: 'Sandbox' }));
    }
  });

  it('switch read as === "1"', () => {
    expect(sandboxTieRulesOn({})).toBe(false);
    expect(sandboxTieRulesOn({ SANDBOX_TIE_RULES: 'true' })).toBe(false);
    expect(sandboxTieRulesOn({ SANDBOX_TIE_RULES: '1' })).toBe(true);
  });
});

describe('H3 (b): a Sandbox site never refuses a Production purchase at the one-site check', () => {
  const rows = [{ environment: 'Sandbox' as const, slug: 's' }, { environment: 'Production' as const, slug: 'p' }, { environment: null, slug: 'u' }];
  it('sitesCountedFor: off or a Sandbox purchase counts every site; on and a Production purchase leaves the Sandbox ones out', () => {
    expect(sitesCountedFor(rows, 'Production', false)).toEqual(rows);
    expect(sitesCountedFor(rows, 'Sandbox', true)).toEqual(rows);
    expect(sitesCountedFor(rows, null, true)).toEqual(rows);
    expect(sitesCountedFor(rows, 'Production', true).map((r) => r.slug)).toEqual(['p', 'u']);
  });

  const OTID = '2000000123';
  const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
  const EXPIRES = '2027-01-01T00:00:00.000Z';
  const base = { product_id: HOSTING, site_slug: null, user_id: null, expires_at: EXPIRES, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null };
  const txOf = (environment: 'Production' | 'Sandbox'): VerifiedTx => ({ originalTransactionId: OTID, transactionId: '2000000555', latestTransactionId: '2000000555', productId: HOSTING, environment, expiresAt: Date.parse(EXPIRES), revoked: false, status: 1, productPurchasedAt: NOW - 1000 });
  const siteData = () => ({ shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100', hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' }, about: { heading: 'A', description: ['d'], imageUrl: '' }, services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' }], gallery: [], craftImages: [], staff: [], contact: { address: '1 Main St', email: 'a@b.co' } }) as any;
  function publish(env: 'Production' | 'Sandbox', otherEnv: 'Production' | 'Sandbox') {
    const db = fakePurchasesDb([
      { ...base, original_transaction_id: OTID, environment: env },
      { ...base, original_transaction_id: '2000000999', environment: otherEnv, user_id: USER, site_slug: 'tester-site', published_at: '2026-10-01T00:00:00Z' },
    ]);
    const deps: PublishDeps = {
      verify: vi.fn(async () => txOf(env)), repo: supabasePurchases(db.client), isTaken: vi.fn(async () => false), writePending: vi.fn(async () => {}),
      publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }) as any),
      readPending: vi.fn(async () => null), userOf: vi.fn(async (t: string) => (t === 'tok' ? { id: USER } : null)), now: () => NOW,
      // (b) is the one-site check, which runs before the guard: the guard is pinned off so the live address table is never asked, and the
      // file gives the same answers whatever ONE_SITE_GUARD the shell has.
      guardMode: () => 'off',
    };
    return runIosPublish({ transactionId: '2000000555', siteData: siteData() } as any, deps, { authorization: 'Bearer tok' });
  }

  it('reproduced, switch off: a tester account with a live Sandbox site is refused its real Production purchase (409 account-has-site)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await publish('Production', 'Sandbox');
    expect(r).toMatchObject({ status: 409, body: { error: 'account-has-site', slug: 'tester-site' } });
  });

  it('on: the Production purchase publishes; a Sandbox purchase on an account with a Production site is still refused', async () => {
    vi.stubEnv('SANDBOX_TIE_RULES', '1');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await publish('Production', 'Sandbox')).status).toBe(200);
    expect(await publish('Sandbox', 'Production')).toMatchObject({ status: 409, body: { error: 'account-has-site', slug: 'tester-site' } });
    expect(await publish('Production', 'Production')).toMatchObject({ status: 409, body: { error: 'account-has-site', slug: 'tester-site' } });
  });
});
