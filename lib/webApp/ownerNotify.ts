// Email notifications to shop owners (barbers) for booking and order events, next to the iOS owner push.
// Who gets them is isWebShop:
//  - GATE_ANY_SOURCE off: a web shop only (flag on, no iOS link AND a current-mode, entitled web_app_entitlements row).
//    iOS shops (ios_otid set) get Expo pushes only.
//  - GATE_ANY_SOURCE=1 (on in production): any shop whose account has a live plan from any source (Apple, card or Free), so a
//    shop paid through Apple gets these emails as well as the push. With OWNER_EMAIL_APPLE_PUSH_ONLY=1 (H94, default off) a shop
//    tied to a live App Store purchase gets the push only again; on a live Stripe key a Sandbox purchase does not count.
// A shop with no live plan (pre-web-app shops) never gets these emails. The button opens the web app (APP_ORIGIN/app).
// Everything here swallows its own errors: a mail problem must never fail or delay a booking/order
// flow. No password is ever included.
import { firstOf, esc, sendMail, replyToAddress, type Mail } from './emails.js';
import { APP_ORIGIN, webAppEntitlementsOn, sbRest } from './webAppServer.js';
import { isEntitledStatus, keyMode } from './stripeCore.js';
import { purchaseLive, type GateFields } from '../ios/lapse.js';

export type OwnerEvent =
  | { kind: 'booking_created' | 'booking_cancelled' | 'booking_rescheduled'; customerName: string | null; service: string; whenShort: string; whenLong: string; /** "Deposit paid $22.50 · $22.50 due" (booking_created) / the payment on a cancelled booking. Absent = no Payment row (as before). */ paid?: string; /** booking_cancelled only: ['Deposit kept', '$22.50'] or ['Refunded', '$10']. Absent = no row. */ settled?: [string, string] }
  | { kind: 'customer_says_paid'; customerName: string | null; service: string; whenShort: string; whenLong: string; method: string; amountCents: number | null }
  | { kind: 'order_created'; customerName: string | null; itemCount: number; totalCents: number; fulfilment: string; orderLabel: string; /** One-line shipping address (shipping orders, once known). */ shipTo?: string | null }
  | { kind: 'order_says_paid'; customerName: string | null; totalCents: number; method: string; orderLabel: string };

export interface OwnerContact { email: string | null; firstName: string | null }
export interface OwnerNotifyDeps {
  contact(ownerId: string): Promise<OwnerContact>;
  /** Resolves with the provider message id once the email was accepted; must throw otherwise. */
  send(to: string, mail: Mail): Promise<string | void>;
}

/** The Stripe mode the web app runs in (from STRIPE_WEBAPP_SECRET_KEY), or null when unset/unknown. */
const currentMode = () => keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);

export interface WebPlanRow { environment: string | null; status: string | null }

/**
 * Pure: does this owner hold a web plan in `mode`? Only rows of the current Stripe mode count, and only
 * entitled statuses (active, trialing, past_due: same set as the lapse sweeper and gateRow). canceled,
 * unpaid, incomplete, invalid_price ... do not.
 */
export function hasCurrentWebPlan(rows: WebPlanRow[], mode: 'live' | 'test' | null): boolean {
  if (!mode) return false;
  return rows.some((r) => r.environment === mode && isEntitledStatus(String(r.status ?? '')));
}

/** Live lookup of the owner's web plan (service role). Filters in code, not only in the query. Throws on a lookup error. */
export async function ownerHasWebPlan(ownerId: string, rest: typeof sbRest = sbRest): Promise<boolean> {
  const mode = currentMode();
  if (!mode) { console.warn('[web-app owner notify] plan lookup: Stripe mode unknown, treating as no plan', { kind: 'ownerHasWebPlan' }); return false; }
  const rows = await rest(`web_app_entitlements?user_id=eq.${encodeURIComponent(ownerId)}&environment=eq.${mode}&select=environment,status`);
  if (rows != null && !Array.isArray(rows)) throw new Error('web_app_entitlements lookup returned a non-array');
  if (hasCurrentWebPlan((rows ?? []) as WebPlanRow[], mode)) return true;
  // A free-group account has no entitlement row but is a web shop. A missing price-group table (404) reads as no group.
  try { return (await rest(`web_app_price_groups?user_id=eq.${encodeURIComponent(ownerId)}&select=price_group&limit=1`))?.[0]?.price_group === 'free'; }
  catch (e: any) { if (e?.status === 404) return false; throw e; }
}

