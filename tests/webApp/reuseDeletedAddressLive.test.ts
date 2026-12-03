// H26 live wiring (lib/webApp/publishFlow.ts liveReuseDeleted, lib/webApp/userExists.ts authFactsOf): the site row moves only from the deleted
// account, only in this server's mode and only while it is removed; the caller's claim facts come from the auth admin lookup.
import { afterEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({ calls: [] as Array<{ path: string; method?: string; prefer?: string; body?: any }>, answer: [] as any }));
vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  sbRest: vi.fn(async (path: string, init: any = {}) => { w.calls.push({ path, method: init.method, prefer: init.prefer, body: init.body }); return w.answer; }),
}));

import { liveReuseDeleted } from '../../lib/webApp/publishFlow.js';
import { authFactsOf } from '../../lib/webApp/userExists.js';

const GONE = '7c7c7c7c-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const env0 = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
afterEach(() => {
  w.calls = []; w.answer = [];
  vi.unstubAllGlobals();
  if (env0.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = env0.url;
  if (env0.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = env0.key;
});

describe('liveReuseDeleted.takeRow', () => {
  it('one conditional PATCH: this slug, the deleted account, this mode, still removed; unpublished and pointed at the new plan', async () => {
    w.answer = [{ slug: 'fresh-cuts' }];
    const ok = await liveReuseDeleted('live').takeRow('fresh-cuts', GONE, { user_id: USER, stripe_subscription_id: 'sub_new', environment: 'live' });
    expect(ok).toBe(true);
    expect(w.calls).toHaveLength(1);
    expect(w.calls[0]).toMatchObject({
      path: `web_app_sites?slug=eq.fresh-cuts&user_id=eq.${GONE}&environment=eq.live&removed_at=not.is.null`,
      method: 'PATCH', prefer: 'return=representation',
      body: { user_id: USER, stripe_subscription_id: 'sub_new', published_at: null, lapse_checked_at: null },
    });
    expect(Object.keys(w.calls[0].body).sort()).toEqual(['lapse_checked_at', 'published_at', 'stripe_subscription_id', 'updated_at', 'user_id']);
  });
  it('no row matched (moved meanwhile): false', async () => {
    w.answer = [];
    expect(await liveReuseDeleted('live').takeRow('fresh-cuts', GONE, { user_id: USER, stripe_subscription_id: 'sub_new', environment: 'live' })).toBe(false);
  });
  it('another mode than this server\'s: false, nothing written', async () => {
    expect(await liveReuseDeleted('test').takeRow('fresh-cuts', GONE, { user_id: USER, stripe_subscription_id: 'sub_new', environment: 'live' })).toBe(false);
    expect(w.calls).toEqual([]);
  });
});

describe('authFactsOf', () => {
  it('reads confirmed and proven from the admin user', async () => {
    process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: USER, email: 'a@b.co', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { email_proven: false } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await authFactsOf(USER)).toEqual({ id: USER, email: 'a@b.co', emailConfirmed: true, emailProven: false });
    expect(String((fetchMock.mock.calls[0] as any[])[0])).toBe(`https://sb.test/auth/v1/admin/users/${USER}`);
  });
  it('unconfirmed, gone, unconfigured or failing: never a claimable answer', async () => {
    process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: USER, email: 'a@b.co', email_confirmed_at: null }), { status: 200 })));
    expect(await authFactsOf(USER)).toMatchObject({ emailConfirmed: false });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    expect(await authFactsOf(USER)).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    expect(await authFactsOf(USER)).toBeNull();
    delete process.env.SUPABASE_URL;
    expect(await authFactsOf(USER)).toBeNull();
  });
});
