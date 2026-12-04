// Shared pieces of the booking API flows: input validation, the bookings gate, schedule
// loading for the slot engine, response views and the one cancel routine every cancel path
// (customer, shop, time-off conflicts) goes through.
import { DateTime, IANAZone } from 'luxon';
import { freeSlotsAny, type AnySlot, type MemberSchedule } from './slots.js';
import { depositCents, dollars, keptCents, keptSentence, refundOnCancel } from './money.js';
import { refundKey, type Notify, type Payments } from './deps.js';
import { REFUND_5XX_EVENT, alreadyRefundedBeforeRetry, isStripe5xx, withRefundAttempt } from './payments.js';
import { entitlementActive } from '../ios/lapse.js';
import { gateRow } from '../webApp/entitlementGate.js';
import { holdQuietOn, refundOwedOn } from './switches.js';
import {
  MANUAL_METHODS,
  type AppointmentRow,
  type BookingRepo,
  type ManualHandles,
  type MemberRow,
  type ServiceMemberRow,
  type ServiceRow,
  type ShopRow,
} from './repo.js';

export interface FlowDeps {
  repo: BookingRepo;
  payments: Payments;
  notify: Notify;
  now(): number;
  /** Origin of the booking pages, e.g. 'https://www.aibarber.org'. */
  baseUrl: string;
  /** Cross-instance limits checked inside flows (absent = none, e.g. in most tests). */
  limits?: FlowLimits;
}

export interface FlowLimits {
  /** Count one online booking for the shop; false when over its hourly cap. Never throws. */
  shopBooking(shopId: string): Promise<boolean>;
  /** H153 (BOOK_CUSTOMER_LIMITS=1): count one online booking for this normalized phone and this email; false when either is over its hourly cap. Never throws. */
  customerBooking?(phoneKey: string, email: string): Promise<boolean>;
  /**
   * H153 (BOOK_CUSTOMER_LIMITS=1): count one booking the shop's last-hour count let through after shopBooking said over;
   * false when over its own hourly cap (an atomic bound on a burst that all read that count at once). Never throws.
   */
  shopBookingOverflow?(shopId: string): Promise<boolean>;
}

export interface FlowResult {
  status: number;
  body: unknown;
  /** For non-JSON responses (the .ics feed). */
  contentType?: string;
  headers?: Record<string, string>;
}

export const ok = (body: unknown, status = 200): FlowResult => ({ status, body });
export const err = (status: number, error: string, extra: Record<string, unknown> = {}): FlowResult => ({
  status,
  body: { error, ...extra },
});
export const invalid = (field: string) => err(400, 'invalid', { field });
export const paused = () => err(423, 'bookings-paused');
export const notFound = () => err(404, 'not-found');

const MIN = 60_000;
const DAY = 86_400_000;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;
const SLUG_LOOKUP_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
// An explicit offset is required: a bare local time would be read in the server's zone.
// Hours 00-23, minutes/seconds 00-59 (no T24:00 rolling into the next day).
const ISO_INSTANT_RE = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,9}))?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);
export const isToken = (v: unknown): v is string => typeof v === 'string' && TOKEN_RE.test(v);
export const isSlugParam = (v: unknown): v is string => typeof v === 'string' && v.length <= 63 && SLUG_LOOKUP_RE.test(v);

/**
 * Epoch ms of an ISO instant with an explicit offset, else null. Strict: a date that does
 * not exist (Feb 30, Nov 31) is rejected rather than rolled over. `wholeMinute` (owner start
 * fields) also rejects seconds or milliseconds off the minute.
 */
export function parseInstant(v: unknown, opts: { wholeMinute?: boolean } = {}): number | null {
  if (typeof v !== 'string') return null;
  const m = ISO_INSTANT_RE.exec(v);
  if (!m) return null;
  const dt = DateTime.fromISO(v, { setZone: true });
  if (!dt.isValid) return null;
  // Every field must read back unchanged in the input's own offset (no silent rollover).
  if (dt.year !== +m[1] || dt.month !== +m[2] || dt.day !== +m[3] || dt.hour !== +m[4] || dt.minute !== +m[5]) return null;
  if (opts.wholeMinute && (dt.second !== 0 || dt.millisecond !== 0 || (m[7] && /[1-9]/.test(m[7])))) return null;
  const ms = dt.toMillis();
  return Number.isFinite(ms) ? ms : null;
}

export const iso = (ms: number) => new Date(ms).toISOString();

// Line breaks and tabs become spaces; every other C0/C1 control character is dropped, so
// nothing control-y reaches S2's email, push or ICS text.
const LINE_BREAKS_RE = /[\t\n\v\f\r\u0085\u2028\u2029]+/g;
const CONTROL_RE = /[\u0000-\u001F\u007F-\u009F]/g;

export function stripControls(v: string): string {
  return v.replace(LINE_BREAKS_RE, ' ').replace(CONTROL_RE, '');
}

/**
 * Trimmed text of 1..max chars (or 0..max when optional), else undefined. Null/absent
 * optional -> null. Control characters are removed first (line breaks collapse to a space),
 * so a value made only of control characters counts as empty.
 */
export function text(v: unknown, max: number, optional = false): string | null | undefined {
  if (v == null || v === '') return optional ? null : undefined;
  if (typeof v !== 'string') return undefined;
  const t = stripControls(v).trim();
  if (!t) return optional ? null : undefined;
  return t.length <= max ? t : undefined;
}

