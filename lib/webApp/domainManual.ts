// MANUAL fulfilment of the web app's $39/year custom domain (Ibrahim buys and attaches by hand).
// The system never buys a domain for these: a paid, verified subscription parks in a row in the
// machine-inert state `awaiting_setup` (lib/ios/domainsRepo.ts, migration 030), Ibrahim gets ONE
// order email, and three signed links move the row: Mark live / Can't get this name / Mark ended.
//
//   claimManualDomain      the body of claimDomainSubscription for manual subscriptions (metadata fulfil=manual)
//   webStatusBody …        the public status of the two new states (+ the manual end)
//   sign/verifyDomainAction HMAC single-purpose links (GET shows the checks, POST acts)
//   domainActionView / runDomainAction   the link handlers (api/web-app/domain-action.ts)
//   sweepManualDomains     email retries, 24 h unsent alert, 48 h reminder, ended, renewal-due, order-void
//
// Money-path rules: a paid subscription never ends without a row or a refund; every write is a
// conditional UPDATE on the row's own state (so a replay finds the row moved); every mail is keyed
// on the row's alerts_sent marker (written only after a successful send) PLUS a Resend
// Idempotency-Key, so it goes out exactly once. No card data, no secret and no token is ever logged.
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  PayerFailure, alertOnce, projectFor, precheckDomain, ownDetached, refreshFromPayer, settleWebFailure, statusBody, statusWithProbe,
  PAYER_REFRESH_MS, WEB_REFUND_REASONS, type DomainFlowDeps, type DomainStatusBody,
} from '../ios/domainFlow.js';
import {
  ENDED_MAIL_SENT, KEPT_ENDED, OWNER_REMOVED, OWNER_REPUBLISHED, RECONNECT_CONFLICT, RECONNECT_MARKERS, RECONNECT_ON_PROJECT, RECONNECT_SEEN, RECONNECT_STUCK, RECONNECT_TRY, domainKeepOnOfflineOn,
  handSetUp, isKeptStripeRow, rowStillPaid,
  type DomainRow,
} from '../ios/domainsRepo.js';
import { withTimeout, TimeoutError } from '../ios/timeout.js';
import { OWN_ENDED_NOTE, endedRegistration, ownEndedName } from './domainFixes.js';
import {
  finishRefund, recordRefusedPaidSlot, refundedResult, stripePayerStatus, type WebDomainDeps, type WebResult,
} from '../webDomains.js';
import type { Mail } from './emails.js';
import {
  customerLiveEmail, customerOrderedEmail, customerRefundedEmail, endedEmail, keptEndedEmail, orderEmail, orderReminderEmail, orderVoidEmail,
  renewalDueEmail, type OrderFacts, type OrderLinks,
} from './domainEmails.js';

const DAY = 24 * 3600_000;
const HOUR = 3600_000;
export const LINK_TTL_MS = 30 * DAY;
export const ORDER_REMINDER_MS = 48 * HOUR;
export const UNSENT_ALERT_MS = 24 * HOUR;
export const RENEWAL_DUE_MS = 30 * DAY;
/** A republish is a full deploy (~120-150 s). The link handler runs under maxDuration 300: give up on it before the function is killed. */
export const REPUBLISH_TIMEOUT_MS = 200_000;
/** The row lease an in-flight Mark live / Can't holds, so the two never interleave (the function's 300 s budget). */
const ACTION_LEASE_MS = 290_000;
/** alerts_sent marker: this row was created by the manual claim (parked in awaiting_setup, never bought). */
export const MANUAL_ORIGIN = 'manual-origin';
const MARK_LIVE_TIMEOUT = 'mark-live-timeout:';
const STUCK_REFUND_ALERT_MS = 6 * HOUR;
const OWNER_REMOVED_REFUND_MAX_AGE_MS = 30 * DAY;

/**
 * A paid website domain order that was still waiting to be set up when its owner removed the site or deleted the account
 * (releaseDomainsForRemoval: detached, owner-removed, never linked or bought), recent enough that the web sweep still closes it: cancels and
 * refunds it, tells the orders inbox, and (DOMAIN_KEEP_ON_OFFLINE=1) then frees it (failed). Also read by the take-offline answer (H57).
 */
export function closedWaitingOrder(row: DomainRow, now: number): boolean {
  return row.source === 'stripe' && row.state === 'detached' && row.failure_reason === OWNER_REMOVED && !row.linked_at && !row.vercel_bought_at
    && !!row.alerts_sent?.[MANUAL_ORIGIN] && now - Date.parse(row.detached_at || row.updated_at || '') < OWNER_REMOVED_REFUND_MAX_AGE_MS;
}
const iso = (ms: number) => new Date(ms).toISOString();
const errMsg = (e: unknown) => String((e as any)?.code || (e as Error)?.message || e).slice(0, 200);

export interface ManualDeps {
  /** Send one email (Resend, WEB_APP_EMAIL_FROM). Throws when it was not accepted. `key` is the Resend Idempotency-Key. */
  sendMail(to: string, mail: Mail, key: string): Promise<void>;
  /** DOMAIN_ORDERS_EMAIL (default ibrahim3709@gmail.com). */
  ordersEmail: string;
  /** DOMAIN_ADMIN_LINK_SECRET; empty = no links anywhere (and the action endpoint answers 503). */
  linkSecret: string;
  /** Origin that serves /api/web-app/domain-action. */
  linkBase: string;
  /** The web app's origin (customer mails link to /app/domain). */
  appOrigin: string;
  /** The customer's email and the shop's name, best effort. */
  customerOf(slug: string): Promise<{ email: string | null; shopName: string | null }>;
  /** The site's current public address, best effort. */
  liveUrlOf(slug: string): Promise<string | null>;
  teamSlug?: string | null;
  /** Staging only (test Stripe key, off production): Mark live skips the Vercel / HTTPS checks and says so. */
  verifyStub: boolean;
  /** Stripe subscription, best effort (customer id, test mode for the order mail). */
  getSubscription?(id: string): Promise<any | null>;
  /** The canonical URL the live domain serves (display only on the result page). */
  fetchCanonical?(domain: string): Promise<string | null>;
  /**
   * Server-side fact: the slug is a web-app (primebarber.org web) site, i.e. it has a web_app_sites row. The system NEVER
   * buys a domain for these, whatever the Stripe subscription's metadata says. Throws on an outage (callers fail closed = manual).
   */
  isWebAppSite(slug: string): Promise<boolean>;
  /** The server's Stripe key mode (keyMode(STRIPE_SECRET_KEY)). Rows stamped for the other mode are never touched. Unset/null = no filtering. */
  stripeMode?: 'live' | 'test' | null;
  /** The public base the site would be published with right now (resolvePublicBase on its project). Mark live requires https://<domain>. Unset = unchecked. */
  resolveBase?(slug: string): Promise<string | null>;
  /**
   * DOMAIN_KEEP_ON_OFFLINE=1 (the reconnect of a hand-set-up domain): the web site is live again (published, not removed, not taken down).
   * Throws on a failed read. Unset = never reconnected automatically (fail closed).
   */
  siteLive?(slug: string): Promise<boolean>;
}

/** The row's stamped environment is the one this server's Stripe key can act on ('Production' = live key, 'Sandbox' = test key). */
export function envMatchesKey(row: Pick<DomainRow, 'environment'>, mode: 'live' | 'test' | null | undefined): boolean {
  if (!mode) return true;
  return mode === 'live' ? row.environment === 'Production' : row.environment === 'Sandbox';
}

/** What every manual-flow function needs. */
export interface ManualEnv {
  flow: DomainFlowDeps;
  manual: ManualDeps;
  cancelAndRefund(subscriptionId: string): Promise<void>;
  notifySupport?(subject: string, text: string): Promise<void>;
}

/** The subscription asks for manual fulfilment (set only by the web app's checkout and one-click). Unsigned on purpose: forging it can only make an order manual. */
export const isManualSub = (sub: any): boolean => sub?.metadata?.fulfil === 'manual';

/**
 * B1: fulfilment is decided by facts the server holds, never by what the client asked for. A subscription is
 * manual when it carries the marker OR its site is a web-app site. The lookup fails closed: an error counts as
 * manual (park it, never buy). Without the manual wiring an unmarked subscription stays on the legacy automatic
 * path (the legacy dashboard); every live wiring provides it.
 */
export async function fulfilManually(sub: any, slug: string, manual?: Pick<ManualDeps, 'isWebAppSite'>): Promise<boolean> {
  if (isManualSub(sub)) return true;
  if (!manual) return false;
  try {
    return await manual.isWebAppSite(slug);
  } catch (e) {
    console.error('[domains/manual] web-app site lookup failed (treated as manual, never bought):', errMsg(e));
    return true;
  }
}

// ─── public status ───

/** statusBody plus the manual states: awaiting-setup, a live manual domain, a manually ended one. */
/** `now`: the clock the paid period is judged by (DOMAIN_KEEP_ON_OFFLINE 'disconnected'); the wall clock unless a caller injects one. */
export function webStatusBody(row: DomainRow | null, now: number = Date.now()): DomainStatusBody {
  return withRenewalReason(row, webStatusBodyBase(row, now));
}

