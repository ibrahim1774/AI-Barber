// iOS publish path: an App Store subscription, verified with Apple, entitles
// exactly one site slug. The first publish picks a slug nobody else uses and
// binds it to the purchase; every later publish (rename, edits) redeploys that
// same slug. Nobody without a currently active subscription for the purchase
// can change the site.
//
// Pure flow over injected deps so it is testable without Apple, Supabase, GCS
// or Vercel; liveDeps() wires the real ones for the api/ios/* handlers.
import type { WebsiteData } from '../../types.js';
import type { SiteFile } from '../render/pages.js';
import {
  publishSite,
  REQUEST_MAX_REDEPLOYS,
  renderPending,
  bucket,
  readPendingSite,
  readPendingVersioned,
  writePendingSite,
  adminVersionOf,
  casPending,
  versionOf,
  type PendingSite,
  type PublishOutcome,
  type SiteEditor,
  type VersionedPending,
} from '../publishSite.js';
import { VerifyFailure, isActive, lazyDefaultVerifier, type VerifiedTx } from './appleVerify.js';
import { livePublishTie, livePublishTieProbe, liveShopPurchases, type TieCheck } from '../account/mayTake.js';
import { sitesCountedFor } from '../account/sandboxTieRules.js';
import { guardMode, tableMissing, tryMarkPublishedOnce, tryRelease, tryReleaseForTakeover, tryTake, withAddressTaken, type GuardMode, type SitesDeps } from '../account/sites.js';
import { liveMaintenanceDeps, type MaintenanceDeps } from '../account/maintenance.js';
import { reportBlocked, type BlockReason } from '../account/blocked.js';
import { sandboxTakeoverCheck, sandboxTakeoverOn, type TakeoverRuleRefusal } from '../account/sandboxTakeover.js';
import { alertOwner } from '../webApp/emails.js';
import { webPublishInProgress } from '../account/webInflight.js';
import { supabaseDomains } from './domainsRepo.js';
import { ALL_OF_USER_LIMIT, supabasePurchases, type PurchaseRow, type PurchasesRepo } from './purchases.js';
import { createClient } from '@supabase/supabase-js';
import { chooseSlug, makeIsTaken, urlServes, vercelProjectExists } from './slug.js';
import { buildImageUrlMap, toPendingSiteData } from './pendingData.js';
import { stripLapsedLinks } from './tiers.js';
import { liveBindingOwner, liveEmailOf, otherAccountBody, type BindingOwner, type BindingOwnerOptions, type OtherAccountBody } from './ownership.js';
import { isDraftLogoFolder, logoProblem, configuredBucket } from '../logoUrl.js';
import { searchPagesOn } from '../pagesV2.js';
import { seoProblem, seoSanitize } from '../render/seoText.js';
import { guideCopySanitize, stampSeoGuides } from '../render/guidePages.js';
import { svcCopySanitize } from '../serviceCopy/prune.js';
import { MAX_BODY_BYTES, hasDataUrl, isObj, restoreImageUrls, validSiteData, validationProblem } from './siteShape.js';

export { buildImageUrlMap, toPendingSiteData };

export interface IosPublishInput {
  transactionId: string;
  siteData: WebsiteData;
  userId?: string | null;
  /**
   * The server `version` the app's copy was last synced to (GET-equivalent POST /api/ios/site,
   * or a publish response). Older than the last admin edit → 409 site-updated. Absent on app
   * builds from before versioning: those still publish (logged).
   */
  baseVersion?: number | null;
}

/** The stored site as the app sees it: the site lookup body, and `site` in a 409 site-updated. */
export interface IosSiteBody {
  siteId: string;
  deployedUrl: string | null;
  siteData: WebsiteData | null;
  active: boolean;
  /** Bumped on every stored write (owner publish or admin edit). 0 = stored before versioning. */
  version: number;
  editedBy: SiteEditor | null;
  /** ISO time of the write that produced `version`. */
  editedAt: string | null;
}

export type IosPublishResult =
  | {
      status: 200;
      body: { siteId: string; deployedUrl: string; republished: boolean; version: number; editedBy: SiteEditor; editedAt: string };
    }
  | { status: 409; body: { error: 'site-updated'; site: IosSiteBody } }
  | { status: 409; body: OtherAccountBody }
  | { status: 409; body: { error: 'account-has-site'; slug: string; reason?: 'web-account' | 'other-apple-id' | 'mixed'; /** The signed-in caller's OWN email (never anyone else's), so the app can say which account already has the plan. */ accountEmail?: string; /** web-account / mixed: false = the account's web plan has ended. Absent (address-conflict refusals, other-apple-id): treat as live. */ planLive?: boolean } }
  | { status: 409; body: { error: 'purchase-changed' } }
  | { status: 400 | 401 | 402 | 404 | 502 | 503; body: { error: string; reason?: string } };

export type IosSiteLookupResult =
  | { status: 200; body: IosSiteBody }
  | { status: 409; body: OtherAccountBody }
  | { status: 401 | 404 | 503; body: { error: string } };

/**
 * TEMPORARY COMPAT SWITCH (pay-then-sign-up, review M1). Env var IOS_ALLOW_ACCOUNTLESS_PUBLISH
 * ('1' or 'true'). DEFAULT OFF in code: a publish with NO Bearer is 401 `unauthorized` before anything
 * is written, so the only way to go live is verified payment + account. It is meant to be ON in
 * production DURING THE ROLLOUT (shipped builds up to 22 publish without a Bearer and would otherwise
 * never go live), then turned OFF and redeployed once build 23 is forced. While ON, any client holding
 * an active transactionId can go live with no account (payment is still verified).
 * Tests override it per request through PublishDeps.allowAccountlessPublish.
 */
export function accountlessPublishAllowed(): boolean {
  const v = (process.env.IOS_ALLOW_ACCOUNTLESS_PUBLISH || '').trim().toLowerCase();
  return v === '1' || v === 'true';
}

/**
 * REMOVED_REPUBLISH_FRESH=1 (H123, default off): a publish of a purchase whose owner took the site offline (removed_at) is a first publish
 * of its bound slug: the stored copy kept by the take offline (SAFE_TAKE_OFFLINE, or a purge that did not finish) is not adopted. No
 * admin-edit refusal, and neither its guide settings nor its live address are inherited. The version still counts up and the admin version
 * is still carried, so a stale second phone stays refused. Off: today's rules.
 */
export const removedRepublishFreshOn = (): boolean => process.env.REMOVED_REPUBLISH_FRESH === '1';

/**
 * SECOND_APPLE_ID_ADVICE=1 (H12, default off): the old one-site refusal (the account already holds a live site on another purchase, so a second
 * Apple ID's purchase is refused before the guard is reached) asks the one-site guard too, at ONE_SITE_GUARD=1 only. A guard refusal is recorded,
 * alerted and emailed under the guard's own rules (checkTie / reportBlocked: the letter only for a Production purchase, never for mixed unless BLOCKED_EMAIL_MIXED=1), and the
 * 409 gains the guard's `reason`, the caller's OWN `accountEmail` (Production only) and `planLive` (web-account / mixed). `slug` stays the old
 * answer's. Off, the guard at alert or off, no tie dep, or a guard that allows, cannot decide or throws: today's body, and the guard is not asked.
 * A purchase with its own bound address (an old accountless publish, which may be live) is never asked either: today's body, nothing recorded.
 */
export const secondAppleIdAdviceOn = (): boolean => process.env.SECOND_APPLE_ID_ADVICE === '1';

