// Instagram profile reader: a typed handle or link -> one run of Apify's official apify/instagram-profile-scraper ->
// the shared shop shape. Only what the profile itself says is used: no price, hours, review or address is ever made up.
//
// The photo addresses in the result are Instagram's own signed ones and EXPIRE. They are for lib/instagramImport.ts to
// copy; they must never be sent to a client.
import { ApifyActorError, runApifyActor } from './apifyActor.js';
import { cleanLink } from './linkInBio.js';
import { ScrapeError } from './types.js';
import { formatUsPhone } from './util.js';

export const INSTAGRAM_ACTOR = 'apify~instagram-profile-scraper';
export const INSTAGRAM_ACTOR_TIMEOUT_MS = 35_000;
export const MAX_POST_PHOTOS = 12;

export type InstagramErrorCode = 'ig_invalid' | 'ig_private' | 'ig_not_found' | 'ig_empty' | 'ig_unavailable';

// The app replaces a server message longer than 140 characters with a generic line; no dashes (owner's copy rule).
export const INSTAGRAM_ERRORS: Record<InstagramErrorCode, string> = {
  ig_invalid: "That doesn't look like an Instagram profile. Type your @handle or paste your profile link, not a post or reel.",
  ig_private: 'That Instagram profile is private. Make it public and try again, or start another way.',
  ig_not_found: "We couldn't find that Instagram profile. Check the spelling and that it's public, then try again.",
  ig_empty: "There isn't enough on that Instagram profile to start from. Try your booking link or Google instead.",
  ig_unavailable: "We couldn't read Instagram right now. Try again in a few minutes, or start another way.",
};

export const instagramError = (code: InstagramErrorCode): ScrapeError => new ScrapeError(INSTAGRAM_ERRORS[code], code);

/** instagram.com/<this> is one of Instagram's own pages, not a person. */
const NOT_A_PROFILE = new Set(['p', 'reel', 'reels', 'stories', 'tv', 'explore', 'accounts', 'direct', 'share', 's', '_u', 'about', 'legal', 'developer', 'web', 'api', 'challenge']);
/** Second path parts that are still the profile (its tabs). Anything else there is a post, reel or story. */
const PROFILE_TABS = new Set(['reels', 'tagged']);
/** A bare word ending like this is a website typed without https, not a handle ("fadelab.com"); "@fadelab.com" is taken as typed. */
const LOOKS_LIKE_SITE = /\.(?:com|net|org|co|io|me|app|site|biz|info)$/;

/** Instagram's own handle rules: 1 to 30 letters, digits, dots, underscores; no dot first, last or doubled. */
function validHandle(raw: string): string | null {
  const h = raw.toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(h) && !/^\.|\.$|\.\./.test(h) && !NOT_A_PROFILE.has(h) ? h : null;
}

