// H14: Move subscription to or from a web or two-site account showed the "Move here" confirmation (409 confirm-required on the probe), and
// only the confirmed call answered 409 move-blocked-web-account (which the app shows as "Try again in a moment"). MOVE_BLOCK_BEFORE_CONFIRM=1:
// the probe answers move-blocked-web-account itself whenever the confirm step would: GATE_ANY_SOURCE=1 with a web or mixed receiver or giver,
// or ONE_SITE_GUARD=1 with a web or mixed receiver that the confirm step's guard would refuse (after its account-has-site checks). The probe
// never asks the guard (it records), reads only the kind, and a failed read keeps today's confirm-required. Off: today.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moveBlockBeforeConfirmOn, runTransfer, type TransferDeps } from '../../lib/ios/transfer.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import type { TieDecision } from '../../lib/account/mayTake.js';
import { fakePurchasesDb } from './fakePurchasesDb.js';

const NOW = 1_800_000_000_000;
const OTID = '2000000123';
const O = 'aaaaaaaa-1111-4111-8111-111111111111';
const A = 'bbbbbbbb-2222-4222-8222-222222222222';
const TX: VerifiedTx = { originalTransactionId: OTID, transactionId: '2000000555', latestTransactionId: '2000000555', productId: 'com.ibrahim1774.aibarber.store.monthly', environment: 'Production', expiresAt: NOW + 86_400_000, revoked: false, status: 1, productPurchasedAt: NOW - 1000 };
const base = { original_transaction_id: OTID, product_id: TX.productId, environment: 'Production', site_slug: null, user_id: null, expires_at: null, revoked_at: null, last_notification: null, published_at: null, taken_down_at: null, lapse_checked_at: null, removed_at: null };
const owned = () => [{ ...base, user_id: O, site_slug: 'fade-lab', published_at: '2026-10-01T00:00:00Z' }];
const tok = (owner: string) => `tok:${owner}:${OTID}`;
const PROBE = { transactionId: '1' };
const CONF = { transactionId: '1', confirm: true, ownerToken: tok(O) };
const BLOCKED = { status: 409, body: { error: 'move-blocked-web-account', message: 'This subscription cannot be moved to or from an account that has a website made on the web. Contact support and we will sort it out.' } };

type K = 'web' | 'apple' | 'mixed' | 'neither';
const reading = (kind: K) => ({ kind, holdsWebAddress: kind === 'web' || kind === 'mixed', holdsAppleAddress: kind === 'apple' || kind === 'mixed' });

