// WEB_DOMAIN_FIXES=1 (2026-12-01 bug hunt). Read as === '1'; unset or anything else = off, and then every reader behaves exactly
// as before. One switch for the web custom-domain fixes:
//  H161 a name another site already holds (a paid order still waiting to be set up by hand, a live name, or an older row that still
//       holds it) is refused BEFORE any charge on the web (one-click buy and the web Checkout: 409 'Domain is not available', the
//       answer a Vercel-taken name already gets), and shows as taken in the domain search. The legacy dashboard's Checkout is not
//       changed. A lookup error in the search leaves the results as Vercel gave them (the buy checks again before any charge).
//  H59  a web site whose domain order was ended by hand (Mark ended: the row stays 'transferred' / 'manual-ended' and keeps holding the
//       name) can order the SAME name again: the web sale lets it through when the registration is still ours (Vercel owned) or was
//       released (Vercel says available), and the manual claim hands the old row over (state failed, 'moved-to-new-subscription', the
//       same hand-over an own detached name gets) so the new order is not refused and refunded. For a name still ours the order mail
//       (and its 48 hour reminder) gives the registration's end date and auto-renew as Vercel has them when the mail is built, and
//       asks to make sure it renews when renewal is off or unknown: the ended mail told the operator to let it lapse, so it is never
//       called "nothing to buy". Another site's ended name, or a name someone else registered, is refused as today.
//       The search (H161) shows the own ended name as taken whether or not it is still registered to us (the row still holds it and
//       the search does not know the site): the client offers it from the status's domain and calls buy or checkout directly.
//  H160 a web domain whose yearly renewal payment failed (the Stripe subscription is past_due: Stripe is still retrying the card) was
//       shown as "Cancelled, works until <a past date>" and "Turn renewal back on" always failed. The web domain status
//       (`POST /api/web-app/domain` `status`) now adds `paymentFailed: true` and, when Stripe has one, `payUrl` (the open renewal
//       invoice's Stripe page, https://invoice.stripe.com only), for a live hand-set-up web domain whose renewal is off but not by the
//       customer and whose subscription Stripe reports past_due. 'unpaid' (Stripe gave up) is NOT reported for a live domain: the manual
//       sweep treats it as ended (the operator is mailed to detach the name, and Mark ended goes ahead), so a pay link would bring a
//       detached name back to live. H56 x H160, ONLY with DOMAIN_KEEP_ON_OFFLINE=1 (exactly '1'; off = the past_due-only rule above,
//       byte for byte): a KEPT hand-set-up domain (keptUnpaidRow: Stripe, no vercel_bought_at, state 'detached', owner-removed or
//       republished, linked, not refunded, no KEPT_ENDED / 'ended' / KEPT_UNPAID_RELEASED marker, renewal not turned off by the
//       customer) whose subscription is 'unpaid' IS reported the same way (paymentFailed + payUrl | planRequired), because the sweep keeps
//       it (it ends a kept row only when Stripe says canceled) and paying its LATEST invoice makes the subscription active again (an older open
//       invoice does not: Stripe keeps adding a draft invoice each period, so payUrl is only the subscription's latest_invoice, read by id,
//       and only while that invoice is 'open'; otherwise paymentFailed with no payUrl). A kept row set to end (cancel_at_period_end /
//       cancel_at) adds nothing, and a simulated row never asks Vercel. The 45-day 'kept-unpaid' support alert does NOT hide the link: the
//       alert itself tells support the order stays open while the invoice can be paid and to ask the customer. The status's row is chosen
//       by webRowFor, unchanged: a newer row of the same site (another domain bought meanwhile) hides the kept one. A kept
//       'unpaid' row whose name's registration on the Vercel team expired over 45 days ago is NOT offered a pay link (the sweep lets it
//       go on its next pass, payment could not bring it back), and neither is one whose registration lookup fails or is not wired. A kept
//       row whose subscription is past_due is not covered (unchanged). resume-renewal on a kept 'unpaid' row answers 409 'payment-failed'
//       (instead of 404 / not-resumable). When the site has no active hosting plan (or the plan check is not wired), `planRequired: true` replaces
//       `payUrl`: paying would bill $39 for a site that is offline, the same rule as resume-renewal's 'plan-required'. A plan lookup
//       error leaves out both. The paid date is NOT a condition: Stripe moves the period forward about an hour before it charges, so an
//       event or sweep read in that hour leaves paid_until a year ahead when the charge then fails. The state itself is unchanged
//       (older clients keep reading it; its date can be past or about a year ahead). `resume-renewal` on such a subscription answers 409
//       'payment-failed' instead of 'not-resumable'. Read-only: no email, no write. A Stripe error leaves the fields out.
import { domainKeepOnOfflineOn, handSetUp, isKeptStripeRow, KEPT_ENDED, ENDED_MAIL_SENT, KEPT_UNPAID_RELEASED, type DomainRow, type DomainsRepo } from '../ios/domainsRepo.js';
import type { DomainFlowDeps, SearchResult } from '../ios/domainFlow.js';
import { withTimeout } from '../ios/timeout.js';

