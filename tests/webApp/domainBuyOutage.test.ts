// H58, api/web-app/domain.ts: a sign-in outage (AUTH_OUTAGE_503=1) in the checks BEFORE a one-click buy charged nothing, so the
// 503 says charged: false. Every other action, and an outage once the buy itself is running, keeps today's 503 body.
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';

const m = vi.hoisted(() => ({
  oneClickCard: vi.fn(async () => ({ status: 200, body: { card: true } })),
  oneClickDomainPurchase: vi.fn(async (): Promise<any> => ({ status: 402, body: { error: 'no-card', fallback: true } })),
  createDomainCheckout: vi.fn(async () => ({ status: 200, body: { url: 'https://checkout.stripe.com/x' } })),
  purchaseDomain: vi.fn(async () => ({ status: 202, body: { state: 'registering' } })),
  webDomainPanelStatus: vi.fn(async () => ({ status: 200, body: { state: 'none' } })),
  webDomainRenewal: vi.fn(async () => ({ status: 200, body: { autoRenew: false } })),
  webDomainPortal: vi.fn(async () => ({ status: 200, body: { url: 'https://billing.stripe.com/p' } })),
}));
const f = vi.hoisted(() => ({ authDown: false }));
vi.mock('../../lib/webApp/priceGroup.js', () => ({ isFree: async () => false }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => {
  const real: any = await orig();
  return { ...real, callerFrom: async () => { if (f.authDown) throw new real.AuthUnavailableError('status 502'); return { id: 'u1', email: null }; } };
});
vi.mock('../../lib/webDomains.js', () => m);
vi.mock('../../lib/webApp/domainOneClick.js', () => ({ oneClickCard: m.oneClickCard, oneClickDomainPurchase: m.oneClickDomainPurchase }));
vi.mock('../../lib/webApp/domainOneClickLive.js', () => ({ liveOneClickDeps: () => ({}), livePanelDeps: () => ({}), webPlanOf: async () => ({ customer: 'cus_x' }) }));
vi.mock('../../lib/ios/domainLive.js', () => ({ liveWebDomainDeps: () => ({}) }));
vi.mock('../../lib/deployAuth.js', () => ({ authorizeSiteOwner: vi.fn(), liveDeployAuthDeps: () => ({}) }));
vi.mock('../../lib/ios/vercelDomains.js', () => ({ liveVercelDomains: () => null, registrantContact: () => null }));
vi.mock('../../lib/ios/domainsRepo.js', () => ({ supabaseDomains: () => ({}) }));
vi.mock('../../lib/bookings/repo.js', () => ({ serviceClient: () => ({}) }));

import handler from '../../api/web-app/domain.js';
import { AuthUnavailableError } from '../../lib/webApp/webAppServer.js';

const mkRes = () => {
  const res: any = { headers: {} };
  res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
  res.status = vi.fn(() => res); res.json = vi.fn(() => res); res.end = vi.fn(() => res);
  return res;
};
const call = async (body: any) => {
  const res = mkRes();
  await handler({ method: 'POST', headers: { origin: 'https://www.primebarber.org', authorization: 'Bearer t' }, body }, res);
  return res;
};

describe('api/web-app/domain: sign-in outage before a one-click buy (H58)', () => {
  afterAll(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv('WEB_APP_CHECKOUT', '1');
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'srk');
    f.authDown = false;
    Object.values(m).forEach((x) => x.mockClear());
  });

  it('buy: the outage in the free-plan check answers 503 temporarily-unavailable with charged false; the buy never ran', async () => {
    f.authDown = true;
    const r = await call({ action: 'buy', siteId: 'fresh-cuts', domain: 'freshcuts.com' });
    expect(r.status).toHaveBeenCalledWith(503);
    expect(r.json).toHaveBeenCalledWith({ error: 'temporarily-unavailable', charged: false });
    expect(m.oneClickDomainPurchase).not.toHaveBeenCalled();
  });

  it('checkout and card: today\'s 503 body, no charged field', async () => {
    f.authDown = true;
    for (const action of ['checkout', 'card']) {
      const r = await call({ action, siteId: 'fresh-cuts', domain: 'freshcuts.com' });
      expect(r.status).toHaveBeenCalledWith(503);
      expect(r.json).toHaveBeenCalledWith({ error: 'temporarily-unavailable' });
    }
  });

  it('an outage thrown once the buy is running keeps today\'s body (it may follow a charge)', async () => {
    m.oneClickDomainPurchase.mockImplementationOnce(async () => { throw new AuthUnavailableError('status 502'); });
    const r = await call({ action: 'buy', siteId: 'fresh-cuts', domain: 'freshcuts.com' });
    expect(m.oneClickDomainPurchase).toHaveBeenCalledTimes(1);
    expect(r.status).toHaveBeenCalledWith(503);
    expect(r.json).toHaveBeenCalledWith({ error: 'temporarily-unavailable' });
  });
});
