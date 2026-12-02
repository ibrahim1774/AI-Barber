// H76: LEGACY_DEPLOY_OWNER_ROWS. With the switch on, the old /api/deploy-site no longer lets a
// signed-in caller in on a web slug with no site_owners row through the two interim rules (own
// `sites` row on a published site; an existing, unstamped Vercel project). Switch off: as before.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { authorizeDeploy, CHECKOUT_PROOF_MAX_AGE_MS, type CheckoutProof, type DeployAuthDeps } from '../lib/deployAuth.js';
import { deploySite, type DeploySiteDeps } from '../api/deploy-site.js';
import { ADMIN_EMAIL } from '../lib/admin/auth.js';
import {
  deployOwnerAlertMail, legacyDeployOwnerRowsOn, makeDeployOwnerAlerter, OWNER_NOT_SET, ownerRowMissing, type DeployOwnerAlert,
} from '../lib/legacyDeployOwner.js';
import type { SiteOwnerRow, SiteOwnerStore } from '../lib/siteOwners.js';
import type { PurchaseRow } from '../lib/ios/purchases.js';
import { deployErrorMessage } from '../services/publishTarget.js';

const NOW = 1_800_000_000_000;
const A = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const B = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const SESSION = 'cs_live_a1B2c3D4e5F6g7H8i9J0';
const url = (slug: string) => `https://${slug}.vercel.app`;

