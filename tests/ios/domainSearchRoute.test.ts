// WEB_DOMAIN_FIXES (H161) through the real route: api/ios/domain/search.ts with the real runDomainSearch. Only the outside world is
// faked: Vercel (fakeRegistrar), the database (supabaseDomains / serviceClient) and the rate limiter.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fakeRegistrar } from './fakeRegistrar.js';
import { fakeDomainsRepo, blankRow } from './fakeDomainsRepo.js';

const h = vi.hoisted(() => ({
  vercel: null as any,
  repo: null as any,
  serviceClientThrows: false,
  serviceClient: null as any,
  supabaseDomains: null as any,
}));
h.serviceClient = vi.fn(() => { if (h.serviceClientThrows) throw new Error('Missing Supabase settings'); return { marker: 'db' }; });
h.supabaseDomains = vi.fn(() => h.repo);

vi.mock('../../lib/bookings/rateLimit.js', async (orig) => ({ ...(await orig<object>()), publicLimiter: { allow: async () => true } }));
vi.mock('../../lib/ios/vercelDomains.js', async (orig) => ({
  ...(await orig<object>()),
  liveVercelDomains: () => h.vercel,
  registrantContact: () => ({ firstName: 'A', lastName: 'B', email: 'a@b.co', phone: '+15555550100', address1: '1 Street', city: 'c', state: 's', zip: 'z', country: 'US' }),
}));
vi.mock('../../lib/ios/domainsRepo.js', async (orig) => ({ ...(await orig<object>()), supabaseDomains: (...a: any[]) => h.supabaseDomains(...a) }));
vi.mock('../../lib/bookings/repo.js', async (orig) => ({ ...(await orig<object>()), serviceClient: (...a: any[]) => h.serviceClient(...a) }));

import search from '../../api/ios/domain/search.js';

const T0 = 1_800_000_000_000;
const mkRes = () => {
  const res: any = { headers: {} as Record<string, string> };
  res.setHeader = vi.fn((k: string, v: string) => { res.headers[k] = v; });
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
async function post(q = 'freshcuts') {
  const res = mkRes();
  await search({ method: 'POST', headers: { 'x-real-ip': '1.2.3.4' }, query: {}, body: { q } } as any, res);
  const code = res.status.mock.calls.at(-1)?.[0];
  const body = res.json.mock.calls.at(-1)?.[0];
  return { code, body, fresh: body?.results?.find((r: any) => r.domain === 'freshcuts.com') };
}

describe('api/ios/domain/search: the held-name lookup (H161)', () => {
  beforeEach(() => {
    h.vercel = fakeRegistrar({ now: () => T0 }).api;
    // another web customer's paid order for freshcuts.com, still waiting to be set up by hand (Vercel still says available)
    h.repo = fakeDomainsRepo([blankRow({ original_transaction_id: 'stripe:sub_first', source: 'stripe', site_slug: 'first-shop', domain: 'freshcuts.com', state: 'awaiting_setup', auto_renew: true })], () => T0);
    h.serviceClientThrows = false;
    h.serviceClient.mockClear();
    h.supabaseDomains.mockClear();
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('off: the name shows as Vercel says (available) and the database is never asked', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '');
    const r = await post();
    expect(r.code).toBe(200);
    expect(r.fresh).toEqual({ domain: 'freshcuts.com', available: true, eligible: true });
    expect(h.serviceClient).not.toHaveBeenCalled();
    expect(h.supabaseDomains).not.toHaveBeenCalled();
  });

  it('on: the route passes the database lookup and the held name comes back taken; the others are as Vercel says', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    const r = await post();
    expect(r.code).toBe(200);
    expect(r.fresh).toEqual({ domain: 'freshcuts.com', available: false, eligible: false });
    expect(h.supabaseDomains).toHaveBeenCalledWith({ marker: 'db' });
    expect(r.body.results.filter((x: any) => x.domain !== 'freshcuts.com').every((x: any) => x.available)).toBe(true);
  });

  it('on: a database set-up error answers 200 with the results as Vercel gave them (never an error for an Apple caller)', async () => {
    vi.stubEnv('WEB_DOMAIN_FIXES', '1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.serviceClientThrows = true;
    const r = await post();
    expect(h.serviceClient).toHaveBeenCalled();
    expect(r.code).toBe(200);
    expect(r.fresh).toEqual({ domain: 'freshcuts.com', available: true, eligible: true });
  });
});
