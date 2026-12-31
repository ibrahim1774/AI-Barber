// "Start from Instagram": handle parsing, the profile mapping, limits, photo copying, the bio link, and the endpoint.
// NOTHING here reaches the network: Apify, Instagram, Linktree, the booking pages and the storage are all mocks, and an
// unrouted fetch throws.
// fixtures/instagram-profile.json: structure captured from one live run on 2026-12-30, then SANITIZED (the real keys and
// shapes; every value is made up; 4 of the 12 posts). That profile was not a business account, so its category was null
// and it had no phone or address key at all. BUSINESS below is therefore NOT captured: its field names come from
// PrimeHub's importer. A private and a missing profile were not captured either.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { config } from '../../api/import-scrape';
import { DAY_MS, abuseStore } from '../../lib/abuseLimits';
import { memoryStore, supabaseRateStore, withFallback } from '../../lib/bookings/rateLimit';
import { buildSiteFromScrape } from '../../lib/buildSiteFromScrape';
import { COPY_BUDGET_MS, copyImportPhotos, photoStorageConfigured } from '../../lib/copyImportPhotos';
import { isReservedSlug } from '../../lib/ios/reservedSlugs';
import {
  BIO_BUDGET_MS, DEFAULT_DAILY_CAP, HANDLE_PER_DAY, HANDLE_TRIES_PER_DAY, IP_PER_DAY, IP_PER_WINDOW, IP_WINDOW_MS, LIMITED_MESSAGES, PHOTOS_NOTE,
  cleanShopName, importInstagram, instagramDailyCap, type InstagramImportDeps,
} from '../../lib/instagramImport';
import { imageSize } from '../../lib/imageSize';
import { rehostFilename, type RehostDeps } from '../../lib/rehostImages';
import { runApifyActor, stripControlChars } from '../../lib/scrapers/apifyActor';
import { INSTAGRAM_ACTOR_TIMEOUT_MS, INSTAGRAM_ERRORS, mapInstagramProfile, parseInstagramHandle, phoneInBio, readInstagramProfile } from '../../lib/scrapers/instagram';
import { classifyBioLink, linksIn, pickBookingLink } from '../../lib/scrapers/linkInBio';
import { ScrapeError } from '../../lib/scrapers/types';
import { imageFolder } from '../../lib/uploadTarget';
import { fixture, html as page, stubFetch } from './helpers';

const live = () => JSON.parse(fixture('instagram-profile.json'))[0];
const BUSINESS = {
  isBusinessAccount: true, businessCategoryName: 'None,Barber Shop', businessPhoneNumber: '+15125550142',
  businessAddress: { city_name: 'Austin, Texas', street_address: '728 Franklin Ave', zip_code: '78702', latitude: 30.26, longitude: -97.71 },
};
const row = (over: object = {}) => ({ ...live(), ...BUSINESS, ...over });
const profile = (over: object = {}) => mapInstagramProfile([row(over)], 'fadelab.atx');
const BUCKET = 'https://storage.googleapis.com/test-bucket/';
const AVATAR = profile().avatar;
const POSTS = profile().postPhotos;
const copyOf = (src: string) => `${BUCKET}ig-imports/fadelab.atx/${rehostFilename(new URL(src).pathname)}`;
const BOOKING = 'https://booksy.com/en-us/123_fade-lab_barber-shop_1_austin';
const bookingShop = (over: object = {}) => ({
  shopName: 'Fade Lab on Booksy', area: 'Austin, TX', address: '1 Other St, Austin, TX', phone: '(512) 555-0199', description: 'Booksy text',
  hours: [{ day: 'Monday', open: '09:00', close: '18:00' }], services: [{ title: 'Skin Fade', price: '$35', duration: '45 min' }],
  photos: ['https://d2zdpiztbgorvt.cloudfront.net/a.jpg'], reviews: [{ author: 'Dee', rating: 5, comment: 'Clean fade every time' }],
  aggregateRating: { rating: 4.9, count: 80 }, staff: [], enriched: { phone: 'google', address: 'google' }, ...over,
}) as any;

function storage(over: Partial<RehostDeps> = {}) {
  const saved: string[] = [];
  const deps: RehostDeps = {
    // Different pictures have different bytes; none of these has a readable size.
    fetchImage: vi.fn(async (url: string) => ({ buffer: Buffer.from(url), contentType: 'image/jpeg' })),
    exists: async () => false,
    upload: async (folder, name) => { saved.push(`${folder}/${name}`); return `${BUCKET}${folder}/${name}`; },
    urlOf: (folder, name) => `${BUCKET}${folder}/${name}`,
    ...over,
  };
  return { deps, saved };
}
/** An import with every outside call replaced. */
function rig(over: Partial<InstagramImportDeps> = {}, photo: Partial<RehostDeps> = {}) {
  const s = storage(photo);
  const deps = {
    store: memoryStore(), apifyToken: 'test-token-not-real', placeLookup: null,
    readProfile: vi.fn(async () => profile({ externalUrl: '', externalUrls: [] })),
    photoDeps: async () => s.deps, fetchPage: vi.fn(async () => ({ html: '' })), scrapeBooking: vi.fn(async () => ({ platform: 'booksy', shop: bookingShop() })),
    now: () => 1_000_000_000_000, ...over,
  };
  return { deps, saved: s.saved, run: (url: unknown = '@fadelab.atx', ip = '203.0.113.9') => importInstagram(url, ip, deps) };
}

