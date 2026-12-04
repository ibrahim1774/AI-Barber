import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// H70 check of /api/client-site-publish ("who may publish"), through its real default export.
// The route already needs the caller's Supabase token AND client_sites.owner === that user, and it
// answers before any file read or Vercel call otherwise. Its only exposure was how ownership was
// handed out (the open /api/client-site-onboard, closed by CLIENT_ONBOARD_ADMIN=1), so it has no
// change of its own: these tests pin that, with the switch off and on.

const OWNER_ID = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const OTHER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

const fake = vi.hoisted(() => ({
  rows: [] as Record<string, any>[],
  tokens: {} as Record<string, { id: string; email: string }>,
  listed: [] as string[],
  axiosCalls: 0,
}));

vi.mock('axios', () => ({
  default: { post: vi.fn(async () => { fake.axiosCalls++; throw new Error('no Vercel in this test'); }) },
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) => {
        const u = fake.tokens[token];
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'invalid JWT' } };
      },
    },
    from: (_t: string) => ({
      select: () => ({
        eq: (col: string, val: string) => ({
          single: async () => {
            const row = fake.rows.find((r) => r[col] === val);
            return row ? { data: row, error: null } : { data: null, error: { message: 'no rows' } };
          },
        }),
      }),
    }),
    storage: {
      from: () => ({
        list: async (prefix: string) => { fake.listed.push(prefix); return { data: [], error: null }; },
      }),
    },
  }),
}));

import handler from '../api/client-site-publish.js';

function mkRes() {
  const r: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
async function post(slug: string, token?: string) {
  const res = mkRes();
  await handler({ method: 'POST', body: { slug }, headers: token ? { authorization: `Bearer ${token}` } : {} } as any, res);
  return res;
}

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv('SUPABASE_URL', 'https://fake-project.supabase.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
  vi.stubEnv('VERCEL_CLIENT_SITES_TOKEN', 'vercel-test');
  fetchSpy = vi.fn(async () => { throw new Error('no network in this test'); });
  vi.stubGlobal('fetch', fetchSpy);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  fake.rows = [
    { slug: 'fade-city', name: 'Fade City', vercel_project_id: 'prj_fade-city', vercel_project_name: 'fade-city', live_url: null, owner: OWNER_ID },
    { slug: 'cutz-by-ant', name: 'Cutz By Ant', vercel_project_id: 'prj_cutz-by-ant', vercel_project_name: 'cutz-by-ant', live_url: null, owner: null },
  ];
  fake.tokens = {
    'owner-jwt': { id: OWNER_ID, email: 'owner@example.com' },
    'other-jwt': { id: OTHER_ID, email: 'other@example.com' },
    'admin-jwt': { id: 'admin-id', email: 'ibrahim3709@gmail.com' },
  };
  fake.listed = [];
  fake.axiosCalls = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(['', '1'])('client-site-publish, CLIENT_ONBOARD_ADMIN=%j', (value) => {
  beforeEach(() => vi.stubEnv('CLIENT_ONBOARD_ADMIN', value));

  const nothingRead = () => {
    expect(fake.listed).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fake.axiosCalls).toBe(0);
  };

  it('no token: 401, nothing read or deployed', async () => {
    const r = await post('fade-city');
    expect(r).toMatchObject({ statusCode: 401, body: { ok: false, error: 'Not signed in' } });
    nothingRead();
  });

  it('a token that does not resolve to a user: 401', async () => {
    expect((await post('fade-city', 'expired-jwt')).statusCode).toBe(401);
    nothingRead();
  });

  it('a signed-in user who is not the owner: 403, nothing read or deployed', async () => {
    const r = await post('fade-city', 'other-jwt');
    expect(r).toMatchObject({ statusCode: 403, body: { ok: false, error: 'You do not have access to this site' } });
    nothingRead();
  });

  it('a site with no owner cannot be published by anyone signed in (admin included): 403', async () => {
    expect((await post('cutz-by-ant', 'other-jwt')).statusCode).toBe(403);
    expect((await post('cutz-by-ant', 'admin-jwt')).statusCode).toBe(403);
    nothingRead();
  });

  it('unknown slug: 404', async () => {
    expect((await post('nope', 'owner-jwt')).statusCode).toBe(404);
    nothingRead();
  });

  it('the owner passes the check and reaches the file listing', async () => {
    const r = await post('fade-city', 'owner-jwt');
    expect(r).toMatchObject({ statusCode: 400, body: { ok: false, error: 'No files found for this site' } });
    expect(fake.listed).toEqual(['fade-city']);
    expect(fake.axiosCalls).toBe(0);
  });
});
