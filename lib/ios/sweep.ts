// iOS sweep, three passes sharing one time budget:
//
// 1. Publish paid iOS purchases that are bound to a slug but never got
//    published (the app's publish call died after binding, or the deploy
//    failed). Revoked rows are excluded by unpublishedBound. A row that looks
//    lapsed (lapse.ts prefilter) is only published if Apple says it is active.
// 2. Restore: a taken-down site whose row looks active again (or is revoked,
//    in case the customer resubscribed after a refund) is force-redeployed
//    from its pending file, on the same slug, if Apple confirms it is active.
// 3. Takedown: a published site whose row looks lapsed is replaced with the
//    offline page, if Apple confirms it is inactive (expired, billing retry,
//    revoked). Billing grace counts as active. Only the live deployment
//    changes: the pending file, the sites table and published_at are untouched,
//    so the content survives. Sandbox rows are watched like Production ones
//    (asked about, refreshed from Apple), but an inactive one only gets its
//    taken_down_at stamped, which closes the Bookings/Store gates, and its
//    website is left up unless takedownSandbox (env IOS_TAKEDOWN_SANDBOX=1),
//    so App Review's sandbox site never vanishes.
//
// Apple is the authority for every takedown and restore; the row rules only
// pick which rows to ask about. If Apple can't be asked (error or timeout),
// that row is left alone this sweep and asked again later. Never act on a
// guess. Every candidate Apple is asked about gets lapse_checked_at stamped,
// and candidates come oldest-checked first, so rows Apple can't resolve or
// that sit in billing grace rotate to the back instead of starving the rest.
import type { PurchasesRepo, PurchaseRow } from './purchases.js';
import { casPending, type PendingIO, type PendingSite, type PublishOutcome } from '../publishSite.js';
import type { EnvMiss, VerifiedTx } from './appleVerify.js';
import { isActive } from './txStatus.js';
import { isLapsed } from './lapse.js';
import { withTimeout } from './timeout.js';
import { stripLapsedLinks } from './tiers.js';

export interface IosSweepSummary {
  /**
   * Paid purchases nobody claimed with an account within 30 days (019 claim_expires_at). LOGGED only:
   * no refund, no takedown (owner ruling 2026-10-26). Present only when there are some.
   */
  expiredUnclaimed?: string[];
  checked: number;
  published: string[];
  failed: string[];
  /** Bound rows whose pending file is missing; the app retries with its own content. */
  missing: string[];
  /** Rows not started because the time budget ran out; picked up next sweep. */
  deferred: string[];
  /** Unpublished bound rows not published because Apple says the subscription is inactive. */
  skippedLapsed: string[];
  /** Sites restored from their pending file (taken_down_at cleared). */
  restored: string[];
  /** Restores that failed (incl. a missing pending file); the flag stays set and they retry next sweep. */
  restoreFailed: string[];
  /** Restore candidates Apple says are not active; left taken down. */
  notRestored: string[];
  /** Sites replaced with the offline page. */
  takenDown: string[];
  /** Takedowns that definitely failed (flag cleared again); retried next sweep. */
  takedownFailed: string[];
  /** Takedowns whose deploy outcome is unknown (e.g. timed out after Vercel accepted it); flag kept. */
  takedownUncertain: string[];
  /** Takedown candidates Apple says are still active (e.g. billing grace); left up. */
  stillActive: string[];
  /** Sandbox purchases Apple says are inactive: taken_down_at stamped (gates closed), website left up. */
  sandboxGatesClosed: string[];
  /** Rows left alone because Apple was unreachable or slow; retried next sweep. */
  appleUnavailable: string[];
  /** Rows Apple can't resolve (not-found, bad-product, bad-bundle); left alone, rotated to the back. */
  appleUnresolvable: string[];
  appleUnavailableCount: number;
  appleUnresolvableCount: number;
  /** M1: sites redeployed without the Book/Shop links a downgrade no longer covers (stored copy stripped). */
  linksStripped: string[];
  /** M1: strip or redeploy failed; the row stays due and is retried next sweep. */
  linksFailed: string[];
  /**
   * H175 (closeUnresolvable, env UNRESOLVABLE_LAPSE_CLOSES=1): lapsed rows Apple no longer finds (a 404 with errorCode 4040010 only, see
   * closesWhenGone) whose taken_down_at was stamped and kept, so Bookings and the Store close. Sandbox: the website is left up.
   * Production: also listed in takenDown or takedownUncertain, since its website is taken offline like any other lapse (a failed offline
   * deploy clears the stamp and lists it in takedownFailed only, retried next sweep). Present only when there are some (switch off: never).
   */
  unresolvableClosed?: string[];
}

