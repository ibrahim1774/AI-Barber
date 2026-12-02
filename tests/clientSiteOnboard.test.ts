import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// /api/client-site-onboard through its real default export. Only the edges are faked: Supabase
// (auth, the client_sites table, the client-sites bucket) and the Vercel API (global fetch).
// H70 (2026-12-01 review): the route had no sign-in, so anyone could onboard a hand-built client
// site that had no portal login yet, become its owner with a confirmed login, and publish to it.
// CLIENT_ONBOARD_ADMIN=1 puts the admin check on new onboards and an owner-or-admin check on
// re-syncs; with the switch off the route must answer exactly as before.

const ADMIN_EMAIL = 'ibrahim3709@gmail.com';
const OWNER_ID = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const OTHER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const ADMIN_ID = 'a0a0a0a0-0000-4000-8000-000000000001';
const NEW_ID = 'b1b1b1b1-0000-4000-8000-000000000002';

const fake = vi.hoisted(() => {
  const s = {
    users: [] as { id: string; email: string }[],
    tokens: {} as Record<string, { id: string; email: string }>,
    rows: [] as Record<string, any>[],
    stored: [] as string[],
    // Error for the caller's owner read (client_sites .eq('owner', ...)), or null.
    ownerReadError: null as null | { message: string },
    // Domains attached to each Client Sites project, by project name.
    domains: {} as Record<string, { name: string; verified: boolean }[]>,
    // Test-only: make the per-site owner check (mayOnboardSite) say yes, to prove the second
    // check still refuses a non-admin new onboard. Off: the real check runs.
    forceSiteCheckOpen: false,
    calls: {
      getUser: [] as string[],
      listUsers: 0,
      createUser: [] as any[],
      upserts: [] as any[],
      uploads: [] as string[],
      removes: [] as string[][],
      ownerReads: [] as string[],
      vercel: [] as string[],
    },
  };
  return s;
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) => {
        fake.calls.getUser.push(token);
        const u = fake.tokens[token];
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'invalid JWT' } };
      },
      admin: {
        listUsers: async ({ page }: { page: number }) => {
          fake.calls.listUsers++;
          return { data: { users: page === 1 ? fake.users : [] }, error: null };
        },
        createUser: async (input: any) => {
          fake.calls.createUser.push(input);
          const user = { id: NEW_ID, email: input.email };
          fake.users.push(user);
          return { data: { user }, error: null };
        },
      },
    },
    from: (table: string) => {
      if (table !== 'client_sites') throw new Error(`unexpected table ${table}`);
      return {
        select: (_cols: string) => ({
          eq: (col: string, val: string) => ({
            limit: async (n: number) => {
              if (col === 'owner') fake.calls.ownerReads.push(val);
              if (col === 'owner' && fake.ownerReadError) return { data: null, error: fake.ownerReadError };
              return { data: fake.rows.filter((r) => r[col] === val).slice(0, n), error: null };
            },
          }),
        }),
        upsert: async (row: any) => {
          fake.calls.upserts.push(row);
          const i = fake.rows.findIndex((r) => r.slug === row.slug);
          if (i === -1) fake.rows.push({ ...row });
          else fake.rows[i] = { ...fake.rows[i], ...row };
          return { error: null };
        },
      };
    },
    storage: {
      from: (_bucket: string) => ({
        upload: async (path: string) => { fake.calls.uploads.push(path); return { error: null }; },
        list: async (prefix: string) => ({
          data: fake.stored.filter((p) => p.startsWith(`${prefix}/`)).map((p) => ({ name: p.slice(prefix.length + 1), id: 'obj' })),
          error: null,
        }),
        remove: async (paths: string[]) => { fake.calls.removes.push(paths); return { error: null }; },
      }),
    },
  }),
}));

vi.mock('../lib/clientSiteOnboardAuth.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/clientSiteOnboardAuth.js')>();
  return {
    ...actual,
    mayOnboardSite: (...args: Parameters<typeof actual.mayOnboardSite>) =>
      fake.forceSiteCheckOpen || actual.mayOnboardSite(...args),
  };
});

import handler from '../api/client-site-onboard.js';

const json = (body: unknown, status = 200, type = 'application/json') =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': type } });

