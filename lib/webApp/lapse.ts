// Web-app lapse job: takes down sites whose web subscription ended and restores them when it is paid again.
// Only web_app_sites rows (published, not removed, this Stripe key's mode) are ever looked at, so old-flow
// Stripe sites and iOS sites are never touched. Stripe is the authority (re-fetched before every takedown).
// Does NOT use sweepIos / liveRemoveDeps, and never writes ios_purchases.
import type { PublishOutcome } from '../publishSite.js';
import { isIndefiniteDeployError } from '../ios/sweep.js';
import { isEntitledStatus, keyMode } from './stripeCore.js';
import { sbRest, stripeCall } from './webAppServer.js';
import { isFree } from './priceGroup.js';
import type { WebSiteRow } from './publishFlow.js';
import { appStoreStateOf, type AppStoreState } from './appStoreGuard.js';
import { alertOwner, iosOverlapEmail, overlapV2Email, sendMail, takedownEmailOn, type OverlapV2Letter } from './emails.js';
import { contactFor } from './dunning.js';
import { stampedSiteUrl } from '../ios/siteUrlFor.js';
import { purchaseLive } from '../ios/lapse.js';
import { withTimeout } from '../ios/timeout.js';
import { tierOf, type Tier } from '../ios/tiers.js';
import { lapseRereadEndedOn, liveEndedRereadDeps, makeEndedReread } from './endedReread.js';
import { countedApplePurchases, kindEnvOf, liveKindDeps, readKind, type AccountKind, type ApplePurchaseFact } from '../account/kind.js';

export interface WebSweepDeps {
  /** Published, not removed, not taken down, in this environment; least recently checked first. */
  takedownCandidates(limit: number): Promise<WebSiteRow[]>;
  /** Taken down (not removed), in this environment. */
  restoreCandidates(limit: number): Promise<WebSiteRow[]>;
  /** An iOS purchase owns this slug: not ours to touch. */
  iosOwnsSlug(slug: string): Promise<boolean>;
  /** Any entitled web_app_entitlements row for this user in this environment. */
  hasEntitledRow(userId: string): Promise<boolean>;
  /** The subscription's current Stripe status; throws on an error. */
  subscriptionStatus(subscriptionId: string): Promise<string>;
  /** Is any tagged subscription of this site's Stripe customer entitled right now (a re-subscribe whose webhook is late)? Throws on an error. */
  customerHasActive(subscriptionId: string): Promise<boolean>;
  stampChecked(slug: string): Promise<void>;
  markTakenDown(slug: string): Promise<void>;
  clearTakenDown(slug: string): Promise<void>;
  deployOffline(slug: string): Promise<void>;
  publish(slug: string, opts: { force: boolean }): Promise<PublishOutcome>;
  /**
   * WEB_DOWNGRADE_STRIP_LINKS (H7): the restore publish, without the Book / Shop links the plan the site comes back on does not cover
   * (lib/webApp/downgradeLinks.ts restoreWithoutLapsedLinks). Absent (switch off): `publish(slug, { force: true })` exactly as before.
   */
  restorePublish?(row: WebSiteRow): Promise<PublishOutcome>;
  /** Best effort, never throws: the plan has ended, so the site's domain stops renewing (lib/webApp/domainPlanEnd.ts). */
  planEnded?(row: WebSiteRow): Promise<void>;
  /** Best effort, never throws: a restored (re-subscribed) site's domain renews again where the plan ending turned it off. */
  planResumed?(row: WebSiteRow): Promise<void>;
  /**
   * TAKEDOWN_EMAIL=1 only (absent otherwise): called once after the offline deploy of a takedown landed, for the "your website is offline"
   * letter (lib/webApp/takedownMail.ts, which decides whether one is due). Best effort: a failure is logged and changes nothing.
   */
  takenDownMail?(row: WebSiteRow): Promise<unknown>;
  /**
   * LAPSE_REREAD_ENDED=1 only (absent otherwise), H98: for a user about to be skipped as still entitled, re-read from Stripe the entitled
   * rows whose period ended over an hour ago and store Stripe's status where Stripe says the plan ended (lib/webApp/endedReread.ts).
   * Returns how many rows it set to ended. Throws only when it could not look; the site is then left up.
   */
  rereadEnded?(userId: string): Promise<number>;
  now(): number;
}

export interface WebSweepSummary {
  checked: number;
  takenDown: string[];
  takedownFailed: string[];
  takedownUncertain: string[];
  stillActive: string[];
  skipped: string[];
  stripeUnavailable: string[];
  restored: string[];
  restoreFailed: string[];
  deferred: string[];
  /** LAPSE_REREAD_ENDED=1 only: slugs whose owner's stale entitled row was set to Stripe's ended status this run (then checked for takedown as usual). */
  endedReread?: string[];
}

