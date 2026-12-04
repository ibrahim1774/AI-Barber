// Web app publish (POST /api/web-app/publish). A Stripe web-app subscription entitles one site slug,
// bound in web_app_sites (never in ios_purchases, never in web_app_entitlements). The request and
// response shapes mirror POST /api/ios/publish so the web app can reuse the iOS app's screens:
//   200 { siteId, deployedUrl, republished, version, editedBy, editedAt }
//   409 { error:'site-updated', site }   400 bad-request   401 unauthorized
//   402 subscription-inactive | 403 app-store-account (not web-entitled but an App Store subscriber)            502 publish-failed   503 temporarily-unavailable | slug-exhausted | slug-bind-failed
//   409 { error:'slug-owned' }           (the slug belongs to another account / an older checkout)
import type { WebsiteData } from '../../types.js';
import type { SiteFile } from '../render/pages.js';
import {
  publishSite, REQUEST_MAX_REDEPLOYS, renderPending, bucket, readPendingSite, readPendingVersioned, writePendingSite,
  adminVersionOf, casPending, versionOf, type PendingSite, type PublishOutcome, type SiteEditor, type VersionedPending,
} from '../publishSite.js';
import { chooseSlug, makeIsTaken, urlServes, vercelProjectExists } from '../ios/slug.js';
import { rehostImageMap, realRehostDeps, type RehostDeps } from '../rehostImages.js';
import { buildImageUrlMap, toPendingSiteData } from '../ios/pendingData.js';
import { stripLapsedLinks } from '../ios/tiers.js';
import { isDraftLogoFolder, logoProblem, configuredBucket } from '../logoUrl.js';
import { seoProblem, seoSanitize, type SeoFieldProblem } from '../render/seoText.js';
import { guideCopySanitize, stampSeoGuides } from '../render/guidePages.js';
import { svcCopySanitize } from '../serviceCopy/prune.js';
import { draftRef, signingSecret, siteRef } from '../serviceCopy/approval.js';
import { serviceCopyAutoPublish } from '../serviceCopy/flags.js';
import { MAX_BODY_BYTES, hasDataUrl, isObj, restoreImageUrls, validSiteData, validationProblem } from '../ios/siteShape.js';
import { supabasePurchases } from '../ios/purchases.js';
import { normEmail, supabaseSiteOwners, type SiteOwnerRow, type SiteOwnerStore } from '../siteOwners.js';
import { isEntitledStatus, keyMode, type EntitlementRow, type Interval, type Tier } from './stripeCore.js';
import { callerFrom, sbRest, stripeCall } from './webAppServer.js';
import { entitlementOrFree, isFreeSubscriptionId } from './priceGroup.js';
import { savedPhoneState } from './contactPhoneLive.js';
import { domainKeepOnOfflineOn, supabaseDomains } from '../ios/domainsRepo.js';
import { webTakeOfflineKeepsContent } from '../ios/removeSite.js';
import { appStoreStateOf, type AppStoreState } from './appStoreGuard.js';
import { guardMode, tryMarkPublishedOnce, tryRelease, tryTake, tryTouch, withAddressTaken, type GuardMode, type SitesDeps } from '../account/sites.js';
import { accountKind, kindEnvOf, liveKindDeps, withoutFree, type AccountKind } from '../account/kind.js';
import { reportBlocked } from '../account/blocked.js';
import { movedRowPatch, reusableAddress, reuseDeletedAddressOn, takeReusable, type ReusableAddress, type ReuseDeletedDeps } from './reuseAddress.js';
import { authFactsOf, userExists } from './userExists.js';

export { webAppEntitlementsOn } from './webAppServer.js';

/** Local copy of the tier -> iOS-style product id mapping (tierOf() reads these ids). 'website' is the hosting product. */
export const webProductId = (tier: Tier, interval: Interval): string =>
  `com.ibrahim1774.aibarber.${tier === 'website' ? 'hosting' : tier}.${interval === 'year' ? 'yearly' : 'monthly'}`;

export interface WebSiteRow {
  slug: string;
  stripe_subscription_id: string;
  user_id: string;
  environment: 'live' | 'test';
  published_at: string | null;
  taken_down_at: string | null;
  removed_at: string | null;
}

