// H19 / H73 / H77: LEGACY_DEPLOY_REFUSE_WEB_APP. A site made by the new web app (a site_owners row tagged
// 'webapp:', or a web_app_sites row unless its owner row holds a real cs_ checkout session, a legacy
// buyer's) publishes only through /api/web-app/publish, which checks the
// plan. With the switch on, the old /api/deploy-site refuses it for everyone but the admin (403
// web-app-site), whatever the plan state, so a lapsed, taken-down or removed web site cannot be put
// back online for free with any HTML. Switch off: every answer is as before and nothing extra is read.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { authorizeDeploy, type CheckoutProof, type DeployAuthDeps } from '../lib/deployAuth.js';
import { deploySite, type DeploySiteDeps } from '../api/deploy-site.js';
import { ADMIN_EMAIL } from '../lib/admin/auth.js';
import { isWebAppSlug, legacyDeployRefuseWebAppOn, WEB_APP_SITE } from '../lib/legacyDeployWebApp.js';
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
// What lib/webApp/publishFlow.ts writes for a web-app site.
const webAppOwned = (slug: string, user: string, email = 'barber@example.com'): SiteOwnerRow =>
  ({ slug, user_id: user, claim_email: null, owner_email: email, source: 'checkout', checkout_session_id: 'webapp:sub_123' });
// The same row after the owner's account is deleted (013 trigger site_owners_keep_claim).
const webAppOrphan = (slug: string, email = 'barber@example.com'): SiteOwnerRow =>
  ({ slug, user_id: null, claim_email: email, owner_email: email, source: 'checkout', checkout_session_id: 'webapp:sub_123' });
const legacy = (slug: string, user: string, over: Partial<SiteOwnerRow> = {}): SiteOwnerRow =>
  ({ slug, user_id: user, claim_email: null, owner_email: 'barber@example.com', source: 'checkout', checkout_session_id: SESSION, ...over });

interface World {
  claims?: Record<string, string[]>;
  stamps?: Record<string, string>;
  projects?: string[];
  rows?: Record<string, PurchaseRow>;
  sessions?: Record<string, CheckoutProof>;
  /** Slugs with a web_app_sites row (any state: published, taken down, removed). */
  webApp?: string[];
}
function deps(store: SiteOwnerStore | undefined, w: World = {}) {
  return {
    userOf: vi.fn(async (t: string) => users[t] ?? null),
    findBySlug: vi.fn(async (s: string) => w.rows?.[s] ?? null),
    checkoutSession: vi.fn(async (id: string) => w.sessions?.[id] ?? null),
    webClaimants: vi.fn(async (urls: string[]) => [...new Set(urls.flatMap((u) => w.claims?.[u] ?? []))]),
    storedStamp: vi.fn(async (s: string) => w.stamps?.[s] ?? null),
    projectExists: vi.fn(async (s: string) => (w.projects ? w.projects.includes(s) : true)),
    webAppSite: vi.fn(async (s: string) => (w.webApp ?? []).includes(s)),
    ...(store ? { siteOwners: store } : {}),
    now: () => NOW,
  } satisfies DeployAuthDeps;
}
const as = (token: string, siteId = 'fade-lab', extra: Record<string, unknown> = {}) => ({ siteId, authorization: `Bearer ${token}`, ...extra });
const refused = { ok: false, status: 403, error: 'web-app-site' };
const appRow = (over: Partial<PurchaseRow> = {}): PurchaseRow => ({
  original_transaction_id: 'o1', product_id: 'p', environment: 'Production', site_slug: 'fade-lab', user_id: A,
  expires_at: null, revoked_at: null, taken_down_at: null, removed_at: null, ...over,
} as unknown as PurchaseRow);
const proof = (over: Partial<CheckoutProof> = {}): CheckoutProof => ({
  paid: true, status: 'complete', mode: 'subscription', siteId: 'fade-lab', app: 'aibarber', created: Math.floor(NOW / 1000) - 60, email: 'barber@example.com', ...over,
});

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('the switch is read as exactly "1" at call time', () => {
  it.each([[undefined, false], ['', false], ['0', false], ['true', false], ['yes', false], [' 1', false], ['1', true]])('LEGACY_DEPLOY_REFUSE_WEB_APP=%j → %s', (v, on) => {
    if (v === undefined) vi.stubEnv('LEGACY_DEPLOY_REFUSE_WEB_APP', undefined as unknown as string);
    else vi.stubEnv('LEGACY_DEPLOY_REFUSE_WEB_APP', v);
    expect(legacyDeployRefuseWebAppOn()).toBe(on);
  });
});

