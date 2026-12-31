// H74: DEPLOY_DENY_OWN_PROJECTS. /api/deploy-site deploys by Vercel project NAME into the token's
// scope, and lets a signed-in account into any existing project that has no owner row (the
// existing-project rule; LEGACY_DEPLOY_OWNER_ROWS closes it only after the backfill). With the switch
// on, the product's own project names (the ones this repo names: prime-barber-ai, prime-barber-web,
// prime-barber-app, prime-barber-blog) are never a site: deploy-site and the custom-domain owner check refuse them for
// everyone, the admin included, and no site checkout is opened for them (its webhook publish skips
// deploy-site). App (iOS) slugs keep their own rules. Switch off: as before.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { authorizeDeploy, authorizeSiteOwner, type CheckoutProof, type DeployAuthDeps } from '../lib/deployAuth.js';
import { deploySite, type DeploySiteDeps } from '../api/deploy-site.js';
import { ADMIN_EMAIL } from '../lib/admin/auth.js';
import { denyOwnProjectsOn, isDeniedOwnProject, OWN_PROJECT_NAMES } from '../lib/ownProjectDeny.js';
import { checkoutSlugAllowed, type CheckoutGuardDeps } from '../lib/checkoutGuard.js';
import type { PurchaseRow } from '../lib/ios/purchases.js';
import type { SiteOwnerStore } from '../lib/siteOwners.js';

const NOW = 1_800_000_000_000;
const A = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const SESSION = 'cs_live_a1B2c3D4e5F6g7H8i9J0';
const url = (slug: string) => `https://${slug}.vercel.app`;
const NAMES = ['prime-barber-ai', 'prime-barber-web', 'prime-barber-app', 'prime-barber-blog'];

const users: Record<string, { id: string; email: string; emailConfirmed: boolean }> = {
  'a-jwt': { id: A, email: 'barber@example.com', emailConfirmed: true },
  'admin-jwt': { id: 'admin-id', email: ADMIN_EMAIL, emailConfirmed: true },
};

function deps(w: { rows?: Record<string, PurchaseRow>; claims?: string[]; sessions?: Record<string, CheckoutProof> } = {}) {
  return {
    userOf: vi.fn(async (t: string) => users[t] ?? null),
    findBySlug: vi.fn(async (s: string) => w.rows?.[s] ?? null),
    checkoutSession: vi.fn(async (id: string) => w.sessions?.[id] ?? null),
    // The caller's own `sites` row claims whatever is asked (user-writable under RLS).
    webClaimants: vi.fn(async (_urls: string[]) => w.claims ?? [A]),
    storedStamp: vi.fn(async (_s: string) => null),
    // Every project exists: the product's own projects too, as if they sat in the same Vercel scope.
    projectExists: vi.fn(async (_s: string) => true),
    now: () => NOW,
  } satisfies DeployAuthDeps;
}
const as = (token: string, siteId: string, extra: Record<string, unknown> = {}) => ({ siteId, authorization: `Bearer ${token}`, ...extra });
const appRow = (slug: string): PurchaseRow => ({
  original_transaction_id: 'o1', product_id: 'p', environment: 'Production', site_slug: slug, user_id: A,
  expires_at: null, revoked_at: null, taken_down_at: null, removed_at: null, last_notification: null, published_at: null, lapse_checked_at: null,
});
const refused = { ok: false, status: 403, error: 'not-authorized' };
// The checkout guard's deps: no owner row anywhere (the case the guard used to let through).
const guardDeps = (withOwners = true) => {
  const siteOwners: SiteOwnerStore = { get: vi.fn(async () => null), insertIfAbsent: vi.fn(async () => true), claim: vi.fn(async () => false), upsert: vi.fn(async () => {}) };
  return { userOf: vi.fn(async (t: string) => users[t] ?? null), ...(withOwners ? { siteOwners } : {}), now: () => NOW } satisfies CheckoutGuardDeps;
};

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('the switch and the list', () => {
  it.each([[undefined, false], ['', false], ['0', false], ['true', false], [' 1', false], ['1', true]])('DEPLOY_DENY_OWN_PROJECTS=%j → %s', (v, on) => {
    if (v === undefined) vi.stubEnv('DEPLOY_DENY_OWN_PROJECTS', undefined as unknown as string);
    else vi.stubEnv('DEPLOY_DENY_OWN_PROJECTS', v);
    expect(denyOwnProjectsOn()).toBe(on);
    expect(isDeniedOwnProject('prime-barber-web')).toBe(on);
  });

  it('is exactly the project names this repo names, matched whole', () => {
    vi.stubEnv('DEPLOY_DENY_OWN_PROJECTS', '1');
    expect([...OWN_PROJECT_NAMES].sort()).toEqual([...NAMES].sort());
    for (const s of ['prime-barber', 'prime-barber-web-2', 'my-prime-barber-web', 'prime-barber-ai-cuts', 'fade-lab', '']) expect(isDeniedOwnProject(s)).toBe(false);
  });
});

