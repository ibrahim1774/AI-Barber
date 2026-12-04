// WEB_WELCOME_RETRY (=== '1', default off; H166): the web welcome ("Welcome! Barber plan active") goes out only while the plan is young
// (Stripe created it less than WELCOME_WINDOW_MS ago), active or trialing, and not set to end. A send that fails is marked
// WELCOME_FAILED_MARK instead of being set back to null, so the next unrelated subscription event (a renewal a month later, the
// customer's cancel) no longer claims and sends it; the 10-minute web lapse cron retries marked rows inside the same window instead.
// The webhook's claim (welcome_sent_at null -> now) still fires the server-side Purchase exactly once; the cron never sends a Purchase.
// Off: the webhook releases a failed send to null and sends on any later claim, as before, and the cron step does not run.
// No migration: web_app_entitlements.welcome_sent_at and created_at exist since 020.
import type { Mail } from './emails.js';

export const webWelcomeRetryOn = (env: Record<string, string | undefined> = process.env) => env.WEB_WELCOME_RETRY === '1';

/** The welcome is only sent within this long of the plan's start. */
export const WELCOME_WINDOW_MS = 24 * 3600_000;
/** welcome_sent_at value for "the send failed, the cron may retry". Never a real send time; never matched by the webhook's is.null claim. */
export const WELCOME_FAILED_MARK = '1970-01-01T00:00:00.000Z';
/** Rows per cron run. */
export const WELCOME_RETRY_LIMIT = 20;

const youngStatus = (s: unknown) => s === 'active' || s === 'trialing';

/** The Stripe subscription (as the webhook fetched it) is young enough for a welcome, active or trialing, and not set to end. */
export function welcomeStillDue(sub: { created?: unknown; cancel_at_period_end?: unknown; status?: unknown }, now: number): boolean {
  if (!youngStatus(sub?.status) || sub?.cancel_at_period_end === true) return false;
  const created = typeof sub?.created === 'number' ? sub.created * 1000 : NaN;
  return Number.isFinite(created) && now - created < WELCOME_WINDOW_MS;
}

export interface WelcomeRow {
  stripe_subscription_id: string; stripe_customer_id: string; user_id: string | null; site_slug: string | null;
  tier: string; environment: 'live' | 'test'; status: string; cancel_at_period_end: boolean; created_at: string;
}

export interface WelcomeRetryDeps {
  /** Marked rows of this mode, active or trialing, not set to end, created after `sinceIso`, oldest first. */
  due(mode: 'live' | 'test', sinceIso: string, limit: number): Promise<WelcomeRow[]>;
  /** welcome_sent_at MARK -> nowIso; true only for the caller that changed it. */
  claim(subId: string, nowIso: string): Promise<boolean>;
  /** welcome_sent_at nowIso (this run's claim) -> MARK. */
  release(subId: string, claimedIso: string): Promise<void>;
  contact(userId: string | null, customerId: string): Promise<{ email: string | null; firstName: string | null }>;
  siteUrl(slug: string | null, userId: string | null, env: 'live' | 'test'): Promise<string | null>;
  welcome(i: { email: string; firstName: string | null; siteUrl: string | null; tier: any }): Mail;
  send(to: string, mail: Mail): Promise<unknown>;
}

export interface WelcomeRetrySummary { due: number; sent: number; noAddress: number; failed: number }

/** The cron side. One row's problem never stops the others; a failed `due` read throws (the route logs it). */
export async function retryWebWelcomes(deps: WelcomeRetryDeps, mode: 'live' | 'test', now: number, opts: { deadline?: number; clock?: () => number } = {}): Promise<WelcomeRetrySummary> {
  const clock = opts.clock ?? Date.now;
  const out: WelcomeRetrySummary = { due: 0, sent: 0, noAddress: 0, failed: 0 };
  const rows = await deps.due(mode, new Date(now - WELCOME_WINDOW_MS).toISOString(), WELCOME_RETRY_LIMIT);
  out.due = rows.length;
  for (const r of rows) {
    if (opts.deadline != null && clock() >= opts.deadline) break;
    // Checked again in code: the window, the status and the cancel flag.
    const created = Date.parse(r.created_at);
    if (r.environment !== mode || !youngStatus(r.status) || r.cancel_at_period_end || !Number.isFinite(created) || now - created >= WELCOME_WINDOW_MS) continue;
    const claimedIso = new Date(now).toISOString();
    let claimed = false;
    try { claimed = await deps.claim(r.stripe_subscription_id, claimedIso); }
    catch (e: any) { console.error('[web-app welcome retry] claim failed:', e?.message || e); }
    if (!claimed) continue;
    try {
      const { email: to, firstName } = await deps.contact(r.user_id, r.stripe_customer_id);
      if (!to) { out.noAddress++; continue; } // as the webhook: no address, the claim stays
      await deps.send(to, deps.welcome({ email: to, firstName, siteUrl: await deps.siteUrl(r.site_slug, r.user_id, r.environment), tier: r.tier }));
      out.sent++;
      console.info('[web-app welcome retry] sent', { subscription: r.stripe_subscription_id });
    } catch (e: any) {
      out.failed++;
      console.error('[web-app welcome retry] send failed, retried next run:', e?.message || e);
      await deps.release(r.stripe_subscription_id, claimedIso).catch((e2: any) => console.error('[web-app welcome retry] release failed:', e2?.message || e2));
    }
  }
  return out;
}

// ---------- live ----------

export async function liveWelcomeRetryDeps(): Promise<WelcomeRetryDeps> {
  const { sbRest } = await import('./webAppServer.js');
  const { contactFor, liveSiteUrlFor } = await import('./dunning.js');
  const { sendMail, welcomeEmail } = await import('./emails.js');
  const enc = encodeURIComponent;
  const MARK = enc(WELCOME_FAILED_MARK);
  return {
    async due(mode, sinceIso, limit) {
      return ((await sbRest(`web_app_entitlements?welcome_sent_at=eq.${MARK}&environment=eq.${mode}&status=in.(active,trialing)&cancel_at_period_end=is.false&created_at=gt.${enc(sinceIso)}&select=stripe_subscription_id,stripe_customer_id,user_id,site_slug,tier,environment,status,cancel_at_period_end,created_at&order=created_at.asc&limit=${limit}`)) ?? []) as WelcomeRow[];
    },
    async claim(subId, nowIso) {
      const got = await sbRest(`web_app_entitlements?stripe_subscription_id=eq.${enc(subId)}&welcome_sent_at=eq.${MARK}`, { method: 'PATCH', body: { welcome_sent_at: nowIso }, prefer: 'return=representation' });
      return Array.isArray(got) && got.length > 0;
    },
    async release(subId, claimedIso) {
      await sbRest(`web_app_entitlements?stripe_subscription_id=eq.${enc(subId)}&welcome_sent_at=eq.${enc(claimedIso)}`, { method: 'PATCH', body: { welcome_sent_at: WELCOME_FAILED_MARK } });
    },
    contact: contactFor,
    siteUrl: liveSiteUrlFor,
    welcome: (i) => welcomeEmail(i),
    send: (to, mail) => sendMail(to, mail),
  };
}
