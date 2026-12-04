import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { waitUntil } from '@vercel/functions';
import { platformFeeCents } from './money.js';
import { STORE_APP } from '../store/constants.js';
import type { NotifyEvent } from './notify.js';
import type { EmailResult } from './email.js';
import type { OrderWebhookDeps } from '../store/webhook.js';
import type { StoreNotifyEvent } from '../store/notify.js';
import { hasCurrentWebPlan, webReturnBaseOf, type WebPlanRow } from '../webApp/ownerNotify.js';
import { keyMode } from '../webApp/stripeCore.js';
import { connectLivemodeCheckOn } from './switches.js';
import { APP_ORIGIN } from '../webApp/webAppServer.js';
import { bookingManageUrl, bookingPageUrl as shopBookingPageUrl, type SiteBased } from '../customerUrls.js';

/**
 * Stripe Connect for bookings (Standard accounts, direct charges), raw fetch only.
 *
 * Env: STRIPE_CONNECT_SECRET_KEY (AI Barber's Connect platform account) and
 * STRIPE_CONNECT_WEBHOOK_SECRET. The Primehub STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET and
 * their flows are never read or touched here.
 *
 * Charges are created ON the connected account (`Stripe-Account` header) with
 * application_fee_amount = platformFeeCents(amount, shop.platform_fee_bps).
 */

export const SITE_ORIGIN = 'https://www.aibarber.org';
const STRIPE_API = 'https://api.stripe.com/v1';
/** Card holds last about 30 minutes. Stripe rejects expires_at < 30 min from when IT receives
 *  the request; expires_at is anchored to the start of the current minute + 32 min (so 31–32 min
 *  from now), which also keeps it stable for the per-minute Idempotency-Key. */
export const CHECKOUT_HOLD_SEC = 32 * 60;
/** Per-request timeout for Stripe calls. */
export const STRIPE_TIMEOUT_MS = 10_000;
export const MIN_CHARGE_CENTS = 50;

/** The customer's manage page: on the shop's own site when it has one (lib/customerUrls.ts), else aibarber.org. */
export const manageUrl = (token: string, shop?: SiteBased | null) => bookingManageUrl(shop, token, SITE_ORIGIN);
/** The booking page: `{site}/book`, else aibarber.org/book/{slug}. */
export const bookingPageUrl = (slug: string, shop?: SiteBased | null) =>
  shopBookingPageUrl({ slug, site_base_url: shop?.site_base_url ?? null }, SITE_ORIGIN)!;
export const stripeReturnUrl = (shopId: string, state: 'return' | 'refresh') =>
  `${SITE_ORIGIN}/stripe-return?shop=${encodeURIComponent(shopId)}&state=${state}`;

// ---------------------------------------------------------------------------
// Types (structural subsets of the ab_shops / ab_appointments rows)
// ---------------------------------------------------------------------------

export interface PayShop {
  id: string;
  slug?: string | null;
  name?: string | null;
  currency?: string | null;
  stripe_account_id: string | null;
  platform_fee_bps: number;
  /** The shop's own site origin (011); customer return URLs use it when set. */
  site_base_url?: string | null;
}

export interface PayAppointment {
  id: string;
  shop_id?: string;
  service_name: string;
  price_cents: number | null;
  manage_token: string;
  customer_email?: string | null;
  start_at?: string;
  stripe_payment_intent_id?: string | null;
  amount_paid_cents?: number | null;
  amount_refunded_cents?: number | null;
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<any>;
}>;

export interface StripeOpts {
  fetch?: FetchLike;
  now?: () => number; // epoch ms
}

export class StripeApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly type?: string, readonly param?: string) {
    super(message);
    this.name = 'StripeApiError';
  }
}

// ---------------------------------------------------------------------------
// Low-level request
// ---------------------------------------------------------------------------

/**
 * Checkout Sessions are pinned to this API version. 2026-09-30 removed `payment_method_types` and
 * added `allowed_payment_method_types`; pinning makes the card-only allowlist mean the same on every
 * account (sandbox and live default to different versions). Checkout must stay card-only: the hold,
 * sweep, `payment_method: 'card'` writes and refunds assume a synchronous card payment.
 */
export const CHECKOUT_STRIPE_VERSION = '2026-09-30.endive';
// `wallet_options[link][display]=never` hides Link ("Save my information with Link", Bank, Klarna via
// Link) on the hosted page; documented per-session param (Checkout Sessions create, since 2025-04-30.basil).
export const CHECKOUT_CARD_ONLY = {
  'allowed_payment_method_types[0]': 'card',
  'wallet_options[link][display]': 'never',
} as const;

export async function stripeRequest(
  method: 'GET' | 'POST',
  path: string,
  params: Record<string, string | number | boolean | null | undefined> = {},
  opts: { account?: string | null; idempotencyKey?: string; fetch?: FetchLike; stripeVersion?: string } = {},
): Promise<any> {
  const key = process.env.STRIPE_CONNECT_SECRET_KEY;
  if (!key) throw new StripeApiError('missing STRIPE_CONNECT_SECRET_KEY', 500, 'config');
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) body.append(k, String(v));

  const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
  if (opts.account) headers['Stripe-Account'] = opts.account;
  if (opts.idempotencyKey && method === 'POST') headers['Idempotency-Key'] = opts.idempotencyKey;
  if (opts.stripeVersion) headers['Stripe-Version'] = opts.stripeVersion;

  let url = `${STRIPE_API}${path}`;
  const init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal } = {
    method, headers, signal: AbortSignal.timeout(STRIPE_TIMEOUT_MS),
  };
  if (method === 'GET') {
    const qs = body.toString();
    if (qs) url += `?${qs}`;
  } else {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    init.body = body.toString();
  }
  const f = opts.fetch ?? (fetch as unknown as FetchLike);
  const res = await f(url, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = json?.error ?? {};
    throw new StripeApiError(err.message || `Stripe ${method} ${path} failed`, res.status, err.code, err.type, typeof err.param === 'string' ? err.param : undefined);
  }
  return json;
}

// ---------------------------------------------------------------------------
// Interfaces consumed by S1
// ---------------------------------------------------------------------------

/**
 * Hosted Checkout for a card booking, on the shop's connected account. Throws when the shop
 * has no connected account or the amount is below Stripe's minimum. Card only (Apple Pay and
 * Google Pay ride on 'card'): delayed methods such as ACH would leave the hold unresolved.
 * The Idempotency-Key is per appointment + amount + minute, so a network retry within the same
 * minute returns the same session and a later call makes a new one.
 */
export async function createCardCheckout(
  shop: PayShop,
  appt: PayAppointment,
  amountCents: number,
  opts: StripeOpts = {},
): Promise<{ url: string; sessionId: string }> {
  if (!shop.stripe_account_id) throw new StripeApiError('shop has no connected Stripe account', 400, 'no-account');
  const amount = Math.floor(amountCents);
  if (!Number.isFinite(amount) || amount < MIN_CHARGE_CENTS) {
    throw new StripeApiError(`amount ${amountCents} is below the ${MIN_CHARGE_CENTS}¢ minimum`, 400, 'amount-too-small');
  }
  const isDeposit = appt.price_cents == null || amount < appt.price_cents;
  const fee = platformFeeCents(amount, shop.platform_fee_bps);
  const now = (opts.now ?? Date.now)();
  const minuteSec = Math.floor(now / 60_000) * 60;
  const meta = { appointment_id: appt.id, shop_id: shop.id, app: 'aibarber-bookings' };

  const params: Record<string, string | number | undefined> = {
    mode: 'payment',
    success_url: `${manageUrl(appt.manage_token, shop)}?checkout=success`,
    cancel_url: `${manageUrl(appt.manage_token, shop)}?checkout=cancelled`,
    expires_at: minuteSec + CHECKOUT_HOLD_SEC,
    ...CHECKOUT_CARD_ONLY,
    client_reference_id: appt.id,
    customer_email: appt.customer_email || undefined,
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': (shop.currency || 'usd').toLowerCase(),
    'line_items[0][price_data][unit_amount]': amount,
    'line_items[0][price_data][product_data][name]': (isDeposit ? `Deposit: ${appt.service_name}` : appt.service_name).slice(0, 250),
    'payment_intent_data[application_fee_amount]': fee > 0 ? fee : undefined,
    'payment_intent_data[description]': `${appt.service_name}${shop.name ? ` at ${shop.name}` : ''}`.slice(0, 250),
  };
  for (const [k, v] of Object.entries(meta)) {
    params[`metadata[${k}]`] = v;
    params[`payment_intent_data[metadata][${k}]`] = v;
  }

  const session = await stripeRequest('POST', '/checkout/sessions', params, {
    account: shop.stripe_account_id,
    idempotencyKey: `ab-checkout-${appt.id}-${amount}-${minuteSec}`,
    fetch: opts.fetch,
    stripeVersion: CHECKOUT_STRIPE_VERSION,
  });
  if (!session?.url || !session?.id) throw new StripeApiError('Checkout Session has no url', 502);
  return { url: session.url, sessionId: session.id };
}