const users: Record<string, { id: string; email: string; emailConfirmed: boolean }> = {
  'a-jwt': { id: A, email: 'barber@example.com', emailConfirmed: true },
  'b-jwt': { id: B, email: 'someone@example.com', emailConfirmed: true },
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
const owned = (slug: string, user: string): SiteOwnerRow => ({ slug, user_id: user, claim_email: null, owner_email: 'x@example.com', source: 'backfill', checkout_session_id: null });
const unclaimed = (slug: string, email: string): SiteOwnerRow => ({ slug, user_id: null, claim_email: email, source: 'checkout', checkout_session_id: SESSION });

interface World {
  claims?: Record<string, string[]>;
  stamps?: Record<string, string>;
  projects?: string[];
  rows?: Record<string, PurchaseRow>;
  sessions?: Record<string, CheckoutProof>;
}
function deps(store: SiteOwnerStore | undefined, w: World = {}) {
  return {
    userOf: vi.fn(async (t: string) => users[t] ?? null),
    findBySlug: vi.fn(async (s: string) => w.rows?.[s] ?? null),
    checkoutSession: vi.fn(async (id: string) => w.sessions?.[id] ?? null),
    webClaimants: vi.fn(async (urls: string[]) => [...new Set(urls.flatMap((u) => w.claims?.[u] ?? []))]),
    storedStamp: vi.fn(async (s: string) => w.stamps?.[s] ?? null),
    projectExists: vi.fn(async (s: string) => (w.projects ? w.projects.includes(s) : true)),
    ...(store ? { siteOwners: store } : {}),
    now: () => NOW,
  } satisfies DeployAuthDeps;
}
const as = (token: string, siteId = 'old-shop', extra: Record<string, unknown> = {}) => ({ siteId, authorization: `Bearer ${token}`, ...extra });
const notSet = (rule: DeployOwnerAlert['rule'], over: Partial<DeployOwnerAlert> = {}) => ({
  ok: false, status: 403, error: 'owner-not-set',
  ownerAlert: { slug: 'old-shop', userId: A, email: 'barber@example.com', rule, hint: null, ...over },
});

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('the switch is read as exactly "1" at call time', () => {
  it.each([[undefined, false], ['', false], ['0', false], ['true', false], ['yes', false], [' 1', false], ['1', true]])('LEGACY_DEPLOY_OWNER_ROWS=%j → %s', (v, on) => {
    if (v === undefined) vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', undefined as unknown as string);
    else vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', v);
    expect(legacyDeployOwnerRowsOn()).toBe(on);
  });

  it('ownerRowMissing reads nothing with the switch off', async () => {
    const store = memStore();
    expect(await ownerRowMissing('old-shop', store, 100)).toBe(false);
    expect(await ownerRowMissing('old-shop', undefined, 100)).toBe(false);
    expect(store.get).not.toHaveBeenCalled();
  });
});

describe.each([['unset', undefined], ['0', '0'], ['true', 'true']])('switch off (%s): every answer is as before', (_l, v) => {
  beforeEach(() => { if (v !== undefined) vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', v); });

  it('an existing, unstamped, unclaimed project with no owner row → ok (the old rule)', async () => {
    const store = memStore();
    const d = deps(store, { projects: ['old-shop'] });
    expect(await authorizeDeploy(as('b-jwt'), d)).toEqual({ ok: true, target: 'old-shop', row: null, actor: 'web-user', userId: B, user: users['b-jwt'] });
    // Only the owner verdict's own read: the switch reads nothing more.
    expect(store.get).toHaveBeenCalledTimes(1);
  });

  it('a published site the caller alone claims, no owner row → ok', async () => {
    const d = deps(memStore(), { stamps: { 'old-shop': url('old-shop') }, claims: { [url('old-shop')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt'), d)).toMatchObject({ ok: true, actor: 'web-user', userId: A });
  });

  it('no owner list at all → the interim rules, as before', async () => {
    expect((await authorizeDeploy(as('b-jwt'), deps(undefined, { projects: ['old-shop'] }))).ok).toBe(true);
  });

  it('a rename by the old address\'s only `sites` claimant, no owner rows → ok; the old address\'s row is not read and nothing is written', async () => {
    const store = memStore();
    const d = deps(store, { projects: ['old-shop'], claims: { [url('old-shop')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('old-shop') }), d))
      .toEqual({ ok: true, target: 'new-name', row: null, actor: 'web-user', userId: A, user: users['a-jwt'] });
    expect(store.get).toHaveBeenCalledTimes(1);
    expect(store.get).toHaveBeenCalledWith('new-name');
    expect(store.insertIfAbsent).not.toHaveBeenCalled();
  });

  it('a paid checkout naming a live slug with no owner row → ok, as before; a failed live check → ok (no owner recorded)', async () => {
    const proof: CheckoutProof = { paid: true, status: 'complete', mode: 'subscription', siteId: 'old-shop', app: 'aibarber', created: Math.floor(NOW / 1000) - 60 };
    const d = deps(memStore(), { projects: ['old-shop'], sessions: { [SESSION]: proof } });
    expect(await authorizeDeploy({ siteId: 'old-shop', checkoutSessionId: SESSION }, d))
      .toMatchObject({ ok: true, actor: 'checkout', checkout: { firstPublish: false } });
    const failing = deps(memStore(), { sessions: { [SESSION]: proof } });
    failing.projectExists.mockRejectedValueOnce(new Error('vercel down'));
    expect(await authorizeDeploy({ siteId: 'old-shop', checkoutSessionId: SESSION }, failing))
      .toMatchObject({ ok: true, actor: 'checkout', checkout: { firstPublish: false } });
  });
});

describe('switch on (LEGACY_DEPLOY_OWNER_ROWS=1)', () => {
  beforeEach(() => vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', '1'));

  it('an existing, unstamped project with no owner row → 403 owner-not-set (any signed-in account, PrimeHub or not)', async () => {
    const d = deps(memStore(), { projects: ['old-shop'] });
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual(notSet('existing-project'));
    // An existing project the caller even claims in `sites`: still refused.
    const claimed = deps(memStore(), { projects: ['old-shop'], claims: { [url('old-shop')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt'), claimed)).toEqual(notSet('existing-project'));
  });

  it('a published (stamped) site the caller alone claims in `sites`, no owner row → 403 owner-not-set', async () => {
    const d = deps(memStore(), { stamps: { 'old-shop': url('old-shop') }, claims: { [url('old-shop')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual(notSet('own-sites-row'));
  });

  it('the editor\'s deployedUrl hint naming another slug goes into the alert', async () => {
    const d = deps(memStore(), { projects: ['old-shop', 'older-name'] });
    expect(await authorizeDeploy(as('a-jwt', 'old-shop', { deployedUrl: 'https://older-name.vercel.app' }), d))
      .toEqual(notSet('existing-project', { hint: 'older-name' }));
    // The same slug as hint: no hint.
    expect(await authorizeDeploy(as('a-jwt', 'old-shop', { deployedUrl: url('old-shop') }), d)).toEqual(notSet('existing-project'));
  });

  it('the owner row\'s account deploys; anyone else is 403 not-authorized (no alert)', async () => {
    const store = memStore([owned('old-shop', A)]);
    const d = deps(store, { projects: ['old-shop'], claims: { [url('old-shop')]: [B] } });
    expect(await authorizeDeploy(as('a-jwt'), d)).toMatchObject({ ok: true, actor: 'web-user', userId: A });
    expect(await authorizeDeploy(as('b-jwt'), d)).toEqual({ ok: false, status: 403, error: 'not-authorized' });
  });

  it('a row not claimed yet keeps the interim rules (pinned known gap: a buyer signed in with another email is not locked out, and nor is anyone else)', async () => {
    const store = memStore([unclaimed('old-shop', 'paid-with@example.com')]);
    expect((await authorizeDeploy(as('a-jwt'), deps(store, { projects: ['old-shop'] }))).ok).toBe(true);
    const stamped = deps(store, { stamps: { 'old-shop': url('old-shop') }, claims: { [url('old-shop')]: [A] } });
    expect((await authorizeDeploy(as('a-jwt'), stamped)).ok).toBe(true);
    // The checkout email's own confirmed account claims it and is the owner from then on.
    const mine = memStore([unclaimed('old-shop', 'barber@example.com')]);
    expect(await authorizeDeploy(as('a-jwt'), deps(mine, { projects: ['old-shop'] }))).toMatchObject({ ok: true, userId: A });
    expect(mine.rows.get('old-shop')).toMatchObject({ user_id: A });
  });

  it('refusals that already refused are unchanged: co-claimed, someone else\'s published site, a brand-new project', async () => {
    const store = memStore();
    expect(await authorizeDeploy(as('a-jwt'), deps(store, { claims: { [url('old-shop')]: [A, B] } })))
      .toEqual({ ok: false, status: 403, error: 'not-authorized' });
    expect(await authorizeDeploy(as('a-jwt'), deps(store, { stamps: { 'old-shop': url('old-shop') } })))
      .toEqual({ ok: false, status: 403, error: 'not-authorized' });
    expect(await authorizeDeploy(as('a-jwt'), deps(store, { projects: [] })))
      .toEqual({ ok: false, status: 403, error: 'new-site-needs-checkout' });
  });

  describe('rename (a new project from the editor\'s old address)', () => {
    const renameWorld: World = { projects: ['old-shop'], claims: { [url('old-shop')]: [A] } };
    const rename = (token = 'a-jwt') => as(token, 'new-name', { deployedUrl: url('old-shop') });

    it('the caller holds the old address\'s owner row → allowed, and the new address gets the same owner before the deploy; the next publish is the owner\'s', async () => {
      const store = memStore([{ ...owned('old-shop', A), owner_email: 'barber@example.com', source: 'checkout', checkout_session_id: SESSION }]);
      expect(await authorizeDeploy(rename(), deps(store, renameWorld)))
        .toEqual({ ok: true, target: 'new-name', row: null, actor: 'web-user', userId: A, user: users['a-jwt'] });
      // Same owner and provenance, no checkout session (it would disturb the pay-first one-site-per-session check).
      expect(store.rows.get('new-name')).toEqual({
        slug: 'new-name', user_id: A, claim_email: null, owner_email: 'barber@example.com', source: 'checkout', checkout_session_id: null,
      });
      expect(store.rows.get('old-shop')).toMatchObject({ user_id: A, checkout_session_id: SESSION });
      // The project now exists and the editor's address is the new one: the owner row lets the owner in.
      const after: World = { projects: ['old-shop', 'new-name'], claims: { [url('old-shop')]: [A], [url('new-name')]: [A] } };
      expect((await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('new-name') }), deps(store, after))).ok).toBe(true);
    });

    it('an old address published by the web app (webapp: row) keeps its kind on the new row, so the account\'s legacy mark does not change', async () => {
      const store = memStore([{ ...owned('old-shop', A), owner_email: 'barber@example.com', source: 'checkout', checkout_session_id: 'webapp:sub_123' }]);
      expect((await authorizeDeploy(rename(), deps(store, renameWorld))).ok).toBe(true);
      expect(store.rows.get('new-name')).toMatchObject({ user_id: A, checkout_session_id: 'webapp:sub_123' });
    });

    it('the caller\'s confirmed email is the old address\'s unclaimed checkout email → claimed, then allowed', async () => {
      const store = memStore([unclaimed('old-shop', 'barber@example.com')]);
      expect(await authorizeDeploy(rename(), deps(store, renameWorld))).toMatchObject({ ok: true, target: 'new-name', userId: A });
      expect(store.rows.get('old-shop')).toMatchObject({ user_id: A });
      expect(store.rows.get('new-name')).toMatchObject({ user_id: A, owner_email: 'barber@example.com', checkout_session_id: null });
    });

    it('the old address has no owner row (an unbackfilled legacy site, a PrimeHub project the caller claims in `sites`) → 403 owner-not-set, nothing written, alert names the old address', async () => {
      const store = memStore();
      const d = deps(store, renameWorld);
      expect(await authorizeDeploy(rename(), d)).toEqual(notSet('rename', { slug: 'new-name', hint: 'old-shop' }));
      expect(store.insertIfAbsent).not.toHaveBeenCalled();
      expect(store.rows.size).toBe(0);
      // A row nobody can claim yet (claim email of another address) is not the caller's either.
      const pending = memStore([unclaimed('old-shop', 'paid-with@example.com')]);
      expect(await authorizeDeploy(rename(), deps(pending, renameWorld))).toEqual(notSet('rename', { slug: 'new-name', hint: 'old-shop' }));
      expect(pending.rows.has('new-name')).toBe(false);
      // No owner list at all: nothing can prove it.
      expect(await authorizeDeploy(rename(), deps(undefined, renameWorld))).toEqual(notSet('rename', { slug: 'new-name', hint: 'old-shop' }));
    });

    it('the old address is another account\'s → 403 not-authorized, nothing written, no alert', async () => {
      const store = memStore([owned('old-shop', B)]);
      expect(await authorizeDeploy(rename(), deps(store, renameWorld))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      expect(store.rows.has('new-name')).toBe(false);
    });

    it('the new address got another row first (a checkout email not yet live) → 403 not-authorized', async () => {
      const store = memStore([owned('old-shop', A)]);
      // The webhook records a pending claim on 'new-name' between the owner check and the write.
      (store.insertIfAbsent as any).mockImplementationOnce(async () => { store.rows.set('new-name', unclaimed('new-name', 'paid-with@example.com')); return false; });
      expect(await authorizeDeploy(rename(), deps(store, renameWorld))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      expect(store.rows.get('new-name')).toMatchObject({ user_id: null, claim_email: 'paid-with@example.com' });
    });

    it('the new address got the CALLER\'s own row first (two publishes from the same editor at once) → allowed, that row left as it is', async () => {
      const store = memStore([{ ...owned('old-shop', A), owner_email: 'barber@example.com' }]);
      const first: SiteOwnerRow = { slug: 'new-name', user_id: A, claim_email: null, owner_email: 'barber@example.com', source: 'backfill', checkout_session_id: null };
      // The other publish wrote the new address's row between this one's owner check and its write.
      (store.insertIfAbsent as any).mockImplementationOnce(async () => { store.rows.set('new-name', { ...first }); return false; });
      expect(await authorizeDeploy(rename(), deps(store, renameWorld)))
        .toEqual({ ok: true, target: 'new-name', row: null, actor: 'web-user', userId: A, user: users['a-jwt'] });
      expect(store.rows.get('new-name')).toEqual(first);
      expect(store.upsert).not.toHaveBeenCalled();
    });

    it('the old address\'s row changed hands between the owner check and the re-read → 403 not-authorized, nothing written', async () => {
      const store = memStore([owned('old-shop', A)]);
      const get = store.get as any;
      const real = get.getMockImplementation();
      let oldReads = 0;
      // The owner check sees the caller's row; the re-read sees another account's.
      get.mockImplementation(async (s: string) => (s === 'old-shop' && ++oldReads > 1 ? owned('old-shop', B) : real(s)));
      expect(await authorizeDeploy(rename(), deps(store, renameWorld))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      expect(oldReads).toBe(2);
      expect(store.insertIfAbsent).not.toHaveBeenCalled();
      expect(store.rows.has('new-name')).toBe(false);
    });

    it('an owned old row with no owner email, and a caller with no email → 403 owner-not-set, nothing written (a row needs an owner email)', async () => {
      const store = memStore([{ ...owned('old-shop', A), owner_email: null }]);
      const d = { ...deps(store, renameWorld), userOf: vi.fn(async () => ({ id: A, email: null, emailConfirmed: false })) };
      expect(await authorizeDeploy(rename(), d)).toEqual(notSet('rename', { slug: 'new-name', hint: 'old-shop', email: null }));
      expect(store.insertIfAbsent).not.toHaveBeenCalled();
      expect(store.rows.has('new-name')).toBe(false);
    });

    it('the owner row write failing → 503, never a project without an owner row', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const store = memStore([owned('old-shop', A)]);
      (store.insertIfAbsent as any).mockRejectedValueOnce(new Error('db down'));
      expect(await authorizeDeploy(rename(), deps(store, renameWorld))).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    });

    it('unchanged: a caller who is not the only `sites` claimant of the old address → 403 new-site-needs-checkout', async () => {
      const store = memStore([owned('old-shop', A)]);
      const shared = deps(store, { projects: ['old-shop'], claims: { [url('old-shop')]: [A, B] } });
      expect(await authorizeDeploy(rename(), shared)).toEqual({ ok: false, status: 403, error: 'new-site-needs-checkout' });
      expect(store.rows.has('new-name')).toBe(false);
    });
  });

  describe('a paid checkout', () => {
    const proof = (over: Partial<CheckoutProof> = {}): CheckoutProof => ({
      paid: true, status: 'complete', mode: 'subscription', siteId: 'old-shop', app: 'aibarber', created: Math.floor(NOW / 1000) - 60, email: 'payer@example.com', ...over,
    });
    const checkout = (extra: Record<string, unknown> = {}) => ({ siteId: 'old-shop', checkoutSessionId: SESSION, ...extra });

    it('a brand-new slug (no project, no stamp), empty owner list → still deploys as the first publish', async () => {
      const d = deps(memStore(), { projects: [], sessions: { [SESSION]: proof() } });
      expect(await authorizeDeploy(checkout(), d)).toMatchObject({ ok: true, actor: 'checkout', checkout: { sessionId: SESSION, firstPublish: true } });
    });

    it('a live slug with no owner row (a PrimeHub project, an unbackfilled legacy site) → 403 owner-not-set with an alert, signed out or in', async () => {
      const d = deps(memStore(), { projects: ['old-shop'], sessions: { [SESSION]: proof() } });
      expect(await authorizeDeploy(checkout(), d)).toEqual({
        ok: false, status: 403, error: 'owner-not-set',
        ownerAlert: { slug: 'old-shop', userId: null, email: null, rule: 'paid-checkout', hint: null, checkout: { sessionId: SESSION, payerEmail: 'payer@example.com' } },
      });
      // Signed in as well: the same answer, with the account in the alert.
      expect(await authorizeDeploy(checkout({ authorization: 'Bearer a-jwt' }), d)).toEqual({
        ok: false, status: 403, error: 'owner-not-set',
        ownerAlert: { slug: 'old-shop', userId: A, email: 'barber@example.com', rule: 'paid-checkout', hint: null, checkout: { sessionId: SESSION, payerEmail: 'payer@example.com' } },
      });
      // Stamped but no project (or both): live all the same.
      const stamped = deps(memStore(), { projects: [], stamps: { 'old-shop': url('old-shop') }, sessions: { [SESSION]: proof() } });
      expect(await authorizeDeploy(checkout(), stamped)).toMatchObject({ ok: false, status: 403, error: 'owner-not-set' });
      // No owner list at all: nothing can prove it.
      expect(await authorizeDeploy(checkout(), deps(undefined, { projects: ['old-shop'], sessions: { [SESSION]: proof() } })))
        .toMatchObject({ ok: false, status: 403, error: 'owner-not-set' });
    });

    it('kept: the buyer\'s own replay (the row carries this session) and the owner\'s re-checkout paid with the owner\'s email', async () => {
      const replay = deps(memStore([unclaimed('old-shop', 'payer@example.com')]), { projects: ['old-shop'], sessions: { [SESSION]: proof() } });
      expect(await authorizeDeploy(checkout(), replay)).toMatchObject({ ok: true, actor: 'checkout', checkout: { firstPublish: false } });
      const earlier = new Date(NOW - 3600_000).toISOString();
      const recheckout = deps(memStore([{ ...owned('old-shop', A), owner_email: 'payer@example.com', checkout_session_id: 'cs_live_older000000', created_at: earlier }]),
        { projects: ['old-shop'], sessions: { [SESSION]: proof() } });
      expect(await authorizeDeploy(checkout(), recheckout)).toMatchObject({ ok: true, actor: 'checkout' });
    });

    it('the live check failing with no owner row → 503 (it cannot tell a first publish from a takeover)', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const d = deps(memStore(), { sessions: { [SESSION]: proof() } });
      d.projectExists.mockRejectedValueOnce(new Error('vercel down'));
      expect(await authorizeDeploy(checkout(), d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    });
  });

  it('the admin and an app site\'s owner are not affected', async () => {
    const store = memStore();
    expect(await authorizeDeploy(as('admin-jwt'), deps(store, { projects: ['old-shop'] }))).toMatchObject({ ok: true, actor: 'admin' });
    const appRow: PurchaseRow = {
      original_transaction_id: 'o1', product_id: 'p', environment: 'Production', site_slug: 'old-shop', user_id: A,
      expires_at: null, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null,
    };
    expect(await authorizeDeploy(as('a-jwt'), deps(store, { rows: { 'old-shop': appRow } }))).toMatchObject({ ok: true, actor: 'app-owner' });
    expect(CHECKOUT_PROOF_MAX_AGE_MS).toBeGreaterThan(0);
  });

  it('no owner list at all → refused (nothing can prove ownership)', async () => {
    expect(await authorizeDeploy(as('a-jwt'), deps(undefined, { projects: ['old-shop'] }))).toEqual(notSet('existing-project'));
  });

  it('the owner row read failing or hanging → 503, never a deploy', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = memStore();
    // The owner verdict's read answers; the switch's own read fails.
    (store.get as any).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('db down'));
    expect(await authorizeDeploy(as('a-jwt'), deps(store, { projects: ['old-shop'] }))).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    const slow = memStore();
    (slow.get as any).mockResolvedValueOnce(null).mockImplementationOnce(() => new Promise(() => {}));
    const d = { ...deps(slow, { projects: ['old-shop'] }), lookupTimeoutMs: 20 };
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
  });
});

describe('the owner alert', () => {
  const alert: DeployOwnerAlert = { slug: 'old-shop', userId: A, email: 'barber@example.com', rule: 'existing-project', hint: null };

  it('says which site, which account and how to fix it; plain words, no em dash', () => {
    const { subject, lines } = deployOwnerAlertMail({ ...alert, hint: 'older-name' });
    expect(subject).toBe('Site publish refused, no owner on record: old-shop');
    const text = lines.join('\n');
    expect(text).toContain('site: old-shop (https://old-shop.vercel.app)');
    expect(text).toContain(`account: ${A}`);
    expect(text).toContain('email: barber@example.com');
    expect(text).toContain('node scripts/admin-sites.mjs set-web-owner old-shop <their email>');
    expect(text).toContain('older-name');
    expect(`${subject}\n${text}`).not.toMatch(/—|–/);
    expect(deployOwnerAlertMail({ ...alert, rule: 'own-sites-row', email: null }).lines.join('\n')).toMatch(/own sites row[\s\S]*email: \(unknown\)|email: \(unknown\)[\s\S]*own sites row/);
  });

  it('warns that a refused publish is not proof of ownership, before the command, and only offers the command for a confirmed payer', () => {
    const { lines } = deployOwnerAlertMail(alert);
    const warn = lines.findIndex((l) => /A refused publish is not proof of ownership\. Check the Stripe checkout email for this site and its Vercel project/.test(l));
    const cmd = lines.findIndex((l) => l.includes('set-web-owner'));
    expect(warn).toBeGreaterThanOrEqual(0);
    expect(cmd).toBeGreaterThan(warn);
    expect(lines[cmd]).toMatch(/^If you have confirmed who paid/);
  });

  it('a refused rename: the command names the OLD address (the new one gets its row on the next publish)', () => {
    const text = deployOwnerAlertMail({ ...alert, slug: 'new-name', rule: 'rename', hint: 'old-shop' }).lines.join('\n');
    expect(text).toContain('site: new-name (https://new-name.vercel.app)');
    expect(text).toContain('node scripts/admin-sites.mjs set-web-owner old-shop <their email>');
    expect(text).not.toContain('set-web-owner new-name');
    expect(text).toMatch(/rename from old-shop/);
    expect(text).not.toMatch(/—|–/);
  });

  it('a refused paid checkout: the session and who paid, signed out, and what to do when the payer does not own the site', () => {
    const text = deployOwnerAlertMail({ ...alert, userId: null, email: null, rule: 'paid-checkout', checkout: { sessionId: SESSION, payerEmail: 'payer@example.com' } }).lines.join('\n');
    expect(text).toContain('account: (not signed in)');
    expect(text).toContain(`checkout: ${SESSION}, paid by payer@example.com`);
    expect(text).toMatch(/refund/i);
    expect(text).not.toMatch(/there is nothing to do/);
    expect(text).not.toMatch(/—|–/);
  });

  it('a refused paid checkout never says nothing was published: the Stripe webhook and the sweeper still publish the stored copy, so the operator checks the live site', () => {
    const lines = deployOwnerAlertMail({ ...alert, userId: null, email: null, rule: 'paid-checkout', checkout: { sessionId: SESSION, payerEmail: 'payer@example.com' } }).lines;
    const text = lines.join('\n');
    expect(text).not.toMatch(/nothing was published/i);
    expect(text).toMatch(/Stripe webhook[\s\S]*sweeper[\s\S]*still publish the payer's stored copy/);
    expect(text).toMatch(/check the live site/i);
    const refund = lines.find((l) => /refund/i.test(l))!;
    expect(refund).toMatch(/check the live site/i);
    expect(refund).not.toMatch(/nothing was published/i);
    // Every other rule: this request was refused; no alert claims more than that.
    for (const rule of ['own-sites-row', 'existing-project', 'rename'] as const) {
      const other = deployOwnerAlertMail({ ...alert, rule, hint: rule === 'rename' ? 'old-shop' : null }).lines.join('\n');
      expect(other).not.toMatch(/nothing was published/i);
      expect(other).toContain('so this publish was refused');
      expect(other).not.toMatch(/webhook/i);
    }
  });

  it('a refused rename: one alert per OLD address and account, whatever new name is asked for (no mail flood)', async () => {
    const send = vi.fn(async () => {});
    const fire = makeDeployOwnerAlerter(send, { now: () => NOW });
    const renamed: DeployOwnerAlert = { ...alert, slug: 'free-host-1', rule: 'rename', hint: 'old-shop' };
    expect(await fire(renamed)).toBe(true);
    expect(await fire({ ...renamed, slug: 'free-host-2' })).toBe(false);
    expect(await fire({ ...renamed, slug: 'free-host-3' })).toBe(false);
    expect(await fire({ ...renamed, userId: B })).toBe(true);
    expect(await fire({ ...renamed, hint: 'other-old' })).toBe(true);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('signed out: one alert per site and checkout session', async () => {
    const send = vi.fn(async () => {});
    const fire = makeDeployOwnerAlerter(send, { now: () => NOW });
    const paid: DeployOwnerAlert = { ...alert, userId: null, email: null, rule: 'paid-checkout', checkout: { sessionId: SESSION, payerEmail: null } };
    expect(await fire(paid)).toBe(true);
    expect(await fire(paid)).toBe(false);
    expect(await fire({ ...paid, checkout: { sessionId: 'cs_live_other0000000000', payerEmail: null } })).toBe(true);
  });

  it('sends once per site and account per window; another account or site, or a later window, sends again', async () => {
    let t = NOW;
    const send = vi.fn(async () => {});
    const fire = makeDeployOwnerAlerter(send, { now: () => t, windowMs: 1000 });
    expect(await fire(alert)).toBe(true);
    expect(await fire(alert)).toBe(false);
    expect(await fire({ ...alert, userId: B })).toBe(true);
    expect(await fire({ ...alert, slug: 'other-shop' })).toBe(true);
    t += 1001;
    expect(await fire(alert)).toBe(true);
    expect(send).toHaveBeenCalledTimes(4);
    expect(send).toHaveBeenCalledWith('Site publish refused, no owner on record: old-shop', expect.any(Array));
  });

  it('a failing or hanging send never throws, is capped, and is tried again next time', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = vi.fn(async () => { throw new Error('mail down'); });
    const fire = makeDeployOwnerAlerter(failing, { now: () => NOW });
    expect(await fire(alert)).toBe(false);
    expect(await fire(alert)).toBe(false);
    expect(failing).toHaveBeenCalledTimes(2);
    const syncThrow = makeDeployOwnerAlerter(() => { throw new Error('sync'); }, { now: () => NOW });
    expect(await syncThrow(alert)).toBe(false);
    const hanging = makeDeployOwnerAlerter(() => new Promise<void>(() => {}), { now: () => NOW, timeoutMs: 20 });
    expect(await hanging(alert)).toBe(false);
  });

  it('an overall cap per instance: many accounts × many un-owned sites send at most 10 alerts an hour plus one summary; the rest are logged', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let t = NOW;
    const send = vi.fn(async (_s: string, _l: string[]) => {});
    const fire = makeDeployOwnerAlerter(send, { now: () => t });
    const slugs = Array.from({ length: 13 }, (_, i) => `primehub-${i}`);
    let mailed = 0;
    for (const userId of [A, B, 'c-account']) for (const slug of slugs) if (await fire({ ...alert, slug, userId })) mailed++;
    expect(mailed).toBe(10);
    expect(send).toHaveBeenCalledTimes(11);
    const [subject, lines] = send.mock.calls[10];
    expect(subject).toBe('Site publish refusals: owner alerts paused for the rest of the hour');
    expect(lines.join('\n')).toMatch(/More than 10 publishes were refused/);
    expect(lines.join('\n')).toMatch(/owner alert not mailed/);
    expect(`${subject}\n${lines.join('\n')}`).not.toMatch(/—|–/);
    // One log line per refusal that was not mailed.
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('owner alert not mailed'))).toHaveLength(39 - 10);
    // Not mailed is not remembered: once the hour is over the same refusal is mailed.
    t += 3600 * 1000;
    expect(await fire({ ...alert, slug: 'primehub-12', userId: 'c-account' })).toBe(true);
    expect(send).toHaveBeenCalledTimes(12);
  });

  it('the cap counts attempts: a mail outage does not turn every refusal into a send', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failing = vi.fn(async () => { throw new Error('mail down'); });
    const fire = makeDeployOwnerAlerter(failing, { now: () => NOW, maxPerHour: 3 });
    for (let i = 0; i < 20; i++) expect(await fire({ ...alert, slug: `s${i}` })).toBe(false);
    expect(failing).toHaveBeenCalledTimes(4); // 3 alerts and the one summary
  });

  it('keeps at most maxKeys entries (oldest dropped)', async () => {
    const send = vi.fn(async () => {});
    const fire = makeDeployOwnerAlerter(send, { now: () => NOW, maxKeys: 2 });
    await fire({ ...alert, slug: 's1' });
    await fire({ ...alert, slug: 's2' });
    await fire({ ...alert, slug: 's3' });
    expect(await fire({ ...alert, slug: 's1' })).toBe(true);
    expect(await fire({ ...alert, slug: 's3' })).toBe(false);
  });
});

describe('/api/deploy-site with the switch on', () => {
  const res = () => { const r: any = { statusCode: 0, body: null, setHeader() {}, status(c: number) { this.statusCode = c; return this; }, json(b: unknown) { this.body = b; return this; }, end() { return this; } }; return r; };
  const handlerDeps = (store: SiteOwnerStore, alert?: (a: DeployOwnerAlert) => Promise<boolean>): DeploySiteDeps & { deployed: string[] } => {
    const deployed: string[] = [];
    return {
      deployed,
      auth: {
        userOf: async (t) => users[t] ?? null, findBySlug: async () => null, checkoutSession: async () => null, webClaimants: async () => [A],
        storedStamp: async () => url('old-shop'), projectExists: async () => true, siteOwners: store, now: () => NOW,
      },
      deploy: { deploy: async (i) => { deployed.push(i.siteId); return { deploymentUrl: url(i.siteId), uploadedImages: {} }; }, writePending: async () => {}, now: () => NOW },
      limiter: { allow: async () => true },
      ...(alert ? { alert } : {}),
    };
  };
  const req = { method: 'POST', body: { siteId: 'old-shop', html: '<h1>x</h1>' }, headers: { authorization: 'Bearer a-jwt' } };

  it('403 { ok:false, error:"owner-not-set" } only (no alert detail in the body), nothing deployed, the owner alerted once', async () => {
    vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', '1');
    const alert = vi.fn(async (_a: DeployOwnerAlert) => true);
    const d = handlerDeps(memStore(), alert);
    const r = res();
    await deploySite(req, r, d);
    expect(r.statusCode).toBe(403);
    expect(r.body).toEqual({ ok: false, error: OWNER_NOT_SET });
    expect(d.deployed).toEqual([]);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith({ slug: 'old-shop', userId: A, email: 'barber@example.com', rule: 'own-sites-row', hint: null });
  });

  it('an alert that throws still answers the same 403; no alert dep is fine too', async () => {
    vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = res();
    await deploySite(req, r, handlerDeps(memStore(), async () => { throw new Error('boom'); }));
    expect(r.statusCode).toBe(403);
    expect(r.body).toEqual({ ok: false, error: OWNER_NOT_SET });
    const r2 = res();
    await deploySite(req, r2, handlerDeps(memStore()));
    expect(r2.statusCode).toBe(403);
  });

  it('a paid checkout on a live slug with no owner row: 403 owner-not-set, nothing deployed, the owner alerted with the session', async () => {
    vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', '1');
    const alert = vi.fn(async (_a: DeployOwnerAlert) => true);
    const d = handlerDeps(memStore(), alert);
    d.auth.checkoutSession = async () => ({ paid: true, status: 'complete', mode: 'subscription', siteId: 'old-shop', app: 'aibarber', created: Math.floor(NOW / 1000) - 60, email: 'payer@example.com' });
    d.auth.storedStamp = async () => null;
    const r = res();
    await deploySite({ method: 'POST', body: { siteId: 'old-shop', html: '<h1>x</h1>', checkoutSessionId: SESSION }, headers: {} }, r, d);
    expect(r.statusCode).toBe(403);
    expect(r.body).toEqual({ ok: false, error: OWNER_NOT_SET });
    expect(d.deployed).toEqual([]);
    expect(alert).toHaveBeenCalledWith({ slug: 'old-shop', userId: null, email: null, rule: 'paid-checkout', hint: null, checkout: { sessionId: SESSION, payerEmail: 'payer@example.com' } });
  });

  it('other refusals send no alert', async () => {
    vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', '1');
    const alert = vi.fn(async () => true);
    const r = res();
    await deploySite({ ...req, headers: { authorization: 'Bearer b-jwt' } }, r, handlerDeps(memStore(), alert));
    expect(r.statusCode).toBe(403);
    expect(r.body).toEqual({ ok: false, error: 'not-authorized' });
    expect(alert).not.toHaveBeenCalled();
  });

  it('switch off: the same request deploys, no alert', async () => {
    const alert = vi.fn(async () => true);
    const d = handlerDeps(memStore(), alert);
    const r = res();
    await deploySite(req, r, d);
    expect(r.statusCode).toBe(200);
    expect(d.deployed).toEqual(['old-shop']);
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('the old editor\'s message for owner-not-set', () => {
  it('is plain and asks the barber to contact support (not "a different account")', () => {
    const m = deployErrorMessage(403, { error: 'owner-not-set' });
    expect(m).toBe("We need to confirm this site is yours before it can be published. Please contact support and we'll sort it out.");
    expect(m).not.toMatch(/different account/i);
    expect(m).not.toMatch(/—|–/);
  });
});