beforeEach(() => {
  vi.stubGlobal('fetch', async (u: any) => { throw new Error(`unrouted fetch in test: ${u}`); });
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('parseInstagramHandle', () => {
  it.each([
    ['@fadelab', 'fadelab'], ['fadelab', 'fadelab'], ['  @Fade.Lab_1 ', 'fade.lab_1'], ['fade.lab', 'fade.lab'], ['@fadelab.com', 'fadelab.com'],
    ['https://www.instagram.com/fadelab/', 'fadelab'], ['http://instagram.com/fadelab?igsh=abc%3D%3D&utm_source=qr', 'fadelab'],
    ['instagram.com/FadeLab', 'fadelab'], ['www.instagram.com/fadelab#x', 'fadelab'], ['m.instagram.com/fadelab', 'fadelab'], ['instagr.am/fadelab', 'fadelab'],
    ['https://www.instagram.com/fadelab/reels/', 'fadelab'], ['https://www.instagram.com/@fadelab', 'fadelab'], ['a'.repeat(30), 'a'.repeat(30)],
  ])('%j -> %j', (raw, want) => expect(parseInstagramHandle(raw)).toBe(want));

  it.each([
    '', '   ', '@', '@@fadelab', 'fade lab', 'fadelab!', 'fade-lab', 'a'.repeat(31), `@${'a'.repeat(31)}`, 'x'.repeat(5000),
    '.fade', 'fade.', 'fa..de', '.', '..', '@..', '@../../etc', 'fade/../../x', 'fade\\lab', 'fade\nlab', 'fade\u0000lab', 'fade%2Flab',
    'https://www.instagram.com/', 'instagram.com', 'fadelab.com', 'booksy.com',
    'https://www.instagram.com/p/CxYz123/', 'https://www.instagram.com/reel/CxYz123/', 'https://www.instagram.com/reels/CxYz/', 'https://instagram.com/tv/x',
    'https://www.instagram.com/fadelab/p/CxYz123/', 'https://www.instagram.com/fadelab/reel/CxYz123/', 'https://www.instagram.com/stories/fadelab/123/',
    'https://www.instagram.com/explore/', 'https://www.instagram.com/accounts/login/', 'https://www.instagram.com/share/abc',
    'https://evil.example/fadelab', 'https://evil.example/instagram.com/fadelab', 'https://instagram.com.evil.example/fadelab', 'https://notinstagram.com/fadelab',
    'https://instagram.com@evil.example/fadelab', 'https://user:pw@instagram.com/fadelab', 'https://instagram.com:8443/fadelab',
    'javascript:alert(1)', 'file:///etc/passwd', 'ftp://instagram.com/fadelab', 'https://www.instagram.com/f%61delab', 'https://www.instagram.com/fаdelab', // Cyrillic a
    null, undefined, 5, {}, ['@fadelab'],
  ])('refuses %j', (raw) => expect(parseInstagramHandle(raw)).toBeNull());
});

describe('mapInstagramProfile', () => {
  it('the captured shape as it is (not a business account): name, bio, link and photos; no category, phone or address', () => {
    const p = mapInstagramProfile([live()], 'fadelab.atx');
    expect(p).toMatchObject({ fullName: 'Fade Lab ATX', phone: '', area: '', address: '', links: ['http://fadelabatx.booksy.com/'] });
    expect(p).not.toHaveProperty('category');
    expect(classifyBioLink(p.externalUrl)).toEqual({ action: 'booking', url: 'https://fadelabatx.booksy.com/' });
    // One picture per post, a video's cover and a carousel's first picture included, whoever of the co-authors posted it.
    expect(p.postPhotos).toHaveLength(4);
    expect(p.postPhotos.join()).not.toMatch(/\.mp4|\.m4a|child/);
  });
  it('maps the fixture: name, bio, category, phone, address, links and photos (posts, then the profile picture apart, no video file)', () => {
    const p = profile();
    expect(p).toMatchObject({
      handle: 'fadelab.atx', profileUrl: 'https://www.instagram.com/fadelab.atx/', fullName: 'Fade Lab ATX', category: 'Barber Shop',
      phone: '(512) 555-0142', area: 'Austin, Texas', address: '728 Franklin Ave, Austin, Texas, 78702', externalUrl: 'http://fadelabatx.booksy.com/',
      links: ['http://fadelabatx.booksy.com/'],
    });
    expect(p.bio).toBe('Fades, tapers and beard work\nEast Austin ✂️\nBook below');
    expect(p.postPhotos.map((u) => new URL(u).pathname.split('/').pop())).toEqual(['two_n.heic', 'three_n.heic', 'four_n.jpg', 'one_n.jpg']);
    expect(p.avatar).toBe(live().profilePicUrlHD);
  });
  it('invents nothing when the business fields are missing', () => {
    const p = profile({ businessPhoneNumber: null, businessAddress: null, businessCategoryName: 'None', externalUrl: null, externalUrls: null });
    expect(p).toMatchObject({ phone: '', area: '', address: '', links: [] });
    expect(p).not.toHaveProperty('category');
    expect(p).not.toHaveProperty('externalUrl');
  });
  describe('post order', () => {
    const post = (n: string, type: string, owner: string | undefined, day: number) => ({ type, displayUrl: `https://cdn.example/${n}.jpg`, ownerUsername: owner, timestamp: `2026-12-${String(day).padStart(2, '0')}T12:00:00.000Z`, ...(type === 'Video' ? { videoUrl: 'https://cdn.example/v.mp4' } : {}) });
    const names = (latestPosts: any[]) => profile({ latestPosts }).postPhotos.map((u) => u.replace(/.*\/|\.jpg/g, ''));
    it('own images and carousels, own video covers, then posts of other accounts; newest first in each', () => {
      expect(names([
        post('collabVideo', 'Video', 'partner', 20), post('ownVideoNew', 'Video', 'FadeLab.atx', 19), post('ownOld', 'Image', 'fadelab.atx', 2),
        post('collabImage', 'Image', 'partner', 21), post('ownVideoOld', 'Video', 'fadelab.atx', 3), post('ownNew', 'Sidecar', 'fadelab.atx', 10),
      ])).toEqual(['ownNew', 'ownOld', 'ownVideoNew', 'ownVideoOld', 'collabImage', 'collabVideo']);
    });
    it('without an owner on every post, Instagram\'s own order is kept', () => {
      expect(names([post('a', 'Video', undefined, 1), post('b', 'Image', 'fadelab.atx', 2)])).toEqual(['a', 'b']);
    });
    it('the limits never drop the shop\'s own pictures for another account\'s or the booking page\'s', async () => {
      const latestPosts = [...Array.from({ length: 12 }, (_, i) => post(`collab${i}`, 'Image', 'partner', 28)), ...Array.from({ length: 5 }, (_, i) => post(`own${i}`, 'Image', 'fadelab.atx', 9 - i))];
      expect(names(latestPosts).slice(0, 6)).toEqual(['own0', 'own1', 'own2', 'own3', 'own4', 'collab0']);
      expect(names(latestPosts)).toHaveLength(12);
      const photos = Array.from({ length: 20 }, (_, i) => `https://booking.example/${i}.jpg`);
      const a: any = await rig({ readProfile: async () => profile({ latestPosts, externalUrl: BOOKING, externalUrls: [] }), scrapeBooking: async () => ({ platform: 'booksy', shop: bookingShop({ photos }) }) }).run();
      expect(a.body.photos).toHaveLength(20);
      expect(a.body.photos.slice(0, 5)).toEqual([0, 1, 2, 3, 4].map((i) => copyOf(`https://cdn.example/own${i}.jpg`)));
    });
  });
  it('takes at most 12 posts and only text fields that are text', () => {
    const p = profile({ latestPosts: Array.from({ length: 30 }, (_, i) => ({ displayUrl: `https://cdn.example/${i}.jpg` })), biography: { a: 1 }, fullName: 7 });
    expect(p.postPhotos).toHaveLength(12);
    expect(p).toMatchObject({ bio: '', fullName: '' });
  });
  it('a street address string (JSON) is read, and a city alone is never an address', () => {
    expect(profile({ businessAddress: '{"city_name":"Austin, Texas","street_address":null}' })).toMatchObject({ area: 'Austin, Texas', address: '' });
  });
  const code = (rows: any[]) => { try { mapInstagramProfile(rows, 'fadelab.atx'); return 'ok'; } catch (e) { return (e as ScrapeError).code; } };
  it('private, missing, empty and failed profiles map to their codes', () => {
    expect(code([row({ private: true })])).toBe('ig_private');
    expect(code([])).toBe('ig_not_found');
    expect(code([{ username: 'fadelab.atx', error: 'not_found', errorDescription: 'Page not found' }])).toBe('ig_not_found');
    expect(code([{ error: 'no_items' }])).toBe('ig_not_found');
    expect(code([{ username: 'fadelab.atx', error: 'blocked' }])).toBe('ig_unavailable');
    expect(code([row({ username: 'someoneelse' })])).toBe('ig_not_found'); // never another account's data
    expect(code([{ username: 'fadelab.atx', private: false, profilePicUrl: 'https://cdn.example/default.jpg', latestPosts: [] }])).toBe('ig_empty');
  });
});

describe('the Apify call', () => {
  it('one POST to the official actor with one username, the token in a header, control characters stripped', async () => {
    const calls: any[] = [];
    vi.stubGlobal('fetch', async (url: string, init: any) => { calls.push({ url, init }); return { status: 200, text: async () => JSON.stringify([row({ fullName: 'Fade' })]).replace('Fade"', 'Fa\u0001de"') }; });
    expect((await readInstagramProfile('fadelab.atx', 'SECRET')).fullName).toBe('Fade');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.apify.com/v2/acts/apify~instagram-profile-scraper/run-sync-get-dataset-items?clean=1&timeout=30');
    expect(JSON.parse(calls[0].init.body)).toEqual({ usernames: ['fadelab.atx'] });
    expect(calls[0].init.headers.Authorization).toBe('Bearer SECRET');
    expect(stripControlChars('a\u0000\tb\n\u001fc')).toBe('a\tb\nc');
  });
  it.each([['a failed status', { status: 402, text: async () => 'x' }], ['a body that is not JSON', { status: 200, text: async () => '<html>' }], ['an error object', { status: 200, text: async () => '{"error":{}}' }]])(
    '%s is ig_unavailable, never "not found", and the token is not logged', async (_n, reply) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.stubGlobal('fetch', async () => reply);
      await expect(readInstagramProfile('fadelab.atx', 'SECRET')).rejects.toMatchObject({ code: 'ig_unavailable' });
      expect(JSON.stringify(log.mock.calls)).not.toContain('SECRET');
    });
  it('stops waiting at the hard timeout', async () => {
    vi.stubGlobal('fetch', (_u: string, init: any) => new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))));
    await expect(runApifyActor({ actorId: 'a~b', input: {}, token: 't', timeoutMs: 20 })).rejects.toMatchObject({ reason: 'timeout' });
  });
});