/**
 * Refund (part of) a card payment on the connected account, refunding AI Barber's fee
 * proportionally (refund_application_fee=true). Clamped to what is still refundable.
 * Returns 0 without calling Stripe when there is nothing to refund.
 */
/**
 * Idempotency keys for refunds, by reason. A reason-scoped key means a retry of the same refund
 * can never move money twice.
 * - cancel: the one refund an appointment's cancellation makes (an appointment is cancelled once)
 * - pac: paid-after-cancel (payment landed on an already cancelled booking), one per payment
 * - duplicate: a second payment for an appointment that is already paid, one per payment
 * - order: a store owner's refund up to a target cumulative total (each attempt and its retries)
 * pac and duplicate are shared with store orders (payment intents are unique across both tables).
 */
export const refundKey = {
  /**
   * The cancel refund of an appointment: its id, the amount sent and the refunded total it was
   * computed from (stored state only), like the store's order key. A retry of the same attempt
   * sends the same key and amount; a retry computed after a dashboard refund moved the state
   * gets its own key (a reused key with another amount is an error at Stripe). Review fix 5.
   */
  cancel: (appointmentId: string, amountCents: number, refundedCents: number) => `refund-cancel-${appointmentId}-${amountCents}-${refundedCents}`,
  /** A payment that landed on a cancelled booking / order: the payment intent, amount and refunded total (review fix 5). */
  pac: (paymentIntentId: string, amountCents: number, refundedCents: number) => `refund-pac-${paymentIntentId}-${amountCents}-${refundedCents}`,
  duplicate: (paymentIntentId: string) => `refund-dup-${paymentIntentId}`,
  /**
   * An owner's order refund attempt: the order, the target total being claimed, the amount sent
   * and the refunded total it was computed from (the "attempt", from stored state only, never
   * time or randomness). A double tap or a retry of the same attempt sends the identical key and
   * amount, so Stripe replays instead of refunding twice. When the stored state moved (e.g. a
   * dashboard refund landed between the claim and the call), the amount changes and so does the
   * key: a reused key with different parameters is an error at Stripe, and a saved failure for
   * the old amount could otherwise be replayed forever (e2e P5).
   */
  order: (orderId: string, targetTotalCents: number, amountCents: number, refundedCents: number) =>
    `refund-order-${orderId}-${targetTotalCents}-${amountCents}-${refundedCents}`,
};

/**
 * Review fix 13: Stripe saves the first result under an idempotency key for 24 h, a 500
 * included, so every retry of an attempt that got a definite 5xx would replay that 500. After a
 * definite 5xx (never a timeout or network error: that refund may have happened) the attempt
 * counter for the base key is bumped (an ab_events 'refund_5xx' row) and the next attempt sends
 * `{base}-a{n}`.
 */
export const withRefundAttempt = (baseKey: string, attempt: number): string => (attempt > 0 ? `${baseKey}-a${attempt}` : baseKey);
export const REFUND_5XX_EVENT = 'refund_5xx';
/** A definite Stripe 5xx answer (not a timeout, network error or 4xx). */
export const isStripe5xx = (e: unknown): boolean => e instanceof StripeApiError && e.status >= 500 && e.status < 600;

/**
 * Cents already refunded on a payment intent, from Stripe's refunds list (succeeded or still
 * pending). Asked before a refund retry under a NEW key suffix (fix 13 follow-up): a Stripe 500
 * that actually refunded must count as done, so the new key can never refund twice. Throws on
 * any error (the caller then skips the retry this run).
 */
export async function stripeRefundedTotal(shop: PayShop, paymentIntentId: string, opts: StripeOpts = {}): Promise<number> {
  if (!shop.stripe_account_id) throw new StripeApiError('shop has no connected account', 400, 'no-account');
  let total = 0;
  let after: string | null = null;
  for (let page = 0; page < 10; page++) {
    const list = await stripeRequest('GET', '/refunds', { payment_intent: paymentIntentId, limit: 100, ...(after ? { starting_after: after } : {}) }, {
      account: shop.stripe_account_id, fetch: opts.fetch,
    });
    const data: any[] = Array.isArray(list?.data) ? list.data : [];
    for (const r of data) {
      if (['succeeded', 'pending', 'requires_action'].includes(r?.status)) total += Math.max(0, Math.floor(Number(r?.amount) || 0));
    }
    if (!list?.has_more || !data.length) return total;
    after = data[data.length - 1].id;
  }
  throw new StripeApiError('refund list too long', 500, 'list-too-long');
}

/**
 * Before a retry under a new key suffix: whatever Stripe already refunded beyond the stored total
 * (the 5xx attempt that landed, or a dashboard refund) is booked as done, and only the rest is
 * sent, under a key for that remaining amount. Returns the amount found already refunded (<= amount).
 */
export async function alreadyRefundedBeforeRetry(
  refundedOnStripe: (() => Promise<number>) | undefined,
  storedRefunded: number,
  amount: number,
): Promise<number> {
  if (!refundedOnStripe) return 0;
  const onStripe = await refundedOnStripe();
  return Math.max(0, Math.min(amount, onStripe - storedRefunded));
}

export interface RefundOpts extends StripeOpts {
  /** Use a reason-scoped key from `refundKey` (e.g. refundKey.cancel(appt.id) for the cancel path).
   *  Default: per payment intent + already-refunded + amount (for manual partial refunds). */
  idempotencyKey?: string;
}

export async function refundAppointment(
  shop: PayShop,
  appt: PayAppointment,
  amountCents: number,
  opts: RefundOpts = {},
): Promise<{ refundedCents: number }> {
  const paid = Math.max(0, Math.floor(appt.amount_paid_cents ?? 0));
  const already = Math.max(0, Math.floor(appt.amount_refunded_cents ?? 0));
  const amount = Math.min(Math.floor(Number(amountCents) || 0), paid - already);
  if (amount <= 0 || !appt.stripe_payment_intent_id) return { refundedCents: 0 };
  if (!shop.stripe_account_id) throw new StripeApiError('shop has no connected Stripe account', 400, 'no-account');

  const refund = await stripeRequest('POST', '/refunds', {
    payment_intent: appt.stripe_payment_intent_id,
    amount,
    refund_application_fee: true,
    'metadata[appointment_id]': appt.id,
    'metadata[app]': 'aibarber-bookings',
  }, {
    account: shop.stripe_account_id,
    // The payment intent and already-refunded are part of the key: a second partial refund of the
    // same size is a new refund, and a refund of a different payment never replays an old one.
    idempotencyKey: opts.idempotencyKey ?? `ab-refund-${appt.id}-${appt.stripe_payment_intent_id}-${already}-${amount}`,
    fetch: opts.fetch,
  });
  if (refund?.status === 'failed' || refund?.status === 'canceled') {
    throw new StripeApiError(`refund ${refund?.id} ${refund?.status}`, 502, 'refund-failed');
  }
  return { refundedCents: Number(refund?.amount) || amount };
}

