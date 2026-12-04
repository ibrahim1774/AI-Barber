// H171 (2026-12-01 review): the two photo upload routes need no sign-in and had no limit. They stay without sign-in:
// the old aibarber.org editor uploads through /api/upload-image while signed out (pre-payment publish), and every
// iPhone build (1.0 and 1.1 included) asks /api/get-upload-urls for signed URLs before any account exists.
//
// UPLOAD_LIMITS=1 (off when unset; read at each request; with it off both routes answer as at b2692669):
//   - per IP address, each route: 120 a minute and 1000 a day (one old-editor publish sends every new photo at once,
//     about 25 at most). /api/get-upload-urls counts each file name it signs (a request may name up to 20; every app
//     build names one), /api/upload-image each request (one photo). Over the minute limit: 429 { error, code:
//     'rate_limited' } ("Wait a minute"), Retry-After 60; over the day limit: the same 429 with UPLOAD_LIMITED_DAY and
//     Retry-After until the day window ends (00:00 UTC).
//   - /api/upload-image takes only JPEG, PNG and WebP data URLs (the old editor always sends JPEG); an SVG (which can
//     carry script) or any other type is the existing 400 'Only images can be uploaded'. A body that decodes to more
//     than 4 MB is 413 'too-large' (the same cap and answer as /api/web-app/upload-proxy).
//   - neither route accepts a file name ending in .svg (the existing 400 'Invalid siteId or filenames').
//
// Always (no switch, used only by a caller that asks): POST /api/get-upload-urls with `sizeCap: true` gets signed URLs
// that GCS accepts only with the header `x-goog-content-length-range: 0,10000000` (10 MB at most), and each entry of
// `urls` carries `headers` naming it. The uploader must send exactly those headers with its PUT. Old builds never ask,
// so their URLs and answers are unchanged; making the cap required would break them (owner decision, later).
//
// Not done here, so H171 is only partly fixed: (1) the size cap protects nothing until it is required (owner decision
// once 1.0 and 1.1 are gone); (2) an upload under `<slug>/` still makes that address count as taken for a new site
// (lib/ios/slug.ts prefixInUse). Removal deletes everything in a site's own folder, so a new site must never share a
// folder that already holds files, and nothing tells an old editor's photos from anyone else's.
import { ipLimit, type IpLimit, type LimitWindow } from './abuseLimits.js';

export const uploadLimitsOn = (env: Record<string, string | undefined> = process.env) => env.UPLOAD_LIMITS === '1';

export const UPLOAD_IP_LIMIT: IpLimit = { perMinute: 120, perDay: 1000 };

/**
 * `count` uploads (requests, or file names on get-upload-urls) from `ip` on an upload route, counted one at a time: the
 * per-address limit that refused one ('minute' or 'day'), or null while all are within both. Stops at the first refusal.
 */
export async function uploadLimit(route: 'upload-image' | 'upload-urls', ip: string, now = Date.now(), count = 1): Promise<LimitWindow | null> {
  const scope = `upload-${route === 'upload-image' ? 'image' : 'urls'}`;
  for (let i = 0; i < count; i++) {
    const refused = await ipLimit(scope, ip, UPLOAD_IP_LIMIT, now);
    if (refused) return refused;
  }
  return null;
}

export const UPLOAD_LIMITED = { error: 'Too many uploads. Wait a minute and try again.', code: 'rate_limited' } as const;
export const UPLOAD_LIMITED_DAY = { error: 'Too many uploads today. Try again in 24 hours.', code: 'rate_limited' } as const;

/** The data URL types /api/upload-image stores while UPLOAD_LIMITS=1. */
export const UPLOAD_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const isAllowedUploadType = (ct: string) => UPLOAD_IMAGE_TYPES.has(ct.toLowerCase());

/** The most /api/upload-image stores while UPLOAD_LIMITS=1 (bytes after decoding). */
export const UPLOAD_IMAGE_MAX_BYTES = 4_000_000;

export const isSvgName = (name: string) => /\.svg$/i.test(name);

/** Signed-URL size cap for a caller that sends `sizeCap: true` to /api/get-upload-urls. */
export const SIGNED_UPLOAD_MAX_BYTES = 10_000_000;
export const SIZE_CAP_HEADER = 'x-goog-content-length-range';
export const sizeCapHeaders = (): Record<string, string> => ({ [SIZE_CAP_HEADER]: `0,${SIGNED_UPLOAD_MAX_BYTES}` });
