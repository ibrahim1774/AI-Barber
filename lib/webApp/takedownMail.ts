// TAKEDOWN_EMAIL (=== '1', default off): one "your website is offline" letter when the web lapse sweep (lib/webApp/lapse.ts) has really
// taken a site offline because the plan ended for NON-PAYMENT. The Apple twin is onIosTakedown in lib/ios/emailFlows.ts.
// Off: the sweep is given no mail step at all, so nothing here is read or sent.
// Who: Stripe status 'unpaid', or 'canceled' with cancellation_details.reason 'payment_failed' (Stripe gave up retrying). A plan the
// customer cancelled, a dispute, or anything unknown: no letter. Once only: the sweep reaches this step once per takedown (it only takes
// down rows whose taken_down_at is empty, and calls this after the offline deploy landed); the Resend Idempotency-Key (site + subscription)
// also drops a second send within 24 hours, e.g. two overlapping sweeps. Never throws: a mail problem must never change a takedown.
// The opt-out list: only a hard bounce stops this letter, whatever MONEY_MAIL_BOUNCE_ONLY says (a money letter behind its own new switch, so
// there is no older behaviour to keep, and a reminder opt-out or complaint must not silence it: H162).
// The ended ('canceled') letter says "sign in and choose a plan" only when checkout would take that payment; for an account it would refuse
// (an App Store plan: see checkoutRefusesForAppStore) it asks for a reply instead. When that read fails: no letter.
import { contactFor } from './dunning.js';
import { sendMail, takedownEmailOn, webOfflineEmail, type Mail } from './emails.js';
import { isBounced } from './suppressions.js';
import { stripeCall } from './webAppServer.js';
import { keyMode } from './stripeCore.js';
import { appStoreStateOf, type AppStoreState } from './appStoreGuard.js';
import { accountKindReading, type AccountKind, type KindEnv } from '../account/kind.js';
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
  /** The address hard-bounced: the only list reason that stops this letter (a missing table means nobody). */
  isBounced(email: string): Promise<boolean>;
  /** Would checkout refuse this account a new card plan because of the App Store (checkoutRefusesForAppStore)? Throws on an error. */
  checkoutRefuses(userId: string): Promise<boolean>;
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
    if (await deps.isBounced(to)) return 'suppressed';
    const unpaid = sub.status === 'unpaid';
    // Ended plan: "choose a plan" only when checkout would take it. No account to check, or one checkout refuses: the reply-to-us letter.
    // 'unpaid' is not affected: its way back is the billing portal, which does not read the account's kind.
    const helpOnly = !unpaid && (!row.user_id || (await deps.checkoutRefuses(row.user_id)));
    let siteUrl: string | null = null;
    try { siteUrl = await deps.siteUrl(row.slug); } catch { /* the letter goes without the address */ }
    await deps.send(to, webOfflineEmail({ firstName, siteUrl, unpaid, helpOnly }), `web-app:offline:${row.slug}:${row.stripe_subscription_id}`);
    console.info('[web-app takedown mail] sent', { slug: row.slug });
    return 'sent';
  } catch (e: any) {
    console.error('[web-app takedown mail] failed', row.slug, e?.status ?? e?.message ?? e);
    return 'error';
  }
}

export interface CheckoutGuardReads {
  appStoreState(userId: string, mode: 'live' | 'test'): Promise<AppStoreState>;
  kind(userId: string, env: KindEnv): Promise<{ kind: AccountKind }>;
}
const liveCheckoutGuardReads: CheckoutGuardReads = { appStoreState: (uid, mode) => appStoreStateOf(uid, mode), kind: (uid, kindEnv) => accountKindReading(uid, kindEnv) };

/**
 * Would POST /api/web-app/checkout answer 409 for this account because of the App Store? The same reads and rules as api/web-app/checkout.ts:
 * a live counted App Store purchase ('active') always; then with GATE_ANY_SOURCE=1 an 'apple' or 'mixed' account, else a shop still tied to an
 * App Store purchase ('linked'). Sandbox rows count only on a test key (appStoreStateOf, kind env). Throws on a lookup error or an unknown key.
 */
export async function checkoutRefusesForAppStore(userId: string, env: Record<string, string | undefined> = process.env, reads: CheckoutGuardReads = liveCheckoutGuardReads): Promise<boolean> {
  const mode = keyMode(env.STRIPE_WEBAPP_SECRET_KEY);
  if (!mode) throw new Error('STRIPE_WEBAPP_SECRET_KEY missing or unrecognised');
  const appStore = await reads.appStoreState(userId, mode);
  if (appStore === 'active') return true;
  if (env.GATE_ANY_SOURCE === '1') {
    const { kind } = await reads.kind(userId, mode === 'live' ? 'Production' : 'Sandbox');
    return kind === 'apple' || kind === 'mixed';
  }
  return appStore === 'linked';
}

export function liveWebTakedownMailDeps(env: Record<string, string | undefined> = process.env): WebTakedownMailDeps {
  const enc = encodeURIComponent;
  return {
    env,
    subscription: (id) => stripeCall(`subscriptions/${enc(id)}`, null, 'GET'),
    contact: (userId, customerId) => contactFor(userId, customerId),
    isBounced: (email) => isBounced(email),
    checkoutRefuses: (userId) => checkoutRefusesForAppStore(userId, env),
    siteUrl: (slug) => stampedSiteUrl(slug),
    send: (to, mail, key) => sendMail(to, mail, fetch, key),
  };
}