/**
 * Cumulative refunded cents on a payment intent's charges (connected account). Used when a
 * payment is recorded, so a refund whose charge.refunded event arrived BEFORE the payment's own
 * event (and was therefore unmatched) is still booked (e2e I5). Lists the charges by payment
 * intent (works on every Stripe API version; `latest_charge` needs 2022-11-15 and no version is
 * pinned here). Throws only when Stripe is unreachable or answers 5xx / 429 (the webhook then
 * 500s and Stripe retries); any other error is logged and reads as 0, so a payment is never
 * left unconfirmed by this check.
 */
export async function paymentRefundedCents(shop: PayShop, paymentIntentId: string, opts: StripeOpts = {}): Promise<number> {
  if (!shop.stripe_account_id) return 0;
  try {
    const list = await stripeRequest('GET', '/charges', { payment_intent: paymentIntentId, limit: 10 }, {
      account: shop.stripe_account_id, fetch: opts.fetch,
    });
    const total = (Array.isArray(list?.data) ? list.data : [])
      .reduce((n: number, c: any) => n + (Number.isFinite(Number(c?.amount_refunded)) ? Math.max(0, Math.floor(Number(c.amount_refunded))) : 0), 0);
    return total;
  } catch (e: any) {
    const status = e instanceof StripeApiError ? e.status : 0;
    if (!status || status >= 500 || status === 429) throw e;
    console.error(`[stripe] refund check for ${paymentIntentId} refused (${status} ${e?.code || ''}); booking no refund:`, e?.message || e);
    return 0;
  }
}

/**
 * Close an unpaid Checkout Session now (e.g. the customer cancels a held card booking), so it
 * can no longer be paid. Never throws; returns false if Stripe refused (already complete/expired).
 */
export async function expireCheckoutSession(shop: PayShop, sessionId: string, opts: StripeOpts = {}): Promise<boolean> {
  if (!shop.stripe_account_id || !sessionId) return false;
  try {
    await stripeRequest('POST', `/checkout/sessions/${encodeURIComponent(sessionId)}/expire`, {}, {
      account: shop.stripe_account_id, fetch: opts.fetch,
    });
    return true;
  } catch (e: any) {
    console.warn('[bookings/payments] expire session failed:', e?.message || e);
    return false;
  }
}

/** H155: where an unpaid hold's Checkout Session stands, and its URL while it can still be paid. */
export interface CheckoutLink { state: 'open' | 'complete' | 'expired' | 'unknown'; url: string | null }

/**
 * H155: read an unpaid hold's Checkout Session (one GET on the connected account, read-only) so a customer who left it can
 * go back to it. `url` only while Stripe reports it 'open' with an https URL. Never throws: anything Stripe does not answer
 * clearly is 'unknown'.
 */
export async function checkoutSessionLink(shop: PayShop, sessionId: string, opts: StripeOpts = {}): Promise<CheckoutLink> {
  if (!shop.stripe_account_id || !sessionId) return { state: 'unknown', url: null };
  try {
    const s = await stripeRequest('GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`, {}, {
      account: shop.stripe_account_id, fetch: opts.fetch,
    });
    if (s?.status === 'complete' || s?.status === 'expired') return { state: s.status, url: null };
    if (s?.status === 'open' && typeof s.url === 'string' && /^https:\/\//.test(s.url)) return { state: 'open', url: s.url };
    return { state: 'unknown', url: null };
  } catch (e: any) {
    console.error(`[bookings/payments] reading checkout session ${sessionId} failed:`, e?.message || e);
    return { state: 'unknown', url: null };
  }
}

// ---------------------------------------------------------------------------
// Connected-account onboarding
// ---------------------------------------------------------------------------

export interface OnboardShop extends PayShop {
  phone?: string | null;
}

/** Account-create idempotency window. Stripe pins the stored response (4xx included) to a key for
 *  24 h, so the key carries a short bucket: taps inside it collapse to one account, while a retry
 *  after a failure gets a fresh key. */
export const ACCOUNT_KEY_BUCKET_MS = 10 * 60 * 1000;

export async function createStandardAccount(
  shop: OnboardShop,
  ownerEmail: string | null,
  opts: StripeOpts = {},
): Promise<string> {
  // The key covers the prefilled values, so editing the shop's name/phone between taps never hits
  // Stripe's "same key, different parameters" error.
  const bucket = Math.floor((opts.now ?? Date.now)() / ACCOUNT_KEY_BUCKET_MS);
  const paramsHash = (withPhone: boolean) => crypto.createHash('sha256')
    .update(JSON.stringify([ownerEmail, shop.name, shop.slug, withPhone ? shop.phone : null])).digest('hex').slice(0, 16);
  const create = (withPhone: boolean) => stripeRequest('POST', '/accounts', {
    type: 'standard',
    email: ownerEmail || undefined,
    'business_profile[name]': shop.name || undefined,
    // Owner-facing and part of the account's idempotency hash inputs: stays on aibarber.org.
    'business_profile[url]': shop.slug ? bookingPageUrl(shop.slug) : undefined,
    'business_profile[support_phone]': withPhone ? shop.phone || undefined : undefined,
    'metadata[shop_id]': shop.id,
    'metadata[app]': 'aibarber-bookings',
  }, { idempotencyKey: `ab-account-${shop.id}-${bucket}-${paramsHash(withPhone)}`, fetch: opts.fetch });
  let acct: any;
  try {
    acct = await create(Boolean(shop.phone));
  } catch (e) {
    // The phone is free text typed by the owner; if Stripe rejects the request, try once without it
    // (the owner enters the phone in Stripe's own onboarding anyway).
    if (!(shop.phone && e instanceof StripeApiError && e.status === 400)) throw e;
    acct = await create(false);
  }
  if (!acct?.id) throw new StripeApiError('account create returned no id', 502);
  return acct.id as string;
}

/** `webBase`: a web-app owner (www.aibarber.org/app) comes back to the web app instead of the iOS hand-off page. */
export async function createAccountLink(shopId: string, accountId: string, opts: StripeOpts = {}, webBase?: string | null): Promise<string> {
  const link = await stripeRequest('POST', '/account_links', {
    account: accountId,
    type: 'account_onboarding',
    refresh_url: webBase ? `${webBase}/app/?stripe=refresh` : stripeReturnUrl(shopId, 'refresh'),
    return_url: webBase ? `${webBase}/app/?stripe=return` : stripeReturnUrl(shopId, 'return'),
  }, { fetch: opts.fetch });
  if (!link?.url) throw new StripeApiError('account link has no url', 502);
  return link.url as string;
}

export interface AccountStatus {
  connected: boolean; chargesEnabled: boolean; detailsSubmitted: boolean;
  /** Additive: how many items Stripe is waiting on from the owner (currently_due + past_due, deduplicated). Counts only, never field names. */
  currentlyDue: number;
  /** Additive: how many items Stripe is still verifying asynchronously. */
  pendingVerification: number;
  /** Additive: requirements.disabled_reason (e.g. requirements.pending_verification, requirements.past_due, under_review, rejected.fraud), or null. */
  disabledReason: string | null;
  /** Additive: the account's payout schedule (settings.payouts.schedule.interval: 'manual' | 'daily' | 'weekly' | 'monthly'), or null when Stripe did not say. Read only, never written. */
  payoutInterval: string | null;
}

export const NO_ACCOUNT_STATUS: AccountStatus = {
  connected: false, chargesEnabled: false, detailsSubmitted: false, currentlyDue: 0, pendingVerification: 0, disabledReason: null, payoutInterval: null,
};

