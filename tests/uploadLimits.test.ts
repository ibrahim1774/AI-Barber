// H171 (2026-12-01 review): the photo upload routes need no sign-in (old editor signed out, iPhone 1.0/1.1) and had no
// limit, took SVG, and signed URLs with no size cap. UPLOAD_LIMITS=1 adds per-address limits and the type and name
// checks; `sizeCap: true` is an opt-in signed size cap. No network: GCS and the limiter store are fakes.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { saved, exists, signed } = vi.hoisted(() => ({
  saved: vi.fn(async (_path: string, _buf: unknown, _opts: any) => {}),
  exists: vi.fn(async (_path: string) => false),
  signed: vi.fn(async (_path: string, _o?: any) => 'https://signed.example/put'),
}));
vi.mock('@google-cloud/storage', () => ({
  Storage: class {
    bucket() {
      return {
        file: (path: string) => ({
          save: (buf: unknown, opts: any) => saved(path, buf, opts),
          exists: async () => [await exists(path)],
          getSignedUrl: async (o: any) => [await signed(path, o)],
        }),
      };
    }
  },
}));
// api/get-upload-urls reads its credentials at module load, before the imports below run.
vi.hoisted(() => {
  process.env.GCP_SERVICE_ACCOUNT_JSON = JSON.stringify({ project_id: 'p' });
  process.env.GCS_BUCKET_NAME = 'bkt';
});
afterAll(() => { delete process.env.GCP_SERVICE_ACCOUNT_JSON; delete process.env.GCS_BUCKET_NAME; });

import uploadImage from '../api/upload-image.js';
import getUploadUrls from '../api/get-upload-urls.js';
import { abuseStore } from '../lib/abuseLimits.js';
import { UPLOAD_IP_LIMIT, UPLOAD_LIMITED } from '../lib/uploadLimits.js';

let ipSeq = 0;
/** A fresh address per test: the limiter windows live in module memory for the whole file. */
const freshIp = () => `192.0.2.${++ipSeq}`;
const mkRes = () => {
  const r: any = { code: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.end = () => r;
  return r;
};
const call = async (h: any, body: any, ip = freshIp()) => { const res = mkRes(); await h({ method: 'POST', headers: { 'x-real-ip': ip }, body }, res); return res; };
const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';
const svgUrl = (s: string) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
const SVG = svgUrl('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

beforeEach(() => {
  saved.mockReset().mockResolvedValue(undefined);
  exists.mockReset().mockResolvedValue(false);
  signed.mockClear();
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('UPLOAD_LIMITS off (unset): both routes as before', () => {
  it('no limiter call, no 429, and an SVG data URL or .svg name is still taken', async () => {
    const hit = vi.spyOn(abuseStore, 'hit');
    const ip = freshIp();
    for (let i = 0; i < UPLOAD_IP_LIMIT.perMinute + 5; i++) expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: `hero-${i}.jpg`, base64: JPEG }, ip)).code).toBe(200);
    expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: 'x.svg', base64: SVG }, ip)).code).toBe(200);
    expect(saved).toHaveBeenLastCalledWith('fresh-cuts/x.svg', expect.anything(), expect.objectContaining({ contentType: 'image/svg+xml' }));
    for (let i = 0; i < UPLOAD_IP_LIMIT.perMinute + 5; i++) expect((await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: [`${i}-ab12cd.jpg`] }, ip)).code).toBe(200);
    expect((await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: ['a.svg'] }, ip)).code).toBe(200);
    expect(hit).not.toHaveBeenCalled();
  });
});

