// The legacy /recover page (components/RecoverPage.tsx): what it does with an answer from POST /api/recover-site.
// Client-safe on purpose: no server imports (lib/recoverSiteV2.ts pulls in lib/deployAuth.ts).
//
// H71 review round 1. With RECOVER_SITE_V2=1 an email lookup needs a signed-in account with that confirmed
// email: the server answers 401 'sign-in-required' or 403 'email-mismatch', and the page then opens sign-in
// with the email filled and looks again once signed in. A found site in such an answer carries signedIn: true,
// and the page adds it to that account straight away instead of opening a sign-up form for an account that
// exists. A paid site that was never published gets 409 'not-published' (shown as is). With the switch off the
// server sends none of these, so the page acts as before.

/** The intro under the page title. True with the switch on and off. */
export const RECOVER_INTRO =
  'If your card was charged but you saw "Publishing Failed," your site is still live. Enter the email you used at checkout to find your site.';

/** Refusal codes a sign-in can fix (lib/recoverSiteV2.ts SIGN_IN_FIRST and WRONG_EMAIL). */
export const SIGN_IN_CODES: readonly string[] = ['sign-in-required', 'email-mismatch'];

export type RecoverAnswer =
  /** Show `error`, then open sign-in with the email filled. */
  | { kind: 'sign-in'; error: string }
  | { kind: 'error'; error: string }
  /** Paid, never built: replay the post-Stripe deploy with these (session id lookups only, with V2 on). */
  | { kind: 'replay'; shop: string; pendingSite: unknown; sessionId: string; plan: string | null }
  /** Found: hand the instance to App.tsx. toAccount: add it to the signed-in account that asked (V2 only). */
  | { kind: 'found'; shop: string; url: string | null; siteInstance: unknown; customerEmail: string | null; toAccount: boolean };

export function readRecoverAnswer(httpOk: boolean, status: number, data: any, typedEmail: string | null): RecoverAnswer {
  if (!httpOk || !data?.ok) {
    const error: string = data?.error || `Recovery failed (HTTP ${status})`;
    return typeof data?.code === 'string' && SIGN_IN_CODES.includes(data.code) ? { kind: 'sign-in', error } : { kind: 'error', error };
  }
  if (data.needsDeploy && data.pendingSite && data.sessionId) {
    return {
      kind: 'replay',
      // A /custom-15 buyer who hasn't given their details yet: the stored name is the sample's placeholder.
      shop: data.pendingSite?.siteData?.awaitingDetails ? 'Your site' : (data.shopName || 'Your site'),
      pendingSite: data.pendingSite,
      sessionId: data.sessionId,
      plan: data.plan || null,
    };
  }
  return {
    kind: 'found',
    shop: data.shopName || 'Your site',
    url: data.deployedUrl || null,
    siteInstance: data.siteInstance,
    customerEmail: data.customerEmail || typedEmail || null,
    toAccount: data.signedIn === true,
  };
}
