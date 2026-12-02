// H27 (2026-12-01 review): accounts the server creates confirmed without proof of the address (pay-then-sign-up,
// /api/ios/signup) are marked app_metadata.email_proven=false, and with EMAIL_PROOF_FOR_CLAIM=1 no rule that takes a
// confirmed email as proof of ownership accepts them until the address is proven. Off: every rule as at b2692669.
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { checkoutSessionProvesPayer, emailCountsForClaim, emailProofForClaimOn, emailProofMissing, emailProvenOf, UNPROVEN_EMAIL_APP_METADATA } from '../lib/emailProof.js';
import { canClaim, findUserByEmail, recordCheckoutOwner, setWebOwner, webOwnerDecision, type SiteOwnerRow, type SiteOwnerStore } from '../lib/siteOwners.js';
import { authorizeDeploy, type DeployAuthDeps } from '../lib/deployAuth.js';
import { setFreeGroup, type FreeGrantDeps } from '../lib/admin/freeGrant.js';
import { EMAIL_UNPROVEN, emailLookupRefusal, recoverSiteV2On, WRONG_EMAIL } from '../lib/recoverSiteV2.js';
import { readRecoverAnswer, SIGN_IN_CODES } from '../lib/recoverPage.js';
import { backfillAccountOf, planBackfill, toBackfillSession } from '../lib/siteOwnersBackfill.js';
import { runSignup, type SignupDeps } from '../lib/ios/signup.js';
import { runIosPublish, type PublishDeps } from '../lib/ios/publishFlow.js';
import { supabasePurchases } from '../lib/ios/purchases.js';
import type { VerifiedTx } from '../lib/ios/appleVerify.js';
import { fakePurchasesDb } from './ios/fakePurchasesDb.js';
import { fakeSites } from './account/fakes/sites.js';

vi.mock('../lib/account/blocked.js', () => ({ reportBlocked: vi.fn(async () => {}) }));

const NOW = 1_800_000_000_000;
const A = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const B = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const EMAIL = 'barber@example.com';
const SESSION = 'cs_live_a1B2c3D4e5F6g7H8i9J0';

/** Auth users as GoTrue returns them. */
const marked = (over: Record<string, unknown> = {}) => ({ id: A, email: EMAIL, email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'email', providers: ['email'], email_proven: false }, identities: [{ provider: 'email', identity_data: { email: EMAIL } }], ...over });
const google = (email: string, verified: unknown = true) => ({ provider: 'google', identity_data: { email, email_verified: verified } });

/** Callers as the server's lookups report them. */
const proven = { id: A, email: EMAIL, emailConfirmed: true, emailProven: true };
const unproven = { id: A, email: EMAIL, emailConfirmed: true, emailProven: false };
const legacy = { id: A, email: EMAIL, emailConfirmed: true }; // a lookup or fake that never set the field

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
const waiting = (slug: string, email = EMAIL): SiteOwnerRow => ({ slug, user_id: null, claim_email: email, source: 'checkout', checkout_session_id: SESSION });

const SWITCH_OFF = [undefined, '', '0', 'true', 'on', 'alert'];
const proofOn = () => vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', '1');
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const quiet = () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
};

describe('the mark and the switch (lib/emailProof.ts)', () => {
  it('the mark is app_metadata.email_proven = false; the switch is EMAIL_PROOF_FOR_CLAIM === "1" only', () => {
    expect(UNPROVEN_EMAIL_APP_METADATA).toEqual({ email_proven: false });
    expect(emailProofForClaimOn({ EMAIL_PROOF_FOR_CLAIM: '1' })).toBe(true);
    for (const v of SWITCH_OFF) expect(emailProofForClaimOn({ EMAIL_PROOF_FOR_CLAIM: v })).toBe(false);
  });

  it('review round 2: checkoutSessionProvesPayer is exactly RECOVER_SITE_V2 (lib/recoverSiteV2.ts recoverSiteV2On)', () => {
    for (const v of [...SWITCH_OFF, '1']) {
      expect(checkoutSessionProvesPayer({ RECOVER_SITE_V2: v })).toBe(recoverSiteV2On({ RECOVER_SITE_V2: v }));
    }
    expect(checkoutSessionProvesPayer({ RECOVER_SITE_V2: '1' })).toBe(true);
    expect(checkoutSessionProvesPayer({ RECOVER_SITE_V2: '1', EMAIL_PROOF_FOR_CLAIM: '1' })).toBe(true);
    expect(checkoutSessionProvesPayer({})).toBe(false);
  });

  it('emailProvenOf: every unmarked account is proven (no change); a marked one only once email_proven is set true by hand (review round 1: a Google identity is not proof)', () => {
    expect(emailProvenOf({ email: EMAIL })).toBe(true);
    expect(emailProvenOf({ email: EMAIL, app_metadata: { provider: 'email' } })).toBe(true);
    expect(emailProvenOf({ email: EMAIL, app_metadata: { email_proven: true } })).toBe(true);
    expect(emailProvenOf(null)).toBe(true);
    expect(emailProvenOf(marked())).toBe(false);
    expect(emailProvenOf(marked({ identities: null }))).toBe(false);
    expect(emailProvenOf(marked({ app_metadata: { provider: 'email', providers: ['email'], email_proven: true } }))).toBe(true);
    // Review round 1: a Google identity on this account means a Google sign-in joined it, and whoever made the account
    // keeps its password, so it is not proof (not even with exactly that email, verified).
    expect(emailProvenOf(marked({ identities: [google('Barber@Example.com ')] }))).toBe(false);
    expect(emailProvenOf(marked({ identities: [{ provider: 'email', identity_data: { email: EMAIL } }, google(EMAIL)] }))).toBe(false);
    // Another address on the Google account, an unverified one, a non-Google identity, or no email: not proof either.
    expect(emailProvenOf(marked({ identities: [google('someone@gmail.com')] }))).toBe(false);
    expect(emailProvenOf(marked({ identities: [google(EMAIL, false)] }))).toBe(false);
    expect(emailProvenOf(marked({ identities: [{ provider: 'apple', identity_data: { email: EMAIL } }] }))).toBe(false);
    expect(emailProvenOf(marked({ email: null, identities: [google(EMAIL)] }))).toBe(false);
    // app_metadata.providers listing google is not proof either.
    expect(emailProvenOf(marked({ app_metadata: { providers: ['email', 'google'], email_proven: false } }))).toBe(false);
  });

  it('emailCountsForClaim: exactly emailConfirmed === true with the switch off; with it on an unproven account is refused', () => {
    for (const v of SWITCH_OFF) {
      const env = { EMAIL_PROOF_FOR_CLAIM: v };
      expect(emailCountsForClaim(unproven, env)).toBe(true);
      expect(emailProofMissing(unproven, env)).toBe(false);
    }
    const on = { EMAIL_PROOF_FOR_CLAIM: '1' };
    expect(emailCountsForClaim(unproven, on)).toBe(false);
    expect(emailProofMissing(unproven, on)).toBe(true);
    expect(emailCountsForClaim(proven, on)).toBe(true);
    expect(emailCountsForClaim(legacy, on)).toBe(true);
    for (const env of [{}, on]) {
      expect(emailCountsForClaim({ ...proven, emailConfirmed: false }, env)).toBe(false);
      expect(emailCountsForClaim({ ...proven, emailConfirmed: undefined }, env)).toBe(false);
      expect(emailCountsForClaim(null, env)).toBe(false);
      expect(emailProofMissing({ ...unproven, emailConfirmed: false }, env)).toBe(false); // unconfirmed is its own refusal
    }
  });
});