export interface IosSweepDeps {
  repo: PurchasesRepo;
  publish(slug: string, opts?: { force: boolean }): Promise<PublishOutcome>;
  /**
   * Deploy the offline placeholder page to this slug's project. Throw an error
   * with `indefinite: true` when it is unknown whether the deploy happened.
   */
  deployOffline(slug: string): Promise<void>;
  /** Apple's live state for a purchase (appleVerify makeVerifier), keyed by originalTransactionId. */
  verify(originalTransactionId: string): Promise<VerifiedTx>;
  /**
   * Deploy the offline page for inactive Sandbox purchases too (env IOS_TAKEDOWN_SANDBOX=1).
   * Default false: their gates still close (taken_down_at), the website stays up.
   */
  takedownSandbox?: boolean;
  /**
   * Before a restore: drop the Book/Shop links the purchase's CURRENT product (Apple's latest)
   * doesn't cover from the slug's pending file (makeStripPending). Never adds links: they come
   * back with the app's next publish. Best effort; absent = skipped.
   */
  stripPending?(slug: string, productId: string): Promise<boolean | void>;
  /**
   * TAKEDOWN_EMAIL=1 only (absent otherwise): called once after the offline deploy of a takedown landed (never for a Sandbox row whose
   * website is left up), with the row and Apple's answer, for the "your website is offline" letter (lib/ios/emailFlows.ts onIosTakedown,
   * which decides whether one is due). Cut off after TAKEDOWN_MAIL_MS; a failure is logged and changes nothing.
   */
  onTakenDown?(row: PurchaseRow, tx: VerifiedTx): Promise<unknown>;
  /**
   * H175, env UNRESOLVABLE_LAPSE_CLOSES=1 (default false: today's "no action, rotated to the back"). In the takedown pass only, a lapsed row
   * Apple answers "transaction not found" for (a 404 with errorCode 4040010; a retryable or code-less 404 never counts; closesWhenGone) is
   * treated as inactive: taken_down_at is stamped, so its gates close. A Sandbox row's website is left up (even with takedownSandbox); a
   * Production row's website is taken offline like any other lapse.
   */
  closeUnresolvable?: boolean;
}

/** Longest the takedown letter may hold one row of the iOS sweep. */
export const TAKEDOWN_MAIL_MS = 10_000;

/**
 * stripPending over the pending-file store: rewrites it only when a link is removed, and
 * returns whether it did. Compare-and-set (e2e I1): a publish landing between the read and the
 * write is never overwritten by the older copy; the strip is re-applied to the fresh copy.
 */
export function makeStripPending(deps: PendingIO): (slug: string, productId: string) => Promise<boolean> {
  return async (slug, productId) => {
    const r = await casPending<boolean>(slug, deps, (pending) => {
      if (!pending?.siteData) return { stop: false };
      const siteData = stripLapsedLinks(pending.siteData, productId);
      if (Object.keys(siteData).length === Object.keys(pending.siteData).length) return { stop: false };
      return { write: { ...pending, siteData }, result: true };
    });
    if (r.exhausted) throw new Error('the stored copy kept changing; strip not applied');
    return r.result === true;
  };
}

/** Errors meaning Apple will never resolve this purchase as-is. */
const PERMANENT_VERIFY_CODES = new Set(['not-found', 'bad-product', 'bad-bundle']);

/** Notifications that say the subscription ended (purchases.ts stores the type in last_notification). */
const ENDED_NOTIFICATIONS = new Set(['EXPIRED', 'GRACE_PERIOD_EXPIRED', 'REVOKE']);

/**
 * Apple's App Store Server API errorCode for "transaction id not found" (TransactionIdNotFoundError, APIError.TRANSACTION_ID_NOT_FOUND in
 * the library; a test pins the two together). Non-retryable. Written out here so this file imports no App Store library code.
 */
