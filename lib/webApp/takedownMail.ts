// TAKEDOWN_EMAIL (=== '1', default off): one "your website is offline" letter when the web lapse sweep (lib/webApp/lapse.ts) has really
// taken a site offline because the plan ended for NON-PAYMENT. The Apple twin is onIosTakedown in lib/ios/emailFlows.ts.
// Off: the sweep is given no mail step at all, so nothing here is read or sent.
// Who: Stripe status 'unpaid', or 'canceled' with cancellation_details.reason 'payment_failed' (Stripe gave up retrying). A plan the
// customer cancelled, a dispute, or anything unknown: no letter. Once only: the sweep reaches this step once per takedown (it only takes
// down rows whose taken_down_at is empty, and calls this after the offline deploy landed); the Resend Idempotency-Key (site + subscription)
// also drops a second send within 24 hours, e.g. two overlapping sweeps. Never throws: a mail problem must never change a takedown.
import { contactFor } from './dunning.js';
import { sendMail, takedownEmailOn, webOfflineEmail, type Mail } from './emails.js';
import { isBounced, isSuppressed, moneyMailBounceOnlyOn } from './suppressions.js';
import { stripeCall } from './webAppServer.js';
import { stampedSiteUrl } from '../ios/siteUrlFor.js';

export { takedownEmailOn };

/** Stripe ended this subscription because it was not paid. Fails closed: anything else, or an unreadable object, is false. */
export function endedForNonPayment(sub: any): boolean {
  if (!sub || typeof sub !== 'object') return false;
  if (sub.status === 'unpaid') return true;
  return sub.status === 'canceled' && sub.cancellation_details?.reason === 'payment_failed';
}

export interface WebTakedownMailDeps {
  env: Record<string, string | undefined>;
  /** The Stripe subscription (GET). Throws on an error. */
  subscription(id: string): Promise<any>;
  /** The account's address and first name (lib/webApp/dunning.ts contactFor: the account's own email, else the Stripe customer's). */
  contact(userId: string | null, customerId: string): Promise<{ email: string | null; firstName: string | null }>;
  isSuppressed(email: string): Promise<boolean>;
  /** Read instead of isSuppressed with MONEY_MAIL_BOUNCE_ONLY=1 (a money letter: only a hard bounce stops it). */
  isBounced?(email: string): Promise<boolean>;
  siteUrl(slug: string): Promise<string | null>;
  send(to: string, mail: Mail, idempotencyKey: string): Promise<string>;
}
export type WebTakedownMailResult = 'off' | 'not_non_payment' | 'no_email' | 'suppressed' | 'sent' | 'error';

export async function onWebTakedown(deps: WebTakedownMailDeps, row: { slug: string; stripe_subscription_id: string; user_id: string | null }): Promise<WebTakedownMailResult> {
  if (!takedownEmailOn(deps.env)) return 'off';
  // A free row has no Stripe subscription (the sweep never takes one down; second lock).
  if (!row.stripe_subscription_id || row.stripe_subscription_id.startsWith('free:')) return 'not_non_payment';
  try {
    const sub = await deps.subscription(row.stripe_subscription_id);
    if (!endedForNonPayment(sub)) return 'not_non_payment';
    const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? '';
    const { email, firstName } = await deps.contact(row.user_id, customer);
    const to = email?.trim();
    if (!to) return 'no_email';
    if (await (moneyMailBounceOnlyOn(deps.env) && deps.isBounced ? deps.isBounced(to) : deps.isSuppressed(to))) return 'suppressed';
    let siteUrl: string | null = null;
    try { siteUrl = await deps.siteUrl(row.slug); } catch { /* the letter goes without the address */ }
    await deps.send(to, webOfflineEmail({ firstName, siteUrl, unpaid: sub.status === 'unpaid' }), `web-app:offline:${row.slug}:${row.stripe_subscription_id}`);
    console.info('[web-app takedown mail] sent', { slug: row.slug });
    return 'sent';
  } catch (e: any) {
    console.error('[web-app takedown mail] failed', row.slug, e?.status ?? e?.message ?? e);
    return 'error';
  }
}

export function liveWebTakedownMailDeps(env: Record<string, string | undefined> = process.env): WebTakedownMailDeps {
  const enc = encodeURIComponent;
  return {
    env,
    subscription: (id) => stripeCall(`subscriptions/${enc(id)}`, null, 'GET'),
    contact: (userId, customerId) => contactFor(userId, customerId),
    isSuppressed: (email) => isSuppressed(email),
    isBounced: (email) => isBounced(email),
    siteUrl: (slug) => stampedSiteUrl(slug),
    send: (to, mail, key) => sendMail(to, mail, fetch, key),
  };
}
