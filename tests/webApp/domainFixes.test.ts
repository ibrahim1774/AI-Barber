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
