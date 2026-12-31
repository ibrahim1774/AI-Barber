// Finds the booking page behind an Instagram bio link. Pure functions, no network. Ported from PrimeHub
// (lib/instant/linkInBio.js: classifyBioLink, linksIn), cut down to the one thing this app reads: a booking page on a
// supported platform.
import { isSupportedBookingHost } from '../supportedBookingHost.js';

const hostOf = (u: string): string => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

/** Pages that only list other links. */
const LINK_PAGES = ['linktr.ee', 'beacons.ai', 'linkin.bio', 'lnk.bio', 'msha.ke', 'stan.store', 'bio.site', 'taplink.cc', 'taplink.at', 'campsite.bio', 'solo.to', 'linkpop.com', 'linktree.com', 'bio.link', 'carrd.co', 'withkoji.com', 'later.com', 'flow.page', 'link.bio', 'tap.bio', 'hoo.be', 'lnk.to', 'koji.to', 'allmylinks.com', 'linkfly.to', 'direct.me', 'milkshake.app', 'heylink.me', 'many.link', 'tr.ee'];
const isLinkPage = (host: string): boolean => LINK_PAGES.some((d) => host === d || host.endsWith(`.${d}`));

const ASSET = /\.(?:png|jpe?g|gif|webp|svg|ico|css|js|json|woff2?|ttf|map|xml|mp4|zip|pdf)(?:[?#]|$)/i;

/** The address as a clean http(s) URL, or ''. Instagram's own "l.instagram.com/?u=" wrapper is taken off. */
export function cleanLink(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text || text.length > 2000 || /\s/.test(text)) return '';
  if (/^(?:mailto|tel|sms|javascript|data):/i.test(text)) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return '';
    if (u.hostname.toLowerCase() === 'l.instagram.com') {
      const inner = u.searchParams.get('u') || '';
      return /^https?:\/\//i.test(inner) && !/^https?:\/\/l\.instagram\.com/i.test(inner) ? cleanLink(inner) : '';
    }
    return u.href;
  } catch {
    return '';
  }
}

/** A supported booking platform's page for one shop: not a file, and not the platform's own front page. */
export function isBookingPage(url: string): boolean {
  if (!isSupportedBookingHost(url) || ASSET.test(url)) return false;
  const u = new URL(url);
  // "https://booksy.com/" is nobody's shop; "https://myshop.booksy.com/" is one.
  return !(u.pathname === '/' && !u.search && /^(?:[^.]+)\.[a-z]+$/.test(hostOf(url)));
}

export type BioLink = { action: 'booking' | 'linkpage'; url: string } | { action: 'none' };

/** What to do with one bio link: read it as a booking page, open it as a list of links, or leave it alone. */
export function classifyBioLink(raw: unknown): BioLink {
  const url = cleanLink(raw);
  if (!url) return { action: 'none' };
  if (isBookingPage(url)) return { action: 'booking', url: url.replace(/^http:/i, 'https:') };
  return isLinkPage(hostOf(url)) ? { action: 'linkpage', url } : { action: 'none' };
}

/** The longest address kept (cleanLink's own limit), and the most addresses examined on one page. */
const MAX_ADDRESS = 2000;
const MAX_ADDRESSES = 2000;

/** Drops trailing . , ; by walking backwards. A pattern anchored at the end takes quadratic time on a long run. */
function trimPunctuation(s: string): string {
  let end = s.length;
  while (end > 0 && '.,;'.includes(s[end - 1])) end--;
  return s.slice(0, end);
}

/** The http(s) addresses in a link page's HTML: anchors, plus links kept in page data (JSON with escaped slashes).
 *  The page is a stranger's: over-long addresses are skipped, and only the first MAX_ADDRESSES are examined. */
export function linksIn(html: string): string[] {
  const text = String(html || '')
    .replace(/\\u002[Ff]/g, '/').replace(/\\u0026/g, '&').replace(/\\\//g, '/')
    .replace(/&quot;|&#34;/g, '"').replace(/&amp;/g, '&');
  const links: string[] = [];
  let seen = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s"'<>()\\]+/gi)) {
    if (++seen > MAX_ADDRESSES) break;
    const link = trimPunctuation(m[0]);
    if (link.length <= MAX_ADDRESS) links.push(link); // skipped, never cut: a cut address is a wrong address
  }
  return links;
}

/** The first booking page a link page points to, or ''. */
export function pickBookingLink(html: string): string {
  for (const raw of linksIn(html)) {
    const url = cleanLink(raw);
    if (url && isBookingPage(url)) return url.replace(/^http:/i, 'https:');
  }
  return '';
}
