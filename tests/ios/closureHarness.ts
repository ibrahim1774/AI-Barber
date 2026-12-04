// Shared fakes for the account-deletion closure tests: a controllable clock and the ports the live wiring
// backs with ab_events (first-seen anchor, the NULL-shop "refund owed" record).
import { expect } from 'vitest';
export const H = 3600_000;
export const SIX_H = 6 * H;

export function closureEnv(start: number) {
  const clock = { now: start };
  const seen = new Map<string, number>();
  const owed = new Map<string, any>();
  const flags = { failRecord: false, failResolve: false };
  const env = {
    now: () => clock.now,
    firstSeen: async (key: string) => {
      if (!seen.has(key)) seen.set(key, clock.now);
      return seen.get(key)!;
    },
    hasSeen: async (key: string) => seen.has(key),
    recordOwed: async (rec: any): Promise<'new' | 'existing'> => {
      if (flags.failRecord) throw new Error('events insert failed');
      const k = `${rec.row_kind}:${rec.row_id}`;
      if (owed.has(k)) return 'existing';
      owed.set(k, rec);
      return 'new';
    },
    resolveOwed: async (rec: any) => {
      if (flags.failResolve) throw new Error('events delete failed');
      owed.delete(`${rec.row_kind}:${rec.row_id}`);
    },
  };
  /** What the live ClosureDeps.owedRecorded reads: every saved record of this shop, as `kind:id`. */
  const owedKeys = async (shopId: string) => [...owed.values()].filter((r) => r.shop_id === shopId).map((r) => `${r.row_kind}:${r.row_id}`);
  return { clock, seen, owed, flags, env, owedKeys };
}

/** The four documented fields of a persisted record, nothing personal. */
export const owedFields = (rec: any) => ({
  stripe_account_id: rec.stripe_account_id, payment_intent_id: rec.payment_intent_id, owed_cents: rec.owed_cents, row_id: rec.row_id,
});

/** Just enough of the Supabase builder for the ab_events calls liveClosureEnv makes. */
export function fakeEvents() {
  const rows = new Map<string, any>();
  let nextId = 1;
  const db: any = {
    from(table: string) {
      expect(table).toBe('ab_events');
      const filters: Array<[string, unknown]> = [];
      let op: 'select' | 'upsert' | 'update' | 'delete' = 'select';
      let row: any; let opts: any; let patch: any;
      const col = (r: any, c: string) => { const [a, f] = c.split('->>'); return f === undefined ? r[a] : r[a]?.[f]; };
      const match = () => [...rows.values()].filter((r) => filters.every(([c, v]) => (col(r, c) ?? null) === v));
      const run = () => {
        if (op === 'upsert') {
          if (rows.has(row.dedupe_key)) return { data: opts?.ignoreDuplicates ? [] : [{ id: 0 }], error: null };
          rows.set(row.dedupe_key, { ...row, id: nextId++ });
          return { data: [{ id: nextId - 1 }], error: null };
        }
        if (op === 'update') { for (const r of match()) Object.assign(r, patch); return { data: null, error: null }; }
        if (op === 'delete') { for (const r of match()) rows.delete(r.dedupe_key); return { data: null, error: null }; }
        return { data: match(), error: null };
      };
      const b: any = {
        select: () => b, eq: (c: string, v: unknown) => { filters.push([c, v]); return b; },
        is: (c: string, v: unknown) => { filters.push([c, v]); return b; }, order: () => b, limit: () => b,
        upsert: (r: any, o: any) => { op = 'upsert'; row = r; opts = o; return b; },
        update: (p: any) => { op = 'update'; patch = p; return b; },
        delete: () => { op = 'delete'; return b; },
        maybeSingle: async () => { const d = (run().data as any[]) ?? []; return { data: d[0] ?? null, error: null }; },
        then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
      };
      return b;
    },
  };
  return { db, rows };
}
