// /api/deploy-site: deploy to the target lib/deployAuth.ts authorised, and keep an app
// site's stored copy in step.
//
// The caller (api/deploy-site.ts) authorises first (lib/deployAuth.ts): the target slug and
// the iOS row (if any) come from there, never from the body. This module only:
// - refuses an app site that is taken down (its offline page is live; not a Sandbox row the
//   sweep only gate-closed) or revoked (402). Expiry is Apple's call (billing grace), made by
//   the sweep, not here;
// - deploys the HTML to the authorised target;
// - when the caller is the app site's verified owner and sent siteData, refreshes the
//   pending file in the iOS shape, so a later restore (sweep) or site lookup (app) brings
//   back these web edits. The admin's deploys never write the stored copy (admin content
//   edits go through /api/admin/sites, which keeps history and the version guard).
import type { WebsiteData } from '../../types.js';
import { deployRenderedSite, type DeployRenderedSiteInput, type DeployRenderedSiteResult } from '../deploySite.js';
import {
  adminVersionOf, casPending, readPendingSite, readPendingVersioned, slugify, versionOf, writePendingSite,
  type PendingSite, type VersionedPending,
} from '../publishSite.js';
import { buildImageUrlMap, toPendingSiteData } from './pendingData.js';
import { inheritSeoGuides } from '../render/guidePages.js';
import { stripLapsedLinks } from './tiers.js';
import type { PurchaseRow } from './purchases.js';
import type { DeployActor } from '../deployAuth.js';
import { findShopForSite, liveSiteBaseDeps, refreshSiteBase, type SiteBaseDeps, type SiteShop } from '../siteSubpages.js';

export { vercelAppLabel } from '../deployAuth.js';

export interface WebDeployDeps {
  deploy(input: DeployRenderedSiteInput): Promise<DeployRenderedSiteResult>;
  /** With `ifGeneration`: compare-and-set (a 412 PendingConflictError when the copy changed since that read). */
  writePending(slug: string, p: PendingSite, opts?: { ifGeneration?: number | null }): Promise<void>;
  /** The stored copy, so its version is carried forward (admin-edit sync). Absent: version restarts. */
  readPending?(slug: string): Promise<PendingSite | null>;
  /** The stored copy with its generation (compare-and-set). Absent: unconditional write. */
  readPendingVersioned?(slug: string): Promise<VersionedPending>;
  /**
   * Web sites: stamp the live URL on the stored (pre-checkout) copy. The stamp is server-owned
   * (api/save-pending-site drops it and refuses a stamped copy), and it is what tells the
   * webhook and the publish sweeper the site is live.
   * - A stamped copy gets the new URL.
   * - An unstamped or missing copy is replaced by `fresh` (stamped) when given: the paid
   *   checkout's own content, so a copy anyone could write never survives the first deploy.
   * - Otherwise an unstamped copy is stamped as it is, and a missing one stays missing.
   */
  stampWebPending?(slug: string, deployedUrl: string, fresh?: PendingSite): Promise<void>;
  now(): number;
  /**
   * The sweep deploys offline pages for Sandbox purchases too (env IOS_TAKEDOWN_SANDBOX=1).
   * Without it, a Sandbox row's taken_down_at only closes the Bookings/Store gates and its
   * site stays up, so it must not block a web deploy. Default false.
   */
  takedownSandbox?: boolean;
  /**
   * The shop behind an app site's slug (lib/siteSubpages.ts): its deploys carry the /book and
   * /shop rewrites. Only ever asked for an app site (a bound iOS row); a web site never gets
   * them. Absent: no rewrites.
   */
  findShop?(siteSlug: string): Promise<SiteShop | null>;
  /** Stores the shop's public base URL and look after the deploy. Absent: not stored. */
  siteBase?: SiteBaseDeps;
}

/** What lib/deployAuth.ts authorised. */
export interface AuthorisedTarget {
  /** Slug to deploy to. */
  target: string;
  /** The iOS purchase bound to `target`, or null for a web site. */
  row: PurchaseRow | null;
  actor: DeployActor;
}

