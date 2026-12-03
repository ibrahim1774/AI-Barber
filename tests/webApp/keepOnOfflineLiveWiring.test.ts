// DOMAIN_KEEP_ON_OFFLINE (H56 / H22): the LIVE wiring of a kept domain's way back after a take offline.
// Real: liveWebPublishDeps().liftDomainRemoval (the web publish's lift), liveManualDeps().siteLive and liveWebSiteLive (the reconnect's
// "is the site live again" read). Mocked at the boundaries only: the domains table (supabaseDomains) and the database REST call (sbRest).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({
  liftOwnerRemoved: vi.fn(async (_slug: string) => {}),
  clearOwnerRemoved: vi.fn(async (_slug: string) => {}),
  sbRest: vi.fn(async (_path: string, _init?: unknown): Promise<unknown> => []),
}));
vi.mock('../../lib/ios/domainsRepo.js', async (orig) => ({
  ...(await orig<any>()),
  supabaseDomains: () => ({ liftOwnerRemoved: m.liftOwnerRemoved, clearOwnerRemoved: m.clearOwnerRemoved }),
}));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({ ...(await orig<any>()), sbRest: m.sbRest }));

import { liveWebPublishDeps } from '../../lib/webApp/publishFlow.js';
import { liveManualDeps, liveWebSiteLive } from '../../lib/webApp/domainManualEnv.js';

const SLUG = 'keep-cuts';
beforeEach(() => { m.liftOwnerRemoved.mockClear(); m.clearOwnerRemoved.mockClear(); m.sbRest.mockReset(); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('the web publish lifts the kept domain through the domains table', () => {
  it('liveWebPublishDeps().liftDomainRemoval runs liftOwnerRemoved for the slug (never the unfiltered clear)', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); // liveWebPublishDeps reads the Stripe mode (test key: nothing is called)
    const deps = liveWebPublishDeps();
    expect(typeof deps.liftDomainRemoval).toBe('function');
    await deps.liftDomainRemoval!(SLUG);
    expect(m.liftOwnerRemoved).toHaveBeenCalledTimes(1);
    expect(m.liftOwnerRemoved).toHaveBeenCalledWith(SLUG);
    expect(m.clearOwnerRemoved).not.toHaveBeenCalled();
  });
});

describe('the reconnect reads whether the web site is live again', () => {
  it('liveManualDeps().siteLive is liveWebSiteLive', () => {
    expect(liveManualDeps().siteLive).toBe(liveWebSiteLive);
  });

  it('liveWebSiteLive: true only for a published site that is not removed and not taken down', async () => {
    const row = { published_at: '2027-01-01T00:00:00.000Z', removed_at: null, taken_down_at: null };
    const cases: Array<[unknown, boolean]> = [
      [[row], true],
      [[{ ...row, removed_at: '2027-01-02T00:00:00.000Z' }], false],
      [[{ ...row, taken_down_at: '2027-01-02T00:00:00.000Z' }], false],
      [[{ ...row, published_at: null }], false],
      [[], false],
    ];
    for (const [answer, live] of cases) {
      m.sbRest.mockResolvedValueOnce(answer);
      expect(await liveWebSiteLive(SLUG)).toBe(live);
    }
    expect(m.sbRest).toHaveBeenCalledWith(`web_app_sites?slug=eq.${SLUG}&select=published_at,removed_at,taken_down_at&limit=1`, { timeoutMs: 5_000 });
  });

  it('liveWebSiteLive throws on a read with no result (the reconnect waits; never read as live or not live)', async () => {
    m.sbRest.mockResolvedValueOnce(null);
    await expect(liveWebSiteLive(SLUG)).rejects.toThrow('web_app_sites lookup returned no result');
    m.sbRest.mockRejectedValueOnce(new Error('db down'));
    await expect(liveWebSiteLive(SLUG)).rejects.toThrow('db down');
  });
});
