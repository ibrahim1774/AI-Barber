// H175 follow-up (UNRESOLVABLE_LAPSE_CLOSES): only Apple's non-retryable "transaction not found" answer (HTTP 404 with errorCode 4040010,
// TransactionIdNotFoundError) in the purchase's own environment may close a lapsed purchase. A retryable 404 (4040002 account, 4040004 app,
// 4040006 original transaction "not found, try again"), any other 404 code, a 404 with no error code, an unknown code and a 401 never do:
// such a row is left alone and asked again next sweep, as with the switch off.
//
// The real defaultVerifier runs here with only the Apple library's API client faked (no network), so the errorCode Apple sends in its
// 404 body goes through the same code path as in production: APIException -> lookup -> makeVerifier -> the sweep's takedown pass.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { status: number; code?: unknown };
const apple = vi.hoisted(() => ({ answers: {} as Record<string, { status: number; code?: unknown }> }));
vi.mock('@apple/app-store-server-library', async (orig) => {
  const real = await orig<any>();
  class FakeClient {
    constructor(_k: string, _id: string, _iss: string, _b: string, private env: string) {}
    async getTransactionInfo(_id: string) {
      const a = apple.answers[this.env];
      throw a.code === undefined ? new real.APIException(a.status) : new real.APIException(a.status, a.code);
    }
    async getAllSubscriptionStatuses() { throw new real.APIException(500); }
  }
  return { ...real, AppStoreServerAPIClient: FakeClient };
});

import { APIError } from '@apple/app-store-server-library';
import { defaultVerifier, type VerifyFailure } from '../../lib/ios/appleVerify.js';
import { APPLE_TRANSACTION_ID_NOT_FOUND, closesWhenGone, sweepIos } from '../../lib/ios/sweep.js';
import { purchaseLive } from '../../lib/ios/lapse.js';
import type { PurchaseRow, PurchasesRepo } from '../../lib/ios/purchases.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const PRODUCT = 'com.ibrahim1774.aibarber.bookings.monthly';
const lapsedRow = (otid: string, slug: string, over: Partial<PurchaseRow> = {}): PurchaseRow => ({
  original_transaction_id: otid, product_id: PRODUCT, environment: 'Sandbox', site_slug: slug, user_id: 'u1',
  expires_at: new Date(NOW - 3 * 86_400_000).toISOString(), revoked_at: null, last_notification: null,
  published_at: '2026-10-01T00:00:00Z', taken_down_at: null, lapse_checked_at: null, ...over,
} as PurchaseRow);

function world(takedowns: PurchaseRow[]) {
  const repo = {
    unpublishedBound: vi.fn(async () => []), markPublished: vi.fn(async () => {}),
    restoreCandidates: vi.fn(async () => []), takedownCandidates: vi.fn(async () => takedowns),
    markTakenDown: vi.fn(async (_o: string, _at: number) => {}), clearTakenDown: vi.fn(async () => {}),
    upsertVerified: vi.fn(async () => ({})), markLapseChecked: vi.fn(async () => {}),
  };
  const deployOffline = vi.fn(async (_s: string) => {});
  const publish = vi.fn(async (s: string) => ({ ok: true as const, siteId: s }));
  return { repo, deployOffline, publish };
}
const sweep = (w: ReturnType<typeof world>, closeUnresolvable: boolean) => sweepIos({
  repo: w.repo as unknown as PurchasesRepo, publish: w.publish, deployOffline: w.deployOffline,
  verify: defaultVerifier(), closeUnresolvable,
}, 50, { now: () => NOW });

const failure = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as VerifyFailure; } throw new Error('resolved'); };
const answer = (Production: Answer, Sandbox: Answer) => { apple.answers = { Production, Sandbox }; };

