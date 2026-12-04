// H137: "Take my website offline" deleted every Store product photo (ab-products/<shop id>/), although the shop and its products are kept.
// With TAKE_OFFLINE_KEEPS_PRODUCTS=1 a take offline (liveRemoveDeps({ takeOffline: true })) leaves that folder alone; account delete still empties it.
// Switch off: exactly as before (the take offline deletes it too). The bucket and the shop lookup are faked; deleteContent is the real code.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const g = vi.hoisted(() => ({ deleted: [] as string[], listed: [] as string[], shopLookups: 0 }));
const OBJECTS: Record<string, string[]> = {
  'fresh-cuts/': ['fresh-cuts/hero.jpg'],
  'ab-products/shop-1234-abcd/': ['ab-products/shop-1234-abcd/p1.jpg', 'ab-products/shop-1234-abcd/p2.jpg'],
  'pending-sites-history/fresh-cuts/': [],
  'pending-sites/': [],
};
vi.mock('../../lib/publishSite.js', () => ({
  slugify: (s: string) => s,
  readPendingSite: async () => null,
  bucket: () => ({
    name: 'bkt',
    getFiles: async ({ prefix }: { prefix: string }) => { g.listed.push(prefix); return [(OBJECTS[prefix] ?? []).map((name) => ({ name, metadata: {}, delete: async () => { g.deleted.push(name); } }))]; },
    file: (name: string) => ({ delete: async () => { g.deleted.push(name); } }),
  }),
}));
vi.mock('../../lib/siteSubpages.js', () => ({ findShopForSite: async () => { g.shopLookups++; return { id: 'shop-1234-abcd' }; } }));
vi.mock('../../lib/ios/purchases.js', () => ({ supabasePurchases: () => ({}) }));
vi.mock('../../lib/deploySite.js', () => ({ deployRenderedSite: async () => {} }));
vi.mock('../../lib/ios/domainsRepo.js', () => ({ supabaseDomains: () => ({}) }));
vi.mock('../../lib/ios/vercelDomains.js', () => ({ liveVercelDomains: () => ({}) }));
vi.mock('../../lib/ios/domainFlow.js', () => ({ projectFor: () => null, releaseDomainsForRemoval: async () => {} }));

import { liveRemoveDeps } from '../../lib/ios/removeSiteLive.js';

const products = () => g.deleted.filter((k) => k.startsWith('ab-products/'));

describe('H137: take offline and Store product photos', () => {
  beforeEach(() => { g.deleted.length = 0; g.listed.length = 0; g.shopLookups = 0; });
  afterEach(() => vi.unstubAllEnvs());

  it('switch on: a take offline deletes the site folder and the copy, never the product photos', async () => {
    vi.stubEnv('TAKE_OFFLINE_KEEPS_PRODUCTS', '1');
    await liveRemoveDeps({ takeOffline: true }).deleteContent('fresh-cuts');
    expect(products()).toEqual([]);
    expect(g.listed).not.toContain('ab-products/shop-1234-abcd/');
    expect(g.deleted).toContain('fresh-cuts/hero.jpg');
    expect(g.deleted).toContain('pending-sites/fresh-cuts.json');
  });

  it('switch on: account delete (no takeOffline) still deletes the product photos', async () => {
    vi.stubEnv('TAKE_OFFLINE_KEEPS_PRODUCTS', '1');
    await liveRemoveDeps().deleteContent('fresh-cuts');
    expect(products()).toEqual(['ab-products/shop-1234-abcd/p1.jpg', 'ab-products/shop-1234-abcd/p2.jpg']);
  });

  it('switch off (unset, or any value but 1): a take offline deletes the product photos as before', async () => {
    for (const v of ['', 'true', '0']) {
      g.deleted.length = 0; g.shopLookups = 0;
      vi.stubEnv('TAKE_OFFLINE_KEEPS_PRODUCTS', v);
      await liveRemoveDeps({ takeOffline: true }).deleteContent('fresh-cuts');
      expect(products(), v).toEqual(['ab-products/shop-1234-abcd/p1.jpg', 'ab-products/shop-1234-abcd/p2.jpg']);
      expect(g.shopLookups, v).toBe(1);
    }
  });
});
