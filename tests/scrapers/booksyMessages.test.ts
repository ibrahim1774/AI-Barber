// Staging click-through (2026-12-04): a Booksy shop that is not public answered with a 163-character message, which the app
// (src/lib/api.ts isReadable, at most 140 characters) replaced with "Try again in a moment". Every Booksy message now fits, and a
// shop Booksy hides says so.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetched = vi.hoisted(() => ({ html: '', finalUrl: '' }));
vi.mock('../../lib/scrapers/util.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/scrapers/util.js')>()),
  fetchHtml: vi.fn(async () => ({ html: fetched.html, finalUrl: fetched.finalUrl })),
}));
vi.mock('../../lib/booksySitemap.js', () => ({ findCanonicalBooksyUrl: vi.fn(async () => null), extractVanitySubdomainSlug: vi.fn(() => null) }));

import { booksyAdapter, BOOKSY_HOMEPAGE, BOOKSY_NOT_PUBLIC, BOOKSY_UNREADABLE } from '../../lib/scrapers/booksy.js';

// The app's own rule (src/lib/api.ts isReadable), copied: a message longer than this is never shown.
const isReadable = (m: string) => m.length > 0 && m.length <= 140 && /\s/.test(m) && !/^[\w.-]+:/.test(m) && !/[{}<>]/.test(m);

const scrapeError = async (url: string) => {
  try { await booksyAdapter.scrape(url, {} as any); } catch (e: any) { return e.message as string; }
  throw new Error('expected a ScrapeError');
};

describe('Booksy import messages', () => {
  beforeEach(() => { fetched.html = '<html><body>no shop data</body></html>'; });

  it('every message is short enough for the app to show', () => {
    for (const m of [BOOKSY_NOT_PUBLIC, BOOKSY_HOMEPAGE, BOOKSY_UNREADABLE]) expect(isReadable(m)).toBe(true);
  });

  it('a shop Booksy hides (sent to search with the unavailable flag) says it is not public', async () => {
    fetched.finalUrl = 'https://booksy.com/en-us/s/barber-shop/134608_austin?do=showBusinessPubliclyUnavailableModal';
    expect(await scrapeError('https://booksy.com/en-us/839343_b-l-barbershop_barber-shop_134608_austin')).toBe(BOOKSY_NOT_PUBLIC);
  });

  it('a link that lands on the home page says so', async () => {
    fetched.finalUrl = 'https://booksy.com/en-us/';
    expect(await scrapeError('https://booksy.com/en-us/')).toBe(BOOKSY_HOMEPAGE);
  });

  it('any other page without shop data gets the short unreadable message', async () => {
    fetched.finalUrl = 'https://booksy.com/en-us/123_some-shop_barber-shop_1_austin';
    expect(await scrapeError('https://booksy.com/en-us/123_some-shop_barber-shop_1_austin')).toBe(BOOKSY_UNREADABLE);
  });
});