/** Renewal is off because the hosting plan ended (not the customer's choice): the client says so. Applied to every web status path. */
export function withRenewalReason<T extends DomainStatusBody>(row: DomainRow | null, b: T): T {
  if (row && !row.refunded_at && !row.auto_renew && row.alerts_sent?.['renewal-off-plan-ended'] && !row.alerts_sent?.['renewal-off-customer']) (b as any).renewalOffReason = 'plan-ended';
  return b;
}

function webStatusBodyBase(row: DomainRow | null, now: number): DomainStatusBody {
  if (!row) return statusBody(null);
  if (row.state === 'awaiting_setup') {
    return {
      domain: row.domain, state: 'awaiting-setup', paidUntil: row.paid_until ? iso(Date.parse(row.paid_until)) : null, autoRenew: row.auto_renew,
      ...(row.simulated ? { sandbox: true as const } : {}),
    };
  }
  if (row.state === 'manual_live') return statusBody({ ...row, state: 'live' }, now);
  if (row.state === 'transferred' && row.transferred_by === 'manual-ended') {
    return { domain: row.domain, state: 'expired', paidUntil: row.paid_until ? iso(Date.parse(row.paid_until)) : null, autoRenew: false, ...(row.simulated ? { sandbox: true as const } : {}) };
  }
  if (row.state === 'failed' && row.refunded_at) {
    // Refunded: nothing is paid, nothing renews, and a retry would be a free reclaim (refused server-side).
    return { ...statusBody(row, now), paidUntil: null, autoRenew: false, canRetry: false, refunded: true } as DomainStatusBody;
  }
  return statusBody(row, now);
}

/** webStatusBody with the DNS / TLS probe on a live manual domain. */
export async function webStatusWithProbe(row: DomainRow | null, flow: DomainFlowDeps): Promise<DomainStatusBody> {
  const now = typeof flow.now === 'function' ? flow.now() : Date.now(); // the web panel's flow may have no now()
  if (row?.state === 'manual_live') return withRenewalReason(row, await statusWithProbe({ ...row, state: 'live' }, flow));
  if (row?.state === 'failed' && row.refunded_at) return webStatusBody(row, now);
  if (row?.state === 'awaiting_setup' || (row?.state === 'transferred' && row.transferred_by === 'manual-ended')) return webStatusBody(row, now);
  return withRenewalReason(row, await statusWithProbe(row, flow)); // every other state: the existing status + probe
}

// ─── signed links ───

export type DomainAction = 'live' | 'cant' | 'end';
export interface ActionPayload { a: DomainAction; k: string; d: string; s: string; exp: number }
const sigOf = (secret: string, body: string) => createHmac('sha256', secret).update(`v1|domain_action|${body}`).digest('hex');

export function signDomainAction(secret: string, p: ActionPayload): string {
  const body = Buffer.from(JSON.stringify({ a: p.a, k: p.k, d: p.d, s: p.s, exp: p.exp })).toString('base64url');
  return `${body}.${sigOf(secret, body)}`;
}