beforeEach(() => {
  vi.stubEnv('APPLE_IAP_KEY_ID', 'KEY'); vi.stubEnv('APPLE_IAP_ISSUER_ID', 'ISS'); vi.stubEnv('APPLE_IAP_PRIVATE_KEY', 'PK');
  vi.stubEnv('APPLE_BUNDLE_ID', 'com.ibrahim1774.aibarber'); vi.stubEnv('APPLE_APP_ID', '6740000000');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Every 404 answer Apple's Get Transaction Info can give, plus the unclear ones. Only TRANSACTION_ID_NOT_FOUND may close. */
const NOT_CLOSING: [string, unknown][] = [
  ['4040002 ACCOUNT_NOT_FOUND_RETRYABLE (try again)', 4040002],
  ['4040004 APP_NOT_FOUND_RETRYABLE (try again)', 4040004],
  ['4040006 ORIGINAL_TRANSACTION_ID_NOT_FOUND_RETRYABLE (try again)', 4040006],
  ['4040001 ACCOUNT_NOT_FOUND (not the transaction)', 4040001],
  ['4040003 APP_NOT_FOUND (a setting, not the transaction)', 4040003],
  ['4040005 ORIGINAL_TRANSACTION_ID_NOT_FOUND (not this endpoint\'s answer)', 4040005],
  ['a 404 with no error code (no body)', undefined],
  ['an unknown 404 code', 4049999],
  ['the right code as a string (not what Apple sends)', '4040010'],
];

describe('H175 follow-up: the 404 code Apple sends reaches the verifier\'s not-found (nothing else changes)', () => {
  it('APPLE_TRANSACTION_ID_NOT_FOUND is the library\'s TRANSACTION_ID_NOT_FOUND (4040010)', () => {
    expect(APPLE_TRANSACTION_ID_NOT_FOUND).toBe(APIError.TRANSACTION_ID_NOT_FOUND);
    expect(APPLE_TRANSACTION_ID_NOT_FOUND).toBe(4040010);
  });

  it('each environment\'s code is kept next to its HTTP status; a 404 with no code has none; the answer is still not-found', async () => {
    answer({ status: 404, code: 4040010 }, { status: 404, code: 4040002 });
    expect(await failure(defaultVerifier()('2000000000000001'))).toMatchObject({
      code: 'not-found', misses: { Production: 404, Sandbox: 404 }, appleErrors: { Production: 4040010, Sandbox: 4040002 },
    });
    answer({ status: 401 }, { status: 404 });
    const e = await failure(defaultVerifier()('2000000000000001'));
    expect(e.code).toBe('not-found');
    expect(e.misses).toEqual({ Production: 401, Sandbox: 404 });
    expect(e.appleErrors ?? {}).toEqual({});
  });

  it('a retryable 404 is still not-found for every verify caller (publish, plan, restore): no new 503', async () => {
    for (const code of [4040002, 4040004, 4040006]) {
      answer({ status: 404, code }, { status: 404, code });
      expect((await failure(defaultVerifier()('2000000000000001'))).code).toBe('not-found');
    }
  });
});

describe('H175 follow-up: closesWhenGone reads Apple\'s code', () => {
  const nf = (misses: VerifyFailure['misses'], appleErrors?: Record<string, unknown>) =>
    Object.assign(new Error('not-found'), { code: 'not-found', misses, appleErrors });

  it('closes only on 404 + 4040010 in the row\'s own environment', () => {
    expect(closesWhenGone(lapsedRow('o', 's'), nf({ Sandbox: 404 }, { Sandbox: 4040010 }), NOW)).toBe(true);
    expect(closesWhenGone(lapsedRow('o', 's'), nf({ Production: 404, Sandbox: 404 }, { Production: 4040010 }), NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's'), nf({ Sandbox: 401 }, { Sandbox: 4040010 }), NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's'), nf({ Sandbox: 404 }), NOW)).toBe(false);
  });

  it.each(NOT_CLOSING)('never on %s', (_l, code) => {
    expect(closesWhenGone(lapsedRow('o', 's'), nf({ Production: 404, Sandbox: 404 }, { Production: 4040010, Sandbox: code }), NOW)).toBe(false);
    const prod = lapsedRow('o', 's', { environment: 'Production', last_notification: 'EXPIRED' });
    expect(closesWhenGone(prod, nf({ Production: 404, Sandbox: 404 }, { Production: code, Sandbox: 4040010 }), NOW)).toBe(false);
  });
});

