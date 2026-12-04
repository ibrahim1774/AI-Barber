// Public booking API flows (no auth): /api/book/{shop,days,slots,appointments,manage,sent,ics}.
// Pure over injected deps (repo, payments, notify, clock), so they are testable without
// Supabase or Stripe. Handlers in api/book/* only parse the request and send the result.
import { timingSafeEqual } from 'node:crypto';
import { DateTime } from 'luxon';
import {
  alternatives,
  bookableService,
  bookingsFollowUpOpen,
  bookingsOpen,
  cancelAppointment,
  candidateMembers,
  closeHoldCheckout,
  cardEnabled,
  daySlots,
  err,
  invalid,
  isObj,
  isSlugParam,
  isToken,
  isUnpaidCardHold,
  iso,
  loadCatalog,
  loadSchedules,
  localDayBounds,
  manageUrl,
  manageView,
  manualHandles,
  memberName,
  membersFreeAt,
  normalizePhone,
  notFound,
  inShopAllowed,
  offers,
  ok,
  parseInstant,
  paused,
  priceFor,
  publicRules,
  refundIfCancelled,
  safeNotify,
  effectiveDeposit,
  cardRequired,
  STRIPE_MIN_CENTS,
  text,
  validEmail,
  validZone,
  DAY,
  MIN,
  type Catalog,
  type FlowDeps,
  type FlowResult,
} from './core.js';
import { appointmentsToIcs } from './deps.js';
import type { CheckoutLink } from './payments.js';
import { customerOrigin, siteField } from '../customerUrls.js';
import {
  MANUAL_METHODS,
  type AppointmentGuard,
  type AppointmentRow,
  type ManualMethod,
  type MemberRow,
  type NewAppointment,
  type PaymentStatus,
  type ShopRow,
} from './repo.js';
import { SHOP_BOOKING_LIMIT, SHOP_WINDOW_MS } from './rateLimit.js';
import { cancelAnswerOn, customerLimitsOn, finishPaymentOn, rescheduleOwnServiceOn, rescheduleOwnSlotOn, retryOwnHoldOn } from './switches.js';

type Params = Record<string, unknown>;

async function shopForSlug(deps: FlowDeps, slug: unknown): Promise<ShopRow | null> {
  if (!isSlugParam(slug)) return null;
  return deps.repo.shopBySlug(slug);
}

// ---------------------------------------------------------------------------
// GET /api/book/shop?slug=
// ---------------------------------------------------------------------------
export async function getShop(params: Params, deps: FlowDeps): Promise<FlowResult> {
  const shop = await shopForSlug(deps, params.slug);
  if (!shop) return notFound();
  // site: the shop's own site and look, for the page's header and styling (absent without one).
  const site = siteField(shop);
  if (!(await bookingsOpen(deps.repo, shop))) return ok({ paused: true, shop: { name: shop.name }, ...site });

  const cat = await loadCatalog(deps.repo, shop);
  const services = cat.services.filter((s) => s.active && s.bookable);
  const members = cat.members.filter((m) => services.some((s) => offers(cat, s.id, m.id)));
  return ok({
    paused: false,
    shop: {
      slug: shop.slug,
      name: shop.name,
      timezone: shop.timezone,
      address: shop.address ?? null,
      phone: shop.phone ?? null,
      accent: shop.accent ?? null,
      cancelCutoffMin: shop.cancel_cutoff_min,
      pay: { inShop: inShopAllowed(shop, deps.now()), card: cardEnabled(shop), manual: manualHandles(shop) },
    },
    services: services.map((s) => {
      // Per bookable barber who offers this service, at THAT barber's own price (what createAppointment checks).
      const offering = members.filter((m) => offers(cat, s.id, m.id));
      const required = offering.filter((m) => cardRequired(shop, s, priceFor(cat, s, m.id), deps.now())).map((m) => m.id);
      const uniform = offering.every((m) => priceFor(cat, s, m.id) === s.price_cents);
      return {
      id: s.id,
      name: s.name,
      priceCents: s.price_cents,
      durationMin: s.duration_min,
      description: s.description ?? null,
      photoUrl: s.photo_url ?? null,
      depositCents: effectiveDeposit(shop, s, s.price_cents),
      // Card is the only way to book this service, whichever barber is picked: EVERY barber offering it is card-required
      // at their own price (the shop's require_card switch). Additive: pay.inShop is unchanged.
      cardOnly: offering.length > 0 && required.length === offering.length,
      // Only some barbers are card-required (their own prices differ): which ones, so the page can decide once one is chosen. Omitted when none.
      ...(required.length > 0 && required.length < offering.length ? { cardOnlyMemberIds: required } : {}),
      // No barber overrides this service's price, so the base price (and a balance computed from it) is what every booking pays.
      uniformPrice: uniform,
      };
    }),
    members: members.map((m) => {
      const ids = services.filter((s) => offers(cat, s.id, m.id)).map((s) => s.id);
      return {
        id: m.id,
        name: m.display_name,
        photoUrl: m.photo_url ?? null,
        bio: m.bio ?? null,
        serviceIds: ids.length === services.length ? null : ids,
      };
    }),
    ...site,
  });
}

// ---------------------------------------------------------------------------
// Shared resolution for days / slots / appointments
// ---------------------------------------------------------------------------
type Resolved =
  | { ok: true; shop: ShopRow; cat: Catalog; service: Catalog['services'][number]; members: MemberRow[] }
  | { ok: false; result: FlowResult };

async function resolve(deps: FlowDeps, slug: unknown, serviceId: unknown, memberId: unknown): Promise<Resolved> {
  if (!isSlugParam(slug)) return { ok: false, result: invalid('slug') };
  const shop = await deps.repo.shopBySlug(slug);
  if (!shop) return { ok: false, result: notFound() };
  if (!(await bookingsOpen(deps.repo, shop))) return { ok: false, result: paused() };
  const cat = await loadCatalog(deps.repo, shop);
  const service = bookableService(cat, serviceId);
  if (!service) return { ok: false, result: invalid('serviceId') };
  const members = candidateMembers(cat, service, memberId);
  if (!members) return { ok: false, result: invalid('memberId') };
  return { ok: true, shop, cat, service, members };
}