export interface WebPublishDeps {
  environment: 'live' | 'test';
  assertCurrent?(): Promise<void>;
  /** The signed-in account behind the Authorization header (null = invalid; throws on an outage). */
  userOf(authorization: unknown): Promise<{ id: string; email: string | null } | null>;
  /** The user's newest ENTITLED web subscription in this environment, or null. */
  entitlementOf(userId: string): Promise<EntitlementRow | null>;
  /** Read-only: is this (not web-entitled) caller an App Store subscriber? Only asked when the caller is not entitled; an error falls back to 402. */
  appStoreState?(userId: string): Promise<AppStoreState>;
  /** WEB_APPLE_VIEW_ONLY: the caller's account kind (lib/account/kind.ts). Only asked with the switch on; absent = no check. Throws on a lookup error. */
  webKind?(userId: string): Promise<AccountKind>;
  /** Free accounts (in-memory 'free:<uid>' entitlement) must have a saved phone before they can publish. Omitted = no check. */
  phoneOnFile?(userId: string): Promise<boolean>;
  /** ONE_SITE_GUARD (tests): the mode. Absent: read from the environment. */
  guardMode?: () => GuardMode;
  /** ONE_SITE_GUARD (tests): the address table. Absent: the live one. */
  siteAddresses?: SitesDeps;
  /** Test seam for re-hosting imported photos (lib/rehostImages.ts); defaults to the real fetch + GCS. */
  rehost?: RehostDeps;
  sites: {
    /** The user's bound site in this environment (newest), or null. */
    byUser(userId: string, env: 'live' | 'test'): Promise<WebSiteRow | null>;
    get(slug: string): Promise<WebSiteRow | null>;
    /** Insert unless the slug has a row. True when inserted. */
    insertIfAbsent(row: { slug: string; stripe_subscription_id: string; user_id: string; environment: 'live' | 'test' }): Promise<boolean>;
    /** Remove a never-published binding we just made (lost an ownership race). */
    releaseUnpublished(slug: string): Promise<void>;
    /** Live: stamp published_at, clear taken_down_at/removed_at, point at the current subscription. */
    markPublished(slug: string, subscriptionId: string): Promise<void>;
  };
  /** SAFE_TAKE_OFFLINE: lift the custom domain's owner-removed mark so it reconnects (same as lib/ios/publishFlow.ts). */
  clearDomainRemoval?(slug: string): Promise<void>;
  /**
   * DOMAIN_KEEP_ON_OFFLINE=1 (whatever SAFE_TAKE_OFFLINE says, and INSTEAD of clearDomainRemoval): mark the site's kept, connected website
   * domain to be put back (DomainsRepo.liftOwnerRemoved). A domain order that was still waiting when the site went offline is never lifted.
   */
  liftDomainRemoval?(slug: string): Promise<void>;
  owners: Pick<SiteOwnerStore, 'get' | 'insertIfAbsent'>;
  isTaken(slug: string): Promise<boolean>;
  writePending(slug: string, p: PendingSite, opts?: { ifGeneration?: number | null }): Promise<void>;
  publish(slug: string, opts: { force: boolean }): Promise<PublishOutcome>;
  readPending(slug: string): Promise<PendingSite | null>;
  readPendingVersioned?(slug: string): Promise<VersionedPending>;
  render?(p: Pick<PendingSite, 'siteData' | 'imageUrlMap'>): SiteFile[];
  /** Best effort: remember the slug on the Stripe subscription metadata. */
  rememberSlug?(subscriptionId: string, slug: string): Promise<void>;
  /** H26 (REUSE_DELETED_ADDRESS=1 only; lib/webApp/reuseAddress.ts): the address of the caller's own deleted account. Never asked with the switch off. */
  reuseDeleted?: ReuseDeletedDeps;
  now(): number;
}

export interface WebSiteBody {
  siteId: string;
  deployedUrl: string | null;
  siteData: WebsiteData | null;
  active: boolean;
  version: number;
  editedBy: SiteEditor | null;
  editedAt: string | null;
  /** Present only on the site lookup when it was asked for: the site's custom domain (null = none). Additive. */
  customDomain?: WebCustomDomain | null;
}

export interface WebCustomDomain {
  domain: string; state: string; url: string | null; paidUntil: string | null; autoRenew: boolean;
  /** A simulated (Stripe test mode) domain: nobody registered it; `url` is null and the client must not switch to it. */
  sandbox?: true;
  /** True only when the domain is live AND its DNS was verified (the domain row's dns_ready_at). The client switches its links only then (or when the status probe says ssl 'ready'). */
  ready: boolean;
}

/**
 * A domain status (lib/ios/domainFlow statusBody) + its row's readiness as the site body's customDomain;
 * null while there is no usable domain. Without the row nothing is ever `ready`.
 */
export function customDomainOf(
  b: { domain: string | null; state: string; url?: string; paidUntil?: string | null; autoRenew?: boolean; sandbox?: boolean } | null,
  row?: { simulated?: boolean; dns_ready_at?: string | null } | null,
): WebCustomDomain | null {
  if (!b?.domain) return null;
  if (!/^(registering|linking|live|cancelled-until:|awaiting-setup)/.test(b.state)) return null; // none, failed:*, expired, transferred
  // awaiting-setup (manual fulfilment, lib/webApp/domainManual.ts): paid, being set up by hand: no address, never ready.
  const sandbox = b.sandbox === true || row?.simulated === true;
  return {
    domain: b.domain, state: b.state, url: sandbox ? null : b.url ?? null, paidUntil: b.paidUntil ?? null, autoRenew: b.autoRenew === true,
    ...(sandbox ? { sandbox: true as const } : {}),
    ready: !sandbox && (b.state === 'live' || b.state.startsWith('cancelled-until:')) && !!row?.dns_ready_at,
  };
}