export type WebPlanLookup = (ownerId: string) => Promise<boolean>;

/**
 * A web-app shop, for any behaviour change keyed on "web shop" (owner emails, Stripe return URL).
 * GATE_ANY_SOURCE off (isWebShopToday): no iOS link, WEB_APP_ENTITLEMENTS=1, a known Stripe mode, AND the owner has an
 * entitled web_app_entitlements row in that mode; an iOS-linked shop is decided before any lookup, so it never touches the database,
 * and no hasWebPlan lookup given => false.
 * GATE_ANY_SOURCE=1: the account has a live plan from any source (one lookup, for iOS-linked shops too). With
 * OWNER_EMAIL_APPLE_PUSH_ONLY=1 an iOS-linked shop first reads its tied ios_purchases row: live there means false (push only).
 * A lookup not given here uses the live one (anyLivePlan, linkedAppleLive).
 * Fails closed in both: a lookup error => false.
 */
export async function isWebShop(shop: { owner_id: string; ios_otid?: string | null }, hasWebPlan?: WebPlanLookup, anyLivePlan?: WebPlanLookup, linkedAppleLive?: LinkedAppleLookup): Promise<boolean> {
  // GATE_ANY_SOURCE (default off): the shop's owner emails follow the account's plan, whichever source pays it (Apple, Stripe or Free).
  // One boolean, so one email per event even for an account holding both a live Apple purchase and a card plan. Fails closed.
  if (process.env.GATE_ANY_SOURCE === '1') {
    // OWNER_EMAIL_APPLE_PUSH_ONLY (=== '1', default off; H94): a shop tied to a live App Store purchase is push only, as before
    // GATE_ANY_SOURCE. A lapsed tie falls through to the any-source rule. A failed lookup sends no email (fails closed, like the rest).
    if (process.env.OWNER_EMAIL_APPLE_PUSH_ONLY === '1' && shop.ios_otid) {
      try {
        if ((await (linkedAppleLive ?? liveLinkedAppleLive)(shop.ios_otid)) === true) {
          console.info('[web-app owner notify] shop tied to a live App Store purchase: push only, no owner email');
          return false;
        }
      } catch (e: any) {
        console.error('[web-app owner notify] tied App Store purchase lookup failed, no owner email:', e?.message || e);
        return false;
      }
    }
    try {
      return (await (anyLivePlan ?? liveAnyPlan)(shop.owner_id)) === true;
    } catch (e: any) {
      console.error('[web-app owner notify] account plan lookup failed, no owner email:', e?.message || e);
      return false;
    }
  }
  return isWebShopToday(shop, hasWebPlan);
}

/** The account has a live plan from any source: the lean check (lib/account/plan.ts hasLivePlan), never the full plan answer. */
const liveAnyPlan: WebPlanLookup = async (ownerId) => (await import('../account/plan.js')).hasLivePlan(ownerId);

/** Is the App Store purchase a shop is tied to live? Throws on a lookup error. */
export type LinkedAppleLookup = (otid: string) => Promise<boolean>;

/**
 * Pure: the tied purchase row is live (lib/ios/lapse.ts purchaseLive) and counts on this deployment: a Production purchase always,
 * a Sandbox one only on a test Stripe key (staging). On a live or unknown key a Sandbox row never changes the decision.
 */
export function linkedAppleRowLive(row: (GateFields & { environment?: string | null }) | null | undefined, mode: 'live' | 'test' | null, now: number): boolean {
  if (!row) return false;
  if (row.environment !== 'Production' && !(mode === 'test' && row.environment === 'Sandbox')) return false;
  return purchaseLive(row, now);
}