describe('bio links', () => {
  it('classifies', () => {
    expect(classifyBioLink(BOOKING)).toEqual({ action: 'booking', url: BOOKING });
    expect(classifyBioLink('http://fadelab.booksy.com')).toEqual({ action: 'booking', url: 'https://fadelab.booksy.com/' });
    expect(classifyBioLink('linktr.ee/fadelab')).toEqual({ action: 'linkpage', url: 'https://linktr.ee/fadelab' });
    expect(classifyBioLink(`https://l.instagram.com/?u=${encodeURIComponent(BOOKING)}&e=AT0`)).toEqual({ action: 'booking', url: BOOKING });
    for (const x of ['https://booksy.com/', 'https://fadelab.example', 'https://notbooksy.com/x', 'mailto:a@b.co', 'javascript:alert(1)', 'https://u:p@booksy.com/x', '', null, 7]) {
      expect(classifyBioLink(x), String(x)).toEqual({ action: 'none' });
    }
  });
  it('finds the first supported booking page in anchors and in escaped page data, past logos and front pages', () => {
    const page = `<img src="https://booksy.com/logo.png"><a href="https://booksy.com/">b</a><a href="https://tiktok.com/@x">t</a>
      <script>{"links":[{"url":"https:\\/\\/book.squareup.com\\/appointments\\/abc?a=1\\u0026b=2"},{"url":"${BOOKING}"}]}</script>`;
    expect(pickBookingLink(page)).toBe('https://book.squareup.com/appointments/abc?a=1&b=2');
    expect(pickBookingLink('<a href="https://calendly.com/x">c</a>')).toBe('');
    expect(linksIn('')).toEqual([]);
  });
  // The page is a stranger's: a long run of punctuation must not stall the server. 30,000 (not 200,000) keeps a
  // regression from hanging the runner: a synchronous stall cannot be interrupted by a test timeout.
  const timed = (fn: () => unknown) => { const t = performance.now(); fn(); return performance.now() - t; };
  it('reads hostile punctuation runs quickly', () => {
    const one = `<a href="https://a.example/${'.'.repeat(30_000)}x">`;
    expect(timed(() => pickBookingLink(one)), 'one huge address').toBeLessThan(300);
    const many = `https://a.example/${'.,;'.repeat(600)}x `.repeat(200);
    expect(timed(() => pickBookingLink(many)), 'many long addresses').toBeLessThan(300);
  });
  it('trims trailing punctuation, skips over-long addresses and stops after 2,000 of them', () => {
    expect(linksIn('https://a.example/x.y.,; https://a.example/x.;,z')).toEqual(['https://a.example/x.y', 'https://a.example/x.;,z']);
    const at = `https://a.example/${'x'.repeat(2000 - 'https://a.example/'.length)}`;
    expect(linksIn(`${at}... ${at}y`)).toEqual([at]);
    const filler = 'https://a.example/ ';
    expect(pickBookingLink(filler.repeat(1999) + BOOKING)).toBe(BOOKING);
    expect(pickBookingLink(filler.repeat(2000) + BOOKING)).toBe('');
  });
});

