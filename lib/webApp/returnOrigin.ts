// WEB_RETURN_ORIGIN=1 (2026-12-01 bug hunt, item H129). Read as === '1'; unset or anything else = off, and then every reader
// behaves exactly as before (Stripe always returns to APP_ORIGIN(), the WEB_APP_ORIGIN setting).
//
// The web app is served on more than one host (www.primebarber.org/app and www.aibarber.org/app, plus the staging host). The browser's
// sign-in lives on the host it signed in on, so a Checkout or billing portal page that returns to the OTHER host lands the customer
// signed out right after paying. With the switch on, the plan Checkout (api/web-app/checkout.ts success/cancel addresses) and the
// billing portal (api/web-app/portal.ts return address) go back to the request's own Origin when it is one of the web-app origins the
// endpoints already accept for CORS (webAppOriginAllowed); any other or missing Origin keeps APP_ORIGIN().
import { APP_ORIGIN, webAppOriginAllowed } from './webAppServer.js';

export const webReturnOriginOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_RETURN_ORIGIN === '1';

/** The origin Stripe should send this caller back to (no trailing slash). Off: always APP_ORIGIN(). */
export function returnOriginFor(req: any, env: Record<string, string | undefined> = process.env): string {
  const fixed = APP_ORIGIN();
  if (!webReturnOriginOn(env)) return fixed;
  const raw = req?.headers?.origin;
  const origin = Array.isArray(raw) ? raw[0] : raw;
  return typeof origin === 'string' && webAppOriginAllowed(origin) ? origin : fixed;
}
