// H110: an account delete's shop closure that ends with customers still owed money (needsRefund) or rows left as they were (notCancelled)
// tells the operator once (alertOwner), with ids only. Switch DELETE_CLOSURE_V2 off: nobody is told, exactly as before.
// closeShopForDeletion, alertClosureOwed and the live wiring (liveCloseShop) are the REAL code; the database, the live flow deps,
// the account email read and the mail are fakes. No mail is sent.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

const h = vi.hoisted(() => ({
  alerts: [] as Array<{ subject: string; lines: string[] }>,
  email: 'owner@example.com' as string | null,
  orders: [] as any[],
  events: new Map<string, any>(),
}));

// The service-role database behind the live closure: ab_events (closure markers and owed records), ab_shops (pause), ab_appointments, ab_orders.
vi.mock('../../lib/bookings/repo.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/bookings/repo.js')>()),
  serviceClient: () => ({
    from(table: string) {
      const q: any = { table, op: 'select', tests: [] as Array<(r: any) => boolean>, key: null as string | null, payload: null, single: false };
      const b: any = {
        select: () => b, order: () => b, limit: () => b, range: () => b, or: () => b,
        eq: (c: string, v: unknown) => { if (c === 'dedupe_key') q.key = v; q.tests.push((r: any) => col(r, c) === v); return b; },
        is: (c: string, v: unknown) => { q.tests.push((r: any) => (r[c] ?? null) === v); return b; },
        gt: (c: string, v: number) => { q.tests.push((r: any) => r[c] > v); return b; },
        gte: (c: string, v: string) => { q.tests.push((r: any) => r[c] >= v); return b; },
        neq: (c: string, v: unknown) => { q.tests.push((r: any) => r[c] !== v); return b; },
        in: (c: string, v: unknown[]) => { q.tests.push((r: any) => v.includes(r[c])); return b; },
        maybeSingle: () => { q.single = true; return b; },
        update: (p: any) => { q.op = 'update'; q.payload = p; return b; },
        upsert: (p: any) => { q.op = 'upsert'; q.payload = p; return b; },
        delete: () => { q.op = 'delete'; return b; },
        then: (res: any, rej: any) => Promise.resolve(answer(q)).then(res, rej),
      };
      return b;
    },
  }),
}));
/** A column, or a JSON field as PostgREST names it ('payload->>shop_id'). */
const col = (r: any, c: string) => { const [a, f] = c.split('->>'); return f === undefined ? r[a] : r[a]?.[f]; };
function answer(q: any) {
  if (q.table === 'ab_events') {
    if (q.op === 'select') return { data: q.single ? h.events.get(q.key) ?? null : [...h.events.values()].filter((r) => q.tests.every((t: any) => t(r))), error: null };
    if (q.op === 'upsert') { const fresh = !h.events.has(q.payload.dedupe_key); if (fresh) h.events.set(q.payload.dedupe_key, q.payload); return { data: fresh ? [{ id: 1 }] : [], error: null }; }
    if (q.op === 'update') { const cur = h.events.get(q.key); if (cur) Object.assign(cur, q.payload); return { error: null }; }
    return { error: null };
  }
  if (q.table === 'ab_shops') return { error: null };
  if (q.table === 'ab_orders') return { data: h.orders.filter((r) => q.tests.every((t: any) => t(r))), error: null };
  return { data: [], error: null }; // ab_appointments: no bookings
}
vi.mock('../../lib/bookings/live.js', () => ({
  liveDeps: () => ({ repo: { shopByOwner: async () => ({ id: 'shop1' }), appointmentById: async () => null, shopById: async () => null }, payments: {}, notify: async () => {}, now: () => Date.parse('2026-12-01T12:00:00Z') }),
}));
vi.mock('../../lib/store/live.js', () => ({ liveStoreDeps: () => ({ repo: { orderById: async () => null, shopById: async () => null }, payments: {}, notify: async () => {}, now: () => Date.parse('2026-12-01T12:00:00Z') }) }));
vi.mock('../../lib/webApp/emails.js', async (orig) => ({ ...(await orig<typeof import('../../lib/webApp/emails.js')>()), alertOwner: async (subject: string, lines: string[]) => { h.alerts.push({ subject, lines }); } }));
vi.mock('../../lib/webApp/userExists.js', () => ({ emailOfUser: async () => h.email }));

