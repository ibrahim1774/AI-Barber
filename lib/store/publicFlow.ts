// Public store API flows (no auth): /api/store/{shop,orders,order,sent}. Pure over injected deps
// (repo, payments, notify, clock, limits), so they are testable without Supabase or Stripe.
// Handlers in api/store/* only parse the request and send the result.
import {
  cardEnabled,
  err,
  inShopAllowed,
  invalid,
  isObj,
  isSlugParam,
  isToken,
  manualHandles,
  normalizePhone,
  notFound,
  ok,
  text,
  validEmail,
  type FlowResult,
} from '../bookings/core.js';
import { MANUAL_METHODS, type ManualMethod, type PaymentStatus } from '../bookings/repo.js';
import {
  LIVE_HOLD,
  MIN_PRICE_CENTS,
  expiredHoldPatch,
  isUnpaidCardHold,
  parseCart,
  parseUsAddress,
  pickupEnabled,
  priceCart,
  publicOrderView,
  publicProductView,
  safeNotify,
  shippingEnabled,
  statusUrl,
  storeFollowUpOpen,
  storeOpen,
  type StoreDeps,
} from './core.js';
import type { NewOrder } from './repo.js';
import { customerOrigin, siteField } from '../customerUrls.js';
import { storeResubmitChangedOn, storeShipNeedsPayOn, storeShopChangedOn } from '../bookings/switches.js';
import type { Fulfilment, OrderRow, OrderStatus, ShopStoreRow } from './types.js';

type Params = Record<string, unknown>;
type Pay = 'shop' | 'manual' | 'card';

/** The page's per-attempt key (a uuid); the same pattern as 009's ab_orders_client_key_fmt check. */
const CLIENT_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

export const storePaused = () => err(423, 'store-paused');
const checkoutExpired = () => err(409, 'checkout-expired');
/**
 * H104: the order no longer fits the shop because the owner changed it (STORE_SHOP_CHANGED=1: 409 shop-changed, so the
 * page reads the shop again); off, 400 invalid as before.
 */
const shopChanged = (field: 'items' | 'fulfilment' | 'pay' | 'method') =>
  storeShopChangedOn() ? err(409, 'shop-changed', { field }) : invalid(field);

// ---------------------------------------------------------------------------
// GET /api/store/shop?slug=
// ---------------------------------------------------------------------------
export async function getStoreShop(params: Params, deps: StoreDeps): Promise<FlowResult> {
  if (!isSlugParam(params.slug)) return notFound();
  const shop = await deps.repo.shopBySlug(params.slug);
  if (!shop) return notFound();
  // site: the shop's own site and look, for the page's header and styling (absent without one).
  const site = siteField(shop);
  if (!(await storeOpen(deps.repo, shop))) return ok({ paused: true, shop: { name: shop.name }, ...site });
  const products = (await deps.repo.products(shop.id)).filter((p) => p.active && p.shop_id === shop.id);
  // H52: a shipped order can be paid only by card or a manual handle (pay in the shop is pickup only). While pickup
  // works, a shipping choice no one can pay for is not offered.
  const shipPayable = cardEnabled(shop) || Object.keys(manualHandles(shop)).length > 0;
  const shipOffered = shippingEnabled(shop) && !(storeShipNeedsPayOn() && !shipPayable && pickupEnabled(shop));
  return ok({
    paused: false,
    shop: {
      slug: shop.slug,
      name: shop.name,
      address: shop.address ?? null,
      phone: shop.phone ?? null,
      accent: shop.accent ?? null,
      pickup: { enabled: pickupEnabled(shop), note: shop.store_pickup_note ?? null },
      shipping: { enabled: shipOffered, flatCents: shop.shipping_flat_cents ?? 0, shipsWithinDays: shop.ships_within_days ?? null },
      pay: { inShop: inShopAllowed(shop), card: cardEnabled(shop), manual: manualHandles(shop) },
    },
    products: products.map(publicProductView),
    ...site,
  });
}

// ---------------------------------------------------------------------------
// POST /api/store/orders
// ---------------------------------------------------------------------------
const created = (deps: StoreDeps, shop: ShopStoreRow, o: OrderRow, checkoutUrl?: string | null): FlowResult =>
  ok(
    {
      order: {
        id: o.id,
        number: o.order_no,
        subtotalCents: o.subtotal_cents,
        shippingCents: o.shipping_cents,
        totalCents: o.total_cents,
        // On the shop's own site when it has the pages (lib/customerUrls.ts), else deps.baseUrl.
        statusUrl: statusUrl(customerOrigin(shop, deps.baseUrl), o.manage_token),
      },
      ...(checkoutUrl ? { checkoutUrl } : {}),
    },
    201,
  );

