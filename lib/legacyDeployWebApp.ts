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
// Legacy sites are not web-app sites, so their answers do not change: a slug with no web_app_sites
// row and no 'webapp:' owner row (an owner row from a cs_ checkout, the backfill or the admin, or none).
// An owner row with a real Stripe checkout session (cs_test_/cs_live_: the old checkout's webhook or
// the backfill) also wins over a bare web_app_sites row. The web publish binds web_app_sites before
// it writes its 'webapp:' owner row and can stop in between (owner-email-missing, a crash); a legacy
// buyer of that slug then gets the cs_ row, and the web publish refuses that slug for good (409
// slug-owned), so it is a legacy site. No writer ever puts a cs_ id over a 'webapp:' row (only the
// admin's set-web-owner replaces a row, with no session), so a web-app owner cannot use this. A row
// with no session (the admin) does not win: the admin can move a web-app site to a new owner that way.
import { withTimeout } from './ios/timeout.js';
import type { SiteOwnerStore } from './siteOwners.js';

export const legacyDeployRefuseWebAppOn = (): boolean => process.env.LEGACY_DEPLOY_REFUSE_WEB_APP === '1';

export const WEB_APP_SITE = 'web-app-site';

/** lib/webApp/publishFlow.ts tags the owner row of every site it binds with this (and a rename copies it, lib/legacyDeployOwner.ts). */
const WEB_APP_OWNER_TAG = 'webapp:';
/** A real Stripe checkout session id, as the old checkout's webhook and the backfill write it (lib/siteOwners.ts, lib/siteOwnersBackfill.ts). */
const LEGACY_CHECKOUT_SESSION = /^cs_(test|live)_/;

export interface WebAppSlugDeps {
  /** Does web_app_sites have a row for this slug (any environment, published or not, taken down or removed)? Throws on an outage. Absent: not read. */
  webAppSite?(slug: string): Promise<boolean>;
  /** The owner list (013). Absent: not read. */
  siteOwners?: SiteOwnerStore;
}

/**
 * Is this slug a site made by the new web app: a site_owners row tagged 'webapp:' (claimed or not),
 * or a web_app_sites row unless the owner row holds a real Stripe checkout session (a legacy buyer's)?
 * Reads both at once. Throws on a failed or hung read (the caller answers 503).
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
  const session = owner?.checkout_session_id ?? '';
  if (session.startsWith(WEB_APP_OWNER_TAG)) return true;
  if (LEGACY_CHECKOUT_SESSION.test(session)) return false;
  return row === true;
}