export async function sweepWebApp(deps: WebSweepDeps, opts: { limit?: number; deadlineMs?: number } = {}): Promise<WebSweepSummary> {
  const limit = opts.limit ?? 50;
  const deadline = opts.deadlineMs ?? 120_000;
  const start = deps.now();
  const outOfTime = () => deps.now() - start >= deadline;
  const out: WebSweepSummary = { checked: 0, takenDown: [], takedownFailed: [], takedownUncertain: [], stillActive: [], skipped: [], stripeUnavailable: [], restored: [], restoreFailed: [], deferred: [] };
  if (deps.rereadEnded) out.endedReread = [];

  // Restore pass first: a re-subscribed owner gets the site back as soon as possible.
  const restores = (await deps.restoreCandidates(limit)).filter((r) => r.published_at && !r.removed_at && r.taken_down_at);
  for (const row of restores) {
    if (outOfTime()) { out.deferred.push(row.slug); continue; }
    // Stamp every visited row so the oldest-checked ordering rotates (more than `limit` rows must not starve).
    await deps.stampChecked(row.slug).catch(() => {});
    try {
      if (await deps.iosOwnsSlug(row.slug)) { out.skipped.push(row.slug); continue; }
      if (!(await deps.hasEntitledRow(row.user_id))) continue;
      const o = deps.restorePublish ? await deps.restorePublish(row) : await deps.publish(row.slug, { force: true });
      if (o.ok) {
        await deps.clearTakenDown(row.slug); out.restored.push(row.slug);
        await deps.planResumed?.(row).catch((e: any) => console.error(`[Sweeper:web] domain renewal resume for ${row.slug}:`, e?.message || e));
      }
      else { console.error(`[Sweeper:web] RESTORE FAILED ${row.slug}: ${o.reason} ${o.error ?? ''}; flag kept`); out.restoreFailed.push(row.slug); }
    } catch (e: any) {
      console.error(`[Sweeper:web] restore threw for ${row.slug}:`, e?.message || e);
      out.restoreFailed.push(row.slug);
    }
  }

  const rows = (await deps.takedownCandidates(limit)).filter((r) => r.published_at && !r.removed_at && !r.taken_down_at);
  out.checked = rows.length;
  for (const row of rows) {
    if (outOfTime()) { out.deferred.push(row.slug); continue; }
    await deps.stampChecked(row.slug).catch(() => {});
    try {
      if (await deps.iosOwnsSlug(row.slug)) { out.skipped.push(row.slug); continue; }
      if (await deps.hasEntitledRow(row.user_id)) {
        // LAPSE_REREAD_ENDED=1 (H98): a lost cancellation webhook leaves the row entitled past its period end. When Stripe says the
        // plan ended, the row is corrected and, if the user has no other entitled row, the site goes on to the Stripe check below.
        const fixed = deps.rereadEnded
          ? await deps.rereadEnded(row.user_id).catch((e: any) => { console.warn(`[Sweeper:web] ended re-read for ${row.slug} failed; no action:`, e?.message || e); return 0; })
          : 0;
        if (fixed > 0) out.endedReread?.push(row.slug);
        if (!(fixed > 0) || (await deps.hasEntitledRow(row.user_id))) { out.stillActive.push(row.slug); continue; }
      }
      let status: string;
      try {
        status = await deps.subscriptionStatus(row.stripe_subscription_id);
        // The old subscription ended: a newer one for the same customer (webhook still on its way) keeps the site up.
        if (!isEntitledStatus(status) && (await deps.customerHasActive(row.stripe_subscription_id))) { out.stillActive.push(row.slug); continue; }
      } catch (e: any) {
        console.warn(`[Sweeper:web] Stripe lookup failed for ${row.slug}; no action:`, e?.message || e);
        out.stripeUnavailable.push(row.slug);
        continue;
      }
      if (isEntitledStatus(status)) { out.stillActive.push(row.slug); continue; }
      await deps.planEnded?.(row).catch((e: any) => console.error(`[Sweeper:web] domain renewal for ${row.slug}:`, e?.message || e));
      // Stamp first: a death mid-deploy leaves the flag set, so a later re-subscribe is restored.
      await deps.markTakenDown(row.slug);
      try {
        await deps.deployOffline(row.slug);
        console.log(`[Sweeper:web] TAKEN DOWN ${row.slug}: subscription ${status}`);
        out.takenDown.push(row.slug);
        // Never rejects (even a synchronous throw), so a mail problem can never reach the takedown-failed path below.
        if (deps.takenDownMail) await Promise.resolve().then(() => deps.takenDownMail!(row)).catch((e: any) => console.error(`[Sweeper:web] takedown mail for ${row.slug}:`, e?.message || e));
      } catch (e: any) {
        if (isIndefiniteDeployError(e)) {
          console.error(`[Sweeper:web] takedown of ${row.slug} has an UNKNOWN outcome; flag kept:`, e?.message || e);
          out.takedownUncertain.push(row.slug);
          continue;
        }
        console.error(`[Sweeper:web] takedown failed for ${row.slug}; clearing the flag to retry:`, e?.message || e);
        out.takedownFailed.push(row.slug);
        await deps.clearTakenDown(row.slug).catch((er: any) => console.error(`[Sweeper:web] ALERT ${row.slug}: offline deploy and flag clear both failed:`, er?.message || er));
      }
    } catch (e: any) {
      console.error(`[Sweeper:web] ${row.slug} threw:`, e?.message || e);
      out.takedownFailed.push(row.slug);
    }
  }
  return out;
}

// ---- live wiring ----
const enc = encodeURIComponent;
const COLS = 'slug,stripe_subscription_id,user_id,environment,published_at,taken_down_at,removed_at';

