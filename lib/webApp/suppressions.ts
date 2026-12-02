// Email suppression list (unsubscribe, hard bounce, complaint) for the sign-up reminder mails.
// Keyed by lowercased email; kept after account deletion on purpose. Service role only.
import { sbRest } from './webAppServer.js';
import { takedownEmailOn } from './emails.js';

export type SuppressionReason = 'unsubscribe' | 'bounce' | 'complaint';
type Rest = typeof sbRest;
const norm = (e: string) => e.trim().toLowerCase();
const missing = (e: any) => e?.status === 404; // PostgREST: table not created yet (migration 031 not applied)

/** True when this address must not get reminder mail. A missing table means nobody is suppressed yet; other errors throw (never fail open on an outage). */
export async function isSuppressed(email: string, rest: Rest = sbRest): Promise<boolean> {
  try {
    const rows = await rest(`web_app_email_suppressions?email=eq.${encodeURIComponent(norm(email))}&select=email&limit=1`);
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) {
    if (missing(e)) return false;
    throw e;
  }
}

/**
 * MONEY_MAIL_BOUNCE_ONLY (=== '1', default off): the money letters (the blocked-purchase letter, the Apple billing letter and the iOS welcome)
 * are stopped only by a hard bounce. An opt-out ("stop" reply, unsubscribe) or a spam complaint is about the reminders and stops those only.
 * Off: they read isSuppressed (any row), as before. The "your website is offline" letters (TAKEDOWN_EMAIL) read isBounced whatever this says.
 */
export const moneyMailBounceOnlyOn = (env: Record<string, string | undefined> = process.env): boolean => env.MONEY_MAIL_BOUNCE_ONLY === '1';

/**
 * True when this address hard-bounced (a 'bounce' row). A missing table means nobody; other errors throw (never fail open on an outage).
 * A bounce that arrives after an opt-out or a complaint raises that row to 'bounce' (see suppress) while a switch that reads this is on.
 * Limit: a bounce recorded while both switches were off kept the earlier reason, so it is not seen here.
 */
export async function isBounced(email: string, rest: Rest = sbRest): Promise<boolean> {
  try {
    const rows = await rest(`web_app_email_suppressions?email=eq.${encodeURIComponent(norm(email))}&reason=eq.bounce&select=email&limit=1`);
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) {
    if (missing(e)) return false;
    throw e;
  }
}

/**
 * Adds the address (lowercased); a repeat is ignored, the first reason stays. Returns false when the table is missing.
 * Exception, only while a switch that reads isBounced is on (MONEY_MAIL_BOUNCE_ONLY=1 or TAKEDOWN_EMAIL=1): a hard bounce overwrites an earlier
 * row (reason 'bounce', the bounce's source), so an address that opted out first and bounced later still stops the money letters. An opt-out
 * or complaint never overwrites a bounce. Both off: exactly as before.
 */
export async function suppress(email: string, reason: SuppressionReason, source: string, userId?: string | null, rest: Rest = sbRest, env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const raiseToBounce = reason === 'bounce' && (moneyMailBounceOnlyOn(env) || takedownEmailOn(env));
  try {
    await rest('web_app_email_suppressions?on_conflict=email', {
      method: 'POST', prefer: `resolution=${raiseToBounce ? 'merge-duplicates' : 'ignore-duplicates'},return=minimal`,
      body: { email: norm(email), reason, source, ...(userId ? { user_id: userId } : {}) },
    });
    return true;
  } catch (e) {
    if (missing(e)) return false;
    throw e;
  }
}
