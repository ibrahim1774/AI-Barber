// Browser helpers for the /onboard page (components/OnboardClientSite.tsx), H70.
// With CLIENT_ONBOARD_ADMIN=1 the server needs the admin's sign-in (or the
// owner's for a re-sync), so the page sends this browser's session token.
import { supabase } from '../lib/supabase';

export const ONBOARD_SIGN_IN_HINT = 'Sign in at /admin first, then try again.';

/**
 * Headers for POST /api/client-site-onboard: JSON, plus the signed-in
 * session's bearer token when there is one. No session (or a failed read):
 * no Authorization header, so the request goes exactly as before H70.
 * Never throws.
 */
export async function onboardRequestHeaders(): Promise<Record<string, string>> {
  let token: string | undefined;
  try {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token || undefined;
  } catch {
    token = undefined;
  }
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * The message for a sign-in refusal. The server answers 401 or 403 only
 * when it needs a sign-in (CLIENT_ONBOARD_ADMIN=1). Any other status: null,
 * and the page's usual error handling applies.
 */
export function onboardAuthErrorMessage(status: number, json: { error?: string } | null | undefined): string | null {
  if (status !== 401 && status !== 403) return null;
  return `${json?.error || 'Not authorized'}. ${ONBOARD_SIGN_IN_HINT}`;
}