/**
 * H154 (BOOK_RESCHEDULE_OWN_SLOT=1): the booking a reschedule screen is moving (its manage token), so the days and times
 * it shows ignore it, as the reschedule itself does (postManage passes appt.id). Only a live booking of this shop;
 * anything else (switch off, no or bad token, another shop, cancelled or finished) is undefined: the public answer.
 */
async function ownBookingId(deps: FlowDeps, shop: ShopRow, token: unknown): Promise<string | undefined> {
  if (!rescheduleOwnSlotOn() || !isToken(token)) return undefined;
  const appt = await deps.repo.appointmentByToken(token);
  return appt && appt.shop_id === shop.id && appt.status === 'booked' ? appt.id : undefined;
}

/**
 * The barbers a reschedule of `appt` may use (`wanted`: a barber id or 'any'): those offering the booking's service while
 * it is active, bookable or not; once the service is removed the booking keeps its snapshot and any active barber may take
 * it. Null = that barber cannot take it (left, or no longer offers the service). postManage's rule; H46 shares it.
 */
function rescheduleCandidates(cat: Catalog, appt: AppointmentRow, wanted: unknown): MemberRow[] | null {
  const service = appt.service_id ? cat.services.find((s) => s.id === appt.service_id && s.active) ?? null : null;
  if (service) return candidateMembers(cat, service, wanted);
  // Service since deleted: the booking keeps its snapshot; any active member may take it.
  const candidates = wanted === 'any' ? cat.members : cat.members.filter((m) => m.id === wanted);
  return candidates.length === 0 ? null : candidates;
}

type PickerResolved =
  | { ok: true; shop: ShopRow; members: MemberRow[]; durationMin: number; excludeId: string | undefined }
  | { ok: false; result: FlowResult };

/**
 * What days / slots list. H46 (BOOK_RESCHEDULE_OWN_SERVICE=1): with the manage token of a live booking of this shop, the
 * reschedule's own rule (rescheduleCandidates, the booking's length; the serviceId sent is not used), so every time
 * listed is one the reschedule accepts. Otherwise (switch off, no / bad / foreign / finished token) the public answer.
 */
async function resolvePicker(deps: FlowDeps, params: Params): Promise<PickerResolved> {
  if (rescheduleOwnServiceOn() && isToken(params.token) && isSlugParam(params.slug)) {
    const appt = await deps.repo.appointmentByToken(params.token);
    const shop = appt && appt.status === 'booked' ? await deps.repo.shopBySlug(params.slug) : null;
    if (appt && shop && shop.id === appt.shop_id) {
      if (!(await bookingsOpen(deps.repo, shop))) return { ok: false, result: paused() };
      const members = rescheduleCandidates(await loadCatalog(deps.repo, shop), appt, params.memberId);
      if (!members) return { ok: false, result: invalid('memberId') };
      return { ok: true, shop, members, durationMin: appt.duration_min, excludeId: rescheduleOwnSlotOn() ? appt.id : undefined };
    }
  }
  const r = await resolve(deps, params.slug, params.serviceId, params.memberId);
  if (r.ok === false) return r;
  return { ok: true, shop: r.shop, members: r.members, durationMin: r.service.duration_min, excludeId: await ownBookingId(deps, r.shop, params.token) };
}

// ---------------------------------------------------------------------------
// GET /api/book/days?slug=&serviceId=&memberId=&month=YYYY-MM[&token=]
// ---------------------------------------------------------------------------
export async function getDays(params: Params, deps: FlowDeps): Promise<FlowResult> {
  const month = typeof params.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : null;
  if (!month) return invalid('month');
  const r = await resolvePicker(deps, params);
  if (r.ok === false) return r.result;
  const { shop, members, durationMin } = r;
  const zone = shop.timezone;
  const nowMs = deps.now();
  const first = DateTime.fromISO(`${month}-01`, { zone: 'utc' });
  const daysInMonth = first.daysInMonth!;
  const today = DateTime.fromISO(DateTime.fromMillis(nowMs, { zone }).toISODate()!, { zone: 'utc' });
  const lastBookable = today.plus({ days: shop.lead_days });

  const days: Record<string, true> = {};
  const lo = first < today ? today : first;
  const hi = first.plus({ days: daysInMonth - 1 }) < lastBookable ? first.plus({ days: daysInMonth - 1 }) : lastBookable;
  if (lo <= hi && members.length > 0) {
    const [rangeStart] = localDayBounds(lo.toISODate()!, zone);
    const [, rangeEnd] = localDayBounds(hi.toISODate()!, zone);
    const scheds = await loadSchedules(deps.repo, members, rangeStart - DAY, rangeEnd + DAY, r.excludeId);
    for (let d = lo; d <= hi; d = d.plus({ days: 1 })) {
      const date = d.toISODate()!;
      if (daySlots(shop, durationMin, date, scheds, nowMs, publicRules(shop)).length > 0) days[date] = true;
    }
  }
  return ok({ days, timezone: zone });
}

// ---------------------------------------------------------------------------
// GET /api/book/slots?slug=&serviceId=&memberId=&date=YYYY-MM-DD[&token=]
// ---------------------------------------------------------------------------
export async function getSlots(params: Params, deps: FlowDeps): Promise<FlowResult> {
  const date = typeof params.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : null;
  if (!date || !DateTime.fromISO(date, { zone: 'utc' }).isValid) return invalid('date');
  const r = await resolvePicker(deps, params);
  if (r.ok === false) return r.result;
  const { shop, members, durationMin } = r;
  const [dayStart, dayEnd] = localDayBounds(date, shop.timezone);
  const scheds = await loadSchedules(deps.repo, members, dayStart - DAY, dayEnd + DAY, r.excludeId);
  const slots = daySlots(shop, durationMin, date, scheds, deps.now(), publicRules(shop));
  return ok({ slots });
}