describe('limits (always on)', () => {
  it('works with LOOKUP_LIMITS off; the numbers', () => {
    expect([IP_PER_WINDOW, IP_WINDOW_MS, IP_PER_DAY, HANDLE_PER_DAY, HANDLE_TRIES_PER_DAY, DEFAULT_DAILY_CAP]).toEqual([5, 600_000, 20, 3, 15, 150]);
    expect(instagramDailyCap({})).toBe(150);
    expect(instagramDailyCap({ INSTAGRAM_IMPORT_DAILY_CAP: '7' })).toBe(7);
  });
  const refused = (a: any, msg: string) => { expect(a.status).toBe(429); expect(a.body).toEqual({ error: msg, code: 'limited' }); expect(a.retryAfter).toBeGreaterThan(0); };

  it('per address: 5 in 10 minutes, then 429 with no actor call; the next window works; another address is not affected', async () => {
    let now = 1_000_000_200_000;
    const r = rig({ now: () => now });
    for (let i = 0; i < 5; i++) expect((await r.run(`@shop${i}`)).status).toBe(200);
    refused(await r.run('@shop9'), LIMITED_MESSAGES.soon);
    expect(r.deps.readProfile).toHaveBeenCalledTimes(5);
    expect((await r.run('@shop9', '203.0.113.10')).status).toBe(200);
    now += IP_WINDOW_MS;
    expect((await r.run('@shop8')).status).toBe(200);
  });
  it('per address: 20 a day', async () => {
    let now = 1_000_000_000_000;
    const r = rig({ now: () => now });
    for (let i = 0; i < 20; i++) { expect((await r.run(`@shop${i}`)).status).toBe(200); now += IP_WINDOW_MS / 2; }
    refused(await r.run('@shop99'), LIMITED_MESSAGES.day);
    expect(r.deps.readProfile).toHaveBeenCalledTimes(20);
  });
  it('per handle: failed reads never use up the 3; a good read after them works', async () => {
    const readProfile = vi.fn(async () => { throw new ScrapeError('x', 'ig_unavailable'); });
    const r = rig({ readProfile: readProfile as any });
    for (let i = 0; i < 6; i++) expect(((await r.run('@fadelab.atx', `203.0.113.${i}`)).body as any).code).toBe('ig_unavailable');
    r.deps.readProfile = vi.fn(async () => profile({ externalUrl: '', externalUrls: [] }));
    for (let i = 10; i < 13; i++) expect((await r.run('@fadelab.atx', `203.0.113.${i}`)).status).toBe(200);
    refused(await r.run('@fadelab.atx', '203.0.113.20'), LIMITED_MESSAGES.handle);
  });
  it('per handle: 15 tries a day whatever comes back, then no actor call; another handle still works', async () => {
    const readProfile = vi.fn(async () => { throw new ScrapeError('x', 'ig_private'); });
    const r = rig({ readProfile: readProfile as any });
    for (let i = 0; i < 15; i++) expect((await r.run('@fadelab.atx', `203.0.113.${i}`)).status).toBe(422);
    refused(await r.run('@fadelab.atx', '203.0.113.50'), LIMITED_MESSAGES.tries);
    expect(readProfile).toHaveBeenCalledTimes(15);
    expect((await r.run('@other', '203.0.113.50')).status).toBe(422);
  });
  it('failed reads still count for the address and for everyone', async () => {
    const fail = { readProfile: (async () => { throw new ScrapeError('x', 'ig_not_found'); }) as any };
    const r = rig(fail);
    for (let i = 0; i < 5; i++) await r.run(`@shop${i}`);
    refused(await r.run('@shop9'), LIMITED_MESSAGES.soon);
    vi.stubEnv('INSTAGRAM_IMPORT_DAILY_CAP', '1');
    const c = rig(fail);
    await c.run('@a', '203.0.113.1');
    refused(await c.run('@b', '203.0.113.2'), LIMITED_MESSAGES.cap);
  });
  it('the shared store reads the row ab_rate_hit writes, and falls back to memory when it is down', async () => {
    const eqs: any[] = [];
    const q: any = { select: () => q, eq: (...a: any[]) => { eqs.push(a); return q; }, maybeSingle: async () => ({ data: { hits: 2 }, error: null }) };
    expect(await supabaseRateStore({ from: (t: string) => { eqs.push(t); return q; } } as any).used('k', DAY_MS, 1_000_000_000_000)).toBe(2);
    expect(eqs).toEqual(['ab_rate_hits', ['key', 'k'], ['window_start', '2001-09-09T00:00:00.000Z']]);
    const down = withFallback(supabaseRateStore({ rpc: async () => ({ error: {} }), from: () => { throw new Error('down'); } } as any), memoryStore(), () => {});
    await down.hit('k', 3, DAY_MS, 1);
    expect(await down.used('k', DAY_MS, 1)).toBe(1);
  });
  it('per handle: 3 good reads a day from any address and in any spelling', async () => {
    const r = rig();
    for (const [i, u] of ['@fadelab.atx', 'FadeLab.ATX', 'https://instagram.com/fadelab.atx?x=1'].entries()) expect((await r.run(u, `203.0.113.${i}`)).status).toBe(200);
    refused(await r.run('@fadelab.atx', '203.0.113.50'), LIMITED_MESSAGES.handle);
    expect(r.deps.readProfile).toHaveBeenCalledTimes(3);
  });
  it('all together: INSTAGRAM_IMPORT_DAILY_CAP; 0 switches the import off', async () => {
    vi.stubEnv('INSTAGRAM_IMPORT_DAILY_CAP', '2');
    const r = rig();
    for (let i = 0; i < 2; i++) expect((await r.run(`@shop${i}`, `203.0.113.${i}`)).status).toBe(200);
    refused(await r.run('@shop3', '203.0.113.3'), LIMITED_MESSAGES.cap);
    expect(r.deps.readProfile).toHaveBeenCalledTimes(2);
    vi.stubEnv('INSTAGRAM_IMPORT_DAILY_CAP', '0');
    const off = rig();
    refused(await off.run(), LIMITED_MESSAGES.cap);
    expect(off.deps.readProfile).not.toHaveBeenCalled();
  });
  it('a refused address uses up neither the handle allowance nor the shared cap; a bad link or a missing token counts nothing', async () => {
    const seen: string[] = [];
    const store = { used: () => 0, hit: (k: string) => { seen.push(k); return !k.startsWith('instagram-import:10min'); } };
    expect((await rig({ store }).run()).status).toBe(429);
    expect(seen).toEqual(['instagram-import:10min:203.0.113.9']);
    seen.length = 0;
    expect(await rig({ store }).run('https://instagram.com/p/abc')).toMatchObject({ status: 422, body: { code: 'ig_invalid' } });
    expect(await rig({ store, apifyToken: '' }).run()).toMatchObject({ status: 422, body: { code: 'ig_unavailable' } });
    expect(seen).toEqual([]);
  });
});

describe('photos', () => {
  it('returns only our copies, posts first and the profile picture last, and no Instagram photo address anywhere in the answer', async () => {
    const r = rig();
    const a: any = await r.run();
    expect(a.body.photos).toHaveLength(5);
    expect(a.body.photos).toEqual([...POSTS, AVATAR].map(copyOf));
    for (const p of a.body.photos) expect(p.startsWith(`${BUCKET}ig-imports/fadelab.atx/rehost-`)).toBe(true);
    expect(JSON.stringify(a.body)).not.toMatch(/cdninstagram|oh=sig/);
    expect(a.body).not.toHaveProperty('photosNote');
  });
  it('the profile picture leads only when it is the only photo: another post or a booking photo goes first', async () => {
    const noPosts = async () => profile({ latestPosts: [], externalUrl: '', externalUrls: [] });
    const alone: any = await rig({ readProfile: noPosts }).run();
    expect(alone.body.photos).toEqual([copyOf(AVATAR)]);
    expect(alone.body).not.toHaveProperty('photosNote');
    const booked: any = await rig({ readProfile: async () => profile({ latestPosts: [], externalUrl: BOOKING, externalUrls: [] }) }).run();
    expect(booked.body.photos).toEqual([bookingShop().photos[0], copyOf(AVATAR)]);
    // First post fails to copy: the next post leads, not the profile picture.
    const a: any = await rig({}, { fetchImage: async (u) => { if (u === POSTS[0]) throw new Error('403'); return { buffer: Buffer.from(u), contentType: 'image/jpeg' }; } }).run();
    expect(a.body.photos).toEqual([POSTS[1], POSTS[2], POSTS[3], AVATAR].map(copyOf));
    const site = buildSiteFromScrape(a.body, 'https://www.instagram.com/fadelab.atx/').scraped;
    expect([site.hero.imageUrl, site.about.imageUrl]).toEqual([POSTS[1], POSTS[2]].map(copyOf));
  });
  it('a photo that fails is dropped, the rest keep their order', async () => {
    const r = rig({}, { fetchImage: async (u) => { if (/one_n/.test(u)) throw new Error('403'); return { buffer: Buffer.from(u), contentType: 'image/jpeg' }; }, upload: async (_f, n) => `${BUCKET}${n}` });
    const a: any = await r.run();
    expect(a.body.photos).toEqual([POSTS[0], POSTS[1], POSTS[2], AVATAR].map((u) => `${BUCKET}${rehostFilename(new URL(u).pathname)}`));
    expect(JSON.stringify(a.body)).not.toMatch(/cdninstagram/);
  });
  it.each<[string, Partial<InstagramImportDeps>, Partial<RehostDeps>]>([
    ['storage is not configured', { photoDeps: async () => null }, {}],
    ['storage cannot be opened', { photoDeps: async () => { throw new Error('bad credentials'); } }, {}],
    ['every upload fails', {}, { upload: async () => { throw new Error('403'); } }],
    ['the budget ends first', { copyBudgetMs: 20 }, { upload: () => new Promise(() => {}) }],
  ])('%s: the import works without photos and says so', async (_n, deps, photo) => {
    const a: any = await rig(deps, photo).run();
    expect(a.status).toBe(200);
    expect(a.body.photos).toEqual([]);
    expect(a.body.photosNote).toBe(PHOTOS_NOTE);
    expect(JSON.stringify(a.body)).not.toMatch(/cdninstagram/);
  });
  it('a profile with no pictures has no note', async () => {
    const a: any = await rig({ readProfile: async () => profile({ profilePicUrl: '', profilePicUrlHD: '', latestPosts: [], externalUrl: '', externalUrls: [] }) }).run();
    expect(a.body.photos).toEqual([]);
    expect(a.body).not.toHaveProperty('photosNote');
  });
  it('reuses a copy when Instagram signs the same picture again', async () => {
    const stored = new Set<string>();
    const s = storage({ exists: async (_f, n) => stored.has(n), upload: async (f, n) => { stored.add(n); return `${BUCKET}${f}/${n}`; } });
    const first = await copyImportPhotos('ig-imports/x', ['https://cdn.example/v/a.jpg?oh=1'], s.deps);
    expect(first.size).toBe(1);
    const second = await copyImportPhotos('ig-imports/x', ['https://cdn.example/v/a.jpg?oh=2'], s.deps);
    expect([...second.values()]).toEqual([...first.values()]);
    expect(s.deps.fetchImage).toHaveBeenCalledTimes(1);
  });
  it('13 at most; never an http, private or IP address; strict per-photo limits', async () => {
    const s = storage();
    expect(await copyImportPhotos('f', Array.from({ length: 30 }, (_, i) => `https://cdn.example/${i}.jpg`), s.deps)).toHaveProperty('size', 13);
    expect((s.deps.fetchImage as any).mock.calls[0][1]).toMatchObject({ timeoutMs: 8000, maxBytes: 6 * 1024 * 1024 });
    expect(await copyImportPhotos('f', ['http://cdn.example/a.jpg', 'https://169.254.169.254/x', 'https://localhost/a.jpg', 'junk'], s.deps)).toEqual(new Map());
  });
  it('needs the bucket name and a credential; the folder is closed to the public upload endpoints and to site slugs', () => {
    expect(photoStorageConfigured({ GCS_BUCKET_NAME: 'b', GCS_CREDENTIALS: '{}' })).toBe(true);
    expect(photoStorageConfigured({ GCS_BUCKET_NAME: 'b', GCP_SERVICE_ACCOUNT_JSON: '{}' })).toBe(true);
    expect(photoStorageConfigured({ GCS_BUCKET_NAME: 'b' })).toBe(false);
    expect(photoStorageConfigured({ GCS_CREDENTIALS: '{}' })).toBe(false);
    expect(imageFolder('ig-imports/fadelab')).toBeNull();
    expect(isReservedSlug('ig-imports')).toBe(true);
  });
});

