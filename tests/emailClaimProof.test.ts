// H78: CLAIM_NEEDS_EMAIL_PROOF. A site_owners row waiting for a checkout email (paid while signed out, a backfill
// or set-web-owner row for an email with no confirmed account, or a deleted owner's row: the 013 trigger turns it
// into claim_email = the old owner's email) is claimed by the first account that signs in with that email
// CONFIRMED. With Supabase "Confirm email" off every password sign-up is confirmed at once with no email sent,
// and EMAIL_PROOF_FOR_CLAIM (H27/H72) only refuses accounts the server itself made: a client sign-up carries no
// mark. So a stranger who registers the address claims the site. Switch on, a claim by email needs the owner's
// hand proof (app_metadata.email_proven === true). Off: every answer as before.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { canClaim, recordCheckoutOwner, setWebOwner, webOwnerDecision, type OwnerUser, type SiteOwnerRow, type SiteOwnerStore } from '../lib/siteOwners.js';
import { claimNeedsEmailProofOn, emailHandProvenOf, emailProvenOf } from '../lib/emailProof.js';
import { authorizeDeploy, authorizeSiteOwner, type DeployAuthDeps } from '../lib/deployAuth.js';
import { checkoutSlugAllowed } from '../lib/checkoutGuard.js';
import { deploySite } from '../api/deploy-site.js';

const NOW = 1_800_000_000_000;
const STRANGER = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const BUYER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const EMAIL = 'victim@example.com';
const SESSION = 'cs_live_a1B2c3D4e5F6g7H8i9J0';

/** GoTrue's user for a password sign-up with "Confirm email" off: confirmed at once, no confirmation sent, no mark. */
const passwordSignup = { id: STRANGER, email: EMAIL, email_confirmed_at: '2026-12-01T00:00:01Z', confirmation_sent_at: null, app_metadata: { provider: 'email', providers: ['email'] } };
/** The same account after the owner's hand proof (contract 2c). */
const handProven = { ...passwordSignup, app_metadata: { ...passwordSignup.app_metadata, email_proven: true } };

/** The caller as lib/deployAuth.ts live userOf reports it (emailHandProven only while the switch is on). */
const caller = (u: typeof passwordSignup, on: boolean): OwnerUser => ({
  id: u.id, email: u.email, emailConfirmed: !!u.email_confirmed_at, emailProven: emailProvenOf(u),
  ...(on ? { emailHandProven: emailHandProvenOf(u) } : {}),
});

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
/** A checkout paid signed out, waiting for its email. */
const waiting = (slug = 'victim-cuts'): SiteOwnerRow => ({ slug, user_id: null, claim_email: EMAIL, source: 'checkout', checkout_session_id: SESSION });
/** The 013 trigger after the owner deleted their account: claimable by the old owner's email. */
const deletedOwner = (slug = 'victim-cuts'): SiteOwnerRow => ({ slug, user_id: null, claim_email: EMAIL, owner_email: EMAIL, source: 'checkout', checkout_session_id: SESSION });

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
const on = () => vi.stubEnv('CLAIM_NEEDS_EMAIL_PROOF', '1');

describe('the switch is read as exactly "1" at call time', () => {
  it.each([[undefined, false], ['', false], ['0', false], ['true', false], [' 1', false], ['1', true]])('CLAIM_NEEDS_EMAIL_PROOF=%j → %s', (v, want) => {
    if (v === undefined) vi.stubEnv('CLAIM_NEEDS_EMAIL_PROOF', undefined as unknown as string);
    else vi.stubEnv('CLAIM_NEEDS_EMAIL_PROOF', v);
    expect(claimNeedsEmailProofOn()).toBe(want);
  });
  it('emailHandProvenOf: only app_metadata.email_proven === true', () => {
    expect(emailHandProvenOf(handProven)).toBe(true);
    expect(emailHandProvenOf(passwordSignup)).toBe(false);
    expect(emailHandProvenOf({ email: EMAIL, app_metadata: { email_proven: 'true' } })).toBe(false);
    expect(emailHandProvenOf({ email: EMAIL, app_metadata: { email_proven: false } })).toBe(false);
    expect(emailHandProvenOf({ email: EMAIL, app_metadata: null })).toBe(false);
    expect(emailHandProvenOf(null)).toBe(false);
  });
});

describe('switch off: as before (the H78 hole, pinned as today)', () => {
  it('a password sign-up with the waiting email claims the row, EMAIL_PROOF_FOR_CLAIM on or off', async () => {
    for (const proof of [undefined, '1']) {
      if (proof) vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', proof);
      const store = memStore([waiting()]);
      expect(canClaim(waiting(), caller(passwordSignup, false))).toBe(true);
      expect(await webOwnerDecision('victim-cuts', caller(passwordSignup, false), store, () => NOW)).toBe('owner');
      expect(store.rows.get('victim-cuts')!.user_id).toBe(STRANGER);
    }
  });
});