/**
 * FIRST_BIND_RETRY=1 (H15, default off). A first publish whose slug bind THROWS (a database error) gives back the address row it created in this
 * request, once a re-read of the purchase shows no slug bound (a bind that landed before the error, or a purchase that cannot be re-read, keeps
 * it); the answer is still 503 temporarily-unavailable. And at ONE_SITE_GUARD=1 the account's OWN Apple row that is unpublished, bound to no
 * purchase and under 5 minutes old (a first publish still in flight, or one that failed moments ago) is answered 503 temporarily-unavailable
 * (the app retries by itself; past 5 minutes the row is adopted) instead of 409 account-has-site reason other-apple-id, and is not recorded as a
 * blocked purchase. A first publish that went live after its own take succeeded, or of a purchase already bound, takes the row again when
 * marking it (`ensure`): a concurrent request of the same purchase (a double tap) may have given it back after its own bind threw. The
 * give-back and the re-take act at alert and 1 alike; the 503 acts only at 1 (at alert that row never refused). Off, or the guard off: today.
 */
export const firstBindRetryOn = (): boolean => process.env.FIRST_BIND_RETRY === '1';

export interface PublishDeps {
  /** Overrides the IOS_ALLOW_ACCOUNTLESS_PUBLISH env var (tests). */
  allowAccountlessPublish?: boolean;
  verify(transactionId: string): Promise<VerifiedTx>;
  repo: PurchasesRepo;
  isTaken(slug: string): Promise<boolean>;
  /** With `ifGeneration`: compare-and-set (throws a 412 PendingConflictError when the copy changed). */
  writePending(slug: string, p: PendingSite, opts?: { ifGeneration?: number | null }): Promise<void>;
  publish(slug: string, opts: { force: boolean }): Promise<PublishOutcome>;
  readPending(slug: string): Promise<PendingSite | null>;
  /** The stored copy with its GCS generation (compare-and-set). Absent: unconditional writes (older fakes). */
  readPendingVersioned?(slug: string): Promise<VersionedPending>;
  /**
   * The Supabase account behind a bearer token (null when the token is not valid; throws on an
   * outage). The only way a publish links the purchase to an account (e2e I6). Absent: no link.
   */
  userOf?(token: string): Promise<{ id: string } | null>;
  /** The email behind an account id, for the masked hint of a 409 purchase-other-account. */
  emailOf?(userId: string): Promise<string | null>;
  /**
   * Legacy / unlinked purchases (user_id null): which account owns the shop or site bound to the
   * purchase (an id, 'ambiguous', or null when nothing is attached). Absent: treated as null for a
   * publish, and as "not proven" for a site lookup (which never discloses a site without proof).
   * `opts.signedOut`: the signed-out compat publish (BINDING_OWNER_NO_SITES, lib/ios/ownership.ts).
   */
  bindingOwner?(row: PurchaseRow, opts?: BindingOwnerOptions): Promise<BindingOwner>;
  /** Finish this account's unfinished business move (moveIntent.ts). Best effort. */
  finishMove?(userId: string): Promise<unknown>;
  /**
   * ONE_SITE_GUARD: "may this account take this purchase?" (lib/account/mayTake.ts), asked before the purchase is tied to the account.
   * Absent, or the guard off: today's behaviour, nothing read.
   */
  tie?: TieCheck;
  /** The same question for an answer's wording only (no tie follows, so nothing is closed). Absent: `tie`. */
  tieProbe?: TieCheck;
  /** ONE_SITE_GUARD (tests): the mode. Absent: read from the environment. */
  guardMode?: () => GuardMode;
  /** ONE_SITE_GUARD (tests): the address table. Absent: the live one. */
  sites?: SitesDeps;
  /** ONE_SITE_GUARD (tests): is a web publish in progress for the account? Absent: the live lookup (lib/account/webInflight.ts). */
  webPublishInProgress?(uid: string, env: 'Production' | 'Sandbox'): Promise<boolean>;
  /**
   * The owner just republished a removed site: lift the owner-removed mark on this slug's detached
   * custom-domain rows, so the domain sweep may re-attach the still-paid domain. Best effort.
   */
  clearDomainRemoval?(slug: string): Promise<unknown>;
  /** Dry render before storing (lib/publishSite.ts renderPending). Throws on unrenderable data. */
  render?(p: Pick<PendingSite, 'siteData' | 'imageUrlMap'>): SiteFile[];
  /** SANDBOX_TAKEOVER (tests): overrides the env var (lib/account/sandboxTakeover.ts). Absent: read from the environment. */
  sandboxTakeover?: boolean;
  /**
   * SANDBOX_TAKEOVER only, read only when every other rule allows a takeover: the purchases the account's shops are tied to, each with its
   * environment (lib/account/mayTake.ts liveShopPurchases, the same reader mayTake asks). A shop tied to another purchase that is not Sandbox
   * (linked to the account or not), no reader, or a failed read: no takeover.
   */
  shopPurchases?(uid: string): Promise<{ original_transaction_id: string; environment: string | null }[]>;
  /**
   * The owner alert (lib/webApp/emails.ts alertOwner), sent when a publish is refused because the account already holds a site on a different
   * purchase (a different Apple ID), at most once per account per hour. Absent: no alert. Never changes the answer.
   */
  alert?(subject: string, lines: string[]): Promise<void>;
  /**
   * The alert's hourly claim across server instances (lib/account/maintenance.ts liveMaintenanceDeps: a maintenance_runs row named
   * `different-apple-id-alert:<account>`, claimed with a conditional update). Absent, a missing table or a failed claim: the in-memory limit only.
   */
  alertClaim?: MaintenanceDeps;
  now(): number;
}

/** The different-Apple-ID alert: at most one per account per hour, across instances (alertClaim), with an in-memory limit in front of it. */
export const DIFFERENT_APPLE_ID_ALERT_MS = 3600_000;
/** The alert never holds the 409 longer than this (claim, email lookup and send together); past it the answer goes out and the claim stays. */
export const DIFFERENT_APPLE_ID_ALERT_BUDGET_MS = 3000;
const lastDifferentAppleIdAlert = new Map<string, number>();
/** Tests only. */
export const resetDifferentAppleIdAlerts = () => lastDifferentAppleIdAlert.clear();

type AlertDeps = Pick<PublishDeps, 'alert' | 'alertClaim' | 'emailOf' | 'now'>;

/** The alert's statement of the SANDBOX_TAKEOVER rule (lib/account/sandboxTakeover.ts, plus publish's own-slug, shop-link and full-page checks). */
const SANDBOX_TAKEOVER_RULE = 'Sandbox purchase (for example the App Store review demo account). The takeover rule (SANDBOX_TAKEOVER=1): a new Sandbox purchase with no '
  + 'address of its own takes the account over only when every other purchase of the account is a Sandbox one, every one of them with a site has ended '
  + '(revoked, or expired over an hour ago; taken offline alone does not count), no shop of the account is tied to a purchase that is not a Sandbox one, '
  + `and the account has fewer than ${ALL_OF_USER_LIMIT} purchases.`;
const envName = (e: string | null | undefined) => (e ? e : 'unknown environment');
/** The alert's "takeover:" line for each answer of publish's takeover check that is not a takeover (owner alert only, never in a response). */
type TakeoverNo =
  | { refused: 'off' } | { refused: 'own-slug'; slug: string } | { refused: 'no-reader' } | { refused: 'full-page' }
  | { refused: 'shop-tie'; row: { original_transaction_id: string; environment: string | null } } | { refused: 'read-failed' }
  | TakeoverRuleRefusal;
const TAKEOVER_NO: { [K in TakeoverNo['refused']]: (r: Extract<TakeoverNo, { refused: K }>) => string } = {
  'off': () => 'not tried, SANDBOX_TAKEOVER is off.',
  'not-sandbox': () => 'not tried, this purchase is not a Sandbox one.',
  'own-slug': (r) => `refused, this purchase already has its own address (${r.slug}).`,
  'no-reader': () => 'refused, this server cannot read the account\'s purchases or shop links.',
  'full-page': () => `refused, the account has ${ALL_OF_USER_LIMIT} or more purchases (there may be more than were read).`,
  'other-not-sandbox': (r) => `refused, the account also has purchase ${r.row.original_transaction_id} (${envName(r.row.environment)}), which is not a Sandbox one.`,
  'none-bound': () => 'refused, no other purchase of the account has a site.',
  'bound-live': (r) => `refused, the account's Sandbox purchase ${r.row.original_transaction_id} has a site and has not ended (not revoked, not expired over an hour ago).`,
  'shop-tie': (r) => `refused, a shop of the account is tied to purchase ${r.row.original_transaction_id} (${envName(r.row.environment)}), which is not a Sandbox one.`,
  'read-failed': () => 'refused, the account\'s purchases or shop links could not be read.',
};
const takeoverNoText = (r: TakeoverNo): string => (TAKEOVER_NO[r.refused] as (x: TakeoverNo) => string)(r);

