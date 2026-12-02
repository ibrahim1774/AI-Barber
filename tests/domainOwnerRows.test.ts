// H114: DOMAIN_OWNER_ROWS. The custom-domain owner check (authorizeSiteOwner: the old domain routes and
// POST /api/web-app/domain) took the caller's own `sites` row as proof of owning a web site with no
// claimed site_owners row. `sites` rows are user-writable under RLS, so a stranger could insert one for a
// legacy customer's address: as the only claimant they could open the domain panel, the billing portal
// and turn renewal off; as a co-claimant they locked the real owner out. Switch on, a web slug needs a
// site_owners row the caller holds (or claims on the way). Switch off: every answer as before.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { authorizeSiteOwner, type DeployAuthDeps } from '../lib/deployAuth.js';
import { domainOwnerRowsOn } from '../lib/domainOwnerRows.js';
import { webDomainRenewal, webDomainPanelStatus, webDomainPortal } from '../lib/webDomains.js';
import { ADMIN_EMAIL } from '../lib/admin/auth.js';
import type { SiteOwnerRow, SiteOwnerStore } from '../lib/siteOwners.js';
import type { PurchaseRow } from '../lib/ios/purchases.js';
import { fakeDomainsRepo, blankRow } from './ios/fakeDomainsRepo.js';

const NOW = 1_800_000_000_000;
const OWNER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const STRANGER = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const url = (slug: string) => `https://${slug}.vercel.app`;

const users: Record<string, { id: string; email: string; emailConfirmed: boolean }> = {
  'owner-jwt': { id: OWNER, email: 'barber@example.com', emailConfirmed: true },
  'stranger-jwt': { id: STRANGER, email: 'someone@example.com', emailConfirmed: true },
  'admin-jwt': { id: 'admin-id', email: ADMIN_EMAIL, emailConfirmed: true },
};

function memStore(rows: SiteOwnerRow[] = []): SiteOwnerStore & { rows: Map<string, SiteOwnerRow> } {
  const m = new Map(rows.map((r) => [r.slug, { ...r }]));
  return {
    rows: m,
    get: vi.fn(async (s: string) => (m.has(s) ? { ...m.get(s)! } : null)),
    insertIfAbsent: vi.fn(async (r: SiteOwnerRow) => (m.has(r.slug) ? false : (m.set(r.slug, { ...r }), true))),
    claim: vi.fn(async (s: string, uid: string, email: string, at: string) => {
      const r = m.get(s);
      if (!r || r.user_id || r.claim_email !== email) return false;
      Object.assign(r, { user_id: uid, owner_email: email, claim_email: null, claimed_at: at });
      return true;
    }),
    upsert: vi.fn(async (r: SiteOwnerRow) => { m.set(r.slug, { ...r }); }),
  };
}
const owned = (slug: string, user: string): SiteOwnerRow => ({ slug, user_id: user, claim_email: null, owner_email: 'barber@example.com', source: 'backfill', checkout_session_id: null });
const waiting = (slug: string, email: string): SiteOwnerRow => ({ slug, user_id: null, claim_email: email, source: 'checkout', checkout_session_id: 'cs_live_a1B2c3D4e5F6g7H8i9J0' });

interface World { claims?: Record<string, string[]>; stamps?: Record<string, string>; rows?: Record<string, PurchaseRow> }
function deps(store: SiteOwnerStore | undefined, w: World = {}) {
  return {
    userOf: vi.fn(async (t: string) => users[t] ?? null),
    findBySlug: vi.fn(async (s: string) => w.rows?.[s] ?? null),
    webClaimants: vi.fn(async (urls: string[]) => [...new Set(urls.flatMap((u) => w.claims?.[u] ?? []))]),
    storedStamp: vi.fn(async (s: string) => w.stamps?.[s] ?? null),
    ...(store ? { siteOwners: store } : {}),
    now: () => NOW,
  } satisfies Pick<DeployAuthDeps, 'userOf' | 'findBySlug' | 'webClaimants' | 'storedStamp' | 'siteOwners' | 'now'>;
}
const as = (token: string, siteId = 'old-shop') => ({ siteId, authorization: `Bearer ${token}` });
const NOT_AUTHORIZED = { ok: false, status: 403, error: 'not-authorized' };

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
const on = () => vi.stubEnv('DOMAIN_OWNER_ROWS', '1');

describe('the switch is read as exactly "1" at call time', () => {
  it.each([[undefined, false], ['', false], ['0', false], ['true', false], ['yes', false], [' 1', false], ['1', true]])('DOMAIN_OWNER_ROWS=%j → %s', (v, want) => {
    if (v === undefined) vi.stubEnv('DOMAIN_OWNER_ROWS', undefined as unknown as string);
    else vi.stubEnv('DOMAIN_OWNER_ROWS', v);
    expect(domainOwnerRowsOn()).toBe(want);
  });
});