/** "fadelab" from "@fadelab", "fadelab", "instagram.com/fadelab?igsh=x"; null for anything else (posts, other sites, junk). */
export function parseInstagramHandle(raw: unknown): string | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text || text.length > 500) return null;
  if (text.startsWith('@')) return validHandle(text.slice(1));
  if (!/[/:?#\\]/.test(text)) return LOOKS_LIKE_SITE.test(text.toLowerCase()) ? null : validHandle(text);
  if (/\s|\\/.test(text)) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  if (u.username || u.password || u.port || !/^(?:(?:www|m)\.)?(?:instagram\.com|instagr\.am)$/.test(u.hostname)) return null;
  const [first, second, ...rest] = u.pathname.split('/').filter(Boolean);
  if (!first || rest.length || (second && !PROFILE_TABS.has(second.toLowerCase()))) return null;
  return validHandle(first.replace(/^@/, ''));
}

export interface InstagramProfile {
  handle: string;
  profileUrl: string;
  /** '' when the profile has no display name. */
  fullName: string;
  bio: string;
  category?: string;
  externalUrl?: string;
  /** Every link on the profile, the main one first. */
  links: string[];
  phone: string;
  area: string;
  address: string;
  /** The latest posts' pictures, the shop's own first (orderedPostPhotos): signed Instagram addresses. Copy, never return. */
  postPhotos: string[];
  /** What each of `postPhotos` is, by address: decides which pictures lead the site. */
  photoKinds: Record<string, PostKind>;
  /** The addresses in `postPhotos` that Instagram describes as showing text (a watermark, a caption sticker). */
  textPhotos: string[];
  /** The profile picture (1080 px square in the live run of 2026-12-30), '' when there is none. Signed too. */
  avatar: string;
}

const clean = (v: unknown, max: number): string => {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim();
  return Array.from(t).slice(0, max).join('').trim(); // by character, so an emoji is never cut in half
};
const line = (v: unknown, max: number): string => clean(v, max).replace(/\s+/g, ' ');

/** The actor writes "None" (also "None,Barber Shop") when Instagram has no category. */
function categoryOf(raw: unknown): string {
  return line(raw, 120).split(',').map((s) => s.trim()).filter((s) => s && !/^none$/i.test(s))[0] || '';
}

/**
 * 'photo': the shop's own picture. 'other': another account's picture. 'graphic': the shop's own flyer, logo or text
 * card. 'video': a video's cover.
 */
export type PostKind = 'photo' | 'other' | 'graphic' | 'video';

// Instagram's own description of a picture: "a graphic of …", "a meme …", or an image of nothing but print ("magazine,
// poster and text"). A photo with people or objects in it that also has a poster or lettering does not match.
const GRAPHIC_ALT = /\bmay be (?:a |an )?(?:graphic|meme|doodle|illustration|cartoon)\b|\bmay be an image of (?:(?:magazine|poster|menu|calendar|text)(?:, | and )?)+(?: that says\b.*)?\.?\s*$/i;

/** A carousel is judged by its first slide, which is the picture shown. */
const coverOf = (x: any): any => (Array.isArray(x.childPosts) && x.childPosts.length ? x.childPosts[0] : x);

// Only what follows "May be": the start of the description is the account's name.
const mentionsText = (x: any): boolean => /\bmay be\b.*\btext\b/i.test(String(coverOf(x)?.alt || ''));

function kindOf(x: any, own: boolean): PostKind {
  const cover = coverOf(x);
  if (x.type === 'Video' || x.videoUrl || cover?.type === 'Video' || cover?.videoUrl) return 'video';
  if (GRAPHIC_ALT.test(String(cover?.alt || ''))) return 'graphic';
  return own ? 'photo' : 'other';
}

/**
 * Post pictures in the order a site should show them: the shop's own images and carousels, its own video covers, then
 * posts another account owns (the shop is a co-author or tagged); newest first in each. Told by `ownerUsername`, which
 * every post had in the live run; if any post lacks it, Instagram's own order is kept.
 */
function orderedPostPhotos(raw: unknown, handle: string): { urls: string[]; kinds: Record<string, PostKind>; text: string[] } {
  const posts = (Array.isArray(raw) ? raw : []).filter((x: any) => typeof x?.displayUrl === 'string' && x.displayUrl);
  const owner = (x: any): string => (typeof x.ownerUsername === 'string' ? x.ownerUsername.toLowerCase() : '');
  const group = (x: any): number => (owner(x) !== handle ? 2 : x.type === 'Video' || x.videoUrl ? 1 : 0);
  const time = (x: any): number => Date.parse(x.timestamp) || 0;
  const sorted = posts.every(owner) ? [...posts].sort((a, b) => group(a) - group(b) || time(b) - time(a)) : posts;
  // Cut only after ordering, so the limit drops other accounts' posts first.
  const urls = [...new Set<string>(sorted.map((x: any) => x.displayUrl))].slice(0, MAX_POST_PHOTOS);
  const kinds = Object.fromEntries(sorted.map((x: any) => [x.displayUrl, kindOf(x, !owner(x) || owner(x) === handle)]));
  const text = sorted.filter(mentionsText).map((x: any) => x.displayUrl as string);
  return { urls, kinds, text };
}

/**
 * The one United States number written in the bio, or ''. Two different numbers, or a number after another country's
 * code, is never guessed at. Only the profile's own bio is read, never a caption.
 */
export function phoneInBio(bio: string): string {
  const found = new Set<string>();
  const sep = '[ \\t.\\-\u2013]{0,3}';
  const re = new RegExp(`(?<![\\p{L}\\d=/#_])(?:\\+?1${sep})?\\(?([2-9]\\d{2})\\)?${sep}([2-9]\\d{2})${sep}(\\d{4})(?![\\p{L}\\d_])`, 'gu');
  for (const m of bio.matchAll(re)) {
    if (/\+(?!1\b)\d{1,3}[ .\-()]*$/.test(bio.slice(0, m.index))) continue;
    found.add(`${m[1]}${m[2]}${m[3]}`);
  }
  return found.size === 1 ? formatUsPhone([...found][0]) : '';
}

function addressOf(raw: unknown): { area: string; address: string } {
  let a: any = raw;
  if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = null; } }
  if (!a || typeof a !== 'object') return { area: '', address: '' };
  const city = line(a.city_name, 80);
  const street = line(a.street_address, 160);
  return { area: city, address: street ? [street, city, line(a.zip_code, 12)].filter(Boolean).join(', ') : '' };
}