export const APPLE_TRANSACTION_ID_NOT_FOUND = 4040010;

/**
 * H175: may the takedown pass close the gates of a lapsed row that Apple no longer finds? Only for a not-found whose lookup in the row's OWN
 * environment answered 404 with Apple's non-retryable "transaction not found" code (4040010). Nothing else counts: a 404 with a retryable
 * code (4040002, 4040004, 4040006: "try again"), with another code (account or app not found, a setting), with an unknown code or with no
 * code at all, a 401 (a bad or rotated key), bad-product / bad-bundle (a setting mistake). Such a row is left alone and asked again next
 * sweep. The row must also still be lapsed by its stored expiry (or revoked) and not taken down. A Sandbox row (cleared Sandbox history,
 * the usual cause) closes on that alone. A Production row also needs Apple's own word that it ended: a revocation or an ended notification
 * (EXPIRED, GRACE_PERIOD_EXPIRED, REVOKE) as the last one stored, since a missed renewal notification leaves a stale expiry behind.
 */
export function closesWhenGone(row: PurchaseRow, err: unknown, now: number): boolean {
  // Read by shape (a VerifyFailure from appleVerify.ts), so this file still imports no App Store library code.
  const e = err as { code?: unknown; misses?: Partial<Record<string, EnvMiss>>; appleErrors?: Partial<Record<string, unknown>> } | null;
  if (!e || e.code !== 'not-found') return false;
  const env = row.environment;
  if (env !== 'Production' && env !== 'Sandbox') return false;
  if (e.misses?.[env] !== 404 || e.appleErrors?.[env] !== APPLE_TRANSACTION_ID_NOT_FOUND) return false;
  if (row.taken_down_at != null || !isLapsed(row, now)) return false;
  if (env === 'Sandbox') return true;
  return row.revoked_at != null || ENDED_NOTIFICATIONS.has(row.last_notification ?? '');
}

/** An offline deploy that may have happened anyway: no HTTP response (timeout/network) from Vercel. */
export function isIndefiniteDeployError(e: any): boolean {
  return !!e && (e.indefinite === true || (e.isAxiosError === true && !e.response));
}