const reqCount = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Live account status. A 403/404 (access revoked / account gone) reads as not connected. */
export async function fetchAccountStatus(accountId: string, opts: StripeOpts = {}): Promise<AccountStatus> {
  try {
    const a = await stripeRequest('GET', `/accounts/${encodeURIComponent(accountId)}`, {}, { fetch: opts.fetch });
    const r = a?.requirements;
    return {
      connected: true,
      chargesEnabled: a?.charges_enabled === true,
      detailsSubmitted: a?.details_submitted === true,
      currentlyDue: new Set([...reqCount(r?.currently_due), ...reqCount(r?.past_due)]).size,
      pendingVerification: reqCount(r?.pending_verification).length,
      disabledReason: typeof r?.disabled_reason === 'string' && r.disabled_reason ? r.disabled_reason : null,
      // Standard accounts expose settings.payouts.schedule on the same GET; read it defensively (the shape is not guaranteed).
      payoutInterval: typeof a?.settings?.payouts?.schedule?.interval === 'string' && a.settings.payouts.schedule.interval ? a.settings.payouts.schedule.interval : null,
    };
  } catch (e) {
    if (e instanceof StripeApiError && (e.status === 403 || e.status === 404)) {
      return { ...NO_ACCOUNT_STATUS };
    }
    throw e;
  }
}

/**
 * For a shop that requires card: one GET of its connected account after a checkout failure, storing charges_enabled the same
 * way the account.updated webhook does when it differs. Read-only on Stripe. null = Stripe did not say (no account, access
 * revoked 403/404 which reads as not connected: never change anything then); throws when Stripe is unreachable.
 */
export async function refreshChargesEnabled(shop: { id: string; stripe_account_id: string | null; stripe_charges_enabled: boolean }, db: SupabaseClient = serviceDb(), opts: StripeOpts = {}): Promise<boolean | null> {
  if (!shop.stripe_account_id) return null;
  const s = await fetchAccountStatus(shop.stripe_account_id, opts);
  if (!s.connected) return null;
  if (s.chargesEnabled !== shop.stripe_charges_enabled) {
    const { error } = await db.from('ab_shops').update({ stripe_charges_enabled: s.chargesEnabled }).eq('stripe_account_id', shop.stripe_account_id);
    if (error) dbFail('refreshChargesEnabled', error);
  }
  return s.chargesEnabled;
}

// ---------------------------------------------------------------------------
// Owner endpoints (POST /api/shop/stripe/onboard, GET /api/shop/stripe/status)
// ---------------------------------------------------------------------------

export interface OwnerShopRow extends OnboardShop {
  owner_id: string;
  stripe_charges_enabled: boolean;
}

export interface OauthLiveDeps {
  shopIdByAccount(accountId: string): Promise<string | null>;
  replaceAccountId(shopId: string, oldId: string, newId: string): Promise<boolean>;
  hasCardHistory(shopId: string): Promise<boolean>;
}

export interface OwnerStripeDeps {
  getUser(jwt: string): Promise<{ id: string; email: string | null } | null>;
  shopForOwner(userId: string): Promise<OwnerShopRow | null>;
  /** Store the id only if none is stored yet; returns the id that ends up stored. */
  saveAccountId(shopId: string, accountId: string): Promise<string>;
  setChargesEnabled(shopId: string, enabled: boolean): Promise<void>;
  /** Durable audit row in ab_events (shop_id set). */
  audit(shopId: string, kind: string, payload: Record<string, unknown>): Promise<void>;
  stripe?: StripeOpts;
  /** Web-app owners only (flag on + a web subscription): the origin to return to after onboarding; null for everyone else. */
  webReturnBase?(userId: string): Promise<string | null>;
}

type Reply = { status: number; body: object };

function bearer(authorization: string | string[] | undefined): string | null {
  const h = Array.isArray(authorization) ? authorization[0] : authorization;
  const m = typeof h === 'string' ? /^Bearer\s+(\S+)\s*$/i.exec(h) : null;
  return m ? m[1] : null;
}

export async function ownerShop(authorization: string | string[] | undefined, deps: OwnerStripeDeps):
  Promise<{ user: { id: string; email: string | null }; shop: OwnerShopRow } | Reply> {
  const jwt = bearer(authorization);
  if (!jwt) return { status: 401, body: { error: 'unauthorized' } };
  let user: { id: string; email: string | null } | null = null;
  try { user = await deps.getUser(jwt); } catch { user = null; }
  if (!user?.id) return { status: 401, body: { error: 'unauthorized' } };
  const shop = await deps.shopForOwner(user.id);
  if (!shop || shop.owner_id !== user.id) return { status: 404, body: { error: 'no-shop' } };
  return { user, shop };
}

/** "You cannot create an account link for an account that was not created by your platform" (400). Matched conservatively. */
export function isNotPlatformAccountError(e: unknown): boolean {
  if (!(e instanceof StripeApiError) || e.status !== 400) return false;
  const m = e.message.toLowerCase();
  return m.includes('account link') && m.includes('platform') && /not (created|controlled|owned|managed)/.test(m);
}

/**
 * `client` (optional, validated): the app that started the onboarding, so Stripe returns to the right place. 'ios' = the iOS return page, 'web' = the web app.
 * Only these two fixed values are accepted (anything else is 400 bad-request); a URL is never taken from the caller. Absent: today's rule (webReturnBase).
 */
export async function stripeOnboard(authorization: string | string[] | undefined, deps: OwnerStripeDeps, client?: unknown): Promise<Reply> {
  const r = await ownerShop(authorization, deps);
  if ('status' in r) return r;
  const { user, shop } = r;
  if (client !== undefined && client !== null && client !== 'ios' && client !== 'web') return { status: 400, body: { error: 'bad-request' } };
  const webBase = client === 'ios' ? null : client === 'web' ? APP_ORIGIN() : await deps.webReturnBase?.(user.id).catch(() => null);
  try {
    let accountId = shop.stripe_account_id;
    if (accountId) {
      try {
        return { status: 200, body: { url: await createAccountLink(shop.id, accountId, deps.stripe, webBase) } };
      } catch (e) {
        // 403/404 = this key can't see the stored account: revoked access OR a wrong/mixed-up key.
        // Never clear from here (only the verified deauthorized webhook clears). Tell the owner to
        // contact support and leave a durable trail.
        // An account linked through OAuth (connect-existing) was not created by this platform, and Stripe refuses
        // account links for it with a 400: the owner finishes in their own Stripe dashboard.
        if (isNotPlatformAccountError(e)) return { status: 200, body: { url: 'https://dashboard.stripe.com/' } };
        if (!(e instanceof StripeApiError && (e.status === 403 || e.status === 404))) throw e;
        const detail = { accountId, status: e.status, code: e.code ?? null };
        console.error('[shop/stripe/onboard] stored connected account unavailable:', JSON.stringify({ shopId: shop.id, ...detail }));
        await deps.audit(shop.id, 'stripe_account_unavailable', detail).catch((err: any) =>
          console.error('[shop/stripe/onboard] audit failed:', err?.message || err));
        return {
          status: 409,
          body: {
            error: 'stripe-account-unavailable',
            message: "We couldn't reach your Stripe account. Please contact support@davoxa.com and we'll sort it out.",
          },
        };
      }
    }
    const created = await createStandardAccount(shop, user.email, deps.stripe);
    accountId = await deps.saveAccountId(shop.id, created);
    const url = await createAccountLink(shop.id, accountId, deps.stripe, webBase);
    return { status: 200, body: { url } };
  } catch (e: any) {
    console.error('[shop/stripe/onboard] failed:', e?.message || e);
    return { status: 502, body: { error: 'stripe-error' } };
  }
}