const shopRateLimited = (): FlowResult => ({
  ...err(429, 'rate-limited', { message: 'This shop is getting a lot of orders right now. Please try again in a few minutes.' }),
  headers: { 'Retry-After': '300' },
});

/**
 * A card hold with no session stored that is younger than this may still be inside its first
 * request's Stripe call (STRIPE_TIMEOUT_MS is 10 s, plus margin): it is never judged "died".
 */
export const CHECKOUT_INFLIGHT_MS = 30_000;
const INFLIGHT_POLLS = 4;
const INFLIGHT_POLL_MS = 750;

const sleep = (deps: StoreDeps, ms: number) => (deps.sleep ? deps.sleep(ms) : new Promise<void>((r) => setTimeout(r, ms)));

/**
 * The answer for a repeated clientKey (contract "Duplicate submits"): never a second Checkout
 * Session and never a second notify.
 */
async function repeatResponse(deps: StoreDeps, shop: ShopStoreRow, order: OrderRow): Promise<FlowResult> {
  let o = order;
  let polls = 0;
  for (let step = 0; step < INFLIGHT_POLLS + 3; step++) {
    if (o.payment_method !== 'card') return created(deps, shop, o);
    if (o.status === 'cancelled') return checkoutExpired();
    if (!(o.status === 'new' && isUnpaidCardHold(o))) return created(deps, shop, o); // paid (or later)
    if (o.checkout_url) return created(deps, shop, o, o.checkout_url);

    if (deps.now() - Date.parse(o.created_at) < CHECKOUT_INFLIGHT_MS) {
      // In flight (a double tap, or a fetch retry while the first request is still in Stripe):
      // wait briefly for its session. If none appears, answer 409 WITHOUT cancelling: the first
      // request may still store its session; the sweep or the webhook expires the hold otherwise.
      if (polls >= INFLIGHT_POLLS) return checkoutExpired();
      polls++;
      await sleep(deps, INFLIGHT_POLL_MS);
      const cur = await deps.repo.orderById(o.id);
      if (!cur) return checkoutExpired();
      o = cur;
      continue;
    }

    // An older live hold with no session: the first request died between create and store.
    // Cancel it; the page makes a new clientKey. A payment on an orphaned session is refunded
    // by the webhook's paid-after-cancel path. Only while no session is stored: if the first
    // request stores its session meanwhile, the cancel misses and the re-read returns its URL.
    const upd = await deps.repo.updateOrder(o.id, expiredHoldPatch(deps.now()), { ...LIVE_HOLD, sessionNull: true });
    if (upd.ok) return checkoutExpired();
    const cur = await deps.repo.orderById(o.id);
    if (!cur) return checkoutExpired();
    o = cur; // a payment (or the session) landed meanwhile: decide again on the fresh row
  }
  return checkoutExpired();
}

/** What a submit asks for, to compare a repeated clientKey against the order it made. */
type Ask = {
  pay: Pay;
  fulfilment: Fulfilment;
  lines: { productId: string; quantity: number }[];
  expectedTotalCents: number;
  email: string;
  /** The parsed shipping address ({} from an older client that sent none); null for pickup. */
  shippingAddress: Record<string, unknown> | null;
};

const ADDRESS_KEYS = ['name', 'line1', 'line2', 'city', 'state', 'postal_code'] as const;
const addrPart = (a: Record<string, unknown> | null | undefined, k: string) =>
  a && a[k] != null ? String(a[k]).trim().toUpperCase() : '';

/**
 * H50: true when a repeated clientKey asks for something other than its live unpaid card hold: another way to pay,
 * pickup or shipping, items or total, or (review round 1) a corrected email or typed shipping address. The hold's
 * Checkout was opened prefilled with the old email and address and the order row keeps them, so a correction must
 * not get the old Checkout back. Email is compared trimmed and case-insensitively, the address field by field the
 * same way (an empty second line equals none); a submit with no typed address (older clients) is not a change.
 * Name, phone and note are not compared.
 */
