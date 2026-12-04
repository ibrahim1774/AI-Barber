// H109: a delete that fails after the shop was closed says what the closure already did (an added `closure` field on the failure),
// so the app can tell the owner that customers were already told and the booking page and store are switched off.
// deleteAccount and closeShopForDeletion are the REAL code; the ports are fakes.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { deleteAccount } from '../../lib/ios/deleteAccount.js';
import { closeShopForDeletion, type ClosureResult, type Lane } from '../../lib/ios/closeShop.js';

const NOW = Date.parse('2026-12-01T12:00:00Z');

function mkDeps(closure: ClosureResult | (() => Promise<ClosureResult>), over: Record<string, unknown> = {}) {
  const calls: string[] = [];
  return {
    calls,
    getUser: vi.fn(async () => ({ id: 'u1' })),
    listSites: vi.fn(async () => [{ original_transaction_id: 't1', site_slug: 'fade-lab', environment: 'Production', published_at: 'x' }]),
    takeDown: vi.fn(async () => { calls.push('down'); }),
    purge: vi.fn(async () => { calls.push('purge'); }),
    deleteSites: vi.fn(async () => { calls.push('sites'); }),
    deleteUser: vi.fn(async () => { calls.push('user'); }),
    closeShop: vi.fn(async () => { calls.push('close'); return typeof closure === 'function' ? closure() : closure; }),
    ...over,
  } as any;
}
const did = { bookingsCancelled: 3, ordersCancelled: 1, needsRefund: ['booking:b2'], notCancelled: ['order:o9'] };

describe('H109: a failed delete reports what the shop closure already did', () => {
  it('the closure stopped part way (shop switched off, customers told): 500 retryable with `closure`, nothing taken down or deleted', async () => {
    const d = mkDeps({ ok: false, reason: 'cancel-failed', shopPaused: true, ...did });
    const r = await deleteAccount('Bearer jwt', d);
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...did } } });
    expect(d.calls).toEqual(['close']);
  });

  it('the shop was switched off but nothing was open: the answer still says the shop is off', async () => {
    const d = mkDeps({ ok: false, reason: 'refund-pending', shopPaused: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] });
    const r = await deleteAccount('Bearer jwt', d);
    expect(r.body).toEqual({ error: 'delete-failed', retryable: true, closure: { shopPaused: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] } });
  });

  it('a closure that did nothing (no shop, lookup or pause failed) answers exactly as before, with no `closure`', async () => {
    for (const c of [
      { ok: false as const, reason: 'pause-failed' as const, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] },
      { ok: false as const, reason: 'lookup-failed' as const, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] },
    ]) {
      expect(await deleteAccount('Bearer jwt', mkDeps(c))).toEqual({ status: 500, body: { error: 'delete-failed', retryable: true } });
    }
  });

  it('a closure that finished but a later step threw (the card plan cancel): the thrown error carries the closure and the answer reports it', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = mkDeps(async () => { throw Object.assign(new Error('stripe 500'), { closure: { ok: true, shopPaused: true, ...did } }); });
    const r = await deleteAccount('Bearer jwt', d);
    err.mockRestore();
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...did } } });
    expect(d.calls).toEqual(['close']);
  });

  it('a closure that threw without a result answers exactly as before', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await deleteAccount('Bearer jwt', mkDeps(async () => { throw new Error('boom'); }));
    err.mockRestore();
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed', retryable: true } });
  });

  it('the closure finished, then a takedown or the account delete failed: 500 (no retryable, as before) with `closure`', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const closed = { ok: true as const, shopPaused: true, ...did };
    let r = await deleteAccount('Bearer jwt', mkDeps(closed, { takeDown: vi.fn(async () => { throw new Error('vercel down'); }) }));
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed', closure: { shopPaused: true, ...did } } });
    r = await deleteAccount('Bearer jwt', mkDeps(closed, { deleteUser: vi.fn(async () => { throw new Error('auth down'); }) }));
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed', closure: { shopPaused: true, ...did } } });
    // Nothing closed (no shop): the later failure answers exactly as before.
    r = await deleteAccount('Bearer jwt', mkDeps({ ok: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] }, { takeDown: vi.fn(async () => { throw new Error('vercel down'); }) }));
    err.mockRestore();
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed' } });
  });

  it('a successful delete answers exactly as before: the summary when something was done, and never `shopPaused` or `closure`', async () => {
    let r = await deleteAccount('Bearer jwt', mkDeps({ ok: true, shopPaused: true, ...did }));
    expect(r).toEqual({ status: 200, body: { deleted: true, ...did } });
    r = await deleteAccount('Bearer jwt', mkDeps({ ok: true, shopPaused: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] }));
    expect(r).toEqual({ status: 200, body: { deleted: true } });
  });
});