// ---------------------------------------------------------------------------
// POST /api/book/appointments
// ---------------------------------------------------------------------------
type Pay = 'shop' | 'manual' | 'card';

export async function createAppointment(body: unknown, deps: FlowDeps): Promise<FlowResult> {
  if (!isObj(body)) return invalid('body');
  const { slug, serviceId, memberId, start, customer, note, pay, method, holdToken } = body;
  if (!isSlugParam(slug)) return invalid('slug');
  if (!(memberId === 'any' || typeof memberId === 'string')) return invalid('memberId');
  const startMs = parseInstant(start);
  if (startMs == null) return invalid('start');
  if (!isObj(customer)) return invalid('customer');
  const name = text(customer.name, 100);
  if (!name) return invalid('customer.name');
  const phoneKey = normalizePhone(customer.phone);
  if (!phoneKey) return invalid('customer.phone');
  const phone = (customer.phone as string).trim();
  const email = validEmail(customer.email);
  if (!email) return invalid('customer.email');
  const noteText = text(note, 500, true);
  if (noteText === undefined) return invalid('note');
  if (pay !== 'shop' && pay !== 'manual' && pay !== 'card') return invalid('pay');
  if (method != null && (pay !== 'manual' || !MANUAL_METHODS.includes(method as ManualMethod))) return invalid('method');

  const r = await resolve(deps, slug, serviceId, memberId);
  if (r.ok === false) return r.result;
  const { shop, cat, service } = r;
  const nowMs = deps.now();

  // Payment method must be one the shop offers.
  if (pay === 'shop' && !inShopAllowed(shop, nowMs)) return invalid('pay');
  if (pay === 'manual' && Object.keys(manualHandles(shop)).length === 0) return invalid('pay');
  if (pay === 'card' && !cardEnabled(shop)) return invalid('pay');
  // The manual rail is fixed at booking time (POST /sent must name the same one): the one
  // asked for, else the shop's only handle. With several handles and none named it stays
  // null, and "I've sent it" is refused for that booking.
  let manualMethod: ManualMethod | null = null;
  if (pay === 'manual') {
    const offered = Object.keys(manualHandles(shop)) as ManualMethod[];
    if (method != null && !offered.includes(method as ManualMethod)) return invalid('method');
    manualMethod = (method as ManualMethod | undefined) ?? (offered.length === 1 ? offered[0] : null);
  }

  // Duplicate: the same customer (normalized phone) at the same start anywhere in the shop.
  const sameStart = await deps.repo.appointmentsStartingAt(shop.id, iso(startMs));
  const mine = sameStart.filter((a) => a.status !== 'cancelled' && normalizePhone(a.customer_phone) === phoneKey);
  // H152 (BOOK_RETRY_OWN_HOLD=1): the customer's own unpaid card holds at this start. Nothing is asked of Stripe and
  // nothing is written here: they are released further down, only once this booking can go ahead.
  let holds: AppointmentRow[] = [];
  let tooYoung: FlowResult | null = null; // round 3: answered only after the checks below that have no side effects
  if (mine.length > 0) {
    if (!retryOwnHoldOn()) return err(409, 'duplicate');
    const own = releasableHolds(mine, email, nowMs);
    if ('status' in own) return own;
    ({ holds, tooYoung } = own);
  }

  // Server-side slot rules (hours, breaks, time off, buffer, min notice, lead days) via the
  // slot engine in the shop's timezone; the DB exclusion constraint is the final guard.
  // H152: the holds to release do not count as busy (as after their release).
  const rules = publicRules(shop);
  const free = await membersFreeAt(deps.repo, shop, r.members, service.duration_min, startMs, nowMs, rules, holds.length > 0 ? holds.map((h) => h.id) : undefined);

  // Why this way to pay cannot be used with barber `m` (their own price decides), or null when it can.
  const payProblem = (m: MemberRow): FlowResult | null => {
    const price = priceFor(cat, service, m.id);
    // The shop requires card for this service (checked with THIS barber's price): pay in shop and manual are refused.
    if (pay !== 'card' && cardRequired(shop, service, price, nowMs)) return err(400, 'card-required', { field: 'pay' });
    if (pay === 'card') {
      const deposit = effectiveDeposit(shop, service, price);
      if ((deposit > 0 ? deposit : price ?? 0) < STRIPE_MIN_CENTS) return invalid('pay');
    }
    return null;
  };
  // H152 / H153: the booking can go ahead only with a free barber this way to pay fits.
  const fits = free.some((m) => !payProblem(m));
  if (holds.length > 0 && !fits) {
    // H152: nothing could replace the hold, so it stays (still payable): the answer it would get if it were not released.
    if (free.length === 0) return err(409, 'duplicate', { unpaid: true });
    return payProblem(free[0])!;
  }
  // H152 (round 3): a card retry of the same booking gets its hold's own open Checkout back instead of a new one.
  // Round 4: only with the hold's own manage token (holdToken). Name, phone, email and time are not secret, so a retry
  // without it never gets the hold's manage link or Checkout back; it goes the release way below (a new booking, own token).
  if (holds.length === 1 && pay === 'card' && deps.payments.openCheckoutUrl && sameToken(holdToken, holds[0].manage_token)) {
    const h = holds[0];
    const m = free.find((x) => x.id === h.member_id);
    const price = priceFor(cat, service, h.member_id);
    const same = !!m && !payProblem(m) && h.service_id === service.id && h.duration_min === service.duration_min
      && h.price_cents === price && h.customer_name === name && (h.note ?? null) === (noteText ?? null);
    if (same) {
      const back = await reopenOwnHold(deps, shop, h, m!.display_name, effectiveDeposit(shop, service, price));
      if (back) return back;
    }
  }
  // H152 (round 2/3): the hold is too young to release. Asked only now, so a retry the checks above refuse gets that
  // answer at once; the hourly limits below are asked after it, so this refusal counts no limit.
  if (tooYoung) return tooYoung;

  // H153 (BOOK_CUSTOMER_LIMITS=1): per phone and per email across shops, asked first so a refused customer never uses up
  // the shop's budget below. Counted only for a booking that can go ahead (a free barber takes this way to pay).
  if (fits && deps.limits?.customerBooking && customerLimitsOn() && !(await deps.limits.customerBooking(phoneKey, email.toLowerCase()))) {
    return customerRateLimited();
  }
  // Per-shop cap across all IPs (so rotating IPs can't flood one calendar), counted only for
  // requests that are about to insert. H153 round 4: a counter that says over is checked against the bookings made.
  if (free.length > 0 && deps.limits && !(await deps.limits.shopBooking(shop.id)) && !(await shopHasRoom(deps, shop, nowMs, fits))) {
    return shopRateLimited();
  }

  // H152: release the holds now, right before the insert (Stripe first, then the guarded cancel).
  if (holds.length > 0) {
    const dup = await releaseOwnHolds(deps, shop, holds);
    if (dup) return dup;
  }

  // A free barber the chosen pay method cannot be used with (their own price decides): skipped, so "any barber" tries the
  // next one. When no free barber fits, the reason is reported instead of "slot taken".
  let payRefused: FlowResult | null = null;
  let tookTurn = false; // a free barber was attempted (so a race loss is slot-taken, not a pay error)
  for (const m of free) {
    const price = priceFor(cat, service, m.id);
    const deposit = effectiveDeposit(shop, service, price);
    const refused = payProblem(m);
    if (refused) { payRefused ??= refused; continue; }
    const chargeCents = pay === 'card' ? (deposit > 0 ? deposit : price ?? 0) : 0;
    tookTurn = true;
    const row: NewAppointment = {
      shop_id: shop.id,
      member_id: m.id,
      service_id: service.id,
      start_at: iso(startMs),
      end_at: iso(startMs + service.duration_min * MIN),
      service_name: service.name,
      price_cents: price,
      duration_min: service.duration_min,
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      note: noteText,
      payment_status: pay === 'shop' ? 'none' : 'awaiting',
      payment_method: pay === 'shop' ? 'shop' : pay === 'card' ? 'card' : manualMethod,
      source: 'online',
    };
    const ins = await deps.repo.insertAppointment(row);
    if (ins.ok === false) continue; // 23P01: someone took this barber at this time; try the next free one
    let appt = ins.row;

    // A double-submitted form can race past the duplicate check above and land on two
    // barbers ("any"). After inserting, the EARLIEST-created copy wins (id breaks a tie) and
    // the later ones remove themselves (e2e M6). Ordering by id alone failed when the first
    // copy checked before the second existed and kept its 201, and the second, with a smaller
    // id, then saw it and stayed too: the customer held both barbers. By creation order, a copy
    // that checked before its twin existed is always the earlier one, so the twin yields.
    const twins = (await deps.repo.appointmentsStartingAt(shop.id, iso(startMs)))
      .filter((a) => a.id !== appt.id && a.status !== 'cancelled' && normalizePhone(a.customer_phone) === phoneKey);
    const createdMs = (a: { created_at?: string | null }) => {
      const t = Date.parse(a.created_at ?? '');
      return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
    };
    const earlier = (a: AppointmentRow) => createdMs(a) < createdMs(appt) || (createdMs(a) === createdMs(appt) && a.id < appt.id);
    if (twins.some(earlier)) {
      await dropHold(deps, appt);
      return err(409, 'duplicate');
    }

    let checkoutUrl: string | undefined;
    if (pay === 'card') {
      try {
        const co = await deps.payments.createCardCheckout(shop, appt, chargeCents);
        checkoutUrl = co.url;
        try {
          const upd = await deps.repo.updateAppointment(appt.id, { stripe_checkout_session_id: co.sessionId });
          if (upd.ok) appt = upd.row;
        } catch (e: any) {
          console.error(`[bookings] storing checkout session for ${appt.id} failed:`, e?.message || e);
        }
      } catch (e: any) {
        // No checkout = no hold: drop the row so the slot is free again.
        console.error(`[bookings] createCardCheckout failed for ${appt.id}:`, e?.message || e);
        try {
          await dropHold(deps, appt);
        } catch (e2: any) {
          console.error(`[bookings] dropping failed card hold ${appt.id} failed:`, e2?.message || e2);
        }
        // A shop that requires card has no other way to pay, so a stale "charges enabled" would lock it out: ask Stripe once
        // (read-only) and store the answer the way the webhook does. Only on this failure path, only for require_card shops.
        let cardOff = false;
        if (shop.require_card && deps.payments.refreshChargesEnabled) {
          try {
            cardOff = (await deps.payments.refreshChargesEnabled(shop)) === false;
          } catch (e3: any) {
            console.error(`[bookings] refreshing Stripe status for shop ${shop.id} failed:`, e3?.message || e3);
          }
        }
        // Cards still reported on (or Stripe silent) yet checkout cannot be made: open the shop's other pay options for a
        // short window so it is never unbookable. Not for failures a customer can cause (a customer_email Stripe rejects).
        let payOtherWay = false;
        if (shop.require_card && !cardOff && !customerCausedCheckoutFailure(e) && deps.repo.markCardCheckoutFailed) {
          try {
            await deps.repo.markCardCheckoutFailed(shop.id, iso(deps.now()));
            payOtherWay = true; // only hinted once the window is really open (a failed write keeps today's plain 502)
          } catch (e4: any) {
            console.error(`[bookings] recording the card checkout failure for shop ${shop.id} failed:`, e4?.message || e4);
          }
        }
        return err(502, 'payment-unavailable', cardOff ? { cardOff: true } : payOtherWay ? { payOtherWay: true } : {});
      }
    }

    // For an awaiting card hold S2's notify() is a no-op; the webhook confirms on payment.
    await safeNotify(deps, { kind: 'booking_created', appointmentId: appt.id });
    return booked(deps, shop, appt, m.display_name, deposit, checkoutUrl);
  }

  if (payRefused && !tookTurn) return payRefused;
  const alts = await alternatives(deps.repo, shop, r.members, service.duration_min, startMs, deps.now(), rules);
  return err(409, 'slot-taken', { alternatives: alts });
}

