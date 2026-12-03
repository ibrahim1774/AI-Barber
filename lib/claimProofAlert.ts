// H78 review round 1: the operator alert when CLAIM_NEEDS_EMAIL_PROOF (lib/emailProof.ts) stops a claim by email.
//
// With the switch on, an account signed in with the email a site_owners row waits for claims it only with the owner's
// hand proof. A real legacy buyer whose row still waits (paid signed out, or the webhook or sweeper published first)
// is then refused a new checkout for their own site (409 site-owned, lib/checkoutGuard.ts), which is the correct
// answer: a matching email is no proof. But nobody was told, and the old dashboard only says the name is taken. So the
// checkout guard alerts the operator in exactly that case (lib/siteOwners.ts claimWaitsForProof). The account's email
// equals the row's checkout email by construction, so that is no proof: support gives a real buyer the site through the
// hand-proof steps (contract section 2c), after which the account claims the row itself at its next call. Review round
// 2: the mail used to point to set-web-owner, which makes any confirmed account the owner at once, so run on
// the matching email alone it hands the site to whoever registered the address; it now points to the hand proof only.
// Never shown to a customer. Nothing is sent with the switch off.
import { withTimeout } from './ios/timeout.js';

export interface ClaimProofAlert {
  slug: string;
  /** The signed-in caller the switch stopped. */
  userId: string;
  email: string | null;
}

/** The plain operator alert (WEB_APP_ALERT_EMAIL). */
export function claimProofAlertMail(a: ClaimProofAlert): { subject: string; lines: string[] } {
  return {
    subject: `Waiting row needs the hand proof: ${a.slug}`,
    lines: [
      `site: ${a.slug} (https://${a.slug}.vercel.app)`,
      `account: ${a.userId}`,
      `email: ${a.email ?? '(unknown)'}`,
      'The waiting row needs the hand proof: CLAIM_NEEDS_EMAIL_PROOF refused this account a new checkout for the site (409 site-owned).',
      'Its email matching the row is no proof, so do not run set-web-owner for this account on that alone. Follow the hand-proof steps in docs/one-account-app-contract.md section 2c: the account then claims the row at its next call.',
    ],
  };
}

const WINDOW_MS = 6 * 3600 * 1000;
const HOUR_MS = 3600 * 1000;

/**
 * At most one mail per site and account per window on this instance (a buyer may retry the checkout many times), and
 * at most `maxPerHour` attempts an hour in all; the rest are only logged. Only an account whose confirmed email is a
 * waiting row's own email can cause one, so the keys are few. Never throws; waits at most `timeoutMs` per mail. A
 * failed or timed-out send forgets its key, so a later refusal tries again.
 */
export function makeClaimProofAlerter(
  send: (subject: string, lines: string[]) => Promise<void>,
  opts: { now?: () => number; windowMs?: number; timeoutMs?: number; maxKeys?: number; maxPerHour?: number } = {},
): (a: ClaimProofAlert) => Promise<boolean> {
  const now = opts.now ?? Date.now;
  const windowMs = opts.windowMs ?? WINDOW_MS;
  const timeoutMs = opts.timeoutMs ?? 4000;
  const maxKeys = opts.maxKeys ?? 500;
  const maxPerHour = opts.maxPerHour ?? 10;
  const sent = new Map<string, number>();
  let hourStart = -Infinity;
  let hourCount = 0;
  return async (a) => {
    const key = `${a.slug}|${a.userId}`;
    const t = now();
    const last = sent.get(key);
    if (last !== undefined && t - last < windowMs) return false;
    if (t - hourStart >= HOUR_MS) { hourStart = t; hourCount = 0; }
    if (hourCount >= maxPerHour) {
      console.warn(`[checkout] ${a.slug}: claim-proof alert not mailed (over ${maxPerHour} this hour on this instance): account ${a.userId}`);
      return false;
    }
    hourCount++;
    sent.delete(key);
    sent.set(key, t);
    while (sent.size > maxKeys) sent.delete(sent.keys().next().value as string);
    try {
      const { subject, lines } = claimProofAlertMail(a);
      await withTimeout(Promise.resolve().then(() => send(subject, lines)), timeoutMs, 'claim-proof alert');
      return true;
    } catch (e: any) {
      sent.delete(key);
      console.error(`[checkout] ${a.slug}: claim-proof alert failed (ignored):`, e?.message || e);
      return false;
    }
  };
}
