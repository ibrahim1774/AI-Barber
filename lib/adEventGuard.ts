// H174 (2026-12-01 review): the ad-event relays (/api/fb-purchase, fb-checkout, fb-lead, fb-registration,
// fb-view-content and /api/tiktok-event) need no sign-in and took any value and any date, so anyone could post fake
// Purchase events to the owner's Meta pixel and TikTok. They stay without sign-in: the old aibarber.org pages and the
// web app call them from the visitor's browser, often before any account exists.
//
// AD_EVENT_GUARD=1 (off when unset; read at each request; with it off every relay answers as at b2692669):
//   - per IP address, each relay: 30 requests a minute and 300 a day. Over it: 429 { error: 'rate_limited' } and
//     nothing is sent (the callers never read the answer); Retry-After 60 over the minute limit, and until the day
//     window ends (00:00 UTC) over the day limit.
//   - a Purchase (fb-purchase always, tiktok-event when event is 'Purchase') is sent only for a real sale, and its
//     value, currency and time come from Stripe, never from the request:
//       * a Checkout Session id (cs_test_ / cs_live_, the old aibarber.org return page and the backfill script): read
//         with STRIPE_SECRET_KEY; payment_status 'paid', metadata.app absent or 'aibarber' (the rule of
//         api/stripe-webhook.ts); value amount_total / 100, currency the session's, time the session's created.
//       * a subscription id (sub_, the web app, src/lib/webTracking.ts): read with STRIPE_WEBAPP_SECRET_KEY;
//         metadata.app 'aibarber-app', status active or trialing (the web-app webhook's own Purchase rule), a price
//         of ours (lib/webApp/serverPurchase.ts purchaseFacts); value the plan price, USD, time the subscription's
//         created.
//     Anything else (another id, no such id, not paid, another app, older than 7 days, which Meta and TikTok refuse
//     anyway) is 400 { error: 'purchase-not-verified' } and nothing is sent. Stripe not answering (or its key
//     missing) is 503 { error: 'temporarily-unavailable' } and nothing is sent.
//     The event id stays the Stripe id the browser pixel used, so Meta and TikTok still pair the two. The request's
//     own `contents` list is replaced by one line built from content_id and the Stripe value.
// Known gap: a real paid id sent again after Meta's 48-hour pairing window can count twice; it needs a real sale.
import { ipLimit, type IpLimit, type LimitWindow } from './abuseLimits.js';
import { WEB_APP_TAG } from './webApp/stripeCore.js';
import { purchaseFacts } from './webApp/serverPurchase.js';
import { stripeCall } from './webApp/webAppServer.js';

export const adEventGuardOn = (env: Record<string, string | undefined> = process.env) => env.AD_EVENT_GUARD === '1';

export type AdRelay = 'fb-purchase' | 'fb-checkout' | 'fb-lead' | 'fb-registration' | 'fb-view-content' | 'tiktok-event';
export const AD_EVENT_IP_LIMIT: IpLimit = { perMinute: 30, perDay: 300 };

/** One request from `ip` on `relay`: the per-address limit that refused it ('minute' or 'day'), or null while within both. */
export function adEventLimit(relay: AdRelay, ip: string, now = Date.now()): Promise<LimitWindow | null> {
  return ipLimit(`ad-${relay}`, ip, AD_EVENT_IP_LIMIT, now);
}

/** The 429 body over either limit (only Retry-After differs). */
export const AD_LIMITED = { error: 'rate_limited' } as const;

/** Same shape as lib/recoverSiteV2.ts CHECKOUT_SESSION_ID (kept local so the relays do not load the deploy code). */
const CHECKOUT_SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]+$/;
const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9]+$/;
/** The tag api/stripe-webhook.ts accepts (an untagged session is accepted too, as there). */
const LEGACY_APP = 'aibarber';
export const PURCHASE_MAX_AGE_SEC = 7 * 86_400;

export interface VerifiedPurchase { id: string; value: number; currency: string; eventTime: number; kind: 'checkout' | 'subscription' }
export type PurchaseCheck =
  | { ok: true; purchase: VerifiedPurchase }
  | { ok: false; status: 400 | 503; error: 'purchase-not-verified' | 'temporarily-unavailable'; reason: string };

export interface PurchaseLookups {
  /** The Checkout Session (old aibarber.org Stripe account), or null when Stripe has none with this id. Throws when Stripe can't be asked. */
  checkoutSession(id: string): Promise<any | null>;
  /** The web-app subscription, or null when Stripe has none with this id. Throws when Stripe can't be asked. */
  subscription(id: string): Promise<any | null>;
}

export function livePurchaseLookups(): PurchaseLookups {
  return {
    async checkoutSession(id) {
      const key = process.env.STRIPE_SECRET_KEY;
      if (!key) throw new Error('STRIPE_SECRET_KEY missing');
      const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(8_000),
      });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`stripe ${r.status}`);
      return r.json();
    },
    async subscription(id) {
      try {
        return await stripeCall(`subscriptions/${encodeURIComponent(id)}`, null, 'GET');
      } catch (e: any) {
        if (e?.status === 404) return null;
        throw e;
      }
    },
  };
}

/** Whether `id` names a real sale; if so, the value, currency and time to report (all from Stripe). */
export async function verifyPurchase(
  id: unknown,
  lookups: PurchaseLookups = livePurchaseLookups(),
  nowSec = Math.floor(Date.now() / 1000),
  env: Record<string, string | undefined> = process.env,
): Promise<PurchaseCheck> {
  const refuse = (reason: string): PurchaseCheck => ({ ok: false, status: 400, error: 'purchase-not-verified', reason });
  const at = (p: Omit<VerifiedPurchase, 'eventTime'>, created: unknown): PurchaseCheck => {
    const t = Number(created);
    if (!Number.isFinite(t) || t <= 0) return refuse('no time');
    if (nowSec - t > PURCHASE_MAX_AGE_SEC) return refuse('older than 7 days');
    if (!Number.isFinite(p.value) || p.value <= 0) return refuse('no amount');
    return { ok: true, purchase: { ...p, eventTime: Math.min(Math.floor(t), nowSec) } };
  };
  try {
    if (typeof id === 'string' && CHECKOUT_SESSION_ID.test(id)) {
      const s = await lookups.checkoutSession(id);
      if (!s) return refuse('no such checkout');
      if (s.metadata?.app && s.metadata.app !== LEGACY_APP) return refuse('another app');
      if (s.payment_status !== 'paid') return refuse('not paid');
      if (typeof s.amount_total !== 'number') return refuse('no amount');
      return at({ id, value: s.amount_total / 100, currency: String(s.currency || 'usd').toUpperCase(), kind: 'checkout' }, s.created);
    }
    if (typeof id === 'string' && SUBSCRIPTION_ID.test(id)) {
      const sub = await lookups.subscription(id);
      if (!sub) return refuse('no such subscription');
      if (sub.metadata?.app !== WEB_APP_TAG) return refuse('another app');
      if (sub.status !== 'active' && sub.status !== 'trialing') return refuse('not active');
      const f = purchaseFacts(sub, env);
      if (!f) return refuse('price not ours');
      return at({ id, value: f.value, currency: 'USD', kind: 'subscription' }, sub.created);
    }
    return refuse('not a checkout or subscription id');
  } catch (e: any) {
    return { ok: false, status: 503, error: 'temporarily-unavailable', reason: String(e?.message || e).slice(0, 200) };
  }
}
