// H26: after a web account is deleted its address stayed taken for ever, even for the same person signing up again with the
// same email. REUSE_DELETED_ADDRESS=1 gives it back to that person only (lib/webApp/reuseAddress.ts). Off: exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runWebPublish, type WebPublishDeps, type WebSiteRow } from '../../lib/webApp/publishFlow.js';
import type { EntitlementRow } from '../../lib/webApp/stripeCore.js';
import type { PendingSite } from '../../lib/publishSite.js';
import type { OwnerUser, SiteOwnerRow } from '../../lib/siteOwners.js';
import { movedRowPatch, type ReuseDeletedDeps } from '../../lib/webApp/reuseAddress.js';
import { synthPurchaseRow, type WebEntitlementRecord } from '../../lib/webApp/entitlementGate.js';
import { purchaseLive } from '../../lib/ios/lapse.js';
import type { GuardMode } from '../../lib/account/sites.js';
import type { WebsiteData } from '../../types.js';
import { fakeSites } from '../account/fakes/sites.js';

vi.mock('../../lib/account/blocked.js', () => ({ reportBlocked: vi.fn(async () => {}) }));

const NOW = 1_800_000_000_000;
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const GONE = '7c7c7c7c-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const OTHER = '9a9a9a9a-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const EMAIL = 'owner@example.com';

const site = (): WebsiteData => ({
  shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100',
  hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
  about: { heading: 'A', description: ['d'], imageUrl: '' },
  services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' } as any],
  gallery: [], craftImages: [], staff: [], contact: { address: '1 Main St', email: 'a@b.co' },
} as WebsiteData);

const ent = (): EntitlementRow => ({
  stripe_subscription_id: 'sub_new', stripe_customer_id: 'cus_new', user_id: USER, site_slug: null, tier: 'website',
  billing_interval: 'month', status: 'active', environment: 'live', current_period_end: null, cancel_at_period_end: false,
});

// What an account delete leaves behind (lib/webApp/deleteAccount.ts + migration 013's trigger).
const deletedRow = (over: Partial<WebSiteRow> = {}): WebSiteRow => ({
  slug: 'fresh-cuts', stripe_subscription_id: 'sub_old', user_id: GONE, environment: 'live',
  published_at: '2026-10-01T00:00:00Z', taken_down_at: '2026-11-01T00:00:00Z', removed_at: '2026-11-01T00:00:00Z', ...over,
});
const leftOwner = (over: Partial<SiteOwnerRow> = {}): SiteOwnerRow => ({
  slug: 'fresh-cuts', user_id: null, claim_email: EMAIL, owner_email: EMAIL, source: 'checkout', checkout_session_id: 'webapp:sub_old', ...over,
});
const me = (over: Partial<OwnerUser> = {}): OwnerUser => ({ id: USER, email: 'Owner@Example.com', emailConfirmed: true, emailProven: true, ...over });

type Opts = {
  sites?: WebSiteRow[]; owners?: SiteOwnerRow[]; user?: OwnerUser | null; gone?: string[]; domain?: boolean; contentFree?: boolean;
  claimLoses?: boolean; failRead?: boolean; mode?: GuardMode; addresses?: ReturnType<typeof fakeSites>;
};