/** One actor answer -> the profile. Throws ScrapeError (ig_private, ig_not_found, ig_empty, ig_unavailable). */
export function mapInstagramProfile(rows: any[], handle: string): InstagramProfile {
  const p = rows.find((r) => String(r?.username || '').toLowerCase() === handle) ?? rows.find((r) => r?.error);
  if (!p) throw instagramError('ig_not_found'); // no rows, or only some other account's
  if (p.private === true || p.isPrivate === true) throw instagramError('ig_private');
  if (p.error) {
    const why = `${p.error} ${p.errorDescription || ''}`;
    if (/private/i.test(why)) throw instagramError('ig_private');
    throw instagramError(/not.?found|no.?items|not.?exist|invalid|empty/i.test(why) ? 'ig_not_found' : 'ig_unavailable');
  }
  const fullName = line(p.fullName, 80);
  const bio = clean(p.biography, 1200);
  const links = [...new Set([p.externalUrl, ...(Array.isArray(p.externalUrls) ? p.externalUrls.map((x: any) => (typeof x === 'string' ? x : x?.url)) : [])].map(cleanLink).filter(Boolean))].slice(0, 10);
  // displayUrl is the still picture of any post, a video's cover included; videoUrl is never read.
  const posts = orderedPostPhotos(p.latestPosts, handle);
  const phone = formatUsPhone(line(p.businessPhoneNumber, 40)) || phoneInBio(bio);
  const category = categoryOf(p.businessCategoryName);
  if (!fullName && !bio && !posts.urls.length && !links.length && !phone) throw instagramError('ig_empty');
  const avatar = p.profilePicUrlHD || p.profilePicUrl;
  return {
    handle,
    profileUrl: `https://www.instagram.com/${handle}/`,
    fullName,
    bio,
    ...(category ? { category } : {}),
    ...(links[0] ? { externalUrl: links[0] } : {}),
    links,
    phone,
    ...addressOf(p.businessAddress),
    postPhotos: posts.urls,
    photoKinds: posts.kinds,
    textPhotos: posts.text,
    avatar: typeof avatar === 'string' ? avatar : '',
  };
}

/** Reads one profile (one paid Apify run). `handle` comes from parseInstagramHandle; limits are the caller's job. */
export async function readInstagramProfile(handle: string, token: string, timeoutMs = INSTAGRAM_ACTOR_TIMEOUT_MS): Promise<InstagramProfile> {
  let rows: any[];
  try {
    rows = await runApifyActor({ actorId: INSTAGRAM_ACTOR, input: { usernames: [handle] }, token, timeoutMs });
  } catch (e) {
    console.error(`[import-instagram] @${handle}: ${e instanceof ApifyActorError ? e.message : 'reader failed'}`);
    throw instagramError('ig_unavailable');
  }
  return mapInstagramProfile(rows, handle);
}