/** Digits-only phone for comparison (a leading US/CA "1" on 11 digits dropped), or null if implausible. */
export function normalizePhone(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 40) return null;
  let d = v.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return d.length >= 7 && d.length <= 15 ? d : null;
}

export function validEmail(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length <= 254 && EMAIL_RE.test(t) ? t : null;
}

export function validZone(tz: unknown): tz is string {
  return typeof tz === 'string' && tz.length > 0 && IANAZone.isValidZone(tz);
}

export function manualHandles(shop: ShopRow): ManualHandles {
  const out: ManualHandles = {};
  const h = isObj(shop.manual_handles) ? shop.manual_handles : {};
  for (const k of MANUAL_METHODS) {
    const v = (h as Record<string, unknown>)[k];
    if (typeof v === 'string' && v.trim()) out[k] = v.trim();
  }
  return out;
}

export const cardEnabled = (shop: ShopRow) => !!shop.stripe_charges_enabled && !!shop.stripe_account_id;

/**
 * In-shop pay is allowed when the shop turned it on, or when it has no other way to pay that
 * is live (no Stripe charges, no manual handles), e.g. a card-only shop whose Stripe charges
 * were switched off. Used by both /api/book/shop (pay.inShop) and the booking create, so the
 * booking page and the server always agree.
 */
export const inShopAllowed = (shop: ShopRow, nowMs?: number) =>
  !!shop.pay_in_shop
  || (!cardEnabled(shop) && Object.keys(manualHandles(shop)).length === 0)
  // Inside the failed-checkout window pay in shop opens only when the shop has no other non-card way (the same rule as above);
  // with manual handles those reopen instead (cardRequired is false) and pay in shop stays as the owner set it.
  || (nowMs != null && cardCheckoutRecentlyFailed(shop, nowMs) && Object.keys(manualHandles(shop)).length === 0);

/** How long a failed card checkout (Stripe still reporting cards on) opens a require_card shop's other pay options. */
export const CARD_FAILURE_WINDOW_MS = 10 * 60_000;

/** A require_card shop whose card checkout failed within the window: its other ways to pay are open so it is never unbookable. */
export function cardCheckoutRecentlyFailed(shop: ShopRow, nowMs: number): boolean {
  if (!shop.require_card || !shop.card_checkout_failed_at) return false;
  const at = Date.parse(shop.card_checkout_failed_at);
  return Number.isFinite(at) && nowMs - at >= 0 && nowMs - at < CARD_FAILURE_WINDOW_MS;
}

// ---------------------------------------------------------------------------
// Bookings gate
// ---------------------------------------------------------------------------
/**
 * Public booking is open when bookings_enabled AND the linked iOS purchase exists, is not
 * revoked and not taken down, AND its plan includes bookings (Phase 4 tiers). A shop whose timezone is not a valid IANA zone is treated as
 * paused (logged) instead of letting the slot engine throw a 500.
 */
export async function bookingsOpen(repo: BookingRepo, shop: ShopRow): Promise<boolean> {
  return bookingsGate(repo, shop, 'bookings');
}

/**
 * A customer's follow-up on an EXISTING booking ("I've sent it"): the Phase 2 rule only. It
 * survives a downgrade to the Website plan, so a customer who already paid is never stuck;
 * only a full lapse (revoked, taken down, or an unswept purchase past expiry) refuses it.
 */
export async function bookingsFollowUpOpen(repo: BookingRepo, shop: ShopRow): Promise<boolean> {
  // e2e P2: not bookings_enabled. A customer who already booked (and may already have paid)
  // can still say "I've sent it" after the owner switches the page off, the same rule as a
  // downgrade; only a full lapse (revoked, taken down, past expiry) refuses it.
  return entitlementActive(await gateRow(repo, shop), 'hosting');
}

async function bookingsGate(repo: BookingRepo, shop: ShopRow, ent: 'bookings' | 'hosting'): Promise<boolean> {
  if (!shop.bookings_enabled) return false;
  if (!validZone(shop.timezone)) {
    console.error(`[bookings] shop ${shop.id} has an invalid timezone '${shop.timezone}'; treating as paused`);
    return false;
  }
  // Phase 4: and the plan includes `ent` (bookings: the Bookings or Store tier).
  return entitlementActive(await gateRow(repo, shop), ent);
}

/**
 * Owner writes that create or move bookings (walk-in, reschedule, time-off): the shop is linked
 * to a purchase that is not revoked or taken down and whose plan includes bookings. Ignores
 * bookings_enabled (an owner may fill the calendar before opening the page). Cancel and mark
 * are never gated, so existing bookings can always be finished or refunded.
 */
export async function ownerBookingsAllowed(repo: Pick<BookingRepo, 'purchase' | 'webEntitlementOf'>, shop: Pick<ShopRow, 'ios_otid' | 'owner_id'>): Promise<boolean> {
  return entitlementActive(await gateRow(repo, shop), 'bookings');
}

// ---------------------------------------------------------------------------
// Catalog + schedules
// ---------------------------------------------------------------------------
export interface Catalog {
  services: ServiceRow[];
  members: MemberRow[]; // active only, in sort order
  links: ServiceMemberRow[];
}

export async function loadCatalog(repo: BookingRepo, shop: ShopRow): Promise<Catalog> {
  const [services, members] = await Promise.all([repo.services(shop.id), repo.members(shop.id)]);
  const activeMembers = members.filter((m) => m.active && m.shop_id === shop.id);
  const shopServices = services.filter((s) => s.shop_id === shop.id);
  const links = await repo.serviceMembers(shopServices.map((s) => s.id));
  return { services: shopServices, members: activeMembers, links };
}