export async function liveWebSweepDeps(): Promise<WebSweepDeps> {
  const env = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!env) throw new Error('STRIPE_WEBAPP_SECRET_KEY missing or unrecognised');
  const { publishSite } = await import('../publishSite.js');
  const { deployRenderedSite } = await import('../deploySite.js');
  const { offlineHtml } = await import('../ios/offlinePage.js');
  const { findShopForSite } = await import('../siteSubpages.js');
  const patch = (slug: string, body: Record<string, unknown>) => sbRest(`web_app_sites?slug=eq.${enc(slug)}`, { method: 'PATCH', body: { ...body, updated_at: new Date().toISOString() } });
  return {
    takedownCandidates: async (limit) => (await sbRest(`web_app_sites?environment=eq.${env}&published_at=not.is.null&removed_at=is.null&taken_down_at=is.null&stripe_subscription_id=not.like.free:*&select=${COLS}&order=lapse_checked_at.asc.nullsfirst&limit=${limit}`)) ?? [],
    restoreCandidates: async (limit) => (await sbRest(`web_app_sites?environment=eq.${env}&published_at=not.is.null&removed_at=is.null&taken_down_at=not.is.null&select=${COLS}&order=lapse_checked_at.asc.nullsfirst&limit=${limit}`)) ?? [],
    iosOwnsSlug: async (slug) => ((await sbRest(`ios_purchases?site_slug=eq.${enc(slug)}&select=original_transaction_id&limit=1`)) ?? []).length > 0,
    hasEntitledRow: async (uid) => ((await sbRest(`web_app_entitlements?user_id=eq.${enc(uid)}&environment=eq.${env}&status=in.(active,trialing,past_due)&select=stripe_subscription_id&limit=1`)) ?? []).length > 0 || (await isFree(uid)),
    subscriptionStatus: async (id) => {
      const st = (await stripeCall(`subscriptions/${enc(id)}`, null, 'GET')).status;
      if (typeof st !== 'string' || !st) throw new Error('stripe returned no status');
      return st;
    },
    customerHasActive: async (id) => {
      const sub = await stripeCall(`subscriptions/${enc(id)}`, null, 'GET');
      const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
      if (!customer) throw new Error('stripe returned no customer');
      const list = await stripeCall(`subscriptions?customer=${enc(customer)}&status=all&limit=20`, null, 'GET');
      return (list?.data ?? []).some((x: any) => x?.metadata?.app === 'aibarber-app' && isEntitledStatus(String(x.status)));
    },
    stampChecked: (slug) => patch(slug, { lapse_checked_at: new Date().toISOString() }).then(() => {}),
    markTakenDown: (slug) => patch(slug, { taken_down_at: new Date().toISOString() }).then(() => {}),
    clearTakenDown: (slug) => patch(slug, { taken_down_at: null }).then(() => {}),
    deployOffline: async (slug) => {
      const shop = await findShopForSite(slug); // a failed lookup throws: retried next sweep
      await deployRenderedSite({ siteId: slug, html: offlineHtml(), gone: true, subpages: shop ? { mode: 'manage-only' } : null });
    },
    publish: (slug, opts) => publishSite(slug, opts),
    // WEB_DOWNGRADE_STRIP_LINKS (H7): off = absent, the restore publishes exactly as before.
    ...(process.env.WEB_DOWNGRADE_STRIP_LINKS === '1' ? {
      restorePublish: async (row: WebSiteRow) => {
        const { liveLinkStripDeps, restoreWithoutLapsedLinks } = await import('./downgradeLinks.js');
        return restoreWithoutLapsedLinks(row, { ...(await liveLinkStripDeps(env)), publishPlain: (slug) => publishSite(slug, { force: true }) });
      },
    } : {}),
    planEnded: async (row) => {
      const { livePlanEndDeps, onPlanEnded } = await import('./domainPlanEnd.js');
      await onPlanEnded(row.slug, row.user_id ?? null, await livePlanEndDeps(env));
    },
    planResumed: async (row) => {
      const { livePlanEndDeps, onPlanResumed } = await import('./domainPlanEnd.js');
      await onPlanResumed(row.slug, await livePlanEndDeps(env));
    },
    // TAKEDOWN_EMAIL (=== '1'): the "your website is offline" letter after a takedown, cut off after 15 s. Off: no such step at all.
    ...(takedownEmailOn() ? { takenDownMail: webTakedownMailStep() } : {}),
    // LAPSE_REREAD_ENDED (=== '1', H98): stale entitled rows are re-read from Stripe before a site is kept up. Off: no such step at all.
    ...(lapseRereadEndedOn() ? { rereadEnded: makeEndedReread(liveEndedRereadDeps(env)) } : {}),
    now: () => Date.now(),
  };
}

/** Longest the takedown letter may hold one row of the web sweep. */
export const TAKEDOWN_MAIL_MS = 15_000;

/** The live "your website is offline" letter (lib/webApp/takedownMail.ts). Its Stripe, Supabase and Resend calls set no request timeout. */
async function liveWebTakedownLetter(row: WebSiteRow): Promise<unknown> {
  const { liveWebTakedownMailDeps, onWebTakedown } = await import('./takedownMail.js');
  return onWebTakedown(liveWebTakedownMailDeps(), row);
}

/**
 * The sweep's takedown mail step (TAKEDOWN_EMAIL=1): the letter, cut off after `ms`, so a hanging Stripe, Supabase or Resend call can hold
 * one row for at most that long (the late result is ignored). A synchronous throw becomes a rejection. `letter` is injectable for tests.
 */
export function webTakedownMailStep(letter: (row: WebSiteRow) => Promise<unknown> = liveWebTakedownLetter, ms: number = TAKEDOWN_MAIL_MS): (row: WebSiteRow) => Promise<unknown> {
  return (row) => withTimeout(Promise.resolve().then(() => letter(row)), ms, 'takedown mail');
}

// ---- web subscriber who later bought on iOS: ALERT ONLY, once per subscription ----
export interface OverlapRow {
  stripe_subscription_id: string; stripe_customer_id: string; user_id: string | null; tier: string; site_slug: string | null; /** web_app_entitlements.status (active, trialing, past_due). */ status?: string;
  /** web_app_entitlements.cancel_at_period_end: the customer already cancelled the card plan (it runs to the period end). Read only with OVERLAP_EMAIL_V2=1; only `false` lets a new letter go (unknown: no letter). */
  cancel_at_period_end?: boolean | null;
}

/**
 * OVERLAP_EMAIL_V2 only: what the two new letters must be true for. Read in this Stripe mode with the DECISION reading of lib/account/kind.ts
 * (the one behind /me viewOnly): on a live deployment only Production App Store rows count, on a test deployment Production and Sandbox.
 */