function fakes(o: Opts = {}) {
  const sites = new Map<string, WebSiteRow>((o.sites ?? [deletedRow()]).map((s) => [s.slug, { ...s }]));
  // Migration 022: one row per user and mode `where removed_at is null` (a unique violation throws, as PostgREST's 409 does in sbRest).
  const index022 = (slug: string, userId: string, env: string) => {
    if ([...sites.values()].some((s) => s.slug !== slug && s.user_id === userId && s.environment === env && !s.removed_at)) throw new Error('supabase 409');
  };
  const owners = new Map<string, SiteOwnerRow>((o.owners ?? [leftOwner()]).map((s) => [s.slug, { ...s }]));
  const pending = new Map<string, PendingSite>();
  const reuse: ReuseDeletedDeps = {
    ownerUser: vi.fn(async () => (o.failRead ? Promise.reject(new Error('auth down')) : o.user === undefined ? me() : o.user)),
    userGone: vi.fn(async (uid) => (o.gone ?? [GONE]).includes(uid)),
    hasDomain: vi.fn(async () => !!o.domain),
    contentFree: vi.fn(async () => o.contentFree ?? true),
    claimOwner: vi.fn(async (slug, uid, email, at) => {
      const r = owners.get(slug);
      if (o.claimLoses && r) { r.user_id = OTHER; r.claim_email = null; return false; } // someone else won the claim
      if (!r || r.user_id || r.claim_email !== email) return false;
      Object.assign(r, { user_id: uid, owner_email: email, claim_email: null, claimed_at: at });
      return true;
    }),
    takeRow: vi.fn(async (slug, from, to) => {
      const r = sites.get(slug);
      if (!r || r.user_id !== from || !r.removed_at || r.environment !== to.environment) return false;
      index022(slug, to.user_id, to.environment);
      Object.assign(r, movedRowPatch(to, new Date(NOW).toISOString())); // the live PATCH body
      return true;
    }),
  };
  const deps: WebPublishDeps = {
    environment: 'live',
    userOf: vi.fn(async () => ({ id: USER, email: 'Owner@Example.com' })),
    entitlementOf: vi.fn(async () => ent()),
    sites: {
      byUser: vi.fn(async (u, e) => [...sites.values()].find((s) => s.user_id === u && s.environment === e) ?? null),
      get: vi.fn(async (s) => sites.get(s) ?? null),
      insertIfAbsent: vi.fn(async (r) => { if (sites.has(r.slug)) return false; index022(r.slug, r.user_id, r.environment); sites.set(r.slug, { ...r, published_at: null, taken_down_at: null, removed_at: null }); return true; }),
      releaseUnpublished: vi.fn(async (s) => { if (!sites.get(s)?.published_at) sites.delete(s); }),
      markPublished: vi.fn(async (s, sub) => { const r = sites.get(s)!; Object.assign(r, { published_at: new Date(NOW).toISOString(), taken_down_at: null, removed_at: null, stripe_subscription_id: sub }); }),
    },
    owners: {
      get: vi.fn(async (s) => owners.get(s) ?? null),
      insertIfAbsent: vi.fn(async (r) => { if (owners.has(r.slug)) return false; owners.set(r.slug, r); return true; }),
    },
    // As live: the Vercel project (offline page), the URL and both rows make the old address taken.
    isTaken: vi.fn(async (s) => s === 'fresh-cuts' || sites.has(s) || owners.has(s)),
    readPending: vi.fn(async (s) => pending.get(s) ?? null),
    writePending: vi.fn(async (s, p) => { pending.set(s, p); }),
    publish: vi.fn(async (slug) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app` }) as any),
    render: () => [],
    rememberSlug: vi.fn(async () => {}),
    guardMode: () => o.mode ?? 'off',
    siteAddresses: o.addresses?.deps,
    reuseDeleted: reuse,
    now: () => NOW,
  };
  return { deps, reuse, sites, owners, run: () => runWebPublish({ siteData: site() }, deps, { authorization: 'Bearer tok' }) as Promise<any> };
}

const ENV_KEYS = ['REUSE_DELETED_ADDRESS', 'EMAIL_PROOF_FOR_CLAIM'] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
afterEach(() => { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });
const on = () => { process.env.REUSE_DELETED_ADDRESS = '1'; };

describe('H26 switch off (default): exactly as before', () => {
  it('the deleted account\'s address stays taken: the same person gets a suffixed address, and the reuse deps are never asked', async () => {
    delete process.env.REUSE_DELETED_ADDRESS;
    const f = fakes();
    const r = await f.run();
    expect(r.status).toBe(200);
    expect(r.body.siteId).toMatch(/^fresh-cuts-[a-z0-9]{4}$/);
    for (const fn of Object.values(f.reuse)) expect(fn).not.toHaveBeenCalled();
    expect(f.sites.get('fresh-cuts')).toMatchObject({ user_id: GONE, removed_at: expect.any(String) });
    expect(f.owners.get('fresh-cuts')).toMatchObject({ user_id: null, claim_email: EMAIL });
  });
  it('a value other than 1 is off', async () => {
    process.env.REUSE_DELETED_ADDRESS = 'true';
    const f = fakes();
    expect((await f.run()).body.siteId).not.toBe('fresh-cuts');
    expect(f.reuse.ownerUser).not.toHaveBeenCalled();
  });
});

describe('H26 switch on: the same person gets the address back', () => {
  it('binds the old address: owner row claimed, site row moved to the caller, published and stamped like a first publish', async () => {
    on();
    const f = fakes();
    const r = await f.run();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ siteId: 'fresh-cuts', republished: false });
    expect(f.owners.get('fresh-cuts')).toMatchObject({ user_id: USER, owner_email: EMAIL, claim_email: null, checkout_session_id: 'webapp:sub_old' });
    expect(f.sites.get('fresh-cuts')).toMatchObject({ user_id: USER, stripe_subscription_id: 'sub_new', removed_at: null, taken_down_at: null, published_at: expect.any(String) });
    expect(f.reuse.claimOwner).toHaveBeenCalledWith('fresh-cuts', USER, EMAIL, new Date(NOW).toISOString());
    expect(f.reuse.takeRow).toHaveBeenCalledWith('fresh-cuts', GONE, { user_id: USER, stripe_subscription_id: 'sub_new', environment: 'live' });
    expect(f.deps.publish).toHaveBeenCalledWith('fresh-cuts', { force: false });
    expect(f.deps.rememberSlug).toHaveBeenCalledWith('sub_new', 'fresh-cuts');
    expect(f.deps.sites.insertIfAbsent).not.toHaveBeenCalled();
  });
  it('a retry after the owner row was already claimed by the caller moves the site row only', async () => {
    on();
    const f = fakes({ owners: [leftOwner({ user_id: USER, claim_email: null })] });
    const r = await f.run();
    expect(r.body.siteId).toBe('fresh-cuts');
    expect(f.reuse.claimOwner).not.toHaveBeenCalled();
    expect(f.reuse.ownerUser).not.toHaveBeenCalled();
    expect(f.sites.get('fresh-cuts')!.user_id).toBe(USER);
  });
  it('a failed deploy keeps the moved row for the caller: the next publish uses the same address (forced, as any bound site)', async () => {
    on();
    const f = fakes();
    (f.deps.publish as any).mockResolvedValueOnce({ ok: false, reason: 'deploy-failed', siteId: 'fresh-cuts' });
    expect(await f.run()).toEqual({ status: 502, body: { error: 'publish-failed', reason: 'deploy-failed' } });
    expect(f.sites.get('fresh-cuts')).toMatchObject({ user_id: USER, published_at: null, removed_at: null, taken_down_at: null });
    const r = await f.run();
    expect(r.body).toMatchObject({ siteId: 'fresh-cuts' });
    expect(f.deps.publish).toHaveBeenLastCalledWith('fresh-cuts', { force: true });
    expect(f.sites.get('fresh-cuts')).toMatchObject({ user_id: USER, removed_at: null, published_at: expect.any(String) });
  });
  it('a stored copy that appeared in between: 409 slug-owned and the moved row is released as for any fresh bind (the address then stays taken)', async () => {
    on();
    const f = fakes();
    (f.deps.readPending as any).mockResolvedValue({ siteId: 'fresh-cuts', siteData: site(), imageUrlMap: {}, timestamp: 1, version: 1 });
    expect(await f.run()).toEqual({ status: 409, body: { error: 'slug-owned' } });
    expect(f.sites.has('fresh-cuts')).toBe(false);
    expect(f.deps.writePending).not.toHaveBeenCalled();
  });
  it('a lost claim race (someone else claimed the owner row) gives a suffixed address, nothing of the old one moved', async () => {
    on();
    const f = fakes({ claimLoses: true });
    const r = await f.run();
    expect(r.status).toBe(200);
    expect(r.body.siteId).toMatch(/^fresh-cuts-[a-z0-9]{4}$/);
    expect(f.reuse.takeRow).not.toHaveBeenCalled();
    expect(f.sites.get('fresh-cuts')!.user_id).toBe(GONE);
  });
});

describe('H26 the moved row is a fresh unpublished bind (not removed, not taken down) from the moment it is moved', () => {
  const rec = (): WebEntitlementRecord => ({ ...ent(), current_period_end: new Date(NOW + 30 * 86_400_000).toISOString(), updated_at: new Date(NOW).toISOString() });
  for (const mode of ['off', 'alert', 'enforce'] as const) {
    it(`${mode}: after a failed first deploy the Bookings and Store gates read the moved row as open, as after a fresh bind`, async () => {
      on();
      const f = fakes({ mode, addresses: mode === 'off' ? undefined : fakeSites() });
      (f.deps.publish as any).mockResolvedValueOnce({ ok: false, reason: 'deploy-failed', siteId: 'fresh-cuts' });
      expect((await f.run()).status).toBe(502);
      const row = f.sites.get('fresh-cuts')!;
      expect(row).toMatchObject({ user_id: USER, stripe_subscription_id: 'sub_new', published_at: null, removed_at: null, taken_down_at: null });
      // lib/webApp/entitlementGate.ts fetchWebEntitlementOf finds this row by the new plan id and builds the gate row from it.
      const gate = synthPurchaseRow(rec(), row);
      expect(gate.taken_down_at).toBeNull();
      expect(purchaseLive(gate, NOW)).toBe(true);
    });
    it(`${mode}: two first publishes of the same account at once end with one site (migration 022 sees the moved row)`, async () => {
      on();
      const f = fakes({ mode, addresses: mode === 'off' ? undefined : fakeSites() });
      // Request A moved the old address; its deploy has not gone live yet.
      (f.deps.publish as any).mockResolvedValueOnce({ ok: false, reason: 'deploy-failed', siteId: 'fresh-cuts' });
      expect((await f.run()).status).toBe(502);
      // Request B read the account's site row before A moved it.
      (f.deps.sites.byUser as any).mockResolvedValueOnce(null);
      const b = await f.run();
      expect(b.status).toBe(200);
      expect(b.body.siteId).toBe('fresh-cuts');
      expect([...f.sites.values()].filter((s) => s.user_id === USER).map((s) => s.slug)).toEqual(['fresh-cuts']);
    });
  }
});

describe('H26 switch on: anything else keeps the address taken (suffixed, nothing of the old address touched)', () => {
  const cases: Array<[string, Opts]> = [
    ['another email', { user: me({ email: 'someone@else.com' }) }],
    ['an unconfirmed email', { user: me({ emailConfirmed: false }) }],
    ['the auth facts of the caller cannot be read', { user: null }],
    ['the auth facts belong to another id', { user: me({ id: OTHER }) }],
    ['the old account still exists (only a take offline)', { gone: [] }],
    ['a custom-domain row still names the address', { domain: true }],
    ['a stored copy, bucket object or Apple purchase still holds it', { contentFree: false }],
    ['the site row is not removed', { sites: [deletedRow({ removed_at: null })] }],
    ['the site row was never published (the Vercel project is not known to be ours)', { sites: [deletedRow({ published_at: null })] }],
    ['the site row is the other Stripe mode\'s', { sites: [deletedRow({ environment: 'test' })] }],
    ['the owner row is an old checkout\'s, not the web app\'s', { owners: [leftOwner({ checkout_session_id: 'cs_old' })] }],
    ['the owner row is an admin row', { owners: [leftOwner({ source: 'admin' })] }],
    ['the owner row belongs to another account', { owners: [leftOwner({ user_id: OTHER, claim_email: null })] }],
    ['there is no owner row', { owners: [] }],
    ['a read fails', { failRead: true }],
  ];
  for (const [name, o] of cases) {
    it(name, async () => {
      on();
      const f = fakes(o);
      const before = JSON.stringify([...f.sites.get('fresh-cuts') ? [f.sites.get('fresh-cuts')] : [], f.owners.get('fresh-cuts') ?? null]);
      const r = await f.run();
      expect(r.status).toBe(200);
      expect(r.body.siteId).toMatch(/^fresh-cuts-[a-z0-9]{4}$/);
      expect(f.reuse.claimOwner).not.toHaveBeenCalled();
      expect(f.reuse.takeRow).not.toHaveBeenCalled();
      expect(JSON.stringify([...f.sites.get('fresh-cuts') ? [f.sites.get('fresh-cuts')] : [], f.owners.get('fresh-cuts') ?? null])).toBe(before);
    });
  }
  it('EMAIL_PROOF_FOR_CLAIM=1: an account the server made without proof of the email does not get it', async () => {
    on(); process.env.EMAIL_PROOF_FOR_CLAIM = '1';
    const f = fakes({ user: me({ emailProven: false }) });
    expect((await f.run()).body.siteId).not.toBe('fresh-cuts');
    expect(f.reuse.takeRow).not.toHaveBeenCalled();
  });
  it('a caller that already has a web site row in this mode keeps its own address (reuse is for a first bind only)', async () => {
    on();
    const own: WebSiteRow = { slug: 'my-cuts', stripe_subscription_id: 'sub_new', user_id: USER, environment: 'live', published_at: '2026-11-10T00:00:00Z', taken_down_at: null, removed_at: null };
    const f = fakes({ sites: [deletedRow(), own], owners: [leftOwner(), { ...leftOwner(), slug: 'my-cuts', user_id: USER, claim_email: null, checkout_session_id: 'webapp:sub_new' }] });
    const r = await f.run();
    expect(r.body.siteId).toBe('my-cuts');
    expect(f.reuse.ownerUser).not.toHaveBeenCalled();
  });
});

describe('H26 with ONE_SITE_GUARD (alert and 1)', () => {
  for (const mode of ['alert', 'enforce'] as const) {
    it(`${mode}: the address row is taken for the caller as for any first publish`, async () => {
      on();
      const addresses = fakeSites();
      const f = fakes({ mode, addresses });
      const r = await f.run();
      expect(r.body.siteId).toBe('fresh-cuts');
      expect(addresses.rows).toMatchObject([{ user_id: USER, environment: 'Production', slug: 'fresh-cuts', holder: 'web', published_once: true }]);
    });
    it(`${mode}: an address row another account holds keeps the address taken`, async () => {
      on();
      const addresses = fakeSites([{ user_id: OTHER, environment: 'Production', slug: 'fresh-cuts', holder: 'web', published_once: true }]);
      const f = fakes({ mode, addresses });
      const r = await f.run();
      expect(r.body.siteId).toMatch(/^fresh-cuts-[a-z0-9]{4}$/);
      expect(f.reuse.takeRow).not.toHaveBeenCalled();
    });
  }
});