/**
 * Per member (matches the app's "Services they do" chips): a member with no ab_service_members
 * rows for an active service offers every service; otherwise only the services they have rows
 * for. Rows pointing at inactive (soft-deleted) services are ignored, so a barber restricted to
 * a service that is later removed falls back to "all" instead of vanishing from the page.
 */
export function offers(cat: Catalog, serviceId: string, memberId: string): boolean {
  const live = new Set(cat.services.filter((s) => s.active).map((s) => s.id));
  const mine = cat.links.filter((l) => l.member_id === memberId && live.has(l.service_id));
  return mine.length === 0 || mine.some((l) => l.service_id === serviceId);
}

/** A service of this shop that customers may book (active + bookable), else null. */
export function bookableService(cat: Catalog, serviceId: unknown): ServiceRow | null {
  if (!isUuid(serviceId)) return null;
  return cat.services.find((s) => s.id === serviceId && s.active && s.bookable) ?? null;
}

/** Active members of this shop offering the service: all of them ('any') or the one asked for. Null = invalid. */
export function candidateMembers(cat: Catalog, service: ServiceRow, memberId: unknown): MemberRow[] | null {
  const eligible = cat.members.filter((m) => offers(cat, service.id, m.id));
  if (memberId === 'any') return eligible;
  if (!isUuid(memberId)) return null;
  const m = eligible.find((x) => x.id === memberId);
  return m ? [m] : null;
}

export function priceFor(cat: Catalog, service: ServiceRow, memberId: string): number | null {
  const o = cat.links.find((l) => l.service_id === service.id && l.member_id === memberId)?.price_override_cents;
  return o != null ? o : service.price_cents;
}

/** The deposit as the service is configured, ignoring whether the shop can collect it. Use effectiveDeposit for anything a customer sees or pays. */
export const serviceDeposit = (service: ServiceRow, price: number | null) =>
  depositCents(price, service.deposit_type, service.deposit_value);

/**
 * Deposits are taken by card only. While card payments are off (Stripe not connected or charges
 * not enabled) the stored deposit is kept on the service (it resumes when card connects) but is
 * EXPLICITLY 0 for everything the public side does: the service list, the booking response and
 * the amount a manual payment should cover. Otherwise the page would show or imply a deposit
 * that is never collected, and the booking would be taken with no deposit and no notice.
 */
export const effectiveDeposit = (shop: ShopRow, service: ServiceRow, price: number | null) =>
  cardEnabled(shop) ? serviceDeposit(service, price) : 0;

/** Stripe's minimum card charge. */
export const STRIPE_MIN_CENTS = 50;

/**
 * Is this service card-only for the shop? Only when the shop turned on `require_card` (042), card payments are live, and the
 * card charge (the deposit, else the price) reaches Stripe's minimum. Unpriced services and anything under the minimum keep
 * today's options, and with cards off the setting does nothing, so a shop never becomes unbookable. For CARD_FAILURE_WINDOW_MS after a
 * card checkout failed (cards still reported on) it is also false, so the other options reopen. `price` is the price the
 * booking will use (a barber's own price when there is one).
 */
export function cardRequired(shop: ShopRow, service: ServiceRow, price: number | null, nowMs: number = Date.now()): boolean {
  if (!shop.require_card || !cardEnabled(shop)) return false;
  if (cardCheckoutRecentlyFailed(shop, nowMs)) return false;
  const dep = serviceDeposit(service, price);
  return (dep > 0 ? dep : price ?? 0) >= STRIPE_MIN_CENTS;
}

/**
 * Each member's availability, time off and busy times overlapping [fromMs, toMs). `excludeAppointmentId`: appointment(s)
 * that do not count as busy (one id, or a list for H152's release of a customer's own holds).
 */
export async function loadSchedules(
  repo: BookingRepo,
  members: MemberRow[],
  fromMs: number,
  toMs: number,
  excludeAppointmentId?: string | readonly string[],
): Promise<MemberSchedule[]> {
  const ids = members.map((m) => m.id);
  if (ids.length === 0) return [];
  const [avail, off, busy] = await Promise.all([
    repo.availability(ids),
    repo.timeOff(ids, iso(fromMs), iso(toMs)),
    repo.busy(ids, iso(fromMs), iso(toMs)),
  ]);
  const skip = new Set<string>(typeof excludeAppointmentId === 'string' ? [excludeAppointmentId] : excludeAppointmentId ?? []);
  return members.map((m) => ({
    id: m.id,
    availability: avail.filter((a) => a.member_id === m.id),
    timeOff: off.filter((t) => t.member_id === m.id).map((t) => ({ start: t.start_at, end: t.end_at })),
    busy: busy
      .filter((b) => b.member_id === m.id && !skip.has(b.id))
      .map((b) => ({ start: b.start_at, end: b.end_at })),
  }));
}

export interface Rules {
  minNoticeMin: number;
  leadDays: number | undefined;
}

export const publicRules = (shop: ShopRow): Rules => ({ minNoticeMin: shop.min_notice_min, leadDays: shop.lead_days });
/** Owner actions skip minimum notice and lead days (alternatives still look 60 days ahead). */
export const ownerRules: Rules = { minNoticeMin: 0, leadDays: undefined };

export function localDate(ms: number, zone: string): string {
  return DateTime.fromMillis(ms, { zone }).toISODate()!;
}

/** [start, end) instants of a shop-local calendar date. */
export function localDayBounds(date: string, zone: string): [number, number] {
  const d = DateTime.fromISO(date, { zone }).startOf('day');
  return [d.toMillis(), d.plus({ days: 1 }).toMillis()];
}

