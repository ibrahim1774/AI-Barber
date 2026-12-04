// H113 review round 1: the LIVE wiring (liveDeleteDeps / liveWebDeleteDeps with DELETE_REVOKES_CONNECT=1) from the delete to the Stripe deauthorize.
// Only the Supabase service client (lib/bookings/repo.ts serviceClient) is faked and global fetch is stubbed: connectToRevoke and revokeConnect are the
// live deps, so a no-op revoke, a read that always answers null, or swapped deps fail here. Its own file: the module mock must not reach other tests.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const holder: { db: any } = { db: null };
vi.mock('../../lib/bookings/repo.js', async (orig) => ({ ...(await orig<typeof import('../../lib/bookings/repo.js')>()), serviceClient: () => holder.db }));

import { deleteAccount, liveDeleteDeps, type DeleteAccountDeps } from '../../lib/ios/deleteAccount.js';
import { liveWebDeleteDeps } from '../../lib/webApp/deleteAccount.js';

const DEAUTH = 'https://connect.stripe.com/oauth/deauthorize';
const saved = { ...process.env };
let posts: Array<{ url: string; body: Record<string, string> }> = [];

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://db.example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test';
  process.env.STRIPE_CONNECT_SECRET_KEY = 'sk_test_connect';
  process.env.STRIPE_CONNECT_CLIENT_ID = 'ca_test123';
  process.env.DELETE_REVOKES_CONNECT = '1';
  posts = [];
  // Nothing may reach the network: only the deauthorize answers, anything else throws.
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
    if (String(url) !== DEAUTH) throw new Error(`unexpected fetch ${url}`);
    posts.push({ url: String(url), body: Object.fromEntries(new URLSearchParams(String(init?.body ?? ''))) });
    return { ok: true, status: 200, json: async () => ({ stripe_user_id: 'acct_123' }) };
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { process.env = { ...saved }; holder.db = null; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

type Hang = 'shopOf' | 'owed' | 'shopIdByAccount';
const never = () => new Promise<never>(() => {});

/** supabase-js stand-in for ab_shops / ab_events: eq / is filters (payload->>key too), limit, maybeSingle. `hang`: those reads never answer. */
function fakeDb(tables: { ab_events: any[]; ab_shops: any[] }, hang: Hang[] = []) {
  return {
    tables,
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      const col = (r: any, c: string) => { const [a, f] = c.split('->>'); return f === undefined ? r[a] : r[a]?.[f]; };
      const run = () => ({ data: ((tables as any)[table] ?? []).filter((r: any) => filters.every(([c, v]) => (col(r, c) ?? null) === v)), error: null });
      const listHangs = table === 'ab_events' ? hang.includes('owed') : hang.includes('shopIdByAccount');
      const b: any = {
        select: () => b, eq: (c: string, v: unknown) => { filters.push([c, v]); return b; }, is: (c: string, v: unknown) => { filters.push([c, v]); return b; }, limit: () => b,
        maybeSingle: async () => (hang.includes('shopOf') ? never() : { data: run().data[0] ?? null, error: null }),
        then: (res: any, rej: any) => (listHangs ? never() : Promise.resolve(run())).then(res, rej),
      };
      return b;
    },
  };
}

const okClosure = () => ({ ok: true as const, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [] as string[], notCancelled: [] as string[] });
const owedRecord = { shop_id: null, kind: 'closure_refund_owed', payload: { shop_id: 'shop-1', stripe_account_id: 'acct_123', row_kind: 'booking', row_id: 'b1', owed_cents: 500, reason: 'refund-failed' } };

/** The live deps with every step except the two H113 ones replaced by fakes. deleteUser drops the owner's shop (the cascade). */
function withLiveRevoke(base: DeleteAccountDeps, db: ReturnType<typeof fakeDb>, over: Partial<DeleteAccountDeps> = {}): DeleteAccountDeps {
  return {
    ...base,
    getUser: async () => ({ id: 'u1' }),
    listSites: async () => [],
    takeDown: async () => {},
    purge: async () => {},
    moveInProgress: async () => false,
    closeShop: async () => okClosure(),
    deleteSites: async () => {},
    deleteUser: async (userId) => { db.tables.ab_shops = db.tables.ab_shops.filter((s) => s.owner_id !== userId); },
    ...over,
  };
}

const routes: Array<[string, () => DeleteAccountDeps]> = [
  ['liveDeleteDeps (old iOS route)', () => liveDeleteDeps()],
  ['liveWebDeleteDeps (web route)', () => liveWebDeleteDeps()],
  ['liveWebDeleteDeps (native single route, Apple-only: Stripe skipped)', () => liveWebDeleteDeps({ allowNoStripe: true, skipStripe: true })],
];

