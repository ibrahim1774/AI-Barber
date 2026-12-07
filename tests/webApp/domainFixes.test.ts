// WEB_DOMAIN_FIXES (lib/webApp/domainFixes.ts): the web custom-domain fixes. Off: every answer is today's.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { domainSaleRefusal } from '../../lib/webDomains.js';
import { runDomainSearch } from '../../lib/ios/domainFlow.js';
import { heldByOther, markHeldTaken } from '../../lib/webApp/domainFixes.js';
import { fakeRegistrar } from '../ios/fakeRegistrar.js';
import { fakeDomainsRepo, blankRow } from '../ios/fakeDomainsRepo.js';

const T0 = 1_800_000_000_000;
const CONTACT = { firstName: 'A', lastName: 'B', email: 'a@b.co', phone: '+15555550100', address1: '1 Street', city: 'c', state: 's', zip: 'z', country: 'US' };
const ON = { WEB_DOMAIN_FIXES: '1' };

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

/** Another web customer's paid order for freshcuts.com, still waiting to be set up by hand (nothing registered at Vercel yet). */
const waitingOrder = () => blankRow({ original_transaction_id: 'stripe:sub_first', source: 'stripe', site_slug: 'first-shop', domain: 'freshcuts.com', state: 'awaiting_setup', auto_renew: true });

function world(seed = [waitingOrder()]) {
  const clock = () => T0;
  const reg = fakeRegistrar({ now: clock });
  const repo = fakeDomainsRepo(seed, clock);
  return { reg, repo, flow: { repo, vercel: reg.api } };
}

describe('H161: a name another site holds is refused before any charge on the web', () => {
  it('off: today (Vercel says available, so the sale goes on and is refunded later)', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    const w = world();
    expect(await domainSaleRefusal(w.flow, 'second-shop', 'freshcuts.com', true)).toBeNull();
  });

  it('on, web sale: 409 "Domain is not available" (the answer the client already shows as taken)', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const w = world();
    expect(await domainSaleRefusal(w.flow, 'second-shop', 'freshcuts.com', true)).toEqual({ status: 409, body: { error: 'Domain is not available' } });
  });

  it('on, legacy dashboard sale (web false): unchanged', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const w = world();
    expect(await domainSaleRefusal(w.flow, 'second-shop', 'freshcuts.com')).toBeNull();
  });

  it('on: a lookup error is the existing 503 before any charge', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = world();
    w.repo.byDomain = vi.fn(async () => { throw new Error('db down'); });
    expect(await domainSaleRefusal(w.flow, 'second-shop', 'freshcuts.com', true)).toEqual({ status: 503, body: { error: 'Could not check the domain right now' } });
  });

  it('on: a free name nobody holds still sells; a simulated (test-mode) row never blocks', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const w = world([{ ...waitingOrder(), simulated: true }]);
    expect(await domainSaleRefusal(w.flow, 'second-shop', 'freshcuts.com', true)).toBeNull();
    expect(await domainSaleRefusal(w.flow, 'second-shop', 'othercuts.com', true)).toBeNull();
  });

  it('heldByOther: this site\'s own detached or manually ended name is left to the own-name rules; anything else of this site or another blocks', async () => {
    const own = (over: any) => fakeDomainsRepo([blankRow({ original_transaction_id: 'stripe:sub_old', source: 'stripe', site_slug: 'fresh-cuts', domain: 'freshcuts.com', ...over })]);
    expect(await heldByOther(own({ state: 'detached' }), 'fresh-cuts', 'freshcuts.com')).toBe(false);
    expect(await heldByOther(own({ state: 'transferred', transferred_by: 'manual-ended' }), 'fresh-cuts', 'freshcuts.com')).toBe(false);
    expect(await heldByOther(own({ state: 'transferred', transferred_by: 'support' }), 'fresh-cuts', 'freshcuts.com')).toBe(true);
    expect(await heldByOther(own({ state: 'detached' }), 'other-shop', 'freshcuts.com')).toBe(true);
    expect(await heldByOther(own({ state: 'transferred', transferred_by: 'manual-ended' }), 'other-shop', 'freshcuts.com')).toBe(true);
    expect(await heldByOther(own({ state: 'failed' }), 'other-shop', 'freshcuts.com')).toBe(false);
  });
});

