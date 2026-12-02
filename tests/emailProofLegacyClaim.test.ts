// H72 (2026-12-01 review): a legacy site whose owner row still waits for its checkout email (site_owners.claim_email,
// no user) could be claimed by an account the SERVER created as confirmed without proof of the email: one made by
// /api/ios/signup (H27) or by /api/client-site-onboard. Both are now marked app_metadata.email_proven=false; with
// EMAIL_PROOF_FOR_CLAIM=1 neither claims the row through any route that asks the owner list (deploy, checkout,
// custom domain). These go through the real lib/deployAuth.ts userOf (Supabase auth.getUser mocked), so the mapping
// from the stored account to the decision is the live one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { getUser } }) }));

import { authorizeDeploy, authorizeSiteOwner, liveDeployAuthDeps, type CheckoutProof, type DeployAuthDeps } from '../lib/deployAuth.js';
import { checkoutSlugAllowed } from '../lib/checkoutGuard.js';
import { deploySite } from '../api/deploy-site.js';
import type { SiteOwnerRow, SiteOwnerStore } from '../lib/siteOwners.js';

const NOW = 1_800_000_000_000;
const SQUATTER = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const LEGACY_EMAIL = 'legacy-barber@example.com';
const SLUG = 'legacy-cuts';

// The accounts as Supabase stores them after each server route made one for the legacy buyer's address.
const confirmedAt = '2026-12-01T00:00:00Z';
const ACCOUNTS = {
  'pay-then-sign-up (/api/ios/signup)': { id: SQUATTER, email: LEGACY_EMAIL, email_confirmed_at: confirmedAt, user_metadata: { full_name: 'X', name: 'X', phone: '5550100' }, app_metadata: { provider: 'email', providers: ['email'], email_proven: false }, identities: [{ provider: 'email', identity_data: { email: LEGACY_EMAIL } }] },
  'client site onboard (/api/client-site-onboard)': { id: SQUATTER, email: LEGACY_EMAIL, email_confirmed_at: confirmedAt, app_metadata: { provider: 'email', providers: ['email'], email_proven: false }, identities: [{ provider: 'email', identity_data: { email: LEGACY_EMAIL } }] },
};

