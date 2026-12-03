// WEB_DOWNGRADE_STRIP_LINKS (=== '1', default off): a web plan that no longer covers Bookings or Store (a switch to a lower plan in the
// Stripe portal, or a higher plan ending while a lower one stays) must not leave Book / Shop buttons on the live site that lead to closed
// pages. The web twin of the iOS link strip (lib/ios/notifications.ts markDowngradedLinks + lib/ios/sweep.ts pass 4).
//
// Decided from state, never from the event: the BEST plan the account pays for in this mode (the highest tier among its entitled rows,
// with the Free floor; a second, lower plan bought by mistake never removes links the other plan covers) against the stored copy of the
// account's ONLINE web site. Idempotent: nothing to strip = nothing happens. Order: deploy a stripped copy first, write the strip into
// the stored copy only after a good deploy AND a fresh plan read that still agrees, so a failed deploy (or a plan that went up meanwhile)
// leaves the links in the stored copy and the next run (webhook or lapse cron backstop) decides again. The same strip an owner publish
// applies (lib/webApp/publishFlow.ts stripLapsedLinks). A later plan change never brings links back: they return with the owner's next
// publish. The one exception: a plan that went up while the strip's own deploy ran gets the links it covers back at once (deployStripped).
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
  /**
   * The best plan of this mode: the highest tier among the account's entitled rows (Free floor applied), or null. Deliberately not the
   * owner publish's newest-row rule: this strip is never undone, so it only removes a link no paid plan of the account covers.
   */
  entitlementOf(userId: string): Promise<EntitlementRow | null>;
  readPending(slug: string): Promise<PendingSite | null>;
  /** publishSite with a given copy; `transform` is applied to a newer stored copy that lands during the deploy (here: deployed as stored). */
  publish(slug: string, opts: { force: true; pending: PendingSite; transform: (p: PendingSite) => PendingSite }): Promise<PublishOutcome>;
  /** Compare-and-set strip of the stored copy (lib/ios/sweep.ts makeStripPending). True when a link was removed. Throws when the copy kept changing. */
  stripStored(slug: string, productId: string): Promise<boolean>;
}

export type LinkStripResult =
  | { outcome: 'no-site' | 'not-live' | 'ios-owned' | 'not-entitled' | 'covered'; slug?: string }
  | { outcome: 'no-copy' | 'nothing-to-strip'; slug: string }
  | { outcome: 'stripped'; slug: string; links: string[]; storedStripped: boolean }
  /** The plan went up while the strip deployed: the links it covers again were put back on the live site (one redeploy, best effort). */
  | { outcome: 'plan-changed'; slug: string; links: string[] }
  /** A newer stored copy (the owner's own publish) landed during the strip deploy and went live as stored: not a strip; the stored copy is left alone. */
  | { outcome: 'superseded'; slug: string; links: string[] }
  | { outcome: 'deploy-failed'; slug: string; links: string[]; reason: string };

/** The Book / Shop links a deploy of this copy on this product would drop. */
export function linksToStrip(siteData: object, productId: string): string[] {
  const stripped = stripLapsedLinks(siteData, productId) as Record<string, unknown>;
  return (['bookingUrl', 'shopUrl'] as const).filter((k) => k in siteData && !(k in stripped));
}

/** Website < Bookings < Store. */
const TIER_RANK: Record<string, number> = { website: 0, bookings: 1, store: 2 };

/** The entitled row of the highest tier (the first, i.e. newest, on a tie), or null when none is entitled. */
export function bestEntitledRow<R extends Pick<EntitlementRow, 'tier' | 'status'>>(rows: readonly R[]): R | null {
  let best: R | null = null;
  for (const r of rows) {
    if (!isEntitledStatus(r.status)) continue;
    if (!best || (TIER_RANK[r.tier] ?? -1) > (TIER_RANK[best.tier] ?? -1)) best = r;
  }
  return best;
}