async function differsFromHold(deps: StoreDeps, hold: OrderRow, ask: Ask): Promise<boolean> {
  if (!(hold.payment_method === 'card' && hold.status === 'new' && isUnpaidCardHold(hold))) return false;
  if (ask.pay !== 'card' || ask.fulfilment !== hold.fulfilment || ask.expectedTotalCents !== hold.total_cents) return true;
  if (ask.email.trim().toLowerCase() !== String(hold.customer_email ?? '').trim().toLowerCase()) return true;
  const typed = ask.shippingAddress;
  if (ask.fulfilment === 'shipping' && typed && Object.keys(typed).length > 0) {
    const held = isObj(hold.shipping_address) ? (hold.shipping_address as Record<string, unknown>) : null;
    if (ADDRESS_KEYS.some((k) => addrPart(typed, k) !== addrPart(held, k))) return true;
  }
  const key = (l: { productId: string; quantity: number }) => `${l.productId.toLowerCase()}:${l.quantity}`;
  const held = (await deps.repo.orderItems(hold.id)).map((i) => key({ productId: i.product_id, quantity: i.quantity })).sort();
  const asked = ask.lines.map(key).sort();
  return held.length !== asked.length || held.some((k, i) => k !== asked[i]);
}

/**
 * H50: release a live unpaid card hold whose clientKey came back with a different order. Its Checkout is closed first;
 * a Checkout Stripe reports as paid is left for the webhook and the hold is answered as before. Otherwise the hold is
 * cancelled (compare-and-set on a live hold, so a payment that landed meanwhile is never overwritten; a payment on a
 * Checkout that could not be closed is refunded by the webhook's paid-after-cancel path) and the answer is 409
 * checkout-expired: the page makes a new clientKey and sends the order again.
 */
async function releaseChangedHold(deps: StoreDeps, shop: ShopStoreRow, hold: OrderRow): Promise<FlowResult> {
  let o = hold;
  for (let step = 0; step < 3; step++) {
    if (o.stripe_checkout_session_id) {
      let closed: 'expired' | 'complete' | 'unknown' = 'unknown';
      try {
        closed = await deps.payments.closeCheckoutSession(shop, o.stripe_checkout_session_id);
      } catch (e: any) {
        console.error(`[store] closing checkout for changed order hold ${o.id} failed:`, e?.message || e);
      }
      if (closed === 'complete') return repeatResponse(deps, shop, o);
    }
    // No session yet (its first request is still in Stripe): cancel only while none is stored. That request's guarded
    // store then misses and expires its own session (createOrder), so its URL is never handed out.
    const guard = o.stripe_checkout_session_id ? LIVE_HOLD : { ...LIVE_HOLD, sessionNull: true };
    const upd = await deps.repo.updateOrder(o.id, expiredHoldPatch(deps.now()), guard);
    if (upd.ok) return checkoutExpired();
    const cur = await deps.repo.orderById(o.id);
    if (!cur) return checkoutExpired();
    // Paid or cancelled meanwhile: answer from the row as it is now. A session stored meanwhile: close it, then cancel.
    if (!(cur.payment_method === 'card' && cur.status === 'new' && isUnpaidCardHold(cur))) return repeatResponse(deps, shop, cur);
    o = cur;
  }
  return checkoutExpired();
}

