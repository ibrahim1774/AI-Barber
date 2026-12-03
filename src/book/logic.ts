import { DateTime } from 'luxon';
import type { Api } from './api';
import type { BookedAppointment, ManageAppointment, ManageResponse, ManualHandles, ManualMethod, Member, Service, Shop } from './types';

/* ---------- routing ---------- */

/** slug null: the barber's own site (/book); the slug comes from the site config (src/site/site.ts). */
export type Route =
  | { kind: 'book'; slug: string | null }
  | { kind: 'manage'; token: string }
  | { kind: 'none' };

export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'book') return { kind: 'none' };
  if (!parts[1]) return parts.length === 1 ? { kind: 'book', slug: null } : { kind: 'none' };
  if (parts[1] === 'manage') {
    return parts[2] ? { kind: 'manage', token: decodeURIComponent(parts[2]) } : { kind: 'none' };
  }
  return { kind: 'book', slug: decodeURIComponent(parts[1]) };
}

export function tokenFromManageUrl(url: string): string {
  const m = /\/book\/manage\/([^/?#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : '';
}

/**
 * H152 review round 4: the server gives a card hold back (its own open Checkout) only to a retry that sends the hold's
 * manage token as holdToken. This tab keeps the token of the hold it sent to Checkout, per shop and start, in
 * sessionStorage. Missing or failing storage only means no token is sent.
 */
type HoldStore = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const holdKey = (slug: string, start: string) => `pb-hold:${slug}:${start}`;

export function rememberHold(store: HoldStore | null, slug: string, start: string, manageUrl: string): void {
  const token = tokenFromManageUrl(manageUrl);
  if (!store || !token) return;
  try { store.setItem(holdKey(slug, start), token); } catch { /* private browsing: nothing kept */ }
}

export function recallHold(store: HoldStore | null, slug: string, start: string): string | undefined {
  if (!store) return undefined;
  try { return store.getItem(holdKey(slug, start)) || undefined; } catch { return undefined; }
}

type BookRequest = Parameters<Api['book']>[0];

/**
 * H152 review round 4 (round 1 of its review): the booking page's whole submit with the hold token, so it is tested. A card
 * booking sends the manage token of the hold this tab sent to Checkout at this shop and time (recallHold); no other way to
 * pay ever sends one. A card answer with a Checkout keeps the new hold's token for this tab (rememberHold) and returns
 * where to go; anything else returns the booking to show. An error from the api is thrown as it came, nothing kept.
 */
export async function bookWithHold(
  api: Pick<Api, 'book'>,
  store: HoldStore | null,
  req: Omit<BookRequest, 'holdToken'>,
): Promise<{ checkoutUrl: string } | { appointment: BookedAppointment }> {
  const holdToken = req.pay === 'card' ? recallHold(store, req.slug, req.start) : undefined;
  const r = await api.book({ ...req, ...(holdToken ? { holdToken } : {}) });
  if (req.pay === 'card' && r.checkoutUrl) {
    rememberHold(store, req.slug, req.start, r.appointment.manageUrl);
    return { checkoutUrl: r.checkoutUrl };
  }
  return { appointment: r.appointment };
}

/* ---------- money ---------- */

export function formatMoney(cents: number | null | undefined): string {
  if (cents == null) return '';
  const d = cents / 100;
  return Number.isInteger(d) ? `$${d}` : `$${d.toFixed(2)}`;
}

export function amountDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** A deposit is part of a price: 0 with no price, never above it (a stale value after the price was lowered). */
export function safeDepositCents(priceCents: number | null, depositCents: number): number {
  if (priceCents == null || !(depositCents > 0)) return 0;
  return Math.min(depositCents, priceCents);
}

/** Amount a manual payment should cover: the deposit if there is one, else the full price. */
export function manualAmountCents(priceCents: number | null, depositCents: number): number | null {
  const dep = safeDepositCents(priceCents, depositCents);
  if (dep > 0) return dep;
  return priceCents;
}

/* ---------- time, always in the SHOP's timezone ---------- */

export function inZone(iso: string, tz: string): DateTime {
  return DateTime.fromISO(iso, { zone: 'utc' }).setZone(tz);
}
export function formatTime(iso: string, tz: string): string {
  return inZone(iso, tz).toFormat('h:mm a');
}
export function formatDay(iso: string, tz: string): string {
  return inZone(iso, tz).toFormat('EEE, MMM d');
}
export function formatDayLong(iso: string, tz: string): string {
  return inZone(iso, tz).toFormat('EEEE, MMMM d');
}
export function formatWhen(iso: string, tz: string): string {
  return `${formatDay(iso, tz)} at ${formatTime(iso, tz)}`;
}
export function tzAbbrev(iso: string, tz: string): string {
  return inZone(iso, tz).toFormat('ZZZZ');
}
export function dateKey(iso: string, tz: string): string {
  return inZone(iso, tz).toFormat('yyyy-MM-dd');
}
export function todayKey(tz: string, now: DateTime = DateTime.now()): string {
  return now.setZone(tz).toFormat('yyyy-MM-dd');
}
export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}
export function shiftMonth(month: string, delta: number): string {
  return DateTime.fromFormat(month + '-01', 'yyyy-MM-dd', { zone: 'utc' }).plus({ months: delta }).toFormat('yyyy-MM');
}
export function monthLabel(month: string): string {
  return DateTime.fromFormat(month + '-01', 'yyyy-MM-dd', { zone: 'utc' }).toFormat('MMMM yyyy');
}

export type DayCell = { date: string; day: number; enabled: boolean } | null;

/** Month grid, weeks start Sunday. Null cells are padding. A day is enabled only if the API listed it and it is not in the past. */
export function monthGrid(month: string, days: Record<string, boolean>, today: string): DayCell[] {
  const first = DateTime.fromFormat(month + '-01', 'yyyy-MM-dd', { zone: 'utc' });
  const lead = first.weekday % 7; // Sunday = 0
  const cells: DayCell[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= first.daysInMonth!; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    cells.push({ date, day: d, enabled: !!days[date] && date >= today });
  }
  return cells;
}

/* ---------- deep links for manual payment ---------- */

const clean = (h: string) => h.trim().replace(/^https?:\/\/(www\.)?/i, '');

export function cashAppLink(handle: string, cents: number | null): string {
  const tag = clean(handle).replace(/^cash\.app\//i, '').replace(/^\$/, '').split(/[/?#]/)[0];
  const base = `https://cash.app/$${encodeURIComponent(tag)}`;
  return cents && cents > 0 ? `${base}/${amountDecimal(cents)}` : base;
}

export function venmoLink(handle: string, cents: number | null, note = ''): string {
  const user = clean(handle).replace(/^(account\.)?venmo\.com\/(u\/)?/i, '').replace(/^@/, '').split(/[/?#]/)[0];
  const p = new URLSearchParams({ txn: 'pay' });
  if (cents && cents > 0) p.set('amount', amountDecimal(cents));
  if (note) p.set('note', note);
  return `https://venmo.com/${encodeURIComponent(user)}?${p.toString()}`;
}

export function paypalLink(handle: string, cents: number | null): string {
  const name = clean(handle).replace(/^paypal\.(me|com\/paypalme)\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
  const base = `https://paypal.me/${encodeURIComponent(name)}`;
  return cents && cents > 0 ? `${base}/${amountDecimal(cents)}USD` : base;
}

export const METHOD_LABEL: Record<ManualMethod, string> = {
  cashapp: 'Cash App',
  venmo: 'Venmo',
  zelle: 'Zelle',
  paypal: 'PayPal',
};

export function manualMethods(manual: ManualHandles): ManualMethod[] {
  return (['cashapp', 'venmo', 'zelle', 'paypal'] as ManualMethod[]).filter((m) => !!manual[m]?.trim());
}

/** Deep link for a method, or null where none exists (Zelle: copy the handle). */
export function manualLink(method: ManualMethod, handle: string, cents: number | null, note = ''): string | null {
  switch (method) {
    case 'cashapp': return cashAppLink(handle, cents);
    case 'venmo': return venmoLink(handle, cents, note);
    case 'paypal': return paypalLink(handle, cents);
    default: return null;
  }
}

/* ---------- accent colour ---------- */

export const DEFAULT_ACCENT = '#c9a24b';

export function safeAccent(accent: string | null | undefined): string {
  if (!accent) return DEFAULT_ACCENT;
  const a = accent.trim();
  if (/^#[0-9a-f]{6}$/i.test(a)) return a;
  if (/^#[0-9a-f]{3}$/i.test(a)) return '#' + a.slice(1).split('').map((c) => c + c).join('');
  return DEFAULT_ACCENT;
}

/** Black or white, whichever reads better on the accent. */
export function onAccent(hex: string): string {
  const n = parseInt(safeAccent(hex).slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.4 ? '#111111' : '#ffffff';
}

/* ---------- step state machine ---------- */

export type Step = 'service' | 'barber' | 'day' | 'time' | 'details' | 'payment' | 'confirmed';
export type StepCtx = {
  /** Barbers who can do the chosen service. */
  barberCount: number;
  /** Number of ways to pay at booking time (in shop, card, manual). */
  payOptionCount: number;
};

export function eligibleMembers(members: Member[], serviceId: string | null): Member[] {
  if (!serviceId) return members;
  return members.filter((m) => m.serviceIds == null || m.serviceIds.includes(serviceId));
}

const BARBER_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `?barber=<uuid>` from a team card on the barber's site (lib/render/honest.ts teamBookLink): the
 * member id when it is UUID-shaped AND is one of this shop's bookable members, else 'any'. Anything
 * else (a missing, repeated, malformed or foreign id) is ignored, never an error.
 */
export function barberFromSearch(search: string, members: Pick<Member, 'id'>[]): string {
  let all: string[];
  try { all = new URLSearchParams(search).getAll('barber'); } catch { return 'any'; }
  const id = all.length === 1 ? all[0] : '';
  if (!BARBER_UUID.test(id)) return 'any';
  const hit = members.find((m) => m.id.toLowerCase() === id.toLowerCase());
  return hit ? hit.id : 'any';
}

/** The preselected barber if they do the chosen service, else 'any'. */
export function preferredFor(preferred: string, members: Member[], serviceId: string | null): string {
  return preferred !== 'any' && eligibleMembers(members, serviceId).some((m) => m.id === preferred) ? preferred : 'any';
}

/** Shown on the details step when payOptions() leaves nothing for the chosen service. */
export const NO_WAY_TO_PAY = "This service can't be booked online right now. Please call the shop.";

/** Stripe's minimum card charge; the server refuses a card booking below it. */
export const CARD_MIN_CENTS = 50;

/** What a card booking for this service would charge: the deposit if there is one, else the price. */
export function cardChargeCents(service: Pick<Service, 'priceCents' | 'depositCents'>): number {
  return safeDepositCents(service.priceCents, service.depositCents) || service.priceCents || 0;
}

/**
 * Ways to pay for this shop (and, once picked, this service). A shop with nothing configured
 * still takes bookings, paid in shop (the server agrees: /api/book/shop reports inShop then).
 * Card is dropped for a service whose charge is under Stripe's 50¢ minimum (e.g. an "ask"
 * price with no deposit). That can leave nothing, for a card-only shop: the caller then asks
 * the customer to call the shop rather than offering a choice the server would refuse.
 */
export function payOptions(pay: Shop['pay'], service?: Pick<Service, 'priceCents' | 'depositCents' | 'cardOnly'> | null): PayKind[] {
  const out: PayKind[] = [];
  if (pay.inShop) out.push('shop');
  if (pay.card) out.push('card');
  if (manualMethods(pay.manual).length) out.push('manual');
  const base: PayKind[] = out.length ? out : ['shop'];
  if (service && cardChargeCents(service) < CARD_MIN_CENTS) return base.filter((o) => o !== 'card');
  // The shop requires card for this service: card is the only choice (pay in shop and the manual methods are hidden).
  if (service?.cardOnly && base.includes('card')) return ['card'];
  return base;
}
type PayKind = 'shop' | 'card' | 'manual';

export function nextStep(step: Step, ctx: StepCtx): Step {
  switch (step) {
    case 'service': return ctx.barberCount > 1 ? 'barber' : 'day';
    case 'barber': return 'day';
    case 'day': return 'time';
    case 'time': return 'details';
    case 'details': return ctx.payOptionCount > 1 ? 'payment' : 'confirmed';
    case 'payment': return 'confirmed';
    default: return 'confirmed';
  }
}

export function prevStep(step: Step, ctx: StepCtx): Step {
  switch (step) {
    case 'barber': return 'service';
    case 'day': return ctx.barberCount > 1 ? 'barber' : 'service';
    case 'time': return 'day';
    case 'details': return 'time';
    case 'payment': return 'details';
    default: return step;
  }
}

export const STEP_ORDER: Step[] = ['service', 'barber', 'day', 'time', 'details', 'payment'];

/** Progress as 1-based index among the steps this customer will actually see. */
export function progress(step: Step, ctx: StepCtx): { index: number; total: number } {
  const seen = STEP_ORDER.filter((s) => (s !== 'barber' || ctx.barberCount > 1) && (s !== 'payment' || ctx.payOptionCount > 1));
  const i = seen.indexOf(step);
  return { index: i < 0 ? seen.length : i + 1, total: seen.length };
}

/* ---------- calendar / directions ---------- */

const icsStamp = (iso: string) => DateTime.fromISO(iso, { zone: 'utc' }).toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export function buildIcs(a: { id: string; start: string; end: string; summary: string; location?: string | null; description?: string }): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Prime Barber//Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${a.id}@aibarber.org`,
    `DTSTAMP:${icsStamp(new Date().toISOString())}`,
    `DTSTART:${icsStamp(a.start)}`,
    `DTEND:${icsStamp(a.end)}`,
    `SUMMARY:${icsEscape(a.summary)}`,
  ];
  if (a.location) lines.push(`LOCATION:${icsEscape(a.location)}`);
  if (a.description) lines.push(`DESCRIPTION:${icsEscape(a.description)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function directionsUrl(address: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

export function telUrl(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/**
 * A deposit is only ever shown when card payments are on. The API already reports 0 while card is off
 * (lib/bookings/core.ts effectiveDeposit); `cardOn` makes the page agree even if it were ever not.
 */
export function shownDeposit(s: Pick<Service, 'priceCents' | 'depositCents'>, cardOn = true): number {
  return cardOn ? safeDepositCents(s.priceCents, s.depositCents) : 0;
}

export function serviceLabel(s: Service, cardOn = true): string {
  const dep = shownDeposit(s, cardOn);
  return [formatMoney(s.priceCents), `${s.durationMin} min`, dep ? `${formatMoney(dep)} deposit` : ''].filter(Boolean).join(' · ');
}

/**
 * Price (or "Price at shop" only when there is no price), the deposit due now and what is left for the shop, e.g.
 * "$45 · $22.50 deposit now · $22.50 at the shop". The "at the shop" part appears only when `uniformPrice` is true (no barber
 * overrides the price); otherwise the base price may not be what the chosen barber charges, so no balance is claimed.
 */
export function priceWithDeposit(s: Pick<Service, 'priceCents' | 'depositCents' | 'uniformPrice'>, cardOn = true): string {
  const dep = shownDeposit(s, cardOn);
  // The balance is only claimed when it is certain: no barber has their own price for this service.
  const left = dep > 0 && s.priceCents != null && s.uniformPrice === true ? s.priceCents - dep : 0;
  return [
    formatMoney(s.priceCents) || 'Price at shop',
    dep ? `${formatMoney(dep)} deposit now` : '',
    left > 0 ? `${formatMoney(left)} at the shop` : '',
  ].filter(Boolean).join(' · ');
}

/** The card row's second line: "$22.50 deposit now, secure checkout" / "Card or Apple Pay, secure checkout". */
export function cardRowDetail(s: Pick<Service, 'priceCents' | 'depositCents'>, cardOn = true): string {
  const dep = shownDeposit(s, cardOn);
  return `${dep > 0 ? `${formatMoney(dep)} deposit now` : 'Card or Apple Pay'}, secure checkout`;
}

/** Is this service card-only for the chosen barber? ('any' relies on `cardOnly`, i.e. every barber is card-required.) */
export function cardOnlyFor(s: Pick<Service, 'cardOnly' | 'cardOnlyMemberIds'>, memberId: string, forced = false): boolean {
  if (forced || s.cardOnly) return true;
  return memberId !== 'any' && !!s.cardOnlyMemberIds?.includes(memberId);
}

/** The key a server-forced card-only decision is remembered under: the service AND the chosen barber. */
export const forcedKey = (serviceId: string, memberId: string) => `${serviceId}:${memberId}`;

export const CARD_REQUIRED_NOTE = 'Booking this service needs card payment.';
export const CARD_REQUIRED_ERROR = 'This booking needs card payment. Please pay online by card.';
export const CARD_ONLY_UNAVAILABLE = "Card payments aren't available right now. Please try again in a few minutes or call the shop.";

export interface ManagePaymentInput {
  status: string;
  paymentStatus: string;
  priceCents: number | null;
  amountPaidCents: number;
  amountRefundedCents?: number;
}

/**
 * The rows under "Price" on the manage page, from the amounts stored on the booking (never the service's current price).
 * Mirrors paymentSummary in lib/bookings/money.ts (the page does not import lib/); both are held to one case table.
 */
export function paymentRows(i: ManagePaymentInput): [string, string][] {
  const paid = Math.max(0, i.amountPaidCents || 0);
  const refunded = Math.max(0, i.amountRefundedCents || 0);
  const price = i.priceCents == null ? null : Math.max(0, i.priceCents);
  const due = (net: number): [string, string][] => {
    const left = price == null ? 0 : price - net;
    return i.status === 'booked' && left > 0 ? [['Due at the shop', formatMoney(left)]] : [];
  };
  if (i.paymentStatus === 'deposit' && price != null && paid > 0) return [['Paid', `${formatMoney(paid)} deposit`], ...due(paid)];
  if (i.paymentStatus === 'refunded' && refunded > 0) return [['Refunded', formatMoney(refunded)]];
  if (i.paymentStatus === 'partially_refunded' && paid > 0 && refunded > 0) {
    return [['Paid', `${formatMoney(paid)} · ${formatMoney(refunded)} refunded`]]; // never a due row: a refund is not a balance
  }
  return paid > 0 ? [['Paid', formatMoney(paid)]] : [];
}

/** The line under "Cancel this booking?". A refund line only when money was taken: "No payment will be refunded." is for a captured payment the shop keeps. */
export function cancelNote(refundCents: number, amountPaidCents: number): string | null {
  if (refundCents > 0) return `You'll be refunded ${formatMoney(refundCents)}.`;
  return amountPaidCents > 0 ? 'No payment will be refunded.' : null;
}

/**
 * H53: the refund to announce once a cancel went through: the cancel answer's refundedCents (what that cancel refunded),
 * never the read made before it (the cutoff may have passed in between). An older server without the field: `earlierCents`.
 */
export function refundAfterCancel(answer: unknown, earlierCents: number): number {
  return hasCancelAnswer(answer) ? answer.refundedCents : earlierCents;
}

/** H53: the cancel answer carries refundedCents (BOOK_CANCEL_ANSWER on). Only then does the page use the answer at all. */
export function hasCancelAnswer(answer: unknown): answer is { refundedCents: number; appointment?: ManageAppointment } {
  const r = (answer as { refundedCents?: unknown } | null | undefined)?.refundedCents;
  return typeof r === 'number' && Number.isFinite(r) && r >= 0;
}

/** H53: read the booking again as the cancel step opens only when the server says its cancel answer is the new one. */
export const rereadOnCancelOpen = (data: Pick<ManageResponse, 'cancelAnswer'>): boolean => data.cancelAnswer === true;

/**
 * What a cancelled booking says about the customer's money: a refund still being processed (H156, refundPendingCents,
 * absent from an older server or with the switch off), refunded, or the server's kept sentence, or nothing. The kept rule lives on the server only.
 */
export function cancelledMoneyNote(i: { amountRefundedCents: number; keptNote: string | null | undefined; refundPendingCents?: number }): string | null {
  if ((i.refundPendingCents ?? 0) > 0) return `Your refund of ${formatMoney(i.refundPendingCents!)} is being processed.`;
  if (i.amountRefundedCents > 0) return `You were refunded ${formatMoney(i.amountRefundedCents)}.`;
  return i.keptNote || null;
}

/* ---------- card checkout return (?checkout=) ---------- */

export type CheckoutReturn = 'success' | 'cancelled' | null;
export function parseCheckout(search: string): CheckoutReturn {
  const v = new URLSearchParams(search).get('checkout');
  return v === 'success' || v === 'cancelled' ? v : null;
}
export const CHECKOUT_POLL_MS = 3000;
export const CHECKOUT_POLL_MAX_MS = 30000;
/** After checkout=success: confirmed once the webhook has moved paymentStatus off 'awaiting'. */
export function paymentConfirmed(paymentStatus: string): boolean {
  return paymentStatus !== 'awaiting';
}
export function shouldKeepPolling(paymentStatus: string, elapsedMs: number): boolean {
  return !paymentConfirmed(paymentStatus) && elapsedMs < CHECKOUT_POLL_MAX_MS;
}
/**
 * H46: the note under a live booking's buttons when it cannot be changed online. 'reschedule-unavailable' (the server's
 * rescheduleUnavailable, absent from an older server or with the switch off): its barber can no longer take a new time.
 * 'too-close': neither cancel nor reschedule is allowed any more.
 */
export function manageChangeNote(d: { canCancel: boolean; canReschedule: boolean; rescheduleUnavailable?: boolean }): 'reschedule-unavailable' | 'too-close' | null {
  if (d.rescheduleUnavailable === true) return 'reschedule-unavailable';
  return !d.canCancel && !d.canReschedule ? 'too-close' : null;
}

/** Ids for reschedule: prefer the API's, fall back to name matching when absent. */
export function resolveIds(
  a: { serviceId?: string | null; memberId?: string; serviceName: string; memberName: string },
  shop: { services: Service[]; members: Member[] },
): { serviceId: string; memberId: string } | null {
  const serviceId = a.serviceId || shop.services.find((s) => s.name === a.serviceName)?.id;
  if (!serviceId) return null;
  const memberId = a.memberId || shop.members.find((m) => m.name === a.memberName)?.id || 'any';
  return { serviceId, memberId };
}

/* ---------- friendly API error messages ---------- */

export type ErrLike = { status: number; code: string; field?: string; serverMessage?: string; body?: any };

export const RATE_LIMITED_FALLBACK = 'Too many bookings right now. Please try again in a few minutes.';
/** H152: the same start is held for this phone's unfinished card payment (no email was sent, so don't point at one). */
export const UNPAID_HOLD_DUPLICATE = "That time is held for a payment that wasn't finished. Pick another time, or try again in 30 minutes.";
/** H152 round 2: the hold is this customer's card payment from a few seconds ago; the server takes a retry after `sec`. */
export function unpaidHoldJustStarted(sec: number): string {
  const n = Math.max(1, Math.ceil(sec));
  return `You just started a card payment for that time. Please try again in ${n} second${n === 1 ? '' : 's'}.`;
}

/** Plain-words message for a failed booking create, or null when the caller has special handling (paused, slot-taken). */
export function bookingErrorMessage(e: ErrLike, opts: { cardOnly?: boolean } = {}): string {
  if (e.status === 429 || e.code === 'rate-limited') return e.serverMessage?.trim() || RATE_LIMITED_FALLBACK;
  if (e.status === 409 && e.code === 'duplicate') {
    const wait = e.body?.retryAfterSec;
    if (e.body?.unpaid === true && typeof wait === 'number' && Number.isFinite(wait) && wait > 0) return unpaidHoldJustStarted(wait);
    return e.body?.unpaid === true ? UNPAID_HOLD_DUPLICATE : 'You already have a booking at that time. Check your email for the manage link.';
  }
  if (e.status === 409) return 'Sorry, that time was just taken.';
  if (e.status === 400 && e.code === 'card-required') return CARD_REQUIRED_ERROR;
  if (e.status === 400 && e.field === 'method') return 'Please choose how you want to send payment.';
  if (e.status === 400) return `Please check your ${e.field || 'details'}.`;
  if (e.status === 404) return 'This shop is no longer available.';
  if (e.status === 423 || e.code === 'bookings-paused') return "This shop isn't taking online bookings right now.";
  // A card-only service has no other way to pay, so don't point at one.
  if (e.status === 502 && e.code === 'payment-unavailable') return opts.cardOnly ? CARD_ONLY_UNAVAILABLE : "Card payments aren't available right now. Please choose another way to pay.";
  return 'Something went wrong. Please try again.';
}

/** Plain-words message for a failed reschedule. */
export function rescheduleErrorMessage(e: ErrLike): string {
  if (e.status === 409 && e.code === 'duplicate') return 'You already have a booking at that time.';
  if (e.status === 409 && e.code === 'appointment-changed') return 'This booking was just changed. Reload to see the latest.';
  if (e.status === 409) return 'Sorry, that time was just taken.';
  if (e.status === 403) return "It's too late to reschedule online. Please call the shop.";
  if (e.status === 423) return 'Bookings are paused for now \u2014 call the shop.';
  if (e.status === 429) return 'Too many tries. Wait a minute and try again.';
  return 'Something went wrong. Please try again.';
}

/** H155: plain-words message for a failed "Finish payment". */
export function payErrorMessage(e: ErrLike | null): string {
  if (e && e.status === 409 && e.code === 'checkout-expired') return 'The time to pay ran out. Please book again.';
  if (e && e.status === 409) return 'This booking was just changed. Reload to see the latest.';
  if (e && e.status === 502) return "Card payments aren't available right now. Please try again in a few minutes.";
  return 'Something went wrong. Please try again.';
}

/**
 * H155: one tap on "Finish payment". Busy is cleared in every case, also once the page is sent to Checkout (as submit()
 * does): a browser that restores the page with its Back button keeps its state, and the button must not stay on
 * "Opening payment…". A second tap only reads the same Checkout again (action 'pay' writes nothing).
 */
export async function finishPaymentTap(io: {
  pay: () => Promise<{ checkoutUrl: string }>;
  go: (url: string) => void;
  setBusy: (busy: boolean) => void;
  failed: (e: unknown) => void;
}): Promise<void> {
  io.setBusy(true);
  try { io.go((await io.pay()).checkoutUrl); }
  catch (e) { io.failed(e); }
  finally { io.setBusy(false); }
}

/** Plain-words message for a failed "I've sent it". */
export function sentErrorMessage(e: ErrLike | null): string {
  if (e && e.status === 409 && e.code === 'not-awaiting-payment') return "This booking doesn't need a payment sent.";
  return "Couldn't record that. Try again.";
}