export const webDomainFixesOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_DOMAIN_FIXES === '1';

/** A web order that the operator ended by hand (Mark ended): its row stays 'transferred' and still holds the name. */
export const isManualEnded = (row: Pick<DomainRow, 'state' | 'transferred_by'>): boolean => row.state === 'transferred' && row.transferred_by === 'manual-ended';

/**
 * H161: the name is held by an ios_domains row that is not this site's own name. This site's own 'detached' row and its own
 * manually ended row are left to the own-name rules of the claim (re-attach or hand over). Throws on a lookup error (the caller
 * answers 503 before any charge).
 */
export async function heldByOther(repo: Pick<DomainsRepo, 'byDomain'>, slug: string, domain: string): Promise<boolean> {
  const held = await repo.byDomain(domain);
  if (!held) return false;
  return !(held.site_slug === slug && (held.state === 'detached' || isManualEnded(held)));
}

/**
 * H59: this site's own manually ended row of this name, when the site may order the name again: the registration is still ours
 * (`pre` 'domain-taken' and Vercel owns it) or was released (`pre` null). Off, a price refusal, a test-mode row, another site's row: null.
 */
export async function ownEndedName(
  flow: Pick<DomainFlowDeps, 'repo' | 'vercel'>, slug: string, domain: string, pre: 'domain-taken' | 'domain-not-eligible' | null,
): Promise<DomainRow | null> {
  if (!webDomainFixesOn() || pre === 'domain-not-eligible') return null;
  const row = await flow.repo.byDomain(domain);
  if (!row || row.site_slug !== slug || row.simulated || !isManualEnded(row)) return null;
  if (pre === 'domain-taken' && !(flow.vercel && (await flow.vercel.owned(domain)))) return null;
  return row;
}

/** H59: last_error of a new order for this site's own ended name that is still on the Vercel team (never the detached note). */
export const OWN_ENDED_NOTE = 'own ended name: still on the Vercel team from an order ended by hand, re-attach; check that its registration renews';

/**
 * H59: the registration of an own ended name for the order mail, read when the mail is built: { expiresAt, renew } as Vercel has
 * it, null when it could not be read (the mail says so), undefined when Vercel no longer has it (released: the plain buy mail).
 * Never throws.
 */
export async function endedRegistration(vercel: DomainFlowDeps['vercel'], domain: string): Promise<{ expiresAt: string; renew: boolean } | null | undefined> {
  if (!vercel) return null;
  try {
    const d = await withTimeout(vercel.lookup(domain), 5_000, 'registration lookup');
    return d ? { expiresAt: new Date(d.expiresAt).toISOString(), renew: d.renew === true } : undefined;
  } catch (e: any) {
    console.error(`[domains/manual] ${domain}: registration lookup for the order mail failed (the mail says so):`, e?.code || e?.message || e);
    return null;
  }
}

const PAY_URL = /^https:\/\/invoice\.stripe\.com\/[^\s]{1,1000}$/;
/** Stripe is still retrying the renewal (past_due). Not 'unpaid': the manual sweep treats that as ended (inDunning in domainManual.ts). */
const isPaymentFailed = (sub: any) => sub?.status === 'past_due';