// The Client Sites team: two hand-built projects. cutz-by-ant has no client_sites row yet;
// fade-city is onboarded and owned by OWNER_ID.
const PROJECTS = ['cutz-by-ant', 'fade-city'];
function vercelFetch() {
  return vi.fn(async (url: string) => {
    fake.calls.vercel.push(url);
    const u = new URL(url);
    if (u.hostname !== 'api.vercel.com') throw new Error(`unexpected fetch ${url}`);
    const p = u.pathname;
    // Project search (custom domain input): by name, like Vercel's search.
    if (p === '/v9/projects') {
      const q = u.searchParams.get('search') || '';
      return json({ projects: PROJECTS.filter((n) => n.includes(q)).map((name) => ({ id: `prj_${name}`, name })) });
    }
    const project = p.match(/^\/v9\/projects\/([^/]+)$/);
    if (project) {
      const name = decodeURIComponent(project[1]);
      return PROJECTS.includes(name) ? json({ id: `prj_${name}`, name }) : json({ error: 'not found' }, 404);
    }
    const domains = p.match(/^\/v9\/projects\/prj_([^/]+)\/domains$/);
    if (domains) return json({ domains: fake.domains[domains[1]] ?? [] });
    if (p === '/v6/deployments') return json({ deployments: [{ uid: 'dep_1' }] });
    if (p === '/v6/deployments/dep_1/files') {
      return json([{ name: 'src', type: 'directory', children: [
        { name: 'index.html', type: 'file', uid: 'f_index' },
        { name: 'about.html', type: 'file', uid: 'f_about' },
      ] }]);
    }
    if (p.startsWith('/v7/deployments/dep_1/files/')) return json('<html></html>', 200, 'text/html');
    throw new Error(`unexpected Vercel call ${url}`);
  });
}

function mkRes() {
  const r: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
async function post(body: Record<string, unknown>, token?: string, rawAuth?: string) {
  const res = mkRes();
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (rawAuth !== undefined) headers.authorization = rawAuth;
  await handler({ method: 'POST', body, headers } as any, res);
  return res;
}

const NEW_SITE = { site: 'cutz-by-ant.vercel.app', email: 'Ant@Example.com', password: 'Fresh-ab12-cd34' };
const RESYNC = { site: 'fade-city', email: 'owner@example.com', password: 'whatever-123' };

function nothingDone() {
  expect(fake.calls.vercel).toEqual([]);
  expect(fake.calls.listUsers).toBe(0);
  expect(fake.calls.createUser).toEqual([]);
  expect(fake.calls.uploads).toEqual([]);
  expect(fake.calls.upserts).toEqual([]);
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_URL', 'https://fake-project.supabase.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
  vi.stubEnv('VERCEL_CLIENT_SITES_TOKEN', 'vercel-test');
  vi.stubEnv('CLIENT_ONBOARD_ADMIN', '');
  vi.stubGlobal('fetch', vercelFetch());
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  fake.users = [
    { id: OWNER_ID, email: 'owner@example.com' },
    { id: OTHER_ID, email: 'other@example.com' },
    { id: ADMIN_ID, email: ADMIN_EMAIL },
  ];
  fake.tokens = {
    'owner-jwt': { id: OWNER_ID, email: 'owner@example.com' },
    'other-jwt': { id: OTHER_ID, email: 'other@example.com' },
    'admin-jwt': { id: ADMIN_ID, email: ADMIN_EMAIL },
  };
  fake.rows = [{ slug: 'fade-city', owner: OWNER_ID, vercel_project_id: 'prj_fade-city', vercel_project_name: 'fade-city' }];
  fake.stored = ['fade-city/index.html', 'fade-city/old-page.html'];
  fake.ownerReadError = null;
  fake.domains = {};
  fake.forceSiteCheckOpen = false;
  fake.calls = { getUser: [], listUsers: 0, createUser: [], upserts: [], uploads: [], removes: [], ownerReads: [], vercel: [] };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ── Switch off: today's behaviour, pinned ────────────────────────────────────
describe.each(['', '0', 'true', 'yes'])('CLIENT_ONBOARD_ADMIN=%j (off): identical to b2692669', (value) => {
  beforeEach(() => vi.stubEnv('CLIENT_ONBOARD_ADMIN', value));

  it('anonymous new onboard: files imported, confirmed login created, row saved with the password', async () => {
    const r = await post(NEW_SITE);
    expect(r.statusCode).toBe(200);
    expect(r.body).toEqual({ ok: true, slug: 'cutz-by-ant', name: 'Cutz By Ant', liveUrl: 'https://cutz-by-ant.vercel.app', files: 2, pages: 2, resync: false });
    // H72: the new login is also marked as not proven (app_metadata, server-only); nothing else changed.
    expect(fake.calls.createUser).toEqual([{ email: 'ant@example.com', password: 'Fresh-ab12-cd34', email_confirm: true, app_metadata: { email_proven: false } }]);
    expect(fake.calls.uploads).toEqual(['cutz-by-ant/index.html', 'cutz-by-ant/about.html']);
    expect(fake.calls.upserts).toHaveLength(1);
    expect(fake.calls.upserts[0]).toMatchObject({ slug: 'cutz-by-ant', owner: NEW_ID, vercel_project_id: 'prj_cutz-by-ant', portal_password: 'Fresh-ab12-cd34' });
    expect(fake.calls.getUser).toEqual([]);
    expect(fake.calls.ownerReads).toEqual([]);
  });

  it('a garbage Authorization header is never read', async () => {
    const r = await post(NEW_SITE, undefined, 'Bearer not-a-real-token');
    expect(r.statusCode).toBe(200);
    expect(fake.calls.getUser).toEqual([]);
  });

  it('anonymous re-sync with the owner email: files only, stale files dropped, owner and password untouched', async () => {
    const r = await post(RESYNC);
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ ok: true, slug: 'fade-city', resync: true });
    expect(fake.calls.createUser).toEqual([]);
    expect(fake.calls.uploads).toEqual(['fade-city/index.html', 'fade-city/about.html']);
    expect(fake.calls.removes).toEqual([['fade-city/old-page.html']]);
    expect(fake.calls.upserts[0]).toMatchObject({ slug: 'fade-city', owner: OWNER_ID });
    expect(fake.calls.upserts[0]).not.toHaveProperty('portal_password');
  });

  it('re-sync with another email: 409, nothing written', async () => {
    const r = await post({ ...RESYNC, email: 'other@example.com' });
    expect(r.statusCode).toBe(409);
    expect(r.body.ok).toBe(false);
    expect(fake.calls.uploads).toEqual([]);
    expect(fake.calls.upserts).toEqual([]);
  });

  it('new onboard with an email that already has an account: 409, nothing written', async () => {
    const r = await post({ ...NEW_SITE, email: 'other@example.com' });
    expect(r.statusCode).toBe(409);
    expect(r.body).toEqual({ ok: false, error: 'That email can\'t be used here. Use a fresh email for this client.' });
    expect(fake.calls.createUser).toEqual([]);
    expect(fake.calls.uploads).toEqual([]);
  });

  it('unknown site: 404; bad body: 400; GET: 405', async () => {
    expect((await post({ ...NEW_SITE, site: 'nope-nope' })).statusCode).toBe(404);
    expect((await post({ ...NEW_SITE, password: 'short' })).statusCode).toBe(400);
    const res = mkRes();
    await handler({ method: 'GET', headers: {} } as any, res);
    expect(res.statusCode).toBe(405);
  });
});