describe('H161: the domain search shows a held name as taken', () => {
  const search = (w: ReturnType<typeof world>, repo?: any) => runDomainSearch({ q: 'freshcuts' }, { vercel: w.reg.api, contact: CONTACT, ...(repo ? { repo } : {}) } as any);
  const row = (r: any, d: string) => r.body.results.find((x: any) => x.domain === d);

  it('off: the name shows as Vercel says (available), even with a repo', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    const w = world();
    const r = await search(w, w.repo);
    expect(row(r, 'freshcuts.com')).toMatchObject({ available: true, eligible: true });
  });

  it('on: the held name is taken; the other names are unchanged', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const w = world();
    const before = await search(w);
    const r = await search(w, w.repo);
    expect(row(r, 'freshcuts.com')).toEqual({ domain: 'freshcuts.com', available: false, eligible: false });
    const others = (x: any) => x.body.results.filter((y: any) => y.domain !== 'freshcuts.com');
    expect(others(r)).toEqual(others(before));
  });

  it('on, without a repo (the route only passes one with the switch on): unchanged', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const w = world();
    expect(row(await search(w), 'freshcuts.com')).toMatchObject({ available: true });
  });

  it('on: a lookup error leaves the results as Vercel gave them (never an error answer)', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = world();
    const r = await search(w, { byDomain: async () => { throw new Error('db down'); } });
    expect(r.status).toBe(200);
    expect(row(r, 'freshcuts.com')).toMatchObject({ available: true });
  });

  it('on: a site\'s own manually ended name that was released shows as taken too (the search does not know the site; contract 8k); off: available', async () => {
    const ended = blankRow({ original_transaction_id: 'stripe:sub_old', source: 'stripe', site_slug: 'fresh-cuts', domain: 'freshcuts.com', state: 'transferred', transferred_by: 'manual-ended', auto_renew: false });
    const w = world([ended]); // nothing registered at the fake Vercel: the name was released
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    expect(row(await search(w, w.repo), 'freshcuts.com')).toMatchObject({ available: true });
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    expect(row(await search(w, w.repo), 'freshcuts.com')).toEqual({ domain: 'freshcuts.com', available: false, eligible: false });
  });

  it('markHeldTaken never asks about a name Vercel already shows as taken', async () => {
    const byDomain = vi.fn(async () => null);
    await markHeldTaken([{ domain: 'a.com', available: false, eligible: false }, { domain: 'b.com', available: true, eligible: true }], { byDomain }, ON);
    expect(byDomain).toHaveBeenCalledTimes(1);
    expect(byDomain).toHaveBeenCalledWith('b.com');
  });
});

describe('H161: a held-name lookup that cannot even start (no database settings) is caught by the fail-open check', () => {
  it('the search answers 200 with the results as Vercel gave them (Apple callers never get an error from it)', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { serviceClient } = await import('../../lib/bookings/repo.js');
    const { supabaseDomains } = await import('../../lib/ios/domainsRepo.js');
    let tried = 0;
    // the same lazy shape as api/ios/domain/search.ts heldRepo(): serviceClient() throws inside byDomain
    const repo = { byDomain: (d: string) => { tried++; return supabaseDomains(serviceClient()).byDomain(d); } };
    const w = world();
    const r = await runDomainSearch({ q: 'freshcuts' }, { vercel: w.reg.api, contact: CONTACT, repo } as any);
    expect(r.status).toBe(200);
    expect(tried).toBeGreaterThan(0);
    expect((r.body as any).results.find((x: any) => x.domain === 'freshcuts.com')).toMatchObject({ available: true });
  });
});

