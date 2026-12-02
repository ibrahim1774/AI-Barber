// H13 (plausible): Move subscription sends Apple's signed JWS of the current entitlement as proof of device. The server refuses a JWS signed
// more than 45 days ago (PROOF_MAX_AGE_MS, sized for a monthly renewal), even when it IS the purchase's latest transaction. A yearly
// subscriber's latest transaction can be up to a year old, so (if StoreKit hands back the JWS signed at purchase or renewal time, as the
// server's own comment assumes) the Move is refused 403 proof-invalid from day 46 of a yearly period. The server half is reproduced here;
// what StoreKit really stamps on the device is not testable locally.
// PROOF_AGE_BY_PERIOD=1: when the proof is Apple's latest transaction (latestTransactionId) of a YEARLY site product, the window is a year plus
// the same 45 days (PROOF_MAX_AGE_YEARLY_MS). Monthly products, the no-latest fallback, old renewals and every other check are unchanged.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROOF_MAX_AGE_MS, PROOF_MAX_AGE_YEARLY_MS, proofAgeByPeriodOn, runTransfer, type TransferDeps } from '../../lib/ios/transfer.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import type { DecodedTransaction, VerifiedTx } from '../../lib/ios/appleVerify.js';
import { fakePurchasesDb } from './fakePurchasesDb.js';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const OTID = '2000000123';
const LATEST = '2000000555';
const O = 'aaaaaaaa-1111-4111-8111-111111111111';
const A = 'bbbbbbbb-2222-4222-8222-222222222222';
const BUNDLE = 'com.ibrahim1774.aibarber';
const YEARLY = 'com.ibrahim1774.aibarber.hosting.yearly';
const MONTHLY = 'com.ibrahim1774.aibarber.hosting.monthly';
const txOf = (productId: string, latest: string | null): VerifiedTx => ({ originalTransactionId: OTID, transactionId: LATEST, latestTransactionId: latest ?? undefined, productId, environment: 'Production', expiresAt: NOW + 100 * DAY, revoked: false, status: 1, productPurchasedAt: NOW - 200 * DAY });
const owned = (productId: string) => [{ original_transaction_id: OTID, product_id: productId, environment: 'Production', site_slug: 'fade-lab', user_id: O, expires_at: null, revoked_at: null, last_notification: null, published_at: '2026-10-01T00:00:00Z', taken_down_at: null, lapse_checked_at: null, removed_at: null }];
/** Apple's decoded JWS: the latest transaction of the purchase, signed `ageDays` ago. */
const jwsOf = (productId: string, ageDays: number, over: Partial<DecodedTransaction> = {}): DecodedTransaction => ({ originalTransactionId: OTID, transactionId: LATEST, productId, bundleId: BUNDLE, environment: 'Production', signedDate: NOW - ageDays * DAY, expiresDate: NOW + 100 * DAY, ...over });
const CONF = { transactionId: '1', confirm: true, ownerToken: `tok:${O}:${OTID}`, proof: 'jws' };