export type WebPublishResult = { status: number; body: unknown };

export const PUBLISH_CAS_ATTEMPTS = 12;
const badRequest = { status: 400, body: { error: 'bad-request' } };
const unavailable = { status: 503, body: { error: 'temporarily-unavailable' } };

export function siteBody(slug: string, pending: PendingSite | null, active: boolean, customDomain?: WebCustomDomain | null): WebSiteBody {
  return {
    siteId: slug,
    deployedUrl: pending?.deployedUrl || null,
    siteData: pending?.siteData ? restoreImageUrls(pending.siteData, pending.imageUrlMap || {}) : null,
    active,
    version: versionOf(pending),
    editedBy: pending?.editedBy ?? null,
    editedAt: pending?.editedAt ?? null,
    ...(customDomain !== undefined ? { customDomain } : {}),
  };
}

export function validateWebSnapshot(siteData: unknown, render?: WebPublishDeps['render']) {
  if (!validSiteData(siteData) || Buffer.byteLength(JSON.stringify(siteData)) > MAX_BODY_BYTES) throw new Error('invalid_snapshot');
  // An invalid seo.* text is ignored (the page prints its generated default) and reported, never a reason to refuse a publish.
  const { siteData: seoClean, problems: seoOnly } = seoSanitize(siteData);
  // An invalid guide page text (copy keys `guides.*`, Step 8) is ignored the same way and reported in the same list.
  const { siteData: cleaned, problems: guideProblems } = guideCopySanitize(seoClean);
  const seoFallbacks = [...seoOnly, ...guideProblems];
  // Model text with no owner approval (or 'auto' approval while SERVICE_COPY_AUTO_PUBLISH is off) never reaches the render: it is dropped here, so it cannot print, be indexed or reach a sitemap.
  // Signature only here (no account yet): the authenticated step in runWebPublish narrows this to the caller, the draft and the site.
  const sd = svcCopySanitize(cleaned, { autoPublish: serviceCopyAutoPublish(), secret: signingSecret(), refs: 'any' }).siteData as WebsiteData;
  if (hasDataUrl(sd)) throw new Error('invalid_snapshot');
  let imageUrlMap: Record<string, string>;
  let pendingData: WebsiteData;
  try {
    imageUrlMap = buildImageUrlMap(sd);
    pendingData = toPendingSiteData(sd, imageUrlMap);
  } catch { throw new Error('invalid_snapshot'); }
  const problem = validationProblem(sd) ?? seoProblem(sd);
  if (problem) { console.warn(`[web-app/publish] refused before any write: ${problem}`); throw new Error('invalid_snapshot'); }
  if (sd.logo != null) {
    const logo = logoProblem(sd.logo, { bucketName: configuredBucket(), allowFolder: isDraftLogoFolder });
    if (logo) {
      console.warn(`[web-app/publish] refused before any write: ${logo}`);
      if (!logoProblem(sd.logo, { bucketName: configuredBucket() })) throw new Error('logo-folder');
      throw new Error('invalid_snapshot');
    }
  }
  try {
    (render ?? renderPending)({ siteData: pendingData, imageUrlMap });
  } catch (e) {
    console.warn(`[web-app/publish] refused before any write: the template can't render this: ${(e as Error)?.message || e}`);
    throw new Error('invalid_snapshot');
  }
  return { sd, imageUrlMap, pendingData, seoFallbacks };
}

