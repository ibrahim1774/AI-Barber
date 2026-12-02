import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// H70 round 2: the /onboard page is what makes CLIENT_ONBOARD_ADMIN usable.
// These tests pin the bearer header it sends, the message it shows on a
// 401/403, and that the page really uses both helpers.

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { auth: { getSession } } }));

import { ONBOARD_SIGN_IN_HINT, onboardAuthErrorMessage, onboardRequestHeaders } from '../services/onboardClient';
import { NOT_AUTHORIZED, SIGN_IN_REQUIRED } from '../lib/clientSiteOnboardAuth';

const page = fs.readFileSync(path.join(process.cwd(), 'components/OnboardClientSite.tsx'), 'utf8');
const helper = fs.readFileSync(path.join(process.cwd(), 'services/onboardClient.ts'), 'utf8');

describe('onboardRequestHeaders (services/onboardClient)', () => {
  // Block body: a returned function would be run by vitest as a teardown.
  beforeEach(() => {
    getSession.mockReset();
  });

  it('signed in: JSON plus the session bearer token', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'tok-admin' } } });
    expect(await onboardRequestHeaders()).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer tok-admin',
    });
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it('no session: JSON only, no Authorization header (the request goes as before H70)', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    expect(await onboardRequestHeaders()).toEqual({ 'Content-Type': 'application/json' });
  });

  it('an empty access token: no Authorization header', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: '' } } });
    expect(await onboardRequestHeaders()).toEqual({ 'Content-Type': 'application/json' });
  });

  it('getSession throws: JSON only, never throws', async () => {
    getSession.mockRejectedValue(new Error('storage blocked'));
    expect(await onboardRequestHeaders()).toEqual({ 'Content-Type': 'application/json' });
  });

  it('the bearer is built from the session token (source check, like domainUi)', () => {
    expect(helper).toMatch(/supabase\.auth\.getSession\(\)/);
    expect(helper).toMatch(/Authorization: `Bearer \$\{token\}`/);
  });
});

describe('onboardAuthErrorMessage (services/onboardClient)', () => {
  it('the server 401 (sign in required) points to /admin', () => {
    expect(SIGN_IN_REQUIRED.status).toBe(401);
    expect(onboardAuthErrorMessage(SIGN_IN_REQUIRED.status, SIGN_IN_REQUIRED.body)).toBe(
      'Sign in required. Sign in at /admin first, then try again.'
    );
  });

  it('the server 403 (not authorized) points to /admin', () => {
    expect(NOT_AUTHORIZED.status).toBe(403);
    expect(onboardAuthErrorMessage(NOT_AUTHORIZED.status, NOT_AUTHORIZED.body)).toBe(
      'Not authorized. Sign in at /admin first, then try again.'
    );
  });

  it('401 or 403 with no error text still says to sign in', () => {
    expect(onboardAuthErrorMessage(401, {})).toBe(`Not authorized. ${ONBOARD_SIGN_IN_HINT}`);
    expect(onboardAuthErrorMessage(403, null)).toBe(`Not authorized. ${ONBOARD_SIGN_IN_HINT}`);
  });

  it.each([200, 400, 404, 405, 409, 500])('status %i is not a sign-in refusal: null', (status) => {
    expect(onboardAuthErrorMessage(status, { error: 'Something else' })).toBeNull();
  });
});

describe('/onboard page uses the helpers (source checks)', () => {
  it('imports both helpers from services/onboardClient', () => {
    expect(page).toMatch(
      /import \{ onboardAuthErrorMessage, onboardRequestHeaders \} from '\.\.\/services\/onboardClient';/
    );
  });

  it('the one fetch to /api/client-site-onboard takes its headers from onboardRequestHeaders()', () => {
    expect(page.match(/fetch\(/g)).toHaveLength(1);
    expect(page).toMatch(
      /fetch\('\/api\/client-site-onboard', \{\s*method: 'POST',\s*headers: await onboardRequestHeaders\(\),\s*body: JSON\.stringify\(submitted\),\s*\}\)/
    );
  });

  it('a 401/403 throws the sign-in message, after the JSON read and before the generic failure', () => {
    const authCheck = page.search(
      /const authError = onboardAuthErrorMessage\(resp\.status, json\);\s*if \(authError\) throw new Error\(authError\);/
    );
    const jsonRead = page.indexOf('json = await resp.json();');
    const genericThrow = page.indexOf("if (!resp.ok || !json.ok) throw new Error(json.error || 'Onboarding failed');");
    expect(authCheck).toBeGreaterThan(-1);
    expect(jsonRead).toBeGreaterThan(-1);
    expect(genericThrow).toBeGreaterThan(-1);
    expect(jsonRead).toBeLessThan(authCheck);
    expect(authCheck).toBeLessThan(genericThrow);
  });
});