describe('the bio link', () => {
  const withLink = (externalUrl: string, over: object = {}) => async () => profile({ externalUrl, externalUrls: [], ...over });

  it('a booking link: its services, hours, reviews and phone; Instagram keeps name, bio, address and post photos first', async () => {
    const r = rig({ readProfile: withLink(BOOKING) });
    const a: any = await r.run();
    expect(a.body.bioBooking).toEqual({ platform: 'booksy', url: BOOKING, imported: true });
    expect(a.body).toMatchObject({
      shopName: 'Fade Lab ATX', address: '728 Franklin Ave, Austin, Texas, 78702', phone: '(512) 555-0199', _platform: 'instagram',
      services: [{ title: 'Skin Fade', price: '$35', duration: '45 min' }], aggregateRating: { rating: 4.9, count: 80 }, enriched: { phone: 'google' },
    });
    expect(a.body.description).toMatch(/^Fades, tapers/);
    expect(a.body.hours).toHaveLength(1);
    expect(a.body.reviews).toHaveLength(1);
    expect(a.body.photos[0]).toContain(BUCKET);
    expect(a.body.photos.filter((u: string) => u.includes('cloudfront'))).toHaveLength(1); // ahead of the video covers
    expect(a.body.photos.at(-1)).toBe(copyOf(AVATAR));
    // No second paid run: the booking page is read without Apify.
    expect(r.deps.scrapeBooking).toHaveBeenCalledWith(BOOKING, { placeLookup: null });
  });
  it('uses the booking name, address and text only where Instagram has none', async () => {
    const a: any = await rig({ readProfile: withLink(BOOKING, { fullName: '', biography: '', businessAddress: null }) }).run();
    expect(a.body).toMatchObject({ shopName: 'Fade Lab on Booksy', address: '1 Other St, Austin, TX', description: 'Booksy text', enriched: { phone: 'google', address: 'google' } });
  });
  it('a Linktree page: opened once, the first booking link is imported', async () => {
    const r = rig({ readProfile: withLink('https://linktr.ee/fadelabatx'), fetchPage: vi.fn(async () => ({ html: `<a href="https://tiktok.com/@x">x</a><a href="${BOOKING}">Book</a>` })) });
    const a: any = await r.run();
    expect(r.deps.fetchPage).toHaveBeenCalledTimes(1);
    expect(a.body.bioBooking).toEqual({ platform: 'booksy', url: BOOKING, imported: true });
    expect(a.body.instagram.externalUrl).toBe('https://linktr.ee/fadelabatx');
  });
  it('a Linktree page with no booking link, another website, or no link: no bioBooking, nothing scraped', async () => {
    for (const link of ['https://linktr.ee/x', 'https://fadelab.example', '']) {
      const r = rig({ readProfile: withLink(link), fetchPage: async () => ({ html: '<a href="https://tiktok.com/@x">x</a>' }) });
      const a: any = await r.run();
      expect(a.status).toBe(200);
      expect(a.body).not.toHaveProperty('bioBooking');
      expect(a.body.services).toEqual([]);
      expect(r.deps.scrapeBooking).not.toHaveBeenCalled();
    }
  });
  it.each<[string, Partial<InstagramImportDeps>]>([
    ['refused', { scrapeBooking: async () => { throw new ScrapeError('no'); } }],
    ['too slow', { scrapeBooking: () => new Promise(() => {}), bioBudgetMs: 20 }],
  ])('a booking page that is %s never fails the import', async (_n, over) => {
    const a: any = await rig({ readProfile: withLink(BOOKING), ...over }).run();
    expect(a.status).toBe(200);
    expect(a.body.bioBooking).toEqual({ platform: 'booksy', url: BOOKING, imported: false });
    expect(a.body).toMatchObject({ shopName: 'Fade Lab ATX', phone: '(512) 555-0142', services: [], reviews: [], hours: [] });
    expect(a.body.photos).toHaveLength(5);
  });
  // The REAL booking adapters (only the network is stubbed): what a bio link gives without an Apify token.
  const booksyPage = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'HairSalon', name: 'Fade Lab', telephone: '+15125550199',
    address: { '@type': 'PostalAddress', streetAddress: '1 Other St', addressLocality: 'Austin', addressRegion: 'TX' },
    makesOffer: [{ '@type': 'Offer', price: '35', priceCurrency: 'USD', itemOffered: { '@type': 'Service', name: 'Skin Fade' } }],
    hasOfferCatalog: { '@type': 'OfferCatalog', itemListElement: [{ '@type': 'Offer', price: '35', priceCurrency: 'USD', itemOffered: { '@type': 'Service', name: 'Skin Fade' } }] },
  })}</script>`;
  it.each([
    ['booksy', BOOKING, booksyPage],
    ['glossgenius', 'https://fadelab.glossgenius.com/', fixture('glossgenius-solo.html')],
  ])('through the real %s reader, with no Apify call: services come back', async (platform, url, body) => {
    const net = stubFetch([page(new RegExp(platform), body)]);
    const { deps } = rig({ readProfile: withLink(url) });
    const { scrapeBooking: _fake, ...live } = deps;
    const a: any = await importInstagram('@fadelab.atx', '203.0.113.9', live);
    expect(a.body.bioBooking).toEqual({ platform, url, imported: true });
    expect(a.body.services.length).toBeGreaterThan(0);
    expect(a.body.shopName).toBe('Fade Lab ATX');
    expect(net.apify()).toHaveLength(0);
  });
  it('a Square page that needs a browser is not read (no second paid run): imported false', async () => {
    const url = 'https://book.squareup.com/appointments/abc123/location/L1/services';
    const net = stubFetch([page(/squareup\.com/, '<html><body><div id="root"></div></body></html>')]);
    const { deps } = rig({ readProfile: withLink(url) });
    const { scrapeBooking: _fake, ...live } = deps;
    const a: any = await importInstagram('@fadelab.atx', '203.0.113.9', live);
    expect(a.status).toBe(200);
    expect(a.body.bioBooking).toEqual({ platform: 'square', url, imported: false });
    expect(net.apify()).toHaveLength(0);
  });
  it('failure logs never carry an address', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const boom = (u: string) => { throw new Error(`failed ${u}?oh=sig`); };
    await rig({ readProfile: withLink(BOOKING), scrapeBooking: async (u: string) => boom(u) }, { fetchImage: async (u) => boom(u) }).run();
    expect(warn.mock.calls.length).toBeGreaterThan(1);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/https?:|oh=sig/);
  });
  it('a link page that cannot be opened: imported false', async () => {
    const a: any = await rig({ readProfile: withLink('https://linktr.ee/x'), fetchPage: async () => { throw new ScrapeError('no', 'fetch_failed'); } }).run();
    expect(a.body.bioBooking).toEqual({ platform: 'linktr.ee', url: 'https://linktr.ee/x', imported: false });
  });
});

describe('messages and budgets', () => {
  it('every message is at most 140 characters, with no dash and no exclamation mark', () => {
    for (const m of [...Object.values(INSTAGRAM_ERRORS), ...Object.values(LIMITED_MESSAGES), PHOTOS_NOTE]) {
      expect(m.length, m).toBeLessThanOrEqual(140);
      expect(m).not.toMatch(/[\u2013\u2014!]| - /);
    }
  });
  it('photos and the bio link run side by side, so the worst case is under a minute and inside maxDuration', () => {
    expect(INSTAGRAM_ACTOR_TIMEOUT_MS + Math.max(COPY_BUDGET_MS, BIO_BUDGET_MS)).toBeLessThanOrEqual(60_000);
    expect(config.maxDuration * 1000).toBeGreaterThan(80_000);
  });
  it('really side by side: neither waits for the other', async () => {
    const order: string[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    await rig(
      { readProfile: async () => profile({ externalUrl: BOOKING, externalUrls: [] }), scrapeBooking: async () => { order.push('bio'); release(); return { platform: 'booksy', shop: bookingShop() }; } },
      { fetchImage: async (url: string) => { await gate; order.push('photo'); return { buffer: Buffer.from(url), contentType: 'image/jpeg' }; } },
    ).run();
    expect(order[0]).toBe('bio');
  });
  it('logs the steps with the handle only', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await rig({ readProfile: async () => profile({ externalUrl: BOOKING }) }).run();
    const line = log.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(line).toMatch(/@fadelab\.atx ok photos=5\/5 booking=booksy:imported profile=\d+ms (photos|bio)=\d+ms (photos|bio)=\d+ms total=\d+ms/);
    expect(line).not.toMatch(/555|Franklin|203\.0\.113|Fade Lab/);
  });
});

describe('POST /api/import-scrape with source instagram', () => {
  const call = async (body: any, ip = '198.51.100.200') => {
    const res: any = { code: 0, out: null, headers: {} };
    res.status = (c: number) => { res.code = c; return res; };
    res.json = (j: any) => { res.out = j; return res; };
    res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
    await handler({ method: 'POST', body, headers: { 'x-real-ip': ip } } as any, res);
    return res;
  };
  const apify = (reply: () => any) => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (u: any) => { calls.push(String(u)); if (/api\.apify\.com/.test(String(u))) return { status: 200, text: async () => JSON.stringify(reply()) }; throw new Error(`unrouted fetch in test: ${u}`); });
    return calls;
  };
  beforeEach(() => {
    vi.stubEnv('APIFY_TOKEN', 'test-token-not-real'); vi.stubEnv('GCS_BUCKET_NAME', ''); vi.stubEnv('GOOGLE_PLACES_SERVER_KEY', ''); vi.stubEnv('GOOGLE_PLACES_KEY', ''); vi.stubEnv('LOOKUP_LIMITS', '');
    const store = memoryStore();
    vi.spyOn(abuseStore, 'hit').mockImplementation(async (...a) => store.hit(...a));
    vi.spyOn(abuseStore, 'used').mockImplementation(async (...a) => store.used(...a));
  });

  it('200 with the shared shape and the extra fields; no storage = no photos and a note', async () => {
    const calls = apify(() => [row({ externalUrl: '', externalUrls: [] })]);
    const r = await call({ url: 'https://instagram.com/fadelab.atx', source: 'instagram' });
    expect(r.code).toBe(200);
    expect(calls).toHaveLength(1);
    expect(r.out).toEqual({
      shopName: 'Fade Lab ATX', area: 'Austin, Texas', address: '728 Franklin Ave, Austin, Texas, 78702', phone: '(512) 555-0142',
      description: 'Fades, tapers and beard work\nEast Austin ✂️\nBook below', hours: [], aggregateRating: undefined, staff: [], services: [], photos: [], reviews: [],
      _platform: 'instagram',
      instagram: { handle: 'fadelab.atx', profileUrl: 'https://www.instagram.com/fadelab.atx/', fullName: 'Fade Lab ATX', bio: 'Fades, tapers and beard work\nEast Austin ✂️\nBook below', category: 'Barber Shop' },
      photosNote: PHOTOS_NOTE,
    });
  });
  it.each<[string, any, string]>([['private', [{ username: 'fadelab.atx', private: true }], 'ig_private'], ['missing', [], 'ig_not_found'], ['empty', [{ username: 'fadelab.atx' }], 'ig_empty']])(
    '%s profile -> 422', async (_n, rows, code) => {
      apify(() => rows);
      const r = await call({ url: '@fadelab.atx', source: 'instagram' });
      expect(r.code).toBe(422);
      expect(r.out).toEqual({ error: (INSTAGRAM_ERRORS as any)[code], code });
    });
  it('an empty address and a post link are ig_invalid; Apify down is ig_unavailable', async () => {
    const calls = apify(() => { throw new Error('down'); });
    for (const url of ['', undefined, 'https://www.instagram.com/p/abc/']) expect((await call({ url, source: 'instagram' })).out.code).toBe('ig_invalid');
    expect(calls).toHaveLength(0);
    expect(await call({ url: '@fadelab.atx', source: 'instagram' })).toMatchObject({ code: 422, out: { code: 'ig_unavailable' } });
  });
  it('over a limit: 429, code limited, Retry-After, and Apify is not called', async () => {
    const calls = apify(() => [row({ externalUrl: '', externalUrls: [] })]);
    for (let i = 0; i < 3; i++) expect((await call({ url: '@fadelab.atx', source: 'instagram' }, `198.51.100.${i}`)).code).toBe(200);
    const r = await call({ url: '@fadelab.atx', source: 'instagram' });
    expect(r.code).toBe(429);
    expect(r.out).toEqual({ error: LIMITED_MESSAGES.handle, code: 'limited' });
    expect(Number(r.headers['Retry-After'])).toBeGreaterThan(0);
    expect(Number(r.headers['Retry-After'])).toBeLessThanOrEqual(DAY_MS / 1000);
    expect(calls).toHaveLength(3);
  });
  it('an Instagram link without the source is still not a booking link, and counts nothing', async () => {
    const r = await call({ url: 'https://instagram.com/fadelab' });
    expect(r.code).toBe(422);
    expect(r.out.error).toMatch(/don't recognise that booking site/);
    expect(abuseStore.hit).not.toHaveBeenCalled();
  });
});

describe('buildSiteFromScrape with an Instagram import', () => {
  const URL_ = 'https://www.instagram.com/fadelab.atx/';
  const build = async (over: Partial<InstagramImportDeps>) => { const a: any = await rig(over).run(); return buildSiteFromScrape(a.body, URL_).scraped; };
  it('invents no service, price, hours, review or address, and never books through the Instagram page', async () => {
    const s = await build({ readProfile: async () => profile({ externalUrl: '', externalUrls: [], businessAddress: null, businessPhoneNumber: '' }) });
    expect(s).toMatchObject({ importedFrom: 'instagram', shopName: 'Fade Lab ATX', services: [], hours: [], reviews: [], phone: '', bookingUrl: '', niche: 'barber' });
    expect(s.contact.address).toBe('');
    expect(s.aggregateRating).toBeUndefined();
    expect(s).not.toHaveProperty('reviewsSource');
    expect(s.about.description.join(' ')).toMatch(/^Fades, tapers/);
  });
  it('with a followed booking page: its link is the Book button and its reviews carry its name', async () => {
    const s = await build({ readProfile: async () => profile({ externalUrl: BOOKING }) });
    expect(s).toMatchObject({ importedFrom: 'instagram', bookingUrl: BOOKING, reviewsSource: 'Booksy' });
    expect(s.services[0]).toMatchObject({ title: 'Skin Fade', price: '$35' });
  });
  it('a page of links that could not be opened is not a booking link', async () => {
    const s = await build({ readProfile: async () => profile({ externalUrl: 'https://linktr.ee/x', externalUrls: [] }), fetchPage: async () => { throw new Error('x'); } });
    expect(s.bookingUrl).toBe('');
  });
});

/** A JPEG header of this size; `tail` keeps two pictures' bytes different. */
const jpegOf = (width: number, height: number, tail = '') => {
  const sof = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 0, 0, 0, 1, 1, 0x11, 0]);
  sof.writeUInt16BE(height, 7);
  sof.writeUInt16BE(width, 9);
  return Buffer.concat([sof, Buffer.from(tail)]);
};

describe('the size in a picture\'s header', () => {
  const png = () => { const b = Buffer.alloc(24); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(1200, 16); b.writeUInt32BE(800, 20); return b; };
  const webp = (kind: string, fill: (b: Buffer) => void) => { const b = Buffer.alloc(30); b.write('RIFF', 0); b.write('WEBP', 8); b.write(kind, 12); fill(b); return b; };
  const sideways = () => {
    const exif = Buffer.from('ffd8ffe100224578696600004d4d002a000000080001011200030000000100060000' + '00000000', 'hex');
    return Buffer.concat([exif, jpegOf(1600, 900).subarray(2)]);
  };
  it.each<[string, Buffer, { width: number; height: number } | undefined]>([
    ['JPEG', jpegOf(1440, 1800), { width: 1440, height: 1800 }], ['a JPEG turned on its side', sideways(), { width: 900, height: 1600 }],
    ['PNG', png(), { width: 1200, height: 800 }],
    ['WebP lossy', webp('VP8 ', (b) => { b.writeUInt16LE(640, 26); b.writeUInt16LE(480, 28); }), { width: 640, height: 480 }],
    ['WebP lossless', webp('VP8L', (b) => b.writeUInt32LE((1999 | (999 << 14)) >>> 0, 21)), { width: 2000, height: 1000 }],
    ['WebP extended', webp('VP8X', (b) => { b.writeUIntLE(3071, 24, 3); b.writeUIntLE(2047, 27, 3); }), { width: 3072, height: 2048 }],
    ['not a picture', Buffer.from('img'), undefined], ['a cut-off JPEG', jpegOf(10, 10).subarray(0, 6), undefined],
  ])('%s', (_n, bytes, want) => expect(imageSize(bytes)).toEqual(want));
});

describe('what goes on the site', () => {
  it.each([
    ['Northside Barbershop Austin 👊🔪💈🔥', 'Northside Barbershop Austin'],
    ['💈 Fade Lab 💈', 'Fade Lab'], ['Fade 💈 Lab', 'Fade Lab'], ['Fade Lab | ✂️', 'Fade Lab'], ['Fade Lab ★★★', 'Fade Lab'],
    ['Fade Lab (💈)', 'Fade Lab'], ['Fade Lab 🇺🇸 👨🏽‍🦱', 'Fade Lab'], ['No. 1 Cuts 1️⃣', 'No. 1 Cuts'], ['Studio 54 Barbers Co.', 'Studio 54 Barbers Co.'],
    ['Peluquería Señor & Sons', 'Peluquería Señor & Sons'], ['理发店 💇', '理发店'], ["Tony's #1 Cuts!", "Tony's #1 Cuts!"],
    ['🔥🔥🔥', ''], ['💈 | 💈', ''],
  ])('the name %j -> %j', (raw, want) => expect(cleanShopName(raw)).toBe(want));

  it('a name that is only emoji becomes the handle; the raw name stays in the instagram block', async () => {
    const a: any = await rig({ readProfile: async () => profile({ fullName: '🔥💈', externalUrl: BOOKING, externalUrls: [] }) }).run();
    expect(a.body.shopName).toBe('fadelab.atx');
    expect(a.body.instagram.fullName).toBe('🔥💈');
  });

  it.each([
    ['Or call: 737.555.0188 👈', '(737) 555-0188'], ['📞 (737) 555-0188', '(737) 555-0188'], ['+1 737 555 0188', '(737) 555-0188'],
    ['Text 737-555-0188\nCall (737) 555.0188', '(737) 555-0188'], ['7375550188', '(737) 555-0188'],
    ['737.555.0188 or 972.555.0100', ''], ['+44 207 946 0958', ''], ['Order 123456789012', ''], ['Since 2015. Open 9-7, 7 days', ''],
    ['ref=7375550188', ''], ['@cuts7375550188', ''], ['', ''],
  ])('the phone in the bio %j -> %j', (bio, want) => expect(phoneInBio(bio)).toBe(want));

  it('the bio number is used only without a business number, and never from a caption', () => {
    expect(profile({ biography: 'Call 737.555.0188' }).phone).toBe('(512) 555-0142');
    expect(profile({ biography: 'Call 737.555.0188', businessPhoneNumber: '' }).phone).toBe('(737) 555-0188');
    expect(profile({ biography: 'Walk ins', businessPhoneNumber: '', latestPosts: [{ displayUrl: 'https://x.cdninstagram.com/a.jpg', caption: 'Call 737.555.0188' }] }).phone).toBe('');
  });

  const post = (id: string, over: object = {}) => ({ displayUrl: `https://scontent.cdninstagram.com/${id}.jpg`, type: 'Image', ownerUsername: 'fadelab.atx', timestamp: '2026-12-01T00:00:00.000Z', ...over });
  const at = (id: string) => copyOf(post(id).displayUrl);
  const own = (id: string) => post(id);
  const theirs = (id: string) => post(id, { ownerUsername: 'someone' });
  const reel = (id: string) => post(id, { type: 'Video', videoUrl: 'https://x.cdninstagram.com/v.mp4' });
  const flyer = post('flyer', { type: 'Sidecar', childPosts: [{ type: 'Image', alt: 'Photo by Fade Lab. May be an image of magazine, poster and text.' }] });
  const logo = post('logo', { alt: 'Photo by Fade Lab. May be a graphic of text.' });
  const booked = ['https://d2zdpiztbgorvt.cloudfront.net/1.jpg', 'https://d2zdpiztbgorvt.cloudfront.net/2.jpg'];
  /** sides: by a part of the source address (square pictures); anything not named has no readable header. */
  async function picks(latestPosts: object[], o: { widths?: Record<string, number>; detail?: Record<string, number>; photos?: string[]; exists?: boolean } = {}) {
    const avatar = 'https://scontent.cdninstagram.com/avatar.jpg';
    const a: any = await rig(
      {
        readProfile: async () => profile({ latestPosts, externalUrl: BOOKING, externalUrls: [], profilePicUrlHD: avatar, profilePicUrl: avatar }),
        scrapeBooking: async () => ({ platform: 'booksy', shop: bookingShop({ photos: o.photos ?? booked }) }),
      },
      {
        exists: async () => !!o.exists,
        fetchImage: vi.fn(async (url: string) => {
          const hit = Object.entries(o.widths ?? {}).find(([part]) => url.includes(part));
          if (!hit) return { buffer: Buffer.from(url), contentType: 'image/jpeg' };
          const [, side] = hit;
          const perPixel = Object.entries(o.detail ?? {}).find(([part]) => url.includes(part))?.[1] ?? 0.12;
          const head = jpegOf(side, side, url);
          return { buffer: Buffer.concat([head, Buffer.alloc(Math.round(side * side * perPixel) - head.length)]), contentType: 'image/jpeg' };
        }),
      },
    ).run();
    return a.body.photos as string[];
  }

  it('tier first, then own, co-authored, booking page; video covers last whatever their size', async () => {
    const widths = { '/mine': 1440, '/pal': 1440, '/1.jpg': 1200, '/2.jpg': 800, '/small': 640, '/reel': 1080 };
    const got = await picks([reel('reel'), own('small'), theirs('pal'), own('mine')], { widths });
    expect(got).toEqual([at('mine'), at('pal'), booked[0], booked[1], at('small'), at('reel')]);
  });
  it('a sharp photo of a later class beats the shop\'s own smaller one', async () => {
    expect((await picks([own('mine'), theirs('pal')], { widths: { '/mine': 800, '/pal': 640, '/1.jpg': 1200 } })).slice(0, 2)).toEqual([booked[0], at('mine')]);
  });
  it('a size nobody could read counts as tier B', async () => {
    expect((await picks([own('mine')], { widths: { '/1.jpg': 1200, '/2.jpg': 640 } })).slice(0, 3)).toEqual([booked[0], at('mine'), booked[1]]);
  });
  const worded = (id: string) => post(id, { alt: 'Photo by Fade Lab. May be an image of one or more people and text.' });
  it('hero and About pass over pictures with text, then very low detail ones, inside tier A', async () => {
    const widths = { '/words': 1440, '/blur': 1440, '/1.jpg': 1200, '/2.jpg': 1200 };
    const got = await picks([worded('words'), own('blur')], { widths, detail: { '/blur': 0.05 } });
    expect(got.slice(0, 4)).toEqual([booked[0], booked[1], at('words'), at('blur')]);
  });
  it('they are still used when nothing else is in the tier', async () => {
    const got = await picks([worded('words'), own('blur'), own('mid')], { widths: { '/words': 1440, '/blur': 1440, '/mid': 800 }, detail: { '/blur': 0.05 }, photos: [] });
    expect(got.slice(0, 2)).toEqual([at('blur'), at('words')]);
  });
  it('an account name with "text" in it is not a description of the picture', () => {
    const x = post('x', { alt: 'Photo by Text Me Barbers on July 06, 2026.' });
    expect(profile({ latestPosts: [x] }).textPhotos).toEqual([]);
  });
  it('a photo that already has a copy is still measured', async () => {
    expect((await picks([own('mine'), theirs('pal')], { widths: { '/mine': 640, '/pal': 1440 }, photos: [], exists: true }))[0]).toBe(at('pal'));
  });
  it('with six real photos no graphic or profile picture is listed; with fewer they go last', async () => {
    const six = [1, 2, 3, 4].map((i) => own(`p${i}`));
    const many = await picks([flyer, logo, ...six]);
    expect([...many].sort()).toEqual([...booked, ...[1, 2, 3, 4].map((i) => at(`p${i}`))].sort());
    const few = await picks([flyer, logo, own('p1')]);
    expect(few.slice(0, 3)).toEqual([at('p1'), booked[0], booked[1]]);
    expect(few.slice(3)).toEqual([at('flyer'), at('logo'), copyOf('https://scontent.cdninstagram.com/avatar.jpg')]);
  });
  it('a flyer is the hero only when nothing else exists, ahead of the profile picture', async () => {
    expect(await picks([flyer], { photos: [] })).toEqual([at('flyer'), copyOf('https://scontent.cdninstagram.com/avatar.jpg')]);
  });
  it('the same picture is listed once, and never more than 20', async () => {
    const same = 'https://d2zdpiztbgorvt.cloudfront.net/same';
    const a: any = await picks([own('mine')], { photos: [`${same}.jpg`, `${same}.jpg?w=2`] });
    expect(a.filter((u: string) => u.startsWith(same))).toHaveLength(1);
    const lots = Array.from({ length: 30 }, (_, i) => `https://booking.example/${i}.jpg`);
    expect(await picks([own('mine')], { photos: lots })).toHaveLength(20);
  });
  it.each([
    ['May be a graphic of baseball and text.', true], ['May be a meme of poster and text.', true], ['May be an image of text.', true],
    ['May be an image of magazine, poster and text.', true], ['May be an image of text that says \'WALK INS\'.', true],
    ['May be an image of one or more people, poster and text.', false], ['May be an image of chair and text.', false],
  ])('%j is a graphic: %j', (alt, graphic) => {
    const x = post('x', { alt });
    expect(profile({ latestPosts: [x] }).photoKinds[x.displayUrl]).toBe(graphic ? 'graphic' : 'photo');
  });

  // The app repo holds a copy of this file (__tests__/fixtures/instagram-response.json) and builds a site from it, so a
  // renamed or missing field fails on one side or the other. Change it here, then copy it there.
  it('the answer has the exact shape the app is tested against', async () => {
    const a: any = await rig({ readProfile: async () => profile({ fullName: 'Fade Lab 💈🔥', biography: 'Walk ins welcome. Call 512.555.0142', businessPhoneNumber: '', externalUrl: BOOKING, externalUrls: [] }), scrapeBooking: async () => ({ platform: 'booksy', shop: bookingShop({ phone: '' }) }) }).run();
    expect(a.body).toEqual(JSON.parse(fixture('instagram-response.json')));
    expect(a.body.bioBooking).toEqual({ platform: 'booksy', url: BOOKING, imported: true });
    expect(buildSiteFromScrape(a.body, 'https://www.instagram.com/fadelab.atx/').scraped.bookingUrl).toBe(BOOKING);
  });
});