export async function runWebPublish(
  input: { siteData?: unknown; baseVersion?: number | null },
  deps: WebPublishDeps,
  ctx: { authorization?: unknown; /** The draft being published (the job's draft id): the only draft whose approvals may be used. */ draftId?: string } = {},
): Promise<WebPublishResult> {
  let raw: string;
  try { raw = JSON.stringify(input ?? null); } catch { return badRequest; }
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return badRequest;
  if (!isObj(input)) return badRequest;
  const { siteData, baseVersion } = input as { siteData?: unknown; baseVersion?: unknown };
  if (!validSiteData(siteData)) return badRequest;
  if (baseVersion != null && !(Number.isInteger(baseVersion) && (baseVersion as number) >= 0)) return badRequest;
  let sd: WebsiteData, imageUrlMap: Record<string,string>, pendingData: WebsiteData, seoFallbacks: SeoFieldProblem[];
  // SEO guide pages (plan 2026-11-29): the owner publish is one of the TWO places the switch is read (the other is the iOS publish flow, never the renderer). On: the stored copy
  // is stamped with `seoGuides` (seed fnv1a(slug), the same on every publish). Off: an owner publish removes the stamp, so the owner's next publish rolls the site back.
  const guideSeo = process.env.GUIDE_SEO_PAGES === '1';
  // Only the web endpoint and the web job reach here, so the web-origin marker (service-page text, noindex, robots.txt) is
  // stamped on the server too: an old browser tab or a client without server drafts still publishes a web site.
  try { ({ sd, imageUrlMap, pendingData, seoFallbacks } = validateWebSnapshot({ ...(siteData as object), source: 'web-app' }, deps.render)); }
  catch (e: any) { return e.message === 'logo-folder' ? { status: 400, body: { error: 'bad-request', reason: 'logo-folder' } } : badRequest; }

  try {
    // 1. Who is asking.
    let caller: { id: string; email: string | null } | null;
    try { caller = await deps.userOf(ctx.authorization); } catch { return unavailable; }
    if (!caller) return { status: 401, body: { error: 'unauthorized' } };

    // 1b. WEB_APPLE_VIEW_ONLY (default off, nothing read when off): an Apple account never publishes on the web, even when it also pays a card plan.
    if (process.env.WEB_APPLE_VIEW_ONLY === '1' && deps.webKind) {
      let k: AccountKind;
      try { k = await deps.webKind(caller.id); } catch { return unavailable; }
      if (k === 'apple') return { status: 403, body: { error: 'app-store-account' } };
    }
    // 2. A paid web subscription in this environment.
    const ent = await deps.entitlementOf(caller.id);
    if (!ent || !isEntitledStatus(ent.status) || ent.environment !== deps.environment) {
      // An App Store subscriber has nothing to pay for here: say so (409) instead of the generic 402.
      if (deps.appStoreState) {
        let st: AppStoreState = null;
        try { st = await deps.appStoreState(caller.id); } catch { st = null; }
        if (st) return { status: 403, body: { error: 'app-store-account' } };
      }
      return { status: 402, body: { error: 'subscription-inactive' } };
    }
    // 2b. A free account (no payment) must have passed the phone gate first: the one abuse control on free publishing.
    if (isFreeSubscriptionId(ent.stripe_subscription_id) && deps.phoneOnFile) {
      let has = false;
      try { has = await deps.phoneOnFile(caller.id); } catch { return unavailable; }
      if (!has) return { status: 403, body: { error: 'phone-required' } };
    }
    // 3. Tier links.
    pendingData = stripLapsedLinks(pendingData, webProductId(ent.tier, ent.billing_interval));
    await deps.assertCurrent?.();
    // 4./5. Slug + bindings.
    const existing = await deps.sites.byUser(caller.id, deps.environment);
    const wasBound = !!existing;
    const republished = !!existing?.published_at;
    // ONE_SITE_GUARD (off = nothing below runs and nothing new is read or written). A fresh bind takes the account's one address row first.
    const mode = deps.guardMode ? deps.guardMode() : guardMode();
    const addrEnv = kindEnvOf(deps.environment);
    let slug: string;
    let freshBind = false;
    if (existing) {
      slug = existing.slug;
      // Bound but never published (a failed first publish, retried): still the account's address to take, so an Apple address taken in between cannot
      // make it two-site. Same row = ok. In alert mode a refusal is recorded; in 1 it is refused.
      if (mode !== 'off' && !existing.published_at) {
        const again = await tryTake(caller.id, addrEnv, slug, 'web', mode, deps.siteAddresses);
        if (again.kind === 'unavailable') return unavailable;
        if (again.kind === 'ok' && !again.created) await tryTouch(caller.id, addrEnv, slug, mode, deps.siteAddresses);
        if (again.kind === 'refused' && again.existing && again.existing.holder !== 'web') {
          await reportBlocked({ otid: `web-publish:${again.existing.slug}`, uid: caller.id, reason: 'mixed', slug: again.existing.slug, environment: null, email: false, enforcing: mode === 'enforce', outcome: mode === 'enforce' ? 'yes, the web publish was refused' : 'no (alert mode), the web publish went ahead as before', where: 'web-app/publish address (retry)' });
          if (mode === 'enforce') return { status: 409, body: { error: 'slug-owned', reason: 'account-has-site' } };
        }
      }
    } else {
      let bound: string | null = null;
      // H26 (REUSE_DELETED_ADDRESS=1): a taken address that is the caller's own deleted account's counts as free (reuseAddress.ts). Off: deps.isTaken as before.
      const reuse = reuseDeletedAddressOn() ? deps.reuseDeleted ?? null : null;
      const reusable = new Map<string, ReusableAddress>();
      const me = caller;
      const isTaken = !reuse ? deps.isTaken : async (s: string) => {
        if (!(await deps.isTaken(s))) return false;
        const r = await reusableAddress(s, me, deps.environment, deps, reuse).catch((e: any) => {
          console.warn(`[web-app/publish] ${s}: reuse check failed (${e?.message || e}); treated as taken`);
          return null;
        });
        if (r) reusable.set(s, r);
        return !r;
      };
      for (let attempt = 0; attempt < 2 && !bound; attempt++) {
        let candidate: string;
        try {
          candidate = await chooseSlug(sd.shopName, deps.environment === 'live' ? 'Production' : 'Sandbox', withAddressTaken(isTaken, mode, deps.siteAddresses));
        } catch (e) {
          if ((e as Error)?.message === 'slug-exhausted') return { status: 503, body: { error: 'slug-exhausted' } };
          throw e;
        }
        // The account's one address, taken BEFORE the web binding is inserted.
        let took: Awaited<ReturnType<typeof tryTake>> = { kind: 'skip' };
        if (mode !== 'off') {
          took = await tryTake(caller.id, addrEnv, candidate, 'web', mode, deps.siteAddresses);
          if (took.kind === 'unavailable') return unavailable;
          if (took.kind === 'refused') {
            // This account already holds a WEB address (a simultaneous first publish took the row first): that one is the address; no second.
            if (took.existing?.holder === 'web') candidate = took.existing.slug;
            else if (!took.existing) { if (mode === 'enforce') { console.warn(`[web-app/publish] ${candidate} is held by another account's address row; choosing again`); continue; } }
            else {
              // The account holds an Apple address (or no address of this kind): never a second site. Recorded and alerted once; refused only when enforcing.
              await reportBlocked({ otid: `web-publish:${took.existing.slug}`, uid: caller.id, reason: 'mixed', slug: took.existing.slug, environment: null, email: false, enforcing: mode === 'enforce', outcome: mode === 'enforce' ? 'yes, the web publish was refused' : 'no (alert mode), the web publish went ahead as before', where: 'web-app/publish address' });
              // The web client does not know a new code for this 409 (only the iOS flows read account-has-site), so slug-owned stays and `reason` says why.
              if (mode === 'enforce') return { status: 409, body: { error: 'slug-owned', reason: 'account-has-site' } };
            }
          }
        }
        let inserted = false;
        try {
          const again = reuse ? reusable.get(candidate) : undefined;
          inserted = again
            ? await takeReusable(again, caller, { stripe_subscription_id: ent.stripe_subscription_id, environment: deps.environment }, reuse!, deps.now())
            : await deps.sites.insertIfAbsent({ slug: candidate, stripe_subscription_id: ent.stripe_subscription_id, user_id: caller.id, environment: deps.environment });
          if (again && inserted) console.log(`[web-app/publish] ${candidate}: address of a deleted account given back to the same owner`);
        } catch (e) {
          // A concurrent first publish by this same user bound a slug first (one live slug per user and mode,
          // migration 022): use theirs rather than creating a second site on one plan.
          const mine = await deps.sites.byUser(caller.id, deps.environment);
          if (mine) {
            if (took.kind === 'ok' && took.created && mine.slug !== candidate) await tryRelease(caller.id, addrEnv, candidate, mode, deps.siteAddresses);
            bound = mine.slug;
            break;
          }
          if (took.kind === 'ok' && took.created) await tryRelease(caller.id, addrEnv, candidate, mode, deps.siteAddresses);
          throw e;
        }
        const row = await deps.sites.get(candidate);
        // Fresh only when THIS request inserted the row. A row of the same user that was already there (a simultaneous
        // publish) is shared, never released or treated as a brand-new slug.
        if (row && row.user_id === caller.id) { bound = candidate; freshBind = inserted; }
        else {
          if (took.kind === 'ok' && took.created) await tryRelease(caller.id, addrEnv, candidate, mode, deps.siteAddresses);
          console.warn(`[web-app/publish] ${candidate} was bound by another account meanwhile${attempt === 0 ? '; choosing again' : ''}`);
        }
      }
      if (!bound) return { status: 503, body: { error: 'slug-bind-failed' } };
      slug = bound;
    }

    // site_owners: bind only when free, or when the row is ours from a web-app publish. Never an old checkout's site.
    const owner = await deps.owners.get(slug);
    if (!owner) {
      if (!caller.email || !normEmail(caller.email)) return { status: 503, body: { error: 'owner-email-missing' } };
      const row: SiteOwnerRow = {
        slug, user_id: caller.id, claim_email: null, owner_email: normEmail(caller.email), source: 'checkout',
        checkout_session_id: `webapp:${ent.stripe_subscription_id}`,
      };
      await deps.owners.insertIfAbsent(row);
      const again = await deps.owners.get(slug);
      if (!again || again.user_id !== caller.id) {
        if (freshBind) { await deps.sites.releaseUnpublished(slug).catch(() => {}); await tryRelease(caller.id, addrEnv, slug, mode, deps.siteAddresses); }
        return { status: 409, body: { error: 'slug-owned' } };
      }
    } else if (owner.user_id !== caller.id || (owner.checkout_session_id && !owner.checkout_session_id.startsWith('webapp:'))) {
      console.warn(`[web-app/publish] ${slug}: site_owners row belongs to another account or an older checkout; refused`);
      if (freshBind) { await deps.sites.releaseUnpublished(slug).catch(() => {}); await tryRelease(caller.id, addrEnv, slug, mode, deps.siteAddresses); }
      return { status: 409, body: { error: 'slug-owned' } };
    }
    if (freshBind && deps.rememberSlug && !isFreeSubscriptionId(ent.stripe_subscription_id)) await deps.rememberSlug(ent.stripe_subscription_id, slug).catch(() => {});

    // Model text: the signed-in owner and the site are known now. Only text approved to THIS account, for the draft being published or this
    // account's own site, survives; it is re-stamped to this slug ('s:<slug>') so every later deploy render can verify it against the site it
    // reads from. Another account's, another draft's, an expired or an unbound approval is dropped here, before anything is stored.
    pendingData = svcCopySanitize(pendingData, {
      autoPublish: serviceCopyAutoPublish(), secret: signingSecret(), userId: caller.id,
      refs: [...(ctx.draftId ? [draftRef(ctx.draftId)] : []), siteRef(slug)], rebindToSlug: slug,
    }).siteData as WebsiteData;
    // 5b. Imported-from-website drafts: copy foreign photos to our own storage so they outlive the old site. Best effort and
    // time-boxed (lib/rehostImages.ts): it never throws, and any failing image keeps its original URL.
    if (sd.importedFrom === 'website') {
      try { imageUrlMap = await rehostImageMap(slug, sd, imageUrlMap, deps.rehost ?? await realRehostDeps()); }
      catch (e) { console.warn(`[web-app/publish] ${slug}: re-hosting photos skipped (${(e as Error)?.message || e})`); }
    }
    // 6. Write the copy (compare-and-set), honouring admin versions like iOS.
    const io = { readPending: deps.readPending, writePending: deps.writePending, readPendingVersioned: deps.readPendingVersioned };
    type Refusal = { status: 409; body: { error: 'site-updated'; site: WebSiteBody } | { error: 'slug-owned' } } | typeof badRequest;
    await deps.assertCurrent?.();
    const cas = await casPending<Refusal | null>(slug, io, (previous) => {
      // A slug we just bound must have no copy yet: one already there belongs to someone else (e.g. an iOS
      // publish that picked the same name in the gap). Never overwrite it.
      if (freshBind && previous !== null) return { stop: { status: 409, body: { error: 'slug-owned' } } };
      if (wasBound) {
        const lastAdmin = adminVersionOf(previous);
        if (baseVersion == null) {
          if (previous?.editedBy === 'admin' && versionOf(previous) > 0) {
            return { stop: { status: 409, body: { error: 'site-updated', site: siteBody(slug, previous, true) } } };
          }
        } else if ((baseVersion as number) < lastAdmin) {
          return { stop: { status: 409, body: { error: 'site-updated', site: siteBody(slug, previous, true) } } };
        }
      }
      const stored = stampSeoGuides(pendingData, guideSeo, slug, previous?.siteData);
      // The slug is known now, so the stamped copy (seed = fnv1a(slug)) is dry-rendered exactly as it will be stored: with the switch on, a throw in the guide code refuses here, before the write.
      if (guideSeo) {
        try { (deps.render ?? renderPending)({ siteData: stored, imageUrlMap }); } catch (e) {
          console.warn(`[web-app/publish] ${slug}: refused before the write: the stamped copy can't render: ${(e as Error)?.message || e}`);
          return { stop: badRequest };
        }
      }
      const next: PendingSite = {
        siteId: slug, existingSiteId: null, siteData: stored, imageUrlMap, timestamp: deps.now(),
        version: versionOf(previous) + 1, editedBy: 'owner', editedAt: new Date(deps.now()).toISOString(),
      };
      const carriedAdmin = adminVersionOf(previous);
      if (carriedAdmin) next.adminVersion = carriedAdmin;
      if (previous?.deployedUrl) next.deployedUrl = previous.deployedUrl;
      return { write: next, result: null };
    }, PUBLISH_CAS_ATTEMPTS);
    if (cas.result) {
      if (freshBind && ['slug-owned', 'bad-request'].includes((cas.result.body as { error?: string }).error ?? '')) { await deps.sites.releaseUnpublished(slug).catch(() => {}); await tryRelease(caller.id, addrEnv, slug, mode, deps.siteAddresses); }
      return cas.result;
    }
    if (!cas.written) {
      return { status: 409, body: { error: 'site-updated', site: siteBody(slug, await deps.readPending(slug), true) } };
    }
    const pending = cas.written;

    await deps.assertCurrent?.();
    // 7. Deploy.
    const outcome = await deps.publish(slug, { force: wasBound });
    if (!outcome.ok) {
      console.error(`[web-app/publish] ${slug}: publish failed (${outcome.reason}) ${outcome.error || ''}`);
      return { status: 502, body: { error: 'publish-failed', reason: outcome.reason } };
    }
    // ONE_SITE_GUARD: the first publish went live: the address row counts as published (never throws; no-op with the guard off).
    if (!republished) await tryMarkPublishedOnce(caller.id, addrEnv, slug, mode, deps.siteAddresses, 'web');
    // 8. Stamp (best effort; the lapse job's restore pass reconciles).
    let stamped = true;
    await deps.sites.markPublished(slug, ent.stripe_subscription_id).catch((e) => {
      stamped = false;
      console.error(`[web-app/publish] ${slug}: live but markPublished failed:`, e?.message || e);
    });
    // Only once the removed mark is cleared (as on iOS); a failure is retried by the next publish.
    if (domainKeepOnOfflineOn()) {
      // DOMAIN_KEEP_ON_OFFLINE=1: the kept domain comes back on every owner publish, whatever SAFE_TAKE_OFFLINE says. The unfiltered
      // clearDomainRemoval never runs then (it would also lift a waiting order before its refund).
      if (stamped && deps.liftDomainRemoval) {
        const now = await deps.sites.get(slug).catch(() => null);
        if (now && !now.removed_at && now.user_id === caller.id) {
          await deps.liftDomainRemoval(slug).catch((e) =>
            console.error(`[web-app/publish] ${slug}: live but liftDomainRemoval failed (the next publish retries):`, e?.message || e));
        }
      }
    } else if (webTakeOfflineKeepsContent() && stamped && deps.clearDomainRemoval) { // SAFE_TAKE_OFFLINE, or WEB_SAFE_TAKE_OFFLINE (web sites only, H134)
      // As on iOS: only while the site is still not removed and still the caller's (a take-offline or a move may have won meanwhile).
      const now = await deps.sites.get(slug).catch(() => null);
      if (now && !now.removed_at && now.user_id === caller.id) {
        await deps.clearDomainRemoval(slug).catch((e) =>
          console.error(`[web-app/publish] ${slug}: live but clearDomainRemoval failed (the next publish retries):`, e?.message || e));
      }
    }

    return { status: 200, body: { siteId: slug, deployedUrl: outcome.deployedUrl, republished, version: pending.version, editedBy: 'owner', editedAt: pending.editedAt, seoFallbacks } };
  } catch (e) {
    console.error('[web-app/publish] unexpected error:', (e as Error)?.message || e);
    return unavailable;
  }
}