export interface OverlapV2Facts {
  kind: AccountKind;
  /** Kind 'apple' and a card plan: exactly when the web shows "Manage card plan" in Settings (/me viewOnly.cardPlan, contract 6e). */
  appleAlsoPaysCard: boolean;
  /** A web site of the account (this mode) was published at least once (removed or not: the kind's rule). */
  holdsWebAddress: boolean;
  /** A web site of the account (this mode) is online now: published, not removed, not taken down. */
  liveWebSite: boolean;
  /**
   * The live App Store purchases: the account's own, plus any its shop is tied to (ab_shops.ios_otid). `holdsAddress`: it has a site_slug (online or
   * not). `liveSite`: that site is online now (published, not removed, not taken down: the rule of lib/ios/ownership.ts hasLiveSite).
   */
  liveApple: { otid: string; tier: Tier | null; holdsAddress: boolean; liveSite: boolean }[];
  /** The account's shops; iosOtid null = not tied to an App Store purchase (its gates then read the web plan). */
  shops: { iosOtid: string | null }[];
}

const TIER_RANK: Record<string, number> = { website: 0, bookings: 1, store: 2 };
const tierRank = (t: string | null | undefined): number => (t != null && Object.prototype.hasOwnProperty.call(TIER_RANK, t) ? TIER_RANK[t] : -1);
/** keep >= drop, both known. A letter that calls one plan useless is never sent when that plan is the HIGHER tier (e.g. GATE_BEST_SOURCE uses it). */
const keepsAtLeast = (keep: string | null | undefined, drop: string | null | undefined): boolean => tierRank(keep) >= 0 && tierRank(drop) >= 0 && tierRank(keep) >= tierRank(drop);

/**
 * Letter (a), "your website runs on your App Store subscription, the web plan adds nothing, cancel it, your website stays live", is true for this
 * account: an Apple account paying a card plan (no web address, so no web site goes offline, and the web shows "Manage card plan"), ONE live App Store
 * purchase whose site is online now, every shop tied to that purchase (an untied shop's gates read the web plan), and the card plan not a higher tier.
 */
export function appleHolderLetterFits(f: OverlapV2Facts, cardTier: string): boolean {
  const one = f.liveApple.length === 1 ? f.liveApple[0] : null;
  return !!one && f.kind === 'apple' && f.appleAlsoPaysCard && !f.holdsWebAddress && one.holdsAddress && one.liveSite
    && f.shops.every((s) => s.iosOtid === one.otid) && keepsAtLeast(one.tier, cardTier);
}

/**
 * Letter (b), "your website runs on your web plan, the App Store subscription adds nothing, cancel it, keep the web plan or your website goes offline",
 * is true for this account: a web account whose web site is online now, ONE live App Store purchase, a shop tied to it (no shop tied to another), it
 * holds no address (no App Store site, online or not), and it is not a higher tier than the card plan.
 */
export function webHolderLetterFits(f: OverlapV2Facts, cardTier: string): boolean {
  const one = f.liveApple.length === 1 ? f.liveApple[0] : null;
  return !!one && f.kind === 'web' && f.holdsWebAddress && f.liveWebSite && !one.holdsAddress
    && f.shops.some((s) => s.iosOtid === one.otid) && f.shops.every((s) => s.iosOtid == null || s.iosOtid === one.otid)
    && keepsAtLeast(cardTier, one.tier);
}
export interface CustomerContact { email: string | null; firstName: string | null }
export interface IosOverlapDeps {
  /** Entitled rows in this mode that were never notified; least recently checked first (never-checked first); at most `limit`. */
  candidates(limit: number): Promise<OverlapRow[]>;
  /** Stamp ios_overlap_checked_at so the ordering rotates (more than `limit` rows must not starve). */
  stampChecked(subId: string): Promise<void>;
  appStoreState(userId: string): Promise<AppStoreState>;
  /** Atomic once-only claim (ios_overlap_notified_at is null -> now). */
  claim(subId: string): Promise<boolean>;
  release(subId: string): Promise<void>;
  /**
   * Email the customer. False = the account has no email address. Throws on a send failure. `opts.byHolder`: the sweep decided the new "cancel the app subscription"
   * wording is safe for this account (see sweepIosOverlap); false or absent: today's email. `opts.overlapV2` (OVERLAP_EMAIL_V2 only): send that letter instead.
   * `opts.contact` (only with `overlapV2`): the address and name the sweep read before the claim; the send then reads nothing (no read after the claim
   * can fail the letter). The two letters go with an Idempotency-Key fixed per subscription and letter, so a retried send is never delivered twice.
   */
  mailCustomer(row: OverlapRow, opts?: { byHolder: boolean; overlapV2?: OverlapV2Letter; contact?: CustomerContact }): Promise<boolean>;
  /**
   * OVERLAP_EMAIL_V2 only, read BEFORE the claim for a letter about to go: the customer's address and first name (as mailCustomer reads them). Absent: mailCustomer reads it.
   * The live reader (contactFor) throws only when the auth read itself fails (fetch throws). Supabase auth ANSWERING badly (a non-OK status, or a body that
   * cannot be read) is not a failure: it falls back to the Stripe customer's email with no first name, and a failed Stripe read there counts as no address.
   */
  customerContact?(row: OverlapRow): Promise<CustomerContact>;
  /** OVERLAP_EMAIL_V2 only (never called with the switch off): the facts the two new letters must be true for. Throws on a lookup error. Absent: no new letter. */
  overlapV2Facts?(userId: string): Promise<OverlapV2Facts>;
  /** The shop's ios_otid link (ab_shops.ios_otid set)? A shop that runs on its Apple link must never be told to cancel the Apple subscription. Absent: counts as linked. */
  shopHasIosLink?(userId: string): Promise<boolean>;
  /** Best effort. `note` says what happened to the customer email; `extra` (STRIPE_REFUND_ALERTS only) names the account email, both subscription ids and whether a site address exists. */
  mailOwner(row: OverlapRow, state: AppStoreState, note: string, extra?: string[]): Promise<void>;
  /**
   * STRIPE_REFUND_ALERTS only: facts for the owner alert of a web account that also has a live Apple purchase (no site address needed): the account email, the
   * live Apple subscription ids, whether a web site address exists, and whether the blocked-purchase ledger already alerted for this account (then no second alert).
   */
  accountFacts?(userId: string): Promise<{ email: string | null; appleSubs: string[]; hasSite: boolean; ledgerAlerted: boolean }>;
  /** STRIPE_REFUND_ALERTS only: does the account hold an Apple address (ios_purchases.user_id = account, site_slug not null)? */
  holdsAppleAddress?(userId: string): Promise<boolean>;
  /** STRIPE_REFUND_ALERTS only: how many live Apple purchases are tied to the account. */
  liveApplePurchases?(userId: string): Promise<number>;
  /** STRIPE_REFUND_ALERTS only: operator alert for the two cases above. */
  alert?(subject: string, lines: string[]): Promise<void>;
}
export interface IosOverlapSummary { checked: number; notified: string[]; lookupFailed: number; mailFailed: string[]; noEmail: string[]; ownerOnly: string[] }