export async function sweepIos(
  deps: IosSweepDeps,
  limit = 50,
  opts: { deadlineMs?: number; lateDeadlineMs?: number; appleTimeoutMs?: number; now?: () => number } = {},
): Promise<IosSweepSummary> {
  const now = opts.now ?? Date.now;
  // One publishSite can take ~150 s and the function is capped at 300 s, so stop
  // starting new rows after 140 s. One budget across all three passes; restore
  // and takedown rows also make Apple calls first, so they stop starting at 120 s.
  const deadlineMs = opts.deadlineMs ?? 140_000;
  const lateDeadlineMs = opts.lateDeadlineMs ?? Math.min(120_000, deadlineMs);
  const appleTimeoutMs = opts.appleTimeoutMs ?? 5_000;
  const start = now();
  const outOfTime = () => now() - start >= deadlineMs;
  const outOfLateTime = () => now() - start >= lateDeadlineMs;

  // A row the owner removed (removed_at, migration 017) is never published, restored or re-linked by
  // the sweep, whatever the repo returned: the SQL filters it too, this is the second lock.
  const notRemoved = (r: PurchaseRow) => r.removed_at == null;
  const rows = (await deps.repo.unpublishedBound(limit)).filter(notRemoved);
  const out: IosSweepSummary = {
    checked: rows.length, published: [], failed: [], missing: [], deferred: [],
    skippedLapsed: [], restored: [], restoreFailed: [], notRestored: [],
    takenDown: [], takedownFailed: [], takedownUncertain: [], stillActive: [], sandboxGatesClosed: [],
    appleUnavailable: [], appleUnresolvable: [], appleUnavailableCount: 0, appleUnresolvableCount: 0,
    linksStripped: [], linksFailed: [],
  };

  // Unclaimed purchases past their 30-day claim window: log only (never refund, never act). Best effort.
  if (deps.repo.expiredUnclaimed) {
    try {
      const stale = await deps.repo.expiredUnclaimed(limit, now());
      if (stale.length) {
        out.expiredUnclaimed = stale.map((r) => r.original_transaction_id);
        for (const r of stale) {
          // Log noise only: a Sandbox purchase, or one whose subscription already ended, is expected here and repeats every sweep.
          // out.expiredUnclaimed above is unchanged.
          if (r.environment === 'Sandbox' || (r.expires_at != null && Date.parse(r.expires_at) < now())) continue;
          console.warn(`[Sweeper:iOS] EXPIRED UNCLAIMED purchase ${r.original_transaction_id} (${r.product_id}, ${r.environment}): paid, never claimed by an account; claim window ended ${r.claim_expires_at}; no action taken`);
        }
      }
    } catch (e: any) {
      console.warn('[Sweeper:iOS] expired-unclaimed scan failed (ignored):', e?.message || e);
    }
  }

  /**
   * Apple's verdict for this row: true active, false inactive, null couldn't ask
   * (the row is skipped). `stamp` records lapse_checked_at whatever the outcome.
   */
  async function appleSaysActive(row: PurchaseRow, slug: string, stamp: boolean, onUnresolvable?: (err: unknown) => void): Promise<{ active: boolean; tx: VerifiedTx } | null> {
    const otid = row.original_transaction_id;
    const checkedAt = now();
    let tx: VerifiedTx | null = null;
    try {
      tx = await withTimeout(deps.verify(otid), appleTimeoutMs, 'Apple verify');
    } catch (err: any) {
      if (PERMANENT_VERIFY_CODES.has(err?.code)) {
        onUnresolvable?.(err);
        // Sandbox rows are expected to fail Apple lookups; log them quietly. Production rows keep the error.
        (row.environment === 'Sandbox' ? console.log : console.error)(`[Sweeper:iOS] Apple can't resolve ${slug} (${otid}): ${err.code}; no action, rotated to the back`);
        out.appleUnresolvable.push(slug);
      } else {
        (row.environment === 'Sandbox' ? console.log : console.error)(`[Sweeper:iOS] Apple lookup failed for ${slug} (${otid}); no action this sweep:`, err?.code || err?.message || err);
        out.appleUnavailable.push(slug);
      }
    }
    if (stamp) {
      await deps.repo.markLapseChecked(otid, checkedAt).catch((e: any) =>
        console.warn(`[Sweeper:iOS] ${slug} (${otid}): stamping lapse_checked_at failed (ignored):`, e?.message || e));
    }
    if (!tx) return null;
    // Record what Apple said (expires_at never moves backwards; a revocation
    // older than this check is cleared if Apple says active). Best effort.
    await deps.repo.upsertVerified(tx, { checkedAt }).catch((e: any) =>
      console.warn(`[Sweeper:iOS] ${slug} (${otid}): refreshing the row from Apple failed (ignored):`, e?.message || e));
    return { active: isActive(tx, now()), tx };
  }

  // Pass 1. Sequential on purpose: deploys are heavy.
  for (const row of rows) {
    const slug = row.site_slug as string;
    // Stop STARTING rows once the budget is spent, so the function returns before Vercel kills it.
    if (outOfTime()) {
      out.deferred.push(slug);
      continue;
    }
    const otid = row.original_transaction_id;
    if (isLapsed(row, now())) {
      const answer = await appleSaysActive(row, slug, false);
      if (answer === null) continue;
      if (!answer.active) {
        out.skippedLapsed.push(slug);
        continue;
      }
    }
    try {
      const outcome = await deps.publish(slug);
      if (outcome.ok) {
        await deps.repo.markPublished(otid);
        out.published.push(slug);
      } else if (outcome.reason === 'no-backup') {
        console.error(`[Sweeper:iOS] MISSING pending file for paid purchase ${otid} (slug ${slug}); re-checked next sweep`);
        out.missing.push(slug);
      } else {
        console.error(`[Sweeper:iOS] FAILED ${slug} (${otid}): ${outcome.reason} ${outcome.error ?? ''}`);
        out.failed.push(slug);
      }
    } catch (err: any) {
      console.error(`[Sweeper:iOS] threw for ${slug} (${otid}):`, err?.message || err);
      out.failed.push(slug);
    }
  }

  // Pass 2: restores. Fetched now, not up front, so a renewal that landed during pass 1 counts.
  // Once the budget is spent the remaining passes are not even queried; next sweep picks them up.
  const restores = outOfLateTime() ? [] : (await deps.repo.restoreCandidates(limit, now())).filter(notRemoved);
  for (const row of restores) {
    const slug = row.site_slug as string;
    if (outOfLateTime()) {
      out.deferred.push(slug);
      continue;
    }
    const otid = row.original_transaction_id;
    const answer = await appleSaysActive(row, slug, true);
    if (answer === null) continue;
    if (!answer.active) {
      out.notRestored.push(slug);
      continue;
    }
    if (deps.stripPending) {
      // The pending copy may carry links from an older, higher tier (a downgrade, then a
      // lapse and a resubscribe). Strip by what Apple says now; the gates stay authoritative.
      await deps.stripPending(slug, answer.tx.productId).catch((e: any) =>
        console.error(`[Sweeper:iOS] ${slug} (${otid}): stripping links before the restore failed (restoring anyway):`, e?.message || e));
    }
    try {
      const outcome = await deps.publish(slug, { force: true });
      if (outcome.ok) {
        await deps.repo.clearTakenDown(otid);
        out.restored.push(slug);
      } else {
        console.error(`[Sweeper:iOS] RESTORE FAILED ${slug} (${otid}): ${outcome.reason} ${outcome.error ?? ''}; flag kept, retried next sweep`);
        out.restoreFailed.push(slug);
      }
    } catch (err: any) {
      console.error(`[Sweeper:iOS] restore threw for ${slug} (${otid}):`, err?.message || err);
      out.restoreFailed.push(slug);
    }
  }

  // Pass 3: takedowns.
  const takedowns = outOfLateTime()
    ? []
    // Sandbox rows too: asking Apple keeps a renewing App Review / TestFlight purchase's stored
    // expiry fresh, and an inactive one closes its Bookings/Store gates (below).
    : await deps.repo.takedownCandidates(limit, now(), { includeSandbox: true });
  for (const row of takedowns) {
    const slug = row.site_slug as string;
    if (outOfLateTime()) {
      out.deferred.push(slug);
      continue;
    }
    const otid = row.original_transaction_id;
    let gone: unknown = null;
    const answer = await appleSaysActive(row, slug, true, deps.closeUnresolvable === true ? (err) => { gone = err; } : undefined);
    // H175: a lapsed row Apple no longer finds is treated as inactive (closesWhenGone). Off: no action, as before.
    let unresolvable = false;
    if (answer === null) {
      if (gone === null || !closesWhenGone(row, gone, now())) continue;
      unresolvable = true;
    } else if (answer.active) {
      out.stillActive.push(slug);
      continue;
    }
    // Stamp first: if we die mid-deploy, or the deploy lands but its outcome is
    // unknown, the flag is set and a later resubscribe is restored.
    try {
      await deps.repo.markTakenDown(otid, now());
    } catch (err: any) {
      if (unresolvable) {
        console.error(`[Sweeper:iOS] ${slug} (${otid}): closing an unresolvable lapsed row failed; retried next sweep:`, err?.message || err);
        continue;
      }
      console.error(`[Sweeper:iOS] takedown not started for ${slug} (${otid}): stamping failed:`, err?.message || err);
      out.takedownFailed.push(slug);
      continue;
    }
    if (unresolvable && row.environment === 'Sandbox') {
      // H175, Sandbox (cleared Sandbox history): gates closed, the website stays up as before, even with IOS_TAKEDOWN_SANDBOX.
      console.log(`[Sweeper:iOS] Sandbox ${slug} (${otid}): lapsed and Apple no longer finds it; Bookings/Store closed, website left up`);
      (out.unresolvableClosed ??= []).push(slug);
      continue;
    }
    if (row.environment === 'Sandbox' && deps.takedownSandbox !== true) {
      // Gates closed (they read taken_down_at); the website stays up for App Review. A
      // resubscribe is restored like any other (a forced republish of the same content).
      console.log(`[Sweeper:iOS] SANDBOX ${slug} (${otid}): inactive per Apple; Bookings/Store closed, website left up`);
      out.sandboxGatesClosed.push(slug);
      continue;
    }
    try {
      await deps.deployOffline(slug);
      console.log(`[Sweeper:iOS] TAKEN DOWN ${slug} (${otid}): ${unresolvable ? 'lapsed and Apple no longer finds it' : 'subscription inactive per Apple'}`);
      out.takenDown.push(slug);
      // H175, Production: taken offline like any other lapse, so the app's "offline" lock and admin's "taken-down" are true.
      if (unresolvable) (out.unresolvableClosed ??= []).push(slug);
      // Never rejects (even a synchronous throw), so a mail problem can never reach the takedown-failed path below.
      // An unresolvable lapse (H175) has no Apple answer: not a failed payment (TAKEDOWN_EMAIL letters only status 3), so no letter.
      if (deps.onTakenDown && answer) {
        await withTimeout(Promise.resolve().then(() => deps.onTakenDown!(row, answer.tx)), TAKEDOWN_MAIL_MS, 'takedown mail')
          .catch((e: any) => console.error(`[Sweeper:iOS] takedown mail for ${slug} (${otid}):`, e?.message || e));
      }
    } catch (err: any) {
      if (isIndefiniteDeployError(err)) {
        console.error(`[Sweeper:iOS] takedown of ${slug} (${otid}) has an UNKNOWN outcome; flag kept:`, err?.message || err);
        out.takedownUncertain.push(slug);
        if (unresolvable) (out.unresolvableClosed ??= []).push(slug);
        continue;
      }
      console.error(`[Sweeper:iOS] takedown failed for ${slug} (${otid}); clearing the flag to retry:`, err?.message || err);
      out.takedownFailed.push(slug);
      await deps.repo.clearTakenDown(otid).catch((e: any) =>
        console.error(`[Sweeper:iOS] ALERT ${slug} (${otid}): offline deploy failed AND clearing taken_down_at failed; site is live but flagged:`, e?.message || e));
    }
  }

  // Pass 4 (e2e M1): a downgrade at renewal queued this site (links_due_at). Strip the Book/Shop
  // links the current product doesn't cover from the stored copy (compare-and-set) and redeploy,
  // so the live buttons stop pointing at paused pages. The product came from a signed App Store
  // notification; no Apple call here. Always redeployed while due (downgrades are rare): a strip
  // that landed in a run whose redeploy failed finds nothing left to strip on the retry, but the
  // live site still needs the deploy. The stamp is cleared only after a good deploy.
  if (deps.repo.linksDue && deps.repo.clearLinksDue && deps.stripPending && !outOfLateTime()) {
    let due: PurchaseRow[] = [];
    try {
      due = (await deps.repo.linksDue(limit)).filter(notRemoved);
    } catch (err: any) {
      // e.g. migration 014 not applied yet: skip the pass, nothing else depends on it.
      console.error('[Sweeper:iOS] link-strip candidates failed (pass skipped):', err?.message || err);
    }
    for (const row of due) {
      const slug = row.site_slug as string;
      if (outOfTime()) {
        out.deferred.push(slug);
        continue;
      }
      const otid = row.original_transaction_id;
      try {
        await deps.stripPending(slug, row.product_id);
        const outcome = await deps.publish(slug, { force: true });
        if (!outcome.ok) {
          console.error(`[Sweeper:iOS] LINK STRIP ${slug} (${otid}): redeploy failed (${outcome.reason}); retried next sweep`);
          out.linksFailed.push(slug);
          continue;
        }
        console.log(`[Sweeper:iOS] ${slug} (${otid}): redeployed without the Book/Shop links the plan no longer covers`);
        out.linksStripped.push(slug);
        await deps.repo.clearLinksDue(otid, row.links_due_at as string);
      } catch (err: any) {
        console.error(`[Sweeper:iOS] link strip for ${slug} (${otid}) failed; retried next sweep:`, err?.message || err);
        out.linksFailed.push(slug);
      }
    }
  }

  out.appleUnavailableCount = out.appleUnavailable.length;
  out.appleUnresolvableCount = out.appleUnresolvable.length;
  return out;
}