// ---- live wiring ----

const enc = encodeURIComponent;
const SITE_COLS = 'slug,stripe_subscription_id,user_id,environment,published_at,taken_down_at,removed_at';

export const liveWebSites = (): WebPublishDeps['sites'] => ({
  async byUser(userId, env) {
    const r = await sbRest(`web_app_sites?user_id=eq.${enc(userId)}&environment=eq.${env}&select=${SITE_COLS}&order=created_at.desc&limit=1`);
    return r?.[0] ?? null;
  },
  async get(slug) {
    const r = await sbRest(`web_app_sites?slug=eq.${enc(slug)}&select=${SITE_COLS}&limit=1`);
    return r?.[0] ?? null;
  },
  async insertIfAbsent(row) {
    const r = await sbRest('web_app_sites?on_conflict=slug', { method: 'POST', body: row, prefer: 'resolution=ignore-duplicates,return=representation' });
    return Array.isArray(r) && r.length > 0;
  },
  async releaseUnpublished(slug) {
    await sbRest(`web_app_sites?slug=eq.${enc(slug)}&published_at=is.null`, { method: 'DELETE' });
  },
  async markPublished(slug, subscriptionId) {
    const now = new Date().toISOString();
    await sbRest(`web_app_sites?slug=eq.${enc(slug)}`, {
      method: 'PATCH',
      body: { published_at: now, taken_down_at: null, removed_at: null, stripe_subscription_id: subscriptionId, updated_at: now },
    });
  },
});

