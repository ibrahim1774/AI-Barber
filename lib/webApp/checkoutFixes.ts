// WEB_CHECKOUT_FIXES=1 (2026-12-01 bug hunt, items H5, H10 and H97). Read as === '1'; unset or anything else = off, and then every reader
// behaves exactly as before. One switch for the three web checkout fixes:
//  H5  api/web-app/checkout.ts: the Checkout idempotency key names the customer mode, so a retry after a declined first purchase is not
//      refused as a changed-parameter replay (409 checkout_in_progress).
//  H10 api/web-app/checkout.ts: only the saved draft's own 400 is answered invalid_draft; any other Stripe 400 is 502 checkout_failed and
//      logged. A stored Stripe customer deleted in Stripe is forgotten and the request runs once more by email.
export const webCheckoutFixesOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_CHECKOUT_FIXES === '1';