/** The payload when the MAC is valid and the link has not expired; null otherwise (never says which). */
export function verifyDomainAction(token: unknown, secret: string, now: number): ActionPayload | null {
  if (typeof token !== 'string' || !secret || token.length > 2000) return null;
  const m = /^([A-Za-z0-9_-]+)\.([0-9a-f]{64})$/.exec(token);
  if (!m) return null;
  const want = Buffer.from(sigOf(secret, m[1]), 'hex');
  const got = Buffer.from(m[2], 'hex');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let p: any;
  try { p = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')); } catch { return null; }
  if (!p || !['live', 'cant', 'end'].includes(p.a) || typeof p.k !== 'string' || typeof p.d !== 'string' || typeof p.s !== 'string' || !Number.isFinite(p.exp)) return null;
  if (now > p.exp) return null;
  return { a: p.a, k: p.k, d: p.d, s: p.s, exp: p.exp };
}

/** A same-origin browser POST: Sec-Fetch-Site same-origin, or an Origin equal to this host. */
export function postAllowed(headers: Record<string, string | string[] | undefined> | undefined): boolean {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const site = one(headers?.['sec-fetch-site']);
  if (site) return site === 'same-origin';
  const origin = one(headers?.origin);
  const host = one(headers?.host);
  return !!origin && !!host && origin === `https://${host}`;
}

/**
 * A link's expiry comes from a fixed time of the row (never the clock at build time), so a retry of the same
 * mail under the same Idempotency-Key carries byte-identical links (Resend answers 409 for a changed body).
 */
function linkFor(action: DomainAction, row: DomainRow, m: ManualDeps, base: number): string | null {
  if (!m.linkSecret || !m.linkBase) return null;
  const t = signDomainAction(m.linkSecret, { a: action, k: row.original_transaction_id, d: row.domain, s: row.site_slug, exp: base + LINK_TTL_MS });
  return `${m.linkBase.replace(/\/+$/, '')}/api/web-app/domain-action?t=${t}`;
}

const orderLinks = (row: DomainRow, m: ManualDeps, base: number): OrderLinks | null => {
  const live = linkFor('live', row, m, base);
  const cant = linkFor('cant', row, m, base);
  return live && cant ? { live, cant } : null;
};

// ─── facts and mails (exactly once) ───

const createdMs = (row: Pick<DomainRow, 'created_at'>) => Date.parse(row.created_at);
/** Fixed per row (changes only when a renewal moves paid_until), so the ended mail's link is the same on a retry. */
const endedBaseMs = (row: Pick<DomainRow, 'created_at' | 'paid_until' | 'linked_at'>) =>
  Math.max(createdMs(row), Date.parse(row.paid_until || '') || 0, Date.parse(row.linked_at || '') || 0);

/** N1: Stripe is still retrying the card (past_due): not over yet, so no "ended" mail and no Mark ended. Unknown = not dunning. */
async function inDunning(row: DomainRow, env: ManualEnv): Promise<boolean> {
  if (!env.manual.getSubscription) return false;
  try {
    const sub = await withTimeout(env.manual.getSubscription(subOf(row)), 6_000, 'subscription');
    return sub?.status === 'past_due';
  } catch { return false; }
}

const subOf = (row: Pick<DomainRow, 'original_transaction_id'>) => row.original_transaction_id.replace(/^stripe:/, '');

function priceText(av: boolean | undefined, p: { purchasePrice: unknown; renewalPrice: unknown } | undefined): string {
  const usd = (x: unknown) => (Number.isFinite(Number(x)) && Number(x) > 0 ? `$${Number(x).toFixed(2)}` : null);
  const first = usd(p?.purchasePrice);
  const renew = usd(p?.renewalPrice);
  const where = av === true ? 'available' : av === false ? 'not available at Vercel (taken, or already on the team)' : 'availability unknown';
  return first ? `${where}, ${first} first year${renew ? `, ${renew} renewal` : ''}` : `${where}, price unavailable`;
}

const OWN_DETACHED_NOTE = 'own detached name: already on the Vercel team, re-attach only';

async function factsFor(row: DomainRow, env: ManualEnv, opts: { sub?: any; ownDetachedName?: boolean } = {}): Promise<OrderFacts> {
  const m = env.manual;
  const slug = row.site_slug;
  const [cust, liveUrl, sub, quote, ownEnded] = await Promise.all([
    m.customerOf(slug).catch(() => ({ email: null, shopName: null })),
    m.liveUrlOf(slug).catch(() => null),
    opts.sub !== undefined ? Promise.resolve(opts.sub) : m.getSubscription ? withTimeout(m.getSubscription(subOf(row)), 6_000, 'subscription').catch(() => null) : Promise.resolve(null),
    (async () => {
      const v = env.flow.vercel;
      if (!v) return priceText(undefined, undefined);
      const [av, pr] = await Promise.all([
        withTimeout(v.availability([row.domain]), 5_000, 'availability').then((x) => x.get(row.domain)).catch(() => undefined),
        withTimeout(v.prices([row.domain]), 5_000, 'prices').then((x) => x.get(row.domain)).catch(() => undefined),
      ]);
      return priceText(av, pr);
    })(),
    row.last_error?.startsWith(OWN_ENDED_NOTE) ? endedRegistration(env.flow.vercel, row.domain) : Promise.resolve(undefined),
  ]);
  const customer = typeof sub?.customer === 'string' ? sub.customer : sub?.customer?.id ?? null;
  return {
    domain: row.domain, slug, project: projectFor(slug), liveUrl, customerEmail: cust.email, shopName: cust.shopName,
    subscriptionId: subOf(row), stripeCustomerId: typeof customer === 'string' ? customer : null,
    testMode: sub ? sub.livemode === false : row.environment === 'Sandbox', createdAt: row.created_at, priceNote: quote,
    ownDetached: opts.ownDetachedName ?? !!row.last_error?.startsWith('own detached name'), paidUntil: row.paid_until, autoRenew: row.auto_renew, teamSlug: m.teamSlug ?? null,
    ...(ownEnded !== undefined ? { ownEnded } : {}),
  };
}

const isIdempotentRepeat = (e: unknown) => (e as any)?.status === 409 && (e as any)?.resendName === 'invalid_idempotent_request';

/** One alerts_sent marker, merged atomically when the repo can (never wiping another writer's keys). Never throws. */
async function setMarker(repo: DomainFlowDeps['repo'], otid: string, event: string, at: string, fallback: DomainRow | null): Promise<void> {
  try {
    if (repo.mergeAlert) {
      if (await repo.mergeAlert(otid, event, at)) return;
      throw new Error('merge not applied');
    }
    const f2 = (await repo.get(otid)) ?? fallback;
    await repo.update(otid, null, { alerts_sent: { ...(f2?.alerts_sent ?? {}), [event]: at } });
  } catch (e) {
    console.error(`[domains/manual] ${otid}: marker ${event} was not saved (the Idempotency-Key stops a duplicate):`, errMsg(e));
  }
}

/**
 * Send the mail `event` of this row once. The marker (alerts_sent[event]) is re-read before sending and
 * written only after Resend accepted it; the Idempotency-Key makes a crash between the two harmless.
 * True when this call sent it. Never throws.
 */
export async function sendRowMailOnce(
  row: Pick<DomainRow, 'original_transaction_id' | 'alerts_sent'>, event: string, to: string, build: () => Promise<Mail> | Mail,
  env: Pick<ManualEnv, 'flow' | 'manual'>, idemSuffix = '',
): Promise<boolean> {
  const otid = row.original_transaction_id;
  const { repo, now } = env.flow;
  let fresh: DomainRow | null;
  try { fresh = await repo.get(otid); } catch (e) { console.error(`[domains/manual] ${otid}: read before mail ${event} failed (retried):`, errMsg(e)); return false; }
  if ((fresh?.alerts_sent ?? row.alerts_sent)?.[event]) return false;
  try {
    await env.manual.sendMail(to, await build(), `domain-${event}:${otid}${idemSuffix}`);
  } catch (e) {
    // Resend: the same Idempotency-Key with a different body = this mail was already accepted earlier (its marker was lost).
    if (!isIdempotentRepeat(e)) {
      console.error(`[domains/manual] ${otid}: mail ${event} not sent (retried next sweep):`, errMsg(e));
      return false;
    }
    console.error(`[domains/manual] ${otid}: mail ${event} was already accepted by Resend; saving its marker`);
    await setMarker(repo, otid, event, iso(now()), fresh);
    return false;
  }
  await setMarker(repo, otid, event, iso(now()), fresh);
  return true;
}

/** The order email to Ibrahim and the "we're setting it up" email to the customer, each once. */
export async function sendOrderMails(row: DomainRow, env: ManualEnv, opts: { sub?: any; ownDetachedName?: boolean } = {}): Promise<{ order: boolean; customer: boolean }> {
  const m = env.manual;
  const now = env.flow.now();
  let facts: OrderFacts | null = null;
  const facts_ = async () => (facts ??= await factsFor(row, env, opts));
  const order = await sendRowMailOnce(row, 'order', m.ordersEmail, async () => orderEmail(await facts_(), orderLinks(row, m, createdMs(row))), env);
  const customer = await sendCustomerMail(row, 'customer-ordered', env, (f) => customerOrderedEmail(f, m.appOrigin), facts_);
  return { order, customer };
}

async function sendCustomerMail(
  row: DomainRow, event: string, env: ManualEnv, build: (f: OrderFacts) => Mail, facts_: () => Promise<OrderFacts>,
): Promise<boolean> {
  if ((await env.flow.repo.get(row.original_transaction_id).catch(() => null))?.alerts_sent?.[event]) return false;
  const f = await facts_();
  if (!f.customerEmail) return false; // unknown address: the order email says so
  return sendRowMailOnce(row, event, f.customerEmail, () => build(f), env);
}

// ─── claim ───

export type ManualClaim =
  | { kind: 'row'; row: DomainRow; created: boolean }
  | { kind: 'refunded'; domain: string; reason?: string | null }
  | { kind: 'needs-support'; code: string }
  | { kind: 'retry' }
  | { kind: 'inactive' }
  | { kind: 'unavailable' };

/**
 * A verified, paid, manual domain subscription → its `awaiting_setup` row, or the refusal (refunded in
 * full: a paid subscription never ends without a row or a refund). Idempotent per subscription (the row
 * key is stripe:<sub id>). Sends no email: the callers do (sendOrderMails), the webhook leaves it to the sweep.
 */
export async function manualClaim(
  sub: any, v: { domain: string; slug: string; subscriptionId: string }, simulated: boolean,
  deps: Pick<WebDomainDeps, 'flow' | 'cancelAndRefund' | 'notifySupport'> & { manual: ManualDeps },
): Promise<ManualClaim> {
  const { repo, now } = deps.flow;
  const payer = stripePayerStatus(sub, now());
  if (!payer.active) return { kind: 'inactive' };
  if (!simulated && !deps.flow.vercel) return { kind: 'unavailable' };
  const key = `stripe:${v.subscriptionId}`;
  const c = { key, slug: v.slug, domain: v.domain, simulated };

  const refuse = async (code: string): Promise<ManualClaim> => {
    const refused = await recordRefusedPaidSlot(c, { body: { error: code } }, deps);
    if (refused.refunded) return { kind: 'refunded', domain: c.domain };
    if (!refused.refundable) return { kind: 'needs-support', code: refused.code };
    return { kind: 'retry' }; // the refund is retried
  };

  try {
    const existing = await repo.get(key);
    if (existing?.refunded_at) return { kind: 'refunded', domain: existing.domain, reason: existing.failure_reason };
    if (existing && existing.state === 'failed' && !existing.vercel_bought_at && WEB_REFUND_REASONS.has(existing.failure_reason || '')) {
      return (await finishRefund(existing, deps)) ? { kind: 'refunded', domain: existing.domain, reason: existing.failure_reason } : { kind: 'retry' };
    }
    if (existing) return { kind: 'row', row: existing, created: false };

    const holder = await repo.holdingSite(v.slug);
    if (holder) return holder.original_transaction_id === key && holder.domain === v.domain ? { kind: 'row', row: holder, created: false } : await refuse('site-has-domain');

    let ownNote: string | null = null;
    if (!simulated || deps.flow.vercel) {
      const pre = await precheckDomain(deps.flow, v.domain);
      const own = pre === 'domain-taken' ? await ownDetached(deps.flow, v.slug, v.domain) : null;
      // WEB_DOMAIN_FIXES (H59): its own name that an operator ended by hand (still ours, or released) may be ordered again.
      const ended = own || simulated ? null : await ownEndedName(deps.flow, v.slug, v.domain, pre);
      if (pre && !own && !ended) return await refuse(pre);
      if (own) {
        // The same site buying back its OWN detached name: the old slot hands the registration over.
        await repo.update(own.original_transaction_id, ['detached'], { state: 'failed', failure_reason: 'moved-to-new-subscription', auto_renew: false, last_error: `registration handed over to ${key}` });
        ownNote = OWN_DETACHED_NOTE;
      }
      if (ended) {
        // The ended row still holds the name (unique index): hand it over, as for an own detached name.
        await repo.update(ended.original_transaction_id, ['transferred'], { state: 'failed', failure_reason: 'moved-to-new-subscription', auto_renew: false, last_error: `name handed over to ${key}` });
        // Still on the Vercel team: its own note, never the detached one. The operator was told to let this registration lapse
        // (ended mail), so the order mail gives its end date and auto-renew instead of "nothing to buy". Released: a new registration.
        if (pre === 'domain-taken') ownNote = OWN_ENDED_NOTE;
      }
    }

    const ins = await repo.insertAwaitingSetup({
      original_transaction_id: key, source: 'stripe', environment: sub?.livemode === false ? 'Sandbox' : 'Production', site_slug: v.slug, domain: v.domain, simulated,
      auto_renew: payer.autoRenew === true, paid_until: payer.expiresAt != null ? iso(payer.expiresAt) : null,
      alerts_sent: { [MANUAL_ORIGIN]: iso(now()) }, // in the insert itself: no separate write that could fail
    });
    // Positive proof this slot was manual and never bought by the system; it survives the detach on owner removal (B-N1).
    const row = await repo.get(key);
    if (ins === 'conflict' && (!row || row.domain !== v.domain || row.site_slug !== v.slug)) {
      const h = await repo.holdingSite(v.slug);
      if (h && h.original_transaction_id !== key) return await refuse('site-has-domain');
      return await refuse(row ? 'slot-in-use' : 'domain-taken');
    }
    if (!row) return { kind: 'retry' };
    if (ownNote) {
      await repo.update(key, ['awaiting_setup'], { last_error: ownNote }).catch(() => {});
      return { kind: 'row', row: (await repo.get(key).catch(() => null)) ?? row, created: ins === 'ok' };
    }
    return { kind: 'row', row, created: ins === 'ok' };
  } catch (e: any) {
    console.error('[PurchaseDomain] manual claim failed:', e?.code || e?.message || e);
    return { kind: 'retry' };
  }
}

/** claimDomainSubscription's answer for a manual subscription (HTTP shape), then the order mails (API paths only). */
export async function claimManualDomain(
  sub: any, v: { domain: string; slug: string; subscriptionId: string }, simulated: boolean,
  deps: Pick<WebDomainDeps, 'flow' | 'cancelAndRefund' | 'notifySupport'> & { manual: ManualDeps },
): Promise<WebResult> {
  const r = await manualClaim(sub, v, simulated, deps);
  switch (r.kind) {
    case 'inactive': return { status: 402, body: { error: 'subscription-inactive' } };
    case 'unavailable': return { status: 503, body: { error: 'domains-unavailable' } };
    case 'refunded': return refundedResult(r.domain, r.reason);
    case 'needs-support':
      return { status: 409, body: { error: r.code, refunded: false, needsSupport: true, message: 'We could not set up this domain. Our team has been notified and will contact you; email support@davoxa.com with any questions.' } };
    case 'retry': return { status: 503, body: { error: 'Try again shortly' } };
    case 'row': {
      if (r.row.state === 'awaiting_setup') {
        // A send failure never fails the claim (logged; the sweep retries).
        await sendOrderMails(r.row, { ...deps, manual: deps.manual }, { sub }).catch((e) => console.error('[domains/manual] order mails threw (the sweep retries):', errMsg(e)));
      }
      const body = webStatusBody(r.row);
      return { status: r.row.state === 'manual_live' ? 200 : r.row.state === 'failed' ? 409 : 202, body: body as unknown as Record<string, unknown> };
    }
  }
}

// ─── Mark live / Can't get this name / Mark ended ───

export interface Check { name: string; ok: boolean; required: boolean; detail: string }

/** Read-only checks before a domain goes live (no writes anywhere). */
export async function liveChecks(row: DomainRow, env: ManualEnv): Promise<{ checks: Check[]; ok: boolean; stub: boolean; payerError: boolean }> {
  const { flow, manual } = env;
  const checks: Check[] = [];
  let payerError = false;
  try {
    const p = await withTimeout(flow.payer(row), 8_000, 'payer status');
    checks.push({ name: 'Subscription active', ok: p.active, required: true, detail: p.active ? 'the $39/year subscription is active' : "the subscription is no longer active; use Can't get this name, or check Stripe" });
  } catch (e) {
    payerError = true;
    checks.push({ name: 'Subscription active', ok: false, required: true, detail: `Stripe did not answer (${errMsg(e)}); try again` });
  }
  if (manual.verifyStub) {
    checks.push({ name: 'STUB', ok: true, required: false, detail: 'staging only: the Vercel attach, DNS and HTTPS checks are skipped (DOMAIN_LIVE_VERIFY_STUB)' });
    return { checks, ok: checks.every((c) => c.ok || !c.required), stub: true, payerError };
  }
  const v = flow.vercel;
  const project = projectFor(row.site_slug);
  if (!v) {
    checks.push({ name: 'Vercel', ok: false, required: true, detail: 'VERCEL_TOKEN is not set on the server' });
  } else {
    const [pd, www, cfg, https] = await Promise.all([
      withTimeout(v.projectDomain(project, row.domain), 6_000, 'project domain').then((x) => ({ x }), (e) => ({ e })),
      withTimeout(v.projectDomain(project, `www.${row.domain}`), 6_000, 'www domain').then((x) => ({ x }), (e) => ({ e })),
      withTimeout(v.domainConfig(row.domain), 6_000, 'domain config').then((x) => ({ x }), (e) => ({ e })),
      flow.probeHttps ? withTimeout(flow.probeHttps(row.domain), 7_000, 'https').then((x) => ({ x }), () => ({ x: false })) : Promise.resolve({ x: null as boolean | null }),
    ]);
    const att = 'e' in pd ? null : pd.x;
    checks.push({ name: `On project ${project}`, ok: !!att, required: true, detail: 'e' in pd ? `Vercel did not answer (${errMsg(pd.e)})` : att ? 'attached' : `${row.domain} is not on project ${project}: add it in Settings, Domains` });
    checks.push({ name: 'Domain verified', ok: !!att?.verified, required: true, detail: att ? (att.verified ? 'verified' : 'not verified yet') : 'not attached' });
    const misconfigured = 'e' in cfg ? null : cfg.x ? cfg.x.misconfigured : null;
    checks.push({ name: 'DNS correct', ok: misconfigured === false, required: true, detail: misconfigured === false ? 'Valid configuration' : misconfigured === true ? 'DNS is not pointed at Vercel yet (misconfigured)' : 'Vercel did not report a DNS configuration' });
    checks.push({ name: 'HTTPS answers', ok: https.x === true, required: true, detail: https.x === true ? `https://${row.domain}/ answers` : `https://${row.domain}/ does not answer yet (certificate or DNS still pending)` });
    const wd = 'e' in www ? null : www.x;
    checks.push({ name: `www.${row.domain} on the project`, ok: !!wd, required: false, detail: wd ? 'present' : 'missing (warning only): add www.' + row.domain + ' with a 308 redirect to the apex' });
  }
  return { checks, ok: checks.every((c) => c.ok || !c.required), stub: false, payerError };
}

// ─── pages ───

export interface PageResult { status: number; html: string }
const H = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

function page(title: string, body: string, status = 200): PageResult {
  return {
    status,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>${H(title)}</title></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;max-width:560px;margin:32px auto;padding:0 16px;color:#111;line-height:1.45"><h1 style="font-size:22px">${H(title)}</h1>${body}</body></html>`,
  };
}
const msg = (title: string, text: string, status = 200) => page(title, `<p>${H(text)}</p>`, status);
const checkTable = (cs: Check[]) =>
  `<table style="border-collapse:collapse;width:100%">${cs.map((c) => `<tr><td style="padding:6px 8px 6px 0;vertical-align:top;white-space:nowrap">${c.ok ? 'OK' : c.required ? 'FAIL' : 'WARN'}</td><td style="padding:6px 0"><b>${H(c.name)}</b><br><span style="color:#555">${H(c.detail)}</span></td></tr>`).join('')}</table>`;
const form = (token: string, label: string) =>
  `<form method="post" style="margin-top:20px"><input type="hidden" name="t" value="${H(token)}"><button type="submit" style="font-size:16px;padding:12px 18px;border-radius:8px;border:0;background:#111;color:#fff">${H(label)}</button></form>`;

async function load(token: string, env: ManualEnv): Promise<{ p: ActionPayload; row: DomainRow } | PageResult> {
  const secret = env.manual.linkSecret;
  if (!secret) return msg('Links are off', 'DOMAIN_ADMIN_LINK_SECRET is not set on the server.', 503);
  const p = verifyDomainAction(token, secret, env.flow.now());
  if (!p) return msg('Link not valid', 'This link is invalid or has expired. A reminder email carries fresh links.', 403);
  let row: DomainRow | null;
  try { row = await env.flow.repo.get(p.k); } catch { return msg('Try again', 'The database did not answer. Reload in a minute.', 503); }
  if (!row || row.source !== 'stripe' || row.domain !== p.d || row.site_slug !== p.s) return msg('Link not valid', 'This link does not match an order.', 403);
  if (!envMatchesKey(row, env.manual.stripeMode)) return msg('Link not valid', 'This link does not match an order.', 403); // the other Stripe mode: no Stripe call, no write
  return { p, row };
}

const endedOnPage = (row: DomainRow) => (row.state === 'transferred' && row.transferred_by === 'manual-ended');

/** GET: show what the action would do and the checks. Writes nothing (no Stripe, no Vercel write, no row change). */
export async function domainActionView(token: unknown, env: ManualEnv): Promise<PageResult> {
  const l = await load(String(token ?? ''), env);
  if ('html' in l) return l;
  const { p, row } = l;
  const t = String(token);
  const facts = `<p><b>${H(row.domain)}</b> for site ${H(row.site_slug)}</p>`;
  if (p.a === 'live') {
    if (row.state === 'manual_live') return msg('Already live', `${row.domain} is already marked live.`);
    if (row.state !== 'awaiting_setup') return msg('Already done', `This order is no longer waiting (${row.state}).`);
    const r = await liveChecks(row, env);
    return page(`Mark ${row.domain} live`, `${facts}${checkTable(r.checks)}${r.ok
      ? `<p>Everything required is green. Pressing the button republishes the site on https://${H(row.domain)} and emails the customer.</p>${form(t, 'Mark live')}`
      : '<p>Fix the red items and reload this page. The button appears when everything required is green.</p>'}`);
  }
  if (p.a === 'cant') {
    if (row.state === 'failed' && row.alerts_sent?.['manual-refund']) return msg('Already done', `${row.domain} was already closed and refunded${row.refunded_at ? '' : ' (the refund is being retried)'}.`);
    if (row.state !== 'awaiting_setup') return msg('Already done', `This order is no longer waiting (${row.state}).`);
    const lastTimeout = Math.max(0, ...Object.keys(row.alerts_sent ?? {}).filter((k) => k.startsWith(MARK_LIVE_TIMEOUT)).map((k) => Date.parse(k.slice(MARK_LIVE_TIMEOUT.length))).filter(Number.isFinite));
    const warn = lastTimeout > 0 && env.flow.now() - lastTimeout < 10 * 60_000
      ? '<p><b>Warning:</b> a Mark live republish timed out in the last 10 minutes and its deploy may still finish with this domain on the site. Wait a few minutes before refunding, or the site could keep showing a domain that was refunded.</p>' : '';
    return page(`Can't get ${row.domain}`, `${facts}${warn}<p>Pressing the button cancels the $39 subscription, refunds it in full and emails the customer to pick another name. This cannot be undone.</p>${form(t, "Can't get this name: refund $39")}`);
  }
  // end
  if (endedOnPage(row)) return msg('Already ended', `${row.domain} was already marked ended.`);
  if (row.state !== 'manual_live') return msg('Not live', `${row.domain} is not a live manual domain (${row.state}).`);
  const chk: Check[] = [];
  try {
    const s = await withTimeout(env.flow.payer(row), 8_000, 'payer status');
    const dun = !s.active && await inDunning(row, env);
    chk.push({ name: 'Subscription over', ok: !s.active && !dun, required: true, detail: dun ? 'Stripe is still retrying the card (past due): not yet' : s.active ? `still paid${s.expiresAt ? ` until ${iso(s.expiresAt)}` : ''}: not yet` : 'the subscription is no longer active' });
  } catch (e) { chk.push({ name: 'Subscription over', ok: false, required: true, detail: `Stripe did not answer (${errMsg(e)})` }); }
  if (!env.manual.verifyStub && env.flow.vercel) {
    const att = await withTimeout(env.flow.vercel.projectDomain(projectFor(row.site_slug), row.domain), 6_000, 'project domain').catch(() => undefined);
    chk.push({ name: 'Removed from the Vercel project', ok: att === null, required: true, detail: att === null ? 'not attached any more' : att === undefined ? 'Vercel did not answer' : `still attached to ${projectFor(row.site_slug)}: remove it first` });
  }
  const ok = chk.every((c) => c.ok);
  return page(`Mark ${row.domain} ended`, `${facts}${checkTable(chk)}${ok ? `<p>Pressing the button republishes the site on its free address and closes the order.</p>${form(t, 'Mark ended')}` : '<p>Not ready: fix the red items and reload.</p>'}`);
}

/** POST: act. Idempotent: a replay finds the row moved and answers "already done" (no second mail, no second refund). */
export async function runDomainAction(token: unknown, env: ManualEnv): Promise<PageResult> {
  const l = await load(String(token ?? ''), env);
  if ('html' in l) return l;
  const { p } = l;
  const { repo, now, hooks } = env.flow;
  const m = env.manual;
  const key = p.k;
  let row = l.row;

  if (p.a === 'live') {
    if (row.state === 'manual_live') return msg('Already live', `${row.domain} is already marked live.`);
    if (row.state !== 'awaiting_setup') return msg('Already done', `This order is no longer waiting (${row.state}).`);
    const r = await liveChecks(row, env);
    if (!r.ok) return page(`Not live yet: ${row.domain}`, `${checkTable(r.checks)}<p>Nothing was changed. Fix the red items and try again.</p>`, 409);
    // The row's lease for the whole republish: a Can't get this name cannot run meanwhile (and the sweep skips the row).
    const lease = await repo.acquireLease(key, now(), ACTION_LEASE_MS);
    if (!lease) return msg('In progress', 'Another action on this order is running right now. Nothing was changed; reload in a minute.', 409);
    try {
      const cur0 = (await repo.get(key)) ?? row;
      if (cur0.state !== 'awaiting_setup') return msg(cur0.state === 'manual_live' ? 'Already live' : 'Already done', cur0.state === 'manual_live' ? `${row.domain} is already marked live.` : `This order is no longer waiting (${cur0.state}).`);
      let outcome: unknown;
      try {
        outcome = await withTimeout(Promise.resolve(hooks.onDomainLinked(row.site_slug, row.domain)), REPUBLISH_TIMEOUT_MS, 'republish');
      } catch (e) {
        console.error(`[domains/manual] ${key}: republish on Mark live failed or timed out (row unchanged):`, errMsg(e));
        if (e instanceof TimeoutError) {
          // Its own alerts_sent key (never last_error: that may hold the 'own detached name / re-attach only' note).
          await setMarker(repo, key, `${MARK_LIVE_TIMEOUT}${iso(now())}`, iso(now()), null);
          return msg('Republish still running', 'The republish is taking longer than this page can wait. Nothing was changed on the order; it may finish on its own. Press the link again in a few minutes (it is safe to repeat).', 504);
        }
        return msg('Republish failed', 'The site could not be republished on the new address. Nothing was changed; press the link again in a minute.', 502);
      }
      // F3: only a real republish counts, and only when the site now resolves to the domain (a transient lookup failure ships vercel.app canonicals).
      const notSwitched = (why: string) => {
        console.error(`[domains/manual] ${key}: Mark live refused, republish did not switch the site to the domain (${why})`);
        return msg('Republish did not switch the site', `Republish did not switch the site to ${row.domain} (${why}); fix the attach and press Mark live again. Nothing was changed on the order and the customer was not emailed.`, 502);
      };
      if (outcome !== 'republished') return notSwitched(String(outcome ?? 'no outcome'));
      if (!m.verifyStub && m.resolveBase) {
        const base = await withTimeout(m.resolveBase(row.site_slug), 15_000, 'resolve base').catch(() => null);
        if (String(base ?? '').replace(/\/+$/, '').toLowerCase() !== `https://${row.domain}`.toLowerCase()) return notSwitched(`public base is ${base ?? 'unresolved'}`);
      }
      const at = iso(now());
      const moved = await repo.update(key, ['awaiting_setup'], { state: 'manual_live', linked_at: at, dns_ready_at: at, last_error: null });
      if (!moved) {
        // Lost the race after the republish (the lease expired): the site now carries the domain it must not. Undo it.
        const cur = await repo.get(key);
        if (cur?.state === 'manual_live') return msg('Already live', `${row.domain} is already marked live.`);
        await Promise.resolve(hooks.onDomainUnlinked(row.site_slug)).catch((e) => console.error(`[domains/manual] ${key}: undo republish failed:`, errMsg(e)));
        return msg('Already done', `This order is no longer waiting (${cur?.state ?? 'unknown'}). The site was republished back on its free address.`);
      }
      row = moved;
    } finally {
      await repo.releaseLease(key, lease).catch((e) => console.error(`[domains/manual] ${key}: releasing the lease failed:`, errMsg(e)));
    }
    const mailed = await sendLiveMail(row, env);
    const canonical = m.fetchCanonical ? await withTimeout(m.fetchCanonical(row.domain), 8_000, 'canonical').catch(() => null) : null;
    return page(`${row.domain} is live`, `<p>The site was republished on https://${H(row.domain)} and the row is marked live.</p><p>Customer email: ${mailed ? 'sent' : 'not sent yet (the sweep retries)'}.</p>${r.stub ? '<p><b>STUB:</b> Vercel / HTTPS were not checked (staging).</p>' : ''}<p>Canonical found on the live page (display only): ${canonical ? H(canonical) : 'none found'}</p>`);
  }

  if (p.a === 'cant') {
    if (row.state === 'failed' && row.alerts_sent?.['manual-refund'] && row.refunded_at) return msg('Already done', `${row.domain} was already closed and refunded.`);
    if (row.state === 'awaiting_setup') {
      // Refused while a Mark live republish is in flight (it holds the row's lease): the site must not end up published
      // on a domain whose order was refunded.
      const lease = await repo.acquireLease(key, now(), ACTION_LEASE_MS);
      if (!lease) return msg('In progress', 'A Mark live is running on this order right now. Nothing was changed; reload in a minute.', 409);
      try {
        const fresh = (await repo.get(key)) ?? row;
        const moved = fresh.state === 'awaiting_setup'
          ? await repo.update(key, ['awaiting_setup'], {
            state: 'failed', failure_reason: 'taken', last_error: "manual: operator could not register this name", auto_renew: false,
            alerts_sent: { ...(fresh.alerts_sent ?? {}), 'manual-refund': iso(now()) },
          })
          : null;
        row = moved ?? fresh;
        if (moved) await setMarker(repo, key, 'manual-refund', iso(now()), moved); // survives a concurrent alerts_sent writer
        row = (await repo.get(key)) ?? row;
      } finally {
        await repo.releaseLease(key, lease).catch((e) => console.error(`[domains/manual] ${key}: releasing the lease failed:`, errMsg(e)));
      }
    }
    if (!(row.state === 'failed' && row.alerts_sent?.['manual-refund'])) return msg('Already done', `This order is no longer waiting (${row.state}).`);
    const settled = await settleWebFailure(row, { repo, now, notifySupport: env.notifySupport ?? env.flow.notifySupport, cancelAndRefund: env.cancelAndRefund });
    const after = (await repo.get(key)) ?? row;
    if (!settled || !after.refunded_at) {
      return msg('Refund pending', 'The order is closed but the refund did not go through yet. It is retried automatically every 10 minutes; check Stripe if it keeps failing. The customer is emailed once the refund is made.', 202);
    }
    const mailed = await sendRefundedMail(after, env);
    return msg('Refunded', `${after.domain}: the subscription is cancelled and the $39 refunded in full. Customer email: ${mailed ? 'sent' : 'not sent yet (the sweep retries)'}.`);
  }

  // end
  if (endedOnPage(row)) return msg('Already ended', `${row.domain} was already marked ended.`);
  if (row.state !== 'manual_live') return msg('Not live', `${row.domain} is not a live manual domain (${row.state}).`);
  let s;
  try { s = await withTimeout(env.flow.payer(row), 8_000, 'payer status'); } catch (e) {
    return msg('Try again', `Stripe did not answer (${errMsg(e)}). Nothing was changed.`, 503);
  }
  if (!s.active && await inDunning(row, env)) return msg('Still paid', 'Stripe is still retrying the customer\'s card (past due). Nothing was changed; wait until the subscription is cancelled.', 409);
  if (s.active) return msg('Still paid', `The subscription is still active${s.expiresAt ? ` until ${iso(s.expiresAt)}` : ''}. Nothing was changed.`, 409);
  if (!m.verifyStub && env.flow.vercel) {
    const att = await withTimeout(env.flow.vercel.projectDomain(projectFor(row.site_slug), row.domain), 6_000, 'project domain').catch(() => undefined);
    if (att) return msg('Still on the project', `${row.domain} is still attached to Vercel project ${projectFor(row.site_slug)}. Remove it first (the republish would keep it as the address). Nothing was changed.`, 409);
  }
  try { await withTimeout(Promise.resolve(hooks.onDomainUnlinked(row.site_slug)), REPUBLISH_TIMEOUT_MS, 'republish'); } catch (e) {
    console.error(`[domains/manual] ${key}: republish on Mark ended failed or timed out (row unchanged):`, errMsg(e));
    return msg(e instanceof TimeoutError ? 'Republish still running' : 'Republish failed', 'The site could not be republished on its free address. Nothing was changed; press the link again in a minute.', 502);
  }
  const at = iso(now());
  const moved = await repo.update(key, ['manual_live'], { state: 'transferred', transferred_at: at, transferred_by: 'manual-ended', detached_at: at, auto_renew: false });
  if (!moved) return msg('Already ended', `${row.domain} was already marked ended.`);
  return msg('Ended', `${row.domain} is closed: the site is back on its free address and the customer sees it as expired.`);
}

async function sendLiveMail(row: DomainRow, env: ManualEnv): Promise<boolean> {
  const f = await factsFor(row, env);
  if (!f.customerEmail) return false;
  return sendRowMailOnce(row, 'customer-live', f.customerEmail, () => customerLiveEmail(f, env.manual.appOrigin), env);
}

async function sendRefundedMail(row: DomainRow, env: ManualEnv): Promise<boolean> {
  if (row.alerts_sent?.['customer-refunded']) return false;
  const f = await factsFor(row, env);
  if (!f.customerEmail) return false;
  return sendRowMailOnce(row, 'customer-refunded', f.customerEmail, () => customerRefundedEmail(f, env.manual.appOrigin), env);
}

// ─── sweep ───

export interface ManualSweepSummary {
  orderMails: string[]; customerMails: string[]; reminders: string[]; voids: string[]; ended: string[]; renewalDue: string[];
  refundMails: string[]; refunded: string[]; liveMails: string[]; alerted: string[]; refreshed: string[]; errors: string[];
  /** DOMAIN_KEEP_ON_OFFLINE=1 only (the key is absent otherwise): hand-set-up domains put back on their site after the owner published again. */
  reconnected?: string[];
}

// ─── reconnect a hand-set-up domain after a take offline (DOMAIN_KEEP_ON_OFFLINE=1, H22) ───

// alerts_sent (lib/ios/domainsRepo.ts): RECONNECT_SEEN = when the sweep first saw this lifted row waiting (the stuck alert's clock);
// RECONNECT_TRY = the last republish attempt (at most one deploy per RECONNECT_RETRY_MS, one a day once support was alerted);
// RECONNECT_ON_PROJECT = an attempt put the name on the project (taken off again once the subscription is not paid any more).
export { RECONNECT_SEEN, RECONNECT_TRY, RECONNECT_STUCK, RECONNECT_ON_PROJECT };
export const RECONNECT_RETRY_MS = HOUR;
export const RECONNECT_RETRY_STUCK_MS = 24 * HOUR;
export const RECONNECT_STUCK_MS = 24 * HOUR;
/** A republish takes ~120-150 s; the cron's 300 s budget ends about this long after its start cutoff. */
const RECONNECT_BUDGET_AFTER_CUTOFF_MS = 150_000;
const RECONNECT_MIN_DEPLOY_MS = 60_000;

/**
 * A hand-set-up website domain (never bought by the domain machine) that its owner took offline and has now published again (OWNER_REPUBLISHED):
 * put it back on the site the way Mark live does, without ever reading where the name is registered. Under the row's lease: the web site
 * must be live again, then the name (and www, redirected) is added to the project, the Mark live checks must pass (subscription active,
 * attached, verified, DNS, HTTPS), the site is republished on it and must now resolve to it; only then is the row manual_live again.
 * A republish that ends on the offline page (or with no copy) takes the name off the project again. A row still waiting after 24 hours
 * alerts support once. No email to the customer (their "is live" mail was sent when it was first set up). Never throws.
 */
async function reconnectHandSetUp(row: DomainRow, env: ManualEnv, deadline: number): Promise<'reconnected' | 'waiting' | 'skipped'> {
  const { repo, now, hooks, vercel } = env.flow;
  const m = env.manual;
  const key = row.original_transaction_id;
  const project = projectFor(row.site_slug);
  /**
   * The name (and www) off the project again when an attempt put it there (RECONNECT_ON_PROJECT: a DNS-pending attempt leaves it attached
   * on purpose), then the marker cleared. 'absent' is fine. Throws on a Vercel or database failure: the marker stays, the next sweep retries.
   */
  const offProject = async (): Promise<void> => {
    const fresh = (await repo.get(key)) ?? row;
    if (!fresh.alerts_sent?.[RECONNECT_ON_PROJECT]) return;
    if (!vercel) throw new Error('VERCEL_TOKEN is not set; cannot take the name off the project');
    await vercel.removeProjectDomain(project, `www.${fresh.domain}`);
    await vercel.removeProjectDomain(project, fresh.domain);
    const marks = { ...(fresh.alerts_sent ?? {}) };
    delete marks[RECONNECT_ON_PROJECT];
    await repo.update(key, ['detached'], { alerts_sent: marks });
  };
  if (!rowStillPaid(row, now())) {
    // The paid period is over: nothing to put back (the status says expired). A name an earlier attempt left on the project comes off.
    if (row.alerts_sent?.[RECONNECT_ON_PROJECT]) {
      const held = await repo.acquireLease(key, now(), ACTION_LEASE_MS);
      if (held) {
        try { await offProject(); } catch (e) { console.error(`[domains/manual] ${key}: taking the unpaid name off the project failed (retried next sweep):`, errMsg(e)); }
        finally { await repo.releaseLease(key, held).catch((e) => console.error(`[domains/manual] ${key}: releasing the lease failed:`, errMsg(e))); }
      }
    }
    return 'skipped';
  }
  // The site has another domain by now (one sold while this one was not paid; it holds the site's one domain slot): never put this one
  // back on it. Support is told once; nothing is tried while that one holds the site (no Vercel write, no republish, no 24 hour alert),
  // and a name an earlier attempt left on the project comes off. Once the site has no other domain, a paid, published one is put back.
  const siteTaken = async (holder: DomainRow): Promise<'skipped' | 'waiting'> => {
    const held = await repo.acquireLease(key, now(), ACTION_LEASE_MS);
    if (!held) return 'waiting';
    try {
      const cur = (await repo.get(key)) ?? row;
      if (cur.state !== 'detached' || cur.failure_reason !== OWNER_REPUBLISHED) return 'skipped'; // taken offline again, or moved meanwhile
      try { await offProject(); } catch (e) { console.error(`[domains/manual] ${key}: taking the name off a site with another domain failed (retried next sweep):`, errMsg(e)); }
      await alertOnce(cur, RECONNECT_CONFLICT, `Domain not reconnected, the site has another domain: ${cur.domain}`,
        `The owner published the site again after taking it offline, but the site already has another custom domain, ${holder.domain} (state: ${holder.state}), so ${cur.domain} was not put back on it. ${cur.domain} is still paid, so the customer now pays for two domains. The domain screen shows only ${holder.domain}, so the barber cannot turn off the renewal of ${cur.domain} there. Ask the customer which one to keep, then cancel the other subscription in Stripe. The sweep does not try ${cur.domain} again while the site has another domain; once that one is ended and off the site, ${cur.domain} is put back by itself while it is still paid.\n\nDomain: ${cur.domain}\nSite: ${cur.site_slug}\nVercel project: ${project}\nSubscription: ${subOf(cur)}\nOther domain: ${holder.domain}\nOther subscription: ${subOf(holder)}`,
        { repo, now, notifySupport: env.notifySupport ?? env.flow.notifySupport });
    } catch (e) {
      console.error(`[domains/manual] ${key}: settling a reconnect on a site with another domain failed (retried next sweep):`, errMsg(e));
    } finally {
      await repo.releaseLease(key, held).catch((e) => console.error(`[domains/manual] ${key}: releasing the lease failed:`, errMsg(e)));
    }
    return 'skipped';
  };
  try {
    const holder = await repo.holdingSite(row.site_slug);
    if (holder && holder.original_transaction_id !== key) return await siteTaken(holder);
    // Another kept domain of the site, bought after this one, is being put back too (both still paid): the newer one goes first, as on
    // the machine path ("newer wins"); this one then meets it above. Only while the newer one may still come back: once it has waited
    // 24 hours (its own stuck clock, or its stuck alert), this one is tried (with its own stuck clock); once this one is back, the newer
    // one meets it above.
    const newerStuck = (o: DomainRow) => !!o.alerts_sent?.[RECONNECT_STUCK] || now() - Date.parse(o.alerts_sent?.[RECONNECT_SEEN] || '') >= RECONNECT_STUCK_MS;
    if ((await repo.forSite(row.site_slug)).some((o) => o.original_transaction_id !== key && o.failure_reason === OWNER_REPUBLISHED
      && isKeptStripeRow(o) && rowStillPaid(o, now()) && o.created_at > row.created_at && !newerStuck(o))) return 'waiting';
  } catch (e) {
    console.error(`[domains/manual] ${key}: reading the site's other domains failed (retried next sweep):`, errMsg(e));
    return 'waiting';
  }
  if (!m.siteLive) return 'skipped';
  let why = '';
  const stuck = async () => {
    const fresh = (await repo.get(key).catch(() => null)) ?? row;
    const seen = Date.parse(fresh.alerts_sent?.[RECONNECT_SEEN] || '');
    if (!Number.isFinite(seen)) { await setMarker(repo, key, RECONNECT_SEEN, iso(now()), fresh); return; }
    if (now() - seen < RECONNECT_STUCK_MS) return;
    await alertOnce(fresh, RECONNECT_STUCK, `Domain not reconnected after 24 hours: ${row.domain}`,
      `The owner published the site again after taking it offline, but its hand-set-up custom domain has not been put back on the site for over 24 hours. The subscription is still paid. The sweep keeps checking every 10 minutes and from now on republishes at most once a day; check the Vercel project's domains, DNS and HTTPS.\n\nDomain: ${row.domain}\nSite: ${row.site_slug}\nVercel project: ${projectFor(row.site_slug)}\nSubscription: ${subOf(row)}\nLast reason: ${why || 'unknown'}`,
      { repo, now, notifySupport: env.notifySupport ?? env.flow.notifySupport });
  };
  try {
    if (!(await withTimeout(m.siteLive(row.site_slug), 6_000, 'site'))) { why = 'the site is not live'; await stuck(); return 'waiting'; }
  } catch (e) { why = `site lookup failed (${errMsg(e)})`; await stuck(); return 'waiting'; }
  // At most one republish an hour; once support was alerted (still failing after 24 hours), one a day, so a site is not redeployed hourly for good.
  const last = Date.parse(row.alerts_sent?.[RECONNECT_TRY] || '');
  const gap = row.alerts_sent?.[RECONNECT_STUCK] ? RECONNECT_RETRY_STUCK_MS : RECONNECT_RETRY_MS;
  if (Number.isFinite(last) && now() - last < gap) { why = 'waiting before the next republish'; await stuck(); return 'waiting'; }
  const budget = Math.min(REPUBLISH_TIMEOUT_MS, deadline + RECONNECT_BUDGET_AFTER_CUTOFF_MS - now());
  if (budget < RECONNECT_MIN_DEPLOY_MS) return 'waiting'; // not enough of this run left for a deploy: the next sweep
  const lease = await repo.acquireLease(key, now(), ACTION_LEASE_MS);
  if (!lease) return 'waiting';
  const detachAgain = () => offProject().catch((e) => console.error(`[domains/manual] ${key}: reconnect undo failed (retried next sweep):`, errMsg(e)));
  try {
    const cur = (await repo.get(key)) ?? row;
    if (cur.state !== 'detached' || cur.failure_reason !== OWNER_REPUBLISHED) return 'skipped'; // taken offline again, or moved meanwhile
    // The subscription first, recorded (a refund or a cancel now marks the row revoked, so it is not tried again): never attach an unpaid name.
    const p = await withTimeout(env.flow.payer(cur), 8_000, 'payer status');
    await refreshFromPayer(cur, p, env.flow);
    // Not paid any more: never attach, and a name an earlier (DNS-pending) attempt left on the project comes off.
    if (!p.active) { why = 'the subscription is not active'; await offProject(); return 'waiting'; }
    // Simulated (Stripe test mode) rows and the staging stub never touch Vercel.
    const real = !cur.simulated && !m.verifyStub;
    if (real) {
      if (!vercel) { why = 'VERCEL_TOKEN is not set'; return 'waiting'; }
      // Recorded BEFORE the name goes on the project, so a later unpaid sweep (or a failed undo) knows to take it off again.
      const before = (await repo.get(key)) ?? cur;
      if (!before.alerts_sent?.[RECONNECT_ON_PROJECT]
        && !(await repo.update(key, ['detached'], { alerts_sent: { ...(before.alerts_sent ?? {}), [RECONNECT_ON_PROJECT]: iso(now()) } }))) {
        why = 'the row moved during the reconnect';
        return 'waiting';
      }
      await vercel.addProjectDomain(project, cur.domain);
      await vercel.addProjectDomain(project, `www.${cur.domain}`, cur.domain);
      const chk = await liveChecks(cur, env);
      if (!chk.ok) {
        why = chk.checks.filter((c) => !c.ok && c.required).map((c) => `${c.name}: ${c.detail}`).join('; ');
        // Not paid any more: off the project again. DNS / certificate still pending: left attached, checked again next sweep.
        if (chk.checks.some((c) => c.name === 'Subscription active' && !c.ok) && !chk.payerError) await detachAgain();
        return 'waiting';
      }
    }
    // Overwritten on every attempt (setMarker keeps an existing value); the row's lease is held, so no other writer is mid-update.
    const tried = (await repo.get(key)) ?? cur;
    await repo.update(key, ['detached'], { alerts_sent: { ...(tried.alerts_sent ?? {}), [RECONNECT_TRY]: iso(now()) } });
    let outcome: unknown;
    try {
      outcome = await withTimeout(Promise.resolve(hooks.onDomainLinked(cur.site_slug, cur.domain)), budget, 'republish');
    } catch (e) {
      // A timeout may still finish with the domain; a failed deploy leaves the live site as it was. Either way: the next try.
      why = `republish ${e instanceof TimeoutError ? 'timed out' : `failed (${errMsg(e)})`}`;
      return 'waiting';
    }
    if (outcome !== 'republished') { why = `republish answered ${String(outcome ?? 'nothing')}`; await detachAgain(); return 'waiting'; }
    if (real && m.resolveBase) {
      const base = await withTimeout(m.resolveBase(cur.site_slug), 15_000, 'resolve base').catch(() => null);
      if (String(base ?? '').replace(/\/+$/, '').toLowerCase() !== `https://${cur.domain}`.toLowerCase()) { why = `public base is ${base ?? 'unresolved'}`; return 'waiting'; }
    }
    const marks = { ...((await repo.get(key))?.alerts_sent ?? cur.alerts_sent ?? {}) };
    for (const k of RECONNECT_MARKERS) delete marks[k];
    // Connected again and paid (checked above): an ended mark written meanwhile (an earlier read taken for an end) is not this one's end.
    delete marks[KEPT_ENDED];
    delete marks[ENDED_MAIL_SENT];
    delete marks[RECONNECT_CONFLICT]; // back on its site: a later site with another domain is told again
    const at = iso(now());
    const moved = await repo.update(key, ['detached'], { state: 'manual_live', failure_reason: null, linked_at: at, dns_ready_at: at, detached_at: null, last_error: null, alerts_sent: marks });
    if (!moved) { why = 'the row moved during the reconnect'; return 'waiting'; }
    console.log(`[domains/manual] ${key}: ${row.domain} reconnected to ${row.site_slug} after the owner published again`);
    return 'reconnected';
  } catch (e) {
    why = errMsg(e);
    console.error(`[domains/manual] ${key}: reconnect failed (retried next sweep):`, why);
    return 'waiting';
  } finally {
    await repo.releaseLease(key, lease).catch((e) => console.error(`[domains/manual] ${key}: releasing the lease failed:`, errMsg(e)));
    if (why) await stuck().catch(() => {});
  }
}

/**
 * The web pass inside the domain sweep (every 10 min). Deadline-aware; every write is conditional on the row's
 * state and every mail is once-only, so overlapping runs are safe.
 */
export async function sweepManualDomains(env: ManualEnv, deadline: number): Promise<ManualSweepSummary> {
  const { repo, now } = env.flow;
  const m = env.manual;
  const out: ManualSweepSummary = { orderMails: [], customerMails: [], reminders: [], voids: [], ended: [], renewalDue: [], refundMails: [], refunded: [], liveMails: [], alerted: [], refreshed: [], errors: [] };
  const all = await repo.all();
  const alertDeps = { repo, now, notifySupport: env.notifySupport ?? env.flow.notifySupport };
  const unsent = async (row: DomainRow, event: string, since: string | null, what: string) => {
    const t = Date.parse(since || '');
    if (!Number.isFinite(t) || now() - t < UNSENT_ALERT_MS) return;
    const fresh = (await repo.get(row.original_transaction_id).catch(() => null)) ?? row;
    if (fresh.alerts_sent?.[event]) return;
    if (await alertOnce(fresh, `alert:${event}`, `Domain email not sent for 24 hours: ${row.domain}`,
      `The "${what}" email of a manual domain order could not be sent for over 24 hours. Check RESEND_API_KEY / the sender, then the sweep retries by itself.\n\nDomain: ${row.domain}\nSite: ${row.site_slug}\nSubscription: ${subOf(row)}\nEvent: ${event}`, alertDeps)) out.alerted.push(row.domain);
  };

  for (const cand of all) {
    if (cand.source !== 'stripe') continue;
    if (now() >= deadline) break;
    try {
      const row = (await repo.get(cand.original_transaction_id)) ?? cand;
      if (!envMatchesKey(row, m.stripeMode)) continue; // the other Stripe mode's row: no mail, no Stripe call, no write

      if (row.state === 'awaiting_setup') {
        if (!row.alerts_sent?.[MANUAL_ORIGIN]) await setMarker(repo, row.original_transaction_id, MANUAL_ORIGIN, iso(now()), row);
        const sent = await sendOrderMails(row, env);
        if (sent.order) out.orderMails.push(row.domain);
        if (sent.customer) out.customerMails.push(row.domain);
        let cur = (await repo.get(row.original_transaction_id)) ?? row;
        if (!cur.alerts_sent?.order) await unsent(cur, 'order', cur.created_at, 'order');
        // Is the order void (cancelled now / refunded / account deleted)? Revoked, else ask the payer at most every 12 h.
        let inactive = !!cur.revoked_at;
        if (!inactive && (!cur.payer_checked_at || now() - Date.parse(cur.payer_checked_at) >= PAYER_REFRESH_MS)) {
          const s = await withTimeout(env.flow.payer(cur), 8_000, 'payer status');
          cur = await refreshFromPayer(cur, s, env.flow);
          out.refreshed.push(cur.domain);
          inactive = !s.active || !!cur.revoked_at;
        }
        if (inactive && !cur.alerts_sent?.['order-void']) {
          const f = await factsFor(cur, env);
          if (await sendRowMailOnce(cur, 'order-void', m.ordersEmail, () => orderVoidEmail(f, orderLinks(cur, m, createdMs(cur)), 'subscription'), env)) out.voids.push(cur.domain);
        } else if (!inactive && cur.alerts_sent?.order && !cur.alerts_sent?.['order-reminder'] && now() - Date.parse(cur.created_at) >= ORDER_REMINDER_MS) {
          const f = await factsFor(cur, env);
          if (await sendRowMailOnce(cur, 'order-reminder', m.ordersEmail, () => orderReminderEmail(f, orderLinks(cur, m, createdMs(cur) + ORDER_REMINDER_MS)), env)) out.reminders.push(cur.domain);
        }
        continue;
      }

      if (row.state === 'manual_live') {
        let cur = row;
        if (!cur.payer_checked_at || now() - Date.parse(cur.payer_checked_at) >= PAYER_REFRESH_MS) {
          const s = await withTimeout(env.flow.payer(cur), 8_000, 'payer status');
          cur = await refreshFromPayer(cur, s, env.flow);
          out.refreshed.push(cur.domain);
          if (!s.active && !cur.alerts_sent?.ended && !(await inDunning(cur, env))) {
            const f = await factsFor(cur, env);
            if (await sendRowMailOnce(cur, 'ended', m.ordersEmail, () => endedEmail(f, linkFor('end', cur, m, endedBaseMs(cur))), env)) out.ended.push(cur.domain);
          }
        }
        cur = (await repo.get(cur.original_transaction_id)) ?? cur;
        if (cur.auto_renew && cur.paid_until && Date.parse(cur.paid_until) - now() <= RENEWAL_DUE_MS) {
          const due = iso(Date.parse(cur.paid_until));
          const f = await factsFor(cur, env);
          if (await sendRowMailOnce(cur, `renewal-due:${due}`, m.ordersEmail, () => renewalDueEmail(f, due), env, `:${due}`)) out.renewalDue.push(cur.domain);
        }
        if (!cur.alerts_sent?.['customer-live']) {
          if (await sendLiveMail(cur, env)) out.liveMails.push(cur.domain);
          else await unsent(cur, 'customer-live', cur.linked_at, 'customer live');
        }
        continue;
      }

      if (row.state === 'failed' && row.alerts_sent?.['manual-refund'] && row.refunded_at && !row.alerts_sent['customer-refunded']
        && now() - Date.parse(row.refunded_at) < 30 * DAY) {
        if (await sendRefundedMail(row, env)) out.refundMails.push(row.domain);
        else await unsent(row, 'customer-refunded', row.refunded_at, 'customer refund');
        continue;
      }

      // DOMAIN_KEEP_ON_OFFLINE=1: a kept hand-set-up domain whose subscription has really ended (cancelled, not unpaid: KEPT_ENDED, stamped
      // by the domain sweep's refresh pass, also when that pass then retired the row as failed): the orders inbox gets a "Domain period ended" mail once, so the
      // registration is not renewed at the registrar for a name nobody pays for. Its own variant: the name is already off the project
      // (KEPT_ENDED is stamped only once no reconnect attempt may have left it there) and the sweep closes the row by itself, so no project
      // step and no Mark ended link (that action answers "Not live" for a row that is not manual_live).
      if (domainKeepOnOfflineOn() && handSetUp(row) && row.alerts_sent?.[KEPT_ENDED] && !row.alerts_sent?.ended && (row.state === 'detached' || row.state === 'failed')) {
        const f = await factsFor(row, env);
        // Its own Idempotency-Key per end (the KEPT_ENDED time): a later end, or this name's connected ended mail after it was paid again and
        // reconnected, is a new mail, never taken for a repeat of this one.
        if (await sendRowMailOnce(row, 'ended', m.ordersEmail, () => keptEndedEmail(f), env, `:kept:${row.alerts_sent?.[KEPT_ENDED]}`)) out.ended.push(row.domain);
        if (row.state === 'failed') continue;
      }

      // DOMAIN_KEEP_ON_OFFLINE=1 (H22): a connected hand-set-up domain kept through a take offline.
      if (domainKeepOnOfflineOn() && row.state === 'detached' && handSetUp(row) && isKeptStripeRow(row)) {
        if (row.failure_reason === OWNER_REPUBLISHED && (await reconnectHandSetUp(row, env, deadline)) === 'reconnected') {
          (out.reconnected ??= []).push(row.domain);
          continue;
        }
        // Still off the website (disconnected, or lifted by a publish but not back yet) and still renewing: the registration is renewed by
        // hand, so the operator gets the usual renewal reminder.
        const cur = (await repo.get(row.original_transaction_id)) ?? row;
        if (cur.state === 'detached' && isKeptStripeRow(cur) && cur.auto_renew && rowStillPaid(cur, now()) && Date.parse(cur.paid_until!) - now() <= RENEWAL_DUE_MS) {
          const due = iso(Date.parse(cur.paid_until!));
          const f = await factsFor(cur, env);
          if (await sendRowMailOnce(cur, `renewal-due:${due}`, m.ordersEmail, () => renewalDueEmail(f, due), env, `:${due}`)) out.renewalDue.push(cur.domain);
        }
        continue;
      }

      // The owner removed the site / deleted the account while the order was waiting (releaseDomainsForRemoval).
      // Nothing was bought by the system (never linked): cancel and refund in full, once (the Stripe idempotency key
      // domain-refund-<sub> makes a repeat harmless), then tell Ibrahim. The notice does not depend on the order mail having gone out.
      if (closedWaitingOrder(row, now())) {
        let cur = row;
        let refunded = !!cur.refunded_at || !!cur.alerts_sent?.['owner-removed-refund'];
        if (!refunded) {
          try {
            await env.cancelAndRefund(subOf(cur));
            await repo.update(cur.original_transaction_id, ['detached'], { refunded_at: iso(now()), last_error: 'REFUNDED (owner-removed): the paid subscription ended without a domain; cancelled and refunded in full' });
            await setMarker(repo, cur.original_transaction_id, 'owner-removed-refund', iso(now()), cur);
            cur = (await repo.get(cur.original_transaction_id)) ?? cur;
            refunded = true;
            out.refunded.push(cur.domain);
          } catch (e) {
            out.errors.push(`${cur.original_transaction_id}: owner-removed refund ${errMsg(e)}`);
            console.error(`[domains/manual] ${cur.original_transaction_id}: refund after owner removal failed (retried next sweep):`, errMsg(e));
            // Keeps failing (no payment to refund, a dispute): tell support once, bounded like a stuck claim.
            const since = Date.parse(cur.detached_at || cur.updated_at || '');
            if (Number.isFinite(since) && now() - since >= STUCK_REFUND_ALERT_MS) {
              await alertOnce(cur, 'alert:owner-removed-refund', `Domain refund keeps failing: ${cur.domain}`,
                `An order was closed because its owner removed the site or deleted the account, but cancelling and refunding it has failed for over ${Math.round(STUCK_REFUND_ALERT_MS / 3600_000)} hours. Refund it by hand in Stripe; the sweep keeps retrying.\n\nDomain: ${cur.domain}\nSite: ${cur.site_slug}\nSubscription: ${subOf(cur)}\nError: ${errMsg(e)}`, alertDeps);
            }
          }
        }
        if (!cur.alerts_sent?.['order-void']) {
          const f = await factsFor(cur, env);
          if (await sendRowMailOnce(cur, 'order-void', m.ordersEmail, () => orderVoidEmail(f, null, 'owner-removed', refunded), env)) out.voids.push(cur.domain);
        }
        // DOMAIN_KEEP_ON_OFFLINE=1 (H57): once refunded AND the orders inbox was told, free the row (failed): the name can be ordered again at
        // once (a detached row still holds it) and the status says refunded. Before that the row stays detached, so this branch retries.
        if (domainKeepOnOfflineOn()) {
          const fresh = (await repo.get(cur.original_transaction_id)) ?? cur;
          if (fresh.state === 'detached' && fresh.refunded_at && fresh.alerts_sent?.['order-void']) {
            await repo.update(fresh.original_transaction_id, ['detached'], { state: 'failed', auto_renew: false });
          }
        }
      }
    } catch (e) {
      const why = e instanceof PayerFailure ? `payer ${e.code}` : errMsg(e);
      out.errors.push(`${cand.original_transaction_id}: ${why}`);
      console.error(`[Sweeper:manual-domains] ${cand.original_transaction_id}:`, why);
    }
  }
  return out;
}
