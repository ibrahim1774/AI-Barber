// H134: WEB_SAFE_TAKE_OFFLINE=1 keeps a web site's stored copy on the browser's take offline, so (as SAFE_TAKE_OFFLINE does for every site)
// no publish other than the owner's own may redeploy a REMOVED WEB site. With SAFE_TAKE_OFFLINE off only web_app_sites is checked; a removed
// Apple site is not (its copy is purged, as today). Setup copied from publishSiteRemoved.test.ts.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const store = new Map<string, string>();
// Generations, as GCS keeps them: the stored copy is written compare-and-set (e2e I1).
const gens = new Map<string, number>();
let gen = 0;
const notFound = () => Object.assign(new Error('not found'), { code: 404 });

vi.mock('@google-cloud/storage', () => ({
  Storage: class {
    bucket() {
      return {
        file: (name: string, opts: { generation?: number } = {}) => ({
          exists: async () => [store.has(name)],
          getMetadata: async () => {
            if (!store.has(name)) throw notFound();
            return [{ generation: String(gens.get(name)) }];
          },
          download: async () => {
            if (opts.generation != null && String(opts.generation) !== String(gens.get(name))) throw notFound();
            return [Buffer.from(store.get(name) ?? '')];
          },
          save: async (data: string, o: any = {}) => {
            const want = o?.preconditionOpts?.ifGenerationMatch;
            if (want != null && String(gens.get(name) ?? 0) !== String(want)) throw Object.assign(new Error('precondition'), { code: 412 });
            store.set(name, data);
            gens.set(name, ++gen);
          },
        }),
      };
    }
  },
}));

const deployRenderedSite = vi.fn(async (_args: any) => ({ deploymentUrl: 'https://x.vercel.app', uploadedImages: {} }));
vi.mock('../lib/deploySite.js', () => ({ deployRenderedSite: (a: any) => deployRenderedSite(a) }));
// A web site: no shop behind the slug (lib/siteSubpages.ts; a lookup error would fail the publish).
vi.mock('../lib/siteSubpages.js', async (orig) => ({ ...(await orig<object>()), findShopForSite: async () => null }));

const sbDb = vi.hoisted(() => ({ ios: [] as any[], web: [] as any[], fail: false }));
vi.mock('../lib/webApp/webAppServer.js', () => ({
  sbRest: async (path: string) => {
    if (sbDb.fail) throw new Error('supabase 500');
    const t = path.split('?')[0];
    const rows = t === 'ios_purchases' ? sbDb.ios : t === 'web_app_sites' ? sbDb.web : [];
    return path.includes('removed_at=not.is.null') ? rows.filter((r) => r.removed_at) : rows;
  },
}));

import { publishSite, writePendingSite, liveWebRemovedCheck } from '../lib/publishSite.js';

const pending: any = {
  siteId: 'fresh-cuts',
  siteData: {
    template: 'luxe',
    shopName: 'Fresh Cuts',
    area: 'Austin',
    phone: '555-0100',
    hero: { heading: 'Fresh Cuts', tagline: 'Sharp.', imageUrl: '' },
    about: { heading: 'About', description: ['Barbers.'], imageUrl: '' },
    services: [{ title: 'Fade', subtitle: 'Classic', description: 'A fade.', icon: 'scissors', imageUrl: '' }],
    contact: { address: '1 Main St', email: 'a@b.co' },
    gallery: [],
    craftImages: [],
    staff: [],
  },
  imageUrlMap: {},
};


beforeEach(() => {
  store.clear(); gens.clear(); deployRenderedSite.mockClear();
  process.env.GCS_BUCKET_NAME = 'b';
  process.env.GCS_CREDENTIALS = JSON.stringify({ project_id: 'p' });
  sbDb.ios = []; sbDb.web = []; sbDb.fail = false;
  vi.stubGlobal('fetch', vi.fn(async () => new Response('nothing', { status: 404 })));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('WEB_SAFE_TAKE_OFFLINE: a removed web site is never redeployed by a non-owner', () => {
  it('=1, removed web site, non-owner (admin, domain flow, sweep): refused, nothing deployed; the owner may publish', async () => {
    vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
    await writePendingSite('fresh-cuts', pending);
    sbDb.web = [{ removed_at: '2026-11-01' }];
    const out = await publishSite('fresh-cuts', { force: true });
    expect([out.ok, out.reason]).toEqual([false, 'site-removed']);
    expect(deployRenderedSite).not.toHaveBeenCalled();
    expect((await publishSite('fresh-cuts', { force: true, ownerPublish: true })).ok).toBe(true);
  });
  it('=1, a removed APPLE row only: not checked (deploys as today with SAFE_TAKE_OFFLINE off)', async () => {
    vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
    await writePendingSite('fresh-cuts', pending);
    sbDb.ios = [{ removed_at: '2026-11-01' }];
    expect((await publishSite('fresh-cuts', { force: true })).ok).toBe(true);
  });
  it('=1, read error: fails closed (removed-check-failed, nothing deployed)', async () => {
    vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', '1');
    await writePendingSite('fresh-cuts', pending);
    sbDb.fail = true;
    const out = await publishSite('fresh-cuts', { force: true });
    expect([out.ok, out.reason]).toEqual([false, 'removed-check-failed']);
    expect(deployRenderedSite).not.toHaveBeenCalled();
  });
  it('any other value: no lookup, deploys as today', async () => {
    for (const v of ['', 'true', '0']) {
      vi.stubEnv('WEB_SAFE_TAKE_OFFLINE', v);
      await writePendingSite('fresh-cuts', pending);
      sbDb.web = [{ removed_at: '2026-11-01' }];
      expect((await publishSite('fresh-cuts', { force: true })).ok, v).toBe(true);
    }
  });
  it('liveWebRemovedCheck reads web_app_sites only', async () => {
    sbDb.ios = [{ removed_at: '2026-11-01' }];
    expect(await liveWebRemovedCheck('fresh-cuts')).toBe(false);
    sbDb.web = [{ removed_at: '2026-11-01' }];
    expect(await liveWebRemovedCheck('fresh-cuts')).toBe(true);
  });
});