describe('switch on: a claim by email needs the owner\'s hand proof', () => {
  it('a password sign-up with the waiting email does not claim: no owner yet, the row is untouched', async () => {
    on();
    const store = memStore([waiting()]);
    expect(canClaim(waiting(), caller(passwordSignup, true))).toBe(false);
    expect(await webOwnerDecision('victim-cuts', caller(passwordSignup, true), store, () => NOW)).toBe('no-owner');
    expect(store.claim).not.toHaveBeenCalled();
    expect(store.rows.get('victim-cuts')).toEqual(waiting());
  });
  it('a deleted owner\'s row (013 trigger) is not claimed by whoever registers the old address', async () => {
    on();
    const store = memStore([deletedOwner()]);
    expect(await webOwnerDecision('victim-cuts', caller(passwordSignup, true), store, () => NOW)).toBe('no-owner');
    expect(store.rows.get('victim-cuts')!.user_id).toBeNull();
  });
  it('the field missing (a caller built without it) fails closed', () => {
    on();
    expect(canClaim(waiting(), caller(passwordSignup, false))).toBe(false);
  });
  it('a hand-proven account with the waiting email claims, as before', async () => {
    on();
    const store = memStore([waiting()]);
    expect(await webOwnerDecision('victim-cuts', caller(handProven, true), store, () => NOW)).toBe('owner');
    expect(store.rows.get('victim-cuts')!.user_id).toBe(STRANGER);
  });
  it('hand proof does not bypass the rest: another email, or an unconfirmed account, still does not claim', () => {
    on();
    expect(canClaim({ user_id: null, claim_email: 'other@example.com' }, caller(handProven, true))).toBe(false);
    expect(canClaim(waiting(), { ...caller(handProven, true), emailConfirmed: false })).toBe(false);
  });
  it('an owned row is unchanged: the owner is the owner, anyone else is not', async () => {
    on();
    const store = memStore([{ slug: 'victim-cuts', user_id: BUYER, claim_email: null, owner_email: EMAIL, source: 'checkout', checkout_session_id: SESSION }]);
    expect(await webOwnerDecision('victim-cuts', { id: BUYER, email: EMAIL, emailConfirmed: true }, store, () => NOW)).toBe('owner');
    expect(await webOwnerDecision('victim-cuts', caller(passwordSignup, true), store, () => NOW)).toBe('not-owner');
  });
  it('not a claim by email, so unchanged: the signed-in buyer at its own first checkout deploy is the owner', async () => {
    on();
    const store = memStore();
    const row = await recordCheckoutOwner('new-cuts', { user: caller(passwordSignup, true), checkoutEmail: EMAIL, sessionId: SESSION }, store, () => NOW);
    expect(row).toMatchObject({ slug: 'new-cuts', user_id: STRANGER, claim_email: null });
  });
  it('the webhook wrote this session\'s row first: with RECOVER_SITE_V2=1 the signed-in buyer takes it at its own first checkout deploy', async () => {
    on();
    vi.stubEnv('RECOVER_SITE_V2', '1');
    const buyer = caller({ ...passwordSignup, id: BUYER }, true);
    const store = memStore([waiting('new-cuts')]);
    const row = await recordCheckoutOwner('new-cuts', { user: buyer, checkoutEmail: EMAIL, sessionId: SESSION }, store, () => NOW);
    expect(row).toMatchObject({ slug: 'new-cuts', user_id: BUYER, claim_email: null });
    expect(store.rows.get('new-cuts')!.user_id).toBe(BUYER);
    // Only this session's own row: a row from another checkout waiting for the same email is not taken.
    const other = memStore([{ ...waiting('old-cuts'), checkout_session_id: 'cs_live_zZ9yY8xX7wW6vV5uU4tT' }]);
    expect(await recordCheckoutOwner('old-cuts', { user: buyer, checkoutEmail: EMAIL, sessionId: SESSION }, other, () => NOW)).toBeNull();
    expect(other.rows.get('old-cuts')!.user_id).toBeNull();
  });
  it('the webhook wrote this session\'s row first: with RECOVER_SITE_V2 off the row waits (the session id is no proof then), as for any claim', async () => {
    on();
    const store = memStore([waiting('new-cuts')]);
    expect(await recordCheckoutOwner('new-cuts', { user: caller({ ...passwordSignup, id: BUYER }, true), checkoutEmail: EMAIL, sessionId: SESSION }, store, () => NOW)).toBeNull();
    expect(store.rows.get('new-cuts')!.user_id).toBeNull();
    expect(store.claim).not.toHaveBeenCalled();
  });
  it('switch off: the webhook\'s row is not taken at the deploy (the buyer\'s email claims it at the next call, as before)', async () => {
    vi.stubEnv('RECOVER_SITE_V2', '1');
    const store = memStore([waiting('new-cuts')]);
    expect(await recordCheckoutOwner('new-cuts', { user: caller({ ...passwordSignup, id: BUYER }, false), checkoutEmail: EMAIL, sessionId: SESSION }, store, () => NOW)).toBeNull();
    expect(store.claim).not.toHaveBeenCalled();
  });
  it('not a claim by email, so unchanged: the admin\'s set-web-owner makes a confirmed account the owner at once (the remedy)', async () => {
    on();
    const store = memStore([waiting()]);
    const r = await setWebOwner('victim-cuts', EMAIL, {
      store, isAppSlug: async () => false, now: () => NOW,
      userByEmail: async () => ({ id: STRANGER, email: EMAIL, emailConfirmed: true, emailProven: true }),
      emailOf: async () => EMAIL,
    });
    expect(r.ok).toBe(true);
    expect(store.rows.get('victim-cuts')!.user_id).toBe(STRANGER);
  });
});