/**
 * Never cancels or refunds anything.
 *  - 'active' iOS plan: tell the customer they pay twice (once), then tell the owner (best effort).
 *  - 'linked' (the iOS plan has LAPSED): the customer is NOT told to cancel (their web plan may be all they have); owner only.
 * The claim is final after the customer mail; a failed owner mail never re-emails the customer. A failed CUSTOMER mail releases the claim.
 * OVERLAP_EMAIL_V2=1 (default off; off = exactly the above) changes two cases, and only by a letter whose every word is true for the account:
 *  (a) an Apple account that also pays a card plan (owner alert only today) also gets "cancel the card plan" (appleHolderLetterFits);
 *  (b) a web account whose shop is tied to an App Store purchase, with GATE_ANY_SOURCE=1, gets "cancel the App Store subscription"
 *      (webHolderLetterFits) and NEVER the old "cancel your web plan" letter (it would take the web site offline): no letter when (b) does not fit.
 *      The shop's link and the letter's facts are read before the claim, as in (a): a failed read sends nothing and takes no claim (the next run
 *      decides again; nothing has to be released, so an outage that also fails a release cannot leave the row claimed). When (b) does not fit, the owner alert
 *      is the only mail, so its failure releases the claim too and it is sent again.
 * A letter that calls one plan useless is never sent when that plan is the higher tier; the owner alert is then the only mail, as today.
 * Neither letter goes to a card plan that is not `active` or that is set to cancel at the end of its period (cancel_at_period_end not false):
 * the customer already cancelled it, so "cancel the web plan" is redundant and "keep your web plan, cancel the App Store one" would end both.
 * For either letter the customer's address and name are also read before the claim (customerContact): a read that throws (Supabase auth cannot be
 * reached) sends nothing and takes no claim. An auth read that ANSWERS badly (non-OK, or an unreadable body) does not throw: the address falls back to the
 * Stripe customer's email (no first name), and with none there it counts as no address and the claim stays: (a) today's owner alert (only its
 * failure releases the claim, and the next run decides again); (b) noEmail, never retried, the owner told best effort and not when the
 * blocked-purchase ledger already alerted.
 * After the claim no read can fail the letter (in (b) only the owner alert's best-effort account facts read is left there); a failed send releases the claim and the next run sends it again with the same Idempotency-Key,
 * so a send whose answer was lost is not delivered twice.
 */