/** Free starts on one shop-local date across `scheds` (first member in order wins a shared start). */
export function daySlots(shop: ShopRow, durationMin: number, date: string, scheds: MemberSchedule[], nowMs: number, rules: Rules): AnySlot[] {
  if (scheds.length === 0) return [];
  return freeSlotsAny(
    {
      timezone: shop.timezone,
      date,
      durationMin,
      bufferMin: shop.buffer_min,
      stepMin: shop.slot_step_min,
      minNoticeMin: rules.minNoticeMin,
      leadDays: rules.leadDays,
      now: iso(nowMs),
    },
    scheds,
  );
}

/** Members (in candidate order) for whom `startMs` is a free slot under `rules`. */
export async function membersFreeAt(
  repo: BookingRepo,
  shop: ShopRow,
  members: MemberRow[],
  durationMin: number,
  startMs: number,
  nowMs: number,
  rules: Rules,
  excludeAppointmentId?: string | readonly string[],
): Promise<MemberRow[]> {
  const date = localDate(startMs, shop.timezone);
  const [dayStart, dayEnd] = localDayBounds(date, shop.timezone);
  const scheds = await loadSchedules(repo, members, dayStart - DAY, dayEnd + DAY, excludeAppointmentId);
  const free: MemberRow[] = [];
  for (const s of scheds) {
    const slots = daySlots(shop, durationMin, date, [s], nowMs, rules);
    if (slots.some((x) => Date.parse(x.start) === startMs)) free.push(members.find((m) => m.id === s.id)!);
  }
  return free;
}

const MAX_ALT_DAYS = 62;