describe('H175 follow-up: the takedown pass with the real verifier (UNRESOLVABLE_LAPSE_CLOSES=1)', () => {
  it('Sandbox row, Apple answers 404 4040010 (transaction not found): taken_down_at stamped, website left up', async () => {
    answer({ status: 404, code: 4040010 }, { status: 404, code: 4040010 });
    const w = world([lapsedRow('o1', 'cuts')]);
    const out = await sweep(w, true);
    expect(w.repo.markTakenDown).toHaveBeenCalledWith('o1', NOW);
    expect(w.deployOffline).not.toHaveBeenCalled();
    expect(out.unresolvableClosed).toEqual(['cuts']);
  });

  it.each(NOT_CLOSING)('Sandbox row, Apple answers %s: no stamp, still live, asked again next sweep', async (_l, code) => {
    // Production says "not found" outright: only the row's own environment counts.
    answer({ status: 404, code: 4040010 }, { status: 404, code });
    const row = lapsedRow('o1', 'cuts');
    const w = world([row]);
    const out = await sweep(w, true);
    expect(w.repo.markTakenDown).not.toHaveBeenCalled();
    expect(w.deployOffline).not.toHaveBeenCalled();
    expect('unresolvableClosed' in out).toBe(false);
    expect(out.appleUnresolvable).toEqual(['cuts']); // today's "no action, rotated to the back"
    expect(purchaseLive(row, NOW)).toBe(true);
  });

  it('Sandbox row, a 401 in Sandbox (even with the code): no stamp', async () => {
    answer({ status: 404, code: 4040010 }, { status: 401, code: 4040010 });
    const w = world([lapsedRow('o1', 'cuts')]);
    const out = await sweep(w, true);
    expect(w.repo.markTakenDown).not.toHaveBeenCalled();
    expect('unresolvableClosed' in out).toBe(false);
  });

  it('Production row that ended (EXPIRED): 4040010 takes it offline; a retryable 404 leaves the paying customer\'s site and gates alone', async () => {
    const row = () => lapsedRow('o2', 'pr', { environment: 'Production', last_notification: 'EXPIRED' });
    answer({ status: 404, code: 4040010 }, { status: 404, code: 4040010 });
    let w = world([row()]);
    let out = await sweep(w, true);
    expect(w.repo.markTakenDown).toHaveBeenCalledWith('o2', NOW);
    expect(w.deployOffline.mock.calls.map((c) => c[0])).toEqual(['pr']);
    expect(out.unresolvableClosed).toEqual(['pr']);

    for (const code of [4040002, 4040004, 4040006, undefined]) {
      answer({ status: 404, code }, { status: 404, code: 4040010 });
      w = world([row()]);
      out = await sweep(w, true);
      expect(w.repo.markTakenDown).not.toHaveBeenCalled();
      expect(w.deployOffline).not.toHaveBeenCalled();
      expect('unresolvableClosed' in out).toBe(false);
      expect(out.takenDown).toEqual([]);
    }
  });

  it('switch off: even 4040010 changes nothing (today\'s answer)', async () => {
    answer({ status: 404, code: 4040010 }, { status: 404, code: 4040010 });
    const w = world([lapsedRow('o1', 'cuts'), lapsedRow('o2', 'pr', { environment: 'Production', last_notification: 'EXPIRED' })]);
    const out = await sweep(w, false);
    expect(w.repo.markTakenDown).not.toHaveBeenCalled();
    expect(w.deployOffline).not.toHaveBeenCalled();
    expect('unresolvableClosed' in out).toBe(false);
    expect(out.appleUnresolvable).toEqual(['cuts', 'pr']);
  });
});
