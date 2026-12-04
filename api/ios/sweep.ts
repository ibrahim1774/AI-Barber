// Cron: the iOS sweep (lib/ios/sweep.ts). Publishes paid iOS purchases whose
// publish never finished, restores taken-down sites whose subscription is
// active again, and takes down sites whose subscription has lapsed. Apple's
// live status decides every takedown and restore.
// Independent of the Stripe sweeper (api/publish-sweeper.ts) so neither can
// starve the other of time or be skipped by the other's failure.
import { authorized } from '../../lib/cronAuth.js';
import { publishSite, readPendingSite, readPendingVersioned, writePendingSite } from '../../lib/publishSite.js';
import { deployRenderedSite } from '../../lib/deploySite.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import { offlineHtml } from '../../lib/ios/offlinePage.js';
import { lazyDefaultVerifier } from '../../lib/ios/appleVerify.js';
import { makeStripPending, sweepIos } from '../../lib/ios/sweep.js';
import { findShopForSite } from '../../lib/siteSubpages.js';
import { iosEmailOn } from '../../lib/ios/emails.js';
import { liveIosEmailDeps, onIosTakedown, retryIosWelcomes, sweepIosNotLive } from '../../lib/ios/emailFlows.js';
import { takedownEmailOn } from '../../lib/webApp/emails.js';
import type { PurchaseRow } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';

export const config = { maxDuration: 300 };

/** Longest the "not live yet" email step may add to the response. */
export const NOT_LIVE_STEP_MS = 60_000;
/** Longest the welcome retry step (IOS_WELCOME_RETRY) may add to the response. */
export const WELCOME_RETRY_STEP_MS = 30_000;

export default async function handler(req: any, res: any) {
  if (!authorized(req)) return res.status(401).json({ error: 'Not authorized' });
  try {
    const summary = await sweepIos({
      repo: supabasePurchases(),
      publish: (slug, opts) => publishSite(slug, opts),
      deployOffline: async (slug) => {
        // A site with a shop keeps its manage/order pages (lib/siteSubpages.ts manage-only), so
        // customers' links in emails already sent still work. A failed lookup throws: the
        // takedown is retried on the next sweep rather than shipping without those links.
        const shop = await findShopForSite(slug);
        await deployRenderedSite({ siteId: slug, html: offlineHtml(), subpages: shop ? { mode: 'manage-only' } : null });
      },
      // App Review's sandbox site must never vanish; flipped on for our own device tests.
      takedownSandbox: process.env.IOS_TAKEDOWN_SANDBOX === '1',
      // H175: a lapsed purchase Apple no longer finds (a 404 with errorCode 4040010 only; a retryable or code-less 404 never counts) closes its
      // Bookings/Store gates (Sandbox: website left up; Production: taken offline). Off: no action, as before.
      closeUnresolvable: process.env.UNRESOLVABLE_LAPSE_CLOSES === '1',
      // Apple is asked before every takedown and restore (lib/ios/sweep.ts).
      verify: lazyDefaultVerifier(),
      // A restore drops Book/Shop links the current plan doesn't cover (Phase 4 tiers).
      stripPending: makeStripPending({ readPending: readPendingSite, writePending: writePendingSite, readPendingVersioned }),
      // TAKEDOWN_EMAIL (=== '1'): the "your website is offline" letter for a failed Apple renewal, right after the takedown. Off: no such step.
      ...(takedownEmailOn() ? {
        onTakenDown: (row: PurchaseRow, tx: VerifiedTx) => onIosTakedown(liveIosEmailDeps(undefined, undefined, { requestTimeoutMs: 4_000 }), {
          otid: row.original_transaction_id, environment: tx.environment, status: tx.status, revoked: tx.revoked, expiresAt: tx.expiresAt,
        }),
      } : {}),
    });
    // "Your website isn't live yet" emails: after the takedown sweep, so they can never delay or prevent it. Its own bounded step: raced against
    // a 60 s timer, per-request timeouts on every call, never throws, and absent from the answer (and from every code path) while
    // IOS_EMAIL_NOT_LIVE is not "1".
    let iosEmail: unknown;
    if (iosEmailOn('IOS_EMAIL_NOT_LIVE')) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        iosEmail = await Promise.race([
          sweepIosNotLive(liveIosEmailDeps(undefined, undefined, { requestTimeoutMs: 10_000 })),
          new Promise<{ timedOut: true }>((resolve) => { timer = setTimeout(() => resolve({ timedOut: true }), NOT_LIVE_STEP_MS); }),
        ]);
      } catch (e: any) { console.error('[Sweeper:iOS] not-live email step failed:', e?.message || e); }
      finally { if (timer) clearTimeout(timer); }
    }
    // Welcome retry (H65): a welcome whose send failed at sign-up, inside the first 23 h. Bounded like the step above; absent from the
    // answer (and from every code path) unless IOS_EMAIL_WELCOME and IOS_WELCOME_RETRY are both "1".
    let iosWelcome: unknown;
    if (iosEmailOn('IOS_EMAIL_WELCOME') && process.env.IOS_WELCOME_RETRY === '1') {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        iosWelcome = await Promise.race([
          retryIosWelcomes(liveIosEmailDeps(undefined, undefined, { requestTimeoutMs: 10_000 }), { deadlineMs: WELCOME_RETRY_STEP_MS - 5_000 }),
          new Promise<{ timedOut: true }>((resolve) => { timer = setTimeout(() => resolve({ timedOut: true }), WELCOME_RETRY_STEP_MS); }),
        ]);
      } catch (e: any) { console.error('[Sweeper:iOS] welcome retry step failed:', e?.message || e); }
      finally { if (timer) clearTimeout(timer); }
    }
    return res.status(200).json({ ok: true, ...summary, ...(iosEmail !== undefined ? { iosEmail } : {}), ...(iosWelcome !== undefined ? { iosWelcome } : {}) });
  } catch (err: any) {
    console.error('[Sweeper:iOS] threw:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'iOS sweep failed' });
  }
}