export async function stripeStatus(authorization: string | string[] | undefined, deps: OwnerStripeDeps): Promise<Reply> {
  const r = await ownerShop(authorization, deps);
  if ('status' in r) return r;
  const { shop } = r;
  if (!shop.stripe_account_id) return { status: 200, body: { ...NO_ACCOUNT_STATUS } };
  try {
    const s = await fetchAccountStatus(shop.stripe_account_id, deps.stripe);
    // Read-only on a 403/404: report connected:false but never clear or change anything, since a
    // wrong platform key also returns 403. Only the verified deauthorized webhook clears an account.
    if (s.connected && s.chargesEnabled !== shop.stripe_charges_enabled) await deps.setChargesEnabled(shop.id, s.chargesEnabled);
    return { status: 200, body: s };
  } catch (e: any) {
    console.error('[shop/stripe/status] failed:', e?.message || e);
    return { status: 502, body: { error: 'stripe-error' } };
  }
}

export function serviceDb(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('missing Supabase configuration');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function dbFail(op: string, error: { message?: string } | null): never {
  throw new Error(`bookings/payments ${op} failed: ${error?.message ?? 'unknown'}`);
}

export function liveOwnerStripeDeps(db: SupabaseClient = serviceDb()): OwnerStripeDeps & OauthLiveDeps {
  return {
    async getUser(jwt) {
      const { data, error } = await db.auth.getUser(jwt);
      if (error || !data?.user) return null;
      return { id: data.user.id, email: data.user.email ?? null };
    },
    async shopForOwner(userId) {
      const { data, error } = await db.from('ab_shops').select('*').eq('owner_id', userId).maybeSingle();
      if (error) dbFail('shopForOwner', error);
      return (data as OwnerShopRow) ?? null;
    },
    async webReturnBase(userId) {
      // Same predicate as the owner emails (ownerNotify isWebShop): no iOS link AND an entitled web plan in the
      // current Stripe mode. iOS-linked shops, shops with neither, and any lookup error keep the iOS return page.
      return webReturnBaseOf(
        userId,
        async (uid) => {
          const { data, error } = await db.from('ab_shops').select('ios_otid').eq('owner_id', uid).maybeSingle();
          if (error) dbFail('webReturnBase(shop)', error);
          return (data as { ios_otid: string | null } | null)?.ios_otid ?? null;
        },
        async (uid) => {
          const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
          if (!mode) return false;
          const { data, error } = await db.from('web_app_entitlements').select('environment, status').eq('user_id', uid).eq('environment', mode);
          if (error) dbFail('webReturnBase(entitlements)', error);
          if (hasCurrentWebPlan((data ?? []) as WebPlanRow[], mode)) return true;
          // A free-group account (no entitlement row) is a web shop too: Connect returns to the web app.
          const { data: g, error: ge } = await db.from('web_app_price_groups').select('price_group').eq('user_id', uid).maybeSingle();
          if (ge && !/does not exist|not find the table|PGRST205|42P01/i.test(`${ge.code ?? ''} ${ge.message ?? ''}`)) dbFail('webReturnBase(price group)', ge);
          return (g as { price_group?: string } | null)?.price_group === 'free';
        },
      );
    },
    async saveAccountId(shopId, accountId) {
      const { data, error } = await db.from('ab_shops').update({ stripe_account_id: accountId })
        .eq('id', shopId).is('stripe_account_id', null).select('stripe_account_id');
      if (error) dbFail('saveAccountId', error);
      if (Array.isArray(data) && data.length) return accountId;
      // Lost a race: another request stored an account first. Use that one.
      const { data: cur, error: e2 } = await db.from('ab_shops').select('stripe_account_id').eq('id', shopId).single();
      if (e2) dbFail('saveAccountId(read)', e2);
      return (cur as { stripe_account_id: string }).stripe_account_id;
    },
    async shopIdByAccount(accountId) {
      const { data, error } = await db.from('ab_shops').select('id').eq('stripe_account_id', accountId).limit(1);
      if (error) dbFail('shopIdByAccount', error);
      return (data as { id: string }[] | null)?.[0]?.id ?? null;
    },
    async replaceAccountId(shopId, oldId, newId) {
      const { data, error } = await db.from('ab_shops').update({ stripe_account_id: newId, stripe_charges_enabled: false })
        .eq('id', shopId).eq('stripe_account_id', oldId).select('id');
      if (error) dbFail('replaceAccountId', error);
      return Array.isArray(data) && data.length > 0;
    },
    async hasCardHistory(shopId) {
      for (const table of ['ab_appointments', 'ab_orders']) {
        const { data, error } = await db.from(table).select('id').eq('shop_id', shopId)
          .or('stripe_payment_intent_id.not.is.null,stripe_checkout_session_id.not.is.null').limit(1);
        if (error) dbFail(`hasCardHistory(${table})`, error);
        if (Array.isArray(data) && data.length) return true;
      }
      return false;
    },
    async setChargesEnabled(shopId, enabled) {
      const { error } = await db.from('ab_shops').update({ stripe_charges_enabled: enabled }).eq('id', shopId);
      if (error) dbFail('setChargesEnabled', error);
    },
    async audit(shopId, kind, payload) {
      const { error } = await db.from('ab_events').insert({ shop_id: shopId, kind, payload });
      if (error) dbFail('audit', error);
    },
  };
}

// ---------------------------------------------------------------------------
// Webhook (POST /api/stripe/connect-webhook)
// ---------------------------------------------------------------------------

/**
 * Stripe-Signature check without the SDK: header `t=<ts>,v1=<sig>[,v1=...]`,
 * expected = hex HMAC-SHA256(`${t}.${rawBody}`, secret); |now - t| <= tolerance.
 */
export function verifyStripeSignature(
  rawBody: Buffer | string,
  sigHeader: string | undefined,
  secret: string,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  if (!sigHeader || !secret) return false;
  const parts = sigHeader.split(',').map((p) => {
    const i = p.indexOf('=');
    return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
  });
  const t = parts.find((p) => p[0] === 't')?.[1];
  const v1s = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !/^\d+$/.test(t) || v1s.length === 0) return false;
  const ts = parseInt(t, 10);
  if (Math.abs(nowSec - ts) > toleranceSec) return false;
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(`${t}.${body}`, 'utf8').digest('hex'));
  return v1s.some((v1) => {
    const got = Buffer.from(v1);
    return got.length === expected.length && crypto.timingSafeEqual(got, expected);
  });
}

export interface WebhookAppointment extends PayAppointment {
  shop_id: string;
  status: 'booked' | 'done' | 'no_show' | 'cancelled';
  payment_status: string;
  payment_method: string | null;
  stripe_checkout_session_id: string | null;
  cancelled_at?: string | null;
  /** Set by markPaid when the payment landed on a live (not cancelled) booking (migration 007). */
  paid_at?: string | null;
}

