// WEB_EMBEDDED_CHECKOUT=1 (embedded plan checkout). Read as === '1'; unset or anything else = off, and then api/web-app/checkout.ts
// behaves exactly as before (a hosted Stripe Checkout session, answer { url }).
//
// With the switch on AND a request body of `embedded: true` AND a usable publishable key, the plan Checkout session is created with
// ui_mode=embedded and the answer is { clientSecret, publishableKey } for Stripe.js to mount inside the app. The publishable key is
// STRIPE_WEBAPP_PUBLISHABLE_KEY (never VITE_STRIPE_PUBLISHABLE_KEY, which may belong to another Stripe account).
export const webEmbeddedCheckoutOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_EMBEDDED_CHECKOUT === '1';

/**
 * The publishable key to hand the browser, or null (checkout then stays hosted). Only a trimmed `pk_live_` / `pk_test_` key whose mode
 * equals the secret key's mode is used. A problem is logged naming the setting only, never a value.
 */
export function embeddedKeyFor(mode: 'live' | 'test', env: Record<string, string | undefined> = process.env): string | null {
  const pk = (env.STRIPE_WEBAPP_PUBLISHABLE_KEY ?? '').trim();
  if (!pk) { console.error('[web-app checkout] embedded checkout off for this request: STRIPE_WEBAPP_PUBLISHABLE_KEY is not set'); return null; }
  const m = /^pk_(live|test)_/.exec(pk);
  if (!m) { console.error('[web-app checkout] embedded checkout off for this request: STRIPE_WEBAPP_PUBLISHABLE_KEY is not a publishable key'); return null; }
  if (m[1] !== mode) { console.error('[web-app checkout] embedded checkout off for this request: STRIPE_WEBAPP_PUBLISHABLE_KEY mode differs from STRIPE_WEBAPP_SECRET_KEY'); return null; }
  return pk;
}
