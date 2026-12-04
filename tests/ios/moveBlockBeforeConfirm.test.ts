// H14: Move subscription to or from a web or two-site account showed the "Move here" confirmation (409 confirm-required on the probe), and
// only the confirmed call answered 409 move-blocked-web-account (which the app shows as "Try again in a moment"). MOVE_BLOCK_BEFORE_CONFIRM=1:
// the probe answers move-blocked-web-account itself whenever the confirm step would: GATE_ANY_SOURCE=1 with a web or mixed receiver or giver,
// or ONE_SITE_GUARD=1 with a web or mixed receiver that the confirm step's guard refuses (after its account-has-site checks). For that guard
// case the probe reads the kind and asks the guard only for a web or mixed receiver (so the refusal is recorded and alerted at the probe, as it
// was at the confirm step, never emailed). Any other answer, or a failed read, keeps today's confirm-required. Off: today.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moveBlockBeforeConfirmOn, runTransfer, type TransferDeps } from '../../lib/ios/transfer.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';
import { checkTie, mayTakePurchase, type MayTakeDeps, type TieDecision } from '../../lib/account/mayTake.js';
import { accountKindReading, withoutFree, type EntitlementFact, type KindDeps, type WebSiteFact } from '../../lib/account/kind.js';
import type { AddressRow } from '../../lib/account/sites.js';
import { fakePurchasesDb } from './fakePurchasesDb.js';
import { fakeSites } from '../account/fakes/sites.js';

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

  it('on, ONE_SITE_GUARD=1 (GATE_ANY_SOURCE off): a web or mixed receiver is refused at the probe by the guard\'s own answer', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    for (const kind of ['web', 'mixed'] as K[]) {
      const s = setup(owned(), { kinds: { [A]: kind }, tie: { action: 'refuse', reason: kind === 'web' ? 'web-account' : 'mixed', slug: 'w' } });
      expect(await s.call(PROBE)).toEqual(BLOCKED);
      // Changed in review round 1: the probe now asks the guard (once, for a web or mixed receiver only) so the refusal is recorded and alerted.
      expect(s.tie.mock.calls).toEqual([[A, OTID, 'ios/transfer move (probe)']]);
      expect(s.kindOf).toHaveBeenCalledWith(A, 'Production');
      expect(await s.call(CONF)).toEqual(BLOCKED); // what the confirm step's guard answers today
      expect(s.db.row(OTID)!.user_id).toBe(O);
    }
  });

  it('merge fix (H14 x H97): with a probe tie wired, the Move probe asks it (it never closes a web Checkout page); the confirm step still uses the tie', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const s = setup(owned(), { kinds: { [A]: 'web' }, tie: { action: 'refuse', reason: 'web-account', slug: 'w' } });
    const probe = vi.fn(async (): Promise<TieDecision> => ({ action: 'refuse', reason: 'web-account', slug: 'w' }));
    s.deps.tieProbe = probe;
    expect(await s.call(PROBE)).toEqual(BLOCKED);
    expect(probe.mock.calls).toEqual([[A, OTID, 'ios/transfer move (probe)']]);
    expect(s.tie).not.toHaveBeenCalled();
    expect(await s.call(CONF)).toEqual(BLOCKED);
    expect(s.tie).toHaveBeenCalled();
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
    // The guard WOULD refuse each receiver (mixed, web-account): only the account-has-site checks keep the probe at confirm-required, and the
    // guard is never asked there, so nothing is recorded or alerted at the probe (review round 2).
    const site = setup([...owned(), other], { kinds: { [A]: 'mixed' }, tie: { action: 'refuse', reason: 'mixed', slug: 'w' } });
    expect(confirmRequired(await site.call(PROBE))).toBe(true);
    expect(site.tie).not.toHaveBeenCalled();
    expect(await site.call(CONF)).toEqual({ status: 409, body: { error: 'account-has-site', slug: 'a-site', reason: 'site' } });
    expect(site.tie).not.toHaveBeenCalled();
    const shop = setup(owned(), { kinds: { [A]: 'web' }, tie: { action: 'refuse', reason: 'web-account', slug: 'w' } });
    shop.shops[A] = { id: 'shop-a', ios_otid: null };
    expect(confirmRequired(await shop.call(PROBE))).toBe(true);
    expect(shop.tie).not.toHaveBeenCalled();
    expect(await shop.call(CONF)).toEqual({ status: 409, body: { error: 'account-has-site', slug: '', reason: 'shop' } });
    expect(shop.tie).not.toHaveBeenCalled();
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

  it('on, ONE_SITE_GUARD=1: a web receiver whose guard allows, cannot decide, answers other-apple-id or throws keeps confirm-required (never a 503)', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const answers: (TieDecision | 'throw')[] = [{ action: 'allow' }, { action: 'unavailable' }, { action: 'refuse', reason: 'other-apple-id', slug: 'a-site' }, 'throw'];
    for (const a of answers) {
      const s = setup(owned(), { kinds: { [A]: 'web' } });
      s.deps.tie = vi.fn(async () => { if (a === 'throw') throw new Error('guard down'); return a; });
      const r = await s.call(PROBE);
      expect(confirmRequired(r), JSON.stringify(a)).toBe(true);
      expect(s.deps.tie, JSON.stringify(a)).toHaveBeenCalledWith(A, OTID, 'ios/transfer move (probe)');
      expect(s.db.row(OTID)!.user_id).toBe(O);
    }
  });

  // The real kind read (accountKindReading over withoutFree, as the live wiring) and the real guard (checkTie over mayTakePurchase) over the
  // SAME rows: the probe answers move-blocked-web-account only when the confirmed call does, and the refusal is recorded at the probe.
  function realWorld(o: { webSites?: Record<string, WebSiteFact[]>; entitlements?: Record<string, EntitlementFact[]>; address?: AddressRow[]; extraRows?: any[] }) {
    const s = setup([...owned(), ...(o.extraRows ?? [])]);
    const sites = fakeSites(o.address ?? []).deps;
    const kindDeps: KindDeps = {
      webSites: async (uid) => o.webSites?.[uid] ?? [],
      applePurchases: async (uid) => [...s.db.rows.values()].filter((r) => r.user_id === uid) as any,
      entitlements: async (uid) => o.entitlements?.[uid] ?? [],
      // Every account here is on Free; with FREE_IS_WEB=1 that makes a web account, but the decision reads leave it out (withoutFree), as live.
      isFree: async () => true,
      now: () => NOW,
    };
    const mayDeps: MayTakeDeps = {
      kindDeps, env: () => 'Production',
      address: (uid, env) => sites.get(uid, env),
      purchase: async (otid) => (s.db.row(otid) as any) ?? null,
      purchaseOfSlug: async (slug) => { const p = [...s.db.rows.values()].find((r) => r.site_slug === slug); return p ? { original_transaction_id: p.original_transaction_id, user_id: p.user_id } : null; },
    };
    const report = vi.fn(async () => {});
    s.deps.kindOf = vi.fn((uid: string, env: 'Production' | 'Sandbox') => accountKindReading(uid, env, withoutFree(kindDeps)));
    s.deps.tie = vi.fn((uid: string, otid: string, where: string) => checkTie(uid, otid, where, { mode: () => 'enforce', mayTake: (u, t, m) => mayTakePurchase(u, t, mayDeps, { guard: m, sandboxTakeover: false }), report }));
    return { ...s, report };
  }

  it('on, ONE_SITE_GUARD=1, the real kind read and guard: the probe refuses only what the confirmed call refuses, and records it there', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    vi.stubEnv('FREE_IS_WEB', '1'); // a Free account would read as web if the Free read were not left out
    const published = (slug: string): WebSiteFact[] => [{ slug, published_at: '2026-09-01T00:00:00Z' }];
    const removedApple = { ...base, original_transaction_id: '3000000777', user_id: A, site_slug: 'a-old', published_at: '2026-08-01T00:00:00Z', removed_at: '2026-09-15T00:00:00Z', expires_at: '2026-09-01T00:00:00Z' };
    const cases: { name: string; world: Parameters<typeof realWorld>[0]; probe: 'blocked' | 'confirm'; confirm: 'blocked' | 'moved'; reason?: string }[] = [
      { name: 'a published web site', world: { webSites: { [A]: published('a-web') } }, probe: 'blocked', confirm: 'blocked', reason: 'web-account' },
      { name: 'a card plan and no site', world: { entitlements: { [A]: [{ stripe_subscription_id: 'sub_1', status: 'active' }] } }, probe: 'blocked', confirm: 'blocked', reason: 'web-account' },
      { name: 'a web site and a removed Apple site (mixed)', world: { webSites: { [A]: published('a-web') }, extraRows: [removedApple] }, probe: 'blocked', confirm: 'blocked', reason: 'mixed' },
      // The kind read does not see a web account, the guard does (a published web address row): the safe direction, the confirm step refuses.
      { name: 'only a published web address row', world: { address: [{ user_id: A, environment: 'Production', slug: 'a-web', holder: 'web', published_once: true }] }, probe: 'confirm', confirm: 'blocked' },
      // Free alone never makes a web account for a Move (withoutFree), at the probe or at the confirm step.
      { name: 'nothing (Free alone)', world: {}, probe: 'confirm', confirm: 'moved' },
      { name: 'an unpublished web site', world: { webSites: { [A]: [{ slug: 'a-web', published_at: null }] } }, probe: 'confirm', confirm: 'moved' },
    ];
    for (const c of cases) {
      const probeWorld = realWorld(c.world);
      const p = await probeWorld.call(PROBE);
      if (c.probe === 'blocked') expect(p, c.name).toEqual(BLOCKED);
      else expect(confirmRequired(p), c.name).toBe(true);
      // The probe's record: exactly the confirm step's (same reason), at the probe, never emailed. Nothing when the probe asks to confirm.
      expect(probeWorld.report.mock.calls.map((x: any) => ({ where: x[0].where, reason: x[0].reason, email: x[0].email, uid: x[0].uid, otid: x[0].otid })), c.name)
        .toEqual(c.probe === 'blocked' ? [{ where: 'ios/transfer move (probe)', reason: c.reason, email: false, uid: A, otid: OTID }] : []);
      expect(probeWorld.db.row(OTID)!.user_id, c.name).toBe(O);
      // A fresh world, the confirmed call alone (what the server answers if the app sent it): never more permissive than the probe.
      const confirmWorld = realWorld(c.world);
      const r = await confirmWorld.call(CONF);
      if (c.confirm === 'blocked') {
        expect(r, c.name).toEqual(BLOCKED);
        expect(confirmWorld.db.row(OTID)!.user_id, c.name).toBe(O);
      } else expect(r, c.name).toEqual({ status: 200, body: { moved: true, linked: true } });
      if (c.probe === 'blocked') expect(c.confirm, c.name).toBe('blocked');
    }
  });

  it('on: a purchase that is already the caller\'s, or not linked yet, answers as today (no probe check there)', async () => {
    vi.stubEnv('MOVE_BLOCK_BEFORE_CONFIRM', '1');
    vi.stubEnv('ONE_SITE_GUARD', '1');
    const mine = setup([{ ...base, user_id: A }], { kinds: { [A]: 'web' } });
    expect(await mine.call(PROBE)).toEqual({ status: 200, body: { moved: false, linked: true } });
    expect(mine.kindOf).not.toHaveBeenCalled();
  });
});