export async function createOrder(body: unknown, deps: StoreDeps): Promise<FlowResult> {
  // Shape (no reads).
  if (!isObj(body)) return invalid('body');
  const { slug, clientKey, items, customer, note, fulfilment, pay, method, expectedTotalCents, address } = body;
  if (!isSlugParam(slug)) return invalid('slug');
  if (typeof clientKey !== 'string' || !CLIENT_KEY_RE.test(clientKey)) return invalid('clientKey');
  const lines = parseCart(items);
  if (!lines) return invalid('items');
  if (!isObj(customer)) return invalid('customer');
  const name = text(customer.name, 100);
  if (!name) return invalid('customer.name');
  if (!normalizePhone(customer.phone)) return invalid('customer.phone');
  const phone = (customer.phone as string).trim();
  const email = validEmail(customer.email);
  if (!email) return invalid('customer.email');
  const noteText = text(note, 500, true);
  if (noteText === undefined) return invalid('note');
  if (fulfilment !== 'pickup' && fulfilment !== 'shipping') return invalid('fulfilment');
  if (pay !== 'shop' && pay !== 'manual' && pay !== 'card') return invalid('pay');
  if (method != null && (pay !== 'manual' || !MANUAL_METHODS.includes(method as ManualMethod))) return invalid('method');
  if (typeof expectedTotalCents !== 'number' || !Number.isInteger(expectedTotalCents) || expectedTotalCents < 0) {
    return invalid('expectedTotalCents');
  }
  if (pay === 'shop' && fulfilment === 'shipping') return invalid('pay'); // in-shop pay is pickup only
  // Card + shipping: the address typed at checkout is validated and stored now and prefilled in
  // Stripe Checkout; the webhook replaces it with what Stripe collected. Without one (older
  // clients) the order holds {} until payment. Pickup orders need no address.
  let shippingAddress: Record<string, unknown> | null = null;
  if (fulfilment === 'shipping') {
    if (pay === 'card' && (address == null || (isObj(address) && Object.keys(address).length === 0))) shippingAddress = {};
    else {
      shippingAddress = parseUsAddress(address);
      if (!shippingAddress) return invalid('address');
    }
  }

  // Shop and gate.
  const shop = await deps.repo.shopBySlug(slug);
  if (!shop) return notFound();
  if (!(await storeOpen(deps.repo, shop))) return storePaused();
  if (fulfilment === 'pickup' ? !pickupEnabled(shop) : !shippingEnabled(shop)) return shopChanged('fulfilment');
  if (pay === 'shop' && !inShopAllowed(shop)) return shopChanged('pay');
  if (pay === 'manual' && Object.keys(manualHandles(shop)).length === 0) return shopChanged('pay');
  if (pay === 'card' && !cardEnabled(shop)) return shopChanged('pay');
  // The manual rail is fixed at order time: the one named, else the shop's only handle. With
  // several handles and none named it stays null, and "I've sent it" is refused for the order.
  let manualMethod: ManualMethod | null = null;
  if (pay === 'manual') {
    const offered = Object.keys(manualHandles(shop)) as ManualMethod[];
    if (method != null && !offered.includes(method as ManualMethod)) return shopChanged('method');
    manualMethod = (method as ManualMethod | undefined) ?? (offered.length === 1 ? offered[0] : null);
  }

  // A resubmit of an order that was already created answers from the stored order (before the
  // cart checks, so a retry after a product sold out still gets its order; not rate-counted).
  const prior = await deps.repo.orderByClientKey(shop.id, clientKey);
  if (prior) {
    const ask: Ask = { pay: pay as Pay, fulfilment: fulfilment as Fulfilment, lines, expectedTotalCents, email, shippingAddress };
    if (storeResubmitChangedOn() && (await differsFromHold(deps, prior, ask))) return releaseChangedHold(deps, shop, prior);
    return repeatResponse(deps, shop, prior);
  }

  // Cart (server is authoritative).
  const products = await deps.repo.productsByIds(shop.id, lines.map((l) => l.productId));
  const priced = priceCart(shop, products, lines, fulfilment as Fulfilment);
  if ('invalid' in priced) return shopChanged('items');
  if ('soldOut' in priced) return err(409, 'sold-out', { productIds: priced.soldOut });
  if (priced.total !== expectedTotalCents) {
    const byId = new Map(products.map((p) => [p.id, p]));
    return err(409, 'cart-changed', {
      products: priced.lines.map((l) => publicProductView(byId.get(l.product_id)!)),
      totalCents: priced.total,
    });
  }
  if (pay === 'card' && priced.total < MIN_PRICE_CENTS) return invalid('pay');

  // Per-shop cap across all IPs, counted only for requests about to insert.
  if (deps.limits && !(await deps.limits.shopOrder(shop.id))) return shopRateLimited();

  const row: NewOrder = {
    shop_id: shop.id,
    customer_name: name,
    customer_phone: phone,
    customer_email: email,
    note: noteText,
    fulfilment: fulfilment as Fulfilment,
    shipping_address: shippingAddress,
    shipping_cents: priced.shipping,
    subtotal_cents: priced.subtotal,
    total_cents: priced.total,
    currency: shop.currency || 'usd',
    status: 'new',
    payment_status: (pay as Pay) === 'shop' ? 'none' : 'awaiting',
    payment_method: pay === 'shop' ? 'shop' : pay === 'card' ? 'card' : manualMethod,
    client_key: clientKey,
  };
  const ins = await deps.repo.createOrder(
    row,
    priced.lines.map(({ product_id, name: n, unit_price_cents, quantity }) => ({ product_id, name: n, unit_price_cents, quantity })),
  );
  if (ins.existing) return repeatResponse(deps, shop, ins.order); // a concurrent first submit won
  let order = ins.order;

  let checkoutUrl: string | undefined;
  if (pay === 'card') {
    try {
      const co = await deps.payments.createOrderCheckout(
        shop,
        order,
        priced.lines.map(({ name: n, unit_price_cents, quantity, photo_url }) => ({ name: n, unit_price_cents, quantity, photo_url })),
      );
      checkoutUrl = co.url;
      let stored: Awaited<ReturnType<typeof deps.repo.updateOrder>> | null = null;
      try {
        // One update, so a retried submit always finds the session and its URL together; only
        // onto a hold that is still live (a resubmit or the sweep may have cancelled it meanwhile).
        stored = await deps.repo.updateOrder(order.id, { stripe_checkout_session_id: co.sessionId, checkout_url: co.url }, LIVE_HOLD);
      } catch (e: any) {
        console.error(`[store] storing checkout session for order ${order.id} failed:`, e?.message || e);
      }
      if (stored?.ok === true) order = stored.row;
      else if (stored?.ok === false) {
        // The hold is no longer live: never hand out a working URL for it. Close the session
        // and answer from the row as it is now (409 checkout-expired for a cancelled hold).
        try {
          await deps.payments.expireCheckoutSession(shop, co.sessionId);
        } catch (e: any) {
          console.error(`[store] expiring checkout for order ${order.id} failed:`, e?.message || e);
        }
        const cur = await deps.repo.orderById(order.id);
        return cur ? repeatResponse(deps, shop, cur) : checkoutExpired();
      }
    } catch (e: any) {
      // No Checkout = no hold. Cancel it (never delete: the order number must not be reused).
      console.error(`[store] createOrderCheckout failed for order ${order.id}:`, e?.message || e);
      try {
        await deps.repo.updateOrder(order.id, expiredHoldPatch(deps.now()), LIVE_HOLD);
      } catch (e2: any) {
        console.error(`[store] cancelling failed card hold ${order.id} failed:`, e2?.message || e2);
      }
      return err(502, 'payment-unavailable');
    }
  }

  // For an awaiting card hold S3b's notifyOrder is a no-op; the webhook confirms on payment.
  await safeNotify(deps, { kind: 'order_created', orderId: order.id });
  return created(deps, shop, order, checkoutUrl);
}