const liveLinkedAppleLive: LinkedAppleLookup = async (otid) => {
  const rows = await sbRest(`ios_purchases?original_transaction_id=eq.${encodeURIComponent(otid)}&select=product_id,revoked_at,taken_down_at,expires_at,site_slug,published_at,environment&limit=1`);
  if (rows != null && !Array.isArray(rows)) throw new Error('ios_purchases lookup returned a non-array');
  return linkedAppleRowLive((rows ?? [])[0] ?? null, currentMode(), Date.now());
};

/** Today's rule, unchanged. Also the fallback webReturnBaseOf uses for kinds neither and mixed when GATE_ANY_SOURCE is on. */
export async function isWebShopToday(shop: { owner_id: string; ios_otid?: string | null }, hasWebPlan?: WebPlanLookup): Promise<boolean> {
  if (shop.ios_otid) return false;
  // Every drop below is for a shop with no iOS link, i.e. one that would be a web shop if the gate passed. They used to be silent,
  // so a missing owner email left no trace at all (e2e 2026-11-02, "New booking" mail never arrived, no log line). Say why.
  const skip = (why: string) => { console.warn(`[web-app owner notify] not a web shop (${why}), owner ${shop.owner_id} gets no email`); return false; };
  if (!webAppEntitlementsOn()) return skip('WEB_APP_ENTITLEMENTS is off');
  if (!currentMode()) return skip('Stripe mode unknown');
  if (!hasWebPlan) return skip('no plan lookup');
  try {
    if ((await hasWebPlan(shop.owner_id)) === true) return true;
    return skip('no entitled web plan in this Stripe mode');
  } catch (e: any) {
    console.error('[web-app owner notify] web plan lookup failed, treating as not a web shop:', e?.message || e);
    return false;
  }
}

const liveKindOf = async (userId: string): Promise<string> => {
  const { defaultKindEnv } = await import('../account/plan.js');
  return (await import('../account/kind.js')).accountKind(userId, defaultKindEnv());
};

/**
 * The origin a Stripe Connect onboarding should return to: the web app for a web shop (isWebShop),
 * null (the iOS stripe-return page) for everyone else. Fails closed to null on any lookup error.
 * `shopOtidOf` returns the owner's ab_shops.ios_otid (null when unlinked or no shop) and throws on error.
 */
export async function webReturnBaseOf(
  userId: string,
  shopOtidOf: (userId: string) => Promise<string | null>,
  hasWebPlan: WebPlanLookup,
  kindOf?: (userId: string) => Promise<string>,
): Promise<string | null> {
  try {
    // GATE_ANY_SOURCE (default off): follow the account kind. A web account returns to the web page even with a stray lapsed Apple link;
    // an apple account goes to the iOS page; neither and mixed keep today's rule (a Free account that has not published, or an unlinked
    // mixed shop with a web plan, still return to the web page).
    if (process.env.GATE_ANY_SOURCE === '1') {
      const kind = await (kindOf ?? liveKindOf)(userId);
      if (kind === 'web') return APP_ORIGIN();
      if (kind === 'apple') return null;
    }
    if (!webAppEntitlementsOn()) return null;
    const ios_otid = await shopOtidOf(userId);
    return (await isWebShopToday({ owner_id: userId, ios_otid }, hasWebPlan)) ? APP_ORIGIN() : null;
  } catch (e: any) {
    console.error('[web-app owner notify] return-base lookup failed, using the iOS return page:', e?.message || e);
    return null;
  }
}

// Header-safe: collapse whitespace/control characters (a customer name must never inject a header line).
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
const cap = (s: string, n: number) => { const c = Array.from(s); return c.length > n ? `${c.slice(0, n - 1).join('').trimEnd()}…` : s; };
/** Customer's first name for subjects (short), or "A customer". */
const who = (n: string | null) => cap(firstOf(clean(n ?? '')) || 'A customer', 16);
/** "Tuesday, November 10 at 10:00 AM" -> "Tue Nov 10, 10:00 AM" for a subject; falls back to the short form. */
const subjectWhen = (long: string, short: string) => {
  const m = /^([A-Za-z]{3})[A-Za-z]*,\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2})\s+at\s+(.+)$/.exec(clean(long));
  return m ? `${m[1]} ${m[2]} ${m[3]}, ${m[4]}` : short;
};
const fullWho = (n: string | null) => clean(n ?? '') || 'A customer';
const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const METHODS: Record<string, string> = { cashapp: 'Cash App', venmo: 'Venmo', zelle: 'Zelle', paypal: 'PayPal' };
const methodLabel = (m: string) => METHODS[m] ?? clean(m);