// ── Switch on ────────────────────────────────────────────────────────────────
describe('CLIENT_ONBOARD_ADMIN=1', () => {
  beforeEach(() => vi.stubEnv('CLIENT_ONBOARD_ADMIN', '1'));

  it('anonymous new onboard: 401 before any lookup, no login made, nothing written', async () => {
    const r = await post(NEW_SITE);
    expect(r.statusCode).toBe(401);
    expect(r.body).toEqual({ ok: false, error: 'Sign in required', code: 'sign-in-required' });
    nothingDone();
  });

  it('anonymous re-sync with the owner email: 401, the saved edits are not wiped', async () => {
    const r = await post(RESYNC);
    expect(r.statusCode).toBe(401);
    nothingDone();
    expect(fake.calls.removes).toEqual([]);
  });

  it('a token that does not resolve to a user: 401, nothing done', async () => {
    const r = await post(NEW_SITE, 'expired-jwt');
    expect(r.statusCode).toBe(401);
    expect(r.body.code).toBe('sign-in-required');
    nothingDone();
  });

  it('a signed-in user who owns no client site: 403 before any Vercel lookup', async () => {
    fake.rows = [];
    const r = await post(NEW_SITE, 'other-jwt');
    expect(r.statusCode).toBe(403);
    expect(r.body).toEqual({ ok: false, error: 'Not authorized', code: 'not-authorized' });
    nothingDone();
  });

  it('a client-site owner cannot onboard a site that has no row yet: 403, no login made', async () => {
    const r = await post(NEW_SITE, 'owner-jwt');
    expect(r.statusCode).toBe(403);
    expect(r.body.code).toBe('not-authorized');
    // The site is not one of theirs: refused before any Vercel lookup (no probing the team).
    expect(fake.calls.vercel).toEqual([]);
    expect(fake.calls.listUsers).toBe(0);
    expect(fake.calls.createUser).toEqual([]);
    expect(fake.calls.uploads).toEqual([]);
    expect(fake.calls.upserts).toEqual([]);
  });

  it('a row with no owner is a new onboard: a non-admin is refused even with a site of their own', async () => {
    fake.rows.push({ slug: 'cutz-by-ant', owner: null, vercel_project_id: 'prj_cutz-by-ant', vercel_project_name: 'cutz-by-ant' });
    const r = await post(NEW_SITE, 'owner-jwt');
    expect(r.statusCode).toBe(403);
    expect(fake.calls.vercel).toEqual([]);
    expect(fake.calls.createUser).toEqual([]);
    expect(fake.calls.uploads).toEqual([]);
  });

  it('another owner cannot re-sync a site that is not theirs, even with its owner email: 403', async () => {
    fake.rows.push({ slug: 'cutz-by-ant', owner: OTHER_ID, vercel_project_id: 'prj_cutz-by-ant', vercel_project_name: 'cutz-by-ant' });
    const r = await post(RESYNC, 'other-jwt');
    expect(r.statusCode).toBe(403);
    expect(fake.calls.vercel).toEqual([]);
    expect(fake.calls.listUsers).toBe(0);
    expect(fake.calls.uploads).toEqual([]);
    expect(fake.calls.removes).toEqual([]);
    expect(fake.calls.upserts).toEqual([]);
  });

  it('admin new onboard works: confirmed login made for the client, row saved', async () => {
    fake.rows = [];
    const r = await post(NEW_SITE, 'admin-jwt');
    expect(r.statusCode).toBe(200);
    expect(r.body).toEqual({ ok: true, slug: 'cutz-by-ant', name: 'Cutz By Ant', liveUrl: 'https://cutz-by-ant.vercel.app', files: 2, pages: 2, resync: false });
    // H72: the new login is also marked as not proven (app_metadata, server-only); nothing else changed.
    expect(fake.calls.createUser).toEqual([{ email: 'ant@example.com', password: 'Fresh-ab12-cd34', email_confirm: true, app_metadata: { email_proven: false } }]);
    expect(fake.calls.upserts[0]).toMatchObject({ slug: 'cutz-by-ant', owner: NEW_ID });
    // The admin check never reads the owner list.
    expect(fake.calls.ownerReads).toEqual([]);
  });

  it('admin new onboard keeps the old rules: an email that already has an account is 409', async () => {
    const r = await post({ ...NEW_SITE, email: 'other@example.com' }, 'admin-jwt');
    expect(r.statusCode).toBe(409);
    expect(fake.calls.createUser).toEqual([]);
  });

  it('owner re-sync with their own token works: files only, owner and password untouched', async () => {
    const r = await post(RESYNC, 'owner-jwt');
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ ok: true, slug: 'fade-city', resync: true });
    expect(fake.calls.createUser).toEqual([]);
    expect(fake.calls.uploads).toEqual(['fade-city/index.html', 'fade-city/about.html']);
    expect(fake.calls.upserts[0]).toMatchObject({ slug: 'fade-city', owner: OWNER_ID });
    expect(fake.calls.upserts[0]).not.toHaveProperty('portal_password');
  });

  it('owner re-sync still needs the assigned email (old rule kept): 409', async () => {
    const r = await post({ ...RESYNC, email: 'other@example.com' }, 'owner-jwt');
    expect(r.statusCode).toBe(409);
    expect(fake.calls.uploads).toEqual([]);
  });

  it('admin re-sync works', async () => {
    const r = await post(RESYNC, 'admin-jwt');
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ ok: true, resync: true });
    expect(fake.calls.createUser).toEqual([]);
  });

  // ── Round 1 review: no probing the Client Sites team, and the error path ──

  it('a client-site owner gets the same 403 for a project that does not exist, with no Vercel call', async () => {
    for (const site of ['nope-nope', 'nope-nope.vercel.app', 'https://nope-nope.com/about']) {
      const r = await post({ ...NEW_SITE, site }, 'owner-jwt');
      expect(r.statusCode).toBe(403);
      expect(r.body).toEqual({ ok: false, error: 'Not authorized', code: 'not-authorized' });
    }
    expect(fake.calls.vercel).toEqual([]);
    expect(fake.calls.listUsers).toBe(0);
  });

  it('the owner read fails: 500, nothing looked up or written', async () => {
    fake.ownerReadError = { message: 'connection reset' };
    const r = await post(RESYNC, 'owner-jwt');
    expect(r.statusCode).toBe(500);
    expect(r.body).toEqual({ ok: false, error: 'client_sites owner lookup failed: connection reset' });
    expect(fake.calls.ownerReads).toEqual([OWNER_ID]);
    nothingDone();
    expect(fake.calls.removes).toEqual([]);
  });

  it('owner re-sync by any form of their site address works (custom domain, www, vercel.app URL)', async () => {
    fake.rows[0].live_url = 'https://fade-city.com';
    fake.domains['fade-city'] = [{ name: 'fade-city.com', verified: true }];
    for (const site of ['https://www.fade-city.com/about', 'fade-city.com', 'https://fade-city.vercel.app/', 'FADE-CITY']) {
      const r = await post({ ...RESYNC, site }, 'owner-jwt');
      expect(r.statusCode).toBe(200);
      expect(r.body).toMatchObject({ ok: true, slug: 'fade-city', liveUrl: 'https://fade-city.com', resync: true });
    }
    expect(fake.calls.createUser).toEqual([]);
  });

  it('an owner of two sites can re-sync the second one', async () => {
    fake.rows = [
      { slug: 'old-shop', owner: OWNER_ID, vercel_project_id: 'prj_old-shop', vercel_project_name: 'old-shop', live_url: 'https://old-shop.vercel.app' },
      ...fake.rows,
    ];
    const r = await post(RESYNC, 'owner-jwt');
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ ok: true, slug: 'fade-city', resync: true });
  });

  // A row whose live_url still names a domain that now sits on another project: the input passes
  // the pre-Vercel check, so the owner check on the resolved project is what refuses it.
  it('input names their own row but resolves to a project with no owner: 403 after the lookup, no account lookup or login', async () => {
    fake.rows.push({ slug: 'old-cutz', owner: OTHER_ID, vercel_project_id: 'prj_old-cutz', vercel_project_name: 'old-cutz', live_url: 'https://cutz-by-ant.com' });
    fake.domains['cutz-by-ant'] = [{ name: 'cutz-by-ant.com', verified: true }];
    const r = await post({ ...NEW_SITE, site: 'cutz-by-ant.com', email: 'brand-new@example.com' }, 'other-jwt');
    expect(r.statusCode).toBe(403);
    expect(r.body.code).toBe('not-authorized');
    expect(fake.calls.vercel).toEqual([
      'https://api.vercel.com/v9/projects?search=cutz-by-ant&limit=20',
      'https://api.vercel.com/v9/projects/prj_cutz-by-ant/domains',
      'https://api.vercel.com/v9/projects/prj_cutz-by-ant/domains',
    ]);
    expect(fake.calls.listUsers).toBe(0);
    expect(fake.calls.createUser).toEqual([]);
    expect(fake.calls.uploads).toEqual([]);
    expect(fake.calls.upserts).toEqual([]);
  });

  it("input names their own row but resolves to another owner's site: 403, that owner's files are not wiped", async () => {
    fake.rows.push({ slug: 'old-fade', owner: OTHER_ID, vercel_project_id: 'prj_old-fade', vercel_project_name: 'old-fade', live_url: 'https://fade-city.com' });
    fake.domains['fade-city'] = [{ name: 'fade-city.com', verified: true }];
    const r = await post({ ...RESYNC, site: 'fade-city.com' }, 'other-jwt');
    expect(r.statusCode).toBe(403);
    expect(fake.calls.listUsers).toBe(0);
    expect(fake.calls.uploads).toEqual([]);
    expect(fake.calls.removes).toEqual([]);
    expect(fake.calls.upserts).toEqual([]);
  });

  it('second check: even if the per-site check let a non-admin through, a new onboard is refused with no login', async () => {
    fake.forceSiteCheckOpen = true;
    fake.rows.push({ slug: 'old-cutz', owner: OTHER_ID, vercel_project_id: 'prj_old-cutz', vercel_project_name: 'old-cutz', live_url: 'https://cutz-by-ant.com' });
    fake.domains['cutz-by-ant'] = [{ name: 'cutz-by-ant.com', verified: true }];
    const r = await post({ ...NEW_SITE, site: 'cutz-by-ant.com', email: 'brand-new@example.com' }, 'other-jwt');
    expect(r.statusCode).toBe(403);
    expect(r.body.code).toBe('not-authorized');
    expect(fake.calls.listUsers).toBe(0);
    expect(fake.calls.createUser).toEqual([]);
    expect(fake.calls.uploads).toEqual([]);
    expect(fake.calls.upserts).toEqual([]);
  });
});
