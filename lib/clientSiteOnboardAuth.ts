// H70 (2026-12-01 review): who may use /api/client-site-onboard.
//
// CLIENT_ONBOARD_ADMIN=1 (off when unset): a NEW onboard (no client_sites row, or a row with no
// owner) needs the admin, by the same check as the /admin routes (lib/admin/auth.ts). A re-sync of
// an onboarded site needs that site's owner or the admin. Everyone else is refused before any
// Vercel lookup, account lookup or write, so the route can no longer mint a confirmed login, take
// a site, or wipe an owner's saved edits for an unsigned caller.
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