/**
 * The only customer-supplied value passed to Stripe is customer_email (checked by validEmail first). A 4xx from Stripe that names
 * the email is the customer's own input being rejected, so it must never open the card-bypass window. Everything else (5xx,
 * timeouts and network errors, auth/permission/rate-limit, other 4xx about the shop's account) is a failure of the Stripe call itself.
 */
export function customerCausedCheckoutFailure(e: any): boolean {
  const status = Number(e?.status);
  if (!(status >= 400 && status < 500)) return false;
  // Stripe names the offending request field in error.param (primary signal); the message check is a fallback.
  if (typeof e?.param === 'string' && e.param.startsWith('customer_email')) return true;
  return /e-?mail/i.test(`${e?.message ?? ''} ${e?.code ?? ''} ${e?.param ?? ''}`);
}

/** The sweep's guard: still a live card hold with nothing paid, so a payment that lands meanwhile is never overwritten. */
const LIVE_CARD_HOLD: AppointmentGuard = { status: 'booked', method: 'card', paymentStatusIn: ['awaiting'], paidCents: 0 };

/**
 * H152: a hold younger than this is never released. A second tap on "Pay online by card" while the browser is still on
 * its way to the first Checkout would otherwise close the Checkout the customer is about to land on.
 */
export const HOLD_RETRY_GRACE_MS = 30_000;