export async function sweepIosOverlap(deps: IosOverlapDeps, limit = 50): Promise<IosOverlapSummary> {
  const out: IosOverlapSummary = { checked: 0, notified: [], lookupFailed: 0, mailFailed: [], noEmail: [], ownerOnly: [] };
  const rows = await deps.candidates(limit);
  for (const row of rows) {
    out.checked++;
    // Stamp FIRST: a row with no user_id must not stay at the head of the queue forever.
    await deps.stampChecked(row.stripe_subscription_id).catch(() => {});
    if (!row.user_id) continue;
    let holderKnownFalse = false; // the R1 Apple-address check ran (STRIPE_REFUND_ALERTS on) and found no Apple address
    if (process.env.STRIPE_REFUND_ALERTS === '1' && deps.holdsAppleAddress && deps.alert) {
      // R1: the Apple address decides the account's kind. An Apple holder with a live card plan is an alert to the owner, never a
      // customer email. The claim (ios_overlap_notified_at) makes it once per subscription row.
      let holder = false; let live = 0;
      try {
        holder = await deps.holdsAppleAddress(row.user_id);
        holderKnownFalse = !holder;
        if (deps.liveApplePurchases) live = await deps.liveApplePurchases(row.user_id);
      } catch (e: any) { console.warn('[web-app ios-overlap] apple lookup failed; skipping:', e?.message || e); out.lookupFailed++; continue; }
      if (holder || live >= 2) {
        // OVERLAP_EMAIL_V2 (a): the customer is also told to cancel the card plan, only where "Manage card plan" exists on the web (WEB_APPLE_VIEW_ONLY),
        // the card plan is `active` and not set to cancel at period end (the customer did not already cancel it), and every word of the letter is
        // true (appleHolderLetterFits). Read before the claim: a failed read retries next run.
        let letterA = false;
        if (process.env.OVERLAP_EMAIL_V2 === '1' && process.env.WEB_APPLE_VIEW_ONLY === '1' && holder && live === 1 && row.status === 'active' && row.cancel_at_period_end === false && deps.overlapV2Facts) {
          try { letterA = appleHolderLetterFits(await deps.overlapV2Facts(row.user_id), row.tier); }
          catch (e: any) { console.warn('[web-app ios-overlap] letter facts failed; skipping:', e?.message || e); out.lookupFailed++; continue; }
        }
        // The letter's address and name, also before the claim: read after it, a failed read needs a release that the same outage can fail too.
        // (Only a thrown read lands here; a bad auth answer falls back to the Stripe email, see customerContact.)
        let contactA: CustomerContact | undefined;
        if (letterA && deps.customerContact) {
          try { contactA = await deps.customerContact(row); }
          catch (e: any) { console.warn('[web-app ios-overlap] customer contact failed; skipping:', e?.message || e); out.lookupFailed++; continue; }
        }
        if (!(await deps.claim(row.stripe_subscription_id).catch(() => false))) continue;
        const lines = [`user: ${row.user_id}`, `web subscription: ${row.stripe_subscription_id} (${row.tier})`, `live Apple purchases: ${live}`];
        if (letterA) {
          // The customer mail first: a failure releases the claim (nothing was sent). After a send the claim is final, so the alert is best effort.
          let sent: boolean;
          try { sent = await deps.mailCustomer(row, { byHolder: false, overlapV2: 'apple-holder', ...(contactA ? { contact: contactA } : {}) }); }
          catch (e: any) {
            console.error('[web-app ios-overlap] customer mail failed; releasing the claim:', e?.message || e);
            await deps.release(row.stripe_subscription_id).catch(() => {});
            out.mailFailed.push(row.stripe_subscription_id);
            continue;
          }
          if (sent) {
            out.notified.push(row.stripe_subscription_id);
            await deps.alert('Prime Barber web: an Apple account also pays a card plan', [...lines, 'The customer was emailed to cancel the card plan (the website stays on the App Store plan). Nothing was cancelled or refunded.'])
              .catch((e: any) => console.error('[web-app ios-overlap] apple alert failed (best effort; the customer mail already went):', e?.message || e));
            continue;
          }
          // No email address: nothing reached the customer, so today's alert below (its failure releases the claim and it is sent again).
        }
        // One alert for both reasons: a failure releases the claim and the next run sends it again, never half of it twice.
        try {
          await deps.alert(holder ? 'Prime Barber web: an Apple account also pays a card plan' : 'Prime Barber web: one account has two live Apple purchases',
            [...lines, ...(holder && live >= 2 ? ['This account also has two live Apple purchases.'] : []), ...(holder ? ['The customer was NOT emailed and nothing was cancelled. Settle it by hand.'] : ['Nothing was changed. Settle it by hand.'])]);
        } catch (e: any) {
          console.error('[web-app ios-overlap] apple alert failed; releasing the claim:', e?.message || e);
          await deps.release(row.stripe_subscription_id).catch(() => {});
          out.mailFailed.push(row.stripe_subscription_id);
          continue;
        }
        out.ownerOnly.push(row.stripe_subscription_id);
        continue;
      }
    }
    let state: AppStoreState;
    try { state = await deps.appStoreState(row.user_id); }
    catch (e: any) { console.warn('[web-app ios-overlap] lookup failed; skipping:', e?.message || e); out.lookupFailed++; continue; }
    if (!state) continue;
    // OVERLAP_EMAIL_V2 (b): no Apple address (the check above ran), the shop's link was READ and is set, and GATE_ANY_SOURCE=1 (so the shop falls back
    // to the web plan when that purchase ends). The old "cancel your web plan" letter would take the web site offline, so it is never sent here: the
    // customer gets letter (b) when every word of it is true (webHolderLetterFits) and the card plan is `active` and not set to cancel at period end
    // (a customer who already cancelled it must not be told to cancel the App Store plan too), otherwise no letter (the owner is told).
    // Both reads come BEFORE the claim, as in (a): a failed read takes no claim, so the next run really decides again. (Read after the claim, a
    // failed read needs a release, and the same Supabase outage can fail that release too: the row would stay claimed and never be picked again.)
    let linked: boolean | null | undefined; // the shop's ios_otid link as read here (undefined: not read; null: the read failed)
    let letterB: 'send' | 'none' | null = null;
    if (state === 'active' && process.env.OVERLAP_EMAIL_V2 === '1' && process.env.GATE_ANY_SOURCE === '1' && process.env.STRIPE_REFUND_ALERTS === '1' && holderKnownFalse && deps.shopHasIosLink) {
      try { linked = !!(await deps.shopHasIosLink(row.user_id)); }
      catch (e: any) { console.warn('[web-app ios-overlap] shop link read failed; skipping:', e?.message || e); out.lookupFailed++; continue; }
      if (linked) {
        let fits = false;
        if (row.status === 'active' && row.cancel_at_period_end === false && deps.overlapV2Facts) {
          try { fits = webHolderLetterFits(await deps.overlapV2Facts(row.user_id), row.tier); }
          catch (e: any) { console.warn('[web-app ios-overlap] letter facts failed; skipping:', e?.message || e); out.lookupFailed++; continue; }
        }
        letterB = fits ? 'send' : 'none';
      }
    }
    let contactB: CustomerContact | undefined; // letter (b)'s address and name, read before the claim for the same reason
    if (letterB === 'send' && deps.customerContact) {
      try { contactB = await deps.customerContact(row); }
      catch (e: any) { console.warn('[web-app ios-overlap] customer contact failed; skipping:', e?.message || e); out.lookupFailed++; continue; }
    }
    if (!(await deps.claim(row.stripe_subscription_id).catch(() => false))) continue;
    // The owner alert for the double payer (STRIPE_REFUND_ALERTS): once per account (the claim above), with the account email, both subscription ids and whether a
    // site address exists. Works for a card plan with no site and a live Apple purchase with no slug too. The customer email below is the separate, existing path.
    let extra: string[] | undefined; let ledgerAlerted = false;
    if (process.env.STRIPE_REFUND_ALERTS === '1' && deps.accountFacts) {
      try {
        const f = await deps.accountFacts(row.user_id);
        ledgerAlerted = f.ledgerAlerted;
        extra = [`account email: ${f.email ?? '(unknown)'}`, `Apple subscriptions: ${f.appleSubs.join(', ') || '(none read)'}`, `site address: ${f.hasSite ? 'yes' : 'none yet'}`];
      } catch (e: any) { console.warn('[web-app ios-overlap] account facts failed (alert without them):', e?.message || e); }
    }
    // The "cancel the app subscription" wording only when ALL hold: OVERLAP_EMAIL_BY_HOLDER=1, STRIPE_REFUND_ALERTS=1 (so the Apple-holder check above ran and found none),
    // the shop's ios_otid link was READ and is absent (no GATE_ANY_SOURCE shortcut: a shop that runs on its Apple link must never be told to cancel it), and the web plan
    // is `active` (not past_due or trialing). Otherwise the old email, unchanged.
    let byHolder = false;
    if (state === 'active' && process.env.OVERLAP_EMAIL_BY_HOLDER === '1' && process.env.STRIPE_REFUND_ALERTS === '1' && holderKnownFalse && row.status === 'active') {
      if (linked !== undefined) byHolder = !linked; // already read above for letter (b): read once
      else { try { if (deps.shopHasIosLink) linked = !!(await deps.shopHasIosLink(row.user_id)); byHolder = deps.shopHasIosLink ? !linked : false; } catch { linked = null; byHolder = false; } }
    }
    let note: string;
    if (letterB === 'none') {
      note = 'The shop runs on an App Store purchase. The old letter (cancel the web plan) would take the web site offline, and the new letter does not fit this account (a higher App Store tier, another live App Store purchase, an App Store site, no web site online, or a card plan that is not active or is already set to cancel). The customer was NOT emailed. Nothing was cancelled. Settle it by hand.';
      // This alert is the only word anyone gets, so it is not best effort: a failure releases the claim and the next run sends it again.
      try { await deps.mailOwner(row, state, note, extra); }
      catch (e: any) {
        console.error('[web-app ios-overlap] owner alert failed (no customer letter); releasing the claim:', e?.message || e);
        await deps.release(row.stripe_subscription_id).catch(() => {});
        out.mailFailed.push(row.stripe_subscription_id);
        continue;
      }
      out.ownerOnly.push(row.stripe_subscription_id);
      continue;
    } else if (state === 'active') {
      try {
        const sent = await deps.mailCustomer(row, letterB === 'send' ? { byHolder: false, overlapV2: 'web-holder', ...(contactB ? { contact: contactB } : {}) } : { byHolder });
        if (sent) { note = 'The customer was emailed; nothing was cancelled or refunded.'; out.notified.push(row.stripe_subscription_id); }
        else { note = 'The customer has NO email address, so nobody was told. Contact them.'; out.noEmail.push(row.stripe_subscription_id); }
      } catch (e: any) {
        console.error('[web-app ios-overlap] customer mail failed; releasing the claim:', e?.message || e);
        await deps.release(row.stripe_subscription_id).catch(() => {});
        out.mailFailed.push(row.stripe_subscription_id);
        continue;
      }
    } else {
      note = 'The App Store plan has lapsed, so the customer was NOT emailed (their web plan may be what keeps the site up). Your call.';
      out.ownerOnly.push(row.stripe_subscription_id);
    }
    // The blocked-purchase ledger already alerted the owner for this account: no second alert (the customer email above is unaffected).
    // (Never in the lapsed 'linked' state: that alert is the only one the owner gets there.)
    // (Never when OVERLAP_EMAIL_V2 sent the customer nothing: that case sent its alert above, the only word anyone gets.)
    if (ledgerAlerted && state === 'active') continue;
    await deps.mailOwner(row, state, note, extra).catch((e: any) => console.error('[web-app ios-overlap] owner alert failed (best effort):', e?.message || e));
  }
  return out;
}

