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

  it('on: a site\'s own manually ended name that was released shows as taken too (the search does not know the site; contract 8j); off: available', async () => {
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