describe('UPLOAD_LIMITS=1', () => {
  beforeEach(() => { vi.stubEnv('UPLOAD_LIMITS', '1'); });

  it('upload-image: 120 a minute per address, then 429 rate_limited with Retry-After; nothing saved; another address goes on', async () => {
    const ip = freshIp();
    for (let i = 0; i < UPLOAD_IP_LIMIT.perMinute; i++) expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: `hero-${i}.jpg`, base64: JPEG }, ip)).code).toBe(200);
    saved.mockClear();
    const over = await call(uploadImage, { siteId: 'fresh-cuts', filename: 'hero-x.jpg', base64: JPEG }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(UPLOAD_LIMITED);
    expect(over.headers['Retry-After']).toBe('60');
    expect(saved).not.toHaveBeenCalled();
    expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: 'hero-y.jpg', base64: JPEG })).code).toBe(200);
  });
  it('get-upload-urls: 120 a minute per address, then 429; nothing signed', async () => {
    const ip = freshIp();
    for (let i = 0; i < UPLOAD_IP_LIMIT.perMinute; i++) expect((await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: [`${i}-ab12cd.jpg`] }, ip)).code).toBe(200);
    signed.mockClear();
    const over = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: ['x-ab12cd.jpg'] }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(UPLOAD_LIMITED);
    expect(signed).not.toHaveBeenCalled();
  });
  it('an old-editor publish (25 photos at once, the burst it really sends) passes', async () => {
    const ip = freshIp();
    const all = await Promise.all(Array.from({ length: 25 }, (_, i) => call(uploadImage, { siteId: 'fresh-cuts', filename: `gallery-${i}-1730000000000.jpg`, base64: JPEG }, ip)));
    expect(all.every((r) => r.code === 200)).toBe(true);
  });
  it('upload-image refuses an SVG data URL (it can carry script) with the existing 400; nothing saved', async () => {
    const r = await call(uploadImage, { siteId: 'fresh-cuts', filename: 'hero-1.jpg', base64: SVG });
    expect(r.code).toBe(400);
    expect(r.body).toEqual({ error: 'Only images can be uploaded' });
    expect(saved).not.toHaveBeenCalled();
  });
  it('upload-image takes JPEG, PNG and WebP only; GIF, HEIC, BMP and others get the same 400', async () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp']) {
      expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: `a-${t.slice(6)}.jpg`, base64: `data:${t};base64,AAAA` })).code, t).toBe(200);
    }
    for (const t of ['image/gif', 'image/heic', 'image/bmp', 'image/x-icon', 'image/tiff']) {
      expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: 'b.jpg', base64: `data:${t};base64,AAAA` })).code, t).toBe(400);
    }
  });
  it('a plain base64 body (no data: prefix) is still stored as image/jpeg', async () => {
    expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: 'hero-2.jpg', base64: '/9j/4AAQ' })).code).toBe(200);
    expect(saved).toHaveBeenCalledWith('fresh-cuts/hero-2.jpg', expect.anything(), expect.objectContaining({ contentType: 'image/jpeg' }));
  });
  it('a .svg file name is refused on both routes with the existing 400s', async () => {
    const a = await call(uploadImage, { siteId: 'fresh-cuts', filename: 'logo.svg', base64: JPEG });
    expect(a.code).toBe(400);
    expect(a.body).toEqual({ error: 'Invalid siteId or filename' });
    const b = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: ['a1.jpg', 'a2.SVG'] });
    expect(b.code).toBe(400);
    expect(b.body).toEqual({ error: 'Invalid siteId or filenames' });
    expect(saved).not.toHaveBeenCalled();
    expect(signed).not.toHaveBeenCalled();
  });
  it('upload-image refuses more than 4 MB after decoding (413 too-large), takes 4 MB', async () => {
    const big = `data:image/jpeg;base64,${Buffer.alloc(4_000_001).toString('base64')}`;
    const r = await call(uploadImage, { siteId: 'fresh-cuts', filename: 'big.jpg', base64: big });
    expect(r.code).toBe(413);
    expect(r.body).toEqual({ error: 'too-large' });
    const ok = `data:image/jpeg;base64,${Buffer.alloc(4_000_000).toString('base64')}`;
    expect((await call(uploadImage, { siteId: 'fresh-cuts', filename: 'ok.jpg', base64: ok })).code).toBe(200);
  });
  it('the iPhone app\'s photo and logo requests are unchanged', async () => {
    const p = await call(getUploadUrls, { siteId: 'ios-drafts/abc-123', filenames: ['1730000000000-ab12cd.jpg'] });
    expect(p.code).toBe(200);
    expect(p.body).toEqual({ urls: [{ filename: '1730000000000-ab12cd.jpg', signedUrl: 'https://signed.example/put', publicUrl: 'https://storage.googleapis.com/bkt/ios-drafts/abc-123/1730000000000-ab12cd.jpg' }] });
    const l = await call(getUploadUrls, { siteId: 'ios-drafts/abc-123', filenames: ['1730000000000-ab12.png'], contentType: 'image/png', kind: 'logo' });
    expect(l.code).toBe(200);
    expect(signed.mock.calls.every((c) => c[1].extensionHeaders === undefined)).toBe(true);
  });
});

describe('get-upload-urls sizeCap (opt-in, no switch)', () => {
  it('sizeCap: true signs the 10 MB range header and returns it on every entry', async () => {
    const r = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: ['1-ab12cd.jpg', '2-ab12cd.jpg'], sizeCap: true });
    expect(r.code).toBe(200);
    const want = { 'x-goog-content-length-range': '0,10000000' };
    for (const u of r.body.urls) expect(u.headers).toEqual(want);
    expect(signed).toHaveBeenCalledTimes(2);
    for (const c of signed.mock.calls) expect(c[1]).toEqual(expect.objectContaining({ contentType: 'image/jpeg', extensionHeaders: want }));
  });
  it('without it (every shipped build) the URL is signed and answered exactly as before', async () => {
    for (const sizeCap of [undefined, false, 'true', 1]) {
      signed.mockClear();
      const r = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: ['3-ab12cd.jpg'], ...(sizeCap === undefined ? {} : { sizeCap }) });
      expect(r.code).toBe(200);
      expect(r.body.urls[0]).toEqual({ filename: '3-ab12cd.jpg', signedUrl: 'https://signed.example/put', publicUrl: 'https://storage.googleapis.com/bkt/ios-drafts/abc/3-ab12cd.jpg' });
      expect(Object.keys(signed.mock.calls[0][1]).sort()).toEqual(['action', 'contentType', 'expires', 'version']);
    }
  });
});