export async function liveEntitlementOf(userId: string, env: 'live' | 'test'): Promise<EntitlementRow | null> {
  const r = await sbRest(`web_app_entitlements?user_id=eq.${enc(userId)}&environment=eq.${env}&status=in.(active,trialing,past_due)&order=updated_at.desc&limit=1`);
  // A paid row wins; otherwise a free-group account gets the in-memory free entitlement (never stored).
  return entitlementOrFree(userId, r?.[0] ?? null, env);
}

export function liveWebPublishDeps(): WebPublishDeps {
  const environment = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!environment) throw new Error('STRIPE_WEBAPP_SECRET_KEY missing or unrecognised');
  const purchases = supabasePurchases();
  const owners = supabaseSiteOwners();
  const sites = liveWebSites();
  const iosTaken = makeIsTaken({
    pendingExists: async (s) => (await readPendingSite(s)) !== null,
    repoTaken: (s) => purchases.slugTaken(s),
    projectExists: vercelProjectExists,
    prefixInUse: async (s) => (await bucket().getFiles({ prefix: `${s}/`, maxResults: 1 }))[0].length > 0,
    urlServes,
  });
  return {
    environment,
    userOf: callerFrom,
    entitlementOf: (uid) => liveEntitlementOf(uid, environment),
    appStoreState: (uid) => appStoreStateOf(uid, environment),
    // Free never decides 'apple', so the guard's lookup leaves the Free read out (FREE_IS_WEB=1 adds no read and no failure point).
    webKind: (uid) => accountKind(uid, kindEnvOf(environment), withoutFree(liveKindDeps())),
    // Contacts unreadable (migration 032 missing): skip the check, otherwise free publish would 403 forever.
    phoneOnFile: async (uid) => { const s = await savedPhoneState(uid); return !!s.phone || !s.contactsOk; },
    sites,
    owners,
    isTaken: async (s) => (await iosTaken(s)) || !!(await owners.get(s)) || !!(await sites.get(s)),
    writePending: writePendingSite,
    publish: (slug, opts) => publishSite(slug, { ...opts, maxRedeploys: REQUEST_MAX_REDEPLOYS, ownerPublish: true }),
    readPending: readPendingSite,
    readPendingVersioned,
    clearDomainRemoval: (slug) => supabaseDomains().clearOwnerRemoved(slug),
    liftDomainRemoval: async (slug) => { await supabaseDomains().liftOwnerRemoved?.(slug); },
    rememberSlug: async (subId, slug) => { if (isFreeSubscriptionId(subId)) return; await stripeCall(`subscriptions/${enc(subId)}`, { 'metadata[site_slug]': slug }); },
    reuseDeleted: liveReuseDeleted(environment),
    now: () => Date.now(),
  };
}

