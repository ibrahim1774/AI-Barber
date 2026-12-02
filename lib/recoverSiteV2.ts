// H71 (2026-12-01 review): the legacy recovery routes leaked a payer's checkout to anyone who knew the email.
// POST /api/recover-site { email } used the newest paid Checkout Session of ANY app for that email: a web-app
// checkout names the ACCOUNT id (client_reference_id) and the "backup not found" 404 echoed it; then
// /api/save-pending-site planted a copy under that id (or under a funnel id such as 'custom-design-request'), the
// next recover answered with the paid session id (the needsDeploy replay), and /api/verify-stripe-session turned
// that id into the buyer's name, phone and billing address. A paid session id is also /api/deploy-site's proof
// of a first publish for its slug.
//
// RECOVER_SITE_V2=1 (off when unset; with it off every route answers as at b2692669):
//   - recover-site, email lookup: needs a Bearer token whose user has that email CONFIRMED, checked before any
//     Stripe or storage call (401 / 403 / 503 below). That is NOT proof of the mailbox today: password sign-ups
//     are confirmed at once (H78: Supabase "Confirm email" is off; see the RISK note in lib/siteOwners.ts, and
//     H27/H72 for accounts the server creates confirmed). So whoever signs up with the payer's email passes, and
//     an email lookup must be safe for that stranger: it never carries the paid session id, the unpublished
//     copy, the site id, the plan, or the payment date and amount. A paid site that was never published gets
//     NOT_PUBLISHED (the receipt id route or support finish it); a live site gets its public instance (its id a
//     UUID, never the site id), marked signedIn so the /recover page adds it to the account that asked.
//     That id is the copy's existing `sites` row id (existingSiteId) only when a server-side read shows the row
//     already belongs to the caller (user_id = the token's user), so the owner's attach updates that row; for
//     anyone else, or no such row, an id of the caller's own (callerCopyId: the same on every lookup by that
//     account for that copy, so repeat or racing attaches upsert one row, review round 1); a failed read is the
//     503 below (H71 follow-up, 2026-12-02).
//     STILL OPEN until H78 is fixed: that stranger can add a payer's LIVE site to their own account (the same
//     sites row anyone can write, H76/H114). Do not count the email gate as owner proof anywhere else.
//   - recover-site, any lookup: only site checkouts are used (metadata.app 'aibarber', subscription mode,
//     naming a real site: not a funnel id, an account id or a bucket folder). A session id lookup needs no
//     sign-in (the id is the proof) and keeps the full answer, replay included.
//     Before turning the switch on: checkouts created before the 'aibarber' tag (c1093acf, 2026-06-20) carry no
//     metadata.app, so their payers can no longer recover by email or by receipt id (owner ruling pending).
//   - save-pending-site: refuses an id that is not a site (isNotASiteId), for POST and DELETE.
//   - verify-stripe-session: answers only for metadata.app 'aibarber' sessions, with only the fields the legacy
//     return page reads.
// Always (no switch): verify-stripe-session reads only an id that looks like a Checkout Session id.
import { createHash } from 'node:crypto';
import { FUNNEL_SITE_IDS } from './checkoutGuard.js';
import { bearerOf, type DeployUser } from './deployAuth.js';
import { isReservedSlug } from './ios/reservedSlugs.js';
import { normEmail } from './siteOwners.js';
import { emailProofMissing } from './emailProof.js';

export const recoverSiteV2On = (env: Record<string, string | undefined> = process.env): boolean => env.RECOVER_SITE_V2 === '1';

/** A Stripe Checkout Session id: cs_test_ or cs_live_ and letters and digits only (nothing to traverse or inject). */
export const CHECKOUT_SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]+$/;
export const isCheckoutSessionId = (v: unknown): v is string => typeof v === 'string' && CHECKOUT_SESSION_ID.test(v);

/** The tag api/create-checkout-session.ts puts on every legacy site checkout (funnels included). */
export const SITE_CHECKOUT_APP = 'aibarber';
export const isSiteCheckoutApp = (session: any): boolean => session?.metadata?.app === SITE_CHECKOUT_APP;

/** A funnel checkout id (lib/checkoutGuard.ts), an account id (UUID) or a bucket folder: never a site's own id. */
export const isNotASiteId = (slug: string): boolean => FUNNEL_SITE_IDS.has(slug) || isReservedSlug(slug);

export interface RecoverRefusal {
  status: 401 | 403 | 409 | 503;
  body: { ok: false; code: 'sign-in-required' | 'email-mismatch' | 'email-unproven' | 'not-published' | 'temporarily-unavailable'; error: string };
}

