// H113: an account delete never revoked the platform's Stripe Connect access (read_write) to the barber's own Stripe account.
// DELETE_REVOKES_CONNECT=1: after a delete that finished with nothing owed, the shop's connected account is deauthorized (best effort, logged).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { deleteAccount, liveDeleteDeps, REVOKE_READ_WAIT_MS, REVOKE_WAIT_MS } from '../../lib/ios/deleteAccount.js';
import { connectToRevoke, revokeConnect, deleteRevokesConnectOn, liveConnectRevokeDeps, REVOKE_BUDGET_MS, type ConnectRevokeDeps } from '../../lib/ios/revokeConnect.js';
import { liveWebDeleteDeps } from '../../lib/webApp/deleteAccount.js';

const saved = { ...process.env };
beforeEach(() => {
  process.env.STRIPE_CONNECT_SECRET_KEY = 'sk_test_connect';
  process.env.STRIPE_CONNECT_CLIENT_ID = 'ca_test123';
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { process.env = { ...saved }; vi.restoreAllMocks(); });

const okClosure = () => ({ ok: true as const, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [] as string[], notCancelled: [] as string[] });

function mkDeps(over: any = {}) {
  const calls: string[] = [];
  return {
    calls,
    getUser: vi.fn(async () => ({ id: 'u1' })),
    listSites: vi.fn(async () => []),
    takeDown: vi.fn(async () => {}),
    purge: vi.fn(async () => {}),
    deleteSites: vi.fn(async () => { calls.push('sites'); }),
    deleteUser: vi.fn(async () => { calls.push('user'); }),
    closeShop: vi.fn(async () => okClosure()),
    connectToRevoke: vi.fn(async (_u: string) => { calls.push('read'); return 'acct_123'; }),
    revokeConnect: vi.fn(async (a: string) => { calls.push(`revoke:${a}`); }),
    ...over,
  };
}

describe('deleteAccount with the revoke step (switch on: the two deps are present)', () => {
  it('a delete that finished with nothing owed: the account id is read before the account goes, and revoked only after it is deleted', async () => {
    const d = mkDeps();
    expect(await deleteAccount('Bearer t', d)).toEqual({ status: 200, body: { deleted: true } });
    expect(d.calls).toEqual(['read', 'sites', 'user', 'revoke:acct_123']);
    expect(d.connectToRevoke).toHaveBeenCalledWith('u1');
  });
  it('never revoked when the delete fails after the read (the account and its shop stay: access kept)', async () => {
    const d = mkDeps({ deleteUser: vi.fn(async () => { throw new Error('auth down'); }) });
    expect((await deleteAccount('Bearer t', d)).status).toBe(500);
    expect(d.revokeConnect).not.toHaveBeenCalled();
  });
  it('never revoked (or even read) when a takedown fails', async () => {
    const d = mkDeps({ listSites: vi.fn(async () => [{ original_transaction_id: 'o', site_slug: 's', environment: 'Production', published_at: null }]), takeDown: vi.fn(async () => { throw new Error('vercel'); }) });
    expect((await deleteAccount('Bearer t', d)).status).toBe(500);
    expect(d.connectToRevoke).not.toHaveBeenCalled();
    expect(d.revokeConnect).not.toHaveBeenCalled();
  });
  it('money still owed by this closure (needsRefund): access kept, the delete answers as before', async () => {
    const d = mkDeps({ closeShop: vi.fn(async () => ({ ...okClosure(), bookingsCancelled: 1, needsRefund: ['booking:b1'] })) });
    const r = await deleteAccount('Bearer t', d);
    expect(r.status).toBe(200);
    expect(d.connectToRevoke).not.toHaveBeenCalled();
    expect(d.revokeConnect).not.toHaveBeenCalled();
  });
  it('a booking the closure could not cancel (notCancelled): access kept', async () => {
    const d = mkDeps({ closeShop: vi.fn(async () => ({ ...okClosure(), notCancelled: ['booking:b2'] })) });
    expect((await deleteAccount('Bearer t', d)).status).toBe(200);
    expect(d.revokeConnect).not.toHaveBeenCalled();
  });
  it('the read finds nothing to revoke (null): no revoke', async () => {
    const d = mkDeps({ connectToRevoke: vi.fn(async () => null) });
    expect((await deleteAccount('Bearer t', d)).status).toBe(200);
    expect(d.revokeConnect).not.toHaveBeenCalled();
  });
  it('a failed read never fails the delete; access is kept', async () => {
    const d = mkDeps({ connectToRevoke: vi.fn(async () => { throw new Error('db down'); }) });
    expect(await deleteAccount('Bearer t', d)).toEqual({ status: 200, body: { deleted: true } });
    expect(d.deleteUser).toHaveBeenCalled();
    expect(d.revokeConnect).not.toHaveBeenCalled();
  });
  it('a failed revoke never turns the 200 into an error', async () => {
    const d = mkDeps({ revokeConnect: vi.fn(async () => { throw new Error('stripe down'); }) });
    expect(await deleteAccount('Bearer t', d)).toEqual({ status: 200, body: { deleted: true } });
  });
  it('no closeShop (no closure known): nothing read or revoked', async () => {
    const d = mkDeps({ closeShop: undefined });
    expect((await deleteAccount('Bearer t', d)).status).toBe(200);
    expect(d.connectToRevoke).not.toHaveBeenCalled();
  });
  it('switch off: the deps carry neither key, and a delete is exactly as before', async () => {
    const d = mkDeps({ connectToRevoke: undefined, revokeConnect: undefined });
    expect(await deleteAccount('Bearer t', d)).toEqual({ status: 200, body: { deleted: true } });
    expect(d.calls).toEqual(['sites', 'user']);
  });
});

describe('liveDeleteDeps: the keys exist only with DELETE_REVOKES_CONNECT=1', () => {
  beforeEach(() => { process.env.SUPABASE_URL = 'https://db.example.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test'; });
  it('off (unset, or any other value): absent', () => {
    delete process.env.DELETE_REVOKES_CONNECT;
    expect(deleteRevokesConnectOn()).toBe(false);
    let d: any = liveDeleteDeps();
    expect('connectToRevoke' in d || 'revokeConnect' in d).toBe(false);
    process.env.DELETE_REVOKES_CONNECT = 'true';
    d = liveDeleteDeps();
    expect('connectToRevoke' in d || 'revokeConnect' in d).toBe(false);
  });
  it('on: both present', () => {
    process.env.DELETE_REVOKES_CONNECT = '1';
    const d: any = liveDeleteDeps();
    expect(typeof d.connectToRevoke).toBe('function');
    expect(typeof d.revokeConnect).toBe('function');
  });
  it('on: the web delete deps (web route, native single route, old route with APP_DELETE_CANCELS_WEB) carry both too, whatever the options', () => {
    process.env.DELETE_REVOKES_CONNECT = '1';
    for (const o of [{}, { allowNoStripe: true }, { allowNoStripe: true, skipStripe: true }, { allowNoStripe: true, stripeOnce: true }]) {
      const d: any = liveWebDeleteDeps(o);
      expect(typeof d.connectToRevoke).toBe('function');
      expect(typeof d.revokeConnect).toBe('function');
    }
    delete process.env.DELETE_REVOKES_CONNECT;
    const off: any = liveWebDeleteDeps({ allowNoStripe: true });
    expect('connectToRevoke' in off || 'revokeConnect' in off).toBe(false);
  });
});

/** A small supabase-js stand-in for ab_events and ab_shops: eq / is filters (with payload->>key), limit, maybeSingle; `fail` makes a table answer an error. */
function fakeDb(tables: { ab_events?: any[]; ab_shops?: any[] }, fail: string[] = []) {
  const queries: Array<{ table: string; filters: Array<[string, unknown]> }> = [];
  const db: any = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      queries.push({ table, filters });
      const col = (r: any, c: string) => { const [a, f] = c.split('->>'); return f === undefined ? r[a] : r[a]?.[f]; };
      const run = () => (fail.includes(table) ? { data: null, error: { message: 'boom' } }
        : { data: ((tables as any)[table] ?? []).filter((r: any) => filters.every(([c, v]) => (col(r, c) ?? null) === v)), error: null });
      const b: any = {
        select: () => b, eq: (c: string, v: unknown) => { filters.push([c, v]); return b; }, is: (c: string, v: unknown) => { filters.push([c, v]); return b; }, limit: () => b,
        maybeSingle: async () => { const r = run(); return r.error ? r : { data: r.data[0] ?? null, error: null }; },
        then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
      };
      return b;
    },
  };
  return { db, queries };
}