/** The alert's "answer:" line. `guardReason`: the one-site guard refused too (SECOND_APPLE_ID_ADVICE), so it recorded the refusal and, under its own rules, emails the barber. */
function differentAppleIdAnswerLine(environment: string, guardReason?: BlockReason): string {
  if (!guardReason) return 'answer: 409 account-has-site. Nothing was linked or published, and the barber is not emailed.';
  const emailed = environment === 'Production' && guardReason !== 'mixed';
  return `answer: 409 account-has-site, reason ${guardReason} (SECOND_APPLE_ID_ADVICE). Nothing was linked or published. The one-site guard recorded the refusal`
    + (emailed ? ' and sends the barber its one email about this purchase.' : '; the barber is not emailed.');
}

/** Best effort, never throws, never takes longer than DIFFERENT_APPLE_ID_ALERT_BUDGET_MS: the answer it precedes never changes. */
async function alertDifferentAppleId(deps: AlertDeps, uid: string, otid: string, environment: string, held: PurchaseRow, takeover: string, guardReason?: BlockReason): Promise<void> {
  if (!deps.alert) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<void>((resolve) => { timer = setTimeout(() => { console.error(`[ios/publish] different-Apple-ID alert: no answer within ${DIFFERENT_APPLE_ID_ALERT_BUDGET_MS} ms, the 409 goes out (the claim stays)`); resolve(); }, DIFFERENT_APPLE_ID_ALERT_BUDGET_MS); });
  try {
    await Promise.race([sendDifferentAppleIdAlert(deps, uid, otid, environment, held, takeover, guardReason), budget]);
  } catch (e: any) {
    console.error('[ios/publish] different-Apple-ID alert failed:', e?.message || e);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function sendDifferentAppleIdAlert(deps: AlertDeps, uid: string, otid: string, environment: string, held: PurchaseRow, takeover: string, guardReason?: BlockReason): Promise<void> {
  const now = deps.now();
  const last = lastDifferentAppleIdAlert.get(uid);
  if (last !== undefined && now - last < DIFFERENT_APPLE_ID_ALERT_MS) return;
  if (lastDifferentAppleIdAlert.size > 2000) lastDifferentAppleIdAlert.clear();
  lastDifferentAppleIdAlert.set(uid, now);
  // The durable claim: one instance per account per hour. "Older than" is now - 1 hour + 1 ms, so the window matches the in-memory one exactly.
  const claimName = `different-apple-id-alert:${uid}`;
  const nowIso = new Date(now).toISOString();
  let claimed = false;
  if (deps.alertClaim) {
    try {
      if (!(await deps.alertClaim.claim(claimName, nowIso, new Date(now - DIFFERENT_APPLE_ID_ALERT_MS + 1).toISOString()))) return; // alerted within the hour
      claimed = true;
    } catch (e: any) {
      // Missing table (migration 041) or a failed claim: the in-memory limit alone.
      if (!tableMissing(e)) console.error('[ios/publish] different-Apple-ID alert: claim failed, in-memory limit only:', e?.status ?? e?.message ?? e);
    }
  }
  let email = '(unknown)';
  try { email = (await deps.emailOf?.(uid))?.trim() || '(unknown)'; } catch { /* alert without it */ }
  try {
    await deps.alert!('Prime Barber: Apple purchase refused, the account has a site on a different Apple ID', [
      'where: ios/publish', `account: ${uid}`, `account email: ${email}`, `new purchase: ${otid} (${environment})`,
      `account's site: ${held.site_slug} on purchase ${held.original_transaction_id} (${held.environment})`,
      differentAppleIdAnswerLine(environment, guardReason),
      ...(environment === 'Sandbox' ? [SANDBOX_TAKEOVER_RULE, `takeover: ${takeover}`] : []),
      'At most one of these alerts per account per hour.',
    ]);
  } catch (e: any) {
    // Not sent: give both claims back, so the next refusal may try again.
    if (lastDifferentAppleIdAlert.get(uid) === now) lastDifferentAppleIdAlert.delete(uid);
    if (claimed) await deps.alertClaim!.release?.(claimName, nowIso).catch(() => {});
    console.error('[ios/publish] different-Apple-ID alert failed:', e?.message || e);
  }
}

/**
 * Phone publishes racing each other (a tap storm, a retry) re-decide on the fresh copy; each
 * attempt is a new version. Bounded: past this the publish answers 409 site-updated.
 */
export const PUBLISH_CAS_ATTEMPTS = 12;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The lookup / 409 body for a stored copy. */
function siteBody(slug: string, pending: PendingSite | null, active: boolean): IosSiteBody {
  return {
    siteId: slug,
    deployedUrl: pending?.deployedUrl || null,
    siteData: pending?.siteData ? restoreImageUrls(pending.siteData, pending.imageUrlMap || {}) : null,
    active,
    version: versionOf(pending),
    editedBy: pending?.editedBy ?? null,
    editedAt: pending?.editedAt ?? null,
  };
}

const VERIFY_STATUS = { 'not-found': 404, 'bad-bundle': 400, 'bad-product': 400, 'apple-unavailable': 503 } as const;

function validInput(input: unknown): input is IosPublishInput {
  if (!isObj(input)) return false;
  const { transactionId, siteData, userId, baseVersion } = input;
  if (typeof transactionId !== 'string' || !transactionId.trim()) return false;
  // Shape checks for everything the pending transform and renderers touch, so
  // a malformed payload is a 400 before anything is verified or written.
  if (!validSiteData(siteData)) return false;
  if (userId != null && typeof userId !== 'string') return false;
  if (baseVersion != null && !(Number.isInteger(baseVersion) && baseVersion >= 0)) return false;
  return true;
}

const badRequest = { status: 400 as const, body: { error: 'bad-request' } };
const unavailable = { status: 503 as const, body: { error: 'temporarily-unavailable' } };

/** Request context that is not part of the JSON body. */
export interface IosPublishContext {
  /** The Authorization header (Bearer <Supabase access token>), if the app sent one. */
  authorization?: unknown;
}

const bearer = (h: unknown): string => {
  const v = Array.isArray(h) ? h[0] : h;
  return (typeof v === 'string' ? v : '').replace(/^Bearer\s+/i, '').trim();
};

export async function runIosPublish(input: IosPublishInput, deps: PublishDeps, ctx: IosPublishContext = {}): Promise<IosPublishResult> {
  // Size + data-URL checks before anything else: the app must upload images
  // first and send URLs, never inline base64.
  let raw: string;
  try {
    raw = JSON.stringify(input ?? null);
  } catch {
    return badRequest;
  }
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return badRequest;
  if (!validInput(input)) return badRequest;
  // The web-origin marker is set by the web app only; a hand-made iOS request cannot turn the web-only page rules on.
  let sd = { ...input.siteData } as WebsiteData;
  delete (sd as { source?: unknown }).source;
  // SEO guide pages (plan 2026-11-29): the owner publish is one of the TWO places the switch is read (the other is the web publish flow, never the renderer). On: the stored
  // copy is stamped with `seoGuides` (seed fnv1a(slug), the same on every publish). Off: an owner publish removes the stamp, so the owner's next publish rolls the site back.
  const guideSeo = process.env.GUIDE_SEO_PAGES === '1';
  // A site that opted into the web page rules (extraPages.searchPages, lib/pagesV2.ts searchPagesOn) gets the same cleaning of the text
  // those rules read as a web draft save and a web publish (validateWebSnapshot): invalid seo.* and guides.* text is dropped (never a reason
  // to refuse), and service text is kept only when it is not model-written (svcCopySanitize with no signing secret or refs keeps no model
  // text: the iOS path never turns the service-text writer on). A site without the mark is not touched.
  if (searchPagesOn(sd)) {
    const seoStop = seoProblem(sd);
    if (seoStop) return badRequest;
    sd = svcCopySanitize(guideCopySanitize(seoSanitize(sd).siteData).siteData, { autoPublish: false, secret: null }).siteData as WebsiteData;
  } else if (guideSeo) {
    // A site that will carry the guide SEO stamp (below) gets its guide text cleaned the same way, even without the search-pages mark.
    sd = guideCopySanitize(sd).siteData;
  }
  if (hasDataUrl(sd)) return badRequest;
  // Build the pending payload up front: any shape problem surfaces here as a
  // 400, never after a slug has been bound.
  let imageUrlMap: Record<string, string>;
  let pendingData: WebsiteData;
  try {
    imageUrlMap = buildImageUrlMap(sd);
    pendingData = toPendingSiteData(sd, imageUrlMap);
  } catch {
    return badRequest;
  }
  // Same checks and dry render as an admin save (e2e I3): the stored copy is replaced BEFORE
  // the deploy renders it, so data the templates can't render (no contact, about.description
  // as a string from an old build, ...) would destroy the last good copy. Refused here, before
  // Apple is asked and before anything is written.
  const problem = validationProblem(sd);
  if (problem) {
    console.warn(`[ios/publish] refused before any write: ${problem}`);
    return badRequest;
  }
  // A logo is also bound to an upload folder: the anonymous draft folder the app uploaded it to, never a published
  // site's slug folder (validationProblem above already proved bucket, path shape, file type and size).
  if (sd.logo != null) {
    const logo = logoProblem(sd.logo, { bucketName: configuredBucket(), allowFolder: isDraftLogoFolder });
    if (logo) {
      console.warn(`[ios/publish] refused before any write: ${logo}`);
      // A logo that is otherwise valid but sits in a site (slug) folder, e.g. one set by an admin: say why, so the app can
      // ask for a re-upload instead of showing a generic failure. `error` stays 'bad-request' for old app builds.
      if (!logoProblem(sd.logo, { bucketName: configuredBucket() })) return { status: 400 as const, body: { error: 'bad-request', reason: 'logo-folder' } };
      return badRequest;
    }
  }
  try {
    (deps.render ?? renderPending)({ siteData: pendingData, imageUrlMap });
  } catch (e) {
    console.warn(`[ios/publish] refused before any write: the template can't render this: ${(e as Error)?.message || e}`);
    return badRequest;
  }

  let tx: VerifiedTx;
  // When Apple was asked: a revocation stored before this is superseded by an active answer.
  const checkedAt = deps.now();
  try {
    tx = await deps.verify(input.transactionId.trim());
  } catch (e) {
    if (e instanceof VerifyFailure) return { status: VERIFY_STATUS[e.code], body: { error: e.code } };
    console.error('[ios/publish] verify threw unexpectedly:', (e as Error)?.message || e);
    return { status: 503, body: { error: 'apple-unavailable' } };
  }
  if (!isActive(tx, deps.now())) return { status: 402, body: { error: 'subscription-inactive' } };
  // Phase 4 tiers, server-side so old app builds can't bypass it: the AI Barber Book link
  // needs the bookings entitlement and the Shop link the store one, by the verified
  // (latest) product. Any of the six products may publish.
  pendingData = stripLapsedLinks(pendingData, tx.productId);

  // Every repo call is keyed on Apple's originalTransactionId, never the
  // transactionId the app sent (renewals have new transactionIds).
  const otid = tx.originalTransactionId;
  // SANDBOX_TAKEOVER (H84, lib/account/sandboxTakeover.ts): the account's other bound purchases when this SANDBOX purchase may take the account
  // over (every other purchase of the account a Sandbox one, every bound one ended), else null. Read at most once (ALL the account's purchases,
  // with a slug or not), and only where a different-Apple-ID refusal is about to be answered. The same rules as mayTake's takeover: a full page
  // (ALL_OF_USER_LIMIT = APPLE_PURCHASES_PAGE) or a shop of the account tied to another purchase that is not Sandbox (one not linked to the
  // account included; read last, only when everything else allows) means no takeover. Switch off, a Production purchase, no reader or a failed
  // read: no takeover, so the refusal stands as today. Only a purchase with no slug of its own gets here (a true first bind).
  // The answer is the bound rows, or which rule said no (`refused`, named in the owner alert only; the same reads and the same order as before).
  type Takeover = { bound: PurchaseRow[]; refused?: undefined } | (TakeoverNo & { bound?: undefined });
  const takeoverSwitch = deps.sandboxTakeover ?? sandboxTakeoverOn();
  let takeoverRead: Promise<Takeover> | null = null;
  const takeoverOf = (uid: string): Promise<Takeover> => (takeoverRead ??= (async (): Promise<Takeover> => {
    if (!takeoverSwitch) return { refused: 'off' };
    if (tx.environment !== 'Sandbox') return { refused: 'not-sandbox' };
    if (!deps.repo.allOfUser || !deps.shopPurchases) return { refused: 'no-reader' };
    try {
      const rows = await deps.repo.allOfUser(uid);
      if (rows.length >= ALL_OF_USER_LIMIT) return { refused: 'full-page' };
      const rule = sandboxTakeoverCheck(otid, tx.environment, rows, deps.now());
      if (!rule.bound) return rule;
      const tie = (await deps.shopPurchases(uid)).find((p) => p.original_transaction_id !== otid && p.environment !== 'Sandbox');
      if (tie) return { refused: 'shop-tie', row: tie };
      return { bound: rule.bound };
    } catch (e: any) {
      console.error(`[ios/publish] ${otid}: sandbox takeover: the account's purchases or shop links could not be read, refused as before:`, e?.message || e);
      return { refused: 'read-failed' };
    }
  })());
  try {
    const row = await deps.repo.upsertVerified(tx, { checkedAt });

    // Account ownership (plan 2026-10-26: a subscription moves only through /api/ios/transfer). The body's
    // userId is never trusted; only a verified Supabase bearer identifies the caller.
    //  - Purchase linked (user_id set): only that account may publish. No/invalid token: 401. Another
    //    account (the same Apple ID under a second email): 409 purchase-other-account, nothing written.
    //  - Purchase not linked yet: a signed-in caller links it (conditional in SQL, so of two racing
    //    accounts exactly one wins; the loser gets the 409). A legacy row with a slug already bound
    //    is linked only by the account that owns that shop/site. A publish with no account at all
    //    keeps the old behaviour (fresh bind), the first signed-in publish or Restore links it later.
    const token = bearer(ctx.authorization);
    let caller: string | null = null;
    let authDown = false;
    if (token && deps.userOf) {
      try {
        const user = await deps.userOf(token);
        if (user?.id && UUID_RE.test(user.id)) caller = user.id;
      } catch (e: any) {
        authDown = true;
        console.warn(`[ios/publish] ${otid}: account lookup failed:`, e?.message || e);
      }
    }
    if (!caller && typeof input.userId === 'string' && input.userId) {
      console.log(`[ios/publish] ${otid}: body userId ignored (only a verified bearer links an account)`);
    }
    if (row.user_id) {
      if (authDown) return unavailable;
      if (!caller) return { status: 401, body: { error: 'unauthorized' } };
      // An unfinished business move of this caller (intent row) is finished first; best effort, never blocks a publish.
      if (caller === row.user_id && deps.finishMove) await deps.finishMove(caller).catch(() => {});
      if (caller !== row.user_id) {
        console.warn(`[ios/publish] ${otid}: linked to another account; refused`);
        return { status: 409, body: await otherAccountBody(deps.emailOf, row.user_id, row) };
      }
    } else if (!caller) {
      // Unlinked and no verified account. Pay-then-sign-up: going live needs an account, so this is a
      // 401 before anything is written. (The compat flag keeps the old fresh-bind for shipped builds.)
      if (authDown) return unavailable;
      if (!(deps.allowAccountlessPublish ?? accountlessPublishAllowed())) {
        return { status: 401, body: { error: 'unauthorized' } };
      }
      // COMPAT (REMOVE-AFTER-APP-SHIPS): a slug that already belongs to someone's shop/site is
      // republished only by that account (a bare transactionId proves nothing). A true first publish
      // (no slug, or nobody attached) still fresh-binds below.
      if (row.site_slug && deps.bindingOwner) {
        // H115: signed out, a `sites` row still counts (BINDING_OWNER_NO_SITES drops it for signed-in callers only).
        const owner = await deps.bindingOwner(row, { signedOut: true });
        if (owner) {
          console.warn(`[ios/publish] ${otid}: bound slug belongs to an account, request has none; refused`);
          return { status: 401, body: { error: 'unauthorized' } };
        }
      }
    } else {
      // Unlinked + signed in: link -> bind -> write -> deploy, all in this request; every refusal below
      // happens BEFORE the first write (the link itself is the first).
      // A bound slug that already belongs to someone else's shop/site is theirs to claim, not this caller's.
      const owner = row.site_slug && deps.bindingOwner ? await deps.bindingOwner(row) : null;
      if (owner && owner !== caller) {
        console.warn(`[ios/publish] ${otid}: the shop/site bound to this purchase belongs to another account; refused`);
        return { status: 409, body: await otherAccountBody(deps.emailOf, owner === 'ambiguous' ? null : owner, row) };
      }
      // One site per account: an account that already holds a different live site cannot take a second.
      if (deps.repo.liveSitesOfUser) {
        // SANDBOX_TIE_RULES (H3 b): a Sandbox site never refuses a Production purchase. Off: every site counts, as before.
        const mine = sitesCountedFor(await deps.repo.liveSitesOfUser(caller), tx.environment).find((r) => r.original_transaction_id !== otid && r.site_slug);
        // Only a purchase with no slug yet takes over: a bound one keeps its own slug, so the account's address row would stay on the old one.
        // A purchase with a slug of its own is never asked (no read), as before; with the switch off the check reads nothing.
        const takeover: Takeover | null = !mine ? null : row.site_slug ? (takeoverSwitch ? { refused: 'own-slug', slug: row.site_slug } : { refused: 'off' }) : await takeoverOf(caller);
        if (mine && takeover?.bound) {
          console.warn(`[ios/publish] ${otid}: SANDBOX_TAKEOVER: every other purchase of the account with a site is an ended Sandbox one; this Sandbox purchase takes over`);
        } else if (mine) {
          console.warn(`[ios/publish] ${otid}: account already owns a different site; refused`);
          const advice = await secondAppleIdAdvice(deps, caller, otid, tx.environment, row.site_slug);
          await alertDifferentAppleId(deps, caller, otid, tx.environment, mine, takeoverNoText(takeover as TakeoverNo), advice.reason);
          return { status: 409, body: { error: 'account-has-site', slug: mine.site_slug as string, ...advice } };
        }
      }
      // ONE_SITE_GUARD: a web or mixed account, or an account whose address sits on another purchase, never takes this purchase. Asked after
      // every refusal above (today's answers win) and before the write; a republish by an already-linked purchase never gets here.
      if (deps.tie) {
        const t = await deps.tie(caller, otid, 'ios/publish');
        if (t.action === 'unavailable') return unavailable;
        // 409 account-has-site is what builds handle. `reason` says why; the slug is the account's own address, '' when it has none (never an invented site).
        if (t.action === 'refuse') return { status: 409, body: { error: 'account-has-site', slug: t.slug, reason: t.reason, ...(await ownEmail(deps, caller, tx.environment)), ...(t.planLive !== undefined ? { planLive: t.planLive } : {}) } };
      }
      let linked = false;
      try {
        linked = await deps.repo.setUserIfUnlinked(otid, caller);
      } catch (e: any) {
        // Fail closed: going live without the link would leave a paid site no account owns.
        console.error(`[ios/publish] ${otid}: account link failed:`, e?.message || e);
        return unavailable;
      }
      if (!linked) {
        const again = await deps.repo.get(otid);
        if (again?.user_id && again.user_id !== caller) {
          return { status: 409, body: await otherAccountBody(deps.emailOf, again.user_id, again) };
        }
      }
    }

    // "republished" means the site was live before; any bound slug is force-deployed.
    const republished = !!row.published_at;
    let slug: string;
    let force: boolean;
    const wasBound = !!row.site_slug;
    // REMOVED_REPUBLISH_FRESH (H123): the owner took this site offline, so this publish does not build on the kept copy (see removedRepublishFreshOn).
    const fresh = wasBound && !!row.removed_at && removedRepublishFreshOn();
    // ONE_SITE_GUARD (off = nothing below runs and nothing new is read or written). Only a first bind by a signed-in caller takes the
    // account's address row; a bound slug is permanent, so a republish never touches the table (apart from stamping the first publish).
    const mode = deps.guardMode ? deps.guardMode() : guardMode();
    // FIRST_BIND_RETRY: this request's own take of the account's address row succeeded (in the bind attempt that ended the loop below).
    let tookOwnRow = false;
    if (row.site_slug) {
      // Bound slug is permanent, whatever the shop is now called.
      slug = row.site_slug;
      force = true;
    } else {
      force = false;
      // Two attempts (e2e M10): when another purchase binds the same name at the same moment,
      // the loser (still unbound) picks again inside this request (the taken name now shows as
      // taken, so it gets a suffix) instead of answering 503 for the app to retry.
      let bound: string | null = null;
      for (let attempt = 0; attempt < 2 && !bound; attempt++) {
        let candidate: string;
        try {
          candidate = await chooseSlug(sd.shopName, tx.environment, caller ? withAddressTaken(deps.isTaken, mode, deps.sites) : deps.isTaken);
        } catch (e) {
          if ((e as Error)?.message === 'slug-exhausted') return { status: 503, body: { error: 'slug-exhausted' } };
          throw e;
        }
        // The account's one address, taken BEFORE the slug is bound to the purchase.
        let created = false;
        tookOwnRow = false;
        if (caller && mode !== 'off') {
          // FIRST_BIND_RETRY (H15): the slug of the account's own unpublished Apple row that no purchase holds and that is under 5 minutes old.
          let retrySlug: string | null = null;
          let took = await tryTake(caller, tx.environment, candidate, 'apple', mode, deps.sites);
          if (took.kind === 'refused' && took.existing && !took.existing.published_once) {
            // This account's own UNPUBLISHED row. It is released and re-taken (adopted) only when that is safe:
            //  - a WEB row (a failed first web publish, B1): only when no web publish is in progress that could still finish and claim it. In progress =
            //    refused below like any other address (1: 409 account-has-site, reason web-account; the barber retries after the web publish settles, or it
            //    gave up and released the row; alert: recorded, the publish goes on as today). An unreadable lookup counts as in progress.
            //  - an APPLE row bound to no purchase (B3b): only when it is older than 5 minutes (two simultaneous requests for one purchase must not release
            //    each other's fresh row). A failed purchase lookup is unavailable (503) in 1, not adoptable in alert.
            const ex = took.existing;
            let adopt = false;
            if (ex.holder === 'web') {
              adopt = !(await (deps.webPublishInProgress ?? webPublishInProgress)(caller, tx.environment));
            } else {
              let bound: unknown;
              try { bound = await deps.repo.findBySlug?.(ex.slug); }
              catch (e: any) {
                console.error(`[ios/publish] ${otid}: purchase lookup for an unbound address row failed:`, e?.message || e);
                if (mode === 'enforce') return unavailable;
                bound = undefined;
              }
              adopt = bound === null && !!ex.taken_at && Date.now() - Date.parse(ex.taken_at) > 5 * 60_000;
              if (bound === null && !adopt && !!ex.taken_at && Number.isFinite(Date.parse(ex.taken_at))) retrySlug = ex.slug;
            }
            if (adopt) {
              await tryRelease(caller, tx.environment, ex.slug, mode, deps.sites);
              took = await tryTake(caller, tx.environment, candidate, 'apple', mode, deps.sites);
            }
          }
          // SANDBOX_TAKEOVER: the account's Sandbox Apple row sits on one of its ended Sandbox purchases. It moves to this purchase as for a first
          // purchase (deleted, then taken again for the new slug), in alert and 1 alike. Off, or anything else: the refusal below as today.
          if (took.kind === 'refused' && took.existing?.holder === 'apple' && took.existing.environment === 'Sandbox') {
            const ex = took.existing;
            if ((await takeoverOf(caller)).bound?.some((p) => p.site_slug === ex.slug) && (await tryReleaseForTakeover(caller, ex.slug, mode, deps.sites))) {
              console.warn(`[ios/publish] ${otid}: SANDBOX_TAKEOVER: the account's Sandbox address ${ex.slug} (an ended Sandbox purchase) moves to this purchase`);
              took = await tryTake(caller, tx.environment, candidate, 'apple', mode, deps.sites);
            }
          }
          if (took.kind === 'unavailable') return unavailable;
          if (took.kind === 'ok') { created = took.created; tookOwnRow = true; }
          if (took.kind === 'refused') {
            // A concurrent request for THIS purchase took the row and bound its slug first: publish onto that slug.
            const raced = took.existing?.holder === 'apple' ? await deps.repo.get(otid) : null;
            if (raced?.site_slug && raced.site_slug === took.existing?.slug) { bound = raced.site_slug; break; }
            // The slug is held by ANOTHER account's row. isTaken now knows that, so the next attempt picks another; in alert mode nothing changes from today.
            if (!took.existing && mode === 'enforce') { console.warn(`[ios/publish] ${otid}: ${candidate} is held by another account's address row; choosing again`); continue; }
            // FIRST_BIND_RETRY (H15): that row is a first publish still in flight or one that failed moments ago (a bind error, a crash after the take),
            // not a site on a different Apple ID: 503 (the app retries by itself; past 5 minutes the row is adopted), never recorded as a blocked purchase.
            if (mode === 'enforce' && retrySlug && took.existing?.holder === 'apple' && took.existing.slug === retrySlug && firstBindRetryOn()) {
              console.warn(`[ios/publish] ${otid}: FIRST_BIND_RETRY: the account's own address ${retrySlug} is an unpublished first publish under 5 minutes old with no purchase bound; 503, retry`);
              return unavailable;
            }
            // The account holds another address (a web site, or one on a different purchase). Recorded and alerted (never emailed: the purchase is already the account's).
            if (took.existing) await reportBlocked({ otid, uid: caller, reason: took.existing.holder === 'web' ? 'web-account' : 'other-apple-id', slug: took.existing.slug, environment: tx.environment, email: false, enforcing: mode === 'enforce', outcome: mode === 'enforce' ? "yes, the publish was refused (409 account-has-site); the purchase is already the account's" : 'no (alert mode), the publish went ahead as before', where: 'ios/publish address' });
            if (mode === 'enforce' && took.existing) return { status: 409, body: { error: 'account-has-site', slug: took.existing.slug, reason: took.existing.holder === 'web' ? 'web-account' : 'other-apple-id', ...(await ownEmail(deps, caller, tx.environment)) } };
          }
        }
        let won: boolean;
        try {
          won = await deps.repo.bindSlug(otid, candidate);
        } catch (e) {
          // FIRST_BIND_RETRY (H15): a bind that threw gives back the row this request created, so the retry is a plain first publish. Only when a
          // re-read shows no slug bound: a bind that landed before the error keeps its row, and an unreadable purchase keeps it too (no guess).
          if (created && caller && firstBindRetryOn()) {
            let unbound = false;
            try { const now = await deps.repo.get(otid); unbound = !!now && now.site_slug == null; } catch { /* unknown: keep the row */ }
            if (unbound) await tryRelease(caller, tx.environment, candidate, mode, deps.sites);
            else console.warn(`[ios/publish] ${otid}: FIRST_BIND_RETRY: the bind of ${candidate} failed and the purchase shows a slug or could not be read; the address row is kept`);
          }
          throw e;
        }
        if (won) {
          bound = candidate;
          break;
        }
        // Lost the bind: give back the row this request created (the retry takes its own).
        if (created && caller) await tryRelease(caller, tx.environment, candidate, mode, deps.sites);
        // A concurrent request for THIS purchase bound first: publish onto its slug.
        const again = await deps.repo.get(otid);
        if (again?.site_slug) bound = again.site_slug;
        else console.warn(`[ios/publish] ${otid}: ${candidate} was bound by another purchase meanwhile${attempt === 0 ? '; choosing again' : ''}`);
      }
      if (!bound) return { status: 503, body: { error: 'slug-bind-failed' } };
      slug = bound;
    }

    // Compare-and-set on the stored copy (e2e I1): read it with its generation, decide, write
    // only if nobody wrote in between. A lost race re-reads and decides again on the fresh copy:
    // an admin edit that landed meanwhile is caught by the same 409 rule as one that landed
    // before (the phone gets the server copy to adopt; nothing is overwritten), while another
    // owner publish of this purchase (a tap storm, a retry) is simply the copy this one builds
    // on, as the next version. Version numbers are never reused.
    const io = { readPending: deps.readPending, writePending: deps.writePending, readPendingVersioned: deps.readPendingVersioned };
    type Refusal = { status: 409; body: { error: 'site-updated'; site: IosSiteBody } } | typeof badRequest;
    const cas = await casPending<Refusal | null>(slug, io, (previous) => {
      if (wasBound && !fresh) {
        // Admin edits (lib/admin/sites.ts) must never be silently overwritten by a phone that
        // missed the sync: a publish based on a copy older than the last admin edit is refused
        // with the server copy so the app can adopt it. Only after Apple verified the caller.
        const lastAdmin = adminVersionOf(previous);
        if (input.baseVersion == null) {
          // No baseVersion (an app record from before versioning) counts as 0: refused only while
          // the stored copy itself is an admin edit. A copy with no version never refuses.
          console.warn(`[ios/publish] ${slug}: publish without baseVersion; stored v${versionOf(previous)} by ${previous?.editedBy || 'unknown'}`);
          if (previous?.editedBy === 'admin' && versionOf(previous) > 0) {
            console.warn(`[ios/publish] ${slug}: no baseVersion over admin v${versionOf(previous)}: site-updated`);
            return { stop: { status: 409, body: { error: 'site-updated', site: siteBody(slug, previous, true) } } };
          }
        } else if (input.baseVersion < lastAdmin) {
          console.warn(`[ios/publish] ${slug}: baseVersion ${input.baseVersion} < admin v${lastAdmin}: site-updated`);
          return { stop: { status: 409, body: { error: 'site-updated', site: siteBody(slug, previous, true) } } };
        }
      }
      const stored = stampSeoGuides(pendingData, guideSeo, slug, fresh ? null : previous?.siteData);
      // The slug is known now, so the stamped copy (seed = fnv1a(slug)) is dry-rendered exactly as it will be stored: with the switch on, a throw in the guide code refuses here, before the write.
      if (guideSeo) {
        try { (deps.render ?? renderPending)({ siteData: stored, imageUrlMap }); } catch (e) {
          console.warn(`[ios/publish] ${slug}: refused before the write: the stamped copy can't render: ${(e as Error)?.message || e}`);
          return { stop: badRequest };
        }
      }
      const next: PendingSite = {
        siteId: slug,
        existingSiteId: null,
        siteData: stored,
        imageUrlMap,
        timestamp: deps.now(),
        version: versionOf(previous) + 1,
        editedBy: 'owner',
        editedAt: new Date(deps.now()).toISOString(),
      };
      // Carried forward so a stale phone is still refused after the owner adopted the admin edit.
      const carriedAdmin = adminVersionOf(previous);
      if (carriedAdmin) next.adminVersion = carriedAdmin;
      // Keep the last live URL so a failed redeploy doesn't lose it for the site lookup. Not for a site its owner took offline (REMOVED_REPUBLISH_FRESH):
      // nothing of it is live, and the lookup answers 404 no-site until this publish succeeds.
      if (previous?.deployedUrl && !fresh) next.deployedUrl = previous.deployedUrl;
      return { write: next, result: null };
    }, PUBLISH_CAS_ATTEMPTS);
    if (cas.result) return cas.result;
    if (!cas.written) {
      // The copy kept changing under this publish: hand the app the latest copy to adopt.
      console.warn(`[ios/publish] ${slug}: the stored copy kept changing; site-updated`);
      return { status: 409, body: { error: 'site-updated', site: siteBody(slug, await deps.readPending(slug), true) } };
    }
    const pending = cas.written;

    const outcome = await deps.publish(slug, { force });
    if (!outcome.ok) {
      console.error(`[ios/publish] ${slug}: publish failed (${outcome.reason}) ${outcome.error || ''}`);
      return { status: 502, body: { error: 'publish-failed', reason: outcome.reason } };
    }

    // The site is live. If stamping fails, the sweeper reconciles it (its
    // publish is idempotent); a 503 here would only make the app redeploy.
    // Conditional on the caller still owning the purchase and slug: a transfer may have moved it while
    // this publish was deploying (the re-read below then puts the site back offline).
    const only = caller ? { userId: caller, slug } : undefined;
    await deps.repo.markPublished(otid, only).catch((e) =>
      console.error(`[ios/publish] ${slug}: live but markPublished failed:`, e?.message || e));
    // ONE_SITE_GUARD: the first publish went live, so the address row now counts as published (never throws; no-op with the guard off).
    // FIRST_BIND_RETRY: a concurrent request of this purchase whose bind threw may have given back the row this request took (a double tap),
    // so the row is taken again here and marked (`ensure`). That request may also have bound the slug and then failed before this mark (a failed
    // deploy), so a first publish of an already bound purchase ensures its row too. Not after a take that was refused (the alert-mode publish
    // that goes on past another address of the account): nothing new is taken or reported there. An ensure that finds the account's row is a
    // web row records `mixed` (two sites), as the web publish's own ensure does.
    if (caller && !republished) await tryMarkPublishedOnce(caller, tx.environment, slug, mode, deps.sites, firstBindRetryOn() && (tookOwnRow || wasBound) ? 'apple' : undefined);

    // A bound slug was just force-redeployed with real content, so it no longer
    // shows the offline page (the resubscribe path). Cleared on every bound
    // republish, not only when the row we read had the flag: a sweep takedown
    // can land between that read and this deploy. Best effort: if it fails, the
    // sweep's restore pass redeploys the same content and clears it.
    if (force) {
      // An owner who removed the site (removed_at, 017) and now publishes from the app on purpose
      // brings it back with the content they just sent (the purchase and slug are still theirs). The
      // clear is conditional on the stamp this publish saw, so a removal that landed while it ran
      // keeps its mark, and then the site stays flagged taken down too.
      let removedMeanwhile = false;
      if (row.removed_at && deps.repo.clearRemoved) {
        try {
          await deps.repo.clearRemoved(otid, row.removed_at);
          removedMeanwhile = !!(await deps.repo.get(otid))?.removed_at;
        } catch (e: any) {
          removedMeanwhile = true;
          console.error(`[ios/publish] ${slug}: live but clearRemoved failed:`, e?.message || e);
        }
      }
      // Lift the paid domain's owner-removed mark on every successful bound publish while no removal
      // is stamped (idempotent; only detached rows marked owner-removed for this slug), and only
      // while the purchase is still the caller's (a Move may have won). A failure here is retried by
      // the next publish, because removed_at is already null by then and the branch above is skipped.
      if (!removedMeanwhile && deps.clearDomainRemoval) {
        const now = await deps.repo.get(otid).catch(() => null);
        if (now && !now.removed_at && (!caller || now.user_id === caller)) {
          await deps.clearDomainRemoval(slug).catch((e: any) =>
            console.error(`[ios/publish] ${slug}: live but clearDomainRemoval failed (the next publish retries):`, e?.message || e));
        }
      }
      if (!removedMeanwhile) {
        await deps.repo.clearTakenDown(otid, only).catch((e) =>
          console.error(`[ios/publish] ${slug}: live but clearTakenDown failed:`, e?.message || e));
      }
    }

    // A subscription transfer that won the compare-and-set while this publish was deploying moved the
    // whole business (purchase, slug, site copy) to another account: the site stays live and is theirs, so
    // nothing is taken offline. This caller's publish is reported as superseded.
    if (caller) {
      const after = await deps.repo.get(otid);
      if (after && after.user_id !== caller) {
        console.warn(`[ios/publish] ${otid}: purchase moved during the publish`);
        return { status: 409, body: { error: 'purchase-changed' } };
      }
    }

    return { status: 200, body: { siteId: slug, deployedUrl: outcome.deployedUrl, republished, version: pending.version, editedBy: 'owner', editedAt: pending.editedAt } };
  } catch (e) {
    console.error(`[ios/publish] ${otid}: unexpected error:`, (e as Error)?.message || e);
    return unavailable;
  }
}

/**
 * SECOND_APPLE_ID_ADVICE (H12, see secondAppleIdAdviceOn): the guard's refusal fields for the old one-site 409, or {} (today's body). Asked only
 * with the switch on and ONE_SITE_GUARD=1 (at alert the guard would record "tied as before", which is false here). Never throws, never a 503.
 * `ownSlug`: the purchase's own bound address. A purchase that has one (for example an old accountless publish that is still live) is not an
 * unused subscription, so it is never asked: {} (today's body, nothing recorded, no letter), the same rule as the takeover's own-slug case.
 */
async function secondAppleIdAdvice(
  deps: Pick<PublishDeps, 'tie' | 'tieProbe' | 'emailOf' | 'guardMode'>, caller: string, otid: string, environment: string, ownSlug: string | null,
): Promise<{ reason?: BlockReason; accountEmail?: string; planLive?: boolean }> {
  if (ownSlug) return {};
  if (!secondAppleIdAdviceOn() || !deps.tie || (deps.guardMode ? deps.guardMode() : guardMode()) !== 'enforce') return {};
  try {
    const t = await (deps.tieProbe ?? deps.tie)(caller, otid, 'ios/publish');
    if (t.action !== 'refuse') return {};
    return { reason: t.reason, ...(await ownEmail(deps, caller, environment)), ...(t.planLive !== undefined ? { planLive: t.planLive } : {}) };
  } catch (e: any) {
    console.error(`[ios/publish] ${otid}: SECOND_APPLE_ID_ADVICE: the one-site guard could not be asked, today's answer:`, e?.message || e);
    return {};
  }
}

/** The authenticated caller's own email for a refusal body (empty object when unknown; never throws). Only ever the caller's own account. */
async function ownEmail(deps: Pick<PublishDeps, 'emailOf'>, caller: string, environment: string): Promise<{ accountEmail?: string }> {
  if (environment !== 'Production') return {}; // Sandbox purchases never carry the account email (same rule as the letter)
  try { const e = await deps.emailOf?.(caller); return e ? { accountEmail: e } : {}; } catch { return {}; }
}

async function anonymousSiteLookup(
  transactionId: string,
  deps: Pick<PublishDeps, 'verify' | 'repo'>,
): Promise<IosSiteLookupResult> {
  let tx: VerifiedTx;
  try {
    tx = await deps.verify(transactionId);
  } catch (e) {
    if (e instanceof VerifyFailure) {
      return { status: e.code === 'apple-unavailable' ? 503 : 404, body: { error: e.code } };
    }
    console.error('[ios/site] verify threw unexpectedly:', (e as Error)?.message || e);
    return { status: 503, body: { error: 'apple-unavailable' } };
  }
  try {
    const row = await deps.repo.get(tx.originalTransactionId);
    if (!row || (!row.user_id && !row.site_slug)) return { status: 404, body: { error: 'no-site' } };
    return { status: 401, body: { error: 'auth-required' } };
  } catch (e) {
    console.error(`[ios/site] ${tx.originalTransactionId}: unexpected error:`, (e as Error)?.message || e);
    return unavailable;
  }
}

/**
 * The site bound to a purchase, for Restore / sign-in on a new phone. The caller must be signed in
 * (401 otherwise) and must be the account the purchase is linked to: a purchase linked to another
 * account answers 409 purchase-other-account (masked hint only, no site data). A legacy unlinked
 * purchase is linked to the caller only when the caller owns the shop/site bound to it (else 409).
 */
export async function runIosSiteLookup(
  transactionId: string,
  deps: Pick<PublishDeps, 'verify' | 'repo' | 'readPending' | 'now'> & Partial<Pick<PublishDeps, 'userOf' | 'emailOf' | 'bindingOwner' | 'tie'>>,
  ctx: IosPublishContext = {},
): Promise<IosSiteLookupResult> {
  const token = bearer(ctx.authorization);
  // No Authorization header at all (build 22 and earlier, or a signed-out phone): there is no
  // unauthenticated read of site data, ever. Apple is asked so the answer can still tell the
  // phone whether it is blocked: no purchase row, or an unlinked row with no site -> 404 `no-site`
  // (nothing is bound elsewhere, a first publish may proceed; no data at all); anything else -> 401
  // `auth-required` (sign in / send the token). Build 22's checkBound maps 404 to "not bound" and 401
  // to "unknown", so this is what lets its first publish through.
  if (!token || !deps.userOf) return anonymousSiteLookup(transactionId, deps);
  let caller: string | null = null;
  try {
    const user = await deps.userOf(token);
    if (user?.id && UUID_RE.test(user.id)) caller = user.id;
  } catch (e: any) {
    console.error('[ios/site] account lookup failed:', e?.message || e);
    return unavailable;
  }
  if (!caller) return { status: 401, body: { error: 'unauthorized' } };

  let tx: VerifiedTx;
  try {
    tx = await deps.verify(transactionId);
  } catch (e) {
    if (e instanceof VerifyFailure) {
      return { status: e.code === 'apple-unavailable' ? 503 : 404, body: { error: e.code } };
    }
    console.error('[ios/site] verify threw unexpectedly:', (e as Error)?.message || e);
    return { status: 503, body: { error: 'apple-unavailable' } };
  }
  try {
    let row = await deps.repo.get(tx.originalTransactionId);
    if (!row) return { status: 404, body: { error: 'no-site' } };
    if (!row.user_id) {
      // Legacy purchase from before ownership: nothing to show or link when no site is bound.
      if (!row.site_slug) return { status: 404, body: { error: 'no-site' } };
      // No disclosure without proof: only the account that owns the shop/site bound to it may link it.
      // M2: a legacy accountless site (nothing attached, owner null) is linked by the first signed-in
      // Restore, exactly as publish does (the atomic link below decides a race); an owner who is
      // someone else, or 'ambiguous', is a 409.
      if (!deps.bindingOwner) return { status: 409, body: await otherAccountBody(deps.emailOf, null, row) }; // not provable
      const owner = await deps.bindingOwner(row);
      if (owner && owner !== caller) {
        return { status: 409, body: await otherAccountBody(deps.emailOf, owner && owner !== 'ambiguous' ? owner : null, row) };
      }
      // ONE_SITE_GUARD: Restore never ties a purchase the account may not take: 404 no-site (as if nothing is bound), 503 when it cannot be decided.
      if (deps.tie) {
        const t = await deps.tie(caller, row.original_transaction_id, 'ios/site');
        if (t.action === 'unavailable') return unavailable;
        if (t.action === 'refuse') return { status: 404, body: { error: 'no-site' } };
      }
      if (!(await deps.repo.setUserIfUnlinked(row.original_transaction_id, caller))) {
        row = (await deps.repo.get(row.original_transaction_id)) ?? row; // lost the race: re-decide below
      } else {
        row = { ...row, user_id: caller };
      }
    }
    if (row.user_id !== caller) return { status: 409, body: await otherAccountBody(deps.emailOf, row.user_id, row) };
    if (!row.site_slug) return { status: 404, body: { error: 'no-site' } };
    // The owner took this site offline (removed_at): to the app it is as if nothing is published, so
    // a new draft binds fresh and a publish (which clears removed_at) is not blocked as "elsewhere".
    if (row.removed_at) return { status: 404, body: { error: 'no-site' } };
    const pending = await deps.readPending(row.site_slug);
    return { status: 200, body: siteBody(row.site_slug, pending, isActive(tx, deps.now())) };
  } catch (e) {
    console.error(`[ios/site] ${tx.originalTransactionId}: unexpected error:`, (e as Error)?.message || e);
    return unavailable;
  }
}

/** Real dependencies for the api/ios/* handlers. */
export function liveDeps(): PublishDeps {
  const repo = supabasePurchases();
  return {
    finishMove: async (u) => (await import('./transferLive.js')).liveFinishMoves(u),
    // Lazy: defaultVerifier() throws when Apple env vars are missing, and that
    // must surface as a mapped 503, not an uncaught 500.
    verify: lazyDefaultVerifier(),
    repo,
    // Pending file, repo and Vercel project lookup are authoritative: their errors
    // propagate (→ 503). urlServes fails open (false) on network errors by design.
    isTaken: makeIsTaken({
      pendingExists: async (s) => (await readPendingSite(s)) !== null,
      repoTaken: (s) => repo.slugTaken(s),
      projectExists: vercelProjectExists,
      // Authoritative like the others: a bucket error propagates (503).
      prefixInUse: async (s) => (await bucket().getFiles({ prefix: `${s}/`, maxResults: 1 }))[0].length > 0,
      urlServes,
    }),
    writePending: writePendingSite,
    // A request: at most one redeploy of a newer copy (review fix round 1, finding 9).
    publish: (slug, opts) => publishSite(slug, { ...opts, maxRedeploys: REQUEST_MAX_REDEPLOYS, ownerPublish: true }),
    readPending: readPendingSite,
    readPendingVersioned,
    userOf: liveUserOf,
    emailOf: liveEmailOf,
    bindingOwner: liveBindingOwner,
    tie: livePublishTie, // liveTie plus H85's address-step rule (lib/account/mayTake.ts addressStepAt)
    tieProbe: livePublishTieProbe, // the same, for SECOND_APPLE_ID_ADVICE's wording: never closes a Checkout page
    alert: alertOwner,
    alertClaim: liveMaintenanceDeps(),
    shopPurchases: liveShopPurchases,
    clearDomainRemoval: (slug) => supabaseDomains().clearOwnerRemoved(slug),
    now: () => Date.now(),
  };
}

/** A Supabase access token's user (service role). Invalid / expired token: null; outage: throws. */
export async function liveUserOf(token: string): Promise<{ id: string } | null> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  const { data, error } = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.getUser(token);
  if (error) {
    const status = (error as any).status;
    if (typeof status === 'number' && status >= 400 && status < 500) return null;
    throw new Error(`auth.getUser failed: ${error.message}`);
  }
  return data?.user ? { id: data.user.id } : null;
}