describe('isWebAppSlug', () => {
  it('a web_app_sites row, or an owner row tagged webapp:, marks a web-app site; legacy rows do not', async () => {
    const d = deps(memStore([webAppOwned('tagged', A), legacy('cs-row', A), legacy('backfill-row', A, { source: 'backfill', checkout_session_id: null }), legacy('admin-row', A, { source: 'admin', checkout_session_id: null })]), { webApp: ['row-only'] });
    expect(await isWebAppSlug('row-only', d, 100)).toBe(true);
    expect(await isWebAppSlug('tagged', d, 100)).toBe(true);
    expect(await isWebAppSlug('cs-row', d, 100)).toBe(false);
    expect(await isWebAppSlug('backfill-row', d, 100)).toBe(false);
    expect(await isWebAppSlug('admin-row', d, 100)).toBe(false);
    expect(await isWebAppSlug('nothing', d, 100)).toBe(false);
  });

  it('with a web_app_sites row, an owner row holding a real checkout session (a legacy buyer\'s) wins; a row with no session (the admin\'s) does not', async () => {
    const d = deps(memStore([
      legacy('row-and-cs', A),
      legacy('row-and-cs-test', A, { checkout_session_id: 'cs_test_a1B2c3D4e5F6g7H8i9J0' }),
      legacy('row-and-cs-unclaimed', A, { user_id: null, claim_email: 'buyer@example.com', owner_email: null }),
      legacy('row-and-backfill', A, { source: 'backfill' }),
      legacy('row-and-admin', A, { source: 'admin', checkout_session_id: null }),
      legacy('row-and-odd', A, { checkout_session_id: 'sub_123' }),
      webAppOwned('row-and-tag', A),
    ]), { webApp: ['row-and-cs', 'row-and-cs-test', 'row-and-cs-unclaimed', 'row-and-backfill', 'row-and-admin', 'row-and-odd', 'row-and-tag'] });
    for (const s of ['row-and-cs', 'row-and-cs-test', 'row-and-cs-unclaimed', 'row-and-backfill']) expect(await isWebAppSlug(s, d, 100)).toBe(false);
    for (const s of ['row-and-admin', 'row-and-odd', 'row-and-tag']) expect(await isWebAppSlug(s, d, 100)).toBe(true);
  });

  it('without the web_app_sites reader or the owner list, only what is there is read', async () => {
    expect(await isWebAppSlug('tagged', { siteOwners: memStore([webAppOwned('tagged', A)]) }, 100)).toBe(true);
    expect(await isWebAppSlug('x', { webAppSite: async () => true }, 100)).toBe(true);
    expect(await isWebAppSlug('x', {}, 100)).toBe(false);
  });

  it('a failed read throws (the caller answers 503)', async () => {
    await expect(isWebAppSlug('x', { webAppSite: async () => { throw new Error('db down'); } }, 100)).rejects.toThrow('db down');
    const store = memStore();
    (store.get as any).mockRejectedValueOnce(new Error('owners down'));
    await expect(isWebAppSlug('x', { siteOwners: store }, 100)).rejects.toThrow('owners down');
  });
});