describe('liveConnectRevokeDeps: the live reads (fake client)', () => {
  const owed = (payload: any) => ({ shop_id: null, kind: 'closure_refund_owed', payload });
  const rec = (over: any = {}) => ({ row_kind: 'booking', row_id: 'b1', shop_id: 'shop-1', stripe_account_id: 'acct_123', payment_intent_id: 'pi_1', owed_cents: 500, reason: 'refund-failed', ...over });
  it('shopOf reads the owner\'s shop with its account id; shopIdByAccount finds a shop by account id', async () => {
    const { db } = fakeDb({ ab_shops: [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }] });
    const d = liveConnectRevokeDeps(db);
    expect(await d.shopOf('u1')).toMatchObject({ id: 'shop-1', stripe_account_id: 'acct_123' });
    expect(await d.shopOf('u2')).toBeNull();
    expect(await d.shopIdByAccount('acct_123')).toBe('shop-1');
    expect(await d.shopIdByAccount('acct_999')).toBeNull();
  });
  it('moneyOwed: a record with money owed for this shop counts', async () => {
    expect(await liveConnectRevokeDeps(fakeDb({ ab_events: [owed(rec())] }).db).moneyOwed('shop-1', 'acct_123')).toBe(true);
  });
  it('moneyOwed: a record with exactly 0 owed does not count (a booking left as it was, owing nothing)', async () => {
    expect(await liveConnectRevokeDeps(fakeDb({ ab_events: [owed(rec({ owed_cents: 0, reason: 'not-cancelled' }))] }).db).moneyOwed('shop-1', 'acct_123')).toBe(false);
  });
  it('moneyOwed: a paid hold the webhook never recorded counts, even at 0', async () => {
    expect(await liveConnectRevokeDeps(fakeDb({ ab_events: [owed(rec({ owed_cents: 0, reason: 'paid-hold-unrecorded' }))] }).db).moneyOwed('shop-1', 'acct_123')).toBe(true);
  });
  it('moneyOwed: an amount that is not a number counts', async () => {
    expect(await liveConnectRevokeDeps(fakeDb({ ab_events: [owed(rec({ owed_cents: 'x' }))] }).db).moneyOwed('shop-1', 'acct_123')).toBe(true);
    expect(await liveConnectRevokeDeps(fakeDb({ ab_events: [owed(rec({ owed_cents: undefined }))] }).db).moneyOwed('shop-1', 'acct_123')).toBe(true);
  });
  it('moneyOwed: a record of another shop that names this account counts; one of another shop and account does not', async () => {
    expect(await liveConnectRevokeDeps(fakeDb({ ab_events: [owed(rec({ shop_id: 'shop-old' }))] }).db).moneyOwed('shop-1', 'acct_123')).toBe(true);
    expect(await liveConnectRevokeDeps(fakeDb({ ab_events: [owed(rec({ shop_id: 'shop-9', stripe_account_id: 'acct_9' }))] }).db).moneyOwed('shop-1', 'acct_123')).toBe(false);
  });
  it('moneyOwed: only closure_refund_owed rows with no shop (the ones the cascade keeps) are read', async () => {
    const { db, queries } = fakeDb({ ab_events: [{ shop_id: 'shop-1', kind: 'closure_seen', payload: rec() }] });
    expect(await liveConnectRevokeDeps(db).moneyOwed('shop-1', 'acct_123')).toBe(false);
    for (const q of queries) expect(q.filters).toEqual(expect.arrayContaining([['shop_id', null], ['kind', 'closure_refund_owed']]));
  });
  it('a failed read throws (so the delete keeps access)', async () => {
    await expect(liveConnectRevokeDeps(fakeDb({}, ['ab_events']).db).moneyOwed('shop-1', 'acct_123')).rejects.toThrow(/refund-owed/);
    await expect(liveConnectRevokeDeps(fakeDb({}, ['ab_shops']).db).shopOf('u1')).rejects.toThrow(/shop lookup/);
    await expect(liveConnectRevokeDeps(fakeDb({}, ['ab_shops']).db).shopIdByAccount('acct_1')).rejects.toThrow(/shop lookup/);
  });
  it('end to end on the fake: an owed record keeps access (connectToRevoke null), none gives the account', async () => {
    const shops = [{ id: 'shop-1', owner_id: 'u1', stripe_account_id: 'acct_123' }];
    expect(await connectToRevoke('u1', liveConnectRevokeDeps(fakeDb({ ab_shops: shops, ab_events: [owed(rec())] }).db))).toBeNull();
    expect(await connectToRevoke('u1', liveConnectRevokeDeps(fakeDb({ ab_shops: shops, ab_events: [] }).db))).toBe('acct_123');
  });
});

