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
import { DAY_MS, MINUTE_MS, abuseStore } from '../lib/abuseLimits.js';
import { UPLOAD_IP_LIMIT, UPLOAD_LIMITED, UPLOAD_LIMITED_DAY, uploadLimit } from '../lib/uploadLimits.js';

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
    // Review round 3: requests of 20 names make no per-name count either. Eight from one address (160 names, more than
    // the 120 a minute the switch would allow) all pass, with 20 URLs each.
    const ip2 = freshIp();
    for (let k = 0; k < 8; k++) {
      const r = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: Array.from({ length: 20 }, (_, i) => `off-${k}-${i}-ab12cd.jpg`) }, ip2);
      expect(r.code, `request ${k + 1}`).toBe(200);
      expect(r.body.urls).toHaveLength(20);
    }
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

// ---------- review round 1: the day limit, and one count per file name on get-upload-urls ----------

/** Counts a full day's allowance for `ip` on `route`, one minute window at a time, ending more than a minute ago. */
async function useUpDay(route: 'upload-image' | 'upload-urls', ip: string) {
  const { perMinute, perDay } = UPLOAD_IP_LIMIT;
  const minutes = Math.ceil(perDay / perMinute);
  const t0 = Date.now() - (minutes + 2) * MINUTE_MS;
  for (let m = 0; m < minutes; m++) {
    expect(await uploadLimit(route, ip, t0 + m * MINUTE_MS, Math.min(perMinute, perDay - m * perMinute))).toBeNull();
  }
}

describe('uploadLimit: the day limit', () => {
  it('1000 spread over minutes pass, the next is refused as "day" in a fresh minute, the next day passes; another address passes', async () => {
    const ip = freshIp();
    const t0 = Date.UTC(2026, 11, 2, 9, 0, 0);
    const { perMinute, perDay } = UPLOAD_IP_LIMIT;
    let n = 0;
    for (let m = 0; n < perDay; m++) {
      const count = Math.min(perMinute, perDay - n);
      expect(await uploadLimit('upload-urls', ip, t0 + m * MINUTE_MS, count)).toBeNull();
      n += count;
    }
    expect(await uploadLimit('upload-urls', ip, t0 + 20 * MINUTE_MS)).toBe('day');
    expect(await uploadLimit('upload-urls', freshIp(), t0 + 20 * MINUTE_MS)).toBeNull();
    expect(await uploadLimit('upload-image', ip, t0 + 20 * MINUTE_MS)).toBeNull(); // each route has its own count
    expect(await uploadLimit('upload-urls', ip, t0 + DAY_MS)).toBeNull();
  });
  it('a count of several stops at the first refusal and says which limit', async () => {
    const ip = freshIp();
    const t = Date.UTC(2026, 11, 2, 9, 0, 0);
    expect(await uploadLimit('upload-image', ip, t, UPLOAD_IP_LIMIT.perMinute + 5)).toBe('minute');
    expect(await uploadLimit('upload-image', ip, t + MINUTE_MS)).toBeNull();
  });
});