/** H26 live wiring (asked only with REUSE_DELETED_ADDRESS=1). Reads fail by throwing, which the caller treats as "taken". */
export function liveReuseDeleted(environment: 'live' | 'test'): ReuseDeletedDeps {
  const owners = supabaseSiteOwners();
  return {
    ownerUser: authFactsOf,
    userGone: async (uid) => !(await userExists(uid)),
    hasDomain: async (s) => (await supabaseDomains().forSite(s)).length > 0,
    contentFree: async (s) =>
      (await readPendingSite(s)) === null &&
      (await bucket().getFiles({ prefix: `${s}/`, maxResults: 1 }))[0].length === 0 &&
      !(await supabasePurchases().slugTaken(s)),
    claimOwner: (s, uid, email, at) => owners.claim(s, uid, email, at),
    async takeRow(s, fromUserId, to) {
      if (to.environment !== environment) return false;
      const r = await sbRest(`web_app_sites?slug=eq.${enc(s)}&user_id=eq.${enc(fromUserId)}&environment=eq.${environment}&removed_at=not.is.null`, {
        method: 'PATCH', prefer: 'return=representation',
        body: movedRowPatch(to, new Date().toISOString()),
      });
      return Array.isArray(r) && r.length > 0;
    },
  };
}

/** A slow domain lookup must not stall the app's site load (the body just omits customDomain). */
export const DOMAIN_LOOKUP_MS = 3000;
function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error('domain lookup timed out')), ms); })]).finally(() => clearTimeout(t));
}