function revokeDeps(over: Partial<ConnectRevokeDeps> = {}, response: { status?: number; body?: any } = { body: { stripe_user_id: 'acct_123' } }) {
  const posts: Array<{ url: string; init: any }> = [];
  const deps: ConnectRevokeDeps = {
    shopOf: vi.fn(async () => ({ id: 'shop-1', stripe_account_id: 'acct_123' })),
    moneyOwed: vi.fn(async () => false),
    shopIdByAccount: vi.fn(async () => null),
    fetch: vi.fn(async (url: string, init: any) => { posts.push({ url, init }); const s = response.status ?? 200; return { ok: s < 300, status: s, json: async () => response.body ?? {} }; }),
    ...over,
  };
  return { deps, posts };
}

describe('connectToRevoke (read before the account is deleted)', () => {
  it('the shop of this account and its connected account id', async () => {
    const { deps } = revokeDeps();
    expect(await connectToRevoke('u1', deps)).toBe('acct_123');
    expect(deps.shopOf).toHaveBeenCalledWith('u1');
    expect(deps.moneyOwed).toHaveBeenCalledWith('shop-1', 'acct_123');
  });
  it('no shop, no account id, or a malformed id: nothing', async () => {
    expect(await connectToRevoke('u1', revokeDeps({ shopOf: vi.fn(async () => null) }).deps)).toBeNull();
    expect(await connectToRevoke('u1', revokeDeps({ shopOf: vi.fn(async () => ({ id: 's', stripe_account_id: null })) }).deps)).toBeNull();
    expect(await connectToRevoke('u1', revokeDeps({ shopOf: vi.fn(async () => ({ id: 's', stripe_account_id: 'acct_1&x=y' })) }).deps)).toBeNull();
  });
  it('money recorded as still owed for this shop or account (an earlier delete attempt let it go): access kept', async () => {
    expect(await connectToRevoke('u1', revokeDeps({ moneyOwed: vi.fn(async () => true) }).deps)).toBeNull();
  });
  it('a failed read throws (the caller keeps access)', async () => {
    await expect(connectToRevoke('u1', revokeDeps({ moneyOwed: vi.fn(async () => { throw new Error('db'); }) }).deps)).rejects.toThrow('db');
  });
});