describe('the routes that claim on the way follow it', () => {
  const users: Record<string, OwnerUser> = {};
  function deps(store: SiteOwnerStore, w: { claims?: Record<string, string[]>; stamps?: Record<string, string> } = {}) {
    return {
      userOf: vi.fn(async (t: string) => users[t] ?? null),
      findBySlug: vi.fn(async () => null),
      checkoutSession: vi.fn(async () => null),
      webClaimants: vi.fn(async (urls: string[]) => [...new Set(urls.flatMap((u) => w.claims?.[u] ?? []))]),
      storedStamp: vi.fn(async (s: string) => w.stamps?.[s] ?? null),
      projectExists: vi.fn(async () => true),
      siteOwners: store,
      now: () => NOW,
    } satisfies DeployAuthDeps;
  }
  const as = (siteId = 'victim-cuts') => ({ siteId, authorization: 'Bearer stranger-jwt' });

  it('switch on: deploy, the custom-domain check and the site checkout do not hand the stranger the waiting site', async () => {
    on();
    users['stranger-jwt'] = caller(passwordSignup, true);
    const store = memStore([waiting()]);
    // Published site the stranger has no `sites` claim on: the old rule refuses once the row is not claimed.
    const d = deps(store, { stamps: { 'victim-cuts': 'https://victim-cuts.vercel.app' } });
    expect(await authorizeDeploy(as(), d)).toEqual({ ok: false, status: 403, error: 'not-authorized' });
    expect(await authorizeSiteOwner(as(), d)).toEqual({ ok: false, status: 403, error: 'not-authorized' });
    expect(await checkoutSlugAllowed('victim-cuts', 'Bearer stranger-jwt', { userOf: d.userOf, siteOwners: store, now: () => NOW })).toEqual({ ok: false, status: 409, error: 'site-owned' });
    expect(store.claim).not.toHaveBeenCalled();
    expect(store.rows.get('victim-cuts')!.user_id).toBeNull();
  });
  it('switch off: the same stranger claims the row on the first deploy (as today)', async () => {
    users['stranger-jwt'] = caller(passwordSignup, false);
    const store = memStore([waiting()]);
    const d = deps(store, { stamps: { 'victim-cuts': 'https://victim-cuts.vercel.app' } });
    expect(await authorizeDeploy(as(), d)).toMatchObject({ ok: true, actor: 'web-user', userId: STRANGER });
    expect(store.rows.get('victim-cuts')!.user_id).toBe(STRANGER);
  });
});

describe('lib/deployAuth.ts live userOf adds emailHandProven only while the switch is on', () => {
  it('on: from app_metadata.email_proven === true; off: the object is exactly as before', async () => {
    const getUser = vi.fn();
    vi.doMock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { getUser } }) }));
    vi.stubEnv('SUPABASE_URL', 'https://sb.example.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
    vi.resetModules();
    try {
      const { liveDeployAuthDeps } = await import('../lib/deployAuth.js');
      const d = liveDeployAuthDeps();
      getUser.mockResolvedValue({ data: { user: passwordSignup }, error: null });
      expect(await d.userOf('jwt')).toEqual({ id: STRANGER, email: EMAIL, emailConfirmed: true, emailProven: true });
      on();
      expect(await d.userOf('jwt')).toEqual({ id: STRANGER, email: EMAIL, emailConfirmed: true, emailProven: true, emailHandProven: false });
      getUser.mockResolvedValue({ data: { user: handProven }, error: null });
      expect(await d.userOf('jwt')).toEqual({ id: STRANGER, email: EMAIL, emailConfirmed: true, emailProven: true, emailHandProven: true });
    } finally {
      vi.doUnmock('@supabase/supabase-js');
      vi.resetModules();
    }
  });
});