/** The product id of the account's best entitled plan (LinkStripDeps.entitlementOf), or null when not entitled. */
export async function planProductOf(userId: string, deps: Pick<LinkStripDeps, 'entitlementOf'>): Promise<string | null> {
  const ent = await deps.entitlementOf(userId);
  return ent && isEntitledStatus(ent.status) ? webProductId(ent.tier, ent.billing_interval) : null;
}

const coversBoth = (productId: string) => grants(productId, 'bookings') && grants(productId, 'store');

const stripFor = (productId: string | null) => (p: PendingSite): PendingSite => (p.siteData ? { ...p, siteData: stripLapsedLinks(p.siteData, productId) } : p);
const covers = (productId: string | null, link: string): boolean => grants(productId, link === 'bookingUrl' ? 'bookings' : 'store');

type DeployDeps = Pick<LinkStripDeps, 'entitlementOf' | 'readPending' | 'publish' | 'stripStored'>;

/**
 * Deploy `cur` without the links `productId` does not cover, then strip the stored copy. `links` must be non-empty (the caller checked).
 * The plan was read before a deploy that takes minutes, so it is trusted for `cur` only:
 * - A newer stored copy that lands during the deploy (the owner's own publish, already stripped for the plan of its time) is deployed as
 *   stored, never through this strip, and the stored copy is then left alone.
 * - After a good deploy the plan is read again. The stored copy is stripped only when that read works and the plan still covers none of
 *   the links removed. A plan that went up meanwhile gets one redeploy of the stored copy (which still has the links) for the plan as it is now.
 * Leaving the stored copy alone keeps its links as the retry signal for the next check. Never throws after a good deploy (logged).
 */
async function deployStripped(userId: string, slug: string, cur: PendingSite, productId: string, links: string[], deps: DeployDeps): Promise<{ outcome: PublishOutcome; storedStripped: boolean; planChanged: boolean; superseded: boolean }> {
  let newerDeployed = false;
  const outcome = await deps.publish(slug, { force: true, pending: stripFor(productId)(cur), transform: (p) => { newerDeployed = true; return p; } });
  if (!outcome.ok) return { outcome, storedStripped: false, planChanged: false, superseded: false };
  if (newerDeployed) {
    console.warn(`[web-app links] ${slug}: a newer stored copy was written during the deploy and went live as stored; the stored copy is left alone (the next check strips it if the plan still needs it)`);
    return { outcome, storedStripped: false, planChanged: false, superseded: true };
  }
  let now: string | null;
  try { now = await planProductOf(userId, deps); }
  catch (e: any) {
    console.warn(`[web-app links] ${slug}: deployed without ${links.join(',')}, but the plan could not be read again (${e?.message || e}); the stored copy keeps them, the next check decides again`);
    return { outcome, storedStripped: false, planChanged: false, superseded: false };
  }
  const regained = links.filter((k) => covers(now, k));
  if (regained.length) {
    console.warn(`[web-app links] ${slug}: the plan changed during the deploy (now ${now}); putting ${regained.join(',')} back on the live site from the stored copy`);
    try {
      const fresh = await deps.readPending(slug);
      const again = fresh?.siteData ? await deps.publish(slug, { force: true, pending: stripFor(now)(fresh), transform: (p) => p }) : null;
      if (again && !again.ok) console.error(`[web-app links] ${slug}: the redeploy for the new plan failed (${again.reason ?? 'failed'}${again.error ? ` ${again.error}` : ''}); the live site lacks ${regained.join(',')} until the owner publishes`);
      if (!again) console.error(`[web-app links] ${slug}: no stored copy to redeploy for the new plan; the live site lacks ${regained.join(',')} until the owner publishes`);
    } catch (e: any) { console.error(`[web-app links] ${slug}: the redeploy for the new plan failed (${e?.message || e}); the live site lacks ${regained.join(',')} until the owner publishes`); }
    return { outcome, storedStripped: false, planChanged: true, superseded: false };
  }
  let storedStripped = false;
  try { storedStripped = await deps.stripStored(slug, productId); }
  catch (e: any) { console.warn(`[web-app links] ${slug}: deployed without ${links.join(',')}, but the stored copy was not stripped (${e?.message || e}); the next check deploys again`); }
  return { outcome, storedStripped, planChanged: false, superseded: false };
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
  const { outcome, storedStripped, planChanged, superseded } = await deployStripped(userId, slug, cur, productId, links, deps);
  if (!outcome.ok) {
    const reason = `${outcome.reason ?? 'failed'}${outcome.error ? ` ${outcome.error}` : ''}`;
    console.error(`[web-app links] ${slug}: redeploy without ${links.join(',')} failed (${reason}); the stored copy keeps them, retried by the lapse cron`);
    return { outcome: 'deploy-failed', slug, links, reason };
  }
  if (planChanged) return { outcome: 'plan-changed', slug, links };
  // The live site is the newer copy as stored (logged by deployStripped), not this strip: never reported or logged as stripped.
  if (superseded) return { outcome: 'superseded', slug, links };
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
  const { outcome, superseded } = await deployStripped(row.user_id, row.slug, cur, productId, links, deps);
  if (outcome.ok && !superseded) console.log(`[web-app links] ${row.slug}: restored on ${productId} without ${links.join(',')}`);
  return outcome;
}