export interface WebhookDeps {
  /** True when this event id is already recorded in ab_events (dedupe_key 'stripe:<id>'). */
  eventProcessed(eventId: string): Promise<boolean>;
  /** Record the event as processed. Called only after its work succeeded; a duplicate insert is fine. */
  recordEvent(eventId: string, type: string, account: string | null): Promise<void>;
  appointmentBySession(sessionId: string): Promise<WebhookAppointment | null>;
  appointmentByPaymentIntent(pi: string): Promise<WebhookAppointment | null>;
  appointmentById(id: string): Promise<WebhookAppointment | null>;
  shop(id: string): Promise<(PayShop & { stripe_account_id: string | null }) | null>;
  /** Records the payment on a LIVE booking, once: conditional on status <> 'cancelled' and no payment
   *  intent stored yet; sets paid_at with the payment fields. True when this call made the change. */
  markPaid(apptId: string, f: { paymentStatus: 'paid' | 'deposit'; amountPaidCents: number; paymentIntentId: string | null }): Promise<boolean>;
  /** Records a payment that landed on an already CANCELLED booking (never sets paid_at): conditional
   *  on status = 'cancelled', paid_at null and no payment intent stored yet. */
  recordPaidAfterCancel(apptId: string, f: { amountPaidCents: number; paymentIntentId: string }): Promise<boolean>;
  /** Conditional on status = 'booked' and payment_status = 'awaiting'. */
  expireHold(apptId: string, nowIso: string): Promise<boolean>;
  /** Monotonic: never lowers amount_refunded_cents (events can arrive out of order). */
  setRefunded(apptId: string, amountRefundedCents: number, paymentStatus: 'refunded' | 'partially_refunded'): Promise<void>;
  setChargesEnabledForAccount(accountId: string, enabled: boolean): Promise<void>;
  /** The account revoked our access (verified deauthorized event): write an ab_events audit row with
   *  the old id per shop FIRST, then stripe_account_id = null and charges off. False when no shop has it. */
  disconnectAccount(accountId: string, eventId: string): Promise<boolean>;
  refund(shop: PayShop, appt: PayAppointment, amountCents: number, idempotencyKey: string): Promise<{ refundedCents: number }>;
  /** Fire-and-forget (live: waitUntil). Must not block or fail the webhook response. */
  notify(event: NotifyEvent): Promise<void>;
  now(): number;
  /** Stripe's cumulative refunded cents on the payment's charge (paymentRefundedCents), asked when a payment is recorded (e2e I5). Absent: not asked. */
  refundedOnStripe?(shop: PayShop, paymentIntentId: string): Promise<number>;
  /** True only for the first caller of a key (ab_events dedupe_key insert, same mechanism as the store's claimOnce). Absent: no dedupe. */
  claimOnce?(key: string): Promise<boolean>;
  /** Gives a claim back when its notification failed, so a redelivery can send it. */
  releaseClaim?(key: string): Promise<void>;
}

export interface StripeEvent {
  id: string;
  type: string;
  account?: string | null;
  created?: number;
  livemode?: boolean;
  data: { object: any };
}

interface Outcome { outcome: string; notify?: NotifyEvent[]; orderNotify?: StoreNotifyEvent[] }

/** The store's order branch. Dynamic import, so this module and lib/store never form a static cycle. */
const storeWebhook = () => import('../store/webhook.js');

/**
 * Process one verified event. The event id is recorded only AFTER its work succeeds, and every
 * branch is idempotent on the appointment/shop state, so a redelivery after a crash, timeout or
 * error finishes whatever was left undone. Throws so the caller returns 500 and Stripe retries.
 * Notifications are sent after the work and the record, and never block or fail the response.
 */
/** H157: the event says livemode true/false and STRIPE_CONNECT_SECRET_KEY is the other mode. Unknown either way: false. */
function otherMode(event: StripeEvent): boolean {
  if (typeof event.livemode !== 'boolean') return false;
  const mode = keyMode(process.env.STRIPE_CONNECT_SECRET_KEY);
  return mode !== null && event.livemode !== (mode === 'live');
}