function memStore(rows: SiteOwnerRow[]): SiteOwnerStore & { rows: Map<string, SiteOwnerRow> } {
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
/** A legacy checkout that was paid signed out: its owner row waits for the checkout email. */
const waitingRow = (): SiteOwnerRow => ({ slug: SLUG, user_id: null, claim_email: LEGACY_EMAIL, source: 'checkout', checkout_session_id: 'cs_live_legacy0000000000' });

function deps(store: SiteOwnerStore): DeployAuthDeps {
  const live = liveDeployAuthDeps();
  return {
    userOf: live.userOf, // the real mapping: auth.getUser -> { id, email, emailConfirmed, emailProven }
    findBySlug: async () => null, // a web (legacy) site, not an Apple one
    checkoutSession: async () => null,
    webClaimants: async () => [], // the squatter has no `sites` row claiming it
    storedStamp: async () => `https://${SLUG}.vercel.app`, // published
    projectExists: async () => true,
    siteOwners: store,
    now: () => NOW,
  };
}
const AS = 'Bearer squatter-jwt';

// A brand-new site the account pays for at a legacy web checkout with its own email (not live before).
const NEW_SLUG = 'jo-cuts';
const NEW_SESSION = 'cs_live_newpurchase00000000';
const proof = (): CheckoutProof => ({ paid: true, status: 'complete', mode: 'subscription', siteId: NEW_SLUG, app: 'aibarber', created: Math.floor(NOW / 1000) - 60, email: LEGACY_EMAIL, plan: 'monthly' });
const res = () => { const r: any = { statusCode: 0, body: null, setHeader() {}, status(c: number) { this.statusCode = c; return this; }, json(b: unknown) { this.body = b; return this; }, end() { return this; } }; return r; };
function handlerDeps(store: SiteOwnerStore) {
  return {
    auth: { ...deps(store), checkoutSession: async () => proof(), storedStamp: async () => null, projectExists: async () => false },
    deploy: { deploy: async (i: any) => ({ deploymentUrl: `https://${i.siteId}.vercel.app`, uploadedImages: {} }), writePending: async () => {}, now: () => NOW },
    limiter: { allow: async () => true },
  } as any;
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_URL', 'https://sb.example.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  getUser.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each(['alert', '1'])('ONE_SITE_GUARD=%s', (guard) => {
  beforeEach(() => vi.stubEnv('ONE_SITE_GUARD', guard));

  describe.each(Object.entries(ACCOUNTS))('an account made by %s with the legacy buyer\'s email', (_kind, account) => {
    beforeEach(() => getUser.mockResolvedValue({ data: { user: account }, error: null }));

    it('switch off (the bug, kept as at b2692669): the first deploy claims the waiting row and the site is theirs', async () => {
      const store = memStore([waitingRow()]);
      expect(await authorizeDeploy({ siteId: SLUG, authorization: AS }, deps(store))).toMatchObject({ ok: true, actor: 'web-user', userId: SQUATTER });
      expect(store.rows.get(SLUG)).toMatchObject({ user_id: SQUATTER, claim_email: null });
      // and from then on the custom-domain routes and checkout treat it as the owner
      expect(await authorizeSiteOwner({ siteId: SLUG, authorization: AS }, deps(store))).toMatchObject({ ok: true, userId: SQUATTER });
      expect(await checkoutSlugAllowed(SLUG, AS, deps(store))).toEqual({ ok: true, slug: SLUG });
    });

    it('EMAIL_PROOF_FOR_CLAIM=1: deploy 403, custom domain 403, checkout 409 site-owned; the row still waits for its buyer', async () => {
      vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', '1');
      const store = memStore([waitingRow()]);
      expect(await authorizeDeploy({ siteId: SLUG, authorization: AS }, deps(store))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      expect(await authorizeSiteOwner({ siteId: SLUG, authorization: AS }, deps(store))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      expect(await checkoutSlugAllowed(SLUG, AS, deps(store))).toEqual({ ok: false, status: 409, error: 'site-owned' });
      expect(store.rows.get(SLUG)).toMatchObject({ user_id: null, claim_email: LEGACY_EMAIL });
      expect(store.claim).not.toHaveBeenCalled();
    });

    it('EMAIL_PROOF_FOR_CLAIM=1: a Google sign-in with that address is NOT proof (whoever made the account keeps its password); only email_proven set true by hand is', async () => {
      vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', '1');
      // Review round 1: a Google identity on this account means a Google sign-in joined it; the creator could still claim with the password.
      getUser.mockResolvedValue({ data: { user: { ...account, identities: [...account.identities, { provider: 'google', identity_data: { email: LEGACY_EMAIL, email_verified: true } }] } }, error: null });
      const a = memStore([waitingRow()]);
      expect(await authorizeDeploy({ siteId: SLUG, authorization: AS }, deps(a))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
      expect(await checkoutSlugAllowed(SLUG, AS, deps(a))).toEqual({ ok: false, status: 409, error: 'site-owned' });
      expect(a.rows.get(SLUG)).toMatchObject({ user_id: null, claim_email: LEGACY_EMAIL });
      expect(a.claim).not.toHaveBeenCalled();
      getUser.mockResolvedValue({ data: { user: { ...account, app_metadata: { ...account.app_metadata, email_proven: true } } }, error: null });
      const b = memStore([waitingRow()]);
      expect(await authorizeSiteOwner({ siteId: SLUG, authorization: AS }, deps(b))).toMatchObject({ ok: true, userId: SQUATTER });
      expect(b.rows.get(SLUG)!.user_id).toBe(SQUATTER);
    });

    // Review round 1: only the claim of OTHER sites is blocked. A brand-new site this account pays for at a legacy web
    // checkout, signed in with the checkout email, is its own: it is recorded as the owner at the first checkout deploy
    // and can open a new checkout for that slug later (a re-checkout after a lapse), with the switch on.
    describe.each([
      ['the browser deploy wins (no owner row yet)', () => [] as SiteOwnerRow[]],
      ['the Stripe webhook wrote the email row first (the usual order)', () => [{ slug: NEW_SLUG, user_id: null, claim_email: LEGACY_EMAIL, source: 'checkout' as const, checkout_session_id: NEW_SESSION }]],
    ])('own purchase, %s', (_order, rows) => {
      for (const sw of ['', '1']) {
        it(`EMAIL_PROOF_FOR_CLAIM=${sw || 'unset'}: the first checkout deploy makes the buyer the owner; a later checkout for that slug is allowed`, async () => {
          if (sw) vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', sw);
          const store = memStore(rows());
          const r = res();
          await deploySite({ method: 'POST', body: { siteId: NEW_SLUG, html: '<h1/>', checkoutSessionId: NEW_SESSION }, headers: { authorization: AS } }, r, handlerDeps(store));
          expect(r.statusCode).toBe(200);
          if (sw || !rows().length) {
            expect(store.rows.get(NEW_SLUG)).toMatchObject({ user_id: SQUATTER, claim_email: null, owner_email: LEGACY_EMAIL, checkout_session_id: NEW_SESSION });
          } else {
            // Switch off, webhook first: as at b2692669 the row still waits here and the confirmed email claims it at the next call.
            expect(store.rows.get(NEW_SLUG)).toMatchObject({ user_id: null, claim_email: LEGACY_EMAIL });
          }
          expect(await checkoutSlugAllowed(NEW_SLUG, AS, deps(store))).toEqual({ ok: true, slug: NEW_SLUG });
          expect(store.rows.get(NEW_SLUG)!.user_id).toBe(SQUATTER);
        });
      }
    });

    it('EMAIL_PROOF_FOR_CLAIM=1: a checkout deploy of a new site does not reach a legacy row waiting for the same email', async () => {
      vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', '1');
      const store = memStore([waitingRow()]);
      const r = res();
      await deploySite({ method: 'POST', body: { siteId: NEW_SLUG, html: '<h1/>', checkoutSessionId: NEW_SESSION }, headers: { authorization: AS } }, r, handlerDeps(store));
      expect(r.statusCode).toBe(200);
      expect(store.rows.get(NEW_SLUG)).toMatchObject({ user_id: SQUATTER });
      expect(store.rows.get(SLUG)).toMatchObject({ user_id: null, claim_email: LEGACY_EMAIL });
      expect(await checkoutSlugAllowed(SLUG, AS, deps(store))).toEqual({ ok: false, status: 409, error: 'site-owned' });
    });
  });

  it('EMAIL_PROOF_FOR_CLAIM=1 never changes an account without the mark (a web sign-up, or any account made before the mark)', async () => {
    vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', '1');
    getUser.mockResolvedValue({ data: { user: { id: SQUATTER, email: LEGACY_EMAIL, email_confirmed_at: confirmedAt, app_metadata: { provider: 'email', providers: ['email'] } } }, error: null });
    const store = memStore([waitingRow()]);
    expect(await authorizeDeploy({ siteId: SLUG, authorization: AS }, deps(store))).toMatchObject({ ok: true, userId: SQUATTER });
    expect(store.rows.get(SLUG)!.user_id).toBe(SQUATTER);
  });
});
