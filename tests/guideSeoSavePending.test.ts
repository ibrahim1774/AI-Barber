// A visitor cannot switch the guide SEO stamp on through api/save-pending-site: the sweeper and the Stripe webhook render that copy with the switch never read, so the
// stamp must come from an owner publish only. The stored stamp (if any) is kept, the sent one is dropped.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.mock('@google-cloud/storage', () => ({
  Storage: class {
    bucket() {
      return { file: (name: string) => ({ exists: async () => [store.has(name)], download: async () => [Buffer.from(store.get(name) ?? '')], save: async (d: string) => { store.set(name, d); }, delete: async () => { store.delete(name); } }) };
    }
  },
}));
const deployRenderedSite = vi.fn(async (_a: any) => ({ deploymentUrl: 'https://fresh-cuts.vercel.app', uploadedImages: {}, projectName: 'fresh-cuts' }));
vi.mock('../lib/deploySite.js', () => ({ deployRenderedSite: (a: any) => deployRenderedSite(a) }));

import { savePendingSite } from '../api/save-pending-site.js';
import { publishSite } from '../lib/publishSite.js';

const res = () => { const r: any = { statusCode: 0, headers: {} }; r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; }; r.status = (c: number) => { r.statusCode = c; return r; }; r.json = (b: unknown) => { r.body = b; return r; }; r.end = () => r; return r; };
const svc = (title: string) => ({ title, subtitle: '', description: '', icon: 'scissors', imageUrl: '', price: '30' });
const siteData = (extra: Record<string, unknown> = {}) => ({
  template: 'luxe', shopName: 'Fresh Cuts', area: 'Austin, TX', phone: '(512) 555-0100', hero: { heading: 'Fresh Cuts', tagline: '', imageUrl: '' }, about: { heading: 'About', description: [], imageUrl: '' },
  services: ['Haircut', 'Skin Fade', 'Beard Trim'].map(svc), contact: { address: '1 Main St, Austin, TX 78701', email: '' }, gallery: [], craftImages: [], staff: [], reviews: [], hours: [{ day: 'Mon', open: '9', close: '5' }],
  pages: { order: [], hidden: [] }, ...extra,
});
const save = async (data: unknown, deps: Record<string, unknown> = {}) => { const r = res(); await savePendingSite({ method: 'POST', body: { siteId: 'fresh-cuts', data } }, r, { isAppSlug: async () => false, isPublished: async () => false, ...deps } as any); return r; };
const deployedPaths = async () => { deployRenderedSite.mockClear(); const out = await publishSite('fresh-cuts', { force: true, findShop: async () => null, siteBase: { projectDomains: async () => [], domainServing: async () => true, updateShop: async () => {}, readBase: async () => 'https://freshcuts.com' } as any, pathsStore: null }); expect(out.ok).toBe(true); return (deployRenderedSite.mock.calls[0][0].pages as { path: string }[]).map((p) => p.path); };

beforeEach(() => { store.clear(); process.env.GCS_BUCKET_NAME = 'b'; process.env.GCS_CREDENTIALS = JSON.stringify({ project_id: 'p' }); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); });

describe('save-pending-site -> publishSite', () => {
  it('a stamp sent by the visitor is dropped: the stored copy has none and the publish ships no guide page (the same site WITH a stamp does)', async () => {
    expect((await save({ siteId: 'fresh-cuts', siteData: siteData({ seoGuides: { v: 1, seed: 7 } }), imageUrlMap: {} })).statusCode).toBe(200);
    expect('seoGuides' in JSON.parse(store.get('pending-sites/fresh-cuts.json')!).data.siteData).toBe(false);
    expect((await deployedPaths()).some((p) => p.startsWith('guides/'))).toBe(false);
    // control: the very same copy with a stamp written by hand renders guides, so the assertion above is not vacuous
    store.set('pending-sites/fresh-cuts.json', JSON.stringify({ siteId: 'fresh-cuts', data: { siteId: 'fresh-cuts', siteData: siteData({ seoGuides: { v: 1, seed: 7 } }), imageUrlMap: {} } }));
    expect((await deployedPaths()).some((p) => p.startsWith('guides/'))).toBe(true);
  });
  it('the STORED stamp is kept when the visitor sends none or a different one', async () => {
    const stored = { v: 1, seed: 4, off: true };
    const readVersioned = async () => ({ pending: { siteId: 'fresh-cuts', siteData: siteData({ seoGuides: stored }) }, generation: 3 });
    for (const sent of [siteData(), siteData({ seoGuides: { v: 1, seed: 99 } })]) {
      await save({ siteId: 'fresh-cuts', siteData: sent, imageUrlMap: {} }, { readVersioned });
      expect(JSON.parse(store.get('pending-sites/fresh-cuts.json')!).data.siteData.seoGuides).toEqual(stored);
    }
  });
});