import { closeShopForDeletion, liveCloseShop, type Lane } from '../../lib/ios/closeShop.js';
import { alertClosureOwed } from '../../lib/ios/closureAlert.js';

const NOW = Date.parse('2026-12-01T12:00:00Z');
beforeEach(() => { h.alerts = []; h.email = 'owner@example.com'; h.orders = []; h.events = new Map(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const lane = (over: Partial<Lane> = {}): Lane => ({ label: 'order', open: async () => [], process: async () => ({ cancelled: true }), ...over });
const ports = (lanes: Lane[], reportOwed: any) => ({ shopIdFor: async () => 'shop1', lanes: () => lanes, now: () => NOW, reportOwed });

describe('H110: closeShopForDeletion tells reportOwed once it ends ok with someone still owed or left', () => {
  it('switch on: called once with the shop and the result when needsRefund or notCancelled is not empty', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const report = vi.fn(async () => {});
    const owed = lane({ open: async () => ['o1'], process: async () => ({ cancelled: true, needsRefund: true }) });
    const r = await closeShopForDeletion('u1', ports([owed], report));
    expect(r).toMatchObject({ ok: true, needsRefund: ['order:o1'] });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith('shop1', r);
    report.mockClear();
    await closeShopForDeletion('u1', ports([lane({ notCancelled: async () => ['o9'] })], report));
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('switch on: not called when nobody is owed or left, nor when the closure failed (the next call reports)', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const report = vi.fn(async () => {});
    await closeShopForDeletion('u1', ports([lane({ open: async () => ['o1'] })], report));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = lane({ open: async () => ['o1', 'o2'], process: async (id) => { if (id === 'o2') throw new Error('db down'); return { cancelled: true, needsRefund: true }; } });
    const f = await closeShopForDeletion('u1', ports([failing], report));
    err.mockRestore();
    expect(f.ok).toBe(false);
    expect(report).not.toHaveBeenCalled();
  });

  it('switch off: never called, exactly as before', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const report = vi.fn(async () => {});
    const r = await closeShopForDeletion('u1', ports([lane({ open: async () => ['o1'], process: async () => ({ cancelled: true, needsRefund: true }), notCancelled: async () => ['o9'] })], report));
    expect(r).toMatchObject({ ok: true, needsRefund: ['order:o1'], notCancelled: ['order:o9'] });
    expect(report).not.toHaveBeenCalled();
  });

  it('a failing report is logged and ignored: the result is unchanged', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await closeShopForDeletion('u1', ports([lane({ notCancelled: async () => ['o9'] })], async () => { throw new Error('mail down'); }));
    expect(r).toMatchObject({ ok: true, notCancelled: ['order:o9'] });
    expect(err).toHaveBeenCalled();
  });
});

describe('H110: alertClosureOwed (the operator alert)', () => {
  const r = { bookingsCancelled: 2, ordersCancelled: 1, needsRefund: ['booking:b1', 'order:o1'], notCancelled: ['order:o9'] };

  it('one alert with the account, the owner email, the shop and the ids; nothing else', async () => {
    expect(await alertClosureOwed('u1', 'shop1', r)).toBe(true);
    expect(h.alerts).toHaveLength(1);
    const { subject, lines } = h.alerts[0];
    expect(subject).toBe('Account delete: customers still to settle by hand');
    expect(lines).toEqual([
      'user: u1',
      'owner email: owner@example.com',
      'shop: shop1',
      'cancelled by this call: 2 bookings, 1 orders',
      'paid and NOT refunded automatically (the business must refund them): booking:b1, order:o1',
      'left as they were, not cancelled: order:o9',
      'Each owed amount (with the Stripe account and payment intent) is in ab_events, kind closure_refund_owed, payload shop_id shop1, including any from earlier attempts. The rows themselves go with the account.',
    ]);
    expect(lines.join('\n')).not.toContain('\u2014'); // no em dash
  });

  it('an email that cannot be read says unknown; empty lists say none', async () => {
    const deps = { email: async () => { throw new Error('auth down'); }, alert: async (subject: string, lines: string[]) => { h.alerts.push({ subject, lines }); } };
    await alertClosureOwed('u1', 'shop1', { bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: ['order:o9'] }, deps);
    expect(h.alerts[0].lines).toEqual(expect.arrayContaining(['owner email: (unknown)', 'paid and NOT refunded automatically (the business must refund them): (none)']));
  });

  it('never throws: a mail failure answers false, and a hung mail is cut at the timeout', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await alertClosureOwed('u1', 'shop1', r, { email: async () => null, alert: async () => { throw new Error('mail down'); } })).toBe(false);
    expect(await alertClosureOwed('u1', 'shop1', r, { email: async () => null, alert: () => new Promise(() => {}) }, 20)).toBe(false);
    err.mockRestore();
  });
});