/** Build the owner email for an event. Pure; `first` is the owner's first name when known. */
export function ownerEmailFor(e: OwnerEvent, first: string | null, origin = APP_ORIGIN()): Mail {
  const hi = first ? `Hi ${esc(first)}, ` : '';
  // One plain link to the app on the brand domain. No sign-in / magic / reset links: owners are already signed in or
  // use the normal login, and a notification that pushes a sign-in link reads as phishing to Gmail.
  const cta = { label: 'Open Prime Barber', href: `${origin}/app` };
  const name = fullWho(e.customerName);
  let subject: string; let headline: string; let lead: string; let leadText: string;
  let facts: Array<[string, string]> = [];
  switch (e.kind) {
    case 'booking_created':
      subject = `New booking: ${cap(fullWho(e.customerName), 40)}, ${subjectWhen(e.whenLong, e.whenShort)}`;
      headline = 'New booking';
      leadText = `${name} booked ${clean(e.service)}.`;
      facts = [['Who', name], ['What', clean(e.service)], ['When', e.whenLong]];
      if (e.paid) facts.push(['Payment', clean(e.paid)]);
      break;
    case 'booking_cancelled':
      subject = `Cancelled: ${who(e.customerName)}, ${e.whenShort}`;
      headline = 'Booking cancelled';
      leadText = `${name} cancelled their appointment.`;
      facts = [['Who', name], ['What', clean(e.service)], ['Was', e.whenLong]];
      if (e.paid) facts.push(['Payment', clean(e.paid)]);
      if (e.settled) facts.push(e.settled);
      break;
    case 'booking_rescheduled':
      subject = `Rescheduled: ${who(e.customerName)}, ${e.whenShort}`;
      headline = 'Booking moved';
      leadText = `${name} moved their appointment.`;
      facts = [['Who', name], ['What', clean(e.service)], ['Now', e.whenLong]];
      break;
    case 'customer_says_paid': {
      const amt = e.amountCents != null && e.amountCents > 0 ? ` ${money(e.amountCents)}` : '';
      subject = `${who(e.customerName)} says they paid (${methodLabel(e.method)})`;
      headline = 'Customer says they paid';
      leadText = `${name} says they paid${amt} by ${methodLabel(e.method)}. Check your ${methodLabel(e.method)} and mark it paid.`;
      facts = [['Who', name], ['What', clean(e.service)], ['When', e.whenLong]];
      break;
    }
    case 'order_created':
      subject = `Order ${clean(e.orderLabel)} from ${who(e.customerName)}`;
      headline = 'New store order';
      leadText = `${name} placed order ${clean(e.orderLabel)}.`;
      facts = [['Who', name], ['Total', money(e.totalCents)], ['Items', String(e.itemCount)], ['Type', clean(e.fulfilment)], ...(e.shipTo?.trim() ? [['Ship to', clean(e.shipTo)] as [string, string]] : [])];
      break;
    case 'order_says_paid':
      subject = `${who(e.customerName)} says they paid order ${clean(e.orderLabel)}`;
      headline = 'Customer says they paid';
      leadText = `${name} says they paid ${money(e.totalCents)} by ${methodLabel(e.method)} for order ${clean(e.orderLabel)}.`;
      facts = [['Who', name], ['Total', money(e.totalCents)]];
      break;
  }
  lead = `${hi}${esc(leadText)}`;
  return renderOwner({ subject, headline, lead, leadText, first, facts, cta });
}

/**
 * Plain, light owner notification: light background, dark text, one link, a text part that mirrors the HTML,
 * no hidden preheader, no password-reset link, a one-line reason for the email. Looks like a person's note, not a campaign.
 */