describe('revokeConnect (after the account is deleted)', () => {
  it('posts the deauthorize with the platform client id and the account, and reports revoked', async () => {
    const { deps, posts } = revokeDeps();
    expect(await revokeConnect('acct_123', deps)).toBe('revoked');
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe('https://connect.stripe.com/oauth/deauthorize');
    expect(posts[0].init.method).toBe('POST');
    expect(posts[0].init.headers.Authorization).toBe('Bearer sk_test_connect');
    expect(Object.fromEntries(new URLSearchParams(posts[0].init.body))).toEqual({ client_id: 'ca_test123', stripe_user_id: 'acct_123' });
    expect(posts[0].init.signal).toBeInstanceOf(AbortSignal);
  });
  it('another shop still stores the account: never deauthorized', async () => {
    const { deps, posts } = revokeDeps({ shopIdByAccount: vi.fn(async () => 'shop-2') });
    expect(await revokeConnect('acct_123', deps)).toBe('held-by-shop');
    expect(posts).toHaveLength(0);
  });
  it('the Connect key or client id missing: nothing sent', async () => {
    delete process.env.STRIPE_CONNECT_CLIENT_ID;
    const { deps, posts } = revokeDeps();
    expect(await revokeConnect('acct_123', deps)).toBe('not-configured');
    expect(posts).toHaveLength(0);
  });
  it('Stripe refuses (for example the account is not connected any more): reported, never thrown', async () => {
    const { deps } = revokeDeps({}, { status: 401, body: { error: 'invalid_client', error_description: 'not connected' } });
    expect(await revokeConnect('acct_123', deps)).toBe('refused');
    expect(console.error).toHaveBeenCalled();
  });
  it('a network failure or a failed shop lookup: failed, never thrown', async () => {
    expect(await revokeConnect('acct_123', revokeDeps({ fetch: vi.fn(async () => { throw new Error('ECONNRESET'); }) as any }).deps)).toBe('failed');
    expect(await revokeConnect('acct_123', revokeDeps({ shopIdByAccount: vi.fn(async () => { throw new Error('db'); }) }).deps)).toBe('failed');
  });
});