describe('UPLOAD_LIMITS=1: day limit and per-name counts on the routes', () => {
  beforeEach(() => {
    vi.stubEnv('UPLOAD_LIMITS', '1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.UTC(2026, 11, 2, 12, 0, 0)); // noon UTC: 12 hours left in the day window
  });
  afterEach(() => { vi.useRealTimers(); });

  it('upload-image and get-upload-urls over the day limit: 429 with the day wording and a Retry-After to the end of the UTC day; nothing stored or signed', async () => {
    for (const [route, h, body] of [
      ['upload-image', uploadImage, { siteId: 'fresh-cuts', filename: 'hero-d.jpg', base64: JPEG }],
      ['upload-urls', getUploadUrls, { siteId: 'ios-drafts/abc', filenames: ['d-ab12cd.jpg'] }],
    ] as const) {
      const ip = freshIp();
      await useUpDay(route, ip);
      saved.mockClear();
      signed.mockClear();
      const over = await call(h, body, ip);
      expect(over.code, route).toBe(429);
      expect(over.body, route).toEqual(UPLOAD_LIMITED_DAY);
      expect(over.headers['Retry-After'], route).toBe('43200');
      expect(saved).not.toHaveBeenCalled();
      expect(signed).not.toHaveBeenCalled();
    }
  });
  it('get-upload-urls counts each file name: six requests of 20 names use up the 120 a minute, the 7th is refused and nothing is signed', async () => {
    const ip = freshIp();
    const names = (k: number) => Array.from({ length: 20 }, (_, i) => `${k}-${i}-ab12cd.jpg`);
    for (let k = 0; k < UPLOAD_IP_LIMIT.perMinute / 20; k++) {
      const r = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: names(k) }, ip);
      expect(r.code).toBe(200);
      expect(r.body.urls).toHaveLength(20);
    }
    signed.mockClear();
    const over = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: names(99) }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(UPLOAD_LIMITED);
    expect(over.headers['Retry-After']).toBe('60');
    expect(signed).not.toHaveBeenCalled();
  });
  it('review round 2: a request whose first count passes but whose other names go over the minute limit is refused with nothing signed', async () => {
    const ip = freshIp();
    // 110 counts this minute: the up-front count of the next request (the 111th) passes, its names 2 to 10 fill the
    // minute and name 11 is refused, so the refusal comes from the per-name count.
    expect(await uploadLimit('upload-urls', ip, Date.now(), 110)).toBeNull();
    const hit = vi.spyOn(abuseStore, 'hit');
    signed.mockClear();
    exists.mockClear();
    const over = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: Array.from({ length: 20 }, (_, i) => `m-${i}-ab12cd.jpg`) }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(UPLOAD_LIMITED);
    expect(over.headers['Retry-After']).toBe('60');
    expect(signed).not.toHaveBeenCalled();
    expect(exists).not.toHaveBeenCalled();
    expect(hit.mock.calls.filter((c) => String(c[0]).startsWith('upload-urls:min:'))).toHaveLength(11); // stopped at the first refusal
  });
  it('review round 2: the same over the day limit: the day wording and a Retry-After to the end of the UTC day, nothing signed', async () => {
    const ip = freshIp();
    // 990 counts today, spread over minutes that have ended: the next request's up-front count (the 991st) passes in a
    // fresh minute, its names 2 to 10 fill the day and name 11 is refused.
    const { perMinute } = UPLOAD_IP_LIMIT;
    const t0 = Date.now() - 12 * MINUTE_MS;
    for (let n = 0, m = 0; n < 990; m++) {
      const count = Math.min(perMinute, 990 - n);
      expect(await uploadLimit('upload-urls', ip, t0 + m * MINUTE_MS, count)).toBeNull();
      n += count;
    }
    signed.mockClear();
    exists.mockClear();
    const over = await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: Array.from({ length: 20 }, (_, i) => `d-${i}-ab12cd.jpg`) }, ip);
    expect(over.code).toBe(429);
    expect(over.body).toEqual(UPLOAD_LIMITED_DAY);
    expect(over.headers['Retry-After']).toBe('43200');
    expect(signed).not.toHaveBeenCalled();
    expect(exists).not.toHaveBeenCalled();
  });
  it('a one-name request (every app build) counts once, as before: 120 one-name requests pass', async () => {
    const ip = freshIp();
    const hit = vi.spyOn(abuseStore, 'hit');
    for (let i = 0; i < UPLOAD_IP_LIMIT.perMinute; i++) expect((await call(getUploadUrls, { siteId: 'ios-drafts/abc', filenames: [`${i}-ab12cd.jpg`] }, ip)).code).toBe(200);
    expect(hit.mock.calls.filter((c) => String(c[0]).startsWith('upload-urls:min:'))).toHaveLength(UPLOAD_IP_LIMIT.perMinute);
  });
  it('the new answer is short enough for the app to show as written', () => {
    expect(UPLOAD_LIMITED_DAY.error.length).toBeLessThanOrEqual(140);
    expect(UPLOAD_LIMITED_DAY.error).not.toMatch(/minute/i);
  });
});
