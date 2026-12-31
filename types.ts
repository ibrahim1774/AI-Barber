import type { LabelKey } from './lib/render/labels.js';
import type { ExtraPagesModel, PagesModel } from './lib/render/pages.js';

export type TemplateId = 'luxe' | 'euphoria' | 'prime';

export interface ShopInputs {
  shopName: string;
  area: string;
  phone: string;
  template?: TemplateId;
  bookingUrl?: string;
  // Optional color-theme slug — maps to the same four presets used on
  // PrimeHub /barber. Drives the rendered site's bg + accent.
  colorTheme?: string;
  // Set only by the homepage importer AFTER a booking-link or Google
  // Business Profile import succeeds. Marks the inputs as a completed
  // generation for lead firing (lib/leadEvents.ts isLeadComplete).
  importedFrom?: 'booking' | 'gbp' | 'website' | 'instagram';
  // Services the barber ticked on the checklist (lib/stockImages.ts
  // SERVICE_CHOICES), each with an optional price. generateContent uses
  // exactly these and never invents a menu; none → no Services section.
  services?: { title: string; price?: string }[];
}

export interface ServiceItem {
  title: string;
  subtitle: string;
  description: string;
  icon: 'scissors' | 'razor' | 'mustache' | 'face' | 'sparkles';
  imageUrl: string;
  // Optional richer fields from Booksy scrape — duration ("30 min"),
  // category grouping ("Haircuts", "Beards"), and price as a separate
  // field so renderers can show it in a dedicated column instead of
  // shoving it into subtitle. All optional so manual-form sites and
  // older saved sites still work.
  duration?: string;
  category?: string;
  price?: string;
}

/** Weekly opening hours of one barber, the same row shape as the shop's `hours`. */
export type WeeklyHours = { day: string; open: string; close: string; closed?: boolean }[];

/** One person on the team. The stored field stays `WebsiteData.staff`. */
export interface TeamMember {
  /** Stable id of the site entry (optional: older entries have none). */
  id?: string;
  name: string;
  /** Job title shown under the name, e.g. "Owner & master barber". */
  role?: string;
  /** Photo: an image data/http URL while editing, 'has-image' when published (the `staff<i>` slot). */
  photo?: string;
  bio?: string;
  /** The barber's own booking link (http/https only; the renderer re-checks with safeHref). */
  bookingUrl?: string;
  /** ab_services ids this barber does (empty or absent = all). */
  serviceIds?: string[];
  /** Display names of those services, refreshed by the app from ab_services; the card shows up to 3 as chips. */
  serviceNames?: string[];
  hours?: WeeklyHours;
  /** ab_members.id when the barber is also a booking member (drives /book?barber=<id>). */
  memberId?: string;
}