// ---- lapse cron backstop (H99): a strip the webhook could not finish is retried ----

export interface LinkStripSweepDeps extends LinkStripDeps {
  /**
   * Distinct users with a web_app_entitlements row of this mode updated since `sinceIso` (any update: a renewal counts too), newest first,
   * at most `limit`. Every row of the window is read (paged), not only the newest few.
   */
  recentUsers(sinceIso: string, limit: number): Promise<string[]>;
  now(): number;
}

export interface LinkStripSweepSummary { checked: number; stripped: string[]; failed: string[]; lookupErrors: number; deferred: number }

/** How far back a plan change is re-checked (a day: the webhook's own attempt normally lands within seconds). */
export const LINK_STRIP_WINDOW_MS = 24 * 60 * 60 * 1000;
/** The cron's period: the starting account moves every run, so one site whose deploy keeps failing never starves the others. */
const RUN_MS = 10 * 60 * 1000;
/** At most this many accounts are listed per run (all rows of the window are read to find them). */
export const LINK_STRIP_MAX_USERS = 1000;
/** No new account check starts once the backstop has run this long (its one redeploy can take minutes; the function stops at 300 s). */
export const LINK_STRIP_CHECK_BUDGET_MS = 45_000;

/** The run's starting position, scattered (not +1 per run), so that accounts a run's time budget did not reach get their turn soon. */
const startOf = (runIndex: number, n: number): number => (Math.imul(runIndex, 0x9e3779b1) >>> 0) % n;

/**
 * Each account with a plan row updated in the last day is checked with stripLinksForPlan (a no-op when nothing is left to strip). At most
 * `maxDeploys` redeploy attempts per run, and no check starts after `budgetMs` (the rest wait for a later run, their stored copy still
 * shows the links). Best effort per account: a failed lookup is counted and the next account is checked. Never throws for one account.
 */