describe.each([['unset', undefined], ['0', '0'], ['true', 'true']])('switch off (%s): every answer is as before, nothing extra is read', (_l, v) => {
  beforeEach(() => { if (v !== undefined) vi.stubEnv('LEGACY_DEPLOY_REFUSE_WEB_APP', v); });

  it('the web-app site\'s owner → ok (no plan check), web_app_sites is not read', async () => {
    const store = memStore([webAppOwned('fade-lab', A)]);
    const d = deps(store, { webApp: ['fade-lab'] });
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual({ ok: true, target: 'fade-lab', row: null, actor: 'web-user', userId: A, user: users['a-jwt'] });
    expect(d.webAppSite).not.toHaveBeenCalled();
    expect(store.get).toHaveBeenCalledTimes(1);
  });

  it('a rename from the web-app site\'s address → ok, as before', async () => {
    const d = deps(memStore([webAppOwned('fade-lab', A)]), { webApp: ['fade-lab'], projects: ['fade-lab'], claims: { [url('fade-lab')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('fade-lab') }), d)).toMatchObject({ ok: true, target: 'new-name', actor: 'web-user' });
    expect(d.webAppSite).not.toHaveBeenCalled();
  });

  it('a legacy checkout paid with the owner\'s email for the web-app slug → ok, as before', async () => {
    const d = deps(memStore([{ ...webAppOwned('fade-lab', A), created_at: new Date(NOW - 3600_000).toISOString() }]), { webApp: ['fade-lab'], sessions: { [SESSION]: proof() } });
    expect(await authorizeDeploy({ siteId: 'fade-lab', checkoutSessionId: SESSION }, d)).toMatchObject({ ok: true, actor: 'checkout' });
    expect(d.webAppSite).not.toHaveBeenCalled();
  });
});

