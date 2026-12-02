import { describe, it, expect, vi, afterEach } from 'vitest';
import { clientOnboardAdminOn, mayOnboardSite, mayStartNewOnboard, namesOwnSite, onboardCaller } from '../lib/clientSiteOnboardAuth.js';
import { ADMIN_EMAIL } from '../lib/admin/auth.js';

const users: Record<string, { id: string; email: string | null }> = {
  admin: { id: 'admin-id', email: ADMIN_EMAIL },
  ADMIN: { id: 'admin-id', email: ADMIN_EMAIL.toUpperCase() },
  owner: { id: 'owner-id', email: 'owner@example.com' },
  noemail: { id: 'phone-id', email: null },
};
const userOf = vi.fn(async (t: string) => users[t] ?? null);

afterEach(() => { vi.unstubAllEnvs(); userOf.mockClear(); });

describe('clientOnboardAdminOn (H70 switch)', () => {
  it("only '1' turns it on", () => {
    for (const v of ['', '0', 'true', 'yes', 'on', ' 1']) {
      vi.stubEnv('CLIENT_ONBOARD_ADMIN', v);
      expect(clientOnboardAdminOn()).toBe(false);
    }
    vi.stubEnv('CLIENT_ONBOARD_ADMIN', '1');
    expect(clientOnboardAdminOn()).toBe(true);
  });
});

describe('onboardCaller', () => {
  it('no token: 401 sign-in-required, the token is not looked up', async () => {
    for (const h of [undefined, '', 'Bearer ', 'Bearer   ']) {
      expect(await onboardCaller(h, userOf)).toEqual({
        caller: null, refusal: { status: 401, body: { ok: false, error: 'Sign in required', code: 'sign-in-required' } },
      });
    }
    expect(userOf).not.toHaveBeenCalled();
  });

  it('a token that does not resolve, or a lookup that throws: 401', async () => {
    expect(await onboardCaller('Bearer nope', userOf)).toMatchObject({ caller: null, refusal: { status: 401 } });
    expect(await onboardCaller('Bearer x', async () => { throw new Error('net'); })).toMatchObject({ caller: null, refusal: { status: 401 } });
  });

  it('the admin (checkAdmin rule, any case): admin true; anyone else: admin false; one lookup each', async () => {
    expect(await onboardCaller('Bearer admin', userOf)).toEqual({ caller: { userId: 'admin-id', admin: true }, refusal: null });
    expect(await onboardCaller('bearer ADMIN', userOf)).toEqual({ caller: { userId: 'admin-id', admin: true }, refusal: null });
    expect(await onboardCaller(['Bearer owner'], userOf)).toEqual({ caller: { userId: 'owner-id', admin: false }, refusal: null });
    expect(await onboardCaller('Bearer noemail', userOf)).toEqual({ caller: { userId: 'phone-id', admin: false }, refusal: null });
    expect(userOf).toHaveBeenCalledTimes(4);
  });
});

describe('mayOnboardSite', () => {
  const admin = { userId: 'admin-id', admin: true };
  const owner = { userId: 'owner-id', admin: false };
  it('admin: new onboard and any re-sync', () => {
    expect(mayOnboardSite(admin, null)).toBe(true);
    expect(mayOnboardSite(admin, undefined)).toBe(true);
    expect(mayOnboardSite(admin, 'owner-id')).toBe(true);
  });
  it('non-admin: only a re-sync of their own site; never a new onboard', () => {
    expect(mayOnboardSite(owner, 'owner-id')).toBe(true);
    expect(mayOnboardSite(owner, 'someone-else')).toBe(false);
    expect(mayOnboardSite(owner, null)).toBe(false);
    expect(mayOnboardSite(owner, undefined)).toBe(false);
    expect(mayOnboardSite({ userId: '', admin: false }, '')).toBe(false);
  });
});

describe('namesOwnSite (non-admin, before any Vercel call)', () => {
  const rows = [
    { slug: 'fade-city', vercel_project_name: 'fade-city', live_url: 'https://www.fadecity.com' },
    { slug: 'old-shop', vercel_project_name: 'old-shop-renamed', live_url: null },
  ];
  it('the project name (bare word or *.vercel.app) against slug or vercel_project_name', () => {
    expect(namesOwnSite('fade-city', 'fade-city', rows)).toBe(true);
    expect(namesOwnSite('fade-city.vercel.app', 'fade-city', rows)).toBe(true);
    expect(namesOwnSite('old-shop-renamed', 'old-shop-renamed', rows)).toBe(true);
    expect(namesOwnSite('old-shop', 'old-shop', rows)).toBe(true);
  });
  it('a custom domain against the live_url host, with or without www', () => {
    expect(namesOwnSite('fadecity.com', null, rows)).toBe(true);
    expect(namesOwnSite('www.fadecity.com', null, rows)).toBe(true);
  });
  it('anything else is not theirs', () => {
    expect(namesOwnSite('cutz-by-ant', 'cutz-by-ant', rows)).toBe(false);
    expect(namesOwnSite('cutz-by-ant.vercel.app', 'cutz-by-ant', rows)).toBe(false);
    expect(namesOwnSite('fadecity.co', null, rows)).toBe(false);
    expect(namesOwnSite('evil-fadecity.com', null, rows)).toBe(false);
    expect(namesOwnSite('fade-city.com', null, rows)).toBe(false);
  });
  it('an empty key never matches', () => {
    const blank = [{ slug: '', vercel_project_name: '', live_url: '' }, { slug: null, vercel_project_name: null, live_url: 'https://' }];
    expect(namesOwnSite('', '', blank)).toBe(false);
    expect(namesOwnSite('', null, blank)).toBe(false);
    expect(namesOwnSite('www.', null, blank)).toBe(false);
    expect(namesOwnSite('fade-city', 'fade-city', [])).toBe(false);
  });
});

describe('mayStartNewOnboard (second check before a new onboard and its login)', () => {
  it('switch on: the admin only', () => {
    expect(mayStartNewOnboard(true, { userId: 'admin-id', admin: true })).toBe(true);
    expect(mayStartNewOnboard(true, { userId: 'owner-id', admin: false })).toBe(false);
    expect(mayStartNewOnboard(true, null)).toBe(false);
  });
  it('switch off: open, as before', () => {
    expect(mayStartNewOnboard(false, null)).toBe(true);
    expect(mayStartNewOnboard(false, { userId: 'owner-id', admin: false })).toBe(true);
  });
});