/**
 * H56 x H160 (DOMAIN_KEEP_ON_OFFLINE=1 and WEB_DOMAIN_FIXES=1): a hand-set-up web domain the keep rules still KEEP, whose Stripe 'unpaid'
 * subscription may still be paid. Row part only (the caller reads the subscription): detached and kept (owner took the site offline,
 * not refunded, linked), never bought by the machine, not marked ended (KEPT_ENDED / the ended mail: the orders inbox was told to let it
 * lapse), not let go (KEPT_UNPAID_RELEASED), renewal not turned off by the customer. A live (manual_live) row is not kept: the sweep
 * still treats its 'unpaid' as ended.
 */
export const keptUnpaidRow = (row: DomainRow): boolean =>
  webDomainFixesOn() && domainKeepOnOfflineOn() && row.source === 'stripe' && handSetUp(row) && row.state === 'detached' && isKeptStripeRow(row)
  && !row.refunded_at && !row.alerts_sent?.[KEPT_ENDED] && !row.alerts_sent?.[ENDED_MAIL_SENT] && !row.alerts_sent?.[KEPT_UNPAID_RELEASED]
  && !row.alerts_sent?.['renewal-off-customer'] && !row.auto_renew;

/**
 * H56 x H160: does this kept row's subscription read as one that can be paid? 'unpaid', not set to end (cancel_at_period_end / cancel_at: a
 * paid invoice would not bring it back for another year), and the name's registration not let go: a simulated (test-mode) row never asks
 * Vercel; a missing registration check or a lookup error is false (fail closed, logged). The status and resume-renewal both ask this, so
 * they never disagree. Never throws.
 */
export async function keptUnpaidPayable(row: DomainRow, sub: any, deps: Pick<PaymentFailedDeps, 'registrationLetGo'>): Promise<boolean> {
  if (!keptUnpaidRow(row) || sub?.status !== 'unpaid' || sub.cancel_at_period_end === true || sub.cancel_at != null) return false;
  if (row.simulated) return true;
  if (!deps.registrationLetGo) return false;
  try {
    return !(await withTimeout(deps.registrationLetGo(row.domain), 6_000, 'registration'));
  } catch (e: any) {
    console.error(`[web-domain] ${row.original_transaction_id}: registration lookup for the kept unpaid check failed (no pay link):`, e?.code || e?.message || e);
    return false;
  }
}

/** H56 x H160: the hosted page of the subscription's LATEST invoice, only while that invoice is open (an older open invoice never reactivates it). */
async function latestInvoiceUrl(sub: any, deps: Pick<PaymentFailedDeps, 'invoiceById'>): Promise<string | null> {
  const l = sub?.latest_invoice;
  const inv = l && typeof l === 'object' ? l : typeof l === 'string' && deps.invoiceById ? await withTimeout(deps.invoiceById(l), 6_000, 'latest invoice') : null;
  return inv?.status === 'open' && typeof inv.hosted_invoice_url === 'string' ? inv.hosted_invoice_url : null;
}

export interface PaymentFailedDeps {
  /** GET the Stripe subscription (null = unknown to Stripe). Throws on an outage. */
  getSubscription(id: string): Promise<any | null>;
  /** The hosted page of the subscription's open invoice, or null. Throws on an outage. Optional: without it no payUrl. */
  openInvoiceUrl?(subscriptionId: string): Promise<string | null>;
  /** Does the site's owner have an active hosting plan? Asked only before a pay link. Absent = no (planRequired), as for resume-renewal. */
  hasActivePlan?(siteSlug: string): Promise<boolean>;
  /**
   * Only for a kept 'unpaid' row (H56 x H160): true when the name's registration on the Vercel team expired more than 45 days ago, so the sweep
   * lets the row go and paying could not bring the name back. Absent or throwing = no pay link (fail closed). A name the team does not hold: false.
   */
  registrationLetGo?(domain: string): Promise<boolean>;
  /**
   * Only for a kept 'unpaid' row: GET one invoice by id ({ status, hosted_invoice_url }), for a subscription whose latest_invoice is only an id.
   * Absent = no pay link for a kept row (an expanded latest_invoice object is used as it is).
   */
  invoiceById?(id: string): Promise<{ status?: string; hosted_invoice_url?: string } | null>;
}

