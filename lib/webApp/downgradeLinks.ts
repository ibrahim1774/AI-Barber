// WEB_DOWNGRADE_STRIP_LINKS (=== '1', default off): a web plan that no longer covers Bookings or Store (a switch to a lower plan in the
// Stripe portal, or a higher plan ending while a lower one stays) must not leave Book / Shop buttons on the live site that lead to closed
// pages. The web twin of the iOS link strip (lib/ios/notifications.ts markDowngradedLinks + lib/ios/sweep.ts pass 4).
//
// Decided from state, never from the event: the plan an owner publish would use (liveEntitlementOf: the newest entitled row, with the
// Free floor) against the stored copy of the account's ONLINE web site. Idempotent: nothing to strip = nothing happens. Order: deploy a
// stripped copy first, write the strip into the stored copy only after a good deploy, so a failed deploy leaves the links in the stored
// copy and the next check finds them again. The same rule an owner publish applies
// (lib/webApp/publishFlow.ts stripLapsedLinks), so links only ever go, never come back: they return with the owner's next publish.
import type { PendingSite, PublishOutcome } from '../publishSite.js';
import { grants, stripLapsedLinks } from '../ios/tiers.js';
import { isEntitledStatus, type EntitlementRow } from './stripeCore.js';
import { webProductId } from './entitlementGate.js';
import type { WebSiteRow } from './publishFlow.js';

export const downgradeStripOn = (): boolean => process.env.WEB_DOWNGRADE_STRIP_LINKS === '1';

export interface LinkStripDeps {
  /** The account's web site in this Stripe mode (web_app_sites, newest), or null. Throws on a lookup error. */
  siteOf(userId: string): Promise<WebSiteRow | null>;
  /** An App Store purchase holds this slug: the iOS sweep owns its links. */
  iosOwnsSlug(slug: string): Promise<boolean>;
  /** The plan an owner publish uses (newest entitled row of this mode, Free floor), or null. */
  entitlementOf(userId: string): Promise<EntitlementRow | null>;
  readPending(slug: string): Promise<PendingSite | null>;
  /** publishSite with a given copy; `transform` is applied to a newer stored copy that lands during the deploy. */
  publish(slug: string, opts: { force: true; pending: PendingSite; transform: (p: PendingSite) => PendingSite }): Promise<PublishOutcome>;
  /** Compare-and-set strip of the stored copy (lib/ios/sweep.ts makeStripPending). True when a link was removed. Throws when the copy kept changing. */
  stripStored(slug: string, productId: string): Promise<boolean>;
}

export type LinkStripResult =
  | { outcome: 'no-site' | 'not-live' | 'ios-owned' | 'not-entitled' | 'covered'; slug?: string }
  | { outcome: 'no-copy' | 'nothing-to-strip'; slug: string }
  | { outcome: 'stripped'; slug: string; links: string[]; storedStripped: boolean }
  | { outcome: 'deploy-failed'; slug: string; links: string[]; reason: string };

/** The Book / Shop links a deploy of this copy on this product would drop. */
export function linksToStrip(siteData: object, productId: string): string[] {
  const stripped = stripLapsedLinks(siteData, productId) as Record<string, unknown>;
  return (['bookingUrl', 'shopUrl'] as const).filter((k) => k in siteData && !(k in stripped));
}

/** The product id of the plan an owner publish would use, or null when not entitled. */
export async function planProductOf(userId: string, deps: Pick<LinkStripDeps, 'entitlementOf'>): Promise<string | null> {
  const ent = await deps.entitlementOf(userId);
  return ent && isEntitledStatus(ent.status) ? webProductId(ent.tier, ent.billing_interval) : null;
}

const coversBoth = (productId: string) => grants(productId, 'bookings') && grants(productId, 'store');

/**
 * Deploy `cur` without the links `productId` does not cover, then strip the stored copy (after a good deploy only).
 * `links` must be non-empty (the caller checked). Never throws for a failed stored-copy strip (logged; the deploy is what matters).
 */
async function deployStripped(slug: string, cur: PendingSite, productId: string, links: string[], deps: Pick<LinkStripDeps, 'publish' | 'stripStored'>): Promise<{ outcome: PublishOutcome; storedStripped: boolean }> {
  const strip = (p: PendingSite): PendingSite => (p.siteData ? { ...p, siteData: stripLapsedLinks(p.siteData, productId) } : p);
  const outcome = await deps.publish(slug, { force: true, pending: strip(cur), transform: strip });
  if (!outcome.ok) return { outcome, storedStripped: false };
  let storedStripped = false;
  try { storedStripped = await deps.stripStored(slug, productId); }
  catch (e: any) { console.warn(`[web-app links] ${slug}: deployed without ${links.join(',')}, but the stored copy was not stripped (${e?.message || e}); the next check deploys again`); }
  return { outcome, storedStripped };
}

