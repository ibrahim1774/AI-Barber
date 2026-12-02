import { describe, it, expect, vi } from 'vitest';

// H111: the live query for Ready card orders (DELETE_CLOSURE_V2). The fake applies the filters the way PostgREST would and records them.
const rows: any[] = [];
const seen: string[] = [];
vi.mock('../../lib/bookings/repo.js', () => ({
  serviceClient: () => ({
    from: (table: string) => {
      const tests: Array<(r: any) => boolean> = []; let limit = Infinity;
      seen.push(`from ${table}`);
      const b: any = {
        select: () => b,
        eq: (c: string, v: unknown) => { seen.push(`eq ${c}=${v}`); tests.push((r) => r[c] === v); return b; },
        gt: (c: string, v: number) => { seen.push(`gt ${c}>${v}`); tests.push((r) => r[c] > v); return b; },
        neq: (c: string, v: unknown) => { seen.push(`neq ${c}!=${v}`); tests.push((r) => r[c] !== v); return b; },
        gte: (c: string, v: string) => { seen.push(`gte ${c}>=${v}`); tests.push((r) => Date.parse(r[c]) >= Date.parse(v)); return b; },
        in: (c: string, v: unknown[]) => { seen.push(`in ${c}`); tests.push((r) => v.includes(r[c])); return b; },
        order: (c: string) => { seen.push(`order ${c}`); return b; },
        limit: (n: number) => { seen.push(`limit ${n}`); limit = n; return b; },
        then: (res: any, rej: any) => Promise.resolve({ data: rows.filter((r) => tests.every((t) => t(r))).slice(0, limit), error: null }).then(res, rej),
      };
      return b;
    },
  }),
}));

import { liveOrderQueries } from '../../lib/ios/closeShop.js';

const row = (id: string, over: Record<string, unknown> = {}) => ({
  id, shop_id: 's1', status: 'ready', payment_method: 'card', payment_status: 'paid', amount_paid_cents: 3000, ...over,
});

describe('readyCardIds (H111)', () => {
  it('returns only this shop\'s Ready orders paid by card and not refunded in full, at most `limit`', async () => {
    rows.push(
      row('paid'), row('part', { payment_status: 'partially_refunded' }),
      row('refunded', { payment_status: 'refunded' }), row('manual', { payment_method: 'venmo' }), row('at-pickup', { payment_method: 'shop', payment_status: 'none', amount_paid_cents: 0 }),
      row('not-ready', { status: 'paid' }), row('other-shop', { shop_id: 's2' }), row('third'),
    );
    expect(await liveOrderQueries().readyCardIds!('s1', 10)).toEqual(['paid', 'part', 'third']);
    expect(await liveOrderQueries().readyCardIds!('s1', 2)).toEqual(['paid', 'part']);
    expect(seen).toContain('from ab_orders');
    expect(seen).toEqual(expect.arrayContaining(['eq status=ready', 'eq payment_method=card', 'gt amount_paid_cents>0', 'neq payment_status!=refunded', 'order created_at']));
  });
});

describe('readyRefundedCardIds (H111 review round 1)', () => {
  it('returns only this shop\'s Ready card orders refunded in full and touched since the closure started, at most `limit`', async () => {
    rows.length = 0; seen.length = 0;
    const since = '2026-11-02T12:00:00.000Z';
    const at = (iso: string) => ({ updated_at: iso });
    rows.push(
      row('swept', { payment_status: 'refunded', ...at('2026-11-02T12:05:00.000Z') }),
      row('swept2', { payment_status: 'refunded', ...at('2026-11-02T12:00:00.000Z') }),
      row('old-refund', { payment_status: 'refunded', ...at('2026-11-01T09:00:00.000Z') }),
      row('not-refunded', at('2026-11-02T12:05:00.000Z')),
      row('manual', { payment_method: 'venmo', payment_status: 'refunded', ...at('2026-11-02T12:05:00.000Z') }),
      row('not-ready', { status: 'cancelled', payment_status: 'refunded', ...at('2026-11-02T12:05:00.000Z') }),
      row('other-shop', { shop_id: 's2', payment_status: 'refunded', ...at('2026-11-02T12:05:00.000Z') }),
      row('nothing-paid', { amount_paid_cents: 0, payment_status: 'refunded', ...at('2026-11-02T12:05:00.000Z') }),
    );
    expect(await liveOrderQueries().readyRefundedCardIds!('s1', since, 10)).toEqual(['swept', 'swept2']);
    expect(await liveOrderQueries().readyRefundedCardIds!('s1', since, 1)).toEqual(['swept']);
    expect(seen).toEqual(expect.arrayContaining(['from ab_orders', 'eq status=ready', 'eq payment_method=card', 'gt amount_paid_cents>0', 'eq payment_status=refunded', `gte updated_at>=${since}`]));
  });
});