export interface WebsiteData {
  shopName: string;
  area: string;
  phone: string;
  template?: TemplateId;
  bookingUrl?: string;
  // Set only by the iOS app when the Store tier is on; absent for web customers, so their sites are unchanged.
  shopUrl?: string;
  // Picked color-theme slug, persisted with the site so renderers can
  // restore the right canvas + accent after publish.
  colorTheme?: string;
  // /custom-15 pay-first funnel: true when the customer paid before giving
  // a booking link. The post-payment editor prompts for the link, rebuilds
  // the site from it, and clears this. Persisted with the site so the
  // prompt survives devices/sessions until the link is actually given.
  awaitingBookingLink?: boolean;
  // /custom-15 pay-first hold. Set on the pre-checkout copy: the site is the
  // sample ("Premium Cuts", stock photos) and must not go public. Nothing
  // publishes it (browser, webhook, sweeper, admin) until the barber has
  // entered a shop name and a phone or booking link after payment; that
  // rebuilt copy drops this flag and carries detailsConfirmed instead.
  awaitingDetails?: boolean;
  detailsConfirmed?: boolean;
  hero: {
    heading: string;
    tagline: string;
    imageUrl: string;
  };
  about: {
    heading: string;
    description: string[];
    imageUrl: string;
  };
  services: ServiceItem[];
  gallery: string[];
  // "The Craft" editorial section — 4 atmospheric shots pre-seeded
  // from the Vercel Blob barber/ folder. Each slot is user-replaceable
  // in the editor. Separate from `gallery` (which is the owner's
  // own work / portfolio section).
  craftImages?: string[];
  // Optional real customer reviews (from Booksy scrape). When present
  // the LUXE renderer shows a Reviews section. Older saved sites lack
  // this field — renderer skips the section when omitted/empty.
  // `rating` is absent when the source's star count couldn't be read —
  // never defaulted (a review with no rating shows no stars).
  reviews?: { author: string; rating?: number; comment: string; date?: string }[];
  // Where the reviews came from, as a platform name ("Google", "Booksy",
  // "theCut" …), so templates can say "Reviews from Google". Absent on
  // older sites (templates then infer it from the booking link, or say
  // just "Reviews").
  reviewsSource?: string;
  // True when the reviews were filtered (Google imports keep only 4★+),
  // so templates say "Selected reviews".
  reviewsSelected?: boolean;
  // Where an imported site came from: its booking page or a confirmed
  // Google listing, its old website or its Instagram profile. Absent on typed sites and older sites. Prime's "no
  // stock photos" line needs booking-page photos.
  importedFrom?: 'booking' | 'gbp' | 'website' | 'instagram';
  // Business type key from lib/booksyNiche.ts ('barber', 'nails' …) so
  // meta tags and footers name the right kind of business. Absent →
  // barbershop.
  niche?: string;
  // Legacy hero feature cards. No longer seeded: older sites carry an
  // invented "Experience / Service / Open Monday to Friday" set, which
  // the editor hides; only cards the barber wrote still show.
  featureCards?: { title: string; sub: string }[];
  // Optional shop logo (the iOS app uploads a png/jpeg to <folder>/logo/). When set and valid it replaces the shop name
  // in the header (alt text = the name); the footer, <title> and SEO keep the name. Validated by lib/logoUrl.ts.
  logo?: { url: string; w: number; h: number };
  // What the header shows when there is a logo: absent = the logo AND the shop name; 'logo' = the logo only; 'name' = the name only
  // (the uploaded logo stays stored, so switching back needs no new upload). Any other value is dropped on save and renders as both.
  headerShow?: 'logo' | 'name';
  // Optional shop bio — typically pulled from Booksy `description`.
  // Renderer shows it as a quote-styled paragraph in the About section
  // when present; older saved sites without it render exactly as before.
  bio?: string;
  // Optional aggregate rating header — "4.9 ★ from 1,247 reviews".
  // Renders above the Reviews section when set.
  aggregateRating?: { rating: number; count: number };
  // Optional Mon-Sun hours. When present, renderer shows an Hours
  // section. `closed: true` rows render as "Closed" instead of times.
  hours?: { day: string; open: string; close: string; closed?: boolean }[];
  // Optional owner-editable overrides for section eyebrows/headings and
  // small labels (keyed by stable string, e.g. "galleryHeading"). When a
  // key is absent the renderer falls back to its hardcoded default, so
  // older saved sites render exactly as before.
  labels?: Partial<Record<LabelKey, string>>;
  // Rating line shown on the page (from aggregateRating). Absent = 'show'. 'hide' removes every
  // place the page prints the scraped rating or review count; the data itself is kept.
  display?: { rating?: 'show' | 'hide' };
  // Scraped reviews the barber hid, by reviewKey() (a hash of author + comment, not array position,
  // because re-importing reorders reviews). Reviews are quotes: hidden, never edited.
  hiddenReviews?: string[];
  // Multi-page sites (spec 2026-10-23, P3b): the nav order and the pages the barber turned off. Which pages
  // exist is computed from the data (lib/render/pages.ts), never stored. Absent = every eligible page, default order.
  pages?: PagesModel;
  // Generic and location pages (plan 2026-10-24, Phase A). All optional and additive: a site without them
  // renders exactly as before. `extraPages.on` lists the guide pages the barber turned on (FAQ, First visit,
  // Hair care, Beard care); it is the ONLY thing that can make one of them exist. `copy` holds the barber's
  // edits of library text blocks (closed key set, read from Phase B on). `pageSections` holds per-page-type
  // section hide/order (closed section ids, read from Phase C on).
  extraPages?: ExtraPagesModel;
  // Guide SEO stamp (plan 2026-11-29). Written ONLY by the two owner publish flows, and only while GUIDE_SEO_PAGES=1; the renderer keys off this field alone
  // (never off the environment), so a copy without it renders exactly as before. Top level (not inside extraPages) so a site from before pages v2 can carry it
  // without gaining an `extraPages` object. `seed` = fnv1a(slug); `areas` = up to 3 neighbourhood names the owner typed (never guessed); `hidden` / `off`
  // are the owner's guide controls for a site that has no extraPages. Cleaned by lib/render/guidePages.ts cleanSeoGuides.
  seoGuides?: { v: 1; seed: number; areas?: string[]; hidden?: string[]; off?: boolean; /** false = the owner published with the switch off: the stamp keeps the owner's areas / hidden / off but switches nothing on. */ active?: false };
  // Where the site was made. api/web-app/draft.ts stamps 'web-app'; the iOS app never sets it. The Phase 1 service-page text and
  // search rules (lib/pagesV2.ts searchPagesOn) apply to web-created sites and to sites marked extraPages.searchPages.
  source?: string;
  copy?: Record<string, string>;
  pageSections?: Record<string, { hidden?: string[]; order?: string[] }>;
  // Optional staff cards — name, role, photo. Renderer shows a
  // "Meet the Team" section when at least one staff entry exists.
  // Photo is editable in the preview (replace-image overlay).
  // Widened for team profiles (spec 2026-10-23, P2): every field after `name` is optional, so
  // stored sites, `staff<i>` image keys and older app builds keep working. Renderers read it
  // only through teamOf() (lib/render/honest.ts).
  staff?: TeamMember[];
  // Optional "Please note" policy box — used by the Prime (Design 2)
  // template. Barber-written only: there is no default, and the block
  // renders only when `body` has text. Other templates ignore it.
  policy?: { title: string; body: string };
  // Optional full-width pull-quote — used by the Prime (Design 2) template.
  // Seeded with a default; editable. Other templates ignore it.
  pullQuote?: { text: string; accent?: string };
  contact: {
    address: string;
    email: string;
  };
}

/** Wraps WebsiteData with persistence and deployment metadata */
export interface SiteInstance {
  id: string;
  data: WebsiteData;
  lastSaved: number;
  formInputs: ShopInputs;
  deployedUrl: string | null;
  deploymentStatus: 'draft' | 'deployed' | 'deploying' | 'failed';
  customDomain: string | null;
  domainOrderId: string | null;
}

/** Supabase user profile (mirrors users_profile table) */
export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  stripe_customer_id: string | null;
  subscription_status: 'none' | 'active' | 'past_due' | 'cancelled';
  created_at: string;
  updated_at: string;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type AppState = 'generator' | 'loading' | 'editor' | 'deploying' | 'dashboard';
