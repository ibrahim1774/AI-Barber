// Shared types for all booking-platform scrapers.

export interface ScrapedShop {
  shopName: string;
  area: string;
  address: string;
  phone?: string;
  // Shop bio / description — pulled from JSON-LD `description` on Booksy
  // and a few platforms. Empty when the platform doesn't ship it.
  description?: string;
  // Mon-Sun hours, in the order Booksy/JSON-LD lists them. Empty array
  // when the platform doesn't expose hours.
  hours?: { day: string; open: string; close: string; closed?: boolean }[];
  // "4.9 from 1,247 reviews" — JSON-LD aggregateRating.
  aggregateRating?: { rating: number; count: number };
  // Optional staff list. Booksy has barber profiles in the page; other
  // platforms usually don't. Always optional.
  staff?: { name: string; role?: string; photo?: string }[];
  // Services with the richer fields Booksy exposes. `category` lets the
  // renderer group "Haircuts / Beards / Color" sections.
  services: {
    title: string;
    price?: string;
    duration?: string;
    description?: string;
    category?: string;
  }[];
  photos: string[];
  // Fields filled from the business's Google listing because the booking page had none (lib/scrapers/enrich.ts).
  // Absent when nothing was filled. Booking-page data is never overridden.
  enriched?: Partial<Record<'hours' | 'phone' | 'address' | 'area' | 'aggregateRating', 'google'>>;
  // `rating` is absent when the star count could not be read (never defaulted).
  reviews: { author: string; rating?: number; comment: string; date?: string }[];
  // Only set by the generic website importer (lib/scrapers/website.ts); booking adapters never fill these.
  email?: string;
  logo?: string;
  socials?: Partial<Record<'instagram' | 'facebook' | 'tiktok' | 'x' | 'youtube', string>>;
}

export interface ScrapeOptions {
  apifyToken?: string;
  // Optional test event code for Apify Events Manager debug
  apifyTestEventCode?: string;
  // Cross-source enrichment (lib/scrapers/enrich.ts): one Google Places lookup for fields the page lacked. Absent
  // = no enrichment (tests, no key configured).
  placeLookup?: import('./enrich.js').PlaceLookup | null;
  // Website importer only: asked (with the page URL) right before the one paid Apify run; false = skip it and return
  // what the static pass found. Wired in api/import-scrape to the shared daily cap + the per-URL 24 h no_data memory.
  apifyAllow?: (url: string) => boolean | Promise<boolean>;
}

export interface PlatformAdapter {
  // Stable id used in logs + URLs (lower-case, no spaces).
  id: string;
  // Human-friendly name shown in the UI.
  displayName: string;
  // URL patterns. Any match → this adapter handles the URL.
  hostMatchers: RegExp[];
  // The actual scrape.
  scrape(url: string, opts: ScrapeOptions): Promise<ScrapedShop>;
}

// Thrown by an adapter when it can't extract data. Callers catch and
// surface the message to the user as a friendly 422.
export class ScrapeError extends Error {
  // Optional machine-readable reason (the website importer sets it: blocked_url, not_html, too_large, timeout,
  // fetch_failed, no_data). Booking adapters leave it unset.
  code?: string;
  // Set by an adapter when the read failed only because no Apify token was given (the page can only be read through
  // Apify). Never sent to the caller; api/import-scrape uses it when the daily Apify budget withheld the token (H75).
  needsApify?: boolean;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'ScrapeError';
    this.code = code;
  }
}