// Flat, not a discriminated union: this repo compiles with strictNullChecks off,
// where TS won't narrow on a boolean discriminant (see PublishOutcome).
export interface GatedDeployResult {
  blocked: boolean;
  /** Set when !blocked. */
  result?: DeployRenderedSiteResult;
}

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The shape checks publishFlow applies, so a stored pending file always renders. */
function renderable(sd: unknown): sd is WebsiteData {
  if (!isObj(sd)) return false;
  if (typeof sd.shopName !== 'string' || !sd.shopName.trim()) return false;
  if (!isObj(sd.hero) || !isObj(sd.about)) return false;
  if (!Array.isArray(sd.gallery) || !Array.isArray(sd.services)) return false;
  if (sd.craftImages != null && !Array.isArray(sd.craftImages)) return false;
  if (sd.staff != null && !Array.isArray(sd.staff)) return false;
  return true;
}

export async function gatedWebDeploy(
  input: Pick<DeployRenderedSiteInput, 'html' | 'css' | 'imageUrls'> & { siteData?: unknown; existingSiteId?: unknown },
  auth: AuthorisedTarget,
  deps: WebDeployDeps,
): Promise<GatedDeployResult> {
  const { siteData, existingSiteId, ...deployInput } = input;
  // Exactly the slug lib/deployAuth.ts authorised; never re-derived here.
  const slug = auth.target;
  if (!slug || slugify(slug) !== slug) throw new Error(`non-canonical deploy target: ${String(slug).slice(0, 80)}`);
  const row = auth.row;

  // A Sandbox row the sweep only gate-closed (no offline page) still has its site up: edits go
  // ahead, and taken_down_at stays as it is (the gates stay closed until Apple says active).
  const siteOffline = row?.taken_down_at != null && !(row.environment === 'Sandbox' && deps.takedownSandbox !== true);
  if (row && (siteOffline || row.revoked_at != null)) {
    console.warn(`[Deploy Site] ${slug}: iOS site taken down or revoked (${row.original_transaction_id}); refusing deploy`);
    return { blocked: true };
  }

  // Never `images` (raw uploads to {siteId}/{filename} in GCS): no browser path sends them, and
  // they would let a deploy write anywhere under the bucket.
  // Site subpages, for an app site with a shop only. A lookup error fails closed (nothing is
  // deployed): the browser's HTML may carry /book and /shop, which need the rewrites.
  const shop = row && deps.findShop ? await deps.findShop(slug) : null;
  const result = await deps.deploy({
    html: deployInput.html, css: deployInput.css, imageUrls: deployInput.imageUrls, siteId: slug,
    ...(shop ? { subpages: { mode: 'full' as const, shopSlug: shop.slug } } : {}),
  });
  if (shop && deps.siteBase) {
    // Best effort: the site is live. The look comes from the data the browser rendered.
    await refreshSiteBase({
      shopId: shop.id,
      projectName: result.projectName || slug,
      // No (usable) site data: only the base is refreshed; the stored look stays.
      siteData: renderable(siteData) ? siteData : null,
      imageUrlMap: isObj(deployInput.imageUrls) ? deployInput.imageUrls : {},
    }, deps.siteBase).catch((e: any) => console.warn(`[Deploy Site] ${slug}: deployed, but storing the shop's site URL failed:`, e?.message || e));
  }

  if (!row && deps.stampWebPending) {
    // Best effort: the site is already live. Only the paid checkout's deploy may supply the
    // copy's content (the same pendingSite shape the browser stored before checkout).
    // Two callers send a checkout proof, in two shapes: the Stripe return sends the stored
    // pending shape ('uploaded' markers + imageUrls as the map); the editor sends real URLs
    // inline. Merging both maps, then the preparePendingSite transform, gives the pending
    // shape from either.
    let fresh: PendingSite | undefined;
    if (auth.actor === 'checkout' && renderable(siteData)) {
      const sent = isObj(deployInput.imageUrls) ? deployInput.imageUrls : {};
      const imageUrlMap: Record<string, string> = { ...buildImageUrlMap(siteData) };
      // `logo` only ever comes from siteData.logo (checked where sites are saved), never from the browser's extra map.
      for (const [k, v] of Object.entries(sent)) if (k !== 'logo' && typeof v === 'string' && /^https?:\/\//.test(v)) imageUrlMap[k] = v;
      fresh = {
        siteId: slug,
        // A client never switches the guide SEO stamp on or off: a fresh checkout copy carries none (only an owner publish stamps).
        siteData: inheritSeoGuides(toPendingSiteData(siteData, imageUrlMap), null),
        imageUrlMap,
        existingSiteId: typeof existingSiteId === 'string' && existingSiteId ? existingSiteId.slice(0, 100) : null,
        timestamp: deps.now(),
      };
    }
    try {
      await deps.stampWebPending(slug, result.deploymentUrl, fresh);
    } catch (e: any) {
      console.warn(`[Deploy Site] ${slug}: deployed, but stamping the stored copy failed:`, e?.message || e);
    }
  }

  // Only the Apple-bound owner's web edit is the owner's copy. The admin's deploys never write it.
  if (row && auth.actor === 'app-owner' && siteData !== undefined) {
    // Best effort: the site is already live, and failing the request now would
    // show "Publishing Failed" for a site that deployed.
    try {
      if (!renderable(siteData)) throw new Error('siteData has an unexpected shape');
      const imageUrlMap = buildImageUrlMap(siteData);
      // The previous copy carries the version; if it can't be read, a refresh would restart the
      // version and could repeat a number the history already holds. Skip the refresh (the
      // stored copy stays as it was; the next app publish or admin edit brings it up to date).
      // Compare-and-set (e2e I1): a write landing meanwhile is built on, never overwritten.
      const readPending = deps.readPending;
      if (!readPending) {
        await deps.writePending(slug, ownerCopy(null));
      } else {
        try {
          const r = await casPending(slug, { readPending, writePending: deps.writePending, readPendingVersioned: deps.readPendingVersioned },
            (previous) => ({ write: ownerCopy(previous) }));
          if (r.exhausted) console.warn(`[Deploy Site] ${slug}: deployed, but the stored copy kept changing; not refreshed`);
        } catch (e: any) {
          console.warn(`[Deploy Site] ${slug}: deployed, but reading or writing the pending file failed; not refreshing it:`, e?.message || e);
          return { blocked: false, result };
        }
      }
      function ownerCopy(previous: PendingSite | null): PendingSite {
        const adminVersion = adminVersionOf(previous);
        return {
          siteId: slug,
          existingSiteId: null,
          // Same Book/Shop link strip as the app publish (Phase 4 tiers), by the stored product.
          // The browser HTML just deployed is left as sent; the gates stay authoritative, and
          // every later restore or republish renders from this stripped copy.
          // The guide SEO stamp is the stored one: the browser's is ignored (only an owner publish stamps or unstamps; no environment is read here).
          siteData: inheritSeoGuides(stripLapsedLinks(toPendingSiteData(siteData as WebsiteData, imageUrlMap), row!.product_id), previous?.siteData),
          imageUrlMap,
          timestamp: deps.now(),
          deployedUrl: result.deploymentUrl,
          // A web edit is the owner's: same version bump as an app publish (lib/ios/publishFlow.ts).
          version: versionOf(previous) + 1,
          editedBy: 'owner',
          editedAt: new Date(deps.now()).toISOString(),
          ...(adminVersion ? { adminVersion } : {}),
        };
      }
    } catch (e: any) {
      console.error(`[Deploy Site] ${slug}: deployed, but refreshing the iOS pending file failed:`, e?.message || e);
    }
  }

  return { blocked: false, result };
}

export function liveWebDeployDeps(): WebDeployDeps {
  return {
    deploy: deployRenderedSite,
    writePending: writePendingSite,
    readPending: readPendingSite,
    readPendingVersioned,
    async stampWebPending(slug, deployedUrl, fresh) {
      // Compare-and-set (e2e I1): never overwrites a copy written since the read.
      const r = await casPending(slug, { readPending: readPendingSite, writePending: writePendingSite, readPendingVersioned }, (p) => {
        if (p?.deployedUrl) return p.deployedUrl !== deployedUrl ? { write: { ...p, deployedUrl } } : { stop: undefined };
        if (fresh) return { write: { ...fresh, deployedUrl } };
        if (p) return { write: { ...p, deployedUrl } };
        return { stop: undefined };
      });
      if (r.exhausted) throw new Error('the stored copy kept changing; not stamped');
    },
    now: () => Date.now(),
    takedownSandbox: process.env.IOS_TAKEDOWN_SANDBOX === '1',
    findShop: findShopForSite,
    siteBase: liveSiteBaseDeps,
  };
}