// The /recover page (components/RecoverPage.tsx, lib/recoverPage.ts SIGN_IN_CODES) opens sign-in on the first two.
export const SIGN_IN_FIRST: RecoverRefusal = {
  status: 401,
  body: {
    ok: false,
    code: 'sign-in-required',
    error: 'To find your site by email, sign in first with the email you used at checkout, or use your Stripe receipt ID.',
  },
};
export const WRONG_EMAIL: RecoverRefusal = {
  status: 403,
  body: {
    ok: false,
    code: 'email-mismatch',
    error: 'You are signed in with a different email, or your email is not confirmed yet. Sign in with the email you used at checkout, then try again.',
  },
};
/**
 * H27 review round 1 (EMAIL_PROOF_FOR_CLAIM=1): signed in with exactly that confirmed email, but the server made the
 * account without proof of the address (lib/emailProof.ts). A sign-in cannot fix it, so its code is NOT one of the
 * page's SIGN_IN_CODES (lib/recoverPage.ts): the page shows the text as a plain error instead of opening sign-in again.
 */
export const EMAIL_UNPROVEN: RecoverRefusal = {
  status: 403,
  body: {
    ok: false,
    code: 'email-unproven',
    error: 'We cannot find a site by email for this account yet, because its email has not been checked. Use your Stripe receipt ID above, or email support@davoxa.com and we will help.',
  },
};
export const SIGN_IN_UNAVAILABLE: RecoverRefusal = {
  status: 503,
  body: { ok: false, code: 'temporarily-unavailable', error: 'We could not check your sign-in just now. Please try again in a minute.' },
};
/** Email lookup, paid but never published: the replay data (paid session id, unpublished copy) is for a receipt id lookup only. */
export const NOT_PUBLISHED: RecoverRefusal = {
  status: 409,
  body: {
    ok: false,
    code: 'not-published',
    error: 'Your site was paid for but never published. Use your Stripe receipt ID above to publish it now, or email support@davoxa.com and we will finish it for you.',
  },
};

/** Token -> user, or null for an invalid token. Throws on an outage (lib/deployAuth.ts liveDeployAuthDeps().userOf). */
export type RecoverUserOf = (token: string) => Promise<DeployUser | null>;

/**
 * May this caller look up `email`? The caller when the Bearer token's user has a confirmed email equal to it
 * (trimmed, case-insensitive); otherwise the refusal to send. Never touches Stripe or storage.
 * Not proof of the mailbox while sign-ups are confirmed at once (H78): see the header.
 */
export async function emailLookupCaller(
  authorization: unknown, email: unknown, userOf: RecoverUserOf,
): Promise<{ user: DeployUser; refusal?: undefined } | { user?: undefined; refusal: RecoverRefusal }> {
  const token = bearerOf(authorization);
  if (!token) return { refusal: SIGN_IN_FIRST };
  let user: DeployUser | null;
  try {
    user = await userOf(token);
  } catch (e: any) {
    console.error('[recover-site] sign-in check failed (refusing):', e?.message || e);
    return { refusal: SIGN_IN_UNAVAILABLE };
  }
  if (!user) return { refusal: SIGN_IN_FIRST };
  const want = normEmail(email);
  if (!want || user.emailConfirmed !== true || normEmail(user.email) !== want) return { refusal: WRONG_EMAIL };
  // H27: with EMAIL_PROOF_FOR_CLAIM=1 an account the server created without proof of the address is refused too,
  // with its own answer (review round 1: WRONG_EMAIL would send it back to the same sign-in, in a loop).
  if (emailProofMissing(user)) return { refusal: EMAIL_UNPROVEN };
  return { user };
}

/** emailLookupCaller's refusal, or null when the caller may look up `email`. */
export async function emailLookupRefusal(authorization: unknown, email: unknown, userOf: RecoverUserOf): Promise<RecoverRefusal | null> {
  return (await emailLookupCaller(authorization, email, userOf)).refusal ?? null;
}

/** The user_id of the `sites` row with this id, or null when there is none. Throws on an outage. */
export type RecoverSiteRowOwner = (siteRowId: string) => Promise<string | null>;

/**
 * The instance id an email lookup gives a caller who does not own the copy's `sites` row (existingSiteId), or
 * when that row does not exist yet (H71 follow-up, review round 1). A UUID derived from the caller's user id and
 * that row id (SHA-256, version 5 style bits), so every lookup by one account for one copy gets the same id: the
 * post-sign-up attach racing the dashboard self-heal, or the /recover page run twice, upsert one row instead of
 * one per lookup (the client upserts on id alone). Another account gets another id, and nothing in it gives
 * existingSiteId back. Not keyed: existingSiteId is a random UUID the caller is never shown.
 * OWNER DECISION (recorded, not solved): when the row does not exist yet, the owner gets this id, not
 * existingSiteId. If the phone that holds the local draft later writes existingSiteId itself, the account has two
 * rows for one site. Returning existingSiteId whenever no row exists would avoid that, but would let anyone who
 * shows the email (weak proof, H78) take that id first.
 */
export function callerCopyId(callerId: string, existingSiteId: string): string {
  const h = createHash('sha256').update(`recover-site/instance-id\0${callerId}\0${existingSiteId.toLowerCase()}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