describe('where the server reads the account: emailProven next to emailConfirmed', () => {
  it('lib/deployAuth.ts live userOf (Supabase auth.getUser) adds emailProven from the mark', async () => {
    const getUser = vi.fn();
    vi.doMock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { getUser } }) }));
    vi.stubEnv('SUPABASE_URL', 'https://sb.example.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
    vi.resetModules();
    try {
      const { liveDeployAuthDeps } = await import('../lib/deployAuth.js');
      const d = liveDeployAuthDeps();
      getUser.mockResolvedValue({ data: { user: marked({ email: 'Barber@Example.com' }) }, error: null });
      expect(await d.userOf('jwt')).toEqual({ id: A, email: EMAIL, emailConfirmed: true, emailProven: false });
      getUser.mockResolvedValue({ data: { user: marked({ identities: [google(EMAIL)] }) }, error: null });
      expect(await d.userOf('jwt')).toEqual({ id: A, email: EMAIL, emailConfirmed: true, emailProven: false }); // review round 1
      getUser.mockResolvedValue({ data: { user: marked({ app_metadata: { provider: 'email', email_proven: true } }) }, error: null });
      expect(await d.userOf('jwt')).toEqual({ id: A, email: EMAIL, emailConfirmed: true, emailProven: true });
      getUser.mockResolvedValue({ data: { user: { id: B, email: 'web@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' } } }, error: null });
      expect(await d.userOf('jwt')).toEqual({ id: B, email: 'web@example.com', emailConfirmed: true, emailProven: true });
    } finally {
      vi.doUnmock('@supabase/supabase-js');
      vi.resetModules();
    }
  });

  it('findUserByEmail (admin set-web-owner, grant-free) adds emailProven the same way', async () => {
    const users = [marked(), { id: B, email: 'web@example.com', email_confirmed_at: null }];
    const client: any = { auth: { admin: { listUsers: async () => ({ data: { users }, error: null }) } } };
    expect(await findUserByEmail(client, 'BARBER@example.com')).toEqual({ id: A, email: EMAIL, emailConfirmed: true, emailProven: false });
    expect(await findUserByEmail(client, 'web@example.com')).toEqual({ id: B, email: 'web@example.com', emailConfirmed: false, emailProven: true });
  });
});

