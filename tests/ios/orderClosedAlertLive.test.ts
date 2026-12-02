// H57 (DOMAIN_KEEP_ON_OFFLINE=1): the LIVE wiring of the owner alert for a waiting domain order closed by a take offline.
// Real: liveRemoveDeps().releaseDomains -> releaseDomainsForRemoval -> onOrderClosed -> orderClosedAlert -> alertOwner.
// Mocked at the boundaries only: the domains table (supabaseDomains), Vercel (liveVercelDomains), the alert mail (alertOwner),
// and the modules liveRemoveDeps loads for other jobs (GCS, deploys, purchases).
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const SLUG = 'keep-cuts';
const DOMAIN = 'keepcuts.com';
const mocks = vi.hoisted(() => ({
  rows: new Map<string, any>(),
  alertOwner: vi.fn(async (_subject: string, _lines: string[]) => {}),
  removeProjectDomain: vi.fn(async () => 'absent'),
}));

vi.mock('../../lib/publishSite.js', () => ({ bucket: () => ({}), readPendingSite: async () => null, slugify: (s: string) => s }));
vi.mock('../../lib/siteSubpages.js', () => ({ findShopForSite: async () => null }));
vi.mock('../../lib/deploySite.js', () => ({ deployRenderedSite: vi.fn(async () => {}) }));
vi.mock('../../lib/ios/purchases.js', async (orig) => ({ ...(await orig<any>()), supabasePurchases: () => ({}) }));
vi.mock('../../lib/ios/vercelDomains.js', async (orig) => ({ ...(await orig<any>()), liveVercelDomains: () => ({ removeProjectDomain: mocks.removeProjectDomain }) }));
vi.mock('../../lib/webApp/emails.js', async (orig) => ({ ...(await orig<any>()), alertOwner: mocks.alertOwner }));
vi.mock('../../lib/ios/domainsRepo.js', async (orig) => ({
  ...(await orig<any>()),
  supabaseDomains: () => ({
    forSite: async (slug: string) => [...mocks.rows.values()].filter((r) => r.site_slug === slug).map((r) => ({ ...r })),
    get: async (k: string) => (mocks.rows.has(k) ? { ...mocks.rows.get(k) } : null),
    update: async (k: string, states: string[] | null, patch: any) => {
      const r = mocks.rows.get(k);
      if (!r || (states && !states.includes(r.state))) return null;
      const next = { ...r, ...patch };
      mocks.rows.set(k, next);
      return { ...next };
    },
    acquireLease: async () => 'lease',
    releaseLease: async () => {},
  }),
}));

import { liveRemoveDeps } from '../../lib/ios/removeSiteLive.js';

function waitingOrder() {
  mocks.rows.clear();
  mocks.rows.set('stripe:sub_w1', {
    original_transaction_id: 'stripe:sub_w1', source: 'stripe', site_slug: SLUG, domain: DOMAIN, state: 'awaiting_setup', failure_reason: null,
    simulated: false, alerts_sent: { 'manual-origin': '2026-11-01T00:00:00.000Z' }, detached_at: null, refunded_at: null,
  });
}

beforeEach(() => { mocks.alertOwner.mockClear(); mocks.removeProjectDomain.mockClear(); waitingOrder(); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('H57: liveRemoveDeps().releaseDomains alerts the owner through alertOwner', () => {
  it('switch on: a waiting order closed by the removal: alertOwner once, with the exact subject and lines', async () => {
    vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1');
    await liveRemoveDeps().releaseDomains(SLUG);
    expect(mocks.rows.get('stripe:sub_w1')).toMatchObject({ state: 'detached', failure_reason: 'owner-removed' });
    expect(mocks.alertOwner).toHaveBeenCalledTimes(1);
    expect(mocks.alertOwner).toHaveBeenCalledWith(`Domain order closed by take offline: ${DOMAIN}`, [
      'The owner took the site offline (or deleted the account) while this paid custom domain order was still waiting to be set up.',
      'The order is closed. The next domain sweep cancels the $39 subscription and refunds it in full, and the orders inbox gets "Domain order void". Do not buy the name.',
      'The server sends the owner no email about this refund.',
      `Domain: ${DOMAIN}`,
      `Site: ${SLUG}`,
      'Subscription: sub_w1',
    ]);
    // A repeat (the row is already closed) does not alert again.
    await liveRemoveDeps().releaseDomains(SLUG);
    expect(mocks.alertOwner).toHaveBeenCalledTimes(1);
  });

  it('switch off: the same removal sends no alert (as before)', async () => {
    await liveRemoveDeps().releaseDomains(SLUG);
    expect(mocks.rows.get('stripe:sub_w1')).toMatchObject({ state: 'detached', failure_reason: 'owner-removed' });
    expect(mocks.alertOwner).not.toHaveBeenCalled();
  });

  it('switch on: an alert that throws never fails the removal', async () => {
    vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1');
    mocks.alertOwner.mockRejectedValueOnce(new Error('mail down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(liveRemoveDeps().releaseDomains(SLUG)).resolves.toBeUndefined();
    expect(mocks.alertOwner).toHaveBeenCalledTimes(1);
    expect(mocks.rows.get('stripe:sub_w1')).toMatchObject({ state: 'detached', failure_reason: 'owner-removed' });
  });
});
