// GUARD_CARD_FIRST (2026-12-01 fixes, item A1): the double-pay paths the one-site guard left open. Read as === '1'; unset or anything else
// = off, and then nothing here is called (mayTake and the web webhook ask cardFirstOn() first).
//  (a) and (b) are decided in lib/account/mayTake.ts; this file holds their live readers.
//  (c) the web webhook: a card Checkout paid while an App Store plan is active (the Checkout was opened before the Apple purchase was
//      tied) alerts the owner. Nothing is refunded or cancelled, and the customer is not emailed here (the overlap sweep does that).
// Known limit (1a, contract section 7): an App Store purchase made while signed out carries no account, so nothing here can see it.
import { sbRest, stripeCall } from '../webApp/webAppServer.js';
import { WEB_APP_TAG, keyMode, rowFromSubscription } from '../webApp/stripeCore.js';
import { liveSignupNudgeDeps, type AdminUser } from '../webApp/signupNudges.js';
import { appStoreDetailOf, type AppStoreState } from '../webApp/appStoreGuard.js';
import { alertOwner } from '../webApp/emails.js';
import { accountKind, isCardPlan, kindEnvOf, type StripeMode } from './kind.js';

export const cardFirstOn = (env: Record<string, string | undefined> = process.env): boolean => env.GUARD_CARD_FIRST === '1';

const enc = encodeURIComponent;

/** The Stripe mode this deployment's key asks, or null when there is no usable key. */
export const liveStripeMode = (): StripeMode | null => keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);

/**
 * (b) Does the account have a web row in this Stripe mode: a Checkout session (written before any Checkout page is handed out), a Stripe
 * customer (written by the webhook), or a price group? Any row found is a yes even when another read failed; no row and a failed read throws
 * (mayTake counts that as none).
 */
export async function liveWebSignal(uid: string, mode: StripeMode, rest: typeof sbRest = sbRest): Promise<boolean> {
  const queries = [
    `web_app_checkout_sessions?user_id=eq.${enc(uid)}&environment=eq.${mode}`,
    `web_app_customers?user_id=eq.${enc(uid)}&environment=eq.${mode}`,
    `web_app_price_groups?user_id=eq.${enc(uid)}`,
  ];
  const got = await Promise.allSettled(queries.map((q) => rest(`${q}&select=user_id&limit=1`)));
  if (got.some((g) => g.status === 'fulfilled' && Array.isArray(g.value) && g.value.length > 0)) return true;
  const failed = got.find((g): g is PromiseRejectedResult => g.status === 'rejected');
  if (failed) throw failed.reason;
  return false;
}

export interface PaidCardDeps {
  rest: typeof sbRest;
  stripe: typeof stripeCall;
  /** null = the account is gone. Throws on any other problem. */
  adminUser(uid: string): Promise<AdminUser | null>;
}
const livePaidCardDeps = (mode: StripeMode): PaidCardDeps => ({ rest: sbRest, stripe: stripeCall, adminUser: (u) => liveSignupNudgeDeps(mode, sbRest).adminUser(u) });

/**
 * (b) Does Stripe show a LIVE card plan of ours for this account (active, trialing or past_due), whatever this server has recorded? The same
 * lookups as the signup nudges' stripePaid: the account's completed Checkout sessions (by its email) and its known Stripe customers, then the
 * subscriptions themselves. A completed Checkout alone is not enough: a former card payer who cancelled has one too. A subscription counts
 * only when the web webhook would record it as a card plan (rowFromSubscription: our tag and a price this server knows, then a live status):
 * one on an unknown price is stored as 'invalid_price', which is not a plan the server honours, so it never refuses an Apple purchase.
 * Throws when the account email or Stripe cannot be read (mayTake then fails closed at ONE_SITE_GUARD=1).
 */