// ---------------------------------------------------------------------------
// GET /api/store/order?token=  (never gated)
// ---------------------------------------------------------------------------
async function byToken(deps: StoreDeps, token: unknown): Promise<{ order: OrderRow; shop: ShopStoreRow } | null> {
  if (!isToken(token)) return null;
  const order = await deps.repo.orderByToken(token);
  if (!order) return null;
  const shop = await deps.repo.shopById(order.shop_id);
  return shop ? { order, shop } : null;
}

export async function getOrder(params: Params, deps: StoreDeps): Promise<FlowResult> {
  const c = await byToken(deps, params.token);
  if (!c) return notFound();
  const items = await deps.repo.orderItems(c.order.id);
  return ok({
    ...publicOrderView(c.order, items, c.shop, manualHandles(c.shop) as Record<string, string>),
    // Whether the shop page is open now: the order page shows "Back to shop" only then.
    shopOpen: await storeOpen(deps.repo, c.shop),
    ...siteField(c.shop),
  });
}

// ---------------------------------------------------------------------------
// POST /api/store/sent  { token, method }
// ---------------------------------------------------------------------------
const SENT_PAYMENT_STATUSES: PaymentStatus[] = ['none', 'awaiting'];
const NOT_CANCELLED: OrderStatus[] = ['new', 'paid', 'ready', 'shipped', 'done'];

const awaitingManual = (o: OrderRow, method: ManualMethod) =>
  o.payment_method === method && SENT_PAYMENT_STATUSES.includes(o.payment_status) && o.status !== 'cancelled';

export async function postOrderSent(body: unknown, deps: StoreDeps): Promise<FlowResult> {
  if (!isObj(body)) return invalid('body');
  const method = body.method as ManualMethod;
  if (!MANUAL_METHODS.includes(method)) return invalid('method');
  const c = await byToken(deps, body.token);
  if (!c) return notFound();
  const { order, shop } = c;
  // An existing order: allowed after a downgrade, refused only on a full lapse (Phase 4).
  if (!(await storeFollowUpOpen(deps.repo, shop))) return storePaused();
  // Only the manual rail fixed at order time, still unpaid and not cancelled. payment_method is
  // never rewritten here.
  if (!awaitingManual(order, method)) return err(409, 'not-awaiting-payment');
  if (order.customer_says_paid_at) return ok({}); // already told the barber; don't push again

  const upd = await deps.repo.updateOrder(
    order.id,
    { customer_says_paid_at: new Date(deps.now()).toISOString() },
    { paymentMethod: method, paymentStatusIn: SENT_PAYMENT_STATUSES, statusIn: NOT_CANCELLED, saysPaidNull: true },
  );
  if (upd.ok === false) {
    const cur = await deps.repo.orderById(order.id);
    return cur && awaitingManual(cur, method) && cur.customer_says_paid_at ? ok({}) : err(409, 'not-awaiting-payment');
  }
  await safeNotify(deps, { kind: 'order_says_paid', orderId: upd.row.id, method });
  return ok({});
}