describe('H109: closeShopForDeletion says whether it switched the shop off', () => {
  const lane = (ids: string[]): Lane => ({ label: 'booking', open: async () => ids, process: async () => ({ cancelled: true }) });
  const ports = (extra: Record<string, unknown>) => ({ shopIdFor: async () => 'shop1', lanes: () => [lane([])], now: () => NOW, ...extra });

  it('shopPaused is true once the pause succeeded, on success and on a later failure', async () => {
    expect(await closeShopForDeletion('u1', ports({ pauseShop: async () => {} }))).toMatchObject({ ok: true, shopPaused: true });
    const failing: Lane = { label: 'booking', open: async () => ['b1'], process: async () => { throw new Error('db down'); } };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await closeShopForDeletion('u1', { ...ports({ pauseShop: async () => {} }), lanes: () => [failing] });
    err.mockRestore();
    expect(r).toMatchObject({ ok: false, reason: 'cancel-failed', shopPaused: true });
  });

  it('no shop, a failed lookup or a failed pause: shopPaused is not set', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await closeShopForDeletion('u1', { ...ports({ pauseShop: async () => {} }), shopIdFor: async () => null })).shopPaused).toBeUndefined();
    expect((await closeShopForDeletion('u1', { ...ports({}), shopIdFor: async () => { throw new Error('db'); } })).shopPaused).toBeUndefined();
    const p = await closeShopForDeletion('u1', ports({ pauseShop: async () => { throw new Error('db'); } }));
    err.mockRestore();
    expect(p).toMatchObject({ ok: false, reason: 'pause-failed' });
    expect(p.shopPaused).toBeUndefined();
  });

  it('with the real closure: 7 bookings and a cap of 3 fail after 3, and the failed delete reports the 3 and the switched-off shop', async () => {
    const open = new Set(Array.from({ length: 7 }, (_, i) => `b${i}`));
    const l: Lane = { label: 'booking', open: async (n) => [...open].slice(0, n), process: async (id) => { open.delete(id); return { cancelled: true }; } };
    const closeShop = (uid: string) => closeShopForDeletion(uid, { shopIdFor: async () => 'shop1', lanes: () => [l], now: () => NOW, pauseShop: async () => {} }, { cap: 3 });
    const r = await deleteAccount('Bearer jwt', mkDeps({} as any, { closeShop }));
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, bookingsCancelled: 3, ordersCancelled: 0, needsRefund: [], notCancelled: [], moreRemaining: true } } });
  });
});

