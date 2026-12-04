// A purchase the server refused to tie (or, in ONE_SITE_GUARD=alert, would have refused): the record (migration 039), the alert to the
// owner and the one email to the barber. NEVER throws: a failure here must not change the answer of a publish, a plan check or a Move.
//   record  insert-ignore on (original_transaction_id, user_id)
//   alert   once per pair: claim `alerted_at` (conditional update where it is still null), alertOwner, on failure release the claim
//   email   once per pair, ONLY when `email` is true (a real refusal: ONE_SITE_GUARD=1 and a Production purchase). Claim `emailed_at`, send
//           with an idempotency key, on failure release. There is no separate "mark": the claim stamp is the sent time (039 has no resend id column).
//   alert mode never emails: the purchase WAS tied there, so "the new subscription was not used" would be false.
//   reason 'mixed' is alerted only, unless BLOCKED_EMAIL_MIXED=1 (H131): then it gets the web-account letter under the same rules, so a web payer
//   on an old iPhone build (which shows "use a different account") still gets the cancel advice.
// Claim/send/release follows lib/ios/emailFlows.ts billing (claimBilling / send / markBilling / releaseBilling).
// Known limit (same as the billing mail): a crash between the claim and the send loses that one email; nothing is ever sent twice.
// Missing table (migration 039 not applied): no ledger, so no email; the alert goes to the log only.
import { isInternalTestEmail, liveSignupNudgeDeps, type AdminUser } from '../webApp/signupNudges.js';
import { alertOwner, sendMail, type Mail } from '../webApp/emails.js';
import { isBounced, isSuppressed, moneyMailBounceOnlyOn } from '../webApp/suppressions.js';
import { sbRest } from '../webApp/webAppServer.js';
import { blockedPurchaseEmail } from './blockedEmails.js';

export type BlockReason = 'web-account' | 'other-apple-id' | 'mixed';
export type Stamp = 'alerted_at' | 'emailed_at';

export interface BlockedInfo {
  /** The purchase, or 'web-publish:<the other address>' for a web publish that was refused an address (a different refusal alerts again). */
  otid: string;
  uid: string;
  reason: BlockReason;
  /** The address the account already holds (for the alert text). */
  slug: string | null;
  /** The purchase's environment: only a Production purchase is ever emailed (as emailFlows). */
  environment: 'Production' | 'Sandbox' | null;
  /** web-account / mixed: false = the account's web plan has ended (the letter says so and offers renewal). Absent counts as live. */
  planLive?: boolean;
  /** The guard is enforcing: send the barber email. Alert mode passes false. */
  email: boolean;
  /**
   * H16: the guard is enforcing (ONE_SITE_GUARD=1), for the owner alert's wording only. A refusal at '1' that is not emailed (a Move, an address
   * refusal on publish) passes true here and false in `email`. Absent: read from `email`, exactly as before. Never changes what is recorded or sent.
   */
  enforcing?: boolean;
  /** H16: the alert's "enforcing:" line, when the default ("yes, the purchase was not tied" / "no (alert mode), ...") is not what happened. */
  outcome?: string;
  /** Where it happened, for the alert text. */
  where: string;
}

export interface BlockedDeps {
  now(): number;
  /** Insert-ignore; true when this call created the row. Throws {status:404} while the table is missing. */
  record(otid: string, uid: string, reason: BlockReason): Promise<boolean>;
  /** Atomic: true for the one caller that moved the stamp from null to `stamp`. */
  claim(field: Stamp, otid: string, uid: string, stamp: string): Promise<boolean>;
  /** Reset the stamp to null only while it still equals `stamp`. */
  release(field: Stamp, otid: string, uid: string, stamp: string): Promise<void>;
  adminUser(uid: string): Promise<AdminUser | null>;
  isSuppressed(email: string): Promise<boolean>;
  /** MONEY_MAIL_BOUNCE_ONLY=1 only: the address hard-bounced (lib/webApp/suppressions.ts isBounced). Absent: isSuppressed is read, as with the switch off. */
  isBounced?(email: string): Promise<boolean>;
  send(to: string, mail: Mail, idempotencyKey: string): Promise<string>;
  alert(subject: string, lines: string[]): Promise<void>;
}

const short = (id: string) => id.slice(-4);
/** H131 BLOCKED_EMAIL_MIXED=1 (read as === '1', default off): a 'mixed' refusal is emailed like 'web-account' (its letter). Off: alert only. */
export const blockedEmailMixedOn = (env: Record<string, string | undefined> = process.env): boolean => env.BLOCKED_EMAIL_MIXED === '1';
/** H16: whether the guard was enforcing, for the alert text. Absent `enforcing`: today's reading of `email`. */
const enforcingOf = (info: BlockedInfo): boolean => info.enforcing ?? info.email;
const enforcingLine = (info: BlockedInfo): string =>
  `enforcing: ${info.outcome ?? (enforcingOf(info) ? 'yes, the purchase was not tied' : 'no (alert mode), the purchase was tied as before')}`;

// The fallback alert used when the ledger is missing or unwritable has no once-only record, so it is limited to one per account per hour. In memory only
// (per function instance): a cold instance may alert again, which is acceptable for a fallback.
const FALLBACK_ALERT_MS = 3600_000;
const lastFallback = new Map<string, number>();
const fallbackDue = (uid: string, now: number): boolean => {
  const last = lastFallback.get(uid);
  if (last !== undefined && now - last < FALLBACK_ALERT_MS) return false;
  if (lastFallback.size > 2000) lastFallback.clear();
  lastFallback.set(uid, now);
  return true;
};
/** Tests only. */
export const resetFallbackAlerts = () => lastFallback.clear();