export async function livePaidCardPlan(uid: string, mode: StripeMode, deps: PaidCardDeps = livePaidCardDeps(mode)): Promise<boolean> {
  if (keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY) !== mode) return false; // this key cannot see that mode
  const user = await deps.adminUser(uid);
  if (!user) return false; // the account is gone
  const email = user.email?.trim() || null;
  const recordedAsCardPlan = (sub: any): boolean => { const row = rowFromSubscription(sub, mode === 'live', process.env); return !!row && isCardPlan(row); };
  const customers = new Set<string>();
  const subIds = new Set<string>();
  const known: any[] = (await deps.rest(`web_app_customers?user_id=eq.${enc(uid)}&environment=eq.${mode}&select=stripe_customer_id&limit=5`)) ?? [];
  for (const k of known) if (typeof k?.stripe_customer_id === 'string' && k.stripe_customer_id) customers.add(k.stripe_customer_id);
  if (email) {
    const mine = await deps.stripe(`checkout/sessions?customer_details[email]=${enc(email)}&limit=20`, null, 'GET');
    for (const o of mine?.data ?? []) {
      if (o?.metadata?.app !== WEB_APP_TAG || o?.metadata?.user_id !== uid || o.status !== 'complete') continue;
      const c = typeof o.customer === 'string' ? o.customer : o.customer?.id;
      const s = typeof o.subscription === 'string' ? o.subscription : o.subscription?.id;
      if (c) customers.add(c);
      if (s) subIds.add(s);
    }
  }
  for (const s of subIds) {
    if (recordedAsCardPlan(await deps.stripe(`subscriptions/${enc(s)}`, null, 'GET'))) return true;
  }
  for (const c of customers) {
    const subs = await deps.stripe(`subscriptions?customer=${enc(c)}&status=all&limit=20`, null, 'GET');
    if ((subs?.data ?? []).some(recordedAsCardPlan)) return true; // rowFromSubscription also skips a subscription without our app tag
  }
  return false;
}

/** (a) Is a shop of this account already tied to this purchase? Throws on a read error. */
export async function liveShopTiedTo(uid: string, otid: string, rest: typeof sbRest = sbRest): Promise<boolean> {
  return (((await rest(`ab_shops?owner_id=eq.${enc(uid)}&ios_otid=eq.${enc(otid)}&select=id&limit=1`)) ?? []) as any[]).length > 0;
}

// ---- (c) the web webhook ----

/** The owner alert's subject (the plan's wording, with the prefix every web alert carries). */
export const CARD_PAID_WHILE_APPLE = 'Prime Barber web: Card plan paid while an Apple plan is active';

export interface CardPaidDeps {
  /** The App Store state (as appStoreStateOf decides it) and the live purchases behind an 'active' answer. Throws on a read error. */
  appStore(uid: string, mode: StripeMode): Promise<{ state: AppStoreState; liveOtids: string[] }>;
  /** The account's kind, for the alert text only. Throws on a read error (the alert goes out without it). */
  kind(uid: string, mode: StripeMode): Promise<string>;
  alert(subject: string, lines: string[]): Promise<void>;
}
export const liveCardPaidDeps = (): CardPaidDeps => ({
  appStore: (uid, mode) => appStoreDetailOf(uid, mode),
  kind: (uid, mode) => accountKind(uid, kindEnvOf(mode)),
  alert: alertOwner,
});

export type CardPaidResult = 'alerted' | 'no-apple' | 'failed';

/**
 * (c) A card plan was just paid (checkout.session.completed): when an App Store plan of the account is active, tell the owner. Never throws,
 * never refunds or cancels, never emails the customer. A failed App Store read sends nothing (the overlap sweep is the backstop). Stripe can
 * deliver an event twice, so the alert can repeat.
 */
export async function alertCardPaidWhileApple(o: { userId: string; subscriptionId: string; tier?: string | null; mode: StripeMode }, deps: CardPaidDeps = liveCardPaidDeps()): Promise<CardPaidResult> {
  let apple: { state: AppStoreState; liveOtids: string[] };
  try { apple = await deps.appStore(o.userId, o.mode); }
  catch (e: any) { console.error('[card-first] app store lookup failed (no alert; the overlap sweep is the backstop):', e?.message || e); return 'failed'; }
  if (apple.state !== 'active') return 'no-apple';
  let kind = '(unknown)';
  try { kind = await deps.kind(o.userId, o.mode); } catch (e: any) { console.warn('[card-first] kind lookup failed (alert without it):', e?.message || e); }
  try {
    await deps.alert(CARD_PAID_WHILE_APPLE, [
      `user: ${o.userId}`,
      `web subscription: ${o.subscriptionId}${o.tier ? ` (${o.tier})` : ''}`,
      `Apple purchase: ${apple.liveOtids.join(', ') || '(unknown)'}`,
      `account kind: ${kind}`,
      'Nothing was refunded or cancelled. The customer was not emailed here.',
    ]);
    return 'alerted';
  } catch (e: any) {
    console.error('[card-first] owner alert failed:', e?.message || e);
    return 'failed';
  }
}