describe('review round 1: the Connect steps are capped (they run inside the app\'s 30 s delete, around the irreversible step)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const never = () => new Promise<never>(() => {});
  async function answeredBy(p: Promise<unknown>, ms: number) {
    let done = false;
    p.then(() => { done = true; }, () => { done = true; });
    await vi.advanceTimersByTimeAsync(ms);
    return done;
  }
  it('the caps: 2 s for the read before the delete, 3 s for the revoke after it, which aborts its own work at 2.5 s', () => {
    expect([REVOKE_READ_WAIT_MS, REVOKE_WAIT_MS, REVOKE_BUDGET_MS]).toEqual([2_000, 3_000, 2_500]);
  });
  it('deleteAccount: a read that never answers keeps access after 2 s and the delete goes on (any deps)', async () => {
    const d = mkDeps({ connectToRevoke: vi.fn(() => never()) });
    const p = deleteAccount('Bearer t', d);
    expect(await answeredBy(p, 1_999)).toBe(false);
    expect(await answeredBy(p, 1)).toBe(true);
    expect(await p).toEqual({ status: 200, body: { deleted: true } });
    expect(d.calls).toEqual(['sites', 'user']);
    expect(d.revokeConnect).not.toHaveBeenCalled();
  });
  it('deleteAccount: a revoke that never answers holds the 200 for 3 s at most (any deps)', async () => {
    const d = mkDeps({ revokeConnect: vi.fn(() => never()) });
    const p = deleteAccount('Bearer t', d);
    expect(await answeredBy(p, 3_000)).toBe(true);
    expect(await p).toEqual({ status: 200, body: { deleted: true } });
    expect(d.revokeConnect).toHaveBeenCalledWith('acct_123');
  });
  it('revokeConnect: Stripe never answers (even ignoring the abort): timed-out at 2.5 s, the call aborted, logged as not revoked', async () => {
    let signal: AbortSignal | undefined;
    const { deps } = revokeDeps({ fetch: vi.fn((_u: string, init: any) => { signal = init?.signal; return never(); }) as any });
    const p = revokeConnect('acct_123', deps);
    expect(await answeredBy(p, 2_499)).toBe(false);
    expect(await answeredBy(p, 1)).toBe(true);
    expect(await p).toBe('timed-out');
    expect(signal?.aborted).toBe(true);
    expect((console.error as any).mock.calls.some((c: unknown[]) => /acct_123 NOT confirmed revoked/.test(String(c[0])))).toBe(true);
  });
  it('revokeConnect: the holder read never answers: timed-out, nothing sent', async () => {
    const { deps, posts } = revokeDeps({ shopIdByAccount: vi.fn(() => never()) });
    const p = revokeConnect('acct_123', deps);
    expect(await answeredBy(p, 2_500)).toBe(true);
    expect(await p).toBe('timed-out');
    expect(posts).toHaveLength(0);
  });
  it('revokeConnect: an answer in time is unchanged (revoked), and nothing is left waiting', async () => {
    const { deps, posts } = revokeDeps();
    expect(await revokeConnect('acct_123', deps)).toBe('revoked');
    expect(posts).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