/** The next `count` free starts strictly after `afterMs` (one batched schedule load). */
export async function alternatives(
  repo: BookingRepo,
  shop: ShopRow,
  members: MemberRow[],
  durationMin: number,
  afterMs: number,
  nowMs: number,
  rules: Rules,
  excludeAppointmentId?: string,
  count = 3,
): Promise<AnySlot[]> {
  if (members.length === 0) return [];
  const zone = shop.timezone;
  const from = Math.max(afterMs, nowMs);
  const firstDate = localDate(from, zone);
  const days = Math.min(MAX_ALT_DAYS, rules.leadDays != null ? rules.leadDays + 2 : MAX_ALT_DAYS);
  const lastDate = DateTime.fromISO(firstDate, { zone: 'utc' }).plus({ days }).toISODate()!;
  const [rangeStart] = localDayBounds(firstDate, zone);
  const [, rangeEnd] = localDayBounds(lastDate, zone);
  const scheds = await loadSchedules(repo, members, rangeStart - DAY, rangeEnd + DAY, excludeAppointmentId);
  const out: AnySlot[] = [];
  let d = DateTime.fromISO(firstDate, { zone: 'utc' });
  for (let i = 0; i <= days && out.length < count; i++, d = d.plus({ days: 1 })) {
    for (const s of daySlots(shop, durationMin, d.toISODate()!, scheds, nowMs, rules)) {
      if (Date.parse(s.start) > afterMs) out.push(s);
      if (out.length >= count) break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------
export const manageUrl = (baseUrl: string, token: string) =>
  `${baseUrl.replace(/\/+$/, '')}/book/manage/${encodeURIComponent(token)}`;

/** The "deposit kept" sentence for a cancelled booking, or null. Same rule the emails use. */
export function keptNoteFor(appt: AppointmentRow, shop: ShopRow): string | null {
  const kept = keptCents({
    cancelledBy: appt.cancelled_by, paymentMethod: appt.payment_method, paymentStatus: appt.payment_status,
    shopRescheduledAt: appt.shop_rescheduled_at, refundDueCents: appt.refund_due_cents,
    amountPaidCents: appt.amount_paid_cents, amountRefundedCents: appt.amount_refunded_cents,
    startAt: appt.start_at, cancelledAt: appt.cancelled_at, cutoffMin: shop.cancel_cutoff_min,
  });
  return kept > 0 ? keptSentence(kept, shop.cancel_cutoff_min, appt.payment_status, appt.price_cents, appt.amount_paid_cents) : null;
}

export function manageView(appt: AppointmentRow, memberName: string, shop: ShopRow) {
  return {
    id: appt.id,
    start: iso(Date.parse(appt.start_at)),
    end: iso(Date.parse(appt.end_at)),
    status: appt.status,
    serviceId: appt.service_id,
    serviceName: appt.service_name,
    memberId: appt.member_id,
    memberName,
    priceCents: appt.price_cents,
    amountPaidCents: appt.amount_paid_cents,
    amountRefundedCents: appt.amount_refunded_cents,
    paymentStatus: appt.payment_status,
    shop: { name: shop.name, slug: shop.slug, address: shop.address, phone: shop.phone, timezone: shop.timezone },
    /** Cancelled too late for a refund: the one sentence to show (see keptCents). Null = say nothing. */
    keptNote: keptNoteFor(appt, shop),
    // H156 (BOOK_REFUND_OWED=1, additive): a cancel refund still owed that the sweep is retrying (0 when none, stuck, or
    // without a payment intent the sweep could retry: the same test as the cancel email's).
    ...(refundOwedOn() ? { refundPendingCents: refundRetried(appt) ? appt.refund_due_cents - appt.amount_refunded_cents : 0 } : {}),
  };
}

/** A cancel refund still owed that the retry sweep has not given up on (the store's order rule, lib/store/core.ts). */
const refundPendingOf = (a: AppointmentRow) => a.refund_due_cents > a.amount_refunded_cents && a.refund_stuck_at == null;
/** H156: pending and the retry sweep can act on it (it skips a row with no payment intent): what a customer is told. */
const refundRetried = (a: AppointmentRow) => refundPendingOf(a) && !!a.stripe_payment_intent_id;

export function ownerView(appt: AppointmentRow, memberName: string) {
  return {
    id: appt.id,
    start: iso(Date.parse(appt.start_at)),
    end: iso(Date.parse(appt.end_at)),
    status: appt.status,
    serviceId: appt.service_id,
    serviceName: appt.service_name,
    memberId: appt.member_id,
    memberName,
    priceCents: appt.price_cents,
    amountPaidCents: appt.amount_paid_cents,
    amountRefundedCents: appt.amount_refunded_cents,
    paymentStatus: appt.payment_status,
    paymentMethod: appt.payment_method,
    source: appt.source,
    customer: { name: appt.customer_name, phone: appt.customer_phone, email: appt.customer_email },
    note: appt.note,
    cancelledBy: appt.cancelled_by,
    // H156 (BOOK_REFUND_OWED=1, additive), as store orders: the cancel refund is still being retried / the sweep gave up
    // on it after REFUND_GIVE_UP_HOURS (the barber must refund it by hand).
    ...(refundOwedOn() ? {
      refundPending: refundPendingOf(appt),
      refundStuck: appt.refund_stuck_at != null && appt.refund_due_cents > appt.amount_refunded_cents,
    } : {}),
  };
}

export async function memberName(repo: BookingRepo, shopId: string, memberId: string): Promise<string> {
  const m = (await repo.members(shopId)).find((x) => x.id === memberId);
  return m?.display_name ?? '';
}

// ---------------------------------------------------------------------------
// Money + cancel
// ---------------------------------------------------------------------------
/** A card booking whose Checkout has not been paid yet (a 30-minute hold). */
export const isUnpaidCardHold = (a: AppointmentRow) =>
  a.payment_method === 'card' && a.payment_status === 'awaiting' && a.amount_paid_cents === 0;

const refundable = (a: AppointmentRow) => Math.max(0, (a.amount_paid_cents ?? 0) - (a.amount_refunded_cents ?? 0));

/**
 * What a cancel by `by` at `nowMs` would refund automatically (card payments only, spec §10).
 * A booking the shop has moved (shop_rescheduled_at set) refunds as if the shop cancelled,
 * even when the customer cancels it; the row still records cancelled_by 'customer'.
 */
export function refundIfCancelled(shop: ShopRow, appt: AppointmentRow, by: 'customer' | 'shop', nowMs: number): number {
  if (appt.payment_method !== 'card') return 0; // manual rails / in shop: no automatic money movement
  const amount = refundable(appt);
  if (amount <= 0) return 0;
  const refundAs = appt.shop_rescheduled_at ? 'shop' : by;
  return refundOnCancel({ by: refundAs, cutoffMin: shop.cancel_cutoff_min, startAt: appt.start_at, now: iso(nowMs), amountPaidCents: amount });
}

export async function safeNotify(deps: FlowDeps, event: Parameters<Notify>[0]): Promise<void> {
  try {
    await deps.notify(event);
  } catch (e: any) {
    console.error('[bookings] notify failed:', e?.message || e);
  }
}

async function safeLog(deps: Pick<FlowDeps, 'repo'>, shopId: string, kind: string, payload: Record<string, unknown>) {
  try {
    await deps.repo.logEvent(shopId, kind, payload);
  } catch (e: any) {
    console.error('[bookings] logEvent failed:', e?.message || e);
  }
}

export interface CancelOutcome {
  appt: AppointmentRow;
  refundedCents: number;
  /** The appointment was no longer 'booked' (already cancelled / done): nothing was done. */
  alreadyFinal: boolean;
}

/**
 * The single cancel path. Claims the row first (update ... where status = 'booked'), so a
 * double tap or a race can never refund twice; then refunds per spec §10 (card only; the
 * shop always refunds everything still refundable, a customer only up to the cutoff);
 * then notifies. A refund failure is logged (ab_events 'refund_failed') for follow-up and
 * never un-cancels the booking.
 */
export async function cancelAppointment(
  deps: FlowDeps,
  shop: ShopRow,
  appt: AppointmentRow,
  by: 'customer' | 'shop',
): Promise<CancelOutcome> {
  const nowMs = deps.now();
  const claim = await deps.repo.updateAppointment(
    appt.id,
    { status: 'cancelled', cancelled_by: by, cancelled_at: iso(nowMs) },
    'booked',
  );
  if (claim.ok === false) {
    const cur = (await deps.repo.appointmentById(appt.id)) ?? appt;
    return { appt: cur, refundedCents: 0, alreadyFinal: true };
  }
  let row = claim.row;
  // H158 (BOOK_HOLD_QUIET=1): the cancel of an unpaid hold is told to nobody only when Stripe says its Checkout is closed
  // now, so no payment can land. A session that is complete (paid, webhook still on its way), unknown, or never stored
  // keeps every message, as with the switch off: that customer may have paid and will be refunded.
  let holdClosed = false;
  if (isUnpaidCardHold(row) && row.stripe_checkout_session_id) {
    if (holdQuietOn()) {
      holdClosed = (await closeHoldCheckout(deps, shop, row.stripe_checkout_session_id)) === 'expired';
    } else {
      // Nothing was paid: close the Checkout so it can't be paid now (S2's webhook still
      // refunds in full if a payment slips through, because the booking is cancelled).
      try {
        await deps.payments.expireCheckoutSession(shop, row.stripe_checkout_session_id);
      } catch (e: any) {
        console.error(`[bookings] expiring checkout for ${row.id} failed:`, e?.message || e);
      }
    }
  }
  // What the cancel owes, from the row the claim returned (never an earlier read). Recorded
  // as an absolute target total in refund_due_cents before Stripe is called, so a refund
  // that fails or times out is retried by retryPendingRefunds instead of being lost.
  const toRefund = refundIfCancelled(shop, row, by, nowMs);
  let refunded = 0;
  if (toRefund > 0) {
    const due = row.amount_refunded_cents + toRefund;
    try {
      const d = await deps.repo.updateAppointment(row.id, { refund_due_cents: due }, { status: 'cancelled' });
      if (d.ok) row = d.row;
    } catch (e: any) {
      console.error(`[bookings] recording refund due for ${row.id} failed:`, e?.message || e);
    }
    const r = await refundOwed(deps, shop, row, toRefund, { by }, true);
    refunded = r.refunded;
    row = r.row;
  }
  // H156 (BOOK_REFUND_OWED=1): the refund is still owed and the sweep will retry it (the due amount was recorded and there
  // is a payment intent): the cancel email says it is being processed instead of saying nothing about the money.
  const pending = toRefund > 0 && refundOwedOn() && refundRetried(row)
    ? row.refund_due_cents - row.amount_refunded_cents : 0;
  await safeNotify(deps, {
    kind: 'booking_cancelled', appointmentId: row.id, by, refundedCents: refunded,
    ...(holdClosed ? { holdClosed: true } : {}), ...(pending > 0 ? { refundPendingCents: pending } : {}),
  });
  return { appt: row, refundedCents: refunded, alreadyFinal: false };
}

/**
 * Refund `amount` of a cancelled booking under the one cancel key (refundKey.cancel(id)), so
 * a retry after a lost response returns the same Stripe refund instead of a second one. On
 * success writes amount_refunded_cents as an absolute total under the monotonic lte guard
 * (never an increment). On failure the row stays pending; 'refund_failed' goes to ab_events
 * only for the first attempt (`logEvent`), retries just log to the console.
 */
export async function refundOwed(
  deps: RefundSweepDeps,
  shop: ShopRow,
  row: AppointmentRow,
  amount: number,
  ctx: Record<string, unknown>,
  logEvent: boolean,
): Promise<{ refunded: number; row: AppointmentRow; failed: boolean }> {
  let refunded = 0;
  let failed = false;
  let baseKey = refundKey.cancel(row.id, amount, row.amount_refunded_cents);
  let attempt = deps.repo.refundAttempts ? await deps.repo.refundAttempts(baseKey).catch(() => 0) : 0;
  let send = amount;
  try {
    if (attempt > 0) {
      // A new key suffix could refund twice if the 5xx attempt actually refunded: count what
      // Stripe already refunded first, and send (under a key for it) only the rest.
      const pi = row.stripe_payment_intent_id;
      const done = await alreadyRefundedBeforeRetry(
        deps.payments.refundedOnStripe && pi ? () => deps.payments.refundedOnStripe!(shop, pi) : undefined, row.amount_refunded_cents, amount);
      if (done > 0) {
        console.warn(`[bookings] appointment ${row.id}: ${done} already refunded at Stripe (the failed attempt landed); not refunding it again`);
        refunded = done;
        send = amount - done;
        baseKey = refundKey.cancel(row.id, send, row.amount_refunded_cents + done);
        attempt = deps.repo.refundAttempts ? await deps.repo.refundAttempts(baseKey).catch(() => 0) : 0;
      }
    }
    if (send > 0) {
      const r = await deps.payments.refundAppointment(shop, { ...row, amount_refunded_cents: row.amount_refunded_cents + refunded }, send, { idempotencyKey: withRefundAttempt(baseKey, attempt) });
      refunded += Math.max(0, Math.min(send, Math.floor(Number(r?.refundedCents) || 0)));
    }
  } catch (e: any) {
    console.error(`[bookings] refund failed for appointment ${row.id} (left pending for retry):`, e?.message || e);
    if (isStripe5xx(e)) await safeLog(deps, shop.id, REFUND_5XX_EVENT, { key: baseKey, attempt, appointmentId: row.id });
    if (logEvent) await safeLog(deps, shop.id, 'refund_failed', { appointmentId: row.id, amountCents: amount, ...ctx, error: String(e?.message || e) });
    // Found already refunded at Stripe and the rest failed: book what is done; the rest stays owed.
    if (refunded <= 0) return { refunded: 0, row, failed: true };
    failed = true;
  }
  if (refunded > 0) {
    // S2's charge.refunded webhook writes Stripe's cumulative total under the same guard, so
    // whichever lands last can't double count or lower it.
    const total = row.amount_refunded_cents + refunded;
    try {
      const upd = await deps.repo.updateAppointment(row.id, {
        amount_refunded_cents: total,
        payment_status: total >= row.amount_paid_cents ? 'refunded' : 'partially_refunded',
      }, { refundedLte: total });
      row = upd.ok ? upd.row : (await deps.repo.appointmentById(row.id)) ?? row;
    } catch (e: any) {
      console.error(`[bookings] refund bookkeeping failed for appointment ${row.id}:`, e?.message || e);
    }
  }
  return { refunded, row, failed };
}

// ---------------------------------------------------------------------------
// Pending cancel refunds
// ---------------------------------------------------------------------------
export const REFUND_RETRY_AFTER_MIN = 2;
/** Inside Stripe's 24 h idempotency window, so a retry can never become a second refund. */
export const REFUND_GIVE_UP_HOURS = 23;
export const REFUND_RETRY_BATCH = 25;

export interface RefundSweepDeps {
  repo: BookingRepo;
  payments: Pick<Payments, 'refundAppointment'> & Partial<Pick<Payments, 'refundedOnStripe'>>;
  /** H156 (BOOK_REFUND_OWED=1): the operator alert when a refund is given up on (api/book/reminders passes alertOwner). */
  alert?: (subject: string, lines: string[]) => Promise<void>;
}

/**
 * Retry cancel refunds that are still owed: cancelled rows with refund_due_cents >
 * amount_refunded_cents, not stuck, with a payment intent, last touched more than 2 minutes
 * ago, at most 25 per run. Each retry uses the same refundKey.cancel(id) key and amount
 * (due - refunded) as the first attempt, so if that one actually went through at Stripe the
 * same refund comes back and nothing is refunded twice. Retries stop 23 hours after the cancel
 * (inside Stripe's 24 h idempotency window): the row gets refund_stuck_at and one ab_events
 * 'refund_stuck' row; refund_due_cents is never lowered, so the debt stays visible.
 * Exported for S2's reminders cron.
 */
export async function retryPendingRefunds(
  deps: RefundSweepDeps,
  nowMs: number = Date.now(),
  budget: SweepBudget = {},
): Promise<{ retried: number; refunded: number; failed: number; stuck: number }> {
  const out = { retried: 0, refunded: 0, failed: 0, stuck: 0 };
  const rows = await deps.repo.pendingRefunds(iso(nowMs - REFUND_RETRY_AFTER_MIN * MIN), REFUND_RETRY_BATCH);
  for (const row of rows) {
    if (pastDeadline(budget)) break; // out of time (e2e I4): the rest wait for the next run
    try {
      const owed = row.refund_due_cents - row.amount_refunded_cents;
      if (owed <= 0 || row.status !== 'cancelled') continue;
      const since = Date.parse(row.cancelled_at ?? row.updated_at ?? '');
      if (Number.isFinite(since) && nowMs - since >= REFUND_GIVE_UP_HOURS * 60 * MIN) {
        const marked = await deps.repo.updateAppointment(row.id, { refund_stuck_at: iso(nowMs) }, { status: 'cancelled', notStuck: true });
        if (marked.ok === false) continue; // another run marked it
        await safeLog(deps, row.shop_id, 'refund_stuck', {
          appointmentId: row.id, dueCents: row.refund_due_cents, refundedCents: row.amount_refunded_cents,
          owedCents: owed, paymentIntent: row.stripe_payment_intent_id, cancelledAt: row.cancelled_at,
        });
        console.error(`[bookings] refund for ${row.id} still owed ${REFUND_GIVE_UP_HOURS} h after the cancel; giving up (refund_stuck)`);
        // H156: once per row (only the run that marked it gets here); a failing alert never stops the sweep.
        if (refundOwedOn() && deps.alert) {
          await deps.alert('Prime Barber: booking refund stuck', [
            `appointment: ${row.id}`, `shop: ${row.shop_id}`, `owed: ${dollars(owed)}`, `payment intent: ${row.stripe_payment_intent_id ?? '(none)'}`,
            `cancelled at: ${row.cancelled_at ?? '(unknown)'}`, `Stripe refused this refund for ${REFUND_GIVE_UP_HOURS} hours. Refund it by hand in Stripe.`,
          ]).catch((e: any) => console.error(`[bookings] refund_stuck alert for ${row.id} failed:`, e?.message || e));
        }
        out.stuck++;
        continue;
      }
      const shop = await deps.repo.shopById(row.shop_id);
      if (!shop) continue;
      out.retried++;
      const r = await refundOwed(deps, shop, row, owed, { retry: true }, false);
      if (r.failed) {
        out.failed++;
        // Touch the row so the next run tries the others first (and waits 2 minutes for this one).
        await deps.repo.updateAppointment(row.id, { refund_due_cents: row.refund_due_cents }, { status: 'cancelled' });
      } else if (r.refunded > 0) out.refunded++;
    } catch (e: any) {
      console.error(`[bookings] retrying refund for ${row.id} failed:`, e?.message || e);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Orphaned card holds
// ---------------------------------------------------------------------------
/** A card hold older than this with nothing paid is expired (Checkout itself lasts 30 min). */
export const CARD_HOLD_EXPIRY_MIN = 35;
/** A hold whose Checkout is complete but whose payment was never recorded is alerted on after this. */
export const CARD_HOLD_PAID_ALERT_MIN = 60;
/**
 * Review fix round 1 (finding 7): a hold Stripe still can't tell us about this long after it was
 * created (Checkout Sessions expire within 24 h; e.g. the shop disconnected Stripe, or the
 * session is gone) is cancelled and logged, so the slot is freed instead of held forever.
 */
export const CARD_HOLD_GIVE_UP_MIN = 25 * 60;

/**
 * A shared wall-clock budget for the reminders cron's sweeps (e2e I4): a sweep stops starting
 * rows once `deadline` has passed, so a slow Stripe can't push the run past maxDuration before
 * the reminders start. Same shape as lib/store/core.ts SweepBudget.
 */
export interface SweepBudget { deadline?: number; clock?: () => number }
const pastDeadline = (b: SweepBudget) => b.deadline != null && (b.clock ?? Date.now)() >= b.deadline;

/** 'expired' | 'complete' | 'unknown', as lib/store/checkout.ts closeCheckoutSession answers. */
export type HoldCheckoutState = 'expired' | 'complete' | 'unknown';

export interface SweepDeps {
  repo: BookingRepo;
  payments: Pick<Payments, 'expireCheckoutSession'> & Partial<Pick<Payments, 'closeCheckoutSession'>>;
  now(): number;
}

/** Ask Stripe to close the hold's session; never throws. Without closeCheckoutSession (older fakes), a refused expire is 'unknown'. */
export async function closeHoldCheckout(deps: SweepDeps, shop: ShopRow, sessionId: string): Promise<HoldCheckoutState> {
  try {
    if (deps.payments.closeCheckoutSession) return await deps.payments.closeCheckoutSession(shop, sessionId);
    return (await deps.payments.expireCheckoutSession(shop, sessionId)) ? 'expired' : 'unknown';
  } catch (e: any) {
    console.error(`[bookings] closing checkout ${sessionId} failed:`, e?.message || e);
    return 'unknown';
  }
}

/**
 * Expire orphaned card holds: booked + card + awaiting + nothing paid, created more than
 * 35 minutes ago (e.g. the function died between the insert and Checkout, so no
 * checkout.session.expired webhook will ever come).
 *
 * Stripe is asked FIRST (e2e I7, mirroring the store's expireStaleOrderHolds): a customer who
 * paid on time while the completed webhook is still on its way must keep the slot. Only a
 * session Stripe says is expired (now, or already) is cancelled; 'complete' is left to the
 * webhook (alerted once after an hour); 'unknown' is left for the next run. A hold that never
 * got a session is cancelled. Same fields as S2's expireHold (cancelled_by 'customer',
 * payment_status 'none'), under a compare-and-set so a payment that lands mid-sweep is never
 * overwritten. Never refunds and never notifies (the customer was never confirmed). Skipped
 * holds are touched so the next run tries the others first. Stops at the shared budget (I4).
 */
export async function expireStaleCardHolds(
  deps: SweepDeps,
  limit = 200,
  budget: SweepBudget = {},
): Promise<{ expired: number; paid: number; unresolved: number }> {
  const nowMs = deps.now();
  const holds = await deps.repo.staleCardHolds(iso(nowMs - CARD_HOLD_EXPIRY_MIN * MIN), limit);
  const out = { expired: 0, paid: 0, unresolved: 0 };
  const guard = { status: 'booked', method: 'card', paymentStatusIn: ['awaiting'], paidCents: 0 } as const;
  for (const h of holds) {
    if (pastDeadline(budget)) break; // out of time: the rest wait for the next run
    try {
      if (h.stripe_checkout_session_id) {
        const shop = await deps.repo.shopById(h.shop_id);
        const state: HoldCheckoutState = shop ? await closeHoldCheckout(deps, shop, h.stripe_checkout_session_id) : 'unknown';
        if (state !== 'expired') {
          if (state === 'complete') {
            out.paid++;
            const alertAt = Date.parse(h.created_at ?? '') + CARD_HOLD_PAID_ALERT_MIN * MIN;
            if (nowMs >= alertAt && Date.parse(h.updated_at ?? '') < alertAt) {
              console.error(`[bookings] appointment ${h.id}: Checkout ${h.stripe_checkout_session_id} is complete but the payment was never recorded`);
              await safeLog(deps, h.shop_id, 'hold_paid_unrecorded', { appointmentId: h.id, sessionId: h.stripe_checkout_session_id });
            }
          } else if (nowMs - Date.parse(h.created_at ?? '') >= CARD_HOLD_GIVE_UP_MIN * MIN) {
            // Past any Checkout Session's life and Stripe still can't answer: free the slot.
            const upd = await deps.repo.updateAppointment(
              h.id,
              { status: 'cancelled', cancelled_by: 'customer', cancelled_at: iso(deps.now()), payment_status: 'none' },
              { ...guard, paymentStatusIn: [...guard.paymentStatusIn] },
            );
            if (upd.ok) {
              out.expired++;
              console.error(`[bookings] card hold ${h.id}: session state still unknown after ${CARD_HOLD_GIVE_UP_MIN / 60} h; cancelled to free the slot`);
              await safeLog(deps, h.shop_id, 'hold_given_up', { appointmentId: h.id, sessionId: h.stripe_checkout_session_id });
            }
            continue;
          } else {
            console.error(`[bookings] card hold ${h.id}: checkout session state unknown; left for the next sweep`);
            out.unresolved++;
          }
          // Rotate it behind the other holds (a miss means the webhook resolved it meanwhile).
          await deps.repo.updateAppointment(h.id, { stripe_checkout_session_id: h.stripe_checkout_session_id }, { ...guard, paymentStatusIn: [...guard.paymentStatusIn] });
          continue;
        }
      }
      const upd = await deps.repo.updateAppointment(
        h.id,
        { status: 'cancelled', cancelled_by: 'customer', cancelled_at: iso(deps.now()), payment_status: 'none' },
        { ...guard, paymentStatusIn: [...guard.paymentStatusIn] },
      );
      if (upd.ok === false) continue;
      out.expired++;
    } catch (e: any) {
      console.error(`[bookings] expiring card hold ${h.id} failed:`, e?.message || e);
    }
  }
  return out;
}

export { MIN, DAY };