describe('H135: more than one call can handle says so (closure.moreRemaining), so the app can call again at once', () => {
  const world = (n: number) => {
    const open = new Set(Array.from({ length: n }, (_, i) => `b${i}`));
    const emailed: string[] = [];
    const l: Lane = { label: 'booking', open: async (k) => [...open].slice(0, k), process: async (id) => { open.delete(id); emailed.push(id); return { cancelled: true }; } };
    const closeShop = (uid: string) => closeShopForDeletion(uid, { shopIdFor: async () => 'shop1', lanes: () => [l], now: () => NOW, pauseShop: async () => {} }, { cap: 3 });
    return { open, emailed, deps: () => mkDeps({} as any, { closeShop }) };
  };

  it('7 bookings, 3 per call: two answers with moreRemaining (3 each), then the delete goes through; every customer emailed once', async () => {
    const x = world(7);
    const a = await deleteAccount('Bearer jwt', x.deps());
    expect(a.body).toEqual({ error: 'delete-failed', retryable: true, closure: { shopPaused: true, bookingsCancelled: 3, ordersCancelled: 0, needsRefund: [], notCancelled: [], moreRemaining: true } });
    const b = await deleteAccount('Bearer jwt', x.deps());
    expect((b.body as any).closure).toMatchObject({ bookingsCancelled: 3, moreRemaining: true });
    const c = await deleteAccount('Bearer jwt', x.deps());
    expect(c).toEqual({ status: 200, body: { deleted: true, bookingsCancelled: 1, ordersCancelled: 0, needsRefund: [], notCancelled: [] } });
    expect(x.emailed.sort()).toEqual(['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6']);
  });

  it('any other closure failure (a cancel that failed, a refund still pending) never says moreRemaining, even past the cap', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const reason of ['cancel-failed', 'refund-pending', 'lookup-failed', 'pause-failed'] as const) {
      const r = await deleteAccount('Bearer jwt', mkDeps({ ok: false, reason, shopPaused: true, ...did }));
      expect((r.body as any).closure, reason).toEqual({ shopPaused: true, ...did });
    }
    const failing = new Set(['b0']);
    const open = new Set(Array.from({ length: 7 }, (_, i) => `b${i}`));
    const l: Lane = { label: 'booking', open: async (k) => [...open].slice(0, k), process: async (id) => { if (failing.has(id)) throw new Error('db down'); open.delete(id); return { cancelled: true }; } };
    const closeShop = (uid: string) => closeShopForDeletion(uid, { shopIdFor: async () => 'shop1', lanes: () => [l], now: () => NOW, pauseShop: async () => {} }, { cap: 3 });
    const r = await deleteAccount('Bearer jwt', mkDeps({} as any, { closeShop }));
    err.mockRestore();
    expect((r.body as any).closure).toEqual({ shopPaused: true, bookingsCancelled: 2, ordersCancelled: 0, needsRefund: [], notCancelled: [] });
  });

  it('review round 1: the cap in one lane and a refund still pending in another is refund-pending, never moreRemaining, in either lane order', async () => {
    const pending: Lane = { label: 'order', open: async () => ['o1'], process: async () => ({ cancelled: false, retryLater: true }) };
    const pendingCarried: Lane = { label: 'order', open: async () => [], process: async () => ({ cancelled: false }), carried: async () => ['o2'], processCarried: async () => ({ needsRefund: false, retryLater: true }) };
    for (const [name, order] of [
      ['bookings capped, then an order refund pending', (b: Lane) => [b, pending]],
      ['an order refund pending, then bookings capped', (b: Lane) => [pending, b]],
      ['bookings capped, then an earlier refund still pending', (b: Lane) => [b, pendingCarried]],
    ] as const) {
      const open = new Set(Array.from({ length: 7 }, (_, i) => `b${i}`));
      const b: Lane = { label: 'booking', open: async (k) => [...open].slice(0, k), process: async (id) => { open.delete(id); return { cancelled: true }; } };
      const closeShop = (uid: string) => closeShopForDeletion(uid, { shopIdFor: async () => 'shop1', lanes: () => order(b), now: () => NOW, pauseShop: async () => {} }, { cap: 3 });
      expect(await closeShop('u1'), name).toMatchObject({ ok: false, reason: 'refund-pending' });
      const r = await deleteAccount('Bearer jwt', mkDeps({} as any, { closeShop }));
      expect(r.body, name).toEqual({ error: 'delete-failed', retryable: true, closure: { shopPaused: true, bookingsCancelled: 3, ordersCancelled: 0, needsRefund: [], notCancelled: [] } });
    }
  });

  it('review round 1: the cap in one lane and a failed cancel in another is cancel-failed, never moreRemaining', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken: Lane = { label: 'order', open: async () => ['o1'], process: async () => { throw new Error('db down'); } };
    const open = new Set(Array.from({ length: 7 }, (_, i) => `b${i}`));
    const b: Lane = { label: 'booking', open: async (k) => [...open].slice(0, k), process: async (id) => { open.delete(id); return { cancelled: true }; } };
    const r = await closeShopForDeletion('u1', { shopIdFor: async () => 'shop1', lanes: () => [b, broken], now: () => NOW }, { cap: 3 });
    err.mockRestore();
    expect(r).toMatchObject({ ok: false, reason: 'cancel-failed' });
  });

  it('a later failure after a finished closure, or a thrown card plan cancel, never says moreRemaining', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let r = await deleteAccount('Bearer jwt', mkDeps({ ok: true, shopPaused: true, ...did }, { takeDown: vi.fn(async () => { throw new Error('vercel down'); }) }));
    expect((r.body as any).closure).toEqual({ shopPaused: true, ...did });
    r = await deleteAccount('Bearer jwt', mkDeps(async () => { throw Object.assign(new Error('stripe 500'), { closure: { ok: true, shopPaused: true, ...did } }); }));
    err.mockRestore();
    expect((r.body as any).closure).toEqual({ shopPaused: true, ...did });
  });
});