describe('switch off: every answer as before (the interim `sites` rule)', () => {
  it('no owner row: the only `sites` claimant passes, whoever inserted the row (the H114 hole, pinned as today)', async () => {
    const d = deps(memStore(), { claims: { [url('old-shop')]: [STRANGER] } });
    expect(await authorizeSiteOwner(as('stranger-jwt'), d)).toMatchObject({ ok: true, target: 'old-shop', actor: 'web-user', userId: STRANGER });
    expect(d.webClaimants).toHaveBeenCalledTimes(1);
  });
  it('no owner row: a forged co-claim locks the real owner out (403), as today', async () => {
    const d = deps(memStore(), { claims: { [url('old-shop')]: [OWNER, STRANGER] } });
    expect(await authorizeSiteOwner(as('owner-jwt'), d)).toEqual(NOT_AUTHORIZED);
  });
  it('an unclaimed row the caller cannot claim keeps the interim rule', async () => {
    const d = deps(memStore([waiting('old-shop', 'payer@example.com')]), { claims: { [url('old-shop')]: [STRANGER] } });
    expect(await authorizeSiteOwner(as('stranger-jwt'), d)).toMatchObject({ ok: true, actor: 'web-user', userId: STRANGER });
  });
  it('no owner list at all: the interim rule', async () => {
    const d = deps(undefined, { claims: { [url('old-shop')]: [OWNER] } });
    expect(await authorizeSiteOwner(as('owner-jwt'), d)).toMatchObject({ ok: true, actor: 'web-user' });
  });
});

describe('switch on: a web slug needs a site_owners row the caller holds', () => {
  it('no owner row: the only `sites` claimant is refused 403 not-authorized, and neither `sites` nor the stored copy is read', async () => {
    on();
    const d = deps(memStore(), { claims: { [url('old-shop')]: [STRANGER] }, stamps: { 'old-shop': url('old-shop') } });
    expect(await authorizeSiteOwner(as('stranger-jwt'), d)).toEqual(NOT_AUTHORIZED);
    expect(d.webClaimants).not.toHaveBeenCalled();
    expect(d.storedStamp).not.toHaveBeenCalled();
  });
  it('no owner row: the legacy customer whose own `sites` row is the only claim is refused too (the backfill or set-web-owner comes first)', async () => {
    on();
    const d = deps(memStore(), { claims: { [url('old-shop')]: [OWNER] } });
    expect(await authorizeSiteOwner(as('owner-jwt'), d)).toEqual(NOT_AUTHORIZED);
  });
  it('the owner row decides: the owner passes whatever `sites` rows a stranger inserted; the stranger is refused', async () => {
    on();
    const d = deps(memStore([owned('old-shop', OWNER)]), { claims: { [url('old-shop')]: [OWNER, STRANGER] } });
    expect(await authorizeSiteOwner(as('owner-jwt'), d)).toMatchObject({ ok: true, target: 'old-shop', actor: 'web-user', userId: OWNER });
    expect(await authorizeSiteOwner(as('stranger-jwt'), d)).toEqual(NOT_AUTHORIZED);
    expect(d.webClaimants).not.toHaveBeenCalled();
  });
  it('an unclaimed row waiting for another email: the caller (sole `sites` claimant) is refused and nothing is claimed', async () => {
    on();
    const store = memStore([waiting('old-shop', 'payer@example.com')]);
    const d = deps(store, { claims: { [url('old-shop')]: [STRANGER] } });
    expect(await authorizeSiteOwner(as('stranger-jwt'), d)).toEqual(NOT_AUTHORIZED);
    expect(store.rows.get('old-shop')!.user_id).toBeNull();
    expect(d.webClaimants).not.toHaveBeenCalled();
  });
  it('an unclaimed row waiting for the caller\'s confirmed email is claimed on the way and passes', async () => {
    on();
    const store = memStore([waiting('old-shop', 'barber@example.com')]);
    const d = deps(store);
    expect(await authorizeSiteOwner(as('owner-jwt'), d)).toMatchObject({ ok: true, actor: 'web-user', userId: OWNER });
    expect(store.rows.get('old-shop')!.user_id).toBe(OWNER);
  });
  it('no owner list (deps without siteOwners): refused, fail closed', async () => {
    on();
    const d = deps(undefined, { claims: { [url('old-shop')]: [OWNER] } });
    expect(await authorizeSiteOwner(as('owner-jwt'), d)).toEqual(NOT_AUTHORIZED);
    expect(d.webClaimants).not.toHaveBeenCalled();
  });
  it('a failed owner-list read is 503, as before', async () => {
    on();
    const store = memStore();
    (store.get as any).mockRejectedValueOnce(new Error('db'));
    expect(await authorizeSiteOwner(as('owner-jwt'), deps(store))).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
  });
  it('unchanged: the admin (any slug), an app (iOS) slug, and no sign-in', async () => {
    on();
    const iosRow = { original_transaction_id: 'o1', product_id: 'p', environment: 'Production', site_slug: 'fade-lab', user_id: OWNER } as PurchaseRow;
    const d = deps(memStore(), { rows: { 'fade-lab': iosRow } });
    expect(await authorizeSiteOwner(as('admin-jwt'), d)).toMatchObject({ ok: true, target: 'old-shop', actor: 'admin' });
    expect(await authorizeSiteOwner(as('owner-jwt', 'fade-lab'), d)).toMatchObject({ ok: true, target: 'fade-lab', actor: 'app-owner' });
    expect(await authorizeSiteOwner(as('stranger-jwt', 'fade-lab'), d)).toEqual(NOT_AUTHORIZED);
    expect(await authorizeSiteOwner({ siteId: 'old-shop' }, d)).toEqual({ ok: false, status: 401, error: 'sign-in-required' });
  });
});