describe.each([['LEGACY_DEPLOY_OWNER_ROWS off', undefined], ['LEGACY_DEPLOY_OWNER_ROWS=1', '1']])('switch on (LEGACY_DEPLOY_REFUSE_WEB_APP=1), %s', (_l, ownerRows) => {
  beforeEach(() => {
    vi.stubEnv('LEGACY_DEPLOY_REFUSE_WEB_APP', '1');
    if (ownerRows) vi.stubEnv('LEGACY_DEPLOY_OWNER_ROWS', ownerRows);
  });

  it('the web-app site\'s own owner → 403 web-app-site, whatever the plan state (the server reads no plan here)', async () => {
    // Live, lapsed, taken down or removed all look the same to this route: a web_app_sites row.
    const d = deps(memStore([webAppOwned('fade-lab', A)]), { webApp: ['fade-lab'], stamps: { 'fade-lab': url('fade-lab') }, claims: { [url('fade-lab')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual(refused);
    expect(d.storedStamp).not.toHaveBeenCalled();
    expect(d.projectExists).not.toHaveBeenCalled();
  });

  it('another account → 403 web-app-site too (never reaches the owner list or the interim rules)', async () => {
    const d = deps(memStore([webAppOwned('fade-lab', A)]), { webApp: ['fade-lab'] });
    expect(await authorizeDeploy(as('b-jwt'), d)).toEqual(refused);
  });

  it('an owner row tagged webapp: with no web_app_sites row (a renamed address) → 403', async () => {
    expect(await authorizeDeploy(as('a-jwt'), deps(memStore([webAppOwned('fade-lab', A)])))).toEqual(refused);
  });

  it('a web_app_sites row whose owner row has no session (as the admin sets it), or no owner row at all → 403', async () => {
    expect(await authorizeDeploy(as('a-jwt'), deps(memStore([legacy('fade-lab', A, { checkout_session_id: null })]), { webApp: ['fade-lab'] }))).toEqual(refused);
    expect(await authorizeDeploy(as('a-jwt'), deps(memStore([legacy('fade-lab', A, { source: 'admin', checkout_session_id: null })]), { webApp: ['fade-lab'] }))).toEqual(refused);
    expect(await authorizeDeploy(as('a-jwt'), deps(memStore(), { webApp: ['fade-lab'] }))).toEqual(refused);
    expect(await authorizeDeploy(as('a-jwt'), deps(undefined, { webApp: ['fade-lab'] }))).toEqual(refused);
  });

  describe('a web_app_sites row whose owner row holds a real checkout session (a legacy buyer of a slug the web publish bound but never owned) → the legacy rules, as with the switch off', () => {
    it('the claimed owner is let in; another account gets not-authorized, not web-app-site', async () => {
      const d = deps(memStore([legacy('fade-lab', A)]), { webApp: ['fade-lab'] });
      expect(await authorizeDeploy(as('a-jwt'), d)).toEqual({ ok: true, target: 'fade-lab', row: null, actor: 'web-user', userId: A, user: users['a-jwt'] });
      expect(d.webAppSite).toHaveBeenCalledWith('fade-lab');
      expect(await authorizeDeploy(as('b-jwt'), deps(memStore([legacy('fade-lab', A)]), { webApp: ['fade-lab'] }))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
    });

    it('the buyer\'s first browser deploy with its own checkout (owner row unclaimed, not live yet) → ok, first publish', async () => {
      const store = memStore([legacy('fade-lab', A, { user_id: null, claim_email: 'barber@example.com', owner_email: null })]);
      const d = deps(store, { webApp: ['fade-lab'], projects: [], sessions: { [SESSION]: proof() } });
      expect(await authorizeDeploy({ siteId: 'fade-lab', checkoutSessionId: SESSION }, d)).toMatchObject({ ok: true, target: 'fade-lab', actor: 'checkout', checkout: { sessionId: SESSION, firstPublish: true } });
      expect(d.checkoutSession).toHaveBeenCalledWith(SESSION);
    });

    it('a rename from that address → as before', async () => {
      const d = deps(memStore([legacy('fade-lab', A)]), { webApp: ['fade-lab'], projects: ['fade-lab'], claims: { [url('fade-lab')]: [A] } });
      expect(await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('fade-lab') }), d)).toMatchObject({ ok: true, target: 'new-name', actor: 'web-user' });
      expect(d.webAppSite).toHaveBeenCalledWith('fade-lab');
    });
  });

  it('a deleted owner\'s web-app row (unclaimed, claim email kept) → 403 for a new account with that email, and nothing is claimed', async () => {
    const store = memStore([webAppOrphan('fade-lab', 'barber@example.com')]);
    const d = deps(store, { webApp: ['fade-lab'], stamps: { 'fade-lab': url('fade-lab') }, claims: { [url('fade-lab')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual(refused);
    expect(store.claim).not.toHaveBeenCalled();
    expect(store.rows.get('fade-lab')!.user_id).toBeNull();
  });

  it('a legacy checkout paid with the owner\'s email for the web-app slug → 403; the session is not even looked up', async () => {
    const d = deps(memStore([{ ...webAppOwned('fade-lab', A), created_at: new Date(NOW - 3600_000).toISOString() }]), { webApp: ['fade-lab'], sessions: { [SESSION]: proof() } });
    expect(await authorizeDeploy({ siteId: 'fade-lab', checkoutSessionId: SESSION }, d)).toEqual(refused);
    expect(await authorizeDeploy(as('a-jwt', 'fade-lab', { checkoutSessionId: SESSION }), d)).toEqual(refused);
    expect(d.checkoutSession).not.toHaveBeenCalled();
  });

  it('a rename that starts from a web-app address → 403 web-app-site; no new project, no owner row written', async () => {
    const store = memStore([webAppOwned('fade-lab', A)]);
    const d = deps(store, { webApp: ['fade-lab'], projects: ['fade-lab'], claims: { [url('fade-lab')]: [A] } });
    expect(await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('fade-lab') }), d)).toEqual(refused);
    expect(store.insertIfAbsent).not.toHaveBeenCalled();
    expect(store.rows.has('new-name')).toBe(false);
  });

  it('a failed web_app_sites or owner read → 503 temporarily-unavailable (signed in, or with a checkout)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = deps(memStore([legacy('fade-lab', A)]));
    d.webAppSite.mockRejectedValue(new Error('db down'));
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    expect(await authorizeDeploy({ siteId: 'fade-lab', checkoutSessionId: SESSION }, d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    const store = memStore();
    (store.get as any).mockRejectedValueOnce(new Error('owners down'));
    expect(await authorizeDeploy(as('a-jwt'), deps(store))).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
  });

  it('a failed read of the rename\'s old address → 503, nothing written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = memStore([legacy('fade-lab', A)]);
    const d = deps(store, { projects: ['fade-lab'], claims: { [url('fade-lab')]: [A] } });
    d.webAppSite.mockImplementation(async (s: string) => { if (s === 'fade-lab') throw new Error('db down'); return false; });
    expect(await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('fade-lab') }), d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    expect(store.insertIfAbsent).not.toHaveBeenCalled();
  });

  it('a web_app_sites or owner read that hangs → 503 after the lookup timeout (never waits for the route\'s own limit)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = { ...deps(memStore([legacy('fade-lab', A)])), lookupTimeoutMs: 20 };
    d.webAppSite.mockImplementation(() => new Promise<boolean>(() => {}));
    expect(await authorizeDeploy(as('a-jwt'), d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    expect(await authorizeDeploy({ siteId: 'fade-lab', checkoutSessionId: SESSION }, d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    expect(d.checkoutSession).not.toHaveBeenCalled();
    const slow = memStore([legacy('fade-lab', A)]);
    (slow.get as any).mockImplementation(() => new Promise(() => {}));
    expect(await authorizeDeploy(as('a-jwt'), { ...deps(slow), lookupTimeoutMs: 20 })).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
  });

  it('a read of the rename\'s old address that hangs → 503 after the lookup timeout, nothing written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = memStore([legacy('fade-lab', A)]);
    const d = { ...deps(store, { projects: ['fade-lab'], claims: { [url('fade-lab')]: [A] } }), lookupTimeoutMs: 20 };
    d.webAppSite.mockImplementation((s: string) => (s === 'fade-lab' ? new Promise<boolean>(() => {}) : Promise.resolve(false)));
    expect(await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('fade-lab') }), d)).toEqual({ ok: false, status: 503, error: 'temporarily-unavailable' });
    expect(d.webAppSite).toHaveBeenCalledWith('fade-lab');
    expect(store.insertIfAbsent).not.toHaveBeenCalled();
  });

  describe('unchanged with the switch on', () => {
    it('legacy owner rows (a cs_ checkout, backfill, admin) → the owner is let in exactly as before', async () => {
      for (const row of [legacy('fade-lab', A), legacy('fade-lab', A, { source: 'backfill', checkout_session_id: null }), legacy('fade-lab', A, { source: 'admin', checkout_session_id: null })]) {
        const d = deps(memStore([row]));
        expect(await authorizeDeploy(as('a-jwt'), d)).toEqual({ ok: true, target: 'fade-lab', row: null, actor: 'web-user', userId: A, user: users['a-jwt'] });
        expect(d.webAppSite).toHaveBeenCalledWith('fade-lab');
        expect(await authorizeDeploy(as('b-jwt'), deps(memStore([row])))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      }
    });

    it('a legacy rename (old address not a web-app site) → as before', async () => {
      const d = deps(memStore([legacy('fade-lab', A)]), { projects: ['fade-lab'], claims: { [url('fade-lab')]: [A] } });
      expect(await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('fade-lab') }), d)).toMatchObject({ ok: true, target: 'new-name', actor: 'web-user' });
      expect(d.webAppSite).toHaveBeenCalledWith('new-name');
      expect(d.webAppSite).toHaveBeenCalledWith('fade-lab');
    });

    it('a legacy slug with no owner row: the existing-project rule answers as LEGACY_DEPLOY_OWNER_ROWS says', async () => {
      const r = await authorizeDeploy(as('a-jwt'), deps(memStore(), { projects: ['fade-lab'] }));
      if (ownerRows) expect(r).toMatchObject({ ok: false, status: 403, error: 'owner-not-set' });
      else expect(r).toMatchObject({ ok: true, actor: 'web-user' });
    });

    it('a legacy paid checkout for a slug that is not live (first publish) → ok', async () => {
      const d = deps(memStore(), { projects: [], sessions: { [SESSION]: proof() } });
      expect(await authorizeDeploy({ siteId: 'fade-lab', checkoutSessionId: SESSION }, d)).toMatchObject({ ok: true, actor: 'checkout', checkout: { firstPublish: true } });
    });

    it('the admin → ok on a web-app site, and nothing new is read', async () => {
      const d = deps(memStore([webAppOwned('fade-lab', A)]), { webApp: ['fade-lab'] });
      expect(await authorizeDeploy(as('admin-jwt'), d)).toEqual({ ok: true, target: 'fade-lab', row: null, actor: 'admin', userId: 'admin-id' });
      expect(d.webAppSite).not.toHaveBeenCalled();
    });

    it('an app (iOS) site → the Apple rules only; web_app_sites is never read (a failing read cannot 503 an Apple owner)', async () => {
      const d = deps(memStore([webAppOwned('fade-lab', A)]), { rows: { 'fade-lab': appRow() } });
      d.webAppSite.mockRejectedValue(new Error('db down'));
      expect(await authorizeDeploy(as('a-jwt'), d)).toMatchObject({ ok: true, actor: 'app-owner', target: 'fade-lab' });
      expect(await authorizeDeploy(as('b-jwt'), d)).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      // The editor's deployedUrl hint naming the owner's app site.
      expect(await authorizeDeploy(as('a-jwt', 'other-name', { deployedUrl: url('fade-lab') }), d)).toMatchObject({ ok: true, actor: 'app-owner', target: 'fade-lab' });
      expect(d.webAppSite).not.toHaveBeenCalled();
    });

    it('signed out with no checkout → 401 sign-in-required, nothing new read', async () => {
      const d = deps(memStore([webAppOwned('fade-lab', A)]), { webApp: ['fade-lab'] });
      expect(await authorizeDeploy({ siteId: 'fade-lab' }, d)).toEqual({ ok: false, status: 401, error: 'sign-in-required' });
      expect(d.webAppSite).not.toHaveBeenCalled();
    });
  });
});