/**
 * H152 (BOOK_RETRY_OWN_HOLD=1), with no side effects. `rows`: this customer's (same phone) live rows at the start being
 * booked. When every one is their own unpaid card hold (same email too) with a Checkout session, returns them as
 * `holds`; else the 409 to answer: plain `duplicate` for a real booking, and `duplicate` with `unpaid: true` for an unpaid
 * card hold that cannot be released here. `tooYoung` is set when a hold is under HOLD_RETRY_GRACE_MS old: the 409
 * duplicate unpaid with `retryAfterSec` (whole seconds, at least 1, review round 2) that the caller answers only once its
 * own checks without side effects have passed (review round 3), so the page asks for a short wait only when waiting can
 * help. The hourly limits are asked after it (a limit is never counted for this answer).
 */
function releasableHolds(
  rows: AppointmentRow[],
  email: string,
  nowMs: number,
): { holds: AppointmentRow[]; tooYoung: FlowResult | null } | FlowResult {
  if (!rows.every((a) => a.status === 'booked' && isUnpaidCardHold(a))) return err(409, 'duplicate');
  const sameEmail = (a: AppointmentRow) => (a.customer_email ?? '').trim().toLowerCase() === email.toLowerCase();
  const fresh = (a: AppointmentRow) => nowMs - Date.parse(a.created_at ?? '') < HOLD_RETRY_GRACE_MS;
  if (!rows.every((a) => !!a.stripe_checkout_session_id && sameEmail(a))) return err(409, 'duplicate', { unpaid: true });
  const young = rows.filter(fresh);
  if (young.length > 0) {
    const waitMs = Math.max(...young.map((a) => Date.parse(a.created_at!) + HOLD_RETRY_GRACE_MS - nowMs));
    return { holds: rows, tooYoung: err(409, 'duplicate', { unpaid: true, retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)) }) };
  }
  return { holds: rows, tooYoung: null };
}

