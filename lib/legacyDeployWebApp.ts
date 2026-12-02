// H19 / H73 / H77: the old /api/deploy-site refuses sites made by the new web app (switch
// LEGACY_DEPLOY_REFUSE_WEB_APP, read as === '1' at each request, default off).
//
// A web-app site publishes through /api/web-app/publish, which checks the plan and renders the copy
// on the server. The old route checks neither: the site's owner (an owner row from
// lib/webApp/publishFlow.ts) could put any HTML live with no plan, even after a lapse takedown or a
// take offline, and the lapse sweep (lib/webApp/lapse.ts) does not take it down again (its takedown
// pass only picks rows that are not taken down yet).
// Switch on, lib/deployAuth.ts answers 403 'web-app-site' for such a slug, to everyone but the admin:
//   - the slug itself, for a signed-in caller or one that sends a checkout session (before the
//     checkout branch, so a legacy checkout paid with the owner's email does not let it in either);
//   - the old address of a rename (the editor's deployedUrl hint), so a new address cannot be
//     started from a web-app site.
// The admin and app (iOS) slugs are not affected and never read anything new. A signed-out caller
// with no checkout session still gets 401 and reads nothing new. A failed read answers 503.
// Legacy sites (no web_app_sites row; an owner row with a real cs_ session, from the backfill or
// set by the admin) are not web-app sites, so their answers do not change.
import { withTimeout } from './ios/timeout.js';
import type { SiteOwnerStore } from './siteOwners.js';

export const legacyDeployRefuseWebAppOn = (): boolean => process.env.LEGACY_DEPLOY_REFUSE_WEB_APP === '1';

export const WEB_APP_SITE = 'web-app-site';

/** lib/webApp/publishFlow.ts tags the owner row of every site it binds with this (and a rename copies it, lib/legacyDeployOwner.ts). */
const WEB_APP_OWNER_TAG = 'webapp:';

export interface WebAppSlugDeps {
  /** Does web_app_sites have a row for this slug (any environment, published or not, taken down or removed)? Throws on an outage. Absent: not read. */
  webAppSite?(slug: string): Promise<boolean>;
  /** The owner list (013). Absent: not read. */
  siteOwners?: SiteOwnerStore;
}

/**
 * Is this slug a site made by the new web app: a web_app_sites row, or a site_owners row tagged
 * 'webapp:' (claimed or not)? Reads both at once. Throws on a failed read (the caller answers 503).
 */
export async function isWebAppSlug(slug: string, deps: WebAppSlugDeps, ms: number): Promise<boolean> {
  const [row, owner] = await withTimeout(
    Promise.all([
      deps.webAppSite ? deps.webAppSite(slug) : Promise.resolve(false),
      deps.siteOwners ? deps.siteOwners.get(slug) : Promise.resolve(null),
    ]),
    ms,
    'web app site lookup',
  );
  return row === true || !!owner?.checkout_session_id?.startsWith(WEB_APP_OWNER_TAG);
}
