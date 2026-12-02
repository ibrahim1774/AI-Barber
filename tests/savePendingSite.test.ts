import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const store = new Map<string, string>();
const deleted: string[] = [];
vi.mock('@google-cloud/storage', () => ({
  Storage: class {
    bucket() {
      return {
        file: (name: string) => ({
          save: async (data: string) => { store.set(name, data); },
          delete: async () => { deleted.push(name); store.delete(name); },
        }),
      };
    }
  },
}));

import { savePendingSite } from '../api/save-pending-site.js';

function res() {
  const r: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}

const deps = (bound: string[] | Error = [], published: string[] | Error = []) => ({
  isAppSlug: vi.fn(async (slug: string) => { if (bound instanceof Error) throw bound; return bound.includes(slug); }),
  isPublished: vi.fn(async (slug: string) => { if (published instanceof Error) throw published; return published.includes(slug); }),
});
const call = async (req: any, d = deps()) => { const r = res(); await savePendingSite(req, r, d); return r; };

beforeEach(() => {
  store.clear();
  deleted.length = 0;
  process.env.GCS_BUCKET_NAME = 'b';
  process.env.GCS_CREDENTIALS = JSON.stringify({ project_id: 'p' });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('api/save-pending-site', () => {
  it('web sites save as before', async () => {
    const r = await call({ method: 'POST', body: { siteId: 'web-shop', data: { siteId: 'web-shop', siteData: { shopName: 'W' } } } });
    expect(r).toMatchObject({ statusCode: 200, body: { ok: true } });
    expect(JSON.parse(store.get('pending-sites/web-shop.json')!).data.siteData.shopName).toBe('W');
  });

  it('never stores the server-only version fields a client sends', async () => {
    await call({ method: 'POST', body: { siteId: 'web-shop', data: {
      siteId: 'web-shop', siteData: {}, version: 999, editedBy: 'admin', editedAt: 'x', adminVersion: 999, note: 'n', deployedUrl: 'https://u',
    } } });
    const data = JSON.parse(store.get('pending-sites/web-shop.json')!).data;
    // deployedUrl is server-owned too: a client stamp told the sweeper a live site was not live.
    expect(data).toEqual({ siteId: 'web-shop', siteData: {} });
  });

  it('a published web site (stamped copy) → 409 site-published for POST and DELETE, nothing written or deleted', async () => {
    store.set('pending-sites/fresh-cuts.json', 'original');
    const d = deps([], ['fresh-cuts']);
    const post = await call({ method: 'POST', body: { siteId: 'fresh-cuts', data: { siteData: { shopName: 'phish' }, deployedUrl: 'https://nothing.example' } } }, d);
    expect(post).toMatchObject({ statusCode: 409, body: { ok: false, error: 'site-published' } });
    const del = await call({ method: 'DELETE', body: { siteId: 'fresh-cuts' } }, d);
    expect(del.statusCode).toBe(409);
    expect(store.get('pending-sites/fresh-cuts.json')).toBe('original');
    expect(deleted).toEqual([]);
  });

  it('a failed read of the stored copy refuses (503), never writes', async () => {
    const r = await call({ method: 'POST', body: { siteId: 'fresh-cuts', data: { siteData: {} } } }, deps([], new Error('gcs down')));
    expect(r).toMatchObject({ statusCode: 503, body: { ok: false, error: 'lookup-failed' } });
    expect(store.size).toBe(0);
  });

  it('POST and DELETE on an iOS app slug → 409 slug-taken, nothing written or deleted', async () => {
    const d = deps(['fade-lab']);
    const post = await call({ method: 'POST', body: { siteId: 'fade-lab', data: { siteData: {} } } }, d);
    expect(post).toMatchObject({ statusCode: 409, body: { ok: false, error: 'slug-taken' } });
    const del = await call({ method: 'DELETE', body: { siteId: 'Fade-Lab' } }, d);
    expect(del).toMatchObject({ statusCode: 409, body: { error: 'slug-taken' } });
    expect(d.isAppSlug).toHaveBeenCalledWith('fade-lab');
    expect(store.size).toBe(0);
    expect(deleted).toEqual([]);
  });

  it('a failed lookup refuses (503) rather than risk overwriting an app site', async () => {
    const r = await call({ method: 'POST', body: { siteId: 'web-shop', data: { siteData: {} } } }, deps(new Error('db down')));
    expect(r).toMatchObject({ statusCode: 503, body: { ok: false, error: 'lookup-failed' } });
    expect(store.size).toBe(0);
    const d = await call({ method: 'DELETE', body: { siteId: 'web-shop' } }, deps(new Error('db down')));
    expect(d.statusCode).toBe(503);
    expect(deleted).toEqual([]);
  });

  it('writes, deletes and checks one canonical key: the object the server reads (review finding 1)', async () => {
    const S = 'a'.repeat(45) + '-bcd';
    const d = deps([], [S]);
    // The 50-character client slug ends with a dash; the published check and the write both use S.
    const r = await call({ method: 'POST', body: { siteId: S + '-', data: { siteData: {} } } }, d);
    expect(r.statusCode).toBe(409);
    expect(d.isPublished).toHaveBeenCalledWith(S);
    const r2 = await call({ method: 'POST', body: { siteId: 'Web_Shop', data: { siteData: {} } } });
    expect(r2.statusCode).toBe(200);
    expect([...store.keys()]).toEqual(['pending-sites/web-shop.json']);
  });

  it('a 500 carries a fixed message, never the error text', async () => {
    delete process.env.GCS_CREDENTIALS;
    process.env.GCP_SERVICE_ACCOUNT_JSON = '{not json';
    const r = await call({ method: 'POST', body: { siteId: 'web-shop', data: { siteData: {} } } });
    delete process.env.GCP_SERVICE_ACCOUNT_JSON;
    expect(r).toMatchObject({ statusCode: 500, body: { ok: false, error: 'Internal error' } });
  });

  it('DELETE of a web site still works', async () => {
    const r = await call({ method: 'DELETE', body: { siteId: 'web-shop' } });
    expect(r.statusCode).toBe(200);
    expect(deleted).toEqual(['pending-sites/web-shop.json']);
  });
});

describe('api/save-pending-site: the shop logo', () => {
  const logoUrl = (folder: string, file = 'a1.png') => `https://storage.googleapis.com/b/${folder}/logo/${file}`;
  const body = (siteData: any, extra: any = {}) => ({ method: 'POST', body: { siteId: 'web-shop', data: { siteId: 'web-shop', siteData, ...extra } } });

  it('stores a logo in this site\'s own logo folder (inline URL, or the pending shape with the map)', async () => {
    const inline = await call(body({ shopName: 'W', logo: { url: logoUrl('web-shop'), w: 600, h: 200 } }));
    expect(inline.statusCode).toBe(200);
    const pending = await call(body({ shopName: 'W', logo: { url: 'uploaded', w: 600, h: 200 } }, { imageUrlMap: { logo: logoUrl('web-shop') } }));
    expect(pending.statusCode).toBe(200);
  });

  it('keeps headerShow "logo" / "name" (and the logo) as sent; any other value is dropped, not stored', async () => {
    const logo = { url: logoUrl('web-shop'), w: 600, h: 200 };
    const stored = () => JSON.parse(store.get('pending-sites/web-shop.json')!).data.siteData;
    for (const v of ['logo', 'name']) {
      expect((await call(body({ shopName: 'W', logo, headerShow: v }))).statusCode).toBe(200);
      expect(stored()).toMatchObject({ headerShow: v, logo });
    }
    for (const v of ['both', 'x', 5, null]) {
      expect((await call(body({ shopName: 'W', logo, headerShow: v }))).statusCode, String(v)).toBe(200);
      expect('headerShow' in stored(), String(v)).toBe(false);
      expect(stored().logo).toEqual(logo);
    }
  });

  it('refuses a foreign host, another site\'s folder, a non-png/jpeg, bad w/h and a stray map entry; nothing is stored', async () => {
    for (const [siteData, extra] of [
      [{ logo: { url: 'https://evil.example.com/web-shop/logo/a.png', w: 5, h: 5 } }, {}],
      [{ logo: { url: logoUrl('other-shop'), w: 5, h: 5 } }, {}],
      [{ logo: { url: logoUrl('web-shop', 'a.svg'), w: 5, h: 5 } }, {}],
      [{ logo: { url: logoUrl('web-shop'), w: '5', h: 5 } }, {}],
      [{ logo: { url: 'uploaded', w: 5, h: 5 } }, { imageUrlMap: { logo: logoUrl('other-shop') } }],
      [{ logo: { url: 'uploaded', w: 5, h: 5 } }, {}],
      [{}, { imageUrlMap: { logo: logoUrl('web-shop') } }],
      [{ logo: { url: logoUrl('web-shop'), w: 5, h: 5 } }, { imageUrlMap: { logo: 'https://evil.example.com/x.png' } }],
      [{ logo: { url: logoUrl('web-shop'), w: 5, h: 5 } }, { imageUrlMap: { logo: logoUrl('other-shop') } }],
      [{ logo: { url: logoUrl('web-shop'), w: 5, h: 5 } }, { imageUrlMap: { logo: logoUrl('ios-drafts/draft-9') } }],
      [{ logo: { url: logoUrl('ios-drafts/draft-9'), w: 5, h: 5 } }, {}],
    ] as const) {
      store.clear();
      const r = await call(body({ shopName: 'W', ...siteData }, extra));
      expect(r.statusCode, JSON.stringify(siteData)).toBe(400);
      expect(store.size).toBe(0);
    }
  });

  it('a NEW long slug sharing another long slug\'s truncated address → 409 slug-taken; short and existing slugs unaffected', async () => {
    const A = 'masterkutz-upscale-barbershop-lounge-1504-palm-bay';
    const body = { siteId: A, data: { siteId: A, siteData: {} } };
    const clash = vi.fn(async () => true);
    const d = (g: number) => ({ ...deps(), readVersioned: async () => ({ pending: null, generation: g }), longNameClash: clash });
    expect(await call({ method: 'POST', body }, d(0))).toMatchObject({ statusCode: 409, body: { error: 'slug-taken' } });
    expect(store.size).toBe(0);
    // An existing copy (generation > 0) is never renamed or refused for this.
    expect((await call({ method: 'POST', body }, d(5))).statusCode).toBe(200);
    // A short slug never asks.
    clash.mockClear();
    expect((await call({ method: 'POST', body: { siteId: 'web-shop', data: { siteId: 'web-shop', siteData: {} } } }, d(0))).statusCode).toBe(200);
    expect(clash).not.toHaveBeenCalled();
    // A failed check lets the save through.
    const bad = { ...d(0), longNameClash: async () => { throw new Error('gcs'); } };
    expect((await call({ method: 'POST', body }, bad)).statusCode).toBe(200);
  });
});

describe('api/save-pending-site: ids that are not a site (H71, RECOVER_SITE_V2)', () => {
  const U = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
  const notSites = [U, U.toUpperCase(), 'custom-design-request', 'pre-publish', 'primebarber-landing', 'Custom Design Request', 'pending-sites', 'ios_drafts', 'admin-republish-runs'];
  afterEach(() => { delete process.env.RECOVER_SITE_V2; });

  it('switch on: an account-id (UUID), funnel or bucket-folder id is refused 400 for POST and DELETE, before any lookup; nothing stored or deleted', async () => {
    process.env.RECOVER_SITE_V2 = '1';
    for (const siteId of notSites) {
      const d = deps();
      const post = await call({ method: 'POST', body: { siteId, data: { siteId, siteData: { shopName: 'X' }, imageUrlMap: {} } } }, d);
      expect(post).toMatchObject({ statusCode: 400, body: { ok: false, error: 'Invalid siteId' } });
      const del = await call({ method: 'DELETE', body: { siteId } }, d);
      expect(del).toMatchObject({ statusCode: 400, body: { ok: false, error: 'Invalid siteId' } });
      expect(d.isAppSlug).not.toHaveBeenCalled();
      expect(d.isPublished).not.toHaveBeenCalled();
    }
    expect(store.size).toBe(0);
    expect(deleted).toEqual([]);
  });

  it('switch on: an ordinary shop slug (even one that contains a funnel word) saves as before', async () => {
    process.env.RECOVER_SITE_V2 = '1';
    for (const siteId of ['fresh-cuts', 'pre-publish-cuts', 'jos-cuts-ab12']) {
      expect(await call({ method: 'POST', body: { siteId, data: { siteId, siteData: {} } } })).toMatchObject({ statusCode: 200, body: { ok: true } });
    }
    expect([...store.keys()].sort()).toEqual(['pending-sites/fresh-cuts.json', 'pending-sites/jos-cuts-ab12.json', 'pending-sites/pre-publish-cuts.json']);
  });

  it('switch off: the same ids save as at b2692669', async () => {
    for (const siteId of [U, 'custom-design-request', 'pre-publish']) {
      expect(await call({ method: 'POST', body: { siteId, data: { siteId, siteData: {} } } })).toMatchObject({ statusCode: 200, body: { ok: true } });
    }
    expect(store.has(`pending-sites/${U}.json`)).toBe(true);
  });
});
