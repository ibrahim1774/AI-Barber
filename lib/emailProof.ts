// H27 / H72 (2026-12-01 review): accounts the server creates itself are confirmed without proof of the address.
// /api/ios/signup (pay-then-sign-up) and /api/client-site-onboard (and scripts/onboard-client-site.mjs for a new
// login) call the Supabase admin createUser with email_confirm: true, so email_confirmed_at is set although nobody
// showed they can read that mailbox. Other rules
// treat a confirmed email as proof of ownership (a site_owners row waiting for its checkout email, the admin's
// set-web-owner and grant-free by email, the backfill, the /recover email lookup). So whoever registers an address
// through those routes could claim what belongs to that address.
//
// The mark (always, additive): those createUser calls also write app_metadata.email_proven = false. app_metadata is
// server-only (a user cannot change it), and nothing reads it unless the switch below is on.
//
// EMAIL_PROOF_FOR_CLAIM=1 (off when unset; with it off every rule answers as at b2692669): a marked account counts as
// NOT confirmed for a claim by email until the address is proven. The only proof is app_metadata.email_proven === true,
// set by hand by the owner after checking (docs/one-account-app-contract.md section 2c). Review round 1: proof must also
// take the account away from whoever made it, because the account is shared by everyone who can sign in to it, and
// none of the barber's own steps does that in a way the server can see. A Google sign-in with that address either joins
// this same account, where the maker keeps the password, or is another account and says nothing about this one; a
// sign-in by email code or link (the reset link too) shows only in that one session's token (its amr sign-in method)
// and leaves the maker's password working; the server never sees a reset complete.
// Accounts without the mark (every account made before this, every web sign-up) are unchanged.
// Nothing about the account itself is refused: sign-in, the Apple purchase link and publishing work as before, and,
// with RECOVER_SITE_V2=1 also on, a new site the account pays for at a web checkout is still its own (lib/siteOwners.ts
// recordCheckoutOwner, checkoutSessionProvesPayer below).

/** The app_metadata the server writes on every account it creates without proof of the address. */
export const UNPROVEN_EMAIL_APP_METADATA = Object.freeze({ email_proven: false as const });

export const emailProofForClaimOn = (env: Record<string, string | undefined> = process.env): boolean => env.EMAIL_PROOF_FOR_CLAIM === '1';

/**
 * H27 review round 2: does holding a paid Checkout Session id show that the holder paid it? Only with RECOVER_SITE_V2=1.
 * With it off, POST /api/recover-site { email } answers anyone who knows the checkout email with the session id of a
 * paid site that is not live yet (the needsDeploy replay), so an unproven account that registered that address could
 * present it. Exactly lib/recoverSiteV2.ts recoverSiteV2On (a test pins the two together); read here so that
 * lib/siteOwners.ts does not import lib/recoverSiteV2.ts, which imports lib/siteOwners.ts.
 */
export const checkoutSessionProvesPayer = (env: Record<string, string | undefined> = process.env): boolean => env.RECOVER_SITE_V2 === '1';

/** A Supabase auth user (getUser / admin listUsers); only app_metadata is read. */
export interface AuthUserForProof {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
}

/**
 * Has this account proven its email? True for every account without the mark (no change). A marked account is
 * proven only once app_metadata.email_proven is set to true (by hand, after checking). Linked identities such as
 * Google are not read: they never take the account away from whoever made it (header).
 */
export function emailProvenOf(u: AuthUserForProof | null | undefined): boolean {
  return !u || u.app_metadata?.email_proven !== false;
}

/**
 * May this account's email be used as proof of ownership (claim by email)? Exactly `emailConfirmed === true` with the
 * switch off; with EMAIL_PROOF_FOR_CLAIM=1 a marked account that has not proven its email is refused too.
 */
export function emailCountsForClaim(
  u: { emailConfirmed?: boolean; emailProven?: boolean } | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!u || u.emailConfirmed !== true) return false;
  return !(emailProofForClaimOn(env) && u.emailProven === false);
}

// H78 (2026-12-01 review): the mark above covers only accounts the server makes. Every password sign-up made by the
// clients (supabase.auth.signUp, web and app) is confirmed at once with no email sent while Supabase "Confirm email" is
// off, carries no mark, and so still counts as proof under EMAIL_PROOF_FOR_CLAIM: whoever registers a waiting checkout
// email (or a deleted owner's email, which the 013 trigger keeps claimable) claims that site on their first sign-in.
//
// CLAIM_NEEDS_EMAIL_PROOF=1 (off when unset; independent of EMAIL_PROOF_FOR_CLAIM): a site_owners row waiting for an
// email is claimed by a sign-in (lib/siteOwners.ts canClaim) only when the account carries the owner's hand proof,
// app_metadata.email_proven === true (contract section 2c). Every other rule that reads a confirmed email (the admin's
// set-web-owner and grant-free, the backfill, the /recover email lookup) is unchanged. Review round 2: a waiting row
// has one remedy, the hand-proof steps of contract section 2c for the account whose email it waits for, after which
// that account claims the row itself. The checkout email equals that account's email by construction, so it is no
// check of who paid; set-web-owner makes any confirmed account the owner at once, so it is only for an account that
// already has the hand proof or a payer checked by something other than the email, never on the email match alone.
// Review round 1: the backfill's rows are unchanged, but its plan lists
// each owner row that goes to an account without hand proof (lib/siteOwnersBackfill.ts needsPayerCheck), and a
// checkout the switch alone refuses is logged (lib/checkoutGuard.ts; review round 3: not mailed, and a rename the switch
// alone refuses sends no H76 owner alert, lib/legacyDeployOwner.ts). The signed-in buyer's own first checkout deploy is ownership by payment,
// not a claim by email, only with RECOVER_SITE_V2=1: then it also takes the row that same checkout's webhook wrote first
// (lib/siteOwners.ts recordCheckoutOwner). Review round 2: with RECOVER_SITE_V2 off the session id is no proof of
// payment, so that deploy makes the buyer the owner only with the hand proof (a webhook-first row is then claimed at the
// account's next call); otherwise the email waits.
// Off: nothing reads the field and every answer is as before.

export const claimNeedsEmailProofOn = (env: Record<string, string | undefined> = process.env): boolean => env.CLAIM_NEEDS_EMAIL_PROOF === '1';

/** The owner's hand proof of the address: app_metadata.email_proven === true (set by hand, contract section 2c). */
export function emailHandProvenOf(u: AuthUserForProof | null | undefined): boolean {
  return u?.app_metadata?.email_proven === true;
}

/** The switch is on and this confirmed account has not proven its email (the refusal callers word on their own). */
export const emailProofMissing = (
  u: { emailConfirmed?: boolean; emailProven?: boolean } | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean => !!u && u.emailConfirmed === true && !emailCountsForClaim(u, env);