/**
 * The account's online web site, redeployed without the Book / Shop links its current plan does not cover. Only a web site that is
 * published, not taken down and not removed, in this mode, and not held by an App Store purchase; only while a plan is entitled
 * (not entitled: the lapse cron takes the site down instead). Throws only on a lookup error before any deploy.
 */
export async function stripLinksForPlan(userId: string, deps: LinkStripDeps): Promise<LinkStripResult> {
  const site = await deps.siteOf(userId);
  if (!site) return { outcome: 'no-site' };
  const slug = site.slug;
  if (!site.published_at || site.taken_down_at || site.removed_at) return { outcome: 'not-live', slug };
  if (await deps.iosOwnsSlug(slug)) return { outcome: 'ios-owned', slug };
  const productId = await planProductOf(userId, deps);
  if (!productId) return { outcome: 'not-entitled', slug };
  if (coversBoth(productId)) return { outcome: 'covered', slug };
  const cur = await deps.readPending(slug);
  if (!cur?.siteData) return { outcome: 'no-copy', slug };
  const links = linksToStrip(cur.siteData, productId);
  if (!links.length) return { outcome: 'nothing-to-strip', slug };
  const { outcome, storedStripped } = await deployStripped(slug, cur, productId, links, deps);
  if (!outcome.ok) {
    const reason = `${outcome.reason ?? 'failed'}${outcome.error ? ` ${outcome.error}` : ''}`;
    console.error(`[web-app links] ${slug}: redeploy without ${links.join(',')} failed (${reason}); the stored copy keeps them`);
    return { outcome: 'deploy-failed', slug, links, reason };
  }
  console.log(`[web-app links] ${slug}: plan now ${productId}; redeployed without ${links.join(',')}`);
  return { outcome: 'stripped', slug, links, storedStripped };
}

/**
 * The lapse cron's restore publish (a taken-down site paid again): the same forced redeploy as before, but without the Book / Shop links
 * the plan it comes back on does not cover. No plan read, or nothing to strip: exactly the old `publish(slug, { force: true })`.
 */
export async function restoreWithoutLapsedLinks(
  row: WebSiteRow,
  deps: Pick<LinkStripDeps, 'entitlementOf' | 'readPending' | 'publish' | 'stripStored'> & { publishPlain(slug: string): Promise<PublishOutcome> },
): Promise<PublishOutcome> {
  const productId = await planProductOf(row.user_id, deps);
  if (!productId || coversBoth(productId)) return deps.publishPlain(row.slug);
  const cur = await deps.readPending(row.slug);
  const links = cur?.siteData ? linksToStrip(cur.siteData, productId) : [];
  if (!cur || !links.length) return deps.publishPlain(row.slug);
  const { outcome } = await deployStripped(row.slug, cur, productId, links, deps);
  if (outcome.ok) console.log(`[web-app links] ${row.slug}: restored on ${productId} without ${links.join(',')}`);
  return outcome;
}

// ---- live wiring ----

export async function liveLinkStripDeps(mode: 'live' | 'test'): Promise<LinkStripDeps> {
  const { sbRest } = await import('./webAppServer.js');
  const { liveEntitlementOf, liveWebSites } = await import('./publishFlow.js');
  const { publishSite, readPendingSite, readPendingVersioned, writePendingSite } = await import('../publishSite.js');
  const { makeStripPending } = await import('../ios/sweep.js');
  const enc = encodeURIComponent;
  const sites = liveWebSites();
  const stripStored = makeStripPending({ readPending: readPendingSite, writePending: writePendingSite, readPendingVersioned });
  return {
    siteOf: (uid) => sites.byUser(uid, mode),
    iosOwnsSlug: async (slug) => ((await sbRest(`ios_purchases?site_slug=eq.${enc(slug)}&select=original_transaction_id&limit=1`)) ?? []).length > 0,
    entitlementOf: (uid) => liveEntitlementOf(uid, mode),
    readPending: readPendingSite,
    publish: (slug, opts) => publishSite(slug, opts),
    stripStored,
  };
}
