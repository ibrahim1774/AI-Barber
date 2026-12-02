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
// NOT confirmed for a claim by email until the address is proven. Proof the server can see on the account record:
//   - a Google identity linked to the account whose own email is the account email (Google sign-in with that
//     address; Supabase links it to the existing account), or
//   - app_metadata.email_proven === true (set later by the owner after checking by hand).
// A password reset or an email code sign-in leaves nothing on the account record the server reads here, so it does
// not count. Accounts without the mark (every account made before this, every web sign-up) are unchanged.
// Nothing about the account itself is refused: sign-in, the Apple purchase link and publishing work as before.

/** The app_metadata the server writes on every account it creates without proof of the address. */
export const UNPROVEN_EMAIL_APP_METADATA = Object.freeze({ email_proven: false as const });

export const emailProofForClaimOn = (env: Record<string, string | undefined> = process.env): boolean => env.EMAIL_PROOF_FOR_CLAIM === '1';

const lc = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().toLowerCase() : null);

/** The parts of a Supabase auth user this reads (getUser / admin listUsers). */
export interface AuthUserForProof {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  identities?: Array<{ provider?: string | null; identity_data?: Record<string, unknown> | null } | null> | null;
}

/**
 * Has this account proven its email? True for every account without the mark (no change). For a marked account:
 * true only when app_metadata.email_proven was set to true later, or a linked Google identity carries exactly the
 * account email (and Google did not say it is unverified).
 */
export function emailProvenOf(u: AuthUserForProof | null | undefined): boolean {
  if (!u || u.app_metadata?.email_proven !== false) return true;
  const want = lc(u.email);
  if (!want) return false;
  return (u.identities ?? []).some((i) =>
    !!i && i.provider === 'google' && lc(i.identity_data?.email) === want && i.identity_data?.email_verified !== false);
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

/** The switch is on and this confirmed account has not proven its email (the refusal callers word on their own). */
export const emailProofMissing = (
  u: { emailConfirmed?: boolean; emailProven?: boolean } | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean => !!u && u.emailConfirmed === true && !emailCountsForClaim(u, env);