/** H152 round 4: `sent` (the request's holdToken) is this hold's manage token. Anything else (absent, not a token, another one) is false. */
function sameToken(sent: unknown, token: string | null | undefined): boolean {
  if (!isToken(sent) || !token) return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The 201 answer of a card or other booking (made now, or an own hold handed back by reopenOwnHold). */
function booked(deps: FlowDeps, shop: ShopRow, appt: AppointmentRow, memberDisplayName: string, depositCents: number, checkoutUrl?: string): FlowResult {
  return ok(
    {
      appointment: {
        id: appt.id,
        start: iso(Date.parse(appt.start_at)),
        end: iso(Date.parse(appt.end_at)),
        serviceName: appt.service_name,
        memberName: memberDisplayName,
        priceCents: appt.price_cents,
        depositCents,
        // On the shop's own site when it has the pages (lib/customerUrls.ts), else deps.baseUrl.
        manageUrl: manageUrl(customerOrigin(shop, deps.baseUrl), appt.manage_token),
      },
      ...(checkoutUrl ? { checkoutUrl } : {}),
    },
    201,
  );
}

/**
 * H152 review round 3 (BOOK_RETRY_OWN_HOLD=1): a card retry that is the same booking as the customer's one hold (same
 * service, length, price, name and note; its barber free for it), sent with that hold's manage token as holdToken (round 4:
 * the caller holds the manage link, which already controls the hold), gets that hold's own Checkout back while Stripe still
 * has it open (read-only, the same read as H155 'pay'). Nothing is released, no session is made, nothing is written, no
 * notice is sent and no hourly limit is counted, so a Checkout Stripe cannot make now never costs the customer a hold they
 * could still pay. Returns null to go on with the release (Stripe says the session expired); plain 409 `duplicate` when
 * Stripe says it was paid (its confirmation is on the way); 409 `duplicate` with `unpaid: true` when Stripe cannot say
 * (the hold stays).
 */
async function reopenOwnHold(deps: FlowDeps, shop: ShopRow, h: AppointmentRow, memberDisplayName: string, depositCents: number): Promise<FlowResult | null> {
  let link: CheckoutLink;
  try {
    link = await deps.payments.openCheckoutUrl!(shop, h.stripe_checkout_session_id!);
  } catch (e: any) {
    console.error(`[bookings] reading checkout for ${h.id} failed:`, e?.message || e);
    link = { state: 'unknown', url: null };
  }
  if (link.state === 'expired') return null;
  if (link.state === 'complete') return err(409, 'duplicate');
  if (link.state !== 'open' || !link.url) return err(409, 'duplicate', { unpaid: true });
  return booked(deps, shop, h, memberDisplayName, depositCents, link.url);
}

/**
 * H152 (BOOK_RETRY_OWN_HOLD=1): release the holds releasableHolds returned, once the new booking is known to go ahead.
 * Stripe is asked to close each session first; only a session that is closed now (or already) is released, with the
 * sweep's fields and guard, no notice and no refund (nothing was paid). Returns null when all were released, else the
 * 409 to answer: plain `duplicate` when Stripe says a session was paid (its confirmation is on the way) or the hold was
 * paid meanwhile, `duplicate` with `unpaid: true` when Stripe cannot say.
 */
async function releaseOwnHolds(deps: FlowDeps, shop: ShopRow, rows: AppointmentRow[]): Promise<FlowResult | null> {
  const plain = err(409, 'duplicate');
  const unpaid = err(409, 'duplicate', { unpaid: true });
  for (const h of rows) {
    const state = await closeHoldCheckout(deps, shop, h.stripe_checkout_session_id!);
    if (state === 'complete') return plain;
    if (state !== 'expired') return unpaid;
    const upd = await deps.repo.updateAppointment(
      h.id,
      { status: 'cancelled', cancelled_by: 'customer', cancelled_at: iso(deps.now()), payment_status: 'none' },
      LIVE_CARD_HOLD,
    );
    if (upd.ok === false) {
      // Changed meanwhile: released by the webhook or the sweep is fine; anything else (paid) stays a booking.
      const cur = await deps.repo.appointmentById(h.id);
      if (cur && cur.status !== 'cancelled') return plain;
    }
  }
  return null;
}

/**
 * H153 review round 4 (BOOK_CUSTOMER_LIMITS=1): the shop's counter counts every request that reached it in a clock hour,
 * refused ones too, so once over it shuts every real customer out until the next clock hour. When it says over, the shop
 * still has room while fewer than SHOP_BOOKING_LIMIT online bookings made in the last SHOP_WINDOW_MS still count
 * (repo countsTowardShopCap). Every booking made counts, cancelled or not, so a booker who cancels each booking with its
 * own manage link frees no room; in that count, only a booking the owner cancelled, a card hold let go with nothing paid,
 * and a try that made no booking do not count.
 * That count is read before the insert, so a room answer for a try that can insert (`fits`: a free barber takes this way
 * to pay) also takes one hit on the shop's overflow counter (limits.shopBookingOverflow, atomic, SHOP_OVERFLOW_LIMIT a
 * clock hour): a burst that all read the count at once is bounded by it. A try no free barber fits is refused further
 * down for its way to pay and never inserts, so it takes no overflow hit. The overflow counter is a hard ceiling: tries
 * that fit yet make no booking (the time taken meanwhile, a Checkout Stripe could not make) and a flood that starts again
 * after the owner's cleanup do use it up, and then real customers get the 429 until the next clock hour.
 * Switch off, no repo read or no overflow counter, a failed read, or the overflow counter over: no room (the counter's
 * 429). The overflow counter is asked only after the count says room.
 */
async function shopHasRoom(deps: FlowDeps, shop: ShopRow, nowMs: number, fits: boolean): Promise<boolean> {
  if (!customerLimitsOn() || !deps.repo.acceptedOnlineBookingsSince || !deps.limits?.shopBookingOverflow) return false;
  try {
    if ((await deps.repo.acceptedOnlineBookingsSince(shop.id, iso(nowMs - SHOP_WINDOW_MS))) >= SHOP_BOOKING_LIMIT) return false;
  } catch (e: any) {
    console.error(`[bookings] counting the last hour's bookings for shop ${shop.id} failed:`, e?.message || e);
    return false;
  }
  if (!fits) return true; // refused for its way to pay below; nothing is inserted
  return deps.limits.shopBookingOverflow(shop.id);
}

const shopRateLimited = (): FlowResult => ({
  ...err(429, 'rate-limited', { message: 'This shop is getting a lot of bookings right now. Please try again in a few minutes.' }),
  headers: { 'Retry-After': '300' },
});

const customerRateLimited = (): FlowResult => ({
  // Tries, not bookings: a try that then fails (a checkout Stripe could not make, a time taken meanwhile) still counts.
  ...err(429, 'rate-limited', { message: 'Too many booking tries in the last hour. Please try again later.' }),
  headers: { 'Retry-After': '3600' },
});

/**
 * Free the slot of a hold that never became a booking. Hard-deletes only a row that never
 * touched Stripe (no session, no payment intent, nothing paid); anything else is cancelled
 * instead, so a paid booking is never deleted.
 */
async function dropHold(deps: FlowDeps, appt: AppointmentRow): Promise<void> {
  if (await deps.repo.deleteUnpaidAppointment(appt.id)) return;
  await deps.repo.updateAppointment(
    appt.id,
    { status: 'cancelled', cancelled_by: 'customer', cancelled_at: iso(deps.now()) },
    'booked',
  );
}

// ---------------------------------------------------------------------------
// Manage (by token)
// ---------------------------------------------------------------------------
interface ManageCtx {
  appt: AppointmentRow;
  shop: ShopRow;
}

async function byToken(deps: FlowDeps, token: unknown): Promise<ManageCtx | FlowResult> {
  if (!isToken(token)) return notFound();
  const appt = await deps.repo.appointmentByToken(token);
  if (!appt) return notFound();
  const shop = await deps.repo.shopById(appt.shop_id);
  if (!shop) return notFound();
  return { appt, shop };
}
const isResult = (v: ManageCtx | FlowResult): v is FlowResult => 'status' in v;

/**
 * Customer cancel: allowed until the start (spec §10: before the cutoff = full refund,
 * after it = the barber keeps any deposit). An unpaid card hold can always be cancelled.
 * Allowed while bookings are paused (spec §14: existing manage links still allow cancel).
 */
function canCancel(appt: AppointmentRow, nowMs: number): boolean {
  if (appt.status !== 'booked') return false;
  if (isUnpaidCardHold(appt)) return true;
  return nowMs < Date.parse(appt.start_at);
}

/** Customer reschedule: until start - cancel cutoff, and only while bookings are open. */
function canReschedule(shop: ShopRow, appt: AppointmentRow, nowMs: number, open: boolean): boolean {
  if (!open || appt.status !== 'booked') return false;
  return nowMs <= Date.parse(appt.start_at) - Math.max(0, shop.cancel_cutoff_min ?? 0) * MIN;
}

export async function getManage(params: Params, deps: FlowDeps): Promise<FlowResult> {
  const c = await byToken(deps, params.token);
  if (isResult(c)) return c;
  const { appt, shop } = c;
  const nowMs = deps.now();
  const open = await bookingsOpen(deps.repo, shop);
  const name = await memberName(deps.repo, shop.id, appt.member_id);
  const timeAllows = canReschedule(shop, appt, nowMs, open);
  // H46 (BOOK_RESCHEDULE_OWN_SERVICE=1): the booking's barber can no longer take it (left, or no longer offers the
  // service), so the reschedule would refuse every time: no Reschedule, and the page says to call the shop.
  const unavailable = rescheduleOwnServiceOn() && timeAllows
    && !rescheduleCandidates(await loadCatalog(deps.repo, shop), appt, appt.member_id);
  return ok({
    appointment: manageView(appt, name, shop),
    canCancel: canCancel(appt, nowMs),
    canReschedule: timeAllows && !unavailable,
    refundCentsIfCancelled: appt.status === 'booked' ? refundIfCancelled(shop, appt, 'customer', nowMs) : 0,
    // H155 (BOOK_FINISH_PAYMENT=1, additive): the page may offer "Finish payment" (POST action 'pay'). Absent with the switch off.
    ...(finishPaymentOn() ? { canPay: canPay(appt) } : {}),
    // H46 (BOOK_RESCHEDULE_OWN_SERVICE=1, additive): true only when the time rule allows a reschedule but the barber cannot take it.
    ...(rescheduleOwnServiceOn() ? { rescheduleUnavailable: unavailable } : {}),
    // H53 (BOOK_CANCEL_ANSWER=1, additive): the cancel answer carries refundedCents, so the page may use it (and reads the
    // booking again as its cancel step opens). Absent with the switch off.
    ...(cancelAnswerOn() ? { cancelAnswer: true } : {}),
    ...siteField(shop),
  });
}

/** H155: a live unpaid card hold whose Checkout Session was made; only such a booking can go back to Checkout. */
const canPay = (appt: AppointmentRow) => appt.status === 'booked' && isUnpaidCardHold(appt) && !!appt.stripe_checkout_session_id;

/**
 * H155 (BOOK_FINISH_PAYMENT=1): POST { token, action: 'pay' } -> 200 { checkoutUrl } of the hold's own Checkout while Stripe
 * still has it open. Read-only: nothing is written and no new session is made. 409 not-awaiting-payment when the booking
 * is not an unpaid card hold (or Stripe says the session was paid: the webhook records it), 409 checkout-expired when the
 * session can no longer be paid, 502 payment-unavailable when Stripe does not answer.
 */
async function finishPayment(deps: FlowDeps, c: ManageCtx): Promise<FlowResult> {
  const { appt, shop } = c;
  if (!canPay(appt)) return err(409, 'not-awaiting-payment');
  const read = deps.payments.openCheckoutUrl;
  if (!read) return err(502, 'payment-unavailable');
  let link: Awaited<ReturnType<typeof read>>;
  try {
    link = await read(shop, appt.stripe_checkout_session_id!);
  } catch (e: any) {
    console.error(`[bookings] reading checkout for ${appt.id} failed:`, e?.message || e);
    return err(502, 'payment-unavailable');
  }
  if (link.state === 'open' && link.url) return ok({ checkoutUrl: link.url });
  if (link.state === 'complete') return err(409, 'not-awaiting-payment');
  if (link.state === 'expired') return err(409, 'checkout-expired');
  return err(502, 'payment-unavailable');
}

export async function postManage(body: unknown, deps: FlowDeps): Promise<FlowResult> {
  if (!isObj(body)) return invalid('body');
  const pay = body.action === 'pay' && finishPaymentOn();
  if (body.action !== 'cancel' && body.action !== 'reschedule' && !pay) return invalid('action');
  const c = await byToken(deps, body.token);
  if (isResult(c)) return c;
  if (pay) return finishPayment(deps, c);
  const { appt, shop } = c;
  const nowMs = deps.now();

  // H53 (BOOK_CANCEL_ANSWER=1, additive): refundedCents is what THIS cancel refunded (0 when nothing was: kept after the
  // cutoff, nothing paid, the refund failed, or it was already cancelled), so the page never announces a refund from its
  // earlier read. Absent with the switch off.
  if (body.action === 'cancel') {
    const refunded = (cents: number) => (cancelAnswerOn() ? { refundedCents: cents } : {});
    if (appt.status === 'cancelled') {
      return ok({ appointment: manageView(appt, await memberName(deps.repo, shop.id, appt.member_id), shop), ...refunded(0) });
    }
    if (!canCancel(appt, nowMs)) return err(403, 'too-late');
    const out = await cancelAppointment(deps, shop, appt, 'customer');
    if (out.alreadyFinal && out.appt.status !== 'cancelled') return err(403, 'too-late');
    return ok({ appointment: manageView(out.appt, await memberName(deps.repo, shop.id, out.appt.member_id), shop), ...refunded(out.refundedCents) });
  }

  // reschedule
  const startMs = parseInstant(body.start);
  if (startMs == null) return invalid('start');
  const open = await bookingsOpen(deps.repo, shop);
  if (!open) return paused();
  if (!canReschedule(shop, appt, nowMs, true)) return err(403, 'too-late');
  if (!validZone(shop.timezone)) return paused();

  const cat = await loadCatalog(deps.repo, shop);
  const candidates = rescheduleCandidates(cat, appt, body.memberId ?? appt.member_id);
  if (!candidates) return invalid('memberId');

  // The same customer (phone) may not move onto a start where they already have a booking.
  const phoneKey = normalizePhone(appt.customer_phone);
  if (phoneKey) {
    const sameStart = await deps.repo.appointmentsStartingAt(shop.id, iso(startMs));
    if (sameStart.some((a) => a.id !== appt.id && a.status !== 'cancelled' && normalizePhone(a.customer_phone) === phoneKey)) {
      return err(409, 'duplicate');
    }
  }

  const duration = appt.duration_min;
  const rules = publicRules(shop);
  const free = await membersFreeAt(deps.repo, shop, candidates, duration, startMs, nowMs, rules, appt.id);
  for (const m of free) {
    // H154 (BOOK_RESCHEDULE_OWN_SLOT=1): the reschedule screen now offers the booking's own time. The same barber at the
    // same start is no move: nothing is written (the reminder stays sent) and nobody is told.
    if (rescheduleOwnSlotOn() && m.id === appt.member_id && startMs === Date.parse(appt.start_at)) {
      return ok({ appointment: manageView(appt, m.display_name, shop) });
    }
    // Compare-and-set on the start the customer saw: a concurrent owner reschedule wins and
    // this one gets 409 instead of silently overwriting it.
    const upd = await deps.repo.updateAppointment(
      appt.id,
      { start_at: iso(startMs), end_at: iso(startMs + duration * MIN), member_id: m.id, reminder_sent_at: null },
      { status: 'booked', startAt: appt.start_at },
    );
    if (upd.ok === true) {
      await safeNotify(deps, { kind: 'booking_rescheduled', appointmentId: upd.row.id, by: 'customer' });
      return ok({ appointment: manageView(upd.row, m.display_name, shop) });
    }
    if (upd.ok === false && upd.reason === 'stale') {
      const cur = await deps.repo.appointmentById(appt.id);
      if (cur && cur.status === 'booked') return err(409, 'appointment-changed');
      return err(403, 'too-late');
    }
  }
  const alts = await alternatives(deps.repo, shop, candidates, duration, startMs, deps.now(), rules, appt.id);
  return err(409, 'slot-taken', { alternatives: alts });
}

// ---------------------------------------------------------------------------
// POST /api/book/sent  { token, method }
// ---------------------------------------------------------------------------
const SENT_PAYMENT_STATUSES: PaymentStatus[] = ['none', 'awaiting'];

export async function postSent(body: unknown, deps: FlowDeps): Promise<FlowResult> {
  if (!isObj(body)) return invalid('body');
  const method = body.method as ManualMethod;
  if (!MANUAL_METHODS.includes(method)) return invalid('method');
  const c = await byToken(deps, body.token);
  if (isResult(c)) return c;
  const { appt, shop } = c;
  // An existing booking: allowed after a downgrade or with bookings switched off (e2e P2: same
  // rule as a downgrade), refused only on a full lapse (Phase 4).
  if (!(await bookingsFollowUpOpen(deps.repo, shop))) return paused();
  if (!manualHandles(shop)[method]) return invalid('method');
  // Only an online booking on the manual rail chosen at booking time, still unpaid. Never
  // in-shop, card or walk-in bookings, and payment_method is never rewritten here.
  if (
    appt.status !== 'booked'
    || appt.source !== 'online'
    || appt.payment_method !== method
    || !SENT_PAYMENT_STATUSES.includes(appt.payment_status)
  ) {
    return err(409, 'not-awaiting-payment');
  }
  if (appt.customer_says_paid_at) return ok({}); // already told the barber; don't push again

  // Once-only (e2e M5): the write requires customer_says_paid_at to still be null, so of two
  // concurrent taps only one stamps it and pushes the barber; the other answers ok.
  const upd = await deps.repo.updateAppointment(
    appt.id,
    { customer_says_paid_at: iso(deps.now()) },
    { status: 'booked', method, paymentStatusIn: SENT_PAYMENT_STATUSES, saysPaidNull: true },
  );
  if (upd.ok === false) {
    const cur = await deps.repo.appointmentById(appt.id);
    const stillAwaiting = !!cur && cur.status === 'booked' && cur.payment_method === method && SENT_PAYMENT_STATUSES.includes(cur.payment_status);
    return stillAwaiting && cur!.customer_says_paid_at ? ok({}) : err(409, 'not-awaiting-payment');
  }
  // The amount the page asked the customer to send (W's manualAmountCents): the deposit when
  // the service has one above 0, else the (member) price. Computed like createAppointment's
  // depositCents; a removed service falls back to the price.
  const service = upd.row.service_id
    ? (await deps.repo.services(shop.id)).find((s) => s.id === upd.row.service_id) ?? null
    : null;
  const deposit = service ? effectiveDeposit(shop, service, upd.row.price_cents) : 0;
  const amountCents = deposit > 0 ? deposit : upd.row.price_cents ?? undefined;
  await safeNotify(deps, { kind: 'customer_says_paid', appointmentId: upd.row.id, method, amountCents });
  return ok({});
}

// ---------------------------------------------------------------------------
// GET /api/book/ics?t=<member ics_token>
// ---------------------------------------------------------------------------
export async function getIcs(params: Params, deps: FlowDeps): Promise<FlowResult> {
  if (!isToken(params.t)) return notFound();
  const member = await deps.repo.memberByIcsToken(params.t);
  if (!member) return notFound();
  const shop = await deps.repo.shopById(member.shop_id);
  if (!shop) return notFound();
  const nowMs = deps.now();
  const appts = await deps.repo.memberAppointments(member.id, iso(nowMs - 30 * DAY), iso(nowMs + 180 * DAY));
  return {
    status: 200,
    contentType: 'text/calendar; charset=utf-8',
    body: appointmentsToIcs(
      appts.map((a) => ({
        id: a.id,
        start: iso(Date.parse(a.start_at)),
        end: iso(Date.parse(a.end_at)),
        serviceName: a.service_name,
        customerName: a.customer_name,
        customerPhone: a.customer_phone,
        note: a.note,
        status: a.status,
      })),
      { calendarName: `${member.display_name} · ${shop.name}`, location: shop.address ?? null, now: new Date(nowMs) },
    ),
  };
}