export async function sweepDowngradedLinks(deps: LinkStripSweepDeps, opts: { limit?: number; maxDeploys?: number; budgetMs?: number } = {}): Promise<LinkStripSweepSummary> {
  const limit = opts.limit ?? LINK_STRIP_MAX_USERS;
  const maxDeploys = opts.maxDeploys ?? 1;
  const budgetMs = opts.budgetMs ?? LINK_STRIP_CHECK_BUDGET_MS;
  const out: LinkStripSweepSummary = { checked: 0, stripped: [], failed: [], lookupErrors: 0, deferred: 0 };
  const now = deps.now();
  const found = [...new Set(await deps.recentUsers(new Date(now - LINK_STRIP_WINDOW_MS).toISOString(), limit))];
  const start = found.length ? startOf(Math.floor(now / RUN_MS), found.length) : 0;
  const users = [...found.slice(start), ...found.slice(0, start)];
  let deploys = 0;
  for (const uid of users) {
    if (deploys >= maxDeploys || deps.now() - now >= budgetMs) { out.deferred++; continue; }
    out.checked++;
    try {
      const r = await stripLinksForPlan(uid, deps);
      if (r.outcome === 'stripped') { deploys++; out.stripped.push(r.slug); }
      else if (r.outcome === 'plan-changed' || r.outcome === 'superseded') deploys++;
      else if (r.outcome === 'deploy-failed') { deploys++; out.failed.push(r.slug); }
    } catch (e: any) {
      console.error('[web-app links] check failed for one account (retried next run):', e?.message || e);
      out.lookupErrors++;
    }
  }
  return out;
}

// ---- live wiring ----

/** Rows asked per page when listing recently updated plan rows, and the page cap (at most 10,000 rows). */
const RECENT_PAGE = 500;
const RECENT_MAX_PAGES = 20;
/** Entitled rows of one account read to find its best plan (an account normally has one; a double payer two). */
const ENTITLED_ROWS_READ = 20;

export async function liveLinkStripDeps(mode: 'live' | 'test'): Promise<LinkStripSweepDeps> {
  const { sbRest } = await import('./webAppServer.js');
  const { liveWebSites } = await import('./publishFlow.js');
  const { entitlementOrFree } = await import('./priceGroup.js');
  const { publishSite, readPendingSite, readPendingVersioned, writePendingSite } = await import('../publishSite.js');
  const { makeStripPending } = await import('../ios/sweep.js');
  const enc = encodeURIComponent;
  const sites = liveWebSites();
  const stripStored = makeStripPending({ readPending: readPendingSite, writePending: writePendingSite, readPendingVersioned });
  return {
    siteOf: (uid) => sites.byUser(uid, mode),
    iosOwnsSlug: async (slug) => ((await sbRest(`ios_purchases?site_slug=eq.${enc(slug)}&select=original_transaction_id&limit=1`)) ?? []).length > 0,
    // The best entitled row (not liveEntitlementOf's newest), then the same Free floor (it only lifts a hosting-only row).
    entitlementOf: async (uid) => entitlementOrFree(uid, bestEntitledRow(((await sbRest(`web_app_entitlements?user_id=eq.${enc(uid)}&environment=eq.${mode}&status=in.(active,trialing,past_due)&order=updated_at.desc&limit=${ENTITLED_ROWS_READ}`)) ?? []) as EntitlementRow[]), mode),
    readPending: readPendingSite,
    publish: (slug, opts) => publishSite(slug, opts),
    stripStored,
    recentUsers: async (since, limit) => {
      const users: string[] = [];
      const seen = new Set<string>();
      // The offset moves by the rows received and only an empty page ends the list, so a server-side row cap below RECENT_PAGE never cuts it short.
      let offset = 0;
      for (let page = 0; page < RECENT_MAX_PAGES && users.length < limit; page++) {
        const rows: any[] = (await sbRest(`web_app_entitlements?environment=eq.${mode}&user_id=not.is.null&updated_at=gte.${enc(since)}&select=user_id&order=updated_at.desc,stripe_subscription_id.asc&limit=${RECENT_PAGE}&offset=${offset}`)) ?? [];
        if (!rows.length) break;
        offset += rows.length;
        for (const r of rows) {
          const u = r?.user_id;
          if (typeof u !== 'string' || !u || seen.has(u)) continue;
          seen.add(u); users.push(u);
          if (users.length >= limit) break;
        }
      }
      return users;
    },
    now: () => Date.now(),
  };
}