/**
 * H160: { paymentFailed: true, payUrl? | planRequired? } for a hand-set-up web domain (manual_live) whose renewal payment failed (past_due),
 * else {}. The pay link is offered only when the site has an active hosting plan; without one, planRequired. Stripe is asked
 * only when the row already looks that way: renewal off (not by the customer), not refunded. Whatever paid_until says (see the header:
 * it can already be a year ahead); a plan-ended row's subscription is active with cancel_at_period_end, so it adds nothing. Never throws.
 * `_now` is kept for the caller's signature; the decision does not use the clock.
 */
export async function paymentFailedFields(row: DomainRow | null, deps: PaymentFailedDeps, _now: number): Promise<{ paymentFailed?: true; payUrl?: string; planRequired?: true }> {
  if (!webDomainFixesOn() || !row || row.source !== 'stripe' || row.refunded_at || row.auto_renew) return {};
  const live = row.state === 'manual_live';
  const kept = !live && keptUnpaidRow(row); // H56 x H160: only ever asked about 'unpaid' below
  if (!live && !kept) return {};
  if (row.alerts_sent?.['renewal-off-customer']) return {};
  const subId = row.original_transaction_id.replace(/^stripe:/, '');
  if (!subId) return {};
  try {
    const sub = await withTimeout(deps.getSubscription(subId), 6_000, 'subscription');
    // A kept row: 'unpaid', not set to end, name not let go (the sweep lets it go once the registration has been expired over 45 days).
    if (kept ? !(await keptUnpaidPayable(row, sub, deps)) : !isPaymentFailed(sub)) return {};
    let payUrl: string | null = null;
    if (kept || deps.openInvoiceUrl) {
      // Paying with no hosting plan would bill $39 for a site that is offline (resume-renewal answers plan-required): the plan comes first.
      const plan = deps.hasActivePlan
        ? await withTimeout(deps.hasActivePlan(row.site_slug), 6_000, 'hosting plan').catch((e: any) => {
          console.error(`[web-domain] ${row.original_transaction_id}: hosting plan lookup failed (no pay link):`, e?.code || e?.message || e);
          return null;
        })
        : false;
      if (plan === false) return { paymentFailed: true, planRequired: true };
      if (plan !== true) return { paymentFailed: true };
      payUrl = await withTimeout(kept ? latestInvoiceUrl(sub, deps) : deps.openInvoiceUrl!(subId), 6_000, 'open invoice').catch((e: any) => {
        console.error(`[web-domain] ${row.original_transaction_id}: open invoice lookup failed (no pay link):`, e?.code || e?.message || e);
        return null;
      });
    }
    return { paymentFailed: true, ...(typeof payUrl === 'string' && PAY_URL.test(payUrl) ? { payUrl } : {}) };
  } catch (e: any) {
    console.error(`[web-domain] ${row.original_transaction_id}: subscription lookup for the payment-failed check failed (status as before):`, e?.code || e?.message || e);
    return {};
  }
}

/** H160: resume-renewal on a hand-set-up web domain whose subscription's renewal payment failed. Off: false. */
export const resumeBlockedByFailedPayment = (row: Pick<DomainRow, 'state'>, sub: any): boolean =>
  webDomainFixesOn() && row.state === 'manual_live' && isPaymentFailed(sub);

/** H161: the search's results with every name an ios_domains row holds shown as taken. Off, or no repo: unchanged. Never throws. */
export async function markHeldTaken(results: SearchResult[], repo: Pick<DomainsRepo, 'byDomain'> | undefined, env: Record<string, string | undefined> = process.env): Promise<SearchResult[]> {
  if (!webDomainFixesOn(env) || !repo) return results;
  const open = results.filter((r) => r.available);
  if (!open.length) return results;
  try {
    const held = await withTimeout(Promise.all(open.map(async (r) => ((await repo.byDomain(r.domain)) ? r.domain : null))), 3_000, 'held names');
    const taken = new Set(held.filter((d): d is string => !!d));
    return taken.size ? results.map((r) => (taken.has(r.domain) ? { ...r, available: false, eligible: false } : r)) : results;
  } catch (e: any) {
    console.error('[domains/search] held-name lookup failed (results as Vercel gave them; the buy checks again):', e?.code || e?.message || e);
    return results;
  }
}
