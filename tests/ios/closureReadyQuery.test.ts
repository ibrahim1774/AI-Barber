import { describe, it, expect, vi } from 'vitest';

// H111: the live query for Ready card orders (DELETE_CLOSURE_V2). The fake applies the filters the way PostgREST would and records them.
const rows: any[] = [];
const seen: string[] = [];
vi.mock('../../lib/bookings/repo.js', () => ({
  serviceClient: () => ({
    from: (table: string) => {
      const tests: Array<(r: any) => boolean> = []; let limit = Infinity; let sort: ((a: any, b: any) => number) | null = null;
      seen.push(`from ${table}`);
      const b: any = {
        select: () => b,
        eq: (c: string, v: unknown) => { seen.push(`eq ${c}=${v}`); tests.push((r) => r[c] === v); return b; },
        gt: (c: string, v: number) => { seen.push(`gt ${c}>${v}`); tests.push((r) => r[c] > v); return b; },
        neq: (c: string, v: unknown) => { seen.push(`neq ${c}!=${v}`); tests.push((r) => r[c] !== v); return b; },
        gte: (c: string, v: string) => { seen.push(`gte ${c}>=${v}`); tests.push((r) => Date.parse(r[c]) >= Date.parse(v)); return b; },
        in: (c: string, v: unknown[]) => { seen.push(`in ${c}`); tests.push((r) => v.includes(r[c])); return b; },
        order: (c: string, o?: { ascending?: boolean }) => {
          const desc = o?.ascending === false;
          seen.push(`order ${c}${desc ? ' desc' : ''}`);
          sort = (x, y) => (Date.parse(x[c]) - Date.parse(y[c])) * (desc ? -1 : 1);
          return b;
        },
        limit: (n: number) => { seen.push(`limit ${n}`); limit = n; return b; },
        then: (res: any, rej: any) => {
          const hit = rows.filter((r) => tests.every((t) => t(r)));
          if (sort) hit.sort(sort);
          return Promise.resolve({ data: hit.slice(0, limit), error: null }).then(res, rej);
        },
      };
      return b;
    },
  }),
}));

import { liveOrderQueries } from '../../lib/ios/closeShop.js';

const row = (id: string, over: Record<string, unknown> = {}) => ({
  id, shop_id: 's1', status: 'ready', payment_method: 'card', payment_status: 'paid', amount_paid_cents: 3000, ...over,
});

describe('readyCardIds (H111; review round 2: marked Ready since the window start)', () => {
  it('returns only this shop\'s Ready orders paid by card, not refunded in full and marked Ready at/after readySinceIso, at most `limit`', async () => {
    const since = '2026-11-25T12:00:00.000Z';
    const ready = (iso: string | null) => ({ ready_at: iso });
    const recent = ready('2026-11-30T12:00:00.000Z');
    rows.push(
      row('paid', recent), row('part', { payment_status: 'partially_refunded', ...recent }),
      row('refunded', { payment_status: 'refunded', ...recent }), row('manual', { payment_method: 'venmo', ...recent }), row('at-pickup', { payment_method: 'shop', payment_status: 'none', amount_paid_cents: 0, ...recent }),
      row('not-ready', { status: 'paid', ...recent }), row('other-shop', { shop_id: 's2', ...recent }), row('third', ready(since)),
      row('old-ready', ready('2026-11-25T11:59:59.000Z')), row('no-ready-at', ready(null)),
    );
    expect(await liveOrderQueries().readyCardIds!('s1', 10, since)).toEqual(['paid', 'part', 'third']);
    expect(await liveOrderQueries().readyCardIds!('s1', 2, since)).toEqual(['paid', 'part']);
    expect(seen).toContain('from ab_orders');
    expect(seen).toEqual(expect.arrayContaining(['eq status=ready', 'eq payment_method=card', 'gt amount_paid_cents>0', 'neq payment_status!=refunded', `gte ready_at>=${since}`, 'order created_at']));
  });
});

describe('readyRefundAskedIds (H111 review round 2: replaces readyRefundedCardIds, no longer bounded by the closure start)', () => {
  it('returns this shop\'s Ready card orders with a refund asked for, of any age, newest change first, at most `limit`', async () => {
    rows.length = 0; seen.length = 0;
    const asked = (iso: string, over: Record<string, unknown> = {}) => ({ refund_due_cents: 3000, updated_at: iso, ...over });
    rows.push(
      row('old-refund', asked('2026-11-01T09:00:00.000Z', { payment_status: 'refunded' })),
      row('swept', asked('2026-11-04T12:05:00.000Z', { payment_status: 'refunded' })),
      row('pending', asked('2026-11-03T12:00:00.000Z')),
      row('never-asked', { refund_due_cents: 0, updated_at: '2026-11-04T13:00:00.000Z' }),
      row('manual', asked('2026-11-04T12:05:00.000Z', { payment_method: 'venmo', payment_status: 'refunded' })),
      row('not-ready', asked('2026-11-04T12:05:00.000Z', { status: 'cancelled', payment_status: 'refunded' })),
      row('other-shop', asked('2026-11-04T12:05:00.000Z', { shop_id: 's2', payment_status: 'refunded' })),
      row('nothing-paid', asked('2026-11-04T12:05:00.000Z', { amount_paid_cents: 0, payment_status: 'refunded' })),
    );
    expect(await liveOrderQueries().readyRefundAskedIds!('s1', 10)).toEqual(['swept', 'pending', 'old-refund']);
    expect(await liveOrderQueries().readyRefundAskedIds!('s1', 1)).toEqual(['swept']);
    expect(seen).toEqual(expect.arrayContaining(['from ab_orders', 'eq status=ready', 'eq payment_method=card', 'gt amount_paid_cents>0', 'gt refund_due_cents>0', 'order updated_at desc']));
    expect(seen.some((x) => x.startsWith('gte '))).toBe(false);
  });
});