describe('claims by email (lib/siteOwners.ts): an unproven account never claims with the switch on', () => {
  it('switch off: exactly as before, the unproven account claims the row waiting for its email', async () => {
    quiet();
    for (const v of SWITCH_OFF) {
      vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', v as string);
      expect(canClaim(waiting('fresh-cuts'), unproven)).toBe(true);
      const s = memStore([waiting('fresh-cuts')]);
      expect(await webOwnerDecision('fresh-cuts', unproven, s, () => NOW)).toBe('owner');
      expect(s.rows.get('fresh-cuts')!.user_id).toBe(A);
    }
  });

  it('switch on: no claim, the row keeps waiting ("no owner yet"); a proven or unmarked account still claims', async () => {
    quiet();
    proofOn();
    expect(canClaim(waiting('fresh-cuts'), unproven)).toBe(false);
    const s = memStore([waiting('fresh-cuts')]);
    expect(await webOwnerDecision('fresh-cuts', unproven, s, () => NOW)).toBe('no-owner');
    expect(s.rows.get('fresh-cuts')).toMatchObject({ user_id: null, claim_email: EMAIL });
    expect(s.claim).not.toHaveBeenCalled();
    for (const who of [proven, legacy]) {
      const t = memStore([waiting('fresh-cuts')]);
      expect(await webOwnerDecision('fresh-cuts', who, t, () => NOW)).toBe('owner');
      expect(t.rows.get('fresh-cuts')!.user_id).toBe(A);
    }
    // An owned row is untouched by the switch: the owner stays the owner, proven or not.
    const own = memStore([{ slug: 'mine', user_id: A, claim_email: null, source: 'checkout', checkout_session_id: null }]);
    expect(await webOwnerDecision('mine', unproven, own)).toBe('owner');
  });

  it('first checkout deploy: the signed-in buyer holding the paid session owns its new site, proven or not (ownership by payment, review round 1), with RECOVER_SITE_V2=1 (review round 2)', async () => {
    quiet();
    const off = memStore();
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: SESSION }, off)).toMatchObject({ user_id: A, claim_email: null });
    proofOn();
    // Review round 2: RECOVER_SITE_V2 off, the session id is handed out by email (/api/recover-site), so holding it is
    // not proof of payment: the unproven buyer's email waits, as before review round 1.
    const v2Off = memStore();
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: SESSION }, v2Off)).toMatchObject({ user_id: null, claim_email: EMAIL, owner_email: null });
    vi.stubEnv('RECOVER_SITE_V2', '1');
    const on = memStore();
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: SESSION }, on)).toMatchObject({ user_id: A, claim_email: null, owner_email: EMAIL });
    const ok = memStore();
    expect(await recordCheckoutOwner('fresh-cuts', { user: proven, checkoutEmail: EMAIL, sessionId: SESSION }, ok)).toMatchObject({ user_id: A, claim_email: null });
    // Another checkout email, or no sign-in: the email waits as before.
    expect(await recordCheckoutOwner('b-shop', { user: unproven, checkoutEmail: 'other@example.com', sessionId: SESSION }, on)).toMatchObject({ user_id: null, claim_email: 'other@example.com' });
  });

  it('the webhook wrote this session\'s row first: with the switch on and RECOVER_SITE_V2=1 the unproven buyer holding that same session takes it at the checkout deploy; switch off as before (claimed later by email); V2 off nothing (review round 2)', async () => {
    quiet();
    // Switch off: the insert loses and nothing else is read or written (the confirmed email claims it at the next sign-in, as at b2692669).
    for (const v of SWITCH_OFF) {
      vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', v as string);
      const off = memStore([waiting('fresh-cuts')]);
      expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: SESSION }, off, () => NOW)).toBeNull();
      expect(off.get).not.toHaveBeenCalled();
      expect(off.claim).not.toHaveBeenCalled();
      expect(off.rows.get('fresh-cuts')).toMatchObject({ user_id: null, claim_email: EMAIL });
    }
    proofOn();
    // Review round 2: with RECOVER_SITE_V2 off the same call takes nothing (no read, no claim): anyone who knows the
    // checkout email can get this session id from /api/recover-site while the site is not live.
    for (const v of SWITCH_OFF) {
      vi.stubEnv('RECOVER_SITE_V2', v as string);
      const v2Off = memStore([waiting('fresh-cuts')]);
      expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: SESSION }, v2Off, () => NOW)).toBeNull();
      expect(v2Off.get).not.toHaveBeenCalled();
      expect(v2Off.claim).not.toHaveBeenCalled();
      expect(v2Off.rows.get('fresh-cuts')).toMatchObject({ user_id: null, claim_email: EMAIL });
    }
    vi.stubEnv('RECOVER_SITE_V2', '1');
    const on = memStore([waiting('fresh-cuts')]);
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: 'Barber@Example.com', sessionId: SESSION }, on, () => NOW))
      .toMatchObject({ slug: 'fresh-cuts', user_id: A, claim_email: null, owner_email: EMAIL, checkout_session_id: SESSION, claimed_at: new Date(NOW).toISOString() });
    expect(on.rows.get('fresh-cuts')).toMatchObject({ user_id: A, claim_email: null });
    expect(await webOwnerDecision('fresh-cuts', unproven, on, () => NOW)).toBe('owner');
    // Only the row this very session created: a row waiting for the same email from another checkout (a legacy
    // purchase), another checkout email, or a proven account (claims by email anyway) takes nothing here.
    const other = memStore([{ ...waiting('fresh-cuts'), checkout_session_id: 'cs_live_legacy0000000000' }]);
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: SESSION }, other, () => NOW)).toBeNull();
    expect(other.claim).not.toHaveBeenCalled();
    const noSession = memStore([{ ...waiting('fresh-cuts'), checkout_session_id: null }]);
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: null }, noSession, () => NOW)).toBeNull();
    expect(noSession.claim).not.toHaveBeenCalled();
    const otherEmail = memStore([waiting('fresh-cuts', 'other@example.com')]);
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: 'other@example.com', sessionId: SESSION }, otherEmail, () => NOW)).toBeNull();
    expect(otherEmail.claim).not.toHaveBeenCalled();
    const owned = memStore([{ ...waiting('fresh-cuts'), user_id: B, claim_email: null }]);
    expect(await recordCheckoutOwner('fresh-cuts', { user: unproven, checkoutEmail: EMAIL, sessionId: SESSION }, owned, () => NOW)).toBeNull();
    expect(owned.rows.get('fresh-cuts')!.user_id).toBe(B);
    const provenRow = memStore([waiting('fresh-cuts')]);
    expect(await recordCheckoutOwner('fresh-cuts', { user: proven, checkoutEmail: EMAIL, sessionId: SESSION }, provenRow, () => NOW)).toBeNull();
    expect(provenRow.get).not.toHaveBeenCalled();
  });

  it('review round 2: with EMAIL_PROOF_FOR_CLAIM off, RECOVER_SITE_V2 on or off changes nothing in recordCheckoutOwner (as at b2692669)', async () => {
    quiet();
    const users = [unproven, proven, legacy, { ...unproven, emailConfirmed: false }, null];
    const outcome = async () => {
      const seen: unknown[] = [];
      for (const user of users) {
        const fresh = memStore();
        seen.push(await recordCheckoutOwner('fresh-cuts', { user, checkoutEmail: EMAIL, sessionId: SESSION }, fresh, () => NOW), fresh.rows.get('fresh-cuts'));
        const first = memStore([waiting('fresh-cuts')]);
        seen.push(await recordCheckoutOwner('fresh-cuts', { user, checkoutEmail: EMAIL, sessionId: SESSION }, first, () => NOW), first.rows.get('fresh-cuts'), vi.mocked(first.get).mock.calls.length, vi.mocked(first.claim).mock.calls.length);
      }
      return seen;
    };
    const baseline = await outcome();
    // unproven owns its fresh slug (the switch is off), the webhook-first row is left for the next call (no read, no claim)
    expect(baseline.slice(0, 6)).toEqual([expect.objectContaining({ user_id: A }), expect.objectContaining({ user_id: A }), null, expect.objectContaining({ user_id: null, claim_email: EMAIL }), 0, 0]);
    for (const sw of SWITCH_OFF) {
      for (const v2 of [undefined, '', '0', '1']) {
        vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', sw as string);
        vi.stubEnv('RECOVER_SITE_V2', v2 as string);
        expect(await outcome()).toEqual(baseline);
      }
    }
  });

  it('/api/deploy-site authorisation: with the switch on the unproven account cannot claim a published legacy site by email (403), off it can', async () => {
    quiet();
    const deps = (store: SiteOwnerStore): DeployAuthDeps => ({
      userOf: async (t) => (t === 'jwt' ? unproven : null),
      findBySlug: async () => null,
      checkoutSession: async () => null,
      webClaimants: async () => [],
      storedStamp: async () => 'https://fresh-cuts.vercel.app', // published: needs the caller's own `sites` claim under the interim rule
      projectExists: async () => true,
      siteOwners: store,
      now: () => NOW,
    });
    const off = memStore([waiting('fresh-cuts')]);
    expect(await authorizeDeploy({ siteId: 'fresh-cuts', authorization: 'Bearer jwt' }, deps(off))).toMatchObject({ ok: true, actor: 'web-user', userId: A });
    expect(off.rows.get('fresh-cuts')!.user_id).toBe(A);
    proofOn();
    const on = memStore([waiting('fresh-cuts')]);
    expect(await authorizeDeploy({ siteId: 'fresh-cuts', authorization: 'Bearer jwt' }, deps(on))).toEqual({ ok: false, status: 403, error: 'not-authorized' });
    expect(on.rows.get('fresh-cuts')!.user_id).toBeNull();
  });
});