describe('through the deploy-site handler (api/deploy-site.ts: recordCheckoutOwner runs at a first checkout deploy only)', () => {
  const NEW = 'new-cuts';
  const paid = { paid: true, status: 'complete', mode: 'subscription', siteId: NEW, app: 'aibarber', created: Math.floor(NOW / 1000) - 60, email: EMAIL, plan: 'monthly' };
  const r = () => { const x: any = { statusCode: 0, body: null, setHeader() {}, status(c: number) { this.statusCode = c; return this; }, json(b: unknown) { this.body = b; return this; }, end() { return this; } }; return x; };
  /** `live`: the slug was already live before this deploy (the webhook or sweeper published it first). */
  function handlerDeps(store: SiteOwnerStore, live = false) {
    const buyer = caller({ ...passwordSignup, id: BUYER }, claimNeedsEmailProofOn());
    return {
      auth: {
        userOf: async (t: string) => (t === 'buyer-jwt' ? buyer : null),
        findBySlug: async () => null,
        checkoutSession: async (id: string) => (id === SESSION ? paid : null),
        webClaimants: async () => [],
        storedStamp: async () => (live ? `https://${NEW}.vercel.app` : null),
        projectExists: async () => live,
        siteOwners: store,
        now: () => NOW,
      } satisfies DeployAuthDeps,
      deploy: { deploy: async (i: any) => ({ deploymentUrl: `https://${i.siteId}.vercel.app`, uploadedImages: {} }), writePending: async () => {}, now: () => NOW },
      limiter: { allow: async () => true },
    } as any;
  }
  const deployReq = { method: 'POST', body: { siteId: NEW, html: '<h1/>', checkoutSessionId: SESSION }, headers: { authorization: 'Bearer buyer-jwt' } };
  const guardDeps = (store: SiteOwnerStore, d: any) => ({ userOf: d.auth.userOf, siteOwners: store, now: () => NOW });

  it('switch on, RECOVER_SITE_V2=1, the webhook wrote the row first: the signed-in buyer\'s first checkout deploy takes it, and a later checkout for the slug is allowed', async () => {
    on();
    vi.stubEnv('RECOVER_SITE_V2', '1');
    const store = memStore([waiting(NEW)]);
    const d = handlerDeps(store);
    const x = r();
    await deploySite(deployReq, x, d);
    expect(x.statusCode).toBe(200);
    expect(store.rows.get(NEW)).toMatchObject({ user_id: BUYER, claim_email: null, owner_email: EMAIL, checkout_session_id: SESSION });
    expect(await checkoutSlugAllowed(NEW, 'Bearer buyer-jwt', guardDeps(store, d))).toEqual({ ok: true, slug: NEW });
  });
  it('switch on, RECOVER_SITE_V2 unset: the deploy goes out but the row waits; a later checkout for the slug is 409 site-owned (set-web-owner fixes it)', async () => {
    on();
    const store = memStore([waiting(NEW)]);
    const d = handlerDeps(store);
    const x = r();
    await deploySite(deployReq, x, d);
    expect(x.statusCode).toBe(200);
    expect(store.rows.get(NEW)).toMatchObject({ user_id: null, claim_email: EMAIL });
    expect(await checkoutSlugAllowed(NEW, 'Bearer buyer-jwt', guardDeps(store, d))).toEqual({ ok: false, status: 409, error: 'site-owned' });
  });
  it('switch on, RECOVER_SITE_V2=1, the site went live before the buyer\'s deploy (webhook or sweeper publish): no first deploy, so the row waits', async () => {
    on();
    vi.stubEnv('RECOVER_SITE_V2', '1');
    const store = memStore([waiting(NEW)]);
    const x = r();
    await deploySite(deployReq, x, handlerDeps(store, true));
    expect(x.statusCode).toBe(200);
    expect(store.rows.get(NEW)!.user_id).toBeNull();
    expect(store.claim).not.toHaveBeenCalled();
  });
  it('switch off, RECOVER_SITE_V2=1: as before, the deploy leaves the row waiting and the buyer\'s next call claims it by email', async () => {
    vi.stubEnv('RECOVER_SITE_V2', '1');
    const store = memStore([waiting(NEW)]);
    const d = handlerDeps(store);
    const x = r();
    await deploySite(deployReq, x, d);
    expect(x.statusCode).toBe(200);
    expect(store.rows.get(NEW)!.user_id).toBeNull();
    expect(await checkoutSlugAllowed(NEW, 'Bearer buyer-jwt', guardDeps(store, d))).toEqual({ ok: true, slug: NEW });
    expect(store.rows.get(NEW)!.user_id).toBe(BUYER);
  });
});