describe.each(routes)('%s with DELETE_REVOKES_CONNECT=1: the live revoke', (_name, make) => {
  it('a delete with nothing owed sends exactly one deauthorize for the shop\'s account, after the account is deleted', async () => {
    const db = fakeDb({ ab_shops: [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }], ab_events: [] });
    holder.db = db;
    const order: string[] = [];
    const deps = withLiveRevoke(make(), db, {
      deleteUser: async (userId) => { order.push('user-deleted'); db.tables.ab_shops = db.tables.ab_shops.filter((s) => s.owner_id !== userId); },
    });
    const f = globalThis.fetch as any;
    f.mockImplementationOnce(async (url: string, init: any) => { order.push('deauthorize'); posts.push({ url: String(url), body: Object.fromEntries(new URLSearchParams(String(init?.body ?? ''))) }); return { ok: true, status: 200, json: async () => ({}) }; });
    expect(await deleteAccount('Bearer t', deps)).toEqual({ status: 200, body: { deleted: true } });
    expect(posts).toEqual([{ url: DEAUTH, body: { client_id: 'ca_test123', stripe_user_id: 'acct_123' } }]);
    expect(order).toEqual(['user-deleted', 'deauthorize']);
  });
  it('a closure_refund_owed record with money owed for the shop: no deauthorize, the delete answers as before', async () => {
    const db = fakeDb({ ab_shops: [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }], ab_events: [owedRecord] });
    holder.db = db;
    expect(await deleteAccount('Bearer t', withLiveRevoke(make(), db))).toEqual({ status: 200, body: { deleted: true } });
    expect(posts).toHaveLength(0);
  });
  it('another shop still stores the account: no deauthorize', async () => {
    const db = fakeDb({ ab_shops: [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }, { id: 'shop-2', owner_id: 'u2', stripe_account_id: 'acct_123' }], ab_events: [] });
    holder.db = db;
    expect((await deleteAccount('Bearer t', withLiveRevoke(make(), db))).status).toBe(200);
    expect(posts).toHaveLength(0);
  });
  it('the account delete fails: no deauthorize', async () => {
    const db = fakeDb({ ab_shops: [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }], ab_events: [] });
    holder.db = db;
    const r = await deleteAccount('Bearer t', withLiveRevoke(make(), db, { deleteUser: async () => { throw new Error('auth down'); } }));
    expect(r.status).toBe(500);
    expect(posts).toHaveLength(0);
  });
});

describe('switch off: the live deps never read the shop or deauthorize', () => {
  it('no Supabase read and no POST', async () => {
    delete process.env.DELETE_REVOKES_CONNECT;
    const db = fakeDb({ ab_shops: [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }], ab_events: [] });
    const from = vi.spyOn(db, 'from');
    holder.db = db;
    for (const make of [() => liveDeleteDeps(), () => liveWebDeleteDeps({ allowNoStripe: true, skipStripe: true })]) {
      expect(await deleteAccount('Bearer t', withLiveRevoke(make(), db))).toEqual({ status: 200, body: { deleted: true } });
    }
    expect(from).not.toHaveBeenCalled();
    expect(posts).toHaveLength(0);
  });
});

describe('review round 1: a slow Supabase or Stripe never holds the delete\'s answer long (the app gives the whole delete 30 s)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const shops = () => [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }];
  /** Whether the delete has answered once `ms` have passed. */
  async function answeredBy(p: Promise<unknown>, ms: number) {
    let done = false;
    p.then(() => { done = true; }, () => { done = true; });
    await vi.advanceTimersByTimeAsync(ms);
    return done;
  }
  for (const [name, make] of routes) {
    it(`${name}: the read before the delete never answers (shop): after 2 s access is kept and the account is still deleted`, async () => {
      const db = fakeDb({ ab_shops: shops(), ab_events: [] }, ['shopOf']);
      holder.db = db;
      const deleteUser = vi.fn(async () => {});
      const p = deleteAccount('Bearer t', withLiveRevoke(make(), db, { deleteUser }));
      expect(await answeredBy(p, 2_000)).toBe(true);
      expect(await p).toEqual({ status: 200, body: { deleted: true } });
      expect(deleteUser).toHaveBeenCalledWith('u1');
      expect(posts).toHaveLength(0);
    });
    it(`${name}: the owed-records read never answers: after 2 s access is kept (never revoked without the owed answer)`, async () => {
      const db = fakeDb({ ab_shops: shops(), ab_events: [] }, ['owed']);
      holder.db = db;
      const p = deleteAccount('Bearer t', withLiveRevoke(make(), db));
      expect(await answeredBy(p, 2_000)).toBe(true);
      expect((await p).status).toBe(200);
      expect(posts).toHaveLength(0);
    });
    it(`${name}: the holder read after the delete never answers: the 200 comes within 3 s, nothing sent, logged as not revoked`, async () => {
      const db = fakeDb({ ab_shops: shops(), ab_events: [] }, ['shopIdByAccount']);
      holder.db = db;
      const p = deleteAccount('Bearer t', withLiveRevoke(make(), db));
      expect(await answeredBy(p, 3_000)).toBe(true);
      expect(await p).toEqual({ status: 200, body: { deleted: true } });
      expect(posts).toHaveLength(0);
      expect((console.error as any).mock.calls.some((c: unknown[]) => /acct_123 NOT confirmed revoked/.test(String(c[0])))).toBe(true);
    });
    it(`${name}: Stripe never answers the deauthorize (even ignoring the abort): the 200 comes within 3 s and the call is aborted`, async () => {
      const db = fakeDb({ ab_shops: shops(), ab_events: [] });
      holder.db = db;
      let signal: AbortSignal | undefined;
      (globalThis.fetch as any).mockImplementation((_url: string, init: any) => { signal = init?.signal; return never(); });
      const p = deleteAccount('Bearer t', withLiveRevoke(make(), db));
      expect(await answeredBy(p, 3_000)).toBe(true);
      expect(await p).toEqual({ status: 200, body: { deleted: true } });
      expect(signal?.aborted).toBe(true);
      expect((console.error as any).mock.calls.some((c: unknown[]) => /acct_123 NOT confirmed revoked/.test(String(c[0])))).toBe(true);
    });
  }
});