describe('H110: the live closure (liveCloseShop) alerts through alertOwner', () => {
  const readyManual = { id: 'o-ready', shop_id: 'shop1', status: 'ready', payment_method: 'venmo', payment_status: 'paid', amount_paid_cents: 3000 };

  it('switch on: a Ready order left as it was gives one alert with the owner email, read while the account still exists', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    h.orders = [readyManual];
    const r = await liveCloseShop()('u1');
    expect(r).toMatchObject({ ok: true, notCancelled: ['order:o-ready'], shopPaused: true });
    expect(h.alerts).toHaveLength(1);
    expect(h.alerts[0].lines).toEqual(expect.arrayContaining(['user: u1', 'owner email: owner@example.com', 'shop: shop1', 'left as they were, not cancelled: order:o-ready']));
  });

  it('switch off: the same closure, no alert', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    h.orders = [readyManual];
    const r = await liveCloseShop()('u1');
    expect(r).toMatchObject({ ok: true, notCancelled: ['order:o-ready'] });
    expect(h.alerts).toEqual([]);
  });

  it('switch on, nothing owed or left: no alert', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    const r = await liveCloseShop()('u1');
    expect(r).toMatchObject({ ok: true, needsRefund: [], notCancelled: [] });
    expect(h.alerts).toEqual([]);
  });

  // Review round 1: an earlier, failed call of the same delete flagged a customer; this call flags nothing new.
  const owedRow = (shopId: string, kind: string, id: string) => ({
    shop_id: null, kind: 'closure_refund_owed', dedupe_key: `closure_owed:${kind}:${id}`,
    payload: { row_kind: kind, row_id: id, shop_id: shopId, stripe_account_id: 'acct_1', payment_intent_id: null, owed_cents: 3000, reason: 'manual-rail' },
  });

  it('switch on: the owed records an earlier call saved for this shop (and only this shop) are in the alert, though this call flagged nothing', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '1');
    for (const row of [owedRow('shop1', 'order', 'o-cash'), owedRow('shop1', 'booking', 'h-paid'), owedRow('shop2', 'order', 'o-other')]) h.events.set(row.dedupe_key, row);
    h.events.set('closure_seen:shop1:x', { shop_id: 'shop1', kind: 'closure_seen', dedupe_key: 'closure_seen:shop1:x', payload: { at: 1, key: 'x', shop_id: 'shop1' } });
    const r = await liveCloseShop()('u1');
    expect(r).toMatchObject({ ok: true, needsRefund: ['order:o-cash', 'booking:h-paid'], notCancelled: [] }); // review round 2: the answer lists them too
    expect(h.alerts).toHaveLength(1);
    expect(h.alerts[0].lines).toContain('paid and NOT refunded automatically (the business must refund them): order:o-cash, booking:h-paid');
  });

  it('switch off: the same records, no alert', async () => {
    vi.stubEnv('DELETE_CLOSURE_V2', '');
    const row = owedRow('shop1', 'order', 'o-cash');
    h.events.set(row.dedupe_key, row);
    expect(await liveCloseShop()('u1')).toMatchObject({ ok: true, needsRefund: [] });
    expect(h.alerts).toEqual([]);
  });
});