/** `latest`: Apple's latest transaction id (null: Apple gave none, the expiry fallback). */
function setup(productId: string, proof: DecodedTransaction, latest: string | null = LATEST) {
  const db = fakePurchasesDb(owned(productId));
  const store = new Map<string, any>();
  const deps: TransferDeps = {
    verify: async () => txOf(productId, latest),
    repo: supabasePurchases(db.client),
    userOf: async (t) => (t === 'ta' ? { id: A } : null),
    emailOf: async () => null, allow: async () => true, now: () => NOW,
    shopSummary: async () => ({ hasShop: false }),
    intents: {
      async begin(i: any) { store.set(`${i.otid}:${i.to}`, { ...i }); }, async find(otid: string, to: string) { return store.get(`${otid}:${to}`) ?? null; },
      async pendingFor() { return []; }, async pendingFrom() { return []; },
      async pendingForOtid(otid: string) { return [...store.values()].filter((i: any) => i.otid === otid); },
      async finish(otid: string, to: string) { store.delete(`${otid}:${to}`); }, async cancel(otid: string, to: string) { store.delete(`${otid}:${to}`); },
    } as any,
    shopOf: async () => null,
    moveBusiness: async () => {},
    decodeProof: async () => proof,
    bundleId: BUNDLE, requireProof: true,
    ownerToken: (ow, t) => `tok:${ow}:${t}`,
  };
  return { db, call: (body: unknown = CONF) => runTransfer(body, deps, { authorization: 'Bearer ta' }) };
}
const PROOF_INVALID = { status: 403, body: { error: 'proof-invalid' } };
const MOVED = { status: 200, body: { moved: true, linked: true } };

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('H13: the proof window for a yearly plan (PROOF_AGE_BY_PERIOD)', () => {
  it('the switch is on only for exactly "1"; the yearly window is a year plus the monthly 45 days', () => {
    for (const [v, on] of [['1', true], ['true', false], ['', false]] as const) {
      vi.stubEnv('PROOF_AGE_BY_PERIOD', v);
      expect(proofAgeByPeriodOn(), v).toBe(on);
    }
    expect(PROOF_MAX_AGE_MS).toBe(45 * DAY);
    expect(PROOF_MAX_AGE_YEARLY_MS).toBe((366 + 45) * DAY);
  });

  it('switch off (today, reproduced): a yearly subscriber\'s LATEST transaction signed 46 or 200 days ago is refused 403 proof-invalid; nothing moves', async () => {
    for (const age of [46, 200]) {
      const s = setup(YEARLY, jwsOf(YEARLY, age));
      expect(await s.call(), String(age)).toEqual(PROOF_INVALID);
      expect(s.db.row(OTID)!.user_id).toBe(O);
    }
    // ...and the probe, so the app cannot even show the confirmation.
    expect(await setup(YEARLY, jwsOf(YEARLY, 200)).call({ transactionId: '1', proof: 'jws' })).toEqual(PROOF_INVALID);
  });

  it('on: a yearly plan\'s latest transaction is accepted up to a year plus 45 days old (probe and move)', async () => {
    vi.stubEnv('PROOF_AGE_BY_PERIOD', '1');
    for (const age of [46, 200, 366, 411]) {
      const s = setup(YEARLY, jwsOf(YEARLY, age));
      const probe: any = await s.call({ transactionId: '1', proof: 'jws' });
      expect(probe.body.error, String(age)).toBe('confirm-required');
      expect(await s.call(), String(age)).toEqual(MOVED);
      expect(s.db.row(OTID)!.user_id).toBe(A);
    }
  });

  it('on: older than a year plus 45 days is refused', async () => {
    vi.stubEnv('PROOF_AGE_BY_PERIOD', '1');
    expect(await setup(YEARLY, jwsOf(YEARLY, 412)).call()).toEqual(PROOF_INVALID);
  });

  it('on: a monthly plan keeps the 45 day window', async () => {
    vi.stubEnv('PROOF_AGE_BY_PERIOD', '1');
    expect(await setup(MONTHLY, jwsOf(MONTHLY, 45)).call()).toEqual(MOVED);
    expect(await setup(MONTHLY, jwsOf(MONTHLY, 46)).call()).toEqual(PROOF_INVALID);
  });

  it('on: an old renewal of a yearly plan (not the latest transaction) is still refused, however recent its signature', async () => {
    vi.stubEnv('PROOF_AGE_BY_PERIOD', '1');
    for (const age of [1, 200]) expect(await setup(YEARLY, jwsOf(YEARLY, age, { transactionId: '2000000111' })).call()).toEqual(PROOF_INVALID);
  });

  it('on: without Apple\'s latest transaction id (the expiry fallback) the 45 day window stays', async () => {
    vi.stubEnv('PROOF_AGE_BY_PERIOD', '1');
    expect(await setup(YEARLY, jwsOf(YEARLY, 200), null).call()).toEqual(PROOF_INVALID);
    expect(await setup(YEARLY, jwsOf(YEARLY, 44), null).call()).toEqual(MOVED);
  });

  it('on: every other check is unchanged (another purchase, bundle, environment, a signature from the future)', async () => {
    vi.stubEnv('PROOF_AGE_BY_PERIOD', '1');
    for (const over of [{ originalTransactionId: '999' }, { bundleId: 'com.evil' }, { environment: 'Sandbox' }, { signedDate: NOW + 6 * 60_000 }, { signedDate: undefined }] as Partial<DecodedTransaction>[]) {
      expect(await setup(YEARLY, jwsOf(YEARLY, 200, over)).call(), JSON.stringify(over)).toEqual(PROOF_INVALID);
    }
  });

  it('on: a yearly JWS for a different product than a site plan (the domain plan) keeps the 45 day window', async () => {
    vi.stubEnv('PROOF_AGE_BY_PERIOD', '1');
    expect(await setup(YEARLY, jwsOf('com.ibrahim1774.aibarber.domain.yearly', 200)).call()).toEqual(PROOF_INVALID);
  });
});