export function liveIosOverlapDeps(mode: 'live' | 'test'): IosOverlapDeps {
  const patch = (subId: string, body: Record<string, unknown>, filter = '') => sbRest(`web_app_entitlements?stripe_subscription_id=eq.${enc(subId)}${filter}`, { method: 'PATCH', body, prefer: 'return=representation' });
  return {
    // cancel_at_period_end is read only with OVERLAP_EMAIL_V2=1 (the only reader), so with the switch off this request is today's.
    candidates: async (limit) => (await sbRest(`web_app_entitlements?environment=eq.${mode}&status=in.(active,trialing,past_due)&ios_overlap_notified_at=is.null&select=stripe_subscription_id,stripe_customer_id,user_id,tier,site_slug,status${process.env.OVERLAP_EMAIL_V2 === '1' ? ',cancel_at_period_end' : ''}&order=ios_overlap_checked_at.asc.nullsfirst&limit=${limit}`)) ?? [],
    stampChecked: async (id) => { await patch(id, { ios_overlap_checked_at: new Date().toISOString() }); },
    appStoreState: (uid) => appStoreStateOf(uid, mode),
    claim: async (id) => ((await patch(id, { ios_overlap_notified_at: new Date().toISOString() }, '&ios_overlap_notified_at=is.null')) ?? []).length > 0,
    release: async (id) => { await patch(id, { ios_overlap_notified_at: null }); },
    async mailCustomer(row, opts) {
      const { email, firstName } = (opts?.overlapV2 && opts.contact) || await contactFor(row.user_id, row.stripe_customer_id);
      if (!email) return false;
      if (opts?.overlapV2) {
        // A key fixed per subscription and letter: a send whose answer was lost is released and retried, and Resend delivers it once.
        // "invalid_idempotent_request" means an earlier attempt with this key was taken (same key, other body, e.g. a new name): it went.
        try { await sendMail(email, overlapV2Email(opts.overlapV2, { firstName }), fetch, `ios-overlap-v2-${opts.overlapV2}-${row.stripe_subscription_id}`); }
        catch (e: any) { if (!(e?.status === 409 && e?.resendName === 'invalid_idempotent_request')) throw e; }
        return true;
      }
      // The address in the letter is the account's OWN sign-in email, never the Stripe customer's (contactFor can fall back to it). Unknown: left out.
      let accountEmail: string | null = null;
      if (opts?.byHolder) {
        const { liveSignupNudgeDeps } = await import('./signupNudges.js');
        accountEmail = (await liveSignupNudgeDeps(mode).adminUser(row.user_id!).catch(() => null))?.email?.trim() || null;
      }
      await sendMail(email, iosOverlapEmail({ email, firstName, siteUrl: row.site_slug ? await stampedSiteUrl(row.site_slug) : null, tier: row.tier, ...(opts?.byHolder ? { overlapByHolder: true, accountEmail } : {}) }));
      return true;
    },
    customerContact: (row) => contactFor(row.user_id, row.stripe_customer_id),
    async shopHasIosLink(uid) { return ((await sbRest(`ab_shops?owner_id=eq.${enc(uid)}&ios_otid=not.is.null&select=id&limit=1`)) ?? []).length > 0; },
    async overlapV2Facts(uid) {
      // The kind's own readers (the DECISION reading, as /me viewOnly), Free left out (it never changes 'apple', and a card plan already makes 'web').
      const env = kindEnvOf(mode); const k = liveKindDeps(); const now = Date.now();
      const [webSites, applePurchases, entitlements, shopRows] = await Promise.all([
        k.webSites(uid, mode), k.applePurchases(uid), k.entitlements(uid, mode),
        sbRest(`ab_shops?owner_id=eq.${enc(uid)}&select=ios_otid&limit=20`).then((r: any) => (r ?? []) as { ios_otid: string | null }[]),
      ]);
      const reading = readKind({ env, webSites, applePurchases, entitlements, now });
      const own = countedApplePurchases(applePurchases, env);
      const tied = [...new Set(shopRows.map((s) => s.ios_otid).filter((x): x is string => !!x))].filter((id) => !own.some((p) => p.original_transaction_id === id));
      const shopPurchases: ApplePurchaseFact[] = tied.length
        ? countedApplePurchases(((await sbRest(`ios_purchases?original_transaction_id=in.(${tied.map(enc).join(',')})&select=original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at,site_slug,published_at,removed_at&limit=20`)) ?? []) as ApplePurchaseFact[], env)
        : [];
      return {
        kind: reading.kind, appleAlsoPaysCard: reading.appleAlsoPaysCard, holdsWebAddress: reading.holdsWebAddress,
        liveWebSite: webSites.some((s) => !!s.published_at && !s.removed_at && !s.taken_down_at),
        liveApple: [...own, ...shopPurchases].filter((p) => purchaseLive(p, now)).map((p) => ({
          otid: String(p.original_transaction_id), tier: tierOf(p.product_id), holdsAddress: !!p.site_slug,
          liveSite: !!p.site_slug && p.published_at != null && p.taken_down_at == null && p.removed_at == null, // lib/ios/ownership.ts hasLiveSite
        })),
        shops: shopRows.map((s) => ({ iosOtid: s.ios_otid ?? null })),
      };
    },
    // live mode counts Production rows only, test mode Sandbox only (a Sandbox row must never suppress a live customer's email).
    async holdsAppleAddress(uid) { return ((await sbRest(`ios_purchases?user_id=eq.${enc(uid)}&site_slug=not.is.null&environment=eq.${mode === 'live' ? 'Production' : 'Sandbox'}&select=original_transaction_id&limit=1`)) ?? []).length > 0; },
    async liveApplePurchases(uid) {
      const rows: any[] = (await sbRest(`ios_purchases?user_id=eq.${enc(uid)}&select=original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at,site_slug,published_at&limit=20`)) ?? [];
      return rows.filter((p) => (mode === 'live' ? p.environment === 'Production' : p.environment === 'Production' || p.environment === 'Sandbox') && purchaseLive(p)).length;
    },
    alert: (subject, lines) => alertOwner(subject, lines),
    mailOwner: (row, state, note, extra) => alertOwner('Prime Barber web: subscriber also has an App Store plan', [`user: ${row.user_id}`, `web subscription: ${row.stripe_subscription_id} (${row.tier})`, `site: ${row.site_slug ?? '(none)'}`, `App Store state: ${state}`, ...(extra ?? []), note]),
    async accountFacts(uid) {
      const app: any[] = (await sbRest(`ios_purchases?user_id=eq.${enc(uid)}&select=original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at&limit=20`)) ?? [];
      const live = app.filter((p) => (mode === 'live' ? p.environment === 'Production' : p.environment === 'Production' || p.environment === 'Sandbox') && purchaseLive(p));
      // Only a ledger row for one of the live PRODUCTION purchases just read counts (the letter and its alert are Production only); web-publish: and apple-publish:
      // rows and Sandbox rows never hide this alert.
      const prodIds = live.filter((p) => p.environment === 'Production').map((p) => p.original_transaction_id as string);
      const sites: any[] = (await sbRest(`web_app_sites?user_id=eq.${enc(uid)}&environment=eq.${mode}&published_at=not.is.null&select=slug&limit=1`)) ?? [];
      let ledgerAlerted = false;
      if (prodIds.length) {
        try { ledgerAlerted = ((await sbRest(`blocked_purchases?user_id=eq.${enc(uid)}&alerted_at=not.is.null&original_transaction_id=in.(${prodIds.map(enc).join(',')})&select=original_transaction_id&limit=1`)) ?? []).length > 0; } catch { /* no ledger table: nothing alerted */ }
      }
      const { liveSignupNudgeDeps } = await import('./signupNudges.js');
      const email = (await liveSignupNudgeDeps(mode).adminUser(uid).catch(() => null))?.email ?? null;
      return { email, appleSubs: live.map((p) => p.original_transaction_id as string), hasSite: sites.length > 0, ledgerAlerted };
    },
  };
}
