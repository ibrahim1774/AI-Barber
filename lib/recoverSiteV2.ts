// H71 (2026-12-01 review): the legacy recovery routes leaked a payer's checkout to anyone who knew the email.
// POST /api/recover-site { email } used the newest paid Checkout Session of ANY app for that email: a web-app
// checkout names the ACCOUNT id (client_reference_id) and the "backup not found" 404 echoed it; then
// /api/save-pending-site planted a copy under that id (or under a funnel id such as 'custom-design-request'), the
// next recover answered with the paid session id (the needsDeploy replay), and /api/verify-stripe-session turned
// that id into the buyer's name, phone and billing address.
//
// RECOVER_SITE_V2=1 (off when unset; with it off every route answers as at b2692669):
//   - recover-site: an email lookup needs the signed-in account whose CONFIRMED email is that email (Bearer
//     token), checked before any Stripe or storage call, with one fixed refusal per case so the answer never
//     says whether the email has paid. Only site checkouts are ever used: metadata.app 'aibarber', subscription
//     mode, naming a real site (not a funnel id, an account id or a bucket folder). A session id lookup needs no
//     sign-in (the id is the proof) but is held to the same checkout rules.
//   - save-pending-site: refuses an id that is not a site (isNotASiteId), for POST and DELETE.
//   - verify-stripe-session: answers only for metadata.app 'aibarber' sessions, with only the fields the legacy
//     return page reads.
// Always (no switch): verify-stripe-session reads only an id that looks like a Checkout Session id.
//
// The email gate is as strong as "confirmed email" is: see the RISK note in lib/siteOwners.ts (Supabase
// "Confirm email" must be on) and H27/H72 (accounts the server creates already confirmed).
import { FUNNEL_SITE_IDS } from './checkoutGuard.js';
import { bearerOf, type DeployUser } from './deployAuth.js';
import { isReservedSlug } from './ios/reservedSlugs.js';
import { normEmail } from './siteOwners.js';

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
  status: 401 | 403 | 503;
  body: { ok: false; code: 'sign-in-required' | 'email-mismatch' | 'temporarily-unavailable'; error: string };
}

export const SIGN_IN_FIRST: RecoverRefusal = {
  status: 401,
  body: {
    ok: false,
    code: 'sign-in-required',
    error: 'To find your site by email, sign in or create an account with the email you used at checkout, then come back to this page.',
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
export const SIGN_IN_UNAVAILABLE: RecoverRefusal = {
  status: 503,
  body: { ok: false, code: 'temporarily-unavailable', error: 'We could not check your sign-in just now. Please try again in a minute.' },
};

/** Token -> user, or null for an invalid token. Throws on an outage (lib/deployAuth.ts liveDeployAuthDeps().userOf). */
export type RecoverUserOf = (token: string) => Promise<DeployUser | null>;

/**
 * May this caller look up `email`? Null when the Bearer token's user has a confirmed email equal to it
 * (trimmed, case-insensitive); otherwise the refusal to send. Never touches Stripe or storage.
 */
export async function emailLookupRefusal(authorization: unknown, email: unknown, userOf: RecoverUserOf): Promise<RecoverRefusal | null> {
  const token = bearerOf(authorization);
  if (!token) return SIGN_IN_FIRST;
  let user: DeployUser | null;
  try {
    user = await userOf(token);
  } catch (e: any) {
    console.error('[recover-site] sign-in check failed (refusing):', e?.message || e);
    return SIGN_IN_UNAVAILABLE;
  }
  if (!user) return SIGN_IN_FIRST;
  const want = normEmail(email);
  if (!want || user.emailConfirmed !== true || normEmail(user.email) !== want) return WRONG_EMAIL;
  return null;
}