export async function handleConnectEvent(event: StripeEvent, deps: WebhookDeps, orderDeps?: OrderWebhookDeps): Promise<string> {
  if (!event?.id || !event?.type) return 'ignored:malformed';
  if (connectLivemodeCheckOn() && otherMode(event)) {
    console.error('[stripe/connect-webhook] event from the other Stripe mode ignored:', event.type, event.id, `livemode=${event.livemode}`);
    return 'ignored:other-mode';
  }
  if (await deps.eventProcessed(event.id)) return 'duplicate';
  const r = await dispatch(event, deps, orderDeps);
  await deps.recordEvent(event.id, event.type, event.account ?? null);
  for (const n of r.notify ?? []) {
    // The booking confirmation goes out once (R-11): two concurrent deliveries of one completed
    // event both pass the processed-event check, and the second used to re-send it. A claim that
    // can't be checked (store error) sends anyway: a rare duplicate beats a lost confirmation.
    // The release below runs only when notify itself rejects (the live notify never does: it hands the
    // work to waitUntil). The event is already recorded, so a redelivery stops at eventProcessed and a
    // failed send is never retried from here. CONFIRMATION_RETRY=1 retries it from the cron instead (H165).
    let claimKey: string | null = null;
    if (n.kind === 'booking_created' && deps.claimOnce) {
      const key = `booking_created:${n.appointmentId}`;
      let first = true;
      try {
        first = await deps.claimOnce(key);
      } catch (e: any) {
        console.error('[stripe/connect-webhook] confirmation claim failed, sending anyway:', e?.message || e);
      }
      if (!first) continue;
      claimKey = key;
    }
    const release = async () => {
      if (!claimKey || !deps.releaseClaim) return;
      try { await deps.releaseClaim(claimKey); } catch (e: any) {
        console.error('[stripe/connect-webhook] claim release failed:', e?.message || e);
      }
    };
    try {
      void deps.notify(n).catch(async (e: any) => {
        console.error('[stripe/connect-webhook] notify failed:', e?.message || e);
        await release();
      });
    } catch (e: any) {
      console.error('[stripe/connect-webhook] notify failed:', e?.message || e);
      await release();
    }
  }
  for (const n of r.orderNotify ?? []) {
    // The order confirmation goes out once (e2e M4): two concurrent deliveries of one completed
    // event both pass the processed-event check, and the second used to re-send it. A claim that
    // can't be checked (store error) sends anyway: a rare duplicate beats a lost confirmation.
    if (n.kind === 'order_created' && orderDeps?.claimOnce) {
      let first = true;
      try {
        first = await orderDeps.claimOnce(`order_created:${n.orderId}`);
      } catch (e: any) {
        console.error('[stripe/connect-webhook] confirmation claim failed, sending anyway:', e?.message || e);
      }
      if (!first) continue;
    }
    try {
      void orderDeps?.notify(n).catch((e: any) => console.error('[stripe/connect-webhook] order notify failed:', e?.message || e));
    } catch (e: any) {
      console.error('[stripe/connect-webhook] order notify failed:', e?.message || e);
    }
  }
  return r.outcome;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function apptForEvent(
  ref: { kind: 'session'; id: string; clientReferenceId?: string | null } | { kind: 'pi'; id: string },
  account: string | null | undefined,
  deps: WebhookDeps,
) {
  let appt = ref.kind === 'session' ? await deps.appointmentBySession(ref.id) : await deps.appointmentByPaymentIntent(ref.id);
  if (!appt && ref.kind === 'session' && ref.clientReferenceId && UUID_RE.test(ref.clientReferenceId)) {
    // Fallback if the API's write of stripe_checkout_session_id never landed: the session's
    // client_reference_id is the appointment id. Only for a row not tied to another session.
    const byId = await deps.appointmentById(ref.clientReferenceId);
    if (byId && (byId.stripe_checkout_session_id == null || byId.stripe_checkout_session_id === ref.id)) appt = byId;
  }
  if (!appt) return null;
  const shop = await deps.shop(appt.shop_id);
  // The event must come from the connected account that owns this appointment's shop.
  if (!shop || !shop.stripe_account_id || !account || shop.stripe_account_id !== account) return null;
  return { appt, shop };
}

const piOf = (v: any): string | null => (typeof v === 'string' ? v : v?.id ?? null);

/**
 * e2e I5 (booking side): a charge.refunded that arrived before this payment's completed event
 * matched nothing and was recorded as handled. When the payment is recorded, book Stripe's
 * cumulative refund with the same monotonic write. A failed read throws (500): the event is not
 * recorded, Stripe retries, and the retry lands in the already-recorded branch, which syncs.
 */
async function syncApptRefunds(deps: WebhookDeps, shop: PayShop, appt: { id: string; amount_paid_cents?: number | null; amount_refunded_cents?: number | null }, pi: string) {
  if (!deps.refundedOnStripe) return;
  const refunded = await deps.refundedOnStripe(shop, pi);
  if (refunded <= Math.max(0, Math.floor(appt.amount_refunded_cents ?? 0))) return;
  const paid = Math.max(0, Math.floor(appt.amount_paid_cents ?? 0));
  console.warn('[stripe/connect-webhook] payment recorded with a refund already on Stripe; booking it:', JSON.stringify({ appointment: appt.id, paymentIntent: pi, refunded }));
  await deps.setRefunded(appt.id, refunded, paid > 0 && refunded >= paid ? 'refunded' : 'partially_refunded');
}

async function sessionPaid(event: StripeEvent, obj: any, deps: WebhookDeps, orderDeps?: OrderWebhookDeps): Promise<Outcome> {
  if (obj.payment_status !== 'paid') return { outcome: 'ignored:unpaid' };
  const amount = Math.max(0, Math.floor(Number(obj.amount_total) || 0));
  const pi = piOf(obj.payment_intent);
  const found = await apptForEvent({ kind: 'session', id: obj.id, clientReferenceId: obj.client_reference_id }, event.account, deps);
  if (!found && orderDeps) {
    // No appointment: an order session whose metadata didn't come through, matched by session id.
    const order = await (await storeWebhook()).handleOrderSession(event, obj, orderDeps);
    if (order) return order;
  }
  if (!found || !pi) {
    // Real money with nothing to attach it to (row deleted, session id never stored, account mismatch).
    console.error('[stripe/connect-webhook] paid session without a matching appointment:',
      JSON.stringify({ session: obj.id, paymentIntent: pi, account: event.account, amountTotal: amount, clientReferenceId: obj.client_reference_id }));
    return { outcome: 'ignored:no-appointment' };
  }
  const { appt: before, shop } = found;
  const paymentStatus = before.price_cents == null || amount < before.price_cents ? 'deposit' : 'paid';

  // 1. The normal case: the booking is live. Atomic with the cancel path (which updates
  //    `where status = 'booked'`): whichever commits first decides who owns the money.
  if (await deps.markPaid(before.id, { paymentStatus, amountPaidCents: amount, paymentIntentId: pi })) {
    await syncApptRefunds(deps, shop, { ...before, amount_paid_cents: amount }, pi);
    return { outcome: `paid:${paymentStatus}`, notify: [{ kind: 'booking_created', appointmentId: before.id }] };
  }

  // 2. Not recorded by this call: decide on the CURRENT row.
  let appt = (await deps.appointmentById(before.id)) ?? before;

  if (appt.stripe_payment_intent_id && appt.stripe_payment_intent_id !== pi) {
    // A second, different payment for an appointment that already holds one: give it back.
    console.error('[stripe/connect-webhook] second payment for one appointment, refunding it:',
      JSON.stringify({ appointment: appt.id, stored: appt.stripe_payment_intent_id, extra: pi, amount }));
    await refundOnce(deps, shop, { ...appt, stripe_payment_intent_id: pi, amount_paid_cents: amount, amount_refunded_cents: 0 }, amount, refundKey.duplicate(pi));
    return { outcome: 'refunded:duplicate-payment' };
  }

  if (appt.paid_at) {
    // The payment landed while the booking was live (an earlier delivery). If it was cancelled
    // since, the cancel path saw the payment and owns the refund policy: nothing to do here.
    if (appt.status === 'cancelled') return { outcome: 'noop:cancel-owns-refund' };
    // Redelivery of an event that was not recorded: finish the refund sync (I5); the
    // confirmation was not sent either.
    await syncApptRefunds(deps, shop, appt, pi);
    return { outcome: 'noop:already-recorded', notify: [{ kind: 'booking_created', appointmentId: appt.id }] };
  }

  if (appt.status === 'cancelled') {
    // "Cancelled, then paid": the cancel path saw no payment. Record it (without paid_at) and make
    // sure the full refund exists. Safe on every redelivery: one reason-scoped key per payment.
    if (!appt.stripe_payment_intent_id) {
      await deps.recordPaidAfterCancel(appt.id, { amountPaidCents: amount, paymentIntentId: pi });
      appt = { ...appt, stripe_payment_intent_id: pi, amount_paid_cents: amount };
    }
    const paid = Math.floor(appt.amount_paid_cents ?? amount) || amount;
    const already = Math.floor(appt.amount_refunded_cents ?? 0);
    if (already >= paid) return { outcome: 'noop:already-refunded' };
    console.error('[stripe/connect-webhook] payment on a cancelled booking, refunding in full:',
      JSON.stringify({ appointment: appt.id, paymentIntent: pi, amount: paid - already }));
    const refunded = await refundOnce(deps, shop, { ...appt, stripe_payment_intent_id: pi, amount_paid_cents: paid, amount_refunded_cents: already }, paid - already, refundKey.pac(pi, paid - already, already));
    const total = already + refunded;
    await deps.setRefunded(appt.id, total, total >= paid ? 'refunded' : 'partially_refunded');
    return { outcome: 'refunded:cancelled-before-payment' };
  }

  // Not cancelled, no paid_at, and markPaid could not record it: nothing safe to do automatically.
  console.error('[stripe/connect-webhook] could not record payment:',
    JSON.stringify({ appointment: appt.id, status: appt.status, paymentIntent: pi, stored: appt.stripe_payment_intent_id ?? null }));
  return { outcome: 'noop:unrecordable' };
}

/**
 * One refund under a reason-scoped key. Stripe's `charge_already_refunded` (e.g. a retry after
 * the 24 h key expiry, once the first refund went through) counts as done.
 */
async function refundOnce(deps: WebhookDeps, shop: PayShop, appt: PayAppointment, amount: number, key: string): Promise<number> {
  try {
    return (await deps.refund(shop, appt, amount, key)).refundedCents;
  } catch (e) {
    if (e instanceof StripeApiError && e.code === 'charge_already_refunded') return amount;
    throw e;
  }
}

async function dispatch(event: StripeEvent, deps: WebhookDeps, orderDeps?: OrderWebhookDeps): Promise<Outcome> {
  const obj = event.data?.object ?? {};
  // Store orders are routed by the session's metadata BEFORE any appointment lookup. The check is
  // inline (same as lib/store isStoreSession), so appointment events never wait on the store module.
  if (event.type.startsWith('checkout.session.') && obj?.metadata?.app === STORE_APP) {
    // Never record a store event we can't process: throw so Stripe retries.
    if (!orderDeps) throw new Error('store session but no order deps');
    return (await storeWebhook()).handleStoreSessionEvent(event, obj, orderDeps);
  }
  switch (event.type) {
    case 'checkout.session.completed':
    // Card-only Checkout never produces async payments; handled defensively all the same.
    case 'checkout.session.async_payment_succeeded':
      return sessionPaid(event, obj, deps, orderDeps);
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed': {
      const found = await apptForEvent({ kind: 'session', id: obj.id, clientReferenceId: obj.client_reference_id }, event.account, deps);
      if (!found && orderDeps) {
        const order = await (await storeWebhook()).handleOrderExpired(event, obj, orderDeps);
        if (order) return order;
      }
      if (!found) return { outcome: 'ignored:no-appointment' };
      const changed = await deps.expireHold(found.appt.id, new Date(deps.now()).toISOString());
      return { outcome: changed ? 'cancelled:expired' : 'noop:not-held' };
    }
    case 'charge.refunded': {
      const pi = piOf(obj.payment_intent);
      if (!pi) return { outcome: 'ignored:no-pi' };
      const found = await apptForEvent({ kind: 'pi', id: pi }, event.account, deps);
      if (!found && orderDeps) {
        // Not an appointment's payment: an order's (payment intents are unique across both tables).
        const order = await (await storeWebhook()).handleOrderRefunded(event, obj, orderDeps);
        if (order) return order;
      }
      if (!found) return { outcome: 'ignored:no-appointment' };
      // Stripe's cumulative total, never an increment: idempotent with the API's own write.
      const refunded = Math.max(0, Math.floor(Number(obj.amount_refunded) || 0));
      const paid = Math.max(0, Math.floor(found.appt.amount_paid_cents ?? 0)) || Math.floor(Number(obj.amount_captured) || 0);
      await deps.setRefunded(found.appt.id, refunded, refunded >= paid ? 'refunded' : 'partially_refunded');
      return { outcome: 'refund:recorded' };
    }
    case 'account.updated': {
      if (!obj.id) return { outcome: 'ignored:no-account' };
      await deps.setChargesEnabledForAccount(obj.id, obj.charges_enabled === true);
      return { outcome: `account:${obj.charges_enabled === true ? 'enabled' : 'disabled'}` };
    }
    case 'account.application.deauthorized': {
      if (!event.account) return { outcome: 'ignored:no-account' };
      const cleared = await deps.disconnectAccount(event.account, event.id);
      return { outcome: cleared ? 'account:deauthorized' : 'ignored:unknown-account' };
    }
    default:
      return { outcome: `ignored:${event.type}` };
  }
}

