// Cron (every 10 min): takes down web-app sites whose subscription ended, restores them when paid again.
// 200 { skipped: true } unless WEB_APP_ENTITLEMENTS=1. See lib/webApp/lapse.ts.
// (Sign-up reminders and the sign-up sheet log run in their own cron, /api/web-app/nudges.)
import { authorizedStrict } from '../../lib/cronAuth.js';
import { liveIosOverlapDeps, liveWebSweepDeps, sweepIosOverlap, sweepWebApp } from '../../lib/webApp/lapse.js';
import { sweepDunning } from '../../lib/webApp/dunning.js';
import { sweepDuplicates } from '../../lib/webApp/duplicates.js';
import { keyMode } from '../../lib/webApp/stripeCore.js';
import { webAppCheckoutOn, webAppEntitlementsOn } from '../../lib/webApp/webAppServer.js';
import { runAccountMaintenance } from '../../lib/account/maintenance.js';
import { guardMode } from '../../lib/account/sites.js';

export const config = { maxDuration: 300 };
/** The link-strip backstop starts only when the run so far took less than this (its one redeploy can take minutes). */
const LINK_STRIP_START_BEFORE_MS = 60_000;

/** The welcome retry step stops starting new rows after this long. */
export const WELCOME_RETRY_STEP_MS = 30_000;
/** The welcome step's deadline only stops it starting new rows; a hung send would still hold the run. Like api/ios/sweep.ts, the step is raced
 * against a timer (a little past the deadline), so the link strip after it still gets its turn. A step cut off answers { timedOut: true }. */
export const WELCOME_RETRY_CUTOFF_MS = WELCOME_RETRY_STEP_MS + 5_000;
export async function raceWelcomeRetry<T>(step: Promise<T>, ms: number = WELCOME_RETRY_CUTOFF_MS): Promise<T | { timedOut: true }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([step, new Promise<{ timedOut: true }>((resolve) => { timer = setTimeout(() => resolve({ timedOut: true }), ms); })]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default async function handler(req: any, res: any) {
  // Flag first: with WEB_APP_ENTITLEMENTS off this answers exactly as before, secret or not.
  if (!webAppEntitlementsOn()) return res.status(200).json({ skipped: true });
  // Web-app cron: the Bearer secret is required (no user-agent fallback). Fails closed when it is not configured.
  const auth = authorizedStrict(req);
  if (auth === 'no-secret') {
    console.error('[web-app lapse] CRON_SECRET not set; refusing');
    return res.status(503).json({ error: 'cron-secret-missing' });
  }
  if (auth === 'denied') return res.status(401).json({ error: 'Not authorized' });
  const started = Date.now();
  try {
    // LAPSE_REREAD_STRIPE (=== '1', default off): first, entitled plans whose period end passed are re-read from Stripe and extended when
    // Stripe says active/trialing (a renewal webhook that never arrived must not close Bookings and Store). Best effort; off: not loaded.
    const periodReread = process.env.LAPSE_REREAD_STRIPE === '1'
      ? await import('../../lib/webApp/periodReread.js').then((m) => {
        const rereadMode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
        return rereadMode ? m.rereadEndedPeriods(m.livePeriodRereadDeps(rereadMode)) : null;
      }).catch((e: any) => { console.error('[web-app period reread]', e?.message || e); return null; })
      : undefined;
    const summary = await sweepWebApp(await liveWebSweepDeps());
    const dunning = await sweepDunning().catch((e: any) => { console.error('[web-app dunning]', e?.message || e); return null; });
    // Backstops, best effort and independent of each other (an error in one never fails the sweep).
    const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
    const duplicates = mode && webAppCheckoutOn() ? await sweepDuplicates(mode).catch((e: any) => { console.error('[web-app dup sweep]', e?.message || e); return null; }) : null;
    const iosOverlap = mode ? await sweepIosOverlap(liveIosOverlapDeps(mode)).catch((e: any) => { console.error('[web-app ios-overlap]', e?.message || e); return null; }) : null;
    // Domain backstop: a plan-end that failed earlier (Stripe outage) is retried. Best effort, idempotent.
    const domainRenewal = mode ? await import('../../lib/webApp/domainPlanEnd.js').then(async (m) => m.sweepDomainRenewal(await m.livePlanEndDeps(mode))).catch((e: any) => { console.error('[web-app domain renewal backstop]', e?.message || e); return null; }) : null;
    // Once-a-day account clean-ups (address rows when ONE_SITE_GUARD is on; expired kept copies), throttled by maintenance_runs. The answer keeps today's shape while the guard is off.
    const accountMaintenance = await runAccountMaintenance().catch((e: any) => { console.error('[web-app account maintenance]', e?.message || e); return null; });
    // WEB_WELCOME_RETRY=1 (H166): welcome emails whose send failed, inside the plan's first day (20 per run, never a Purchase). Off: not loaded, not in the answer.
    const welcomeRetry = process.env.WEB_WELCOME_RETRY === '1'
      ? (mode ? await raceWelcomeRetry(import('../../lib/webApp/welcomeRetry.js').then(async (m) => m.retryWebWelcomes(await m.liveWelcomeRetryDeps(), mode, Date.now(), { deadline: Date.now() + WELCOME_RETRY_STEP_MS }))
        .catch((e: any) => { console.error('[web-app welcome retry]', e?.message || e); return null; })) : null)
      : undefined;
    // The welcome retry runs first: it is bounded (WELCOME_RETRY_STEP_MS); the link strip below then still starts only while the run is under a minute.
    // WEB_DOWNGRADE_STRIP_LINKS (=== '1', default off; H99): accounts with a plan row updated in the last day (any update, renewals too; every
    // row of the window is read, up to 1000 accounts) are re-checked for Book / Shop links the plan no longer covers (the webhook's own strip
    // failed or was cut short); no check starts after 45 s of it, at most one strip per run (plus one more redeploy when the plan went up during
    // it), and only when this run so far took under a minute (a redeploy can take minutes, the function stops at 300 s). Best effort. Off: not
    // loaded, no new key in the answer.
    const linkStrip = process.env.WEB_DOWNGRADE_STRIP_LINKS === '1' && mode
      ? (Date.now() - started < LINK_STRIP_START_BEFORE_MS
        ? await import('../../lib/webApp/downgradeLinks.js').then(async (m) => m.sweepDowngradedLinks(await m.liveLinkStripDeps(mode))).catch((e: any) => { console.error('[web-app link strip backstop]', e?.message || e); return null; })
        : { skipped: 'late' as const })
      : undefined;
    return res.status(200).json({ ok: true, ...summary, dunning, duplicates, iosOverlap, domainRenewal, ...(accountMaintenance && guardMode() !== 'off' ? { accountMaintenance } : {}), ...(periodReread !== undefined ? { periodReread } : {}), ...(welcomeRetry !== undefined ? { welcomeRetry } : {}), ...(linkStrip !== undefined ? { linkStrip } : {}) });
  } catch (err: any) {
    console.error('[Sweeper:web] threw:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'web-app sweep failed' });
  }
}