function renderOwner(l: { subject: string; headline: string; lead: string; leadText: string; first: string | null; facts: Array<[string, string]>; cta: { label: string; href: string } }): Mail {
  const rows = l.facts.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#555;font-size:14px;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;color:#111;font-size:14px">${esc(v)}</td></tr>`).join('');
  const html = `<!doctype html><html><body style="margin:0;padding:16px;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#111">
<p style="margin:0 0 12px;font-size:16px;font-weight:600">${esc(l.headline)}</p>
<p style="margin:0 0 12px;font-size:15px;line-height:22px">${l.lead}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${rows}</table>
<p style="margin:0 0 16px;font-size:15px"><a href="${esc(l.cta.href)}" style="color:#0b57d0">${esc(l.cta.label)}</a></p>
<p style="margin:0;font-size:12px;line-height:18px;color:#666">You are getting this because you own a shop on Prime Barber. Questions? Reply to this email.</p>
</body></html>`;
  const text = [l.headline, '', `${l.first ? `Hi ${l.first}, ` : ''}${l.leadText}`, '', ...l.facts.map(([k, v]) => `${k}: ${v}`), '', `${l.cta.label}: ${l.cta.href}`, '', 'You are getting this because you own a shop on Prime Barber. Questions? Reply to this email.'].join('\n');
  return { subject: l.subject, html, text, replyTo: replyToAddress() };
}

/** Owner's account email + first name from Supabase auth (service role), same source as dunning's contactFor. */
async function liveContact(ownerId: string): Promise<OwnerContact> {
  const r = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(ownerId)}`, {
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY as string, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
  });
  if (!r.ok) { console.warn('[web-app owner notify] owner contact lookup failed, no email sent', { status: r.status, kind: 'liveContact' }); return { email: null, firstName: null }; }
  const u: any = await r.json().catch(() => null);
  if (!u?.email) console.warn('[web-app owner notify] owner has no email address, no email sent', { kind: 'liveContact' });
  const m = u?.user_metadata ?? {};
  const name = m.first_name || m.given_name || m.full_name || m.name || null;
  const first = typeof name === 'string' ? firstOf(name) : '';
  return { email: u?.email ?? null, firstName: first || null };
}

export const liveOwnerNotifyDeps: OwnerNotifyDeps = { contact: liveContact, send: sendMail };

/** Email the shop owner about an event. Never throws; resolves 'sent' | 'skipped' | 'failed'. */
export async function sendOwnerEmail(ownerId: string, event: OwnerEvent, deps: OwnerNotifyDeps = liveOwnerNotifyDeps): Promise<'sent' | 'skipped' | 'failed'> {
  try {
    const { email, firstName } = await deps.contact(ownerId);
    if (!email) { console.warn('[web-app owner notify] skipped: no owner email', { kind: event?.kind }); return 'skipped'; }
    const id = await deps.send(email, ownerEmailFor(event, firstName));
    // "sent" only when the provider accepted the mail and gave back an id (so it can be looked up in the Resend dashboard).
    console.info('[web-app owner notify] sent', { kind: event?.kind, messageId: typeof id === 'string' ? id : undefined });
    return 'sent';
  } catch (e: any) {
    console.error('[web-app owner notify] failed:', event?.kind, e?.message || e);
    return 'failed';
  }
}

/**
 * Hook used by the booking/store notify paths: sends only for a web shop (isWebShop), else does nothing.
 * `hasWebPlan` must be passed (live deps pass ownerHasWebPlan); without it nothing is sent (fail closed).
 */
export async function maybeEmailOwner(
  shop: { owner_id: string; ios_otid?: string | null },
  event: OwnerEvent,
  send: (ownerId: string, e: OwnerEvent) => Promise<unknown>,
  hasWebPlan: WebPlanLookup | undefined,
  anyLivePlan?: WebPlanLookup,
  linkedAppleLive?: LinkedAppleLookup,
): Promise<void> {
  try {
    if (!(await isWebShop(shop, hasWebPlan, anyLivePlan, linkedAppleLive))) return;
    const outcome = await send(shop.owner_id, event);
    console.info('[web-app owner notify] handed off', { kind: event.kind, outcome: typeof outcome === 'string' ? outcome : 'n/a' });
  } catch (e: any) {
    console.error('[web-app owner notify] hook failed:', e?.message || e);
  }
}