describe('vercel.json', () => {
  it('every *.vercel.app rewrite destination is a project on the list', () => {
    const { rewrites } = JSON.parse(fs.readFileSync(path.join(__dirname, '../vercel.json'), 'utf8')) as { rewrites: { destination: string }[] };
    const projects = new Set(rewrites.flatMap((r) => /^https?:\/\/([^/]+)\.vercel\.app(?=[/:?#]|$)/i.exec(r.destination)?.[1] ?? []));
    expect([...projects].sort()).toEqual(['prime-barber-blog', 'prime-barber-web']); // the pattern still finds them
    for (const p of projects) expect(OWN_PROJECT_NAMES.has(p), p).toBe(true);
  });
});

describe('switch off: every answer is as before', () => {
  it.each(NAMES)('%s: a signed-in account is let in by the existing-project rule; the domain owner check takes its `sites` row', async (name) => {
    expect(await authorizeDeploy(as('a-jwt', name), deps())).toMatchObject({ ok: true, target: name, actor: 'web-user' });
    expect(await authorizeSiteOwner({ siteId: name, authorization: 'Bearer a-jwt' }, deps())).toMatchObject({ ok: true, target: name, actor: 'web-user' });
    expect(await authorizeDeploy(as('admin-jwt', name), deps())).toMatchObject({ ok: true, actor: 'admin' });
  });

  it.each(NAMES)('%s: a checkout with no owner row is opened, signed in or not', async (name) => {
    const g = guardDeps();
    expect(await checkoutSlugAllowed(name, undefined, g)).toEqual({ ok: true, slug: name });
    expect(await checkoutSlugAllowed(name, 'Bearer a-jwt', g)).toEqual({ ok: true, slug: name });
    expect(g.siteOwners.get).toHaveBeenCalledWith(name);
  });
});

describe('switch on (DEPLOY_DENY_OWN_PROJECTS=1)', () => {
  beforeEach(() => vi.stubEnv('DEPLOY_DENY_OWN_PROJECTS', '1'));

  it.each(NAMES)('%s: deploy-site refuses a signed-in account, the admin, a paid checkout and a signed-out call; nothing else is read', async (name) => {
    const proof: CheckoutProof = { paid: true, status: 'complete', mode: 'subscription', siteId: name, app: 'aibarber', created: Math.floor(NOW / 1000) - 60 };
    for (const input of [as('a-jwt', name), as('admin-jwt', name), { siteId: name, checkoutSessionId: SESSION }, { siteId: name }, as('a-jwt', name.toUpperCase().replace(/-/g, ' '))]) {
      const d = deps({ sessions: { [SESSION]: proof } });
      expect(await authorizeDeploy(input, d)).toEqual(refused);
      expect(d.checkoutSession).not.toHaveBeenCalled();
      expect(d.storedStamp).not.toHaveBeenCalled();
      expect(d.projectExists).not.toHaveBeenCalled();
      expect(d.webClaimants).not.toHaveBeenCalled();
    }
  });

  it.each(NAMES)('%s: the custom-domain owner check refuses a `sites` claimant and the admin; no token is still 401', async (name) => {
    const d = deps();
    expect(await authorizeSiteOwner({ siteId: name, authorization: 'Bearer a-jwt' }, d)).toEqual(refused);
    expect(await authorizeSiteOwner({ siteId: name, authorization: 'Bearer admin-jwt' }, d)).toEqual(refused);
    expect(d.webClaimants).not.toHaveBeenCalled();
    expect(await authorizeSiteOwner({ siteId: name }, d)).toEqual({ ok: false, status: 401, error: 'sign-in-required' });
  });

  it('an app (iOS) site that happens to have one of these slugs keeps the Apple rules', async () => {
    const d = deps({ rows: { 'prime-barber-app': appRow('prime-barber-app') } });
    expect(await authorizeDeploy(as('a-jwt', 'prime-barber-app'), d)).toMatchObject({ ok: true, actor: 'app-owner', target: 'prime-barber-app' });
    expect(await authorizeSiteOwner({ siteId: 'prime-barber-app', authorization: 'Bearer a-jwt' }, d)).toMatchObject({ ok: true, actor: 'app-owner' });
  });

  it('every other slug answers as before', async () => {
    expect(await authorizeDeploy(as('a-jwt', 'prime-barber'), deps())).toMatchObject({ ok: true, target: 'prime-barber', actor: 'web-user' });
    expect(await authorizeDeploy(as('admin-jwt', 'fade-lab'), deps())).toMatchObject({ ok: true, actor: 'admin' });
    expect(await authorizeSiteOwner({ siteId: 'fade-lab', authorization: 'Bearer a-jwt' }, deps())).toMatchObject({ ok: true, actor: 'web-user' });
    // A rename that starts from a product address does not touch that project: unchanged.
    const r = await authorizeDeploy(as('a-jwt', 'new-name', { deployedUrl: url('prime-barber-web') }), { ...deps(), projectExists: vi.fn(async (s: string) => s !== 'new-name') });
    expect(r).toMatchObject({ ok: true, target: 'new-name', actor: 'web-user' });
  });

  it.each(NAMES)('%s: no checkout is opened for it (409 site-owned) for anyone, the admin included; nothing is read', async (name) => {
    for (const [siteId, auth] of [[name, undefined], [name, 'Bearer a-jwt'], [name, 'Bearer admin-jwt'], [name.toUpperCase().replace(/-/g, ' '), undefined]] as const) {
      const g = guardDeps();
      expect(await checkoutSlugAllowed(siteId, auth, g)).toEqual({ ok: false, status: 409, error: 'site-owned' });
      expect(g.siteOwners.get).not.toHaveBeenCalled();
      expect(g.userOf).not.toHaveBeenCalled();
    }
    // With no owner list configured the guard used to answer ok at once: refused all the same.
    expect(await checkoutSlugAllowed(name, undefined, guardDeps(false))).toEqual({ ok: false, status: 409, error: 'site-owned' });
  });

  it('the checkout guard answers every other name as before', async () => {
    for (const s of ['prime-barber', 'prime-barber-web-2', 'fade-lab', 'primebarber-landing']) {
      expect(await checkoutSlugAllowed(s, undefined, guardDeps())).toEqual({ ok: true, slug: s });
    }
  });

  it('/api/deploy-site: 403 not-authorized and nothing deployed', async () => {
    const deployed: string[] = [];
    const d: DeploySiteDeps = {
      auth: deps(),
      deploy: { deploy: async (i) => { deployed.push(i.siteId); return { deploymentUrl: url(i.siteId), uploadedImages: {} }; }, writePending: async () => {}, now: () => NOW },
      limiter: { allow: async () => true },
    };
    const r: any = { statusCode: 0, body: null, setHeader() {}, status(c: number) { this.statusCode = c; return this; }, json(b: unknown) { this.body = b; return this; }, end() { return this; } };
    await deploySite({ method: 'POST', body: { siteId: 'prime-barber-web', html: '<h1>x</h1>' }, headers: { authorization: 'Bearer a-jwt' } }, r, d);
    expect(r.statusCode).toBe(403);
    expect(r.body).toEqual({ ok: false, error: 'not-authorized' });
    expect(deployed).toEqual([]);
  });
});
