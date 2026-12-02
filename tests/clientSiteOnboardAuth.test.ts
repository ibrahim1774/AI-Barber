import { describe, it, expect, vi, afterEach } from 'vitest';
import { clientOnboardAdminOn, mayOnboardSite, onboardCaller } from '../lib/clientSiteOnboardAuth.js';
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