describe('H160: a web domain whose renewal payment failed is reported as such', () => {
  const NOW = Date.parse('2027-11-10T00:00:00Z');
  const PAST = '2027-11-01T00:00:00.000Z';
  const INVOICE = 'https://invoice.stripe.com/i/acct_1/test_abc';
  const liveRow = (over: any = {}) => blankRow({
    original_transaction_id: 'stripe:sub_dom', source: 'stripe', site_slug: 'fresh-cuts', domain: 'freshcuts.com', state: 'manual_live',
    auto_renew: false, paid_until: PAST, alerts_sent: { 'manual-origin': '2026-11-01T00:00:00.000Z' }, linked_at: '2026-11-02T00:00:00.000Z', ...over,
  });
  const pastDue = { id: 'sub_dom', customer: 'cus_1', status: 'past_due', cancel_at_period_end: false, current_period_end: Math.floor(Date.parse('2028-11-01T00:00:00Z') / 1000) };
  const deps = (sub: any = pastDue, url: string | null | Error = INVOICE, plan: boolean | Error = true) => ({
    getSubscription: vi.fn(async () => { if (sub instanceof Error) throw sub; return sub; }),
    openInvoiceUrl: vi.fn(async () => { if (url instanceof Error) throw url; return url; }),
    hasActivePlan: vi.fn(async (_slug: string) => { if (plan instanceof Error) throw plan; return plan; }),
  });
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});

  it('off: nothing added and Stripe is not asked', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    const d = deps();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    expect(await paymentFailedFields(liveRow(), d, NOW)).toEqual({});
    expect(d.getSubscription).not.toHaveBeenCalled();
    expect(d.hasActivePlan).not.toHaveBeenCalled();
  });

  it('on: past_due gives paymentFailed and the open invoice page; unpaid (Stripe gave up: the server treats it as ended) adds nothing', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    let d = deps();
    expect(await paymentFailedFields(liveRow(), d, NOW)).toEqual({ paymentFailed: true, payUrl: INVOICE });
    expect(d.getSubscription).toHaveBeenCalledWith('sub_dom');
    expect(d.hasActivePlan).toHaveBeenCalledWith('fresh-cuts');
    expect(d.openInvoiceUrl).toHaveBeenCalledWith('sub_dom');
    d = deps({ ...pastDue, status: 'unpaid' });
    expect(await paymentFailedFields(liveRow(), d, NOW)).toEqual({});
    expect(d.hasActivePlan).not.toHaveBeenCalled();
    expect(d.openInvoiceUrl).not.toHaveBeenCalled();
  });

  it('on: no active hosting plan (or no plan check wired): planRequired instead of the pay link; a plan lookup error: no link, no claim', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    quiet();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    let d = deps(pastDue, INVOICE, false);
    expect(await paymentFailedFields(liveRow(), d, NOW)).toEqual({ paymentFailed: true, planRequired: true });
    expect(d.openInvoiceUrl).not.toHaveBeenCalled();
    const { hasActivePlan: _absent, ...noPlanCheck } = deps();
    expect(await paymentFailedFields(liveRow(), noPlanCheck, NOW)).toEqual({ paymentFailed: true, planRequired: true });
    expect(noPlanCheck.openInvoiceUrl).not.toHaveBeenCalled();
    d = deps(pastDue, INVOICE, new Error('supabase 500'));
    expect(await paymentFailedFields(liveRow(), d, NOW)).toEqual({ paymentFailed: true });
    expect(d.openInvoiceUrl).not.toHaveBeenCalled();
    // The plan is not asked when nothing failed
    for (const sub of [{ ...pastDue, status: 'active' }, { ...pastDue, status: 'canceled' }, { ...pastDue, status: 'unpaid' }, null]) {
      d = deps(sub);
      expect(await paymentFailedFields(liveRow(), d, NOW)).toEqual({});
      expect(d.hasActivePlan).not.toHaveBeenCalled();
    }
  });

  it('on: no pay link when there is no open invoice, it is not a Stripe invoice page, or the lookup fails', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    quiet();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    for (const url of [null, 'https://evil.example/pay', 'http://invoice.stripe.com/i/x', new Error('stripe 500')]) {
      expect(await paymentFailedFields(liveRow(), deps(pastDue, url), NOW)).toEqual({ paymentFailed: true });
    }
    expect(await paymentFailedFields(liveRow(), { getSubscription: async () => pastDue }, NOW)).toEqual({ paymentFailed: true });
  });

  it('on: Stripe is not asked when the row does not look that way; a cancelled (plan-ended) or active sub adds nothing; a Stripe error adds nothing', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    quiet();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    const notAsked: any[] = [
      { auto_renew: true }, { state: 'live' }, { state: 'awaiting_setup' },
      { refunded_at: PAST }, { source: 'apple', original_transaction_id: '1000' }, { alerts_sent: { 'renewal-off-customer': PAST } },
    ];
    for (const over of notAsked) {
      const d = deps();
      expect(await paymentFailedFields(liveRow(over), d, NOW)).toEqual({});
      expect(d.getSubscription).not.toHaveBeenCalled();
    }
    // The paid date is not a condition (review round 1): Stripe can move the period forward before the charge fails, so a paid date
    // still ahead, or none, is asked too and a past_due subscription is still reported.
    for (const over of [{ paid_until: '2027-12-01T00:00:00.000Z' }, { paid_until: '2028-11-01T00:00:00.000Z' }, { paid_until: null }]) {
      const d = deps();
      expect(await paymentFailedFields(liveRow(over), d, NOW)).toEqual({ paymentFailed: true, payUrl: INVOICE });
      expect(d.getSubscription).toHaveBeenCalledWith('sub_dom');
    }
    expect(await paymentFailedFields(null, deps(), NOW)).toEqual({});
    for (const sub of [{ ...pastDue, status: 'canceled' }, { ...pastDue, status: 'active' }, null, new Error('stripe 500')]) {
      expect(await paymentFailedFields(liveRow(), deps(sub), NOW)).toEqual({});
    }
  });

  const authorize = async (siteId: unknown, auth: unknown) =>
    auth === 'Bearer owner' && siteId === 'fresh-cuts' ? { ok: true, target: 'fresh-cuts' } : { ok: false, status: 403 as const, error: 'not-authorized' };
  const panel = (sub: any = pastDue, plan = true) => {
    const repo = fakeDomainsRepo([liveRow()]);
    const setRenewal = vi.fn(async () => ({ ok: true, status: 200, data: {} }));
    const d = deps(sub);
    return { setRenewal, deps: { authorize, flow: { repo }, getSubscription: d.getSubscription, openInvoiceUrl: d.openInvoiceUrl, createPortalSession: vi.fn(), setRenewal, hasActivePlan: async () => plan } as any };
  };

  it('status: off is today\'s body; on keeps the state and adds the two fields', async () => {
    const { webDomainPanelStatus } = await import('../../lib/webDomains.js');
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    const off = await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', panel().deps, () => NOW);
    expect(off).toEqual({ status: 200, body: { domain: 'freshcuts.com', state: `cancelled-until:${PAST}`, paidUntil: PAST, autoRenew: false, url: 'https://freshcuts.com' } });
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const on = await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', panel().deps, () => NOW);
    expect(on).toEqual({ status: 200, body: { ...off.body, paymentFailed: true, payUrl: INVOICE } });
    // no active hosting plan: no pay link, the plan comes first (as resume-renewal's plan-required)
    const noPlan = await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', panel(pastDue, false).deps, () => NOW);
    expect(noPlan).toEqual({ status: 200, body: { ...off.body, paymentFailed: true, planRequired: true } });
    // unpaid (Stripe gave up): today's body
    expect(await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', panel({ ...pastDue, status: 'unpaid' }).deps, () => NOW)).toEqual(off);
  });

  it('resume-renewal: off is 409 not-resumable (today); on is 409 payment-failed; Stripe is never written', async () => {
    const { webDomainRenewal } = await import('../../lib/webDomains.js');
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    let p = panel();
    expect(await webDomainRenewal('resume-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW)).toEqual({ status: 409, body: { error: 'not-resumable' } });
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    p = panel();
    expect(await webDomainRenewal('resume-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW)).toEqual({ status: 409, body: { error: 'payment-failed' } });
    expect(p.setRenewal).not.toHaveBeenCalled();
    // cancel-renewal keeps today's answer
    expect(await webDomainRenewal('cancel-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW)).toEqual({ status: 409, body: { error: 'not-active' } });
    // unpaid (Stripe gave up) keeps today's not-resumable with the switch on
    p = panel({ ...pastDue, status: 'unpaid' });
    expect(await webDomainRenewal('resume-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW)).toEqual({ status: 409, body: { error: 'not-resumable' } });
    expect(p.setRenewal).not.toHaveBeenCalled();
  });
});

describe('H56 x H160: a kept hand-set-up domain whose subscription is unpaid can be paid (DOMAIN_KEEP_ON_OFFLINE=1)', () => {
  const NOW = Date.parse('2027-11-10T00:00:00Z');
  const PAST = '2027-11-01T00:00:00.000Z';
  const INVOICE = 'https://invoice.stripe.com/i/acct_1/test_abc';
  const keptRow = (over: any = {}) => blankRow({
    original_transaction_id: 'stripe:sub_dom', source: 'stripe', site_slug: 'fresh-cuts', domain: 'freshcuts.com', state: 'detached',
    failure_reason: 'owner-removed', auto_renew: false, paid_until: PAST, alerts_sent: { 'manual-origin': '2026-11-01T00:00:00.000Z' },
    linked_at: '2026-11-02T00:00:00.000Z', detached_at: '2027-02-01T00:00:00.000Z', ...over,
  });
  const liveRow = (over: any = {}) => keptRow({ state: 'manual_live', failure_reason: null, detached_at: null, ...over });
  const sub = (status: string, over: any = {}) => ({ id: 'sub_dom', customer: 'cus_1', status, cancel_at_period_end: false, latest_invoice: 'in_latest', ...over, current_period_end: Math.floor(Date.parse('2028-11-01T00:00:00Z') / 1000) });
  const STALE = 'https://invoice.stripe.com/i/acct_1/STALE_older_open_invoice';
  const GONE_MS = 45 * 24 * 3600_000;
  /** registration: 'unheld' = the team does not hold the name, 'fresh' = expired recently, 'old' = expired over 45 days ago, 'error', 'absent' = no check wired */
  const deps = (status: string, reg: 'unheld' | 'fresh' | 'old' | 'error' | 'absent' = 'unheld', plan: boolean = true, subOver: any = {}, inv: any = { status: 'open', hosted_invoice_url: INVOICE }) => ({
    getSubscription: vi.fn(async () => sub(status, subOver)),
    openInvoiceUrl: vi.fn(async () => STALE),
    invoiceById: vi.fn(async (_id: string) => inv),
    hasActivePlan: vi.fn(async (_slug: string) => plan),
    ...(reg === 'absent' ? {} : {
      registrationLetGo: vi.fn(async (_d: string) => {
        if (reg === 'error') throw new Error('vercel 500');
        return reg === 'old';
      }),
    }),
  });
  const on = () => { vi.stubEnv('WEB_DOMAIN_FIXES', '1'); vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1'); vi.spyOn(console, 'error').mockImplementation(() => {}); };

  it('switch off (DOMAIN_KEEP_ON_OFFLINE unset or not exactly 1): unpaid adds nothing and Stripe is not asked', async () => {
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    for (const v of ['', '0', 'true']) {
      vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', v);
      const d = deps('unpaid');
      expect(await paymentFailedFields(keptRow(), d, NOW)).toEqual({});
      expect(d.getSubscription).not.toHaveBeenCalled();
    }
    // WEB_DOMAIN_FIXES off wins whatever the keep switch says
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1');
    expect(await paymentFailedFields(keptRow(), deps('unpaid'), NOW)).toEqual({});
  });

  it('switch on, kept unpaid: paymentFailed + the open invoice page (owner-removed or republished)', async () => {
    on();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    for (const failure_reason of ['owner-removed', 'owner-republished']) {
      const d = deps('unpaid');
      expect(await paymentFailedFields(keptRow({ failure_reason }), d, NOW)).toEqual({ paymentFailed: true, payUrl: INVOICE });
      expect(d.hasActivePlan).toHaveBeenCalledWith('fresh-cuts');
      expect(d.invoiceById).toHaveBeenCalledWith('in_latest');
      expect(d.openInvoiceUrl).not.toHaveBeenCalled(); // the kept path never takes "an" open invoice: only the latest
    }
    // a name the team never held or one expired only recently is still payable; the paid date is not a condition
    expect(await paymentFailedFields(keptRow(), deps('unpaid', 'fresh'), NOW)).toEqual({ paymentFailed: true, payUrl: INVOICE });
    expect(await paymentFailedFields(keptRow({ paid_until: '2028-11-01T00:00:00.000Z' }), deps('unpaid'), NOW)).toEqual({ paymentFailed: true, payUrl: INVOICE });
  });

  it('switch on, kept unpaid: planRequired without a hosting plan', async () => {
    on();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    const d = deps('unpaid', 'unheld', false);
    expect(await paymentFailedFields(keptRow(), d, NOW)).toEqual({ paymentFailed: true, planRequired: true });
    expect(d.invoiceById).not.toHaveBeenCalled();
  });

  it('switch on, kept unpaid: only the subscription\'s LATEST invoice, and only while open, is the pay link (an older open invoice never reactivates it)', async () => {
    on();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    // latest invoice is a draft / void / paid / unknown: paymentFailed, no payUrl (the stale open invoice from list is never used)
    for (const inv of [{ status: 'draft', hosted_invoice_url: INVOICE }, { status: 'void', hosted_invoice_url: INVOICE }, { status: 'paid', hosted_invoice_url: INVOICE }, null, { status: 'open' }, { status: 'open', hosted_invoice_url: 'https://evil.example/x' }]) {
      const d = deps('unpaid', 'unheld', true, {}, inv);
      expect(await paymentFailedFields(keptRow(), d, NOW), JSON.stringify(inv)).toEqual({ paymentFailed: true });
      expect(d.openInvoiceUrl).not.toHaveBeenCalled();
    }
    // no latest_invoice on the subscription, or an invoice lookup that throws
    expect(await paymentFailedFields(keptRow(), deps('unpaid', 'unheld', true, { latest_invoice: null }), NOW)).toEqual({ paymentFailed: true });
    const bad = deps('unpaid');
    bad.invoiceById.mockRejectedValue(new Error('stripe 500'));
    expect(await paymentFailedFields(keptRow(), bad, NOW)).toEqual({ paymentFailed: true });
    // an expanded latest_invoice object is used as it is, no second read
    const exp = deps('unpaid', 'unheld', true, { latest_invoice: { id: 'in_latest', status: 'open', hosted_invoice_url: INVOICE } });
    expect(await paymentFailedFields(keptRow(), exp, NOW)).toEqual({ paymentFailed: true, payUrl: INVOICE });
    expect(exp.invoiceById).not.toHaveBeenCalled();
    // no invoice dep wired
    const { invoiceById: _x, ...noInv } = deps('unpaid');
    expect(await paymentFailedFields(keptRow(), noInv, NOW)).toEqual({ paymentFailed: true });
  });

  it('switch on, kept unpaid set to end (cancel_at_period_end / cancel_at): nothing; a simulated row never asks Vercel; lookup errors fail closed and say so', async () => {
    on();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    for (const over of [{ cancel_at_period_end: true }, { cancel_at: 1900000000 }]) {
      const d = deps('unpaid', 'unheld', true, over);
      expect(await paymentFailedFields(keptRow(), d, NOW), JSON.stringify(over)).toEqual({});
      expect(d.registrationLetGo).not.toHaveBeenCalled();
    }
    // simulated: payable without any Vercel call, even with no registration check wired
    for (const reg of ['unheld', 'absent', 'error'] as const) {
      const d = deps('unpaid', reg);
      expect(await paymentFailedFields(keptRow({ simulated: true }), d, NOW), reg).toEqual({ paymentFailed: true, payUrl: INVOICE });
      if ('registrationLetGo' in d) expect((d as any).registrationLetGo).not.toHaveBeenCalled();
    }
    // a registration lookup that throws is logged as that, not as a subscription failure
    err.mockClear();
    expect(await paymentFailedFields(keptRow(), deps('unpaid', 'error'), NOW)).toEqual({});
    expect(String(err.mock.calls[0]?.[0])).toContain('registration lookup');
    expect(String(err.mock.calls[0]?.[0])).not.toContain('subscription lookup');
  });

  it('switch on: no pay link for a name let go, about to be let go, ended, refunded, or whose renewal the customer turned off', async () => {
    on();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    const never: any[] = [
      { state: 'failed', failure_reason: 'registration-expired', alerts_sent: { 'kept-unpaid-released': PAST } }, // released
      { state: 'failed', failure_reason: 'registration-expired' },
      { alerts_sent: { 'kept-unpaid-released': PAST } },
      { state: 'transferred', transferred_by: 'manual-ended' },
      { state: 'failed', refunded_at: PAST }, { refunded_at: PAST }, // refunded
      { failure_reason: null }, // detached by a lapse, not a kept row
      { linked_at: null }, // never set up: not kept
      { vercel_bought_at: PAST }, // bought by the machine: the sweep does not keep an unpaid one
      { alerts_sent: { 'kept-ended': PAST } }, { alerts_sent: { ended: PAST } }, // the orders inbox was told to let it lapse
      { alerts_sent: { 'renewal-off-customer': PAST } },
      { auto_renew: true },
      { source: 'apple', original_transaction_id: '1000' },
      { state: 'awaiting_setup' }, { state: 'live' },
      { state: 'manual_live' }, // a live domain's unpaid is still an ended one for the sweep
    ];
    for (const over of never) {
      const d = deps('unpaid');
      expect(await paymentFailedFields(keptRow(over), d, NOW), JSON.stringify(over)).toEqual({});
      expect(d.openInvoiceUrl).not.toHaveBeenCalled();
    }
    // the name's registration expired over 45 days ago: the sweep lets it go next pass; a failed or missing registration check: fail closed
    for (const reg of ['old', 'error', 'absent'] as const) {
      const d = deps('unpaid', reg);
      expect(await paymentFailedFields(keptRow(), d, NOW), reg).toEqual({});
      expect(d.openInvoiceUrl).not.toHaveBeenCalled();
    }
  });

  it('switch on: a kept row only reports unpaid (past_due, active, canceled, unknown add nothing); a live row only past_due (unchanged)', async () => {
    on();
    const { paymentFailedFields } = await import('../../lib/webApp/domainFixes.js');
    for (const status of ['past_due', 'active', 'canceled', 'incomplete']) {
      expect(await paymentFailedFields(keptRow(), deps(status), NOW), status).toEqual({});
    }
    expect(await paymentFailedFields(liveRow(), deps('unpaid'), NOW)).toEqual({});
    expect(await paymentFailedFields(liveRow(), deps('past_due'), NOW)).toEqual({ paymentFailed: true, payUrl: STALE });
    vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '');
    expect(await paymentFailedFields(liveRow(), deps('past_due'), NOW)).toEqual({ paymentFailed: true, payUrl: STALE }); // the live past_due path still uses its open-invoice lookup
  });

  const authorize = async (siteId: unknown, auth: unknown) =>
    auth === 'Bearer owner' && siteId === 'fresh-cuts' ? { ok: true, target: 'fresh-cuts' } : { ok: false, status: 403 as const, error: 'not-authorized' };
  const panel = (status: string, row = keptRow(), reg: { expiresAt: number } | null = null, subOver: any = {}) => {
    const repo = fakeDomainsRepo([row]);
    const setRenewal = vi.fn(async () => ({ ok: true, status: 200, data: {} }));
    const d = deps(status, 'unheld', true, subOver);
    const vercel = { lookup: vi.fn(async () => reg), projectDomain: vi.fn(async () => null), owned: vi.fn(async () => false) };
    return { setRenewal, vercel, deps: { authorize, flow: { repo, vercel, probeHttps: vi.fn(async () => ({})), now: () => NOW }, getSubscription: d.getSubscription, openInvoiceUrl: d.openInvoiceUrl, invoiceById: d.invoiceById, createPortalSession: vi.fn(), setRenewal, hasActivePlan: async () => true } as any };
  };

  it('status: off is today\'s body; on adds paymentFailed + payUrl to the kept row; a registration let go stays today\'s body', async () => {
    const { webDomainPanelStatus } = await import('../../lib/webDomains.js');
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '');
    const po = panel('unpaid');
    const off = await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', po.deps, () => NOW);
    // today's whole body: the kept row, paid date past, so 'expired'; nothing added; neither Stripe nor Vercel asked for the payment-failed check
    expect(off).toEqual({ status: 200, body: { domain: 'freshcuts.com', state: 'expired', paidUntil: PAST, autoRenew: false } });
    expect(po.deps.getSubscription).not.toHaveBeenCalled();
    expect(po.vercel.lookup).not.toHaveBeenCalled();
    on();
    const p = panel('unpaid');
    const res = await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW);
    expect(res.body).toMatchObject({ domain: 'freshcuts.com', paymentFailed: true, payUrl: INVOICE });
    expect(p.vercel.lookup).toHaveBeenCalledWith('freshcuts.com');
    const old = await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', panel('unpaid', keptRow(), { expiresAt: NOW - GONE_MS - 1000 }).deps, () => NOW);
    expect((old.body as any).paymentFailed).toBeUndefined();
    const recent = await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', panel('unpaid', keptRow(), { expiresAt: NOW - 5 * 24 * 3600_000 }).deps, () => NOW);
    expect(recent.body).toMatchObject({ paymentFailed: true, payUrl: INVOICE });
  });

  it('resume-renewal: kept unpaid is 404 with the keep switch off, 409 payment-failed with it on (Stripe never written); other kept answers unchanged', async () => {
    const { webDomainRenewal } = await import('../../lib/webDomains.js');
    const resume = (p: any) => webDomainRenewal('resume-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW);
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '');
    const offP = panel('unpaid');
    expect(await resume(offP)).toEqual({ status: 404, body: { error: 'no-domain-subscription' } });
    expect(offP.deps.getSubscription).not.toHaveBeenCalled();
    on();
    const p = panel('unpaid');
    expect(await resume(p)).toEqual({ status: 409, body: { error: 'payment-failed' } });
    expect(p.setRenewal).not.toHaveBeenCalled();
    // a kept row that is not unpaid, or is ended / released / refunded, keeps the 404
    expect(await resume(panel('active'))).toEqual({ status: 404, body: { error: 'no-domain-subscription' } });
    expect(await resume(panel('past_due'))).toEqual({ status: 404, body: { error: 'no-domain-subscription' } });
    expect(await resume(panel('unpaid', keptRow({ alerts_sent: { 'kept-ended': PAST } })))).toEqual({ status: 404, body: { error: 'no-domain-subscription' } });
    expect(await resume(panel('unpaid', keptRow({ state: 'failed', alerts_sent: { 'kept-unpaid-released': PAST } })))).toEqual({ status: 404, body: { error: 'no-domain-subscription' } });
    // a live row: past_due is payment-failed either way; unpaid stays not-resumable even with the keep switch on
    expect(await resume(panel('past_due', liveRow()))).toEqual({ status: 409, body: { error: 'payment-failed' } });
    expect(await resume(panel('unpaid', liveRow()))).toEqual({ status: 409, body: { error: 'not-resumable' } });
    vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '');
    expect(await resume(panel('past_due', liveRow()))).toEqual({ status: 409, body: { error: 'payment-failed' } });
    expect(await resume(panel('unpaid', liveRow()))).toEqual({ status: 409, body: { error: 'not-resumable' } });
  });

  it('status and resume agree: the exact 45-day boundary, flow.vercel absent, lookup throwing, a simulated row, a subscription set to end', async () => {
    const { webDomainPanelStatus, webDomainRenewal } = await import('../../lib/webDomains.js');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    on();
    const status = async (p: any) => (await webDomainPanelStatus({ siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW)).body as any;
    const resume = async (p: any) => (await webDomainRenewal('resume-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p.deps, () => NOW)).status;
    // exactly 45 days expired is not yet let go (the sweep's test is strictly less than); one ms more is
    for (const [expiresAt, payable] of [[NOW - GONE_MS, true], [NOW - GONE_MS - 1, false]] as const) {
      const p = panel('unpaid', keptRow(), { expiresAt });
      expect((await status(p)).paymentFailed === true, `status ${expiresAt}`).toBe(payable);
      expect(await resume(panel('unpaid', keptRow(), { expiresAt })), `resume ${expiresAt}`).toBe(payable ? 409 : 404);
    }
    // flow.vercel absent: fail closed on both
    const noVercel = panel('unpaid');
    delete noVercel.deps.flow.vercel;
    expect((await status(noVercel)).paymentFailed).toBeUndefined();
    const noVercel2 = panel('unpaid');
    delete noVercel2.deps.flow.vercel;
    expect(await resume(noVercel2)).toBe(404);
    // lookup throws
    const boom = panel('unpaid');
    boom.vercel.lookup.mockRejectedValue(new Error('vercel 500'));
    expect((await status(boom)).paymentFailed).toBeUndefined();
    const boom2 = panel('unpaid');
    boom2.vercel.lookup.mockRejectedValue(new Error('vercel 500'));
    expect(await resume(boom2)).toBe(404);
    // simulated row: no Vercel call at all, payable
    const sim = panel('unpaid', keptRow({ simulated: true }));
    expect((await status(sim)).paymentFailed).toBe(true);
    expect(sim.vercel.lookup).not.toHaveBeenCalled();
    const sim2 = panel('unpaid', keptRow({ simulated: true }));
    expect(await resume(sim2)).toBe(409);
    expect(sim2.vercel.lookup).not.toHaveBeenCalled();
    // subscription set to end: neither
    for (const over of [{ cancel_at_period_end: true }, { cancel_at: 1900000000 }]) {
      expect((await status(panel('unpaid', keptRow(), null, over))).paymentFailed).toBeUndefined();
      expect(await resume(panel('unpaid', keptRow(), null, over))).toBe(404);
    }
    // renewal on (auto_renew true) on the row: neither
    expect(await resume(panel('unpaid', keptRow({ auto_renew: true })))).toBe(404);
  });

  it('resume on a kept row: Stripe throwing or answering null is the old 404, never a 500; a rejected getSubscription is not surfaced', async () => {
    const { webDomainRenewal } = await import('../../lib/webDomains.js');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    on();
    const p1 = panel('unpaid');
    p1.deps.getSubscription = vi.fn(async () => { throw new Error('stripe 500'); });
    expect(await webDomainRenewal('resume-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p1.deps, () => NOW)).toEqual({ status: 404, body: { error: 'no-domain-subscription' } });
    const p2 = panel('unpaid');
    p2.deps.getSubscription = vi.fn(async () => null);
    expect(await webDomainRenewal('resume-renewal', { siteId: 'fresh-cuts' }, 'Bearer owner', p2.deps, () => NOW)).toEqual({ status: 404, body: { error: 'no-domain-subscription' } });
  });
});