export function liveWebhookDeps(db: SupabaseClient = serviceDb()): WebhookDeps {
  const APPT_COLS = 'id, shop_id, status, cancelled_at, paid_at, service_name, price_cents, manage_token, customer_email, start_at, payment_status, payment_method, amount_paid_cents, amount_refunded_cents, stripe_payment_intent_id, stripe_checkout_session_id';
  return {
    async eventProcessed(eventId) {
      const { data, error } = await db.from('ab_events').select('id').eq('dedupe_key', `stripe:${eventId}`).maybeSingle();
      if (error) dbFail('eventProcessed', error);
      return Boolean(data);
    },
    async recordEvent(eventId, type, account) {
      const { error } = await db.from('ab_events').insert({
        kind: `stripe:${type}`.slice(0, 200), dedupe_key: `stripe:${eventId}`, payload: { id: eventId, type, account },
      });
      if (error && (error as { code?: string }).code !== '23505') dbFail('recordEvent', error);
    },
    async appointmentBySession(sessionId) {
      const { data, error } = await db.from('ab_appointments').select(APPT_COLS).eq('stripe_checkout_session_id', sessionId).maybeSingle();
      if (error) dbFail('appointmentBySession', error);
      return (data as unknown as WebhookAppointment) ?? null;
    },
    async appointmentById(id) {
      const { data, error } = await db.from('ab_appointments').select(APPT_COLS).eq('id', id).maybeSingle();
      if (error) dbFail('appointmentById', error);
      return (data as unknown as WebhookAppointment) ?? null;
    },
    async appointmentByPaymentIntent(pi) {
      const { data, error } = await db.from('ab_appointments').select(APPT_COLS).eq('stripe_payment_intent_id', pi).maybeSingle();
      if (error) dbFail('appointmentByPaymentIntent', error);
      return (data as unknown as WebhookAppointment) ?? null;
    },
    async shop(id) {
      const { data, error } = await db.from('ab_shops').select('id, slug, name, currency, stripe_account_id, platform_fee_bps').eq('id', id).maybeSingle();
      if (error) dbFail('shop', error);
      return (data as PayShop) ?? null;
    },
    async markPaid(apptId, f) {
      const { data, error } = await db.from('ab_appointments').update({
        payment_status: f.paymentStatus,
        payment_method: 'card',
        amount_paid_cents: f.amountPaidCents,
        stripe_payment_intent_id: f.paymentIntentId,
        paid_at: new Date().toISOString(),
      }).eq('id', apptId).neq('status', 'cancelled').is('stripe_payment_intent_id', null).select('id');
      if (error) dbFail('markPaid', error);
      return Array.isArray(data) && data.length > 0;
    },
    async recordPaidAfterCancel(apptId, f) {
      const { data, error } = await db.from('ab_appointments').update({
        payment_method: 'card',
        amount_paid_cents: f.amountPaidCents,
        stripe_payment_intent_id: f.paymentIntentId,
      }).eq('id', apptId).eq('status', 'cancelled').is('paid_at', null).is('stripe_payment_intent_id', null).select('id');
      if (error) dbFail('recordPaidAfterCancel', error);
      return Array.isArray(data) && data.length > 0;
    },
    async expireHold(apptId, nowIso) {
      const { data, error } = await db.from('ab_appointments').update({
        status: 'cancelled', cancelled_by: 'customer', cancelled_at: nowIso, payment_status: 'none',
      }).eq('id', apptId).eq('status', 'booked').eq('payment_status', 'awaiting').select('id');
      if (error) dbFail('expireHold', error);
      return Array.isArray(data) && data.length > 0;
    },
    async setRefunded(apptId, amountRefundedCents, paymentStatus) {
      const { error } = await db.from('ab_appointments').update({
        amount_refunded_cents: amountRefundedCents, payment_status: paymentStatus,
      }).eq('id', apptId).lte('amount_refunded_cents', amountRefundedCents);
      if (error) dbFail('setRefunded', error);
    },
    async setChargesEnabledForAccount(accountId, enabled) {
      const { error } = await db.from('ab_shops').update({ stripe_charges_enabled: enabled }).eq('stripe_account_id', accountId);
      if (error) dbFail('setChargesEnabledForAccount', error);
    },
    async disconnectAccount(accountId, eventId) {
      const { data: shops, error } = await db.from('ab_shops').select('id').eq('stripe_account_id', accountId);
      if (error) dbFail('disconnectAccount(read)', error);
      if (!shops?.length) return false;
      for (const sh of shops as { id: string }[]) {
        // Audit first (old id recoverable), deduped per event and shop so retries don't pile up.
        const { error: e2 } = await db.from('ab_events').insert({
          shop_id: sh.id, kind: 'stripe_account_deauthorized', dedupe_key: `deauth:${eventId}:${sh.id}`,
          payload: { accountId, eventId },
        });
        if (e2 && (e2 as { code?: string }).code !== '23505') dbFail('disconnectAccount(audit)', e2);
      }
      const { error: e3 } = await db.from('ab_shops').update({ stripe_account_id: null, stripe_charges_enabled: false })
        .eq('stripe_account_id', accountId);
      if (e3) dbFail('disconnectAccount', e3);
      return true;
    },
    refund: (shop, appt, amount, idempotencyKey) => refundAppointment(shop, appt, amount, { idempotencyKey }),
    // After the response, kept alive by waitUntil. Dynamic import: notify.ts imports this module.
    // CONFIRMATION_RETRY=1: a booking confirmation is sent behind a pending row the reminders cron retries (lib/bookings/confirmRetry.ts). Off: as before.
    notify: async (e) => {
      if (e.kind === 'booking_created' && process.env.CONFIRMATION_RETRY === '1') {
        waitUntil(import('./confirmRetry.js').then((c) => c.withPendingConfirm(c.livePendingStore(db), 'booking', e.appointmentId, new Date().toISOString(),
          async () => { let r: EmailResult | undefined; await (await import('./notify.js')).notify(e, undefined, (x) => { r = x; }); return r; })));
        return;
      }
      waitUntil(import('./notify.js').then((m) => m.notify(e)));
    },
    async claimOnce(key) {
      const { error } = await db.from('ab_events').insert({ kind: 'once', dedupe_key: key.slice(0, 200), payload: { key } });
      if (!error) return true;
      if ((error as { code?: string }).code === '23505') return false;
      dbFail('claimOnce', error);
    },
    async releaseClaim(key) {
      const { error } = await db.from('ab_events').delete().eq('dedupe_key', key.slice(0, 200)).eq('kind', 'once');
      if (error) dbFail('releaseClaim', error);
    },
    refundedOnStripe: (shop, pi) => paymentRefundedCents(shop, pi),
    now: () => Date.now(),
  };
}