describe('/api/deploy-site with the switch on', () => {
  const res = () => { const r: any = { statusCode: 0, body: null, setHeader() {}, status(c: number) { this.statusCode = c; return this; }, json(b: unknown) { this.body = b; return this; }, end() { return this; } }; return r; };
  const handlerDeps = (alert?: DeploySiteDeps['alert']): DeploySiteDeps & { deployed: string[]; stamped: string[]; written: string[] } => {
    const deployed: string[] = [];
    const stamped: string[] = [];
    const written: string[] = [];
    return {
      deployed, stamped, written,
      auth: {
        userOf: async (t) => users[t] ?? null, findBySlug: async () => null, checkoutSession: async () => null, webClaimants: async () => [A],
        storedStamp: async () => url('fade-lab'), projectExists: async () => true, siteOwners: memStore([webAppOwned('fade-lab', A)]),
        webAppSite: async (s) => s === 'fade-lab', now: () => NOW,
      },
      deploy: {
        deploy: async (i) => { deployed.push(i.siteId); return { deploymentUrl: url(i.siteId), uploadedImages: {} }; },
        writePending: async (s) => { written.push(s); },
        stampWebPending: async (s) => { stamped.push(s); },
        now: () => NOW,
      },
      limiter: { allow: async () => true },
      ...(alert ? { alert } : {}),
    };
  };
  const req = { method: 'POST', body: { siteId: 'fade-lab', html: '<h1>any html</h1>' }, headers: { authorization: 'Bearer a-jwt' } };

  it('403 { ok:false, error:"web-app-site" }: nothing deployed, stamped or written, no owner alert', async () => {
    vi.stubEnv('LEGACY_DEPLOY_REFUSE_WEB_APP', '1');
    const alert = vi.fn(async () => true);
    const d = handlerDeps(alert);
    const r = res();
    await deploySite(req, r, d);
    expect(r.statusCode).toBe(403);
    expect(r.body).toEqual({ ok: false, error: WEB_APP_SITE });
    expect(d.deployed).toEqual([]);
    expect(d.stamped).toEqual([]);
    expect(d.written).toEqual([]);
    expect(alert).not.toHaveBeenCalled();
  });

  it('switch off: the same request deploys and stamps, as before', async () => {
    const d = handlerDeps();
    const r = res();
    await deploySite(req, r, d);
    expect(r.statusCode).toBe(200);
    expect(d.deployed).toEqual(['fade-lab']);
    expect(d.stamped).toEqual(['fade-lab']);
  });
});

describe('the old editor\'s message for web-app-site', () => {
  it('is plain, points to the web app, and is not "a different account"', () => {
    const m = deployErrorMessage(403, { error: 'web-app-site' });
    expect(m).toBe('This site is published from the Prime Barber web app. Sign in at primebarber.org to publish your changes.');
    expect(m).not.toMatch(/different account/i);
    expect(m).not.toMatch(/—|–/);
  });

  it('other answers are unchanged', () => {
    expect(deployErrorMessage(403, { error: 'not-authorized' })).toMatch(/different account/i);
    expect(deployErrorMessage(403, { error: 'owner-not-set' })).toMatch(/confirm this site is yours/i);
  });
});