export async function reportBlocked(info: BlockedInfo, deps: BlockedDeps = liveBlockedDeps()): Promise<void> {
  try {
    try { await deps.record(info.otid, info.uid, info.reason); }
    catch (e: any) {
      // No ledger (migration 039 missing, or the table cannot be written): there is no once-only record, so the barber is NOT emailed. The owner is still told,
      // best effort (it may repeat on a retry, which is better than silence).
      console.error(`[one-site] ALERT (no ledger: ${e?.status === 404 ? 'migration 039 missing' : 'write failed'}) ${info.where}: ${info.reason} otid=...${short(info.otid)} user=${info.uid}`);
      if (!fallbackDue(info.uid, deps.now())) return;
      try {
        await deps.alert('Prime Barber: one-site guard refusal (no blocked_purchases ledger)', [
          `reason: ${info.reason}`, `where: ${info.where}`, `purchase: ${info.otid}`, `user: ${info.uid}`, `environment: ${info.environment ?? '(unknown)'}`,
          `account address: ${info.slug ?? '(none)'}`, `enforcing: ${info.outcome ?? (enforcingOf(info) ? 'yes' : 'no (alert mode)')}`, 'The ledger could not be used, so no email was sent to the barber.',
        ]);
      } catch { /* best effort */ }
      return;
    }
    // Alert, once per pair.
    const aStamp = new Date(deps.now()).toISOString();
    if (await deps.claim('alerted_at', info.otid, info.uid, aStamp)) {
      // The owner needs to know WHO: the account's email (best effort) and whether it already has a site address.
      let acctEmail = '(unknown)';
      try { acctEmail = (await deps.adminUser(info.uid))?.email?.trim() || '(unknown)'; } catch { /* alert without it */ }
      try {
        await deps.alert(info.email ? 'Prime Barber: Apple purchase not tied to a web account' : enforcingOf(info) ? 'Prime Barber: one-site guard report (enforcing, no email to the barber)' : 'Prime Barber: one-site guard would refuse an Apple purchase (alert mode)', [
          `reason: ${info.reason}`, `where: ${info.where}`, `purchase: ${info.otid}`, `user: ${info.uid}`, `environment: ${info.environment ?? '(unknown)'}`,
          `account email: ${acctEmail}`, ...(info.slug ? [] : ['site address: none yet']), ...(info.planLive === false ? ['web plan: ended'] : []),
          `account address: ${info.slug ?? '(none)'}`, enforcingLine(info),
        ]);
      } catch (e: any) {
        await deps.release('alerted_at', info.otid, info.uid, aStamp).catch(() => {});
        console.error('[one-site] alert failed:', e?.message || e);
      }
    }
    if (!info.email || info.environment !== 'Production' || (info.reason === 'mixed' && !blockedEmailMixedOn())) return;
    // Email, once per pair. Every stop condition is checked BEFORE the claim, so a held email can still go out later.
    const user = await deps.adminUser(info.uid);
    const to = user?.email?.trim();
    // A money letter: with MONEY_MAIL_BOUNCE_ONLY=1 only a hard bounce stops it (a reminder opt-out or complaint does not). Off: any row on the list, as before.
    if (!to || isInternalTestEmail(to) || (await (moneyMailBounceOnlyOn() && deps.isBounced ? deps.isBounced(to) : deps.isSuppressed(to)))) return;
    const eStamp = new Date(deps.now()).toISOString();
    if (!(await deps.claim('emailed_at', info.otid, info.uid, eStamp))) return;
    try {
      await deps.send(to, blockedPurchaseEmail(info.reason, to, info.planLive !== false), `one-site:blocked:${info.otid}:${info.uid}`);
      console.info('[one-site] blocked-purchase email sent', { userId: info.uid, reason: info.reason });
    } catch (e: any) {
      await deps.release('emailed_at', info.otid, info.uid, eStamp).catch(() => {});
      console.error('[one-site] blocked-purchase email failed:', e?.status ?? e?.message ?? e);
    }
  } catch (e: any) {
    console.error('[one-site] could not report a blocked purchase:', e?.status ?? e?.message ?? e);
  }
}

const enc = encodeURIComponent;
export function liveBlockedDeps(rest: typeof sbRest = sbRest): BlockedDeps {
  const pair = (otid: string, uid: string) => `blocked_purchases?original_transaction_id=eq.${enc(otid)}&user_id=eq.${enc(uid)}`;
  return {
    now: () => Date.now(),
    async record(otid, uid, reason) {
      const got = await rest('blocked_purchases?on_conflict=original_transaction_id,user_id', {
        method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: { original_transaction_id: otid, user_id: uid, reason },
      });
      return Array.isArray(got) && got.length > 0;
    },
    async claim(field, otid, uid, stamp) {
      const got = await rest(`${pair(otid, uid)}&${field}=is.null`, { method: 'PATCH', prefer: 'return=representation', body: { [field]: stamp } });
      return Array.isArray(got) && got.length > 0;
    },
    async release(field, otid, uid, stamp) {
      await rest(`${pair(otid, uid)}&${field}=eq.${enc(stamp)}`, { method: 'PATCH', prefer: 'return=minimal', body: { [field]: null } });
    },
    adminUser: (uid) => liveSignupNudgeDeps('live', rest).adminUser(uid),
    isSuppressed: (email) => isSuppressed(email, rest),
    isBounced: (email) => isBounced(email, rest),
    send: (to, mail, key) => sendMail(to, mail, fetch, key),
    alert: alertOwner,
  };
}