function setup(rows: any[], o: { kinds?: Record<string, K>; tie?: TieDecision | null; kindOf?: TransferDeps['kindOf'] } = {}) {
  const db = fakePurchasesDb(rows);
  const repo = supabasePurchases(db.client);
  const store = new Map<string, any>();
  const shops: Record<string, { id: string; ios_otid: string | null }> = {};
  const kindOf = vi.fn(o.kindOf ?? (async (u: string) => reading(o.kinds?.[u] ?? 'neither')));
  const tie = vi.fn(async (_u: string, _o: string, _w: string): Promise<TieDecision> => o.tie ?? { action: 'allow' });
  const begin = vi.fn(async (i: any) => { store.set(`${i.otid}:${i.to}`, { ...i }); });
  const deps: TransferDeps = {
    verify: async () => TX, repo,
    userOf: async (t) => (t === 'ta' ? { id: A } : t === 'to' ? { id: O } : null),
    emailOf: async (id) => (id === O ? 'alice@gmail.com' : null),
    allow: async () => true, now: () => NOW,
    shopSummary: async () => ({ hasShop: false }),
    intents: {
      begin, async find(otid: string, to: string) { return store.get(`${otid}:${to}`) ?? null; },
      async pendingFor() { return []; }, async pendingFrom() { return []; },
      async pendingForOtid(otid: string) { return [...store.values()].filter((i: any) => i.otid === otid); },
      async finish(otid: string, to: string) { store.delete(`${otid}:${to}`); }, async cancel(otid: string, to: string) { store.delete(`${otid}:${to}`); },
    } as any,
    shopOf: async (u) => shops[u] ?? null,
    moveBusiness: vi.fn(async () => {}),
    decodeProof: async () => { throw new Error('no proof in these tests'); },
    bundleId: 'com.ibrahim1774.aibarber', requireProof: false,
    ownerToken: (ow, t) => `tok:${ow}:${t}`,
    kindOf, ...(o.tie === null ? {} : { tie }),
  };
  return { db, deps, kindOf, tie, begin, shops, call: (body: unknown) => runTransfer(body, deps, { authorization: 'Bearer ta' }) };
}
const confirmRequired = (r: any) => r.status === 409 && r.body.error === 'confirm-required';

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H14: the Move probe answers move-blocked-web-account before "Move here" (MOVE_BLOCK_BEFORE_CONFIRM)', () => {
  it('the switch is on only for exactly "1"', () => {
    for (const [v, on] of [['1', true], ['true', false], ['', false]] as const) {
      vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', v);
      expect(moveBlockBeforeConfirmOn(), v).toBe(on);
    }
  });

  it('switch off (today, the bug): GATE_ANY_SOURCE=1 and a web receiver: the probe asks to confirm, only the confirm is refused', async () => {
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    const s = setup(owned(), { kinds: { [A]: 'web' } });
    expect(confirmRequired(await s.call(PROBE))).toBe(true);
    expect(await s.call(CONF)).toEqual(BLOCKED);
    expect(s.db.row(OTID)!.user_id).toBe(O);
  });

  it('switch off, ONE_SITE_GUARD=1, GATE_ANY_SOURCE off: the probe reads no kind and asks no guard (today)', async () => {
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const s = setup(owned(), { kinds: { [A]: 'web' }, tie: { action: 'refuse', reason: 'web-account', slug: 'w' } });
    expect(confirmRequired(await s.call(PROBE))).toBe(true);
    expect(s.kindOf).not.toHaveBeenCalled();
    expect(s.tie).not.toHaveBeenCalled();
  });

  it('on, GATE_ANY_SOURCE=1: a web or mixed receiver, or a web or mixed giver, is refused at the probe with the confirm step\'s answer; nothing written', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    for (const kinds of [{ [A]: 'web' }, { [A]: 'mixed' }, { [O]: 'web' }, { [O]: 'mixed' }] as Record<string, K>[]) {
      const s = setup(owned(), { kinds });
      expect(await s.call(PROBE)).toEqual(BLOCKED);
      expect(await s.call(CONF)).toEqual(BLOCKED); // the confirm step answers the same, as today
      expect(s.db.row(OTID)!.user_id).toBe(O);
      expect(s.begin).not.toHaveBeenCalled();
      expect(s.tie).not.toHaveBeenCalled(); // the probe never asks the guard (it records); the confirm's webBlock answers first
    }
  });

  it('on, GATE_ANY_SOURCE=1: Apple and neither accounts still get the confirmation, and the move goes through', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    for (const kinds of [{ [A]: 'apple', [O]: 'apple' }, { [A]: 'neither', [O]: 'apple' }] as Record<string, K>[]) {
      const s = setup(owned(), { kinds });
      expect(confirmRequired(await s.call(PROBE))).toBe(true);
      expect(await s.call(CONF)).toEqual({ status: 200, body: { moved: true, linked: true } });
    }
  });

  it('on, ONE_SITE_GUARD=1 (GATE_ANY_SOURCE off): a web or mixed receiver is refused at the probe without asking the guard', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    for (const kind of ['web', 'mixed'] as K[]) {
      const s = setup(owned(), { kinds: { [A]: kind }, tie: { action: 'refuse', reason: kind === 'web' ? 'web-account' : 'mixed', slug: 'w' } });
      expect(await s.call(PROBE)).toEqual(BLOCKED);
      expect(s.tie).not.toHaveBeenCalled();
      expect(s.kindOf).toHaveBeenCalledWith(A, 'Production');
      expect(await s.call(CONF)).toEqual(BLOCKED); // what the confirm step's guard answers today
      expect(s.db.row(OTID)!.user_id).toBe(O);
    }
  });

  it('on, ONE_SITE_GUARD=1: a web giver is NOT refused at the probe (the guard checks only the receiver; GATE_ANY_SOURCE is off)', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const s = setup(owned(), { kinds: { [O]: 'web', [A]: 'apple' } });
    expect(confirmRequired(await s.call(PROBE))).toBe(true);
    expect(s.kindOf).toHaveBeenCalledTimes(1);
  });

  it('on, ONE_SITE_GUARD=1: where the confirm step answers account-has-site first (a live site or a shop of its own), the probe stays confirm-required', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const other = { ...base, original_transaction_id: '3000000999', user_id: A, site_slug: 'a-site', published_at: '2026-10-01T00:00:00Z' };
    const site = setup([...owned(), other], { kinds: { [A]: 'mixed' } });
    expect(confirmRequired(await site.call(PROBE))).toBe(true);
    expect(await site.call(CONF)).toEqual({ status: 409, body: { error: 'account-has-site', slug: 'a-site', reason: 'site' } });
    const shop = setup(owned(), { kinds: { [A]: 'web' } });
    shop.shops[A] = { id: 'shop-a', ios_otid: null };
    expect(confirmRequired(await shop.call(PROBE))).toBe(true);
    expect(await shop.call(CONF)).toEqual({ status: 409, body: { error: 'account-has-site', slug: '', reason: 'shop' } });
  });

  it('on, ONE_SITE_GUARD=alert or off, or no guard dep: the probe reads no kind (the confirm step does not refuse there either)', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    for (const g of ['alert', '']) {
      vi.stubEnv('ONE_SITE_GUARD', g);
      const s = setup(owned(), { kinds: { [A]: 'web' } });
      expect(confirmRequired(await s.call(PROBE)), g).toBe(true);
      expect(s.kindOf).not.toHaveBeenCalled();
    }
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const n = setup(owned(), { kinds: { [A]: 'web' }, tie: null });
    expect(confirmRequired(await n.call(PROBE))).toBe(true);
    expect(n.kindOf).not.toHaveBeenCalled();
  });

  it('on: a kind read that fails at the probe keeps today\'s confirm-required (never a 503 there); the confirm step still fails closed', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('GATE_ANY_SOURCE', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const s = setup(owned(), { kindOf: async () => { throw new Error('db down'); } });
    expect(confirmRequired(await s.call(PROBE))).toBe(true);
    expect((await s.call(CONF)).status).toBe(503);
    expect(s.db.row(OTID)!.user_id).toBe(O);
  });

  it('on: a purchase that is already the caller\'s, or not linked yet, answers as today (no probe check there)', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const mine = setup([{ ...base, user_id: A }], { kinds: { [A]: 'web' } });
    expect(await mine.call(PROBE)).toEqual({ status: 200, body: { moved: false, linked: true } });
    expect(mine.kindOf).not.toHaveBeenCalled();
  });
});