describe('H110 review round 2: an answer the app never got (it gave up waiting) does not lose who is still owed', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  /** 5 upcoming bookings, 3 per call, and one order paid by Cash App: call 1 flags the order and stops at the cap. */
  const world = () => {
    const open = new Set(Array.from({ length: 5 }, (_, i) => `b${i}`));
    const orders = new Set(['o-cash']);
    const recorded: string[] = []; // the closure_refund_owed records, as owedRecordedLive reads them
    const bookings: Lane = { label: 'booking', open: async (k) => [...open].slice(0, k), process: async (id) => { open.delete(id); return { cancelled: true }; } };
    const cash: Lane = { label: 'order', open: async (k) => [...orders].slice(0, k), process: async (id) => { orders.delete(id); recorded.push(`order:${id}`); return { cancelled: true, needsRefund: true }; } };
    const closeShop = (uid: string) => closeShopForDeletion(uid, { shopIdFor: async () => 'shop1', lanes: () => [bookings, cash], now: () => NOW, pauseShop: async () => {}, owedRecorded: async () => [...recorded] }, { cap: 3 });
    return () => mkDeps({} as any, { closeShop });
  };

  it('DELETE_CLOSURE_V2=1: the last call flags no one itself, yet its 200 lists the customer an earlier, lost answer flagged', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const deps = world();
    const lost = await deleteAccount('Bearer jwt', deps());
    expect((lost.body as any).closure).toMatchObject({ moreRemaining: true, ordersCancelled: 1, needsRefund: ['order:o-cash'] });
    const r = await deleteAccount('Bearer jwt', deps());
    // Review round 3: the 200 also says its list is the whole delete's (needsRefundAll), so the app shows it alone.
    expect(r).toEqual({ status: 200, body: { deleted: true, bookingsCancelled: 2, ordersCancelled: 0, needsRefund: ['order:o-cash'], notCancelled: [], needsRefundAll: true } });
  });

  it('switch off: the same delete answers exactly as before (the 200 lists only what its own call saw)', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const deps = world();
    await deleteAccount('Bearer jwt', deps());
    const r = await deleteAccount('Bearer jwt', deps());
    expect(r).toEqual({ status: 200, body: { deleted: true, bookingsCancelled: 2, ordersCancelled: 0, needsRefund: [], notCancelled: [] } });
  });
});

describe('H110 review round 3: an answer whose list is the whole delete\'s says so (needsRefundAll), so the app can drop a customer refunded since', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  const closeShop = (owed: () => Promise<string[]>) => (uid: string) =>
    closeShopForDeletion(uid, { shopIdFor: async () => 'shop1', lanes: () => [], now: () => NOW, pauseShop: async () => {}, owedRecorded: owed });

  it('DELETE_CLOSURE_V2=1: a last call that did nothing and lists nobody still answers the four fields with needsRefundAll', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const r = await deleteAccount('Bearer jwt', mkDeps({} as any, { closeShop: closeShop(async () => []) }));
    expect(r).toEqual({ status: 200, body: { deleted: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [], needsRefundAll: true } });
  });

  it('DELETE_CLOSURE_V2=1, the records cannot be read: no needsRefundAll, and a call that did nothing answers exactly as before', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await deleteAccount('Bearer jwt', mkDeps({} as any, { closeShop: closeShop(async () => { throw new Error('db down'); }) }));
    err.mockRestore();
    expect(r).toEqual({ status: 200, body: { deleted: true } });
  });

  it('a later failure after a finished closure carries needsRefundAll in `closure`; a failed closure never does', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await deleteAccount('Bearer jwt', mkDeps({ ok: true, shopPaused: true, ...did, needsRefundAll: true } as any, { takeDown: vi.fn(async () => { throw new Error('vercel down'); }) }));
    expect(r).toEqual({ status: 500, body: { error: 'delete-failed', closure: { shopPaused: true, ...did, needsRefundAll: true } } });
    const t = await deleteAccount('Bearer jwt', mkDeps(async () => { throw Object.assign(new Error('stripe 500'), { closure: { ok: true, shopPaused: true, ...did, needsRefundAll: true } }); }));
    expect(t).toEqual({ status: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...did, needsRefundAll: true } } });
    const f = await deleteAccount('Bearer jwt', mkDeps({ ok: false, reason: 'cancel-failed', shopPaused: true, ...did, needsRefundAll: true } as any));
    err.mockRestore();
    expect(f).toEqual({ status: 500, body: { error: 'delete-failed', retryable: true, closure: { shopPaused: true, ...did } } });
  });

  it('switch off: a last call that did nothing answers { deleted: true } exactly as before', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const r = await deleteAccount('Bearer jwt', mkDeps({} as any, { closeShop: closeShop(async () => []) }));
    expect(r).toEqual({ status: 200, body: { deleted: true } });
  });
});
