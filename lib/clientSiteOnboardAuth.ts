// H70 (2026-12-01 review): who may use /api/client-site-onboard.
//
// CLIENT_ONBOARD_ADMIN=1 (off when unset): a NEW onboard (no client_sites row, or a row with no
// owner) needs the admin, by the same check as the /admin routes (lib/admin/auth.ts). A re-sync of
// an onboarded site needs that site's owner or the admin. When each refusal happens:
//   - no token or a bad token (401), a signed-in non-admin who owns no client site, or one whose
//     submitted site does not name one of their own sites (403): before any Vercel lookup, account
//     lookup or write, so nobody can probe which projects exist on the Client Sites team;
//   - a non-admin whose input names their own site but the Vercel project it resolves to is not
//     theirs (403): after the Vercel project lookup, before any account lookup or write.
// So the route can no longer mint a confirmed login, take a site, or wipe an owner's saved edits
// for anyone but the admin or that site's owner.
import { checkAdmin } from './admin/auth.js';

export const clientOnboardAdminOn = (): boolean => process.env.CLIENT_ONBOARD_ADMIN === '1';

export interface OnboardCaller {
  userId: string;
  admin: boolean;
}

export interface OnboardRefusal {
  status: 401 | 403;
  body: { ok: false; error: string; code: 'sign-in-required' | 'not-authorized' };
}

export const SIGN_IN_REQUIRED: OnboardRefusal = {
  status: 401,
  body: { ok: false, error: 'Sign in required', code: 'sign-in-required' },
};
export const NOT_AUTHORIZED: OnboardRefusal = {
  status: 403,
  body: { ok: false, error: 'Not authorized', code: 'not-authorized' },
};

export type UserOfToken = (token: string) => Promise<{ id: string; email: string | null } | null>;

/**
 * The signed-in caller from the Authorization header, with one token lookup: checkAdmin decides
 * the admin verdict (the one rule for /admin), and the same lookup gives the user id for the
 * owner check. No token, or a token that does not resolve to a user: 401.
 * Exactly one of caller / refusal is set (plain fields: this repo type-checks without strict mode).
 */
export async function onboardCaller(
  authorization: unknown,
  userOf: UserOfToken,
): Promise<{ caller: OnboardCaller; refusal: null } | { caller: null; refusal: OnboardRefusal }> {
  const seen: { user: { id: string; email: string | null } | null } = { user: null };
  const verdict = await checkAdmin(authorization, async (token) => {
    seen.user = await userOf(token);
    return seen.user?.email?.toLowerCase() ?? null;
  });
  if (!seen.user) return { caller: null, refusal: SIGN_IN_REQUIRED };
  return { caller: { userId: seen.user.id, admin: verdict.ok }, refusal: null };
}

/** A non-admin may only re-sync a site whose owner is the caller; an unowned site is a new onboard. */
export function mayOnboardSite(caller: OnboardCaller, existingOwner: string | null | undefined): boolean {
  if (caller.admin) return true;
  return typeof existingOwner === 'string' && existingOwner !== '' && existingOwner === caller.userId;
}

/** The caller's own client_sites rows, as read for the pre-Vercel check. */
export interface OwnSiteRow {
  slug?: string | null;
  vercel_project_name?: string | null;
  live_url?: string | null;
}

const bareHost = (h: string): string => h.replace(/^www\./, '');
function hostOfUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  return url.trim().replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
}

/**
 * Does the submitted site name one of the caller's own sites? Takes the route's own reading of
 * the input (host, and the project name for a bare word or a *.vercel.app address) so every form
 * the route accepts for an owner's site matches: the project name against slug or
 * vercel_project_name, and a custom domain (with or without www) against the live_url host.
 * An empty key never matches. Used for a non-admin before any Vercel call; the owner check on the
 * resolved project (mayOnboardSite) still runs after the lookup.
 */
export function namesOwnSite(host: string, directName: string | null, rows: OwnSiteRow[]): boolean {
  const want = bareHost((host || '').toLowerCase());
  const name = (directName || '').toLowerCase();
  for (const r of rows || []) {
    for (const n of [r.slug, r.vercel_project_name]) {
      if (name && typeof n === 'string' && n !== '' && n.toLowerCase() === name) return true;
    }
    const live = bareHost(hostOfUrl(r.live_url));
    if (want && live && live === want) return true;
  }
  return false;
}

/**
 * Second check at the new-onboard step (a confirmed login is made there): with the switch on, a new
 * onboard is the admin's only. mayOnboardSite already refuses everyone else earlier; this one is
 * kept on purpose so a non-admin never gets a login even if that check is loosened later.
 * Switch off: always true (the route stays open, as before).
 */
export function mayStartNewOnboard(adminGate: boolean, caller: OnboardCaller | null): boolean {
  if (!adminGate) return true;
  return caller?.admin === true;
}