describe('admin actions by email', () => {
  const adminDeps = (found: { id: string; email: string; emailConfirmed: boolean; emailProven?: boolean } | null) => ({
    store: memStore(),
    isAppSlug: async () => false,
    userByEmail: async () => found,
    emailOf: async (id: string) => (id === A ? EMAIL : null),
    audit: vi.fn(async () => {}),
    now: () => NOW,
  });

  it('set-web-owner: switch off, the unproven account owns at once (as before); on, its email waits to be claimed and the detail says why', async () => {
    quiet();
    const off = adminDeps(unproven);
    const r0 = await setWebOwner('fresh-cuts', EMAIL, off);
    expect(r0).toMatchObject({ ok: true, owner: { userId: A, claimEmail: null, source: 'admin' } });
    expect(r0.detail).toBeUndefined();
    proofOn();
    const on = adminDeps(unproven);
    const r1 = await setWebOwner('fresh-cuts', EMAIL, on);
    expect(r1).toMatchObject({ ok: true, owner: { userId: null, claimEmail: EMAIL, source: 'admin' } });
    expect(r1.detail).toBe('that account was made without proof of its email: it owns the site once its email is proven by hand (app_metadata.email_proven = true, contract section 2c)');
    expect(on.store.rows.get('fresh-cuts')).toMatchObject({ user_id: null, claim_email: EMAIL });
    // A proven account and an unconfirmed one behave as before with the switch on.
    expect(await setWebOwner('a-shop', EMAIL, adminDeps(proven))).toMatchObject({ owner: { userId: A } });
    expect((await setWebOwner('b-shop', EMAIL, adminDeps({ ...unproven, emailConfirmed: false }))).detail).toMatch(/not confirmed/);
  });

  it('grant-free: switch off, granted as before; on, 409-class error unproven and nothing written (revoke-free still works)', async () => {
    quiet();
    const writes: unknown[] = [];
    const deps = (user: { id: string; email: string; emailConfirmed: boolean; emailProven?: boolean }): FreeGrantDeps => ({
      mode: () => 'live',
      userByEmail: async () => user,
      holdsAppleAddress: async () => false,
      hasCardPlan: async () => false,
      appStoreAccount: async () => false,
      readGroup: async () => null,
      writeGroup: async (...a) => { writes.push(a); },
    });
    expect(await setFreeGroup('grant-free', EMAIL, deps(unproven))).toMatchObject({ ok: true, group: 'free' });
    expect(writes).toHaveLength(1);
    proofOn();
    expect(await setFreeGroup('grant-free', EMAIL, deps(unproven))).toEqual({
      ok: false, error: 'unproven', detail: 'that account was made without proof of its email: it can get Free once its email is proven by hand (app_metadata.email_proven = true, contract section 2c)',
    });
    expect(writes).toHaveLength(1);
    // Revoking is not a claim: an unproven account in the Free group can still be moved back to base.
    expect(await setFreeGroup('revoke-free', EMAIL, { ...deps(unproven), readGroup: async () => 'free' })).toMatchObject({ ok: true, group: 'base' });
    expect(writes).toHaveLength(2);
    expect(await setFreeGroup('grant-free', EMAIL, deps(proven))).toMatchObject({ ok: true });
    expect(await setFreeGroup('grant-free', EMAIL, deps({ ...unproven, emailConfirmed: false }))).toMatchObject({ ok: false, error: 'unconfirmed' });
  });

  it('the owner-list backfill: switch off, the unproven account is made the owner (as before); on, the email waits', () => {
    const sessions = [toBackfillSession({ id: 'cs_1', mode: 'subscription', status: 'complete', payment_status: 'paid', metadata: { app: 'aibarber', siteId: 'fresh-cuts' }, customer_details: { email: EMAIL }, created: 1 })];
    const ctx = { accountByEmail: new Map([[EMAIL, { id: A, emailConfirmed: true, emailProven: false }]]), owned: new Set<string>(), appSlugs: new Set<string>() };
    expect(planBackfill(sessions, ctx).insert).toEqual([{ slug: 'fresh-cuts', user_id: A, claim_email: null, owner_email: EMAIL, source: 'backfill', checkout_session_id: 'cs_1' }]);
    proofOn();
    expect(planBackfill(sessions, ctx).insert).toEqual([{ slug: 'fresh-cuts', user_id: null, claim_email: EMAIL, owner_email: null, source: 'backfill', checkout_session_id: 'cs_1' }]);
    const provenCtx = { ...ctx, accountByEmail: new Map([[EMAIL, { id: A, emailConfirmed: true, emailProven: true }]]) };
    expect(planBackfill(sessions, provenCtx).insert[0]).toMatchObject({ user_id: A });
  });

  it('review round 2: set-web-owner\'s detail on an ok answer is shown (CLI and admin page share lib/admin/webOwnerText.ts); without a detail every line is as before', async () => {
    quiet();
    const { runCli } = await import('../lib/admin/cli.js');
    const { webOwnerText } = await import('../lib/admin/webOwnerText.js');
    const io = (out: string[]) => ({ out: (l: string) => out.push(l), err: (l: string) => out.push(`ERR ${l}`), readFile: () => '', newRunId: () => 'r' });
    proofOn();
    const unprovenOut: string[] = [];
    expect(await runCli(['set-web-owner', 'fresh-cuts', EMAIL], () => ({ webOwners: adminDeps(unproven) }) as any, io(unprovenOut))).toBe(0);
    expect(unprovenOut).toEqual([`fresh-cuts: waiting for ${EMAIL} (admin); that account was made without proof of its email: it owns the site once its email is proven by hand (app_metadata.email_proven = true, contract section 2c).`]);
    // Review round 3: an unconfirmed account prints the sign-in line exactly as at b2692669, switch on or off (its
    // detail was in the answer at b2692669 too, and both places ignored it then). Round 2 showed it here: changed.
    const unconfirmedOut: string[] = [];
    expect(await runCli(['set-web-owner', 'fresh-cuts', EMAIL], () => ({ webOwners: adminDeps({ ...unproven, emailConfirmed: false }) }) as any, io(unconfirmedOut))).toBe(0);
    expect(unconfirmedOut).toEqual([`fresh-cuts: waiting for ${EMAIL} to sign in with a confirmed email (admin).`]);
    // No detail (an email with no account; a web-owner lookup): exactly the old lines.
    const waitingView = { slug: 'comped', owner: { userId: null, email: null, claimEmail: 'new@example.com', source: 'admin' as const, since: null } };
    expect(webOwnerText(waitingView)).toBe('comped: waiting for new@example.com to sign in with a confirmed email (admin).');
    expect(webOwnerText({ slug: 'nobody', owner: null })).toBe('nobody: no owner yet (the interim rule applies).');
    const ownedView = { slug: 'mine', owner: { userId: A, email: EMAIL, claimEmail: null, source: 'checkout' as const, since: '2026-12-01T00:00:00Z' } };
    expect(webOwnerText(ownedView, { since: true })).toBe(`mine: owned by ${EMAIL} (checkout, since 2026-12-01T00:00:00Z).`); // CLI
    expect(webOwnerText(ownedView)).toBe(`mine: owned by ${EMAIL} (checkout).`); // admin page
    // The admin page (components/AdminAppSites.tsx) cannot be rendered under vitest's node environment: pin that its
    // describe() takes the shared text and no longer writes its own "sign in" line.
    const page = fs.readFileSync(path.join(__dirname, '../components/AdminAppSites.tsx'), 'utf8');
    expect(page).toContain("const describe = (r: any): Msg => ({ kind: r.owner?.userId ? 'ok' : 'info', text: webOwnerText(r) });");
    expect(page).not.toContain('to sign in with a confirmed email');
  });

  it('review round 3: switch off, set-web-owner prints every line as at b2692669 (CLI and admin page), the unconfirmed account too; only the unproven answer is marked', async () => {
    quiet();
    const { runCli } = await import('../lib/admin/cli.js');
    const { webOwnerText } = await import('../lib/admin/webOwnerText.js');
    const io = (out: string[]) => ({ out: (l: string) => out.push(l), err: (l: string) => out.push(`ERR ${l}`), readFile: () => '', newRunId: () => 'r' });
    const unconfirmed = { ...unproven, emailConfirmed: false };
    const SIGN_IN_LINE = `fresh-cuts: waiting for ${EMAIL} to sign in with a confirmed email (admin).`;
    const NOT_CONFIRMED = 'that account has not confirmed its email: it owns the site once it signs in with the email confirmed';
    for (const v of SWITCH_OFF) {
      vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', v as string);
      // The JSON answer is as at b2692669: the unconfirmed detail is there (tests/siteOwners.test.ts), with no marker.
      const view = await setWebOwner('fresh-cuts', EMAIL, adminDeps(unconfirmed));
      expect(view.detail, `switch ${v}`).toBe(NOT_CONFIRMED);
      expect('code' in view, `switch ${v}`).toBe(false);
      // CLI (lib/admin/cli.ts printOwner) and the admin page (components/AdminAppSites.tsx describe, which reads the JSON body).
      const out: string[] = [];
      expect(await runCli(['set-web-owner', 'fresh-cuts', EMAIL], () => ({ webOwners: adminDeps(unconfirmed) }) as any, io(out))).toBe(0);
      expect(out, `switch ${v}`).toEqual([SIGN_IN_LINE]);
      expect(webOwnerText(JSON.parse(JSON.stringify(view))), `switch ${v}`).toBe(SIGN_IN_LINE);
      // The unproven account owns at once with the switch off (as before): no marker, the owned line.
      const own = await setWebOwner('fresh-cuts', EMAIL, adminDeps(unproven));
      expect('code' in own, `switch ${v}`).toBe(false);
      expect(webOwnerText(JSON.parse(JSON.stringify(own))), `switch ${v}`).toBe(`fresh-cuts: owned by ${EMAIL} (admin).`);
      vi.unstubAllEnvs();
    }
    // Switch on: only the unproven answer carries the marker, and only it shows its detail (admin page reading the JSON body).
    proofOn();
    const on = await setWebOwner('fresh-cuts', EMAIL, adminDeps(unproven));
    expect(on.code).toBe('email-unproven');
    expect(webOwnerText(JSON.parse(JSON.stringify(on)))).toBe(`fresh-cuts: waiting for ${EMAIL} (admin); ${on.detail}.`);
    const onUnconfirmed = await setWebOwner('fresh-cuts', EMAIL, adminDeps(unconfirmed));
    expect(onUnconfirmed.detail).toBe(NOT_CONFIRMED);
    expect('code' in onUnconfirmed).toBe(false);
    expect(webOwnerText(JSON.parse(JSON.stringify(onUnconfirmed)))).toBe(SIGN_IN_LINE);
    // A detail without the marker never changes a line (as at b2692669, where every ok line ignored it).
    const owner = { userId: null, email: null, claimEmail: EMAIL, source: 'admin' as const, since: null };
    expect(webOwnerText({ slug: 'fresh-cuts', owner, detail: 'anything' })).toBe(SIGN_IN_LINE);
    expect(webOwnerText({ slug: 'nobody', owner: null, detail: 'anything' })).toBe('nobody: no owner yet (the interim rule applies).');
    expect(webOwnerText({ slug: 'mine', owner: { ...owner, userId: A, email: EMAIL, claimEmail: null }, detail: 'anything' })).toBe(`mine: owned by ${EMAIL} (admin).`);
  });

  it('review round 4: the web-owner lookup (CLI and admin page) shows the same email-unproven reason as set-web-owner, switch on only; off it looks nothing up', async () => {
    quiet();
    const { getWebOwner } = await import('../lib/siteOwners.js');
    const { runCli } = await import('../lib/admin/cli.js');
    const { webOwnerText } = await import('../lib/admin/webOwnerText.js');
    const io = (out: string[]) => ({ out: (l: string) => out.push(l), err: (l: string) => out.push(`ERR ${l}`), readFile: () => '', newRunId: () => 'r' });
    const REASON = 'that account was made without proof of its email: it owns the site once its email is proven by hand (app_metadata.email_proven = true, contract section 2c)';
    const SIGN_IN_LINE = `fresh-cuts: waiting for ${EMAIL} to sign in with a confirmed email (checkout).`;
    const lookupDeps = (found: { id: string; email: string; emailConfirmed: boolean; emailProven?: boolean } | null, rows: SiteOwnerRow[] = [waiting('fresh-cuts')]) => {
      const d = { ...adminDeps(found), store: memStore(rows) };
      d.userByEmail = vi.fn(async () => found);
      return d;
    };
    const OLD_VIEW = { ok: true, slug: 'fresh-cuts', owner: { userId: null, email: null, claimEmail: EMAIL, source: 'checkout', since: null } };

    // Switch off (every off value): the answer is exactly the b2692669 shape, and no account is looked up.
    for (const v of SWITCH_OFF) {
      vi.stubEnv('EMAIL_PROOF_FOR_CLAIM', v as string);
      const d = lookupDeps(unproven);
      expect(await getWebOwner('fresh-cuts', d), `switch ${v}`).toEqual(OLD_VIEW);
      const out: string[] = [];
      expect(await runCli(['web-owner', 'fresh-cuts'], () => ({ webOwners: d }) as any, io(out))).toBe(0);
      expect(out, `switch ${v}`).toEqual([SIGN_IN_LINE]);
      expect(d.userByEmail, `switch ${v}`).not.toHaveBeenCalled();
      vi.unstubAllEnvs();
    }

    // Switch on, the finding's case: a checkout row waiting for an account made without proof of its email.
    proofOn();
    const d = lookupDeps(unproven);
    const view = await getWebOwner('fresh-cuts', d);
    expect(view).toEqual({ ...OLD_VIEW, code: 'email-unproven', detail: REASON });
    expect(d.userByEmail).toHaveBeenCalledWith(EMAIL);
    const LINE = `fresh-cuts: waiting for ${EMAIL} (checkout); ${REASON}.`;
    const out: string[] = [];
    expect(await runCli(['web-owner', 'fresh-cuts'], () => ({ webOwners: d }) as any, io(out))).toBe(0);
    expect(out).toEqual([LINE]); // CLI
    expect(webOwnerText(JSON.parse(JSON.stringify(view)))).toBe(LINE); // admin page (reads the JSON body)

    // The lookup straight after set-web-owner gives the same reason; set-web-owner looks the account up once.
    const s = lookupDeps(unproven, []);
    const set = await setWebOwner('fresh-cuts', EMAIL, s);
    expect(s.userByEmail).toHaveBeenCalledTimes(1);
    const after = await getWebOwner('fresh-cuts', s);
    expect(after).toMatchObject({ code: 'email-unproven', detail: REASON });
    expect(webOwnerText(after)).toBe(webOwnerText(set));
    expect(webOwnerText(after)).toBe(`fresh-cuts: waiting for ${EMAIL} (admin); ${REASON}.`);

    // Switch on, everything else is as before: an unconfirmed account, no account, a proven or unmarked one.
    for (const found of [{ ...unproven, emailConfirmed: false }, null, proven, legacy]) {
      const v = await getWebOwner('fresh-cuts', lookupDeps(found));
      expect(v).toEqual(OLD_VIEW);
      expect(webOwnerText(v)).toBe(SIGN_IN_LINE);
    }
    // An owned row and no row never look an account up.
    const owned = lookupDeps(unproven, [{ ...waiting('fresh-cuts'), user_id: A, claim_email: null }]);
    expect(await getWebOwner('fresh-cuts', owned)).toMatchObject({ owner: { userId: A, email: EMAIL } });
    expect('code' in (await getWebOwner('fresh-cuts', owned))).toBe(false);
    const none = lookupDeps(unproven, []);
    expect(await getWebOwner('fresh-cuts', none)).toEqual({ ok: true, slug: 'fresh-cuts', owner: null });
    expect(owned.userByEmail).not.toHaveBeenCalled();
    expect(none.userByEmail).not.toHaveBeenCalled();
    // The account lookup failing never fails the lookup: the answer is the plain one (as with the switch off).
    const broken = lookupDeps(unproven);
    broken.userByEmail = vi.fn(async () => { throw new Error('auth listUsers failed: down'); });
    expect(await getWebOwner('fresh-cuts', broken)).toEqual(OLD_VIEW);
    expect(console.warn).toHaveBeenCalled();
  });

  it('review round 2: the backfill script\'s auth user -> account mapping (backfillAccountOf) carries the mark, and the script uses it', () => {
    expect(backfillAccountOf(marked())).toEqual({ id: A, emailConfirmed: true, emailProven: false });
    expect(backfillAccountOf(marked({ app_metadata: { provider: 'email', providers: ['email'] } }))).toEqual({ id: A, emailConfirmed: true, emailProven: true });
    expect(backfillAccountOf(marked({ app_metadata: { provider: 'email', email_proven: true } }))).toEqual({ id: A, emailConfirmed: true, emailProven: true });
    expect(backfillAccountOf(marked({ email_confirmed_at: null }))).toEqual({ id: A, emailConfirmed: false, emailProven: false });
    // Through the planner with the switch on: the marked account's email waits.
    proofOn();
    const sessions = [toBackfillSession({ id: 'cs_1', mode: 'subscription', status: 'complete', payment_status: 'paid', metadata: { app: 'aibarber', siteId: 'fresh-cuts' }, customer_details: { email: EMAIL }, created: 1 })];
    expect(planBackfill(sessions, { accountByEmail: new Map([[EMAIL, backfillAccountOf(marked())]]), owned: new Set<string>(), appSlugs: new Set<string>() }).insert)
      .toEqual([{ slug: 'fresh-cuts', user_id: null, claim_email: EMAIL, owner_email: null, source: 'backfill', checkout_session_id: 'cs_1' }]);
    // The script cannot run here (it loads env files and calls Stripe and Supabase): pin that it maps every user through backfillAccountOf.
    const script = fs.readFileSync(path.join(__dirname, '../scripts/backfill-site-owners.mjs'), 'utf8');
    expect(script).toContain("const { backfillAccountOf, planBackfill, toBackfillSession } = await import('../lib/siteOwnersBackfill.ts');");
    expect(script).toContain('for (const u of data.users) if (u.email) accountByEmail.set(u.email.toLowerCase(), backfillAccountOf(u));');
    expect(script.match(/accountByEmail\.set\(/g)).toHaveLength(1);
  });

  it('review round 2: scripts/onboard-client-site.mjs marks every login it creates confirmed (app_metadata.email_proven = false)', () => {
    const script = fs.readFileSync(path.join(__dirname, '../scripts/onboard-client-site.mjs'), 'utf8');
    const calls = [...script.matchAll(/\.auth\.admin\.createUser\(\{([\s\S]*?)\}\);/g)].map((m) => m[1]);
    expect(calls.length).toBeGreaterThan(0);
    for (const body of calls) {
      expect(body).toMatch(/email_confirm:\s*true/);
      expect(body).toMatch(/app_metadata:\s*\{\s*email_proven:\s*false\s*\}/);
    }
  });
});

describe('/recover email lookup (RECOVER_SITE_V2): the payer\'s checkout is not handed to an unproven account', () => {
  it('switch off: allowed as before; on: 403 email-unproven (its own code, review round 1) before any Stripe call', async () => {
    const userOf = async () => unproven;
    expect(await emailLookupRefusal('Bearer jwt', EMAIL, userOf)).toBeNull();
    proofOn();
    expect(await emailLookupRefusal('Bearer jwt', EMAIL, userOf)).toBe(EMAIL_UNPROVEN);
    expect(EMAIL_UNPROVEN).toEqual({
      status: 403,
      body: { ok: false, code: 'email-unproven', error: 'We cannot find a site by email for this account yet, because its email has not been checked. Use your Stripe receipt ID above, or email support@davoxa.com and we will help.' },
    });
    expect(await emailLookupRefusal('Bearer jwt', EMAIL, async () => proven)).toBeNull();
    // Another email, or an unconfirmed one, is still the sign-in refusal.
    expect(await emailLookupRefusal('Bearer jwt', 'other@example.com', userOf)).toBe(WRONG_EMAIL);
    expect(await emailLookupRefusal('Bearer jwt', EMAIL, async () => ({ ...unproven, emailConfirmed: false }))).toBe(WRONG_EMAIL);
  });

  it('the /recover page shows the email-unproven text as a plain error and does not open sign-in (no loop)', () => {
    expect(SIGN_IN_CODES).not.toContain(EMAIL_UNPROVEN.body.code);
    expect(readRecoverAnswer(false, 403, EMAIL_UNPROVEN.body, EMAIL)).toEqual({ kind: 'error', error: EMAIL_UNPROVEN.body.error });
    expect(readRecoverAnswer(false, 403, WRONG_EMAIL.body, EMAIL)).toEqual({ kind: 'sign-in', error: WRONG_EMAIL.body.error });
  });
});

describe('the iPhone pay-then-create-account flow keeps working with the switch on (ONE_SITE_GUARD alert and 1)', () => {
  const OTID = '2000000123';
  const PRODUCT = 'com.ibrahim1774.aibarber.hosting.monthly';
  const EXPIRES = '2027-01-01T00:00:00.000Z';
  const TX: VerifiedTx = { originalTransactionId: OTID, transactionId: '2000000555', latestTransactionId: '2000000555', productId: PRODUCT, environment: 'Production', expiresAt: Date.parse(EXPIRES), revoked: false, status: 1, productPurchasedAt: NOW - 1000 };
  // claim-start recorded the purchase with no account yet (src/lib/claim.ts then calls /api/ios/signup, signs in and publishes).
  const unclaimed = { original_transaction_id: OTID, product_id: PRODUCT, environment: 'Production', site_slug: null, user_id: null, expires_at: EXPIRES, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null, claim_expires_at: '2027-01-01T00:00:00.000Z' };
  const siteData = { shopName: 'Fresh Cuts', area: 'Brooklyn', phone: '555-0100', hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' }, about: { heading: 'A', description: ['d'], imageUrl: '' }, services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: '' }], gallery: [], craftImages: [], staff: [], contact: { address: '1 Main St', email: 'a@b.co' } } as any;

  for (const guard of ['alert', '1']) {
    it(`ONE_SITE_GUARD=${guard}: sign-up answers { ok, email }, the new (marked) account links the Apple purchase and publishes; it still cannot claim another site by email`, async () => {
      quiet();
      proofOn();
      vi.stubEnv('ONE_SITE_GUARD', guard);
      // /api/ios/signup with the Supabase admin call replaced by an in-memory auth table that keeps what liveSignupDeps sends.
      const auth = new Map<string, any>();
      const signupDeps: SignupDeps = {
        verify: async () => TX,
        getPurchase: async () => null,
        allow: async () => true,
        allowForPurchase: async () => true,
        now: () => NOW,
        createUser: async ({ email }) => {
          auth.set('new-jwt', { id: A, email, email_confirmed_at: new Date(NOW).toISOString(), app_metadata: { provider: 'email', providers: ['email'], ...UNPROVEN_EMAIL_APP_METADATA }, identities: [{ provider: 'email', identity_data: { email } }] });
          return { exists: false, userId: A };
        },
      };
      const signed = await runSignup({ transactionId: '2000000555', name: 'Jo', email: EMAIL, phone: '555-010-0100', password: 'pw123456' }, 'ip', signupDeps);
      expect(signed).toEqual({ status: 200, body: { ok: true, email: EMAIL } });
      expect(emailProvenOf(auth.get('new-jwt'))).toBe(false);

      // /api/ios/publish with that account's Bearer: the purchase is linked to it and the site goes live.
      const db = fakePurchasesDb([{ ...unclaimed }]);
      const sites = fakeSites();
      const deps: PublishDeps = {
        verify: vi.fn(async () => TX), repo: supabasePurchases(db.client), isTaken: vi.fn(async () => false), writePending: vi.fn(async () => {}),
        publish: vi.fn(async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.vercel.app`, alreadyLive: false }) as any),
        readPending: vi.fn(async () => null), userOf: vi.fn(async (t: string) => (auth.has(t) ? { id: auth.get(t).id } : null)),
        now: () => NOW, sites: sites.deps, webPublishInProgress: async () => false,
      };
      const r = await runIosPublish({ transactionId: '2000000555', siteData } as any, deps, { authorization: 'Bearer new-jwt' });
      expect(r.status).toBe(200);
      expect(db.row(OTID)).toMatchObject({ user_id: A, site_slug: 'fresh-cuts' });
      expect(deps.publish).toHaveBeenCalled();
      expect(sites.rows).toMatchObject([{ user_id: A, slug: 'fresh-cuts', holder: 'apple' }]);

      // Only the claim of OTHER sites by email is blocked: a legacy site waiting for this email stays unclaimed.
      const owners = memStore([waiting('old-legacy-shop')]);
      const caller = { id: A, email: EMAIL, emailConfirmed: true, emailProven: emailProvenOf(auth.get('new-jwt')) };
      expect(await webOwnerDecision('old-legacy-shop', caller, owners, () => NOW)).toBe('no-owner');
      expect(owners.rows.get('old-legacy-shop')!.user_id).toBeNull();
    });
  }
});