describe('the domain routes follow it (lib/webDomains.ts)', () => {
  const END = Math.floor((NOW + 90 * 86400_000) / 1000);
  function panel(store: SiteOwnerStore, w: World) {
    const repo = fakeDomainsRepo([
      blankRow({ original_transaction_id: 'stripe:sub_dom', source: 'stripe', site_slug: 'old-shop', domain: 'oldshop.com', state: 'live', environment: 'Production', auto_renew: true }),
    ]);
    let sub: any = { customer: 'cus_owner', status: 'active', current_period_end: END, cancel_at_period_end: false };
    const setRenewal = vi.fn(async (_id: string, cancel: boolean) => { sub = { ...sub, cancel_at_period_end: cancel }; return { ok: true, status: 200, data: {} }; });
    const createPortalSession = vi.fn(async () => ({ ok: true, data: { url: 'https://billing.stripe.com/p/session_x' } }));
    const a = deps(store, w);
    return {
      setRenewal, createPortalSession,
      deps: {
        authorize: (siteId: unknown, authorization: unknown) => authorizeSiteOwner({ siteId, authorization }, a),
        flow: { repo }, getSubscription: vi.fn(async () => sub), createPortalSession, setRenewal,
      } as any,
    };
  }
  const forged = { claims: { [url('old-shop')]: [STRANGER] } };

  it('switch off: a stranger whose inserted `sites` row is the only claim turns the owner\'s renewal off (as today)', async () => {
    const t = panel(memStore(), forged);
    const r = await webDomainRenewal('cancel-renewal', { siteId: 'old-shop' }, 'Bearer stranger-jwt', t.deps, () => NOW);
    expect(r.status).toBe(200);
    expect(t.setRenewal).toHaveBeenCalledWith('sub_dom', true, expect.any(String));
  });
  it('switch on: the same stranger gets 403 on cancel-renewal, the portal and the panel, and Stripe is never called', async () => {
    on();
    const t = panel(memStore(), forged);
    expect(await webDomainRenewal('cancel-renewal', { siteId: 'old-shop' }, 'Bearer stranger-jwt', t.deps, () => NOW)).toEqual({ status: 403, body: { error: 'not-authorized' } });
    expect(await webDomainPortal({ siteId: 'old-shop' }, 'Bearer stranger-jwt', 'https://aibarber.org', t.deps)).toEqual({ status: 403, body: { error: 'not-authorized' } });
    expect(await webDomainPanelStatus({ siteId: 'old-shop' }, 'Bearer stranger-jwt', t.deps)).toEqual({ status: 403, body: { error: 'not-authorized' } });
    expect(t.setRenewal).not.toHaveBeenCalled();
    expect(t.createPortalSession).not.toHaveBeenCalled();
    expect(t.deps.getSubscription).not.toHaveBeenCalled();
  });
  it('switch on: the owner with a claimed row reaches the panel and can turn renewal off despite a stranger\'s co-claim', async () => {
    on();
    const t = panel(memStore([owned('old-shop', OWNER)]), { claims: { [url('old-shop')]: [OWNER, STRANGER] } });
    expect((await webDomainPanelStatus({ siteId: 'old-shop' }, 'Bearer owner-jwt', t.deps)).status).toBe(200);
    expect((await webDomainRenewal('cancel-renewal', { siteId: 'old-shop' }, 'Bearer owner-jwt', t.deps, () => NOW)).status).toBe(200);
    expect(t.setRenewal).toHaveBeenCalledTimes(1);
  });
});
