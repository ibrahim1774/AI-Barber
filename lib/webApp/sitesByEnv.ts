// H125, WEB_SITES_BY_ENV=1 (exactly `1`, default off): one Supabase project serves staging (Stripe test key) and production (live key), and
// web_app_sites holds both environments' rows. With the switch on, a web take offline, the native take offline's facts (otherSiteLive,
// webSlugsOf), the removal stamps and the Bookings/Store gate's site lookup only read or write rows of THIS deployment's Stripe mode
// (a Free account's subscription id 'free:<uid>' is the same in both modes, so a lookup by subscription id alone hits both rows).
// Switch off: nothing here reads the key or changes a query.
import { keyMode } from './stripeCore.js';

export const webSitesByEnvOn = (): boolean => process.env.WEB_SITES_BY_ENV === '1';

/** Switch on: this deployment's Stripe mode. THROWS when the key is missing or unrecognised (fail closed: nothing is done). Switch off: null. */
export function webSitesEnv(): 'live' | 'test' | null {
  if (!webSitesByEnvOn()) return null;
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!mode) throw new Error('web billing mode missing');
  return mode;
}

/** `&environment=eq.<mode>` for a web_app_sites query with the switch on, '' with it off. Throws as webSitesEnv does. */
export function webSitesEnvFilter(): string {
  const mode = webSitesEnv();
  return mode ? `&environment=eq.${mode}` : '';
}

/**
 * For a read made on behalf of an APPLE action (an Apple take offline's `otherSiteLive`): the filter when the key tells the mode, else ''
 * (no filter, as before). Never throws, so an Apple-only caller never fails because of the web billing key.
 */
export function webSitesEnvFilterOrNone(): string {
  if (!webSitesByEnvOn()) return '';
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  return mode ? `&environment=eq.${mode}` : '';
}

/** A RemovableSite's environment ('Production' | 'Sandbox', as listSites maps it) as the web_app_sites value. */
export const webEnvOfSite = (environment: unknown): 'live' | 'test' => (environment === 'Production' ? 'live' : 'test');