/**
 * The caller's web-app site (the web twin of /api/ios/site): { siteId, deployedUrl, siteData, active, version... }.
 * 404 no-site when nothing is bound (or it was removed); `active` is false once the subscription is not entitled
 * or the lapse job took the site down. Same body shape as the iOS lookup so the app's status and restore code runs unchanged.
 */
export async function runWebSiteLookup(
  deps: Pick<WebPublishDeps, 'environment' | 'userOf' | 'sites' | 'readPending'> & { subscriptionOf(userId: string): Promise<{ status: string } | null>;
    /** Optional: the site's custom domain; a failure here never fails the lookup. */
    domainOf?(slug: string): Promise<WebCustomDomain | null>;
  },
  ctx: { authorization?: unknown },
): Promise<WebPublishResult> {
  let caller: { id: string } | null;
  try { caller = await deps.userOf(ctx.authorization); } catch { return { status: 503, body: { error: 'temporarily-unavailable' } }; }
  if (!caller) return { status: 401, body: { error: ctx.authorization ? 'unauthorized' : 'auth-required' } };
  try {
    const site = await deps.sites.byUser(caller.id, deps.environment);
    if (!site || site.removed_at) return { status: 404, body: { error: 'no-site' } };
    const sub = await deps.subscriptionOf(caller.id);
    const active = !!sub && isEntitledStatus(sub.status) && !site.taken_down_at;
    const pending = await deps.readPending(site.slug);
    let domain: WebCustomDomain | null | undefined;
    if (deps.domainOf) {
      try { domain = await withDeadline(deps.domainOf(site.slug), DOMAIN_LOOKUP_MS); } catch (e) { console.error('[web-app/site] domain lookup failed:', (e as Error)?.message || e); domain = undefined; }
    }
    return { status: 200, body: siteBody(site.slug, pending, active, domain) };
  } catch (e) {
    console.error('[web-app/site] lookup failed:', (e as Error)?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }
}
