// H175 UNRESOLVABLE_LAPSE_CLOSES: a lapsed Apple purchase that Apple's lookup no longer finds (cleared Sandbox history) was "no action, rotated
// to the back" on every sweep, so its taken_down_at was never stamped and Bookings, the Store and the plan answer stayed open for ever. With the
// switch the takedown pass treats such a row as inactive, only on Apple's "transaction not found" answer (HTTP 404 with errorCode 4040010) in
// the row's own environment: it stamps taken_down_at; a Sandbox row's website is left up, a Production row's is taken offline like any other
// lapse (round 3). Follow-up: a 404 with a retryable code or no code never counts (more in unresolvableLapseAppleCodes.test.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closesWhenGone, sweepIos, type IosSweepDeps } from '../../lib/ios/sweep.js';
import { makeVerifier, VerifyFailure, type AppleDecode, type AppleLookup, type AppleStatuses, type VerifiedTx } from '../../lib/ios/appleVerify.js';
import { purchaseLive } from '../../lib/ios/lapse.js';
import type { PurchaseRow, PurchasesRepo } from '../../lib/ios/purchases.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const PRODUCT = 'com.ibrahim1774.aibarber.bookings.monthly';
const lapsedRow = (otid: string, slug: string, over: Partial<PurchaseRow> = {}): PurchaseRow => ({
  original_transaction_id: otid, product_id: PRODUCT, environment: 'Sandbox', site_slug: slug, user_id: 'u1',
  expires_at: new Date(NOW - 3 * 86_400_000).toISOString(), revoked_at: null, last_notification: null,
  published_at: '2026-10-01T00:00:00Z', taken_down_at: null, lapse_checked_at: null, ...over,
} as PurchaseRow);

/** A not-found exactly as makeVerifier throws it, with what each environment answered (HTTP status, and Apple's errorCode when it sent one). */
const notFound = (misses: VerifyFailure['misses'], appleErrors?: VerifyFailure['appleErrors']) => {
  const e = new VerifyFailure('not-found'); e.misses = misses; if (appleErrors) e.appleErrors = appleErrors; return e;
};
/** Apple's non-retryable "transaction not found": HTTP 404 with errorCode 4040010 (follow-up: the code is now required). */
const GONE = { Production: 4040010, Sandbox: 4040010 } as const;
const CLEAN_SANDBOX_404 = notFound({ Production: 404, Sandbox: 404 }, GONE);

function world(takedowns: PurchaseRow[], restores: PurchaseRow[] = [], unpublished: PurchaseRow[] = []) {
  const markTakenDown = vi.fn(async (_o: string, _at: number) => {});
  const repo = {
    unpublishedBound: vi.fn(async () => unpublished), markPublished: vi.fn(async () => {}),
    restoreCandidates: vi.fn(async () => restores), takedownCandidates: vi.fn(async () => takedowns),
    markTakenDown, clearTakenDown: vi.fn(async () => {}), upsertVerified: vi.fn(async () => ({})), markLapseChecked: vi.fn(async () => {}),
  } as unknown as PurchasesRepo;
  const deployOffline = vi.fn(async (_s: string) => {});
  const publish = vi.fn(async (s: string) => ({ ok: true as const, siteId: s }));
  return { repo, markTakenDown, deployOffline, publish };
}
const run = (w: ReturnType<typeof world>, verify: (otid: string) => Promise<VerifiedTx>, extra: Partial<IosSweepDeps> = {}) =>
  sweepIos({ repo: w.repo, publish: w.publish, deployOffline: w.deployOffline, verify, ...extra }, 50, { now: () => NOW });

afterEach(() => vi.restoreAllMocks());

describe('H175: makeVerifier says what each environment answered on a not-found (nothing else changes)', () => {
  const BUNDLE = 'com.ibrahim1774.aibarber';
  const decode: AppleDecode = async () => ({ bundleId: BUNDLE, productId: PRODUCT, originalTransactionId: 'o1', transactionId: 't1' });
  const statuses: AppleStatuses = async () => ({ status: 200, items: [] });
  const verifier = (answers: Record<string, number>, dec: AppleDecode = decode) => {
    const lookup: AppleLookup = async (env) => (answers[env] === 200 ? { status: 200, signedTransactionInfo: 's' } : { status: answers[env] });
    return makeVerifier({ lookup, decode: dec, statuses, bundleId: BUNDLE });
  };
  const failure = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as VerifyFailure; } throw new Error('resolved'); };

  it('404 / 401 per environment, and a decode not-found as "decode"; the code stays not-found', async () => {
    expect(await failure(verifier({ Production: 404, Sandbox: 404 })('t1'))).toMatchObject({ code: 'not-found', misses: { Production: 404, Sandbox: 404 } });
    expect(await failure(verifier({ Production: 401, Sandbox: 401 })('t1'))).toMatchObject({ code: 'not-found', misses: { Production: 401, Sandbox: 401 } });
    const dec: AppleDecode = async (env) => { if (env === 'Sandbox') throw new VerifyFailure('not-found'); return decode(env, 's'); };
    expect(await failure(verifier({ Production: 404, Sandbox: 200 }, dec)('t1'))).toMatchObject({ code: 'not-found', misses: { Production: 404, Sandbox: 'decode' } });
  });

  it('no other failure carries it', async () => {
    const e = await failure(verifier({ Production: 404, Sandbox: 503 })('t1'));
    expect(e.code).toBe('apple-unavailable');
    expect(e.misses).toBeUndefined();
    expect(e.appleErrors).toBeUndefined();
  });

  it('follow-up: the lookup\'s Apple errorCode is kept per environment (appleErrors); an answer without one has no entry', async () => {
    const lookup: AppleLookup = async (env) => (env === 'Production' ? { status: 404, apiError: 4040002 } : { status: 404 });
    const e = await failure(makeVerifier({ lookup, decode, statuses, bundleId: BUNDLE })('t1'));
    expect(e).toMatchObject({ code: 'not-found', misses: { Production: 404, Sandbox: 404 } });
    expect(e.appleErrors).toEqual({ Production: 4040002 });
  });
});

describe('H175: closesWhenGone', () => {
  it('Sandbox: a 404 "transaction not found" (4040010) in Sandbox on a lapsed row', () => {
    expect(closesWhenGone(lapsedRow('o', 's'), CLEAN_SANDBOX_404, NOW)).toBe(true);
    expect(closesWhenGone(lapsedRow('o', 's'), notFound({ Production: 401, Sandbox: 404 }, { Sandbox: 4040010 }), NOW)).toBe(true);
  });

  it('follow-up: never on a 404 with no Apple code, or with a retryable one, in the row\'s own environment', () => {
    expect(closesWhenGone(lapsedRow('o', 's'), notFound({ Production: 404, Sandbox: 404 }), NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's'), notFound({ Production: 404, Sandbox: 404 }, { Production: 4040010 }), NOW)).toBe(false);
    for (const code of [4040002, 4040004, 4040006]) {
      expect(closesWhenGone(lapsedRow('o', 's'), notFound({ Production: 404, Sandbox: 404 }, { Production: 4040010, Sandbox: code }), NOW)).toBe(false);
    }
  });

  it('never on a 401 or a decode miss in the row\'s own environment (a bad or rotated key), nor on another code', () => {
    expect(closesWhenGone(lapsedRow('o', 's'), notFound({ Production: 404, Sandbox: 401 }, GONE), NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's'), notFound({ Production: 401, Sandbox: 401 }, GONE), NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's'), notFound({ Production: 404, Sandbox: 'decode' }, GONE), NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's'), new VerifyFailure('not-found'), NOW)).toBe(false); // no per-environment answers
    for (const code of ['bad-product', 'bad-bundle', 'apple-unavailable'] as const) expect(closesWhenGone(lapsedRow('o', 's'), new VerifyFailure(code), NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's'), new Error('network'), NOW)).toBe(false);
  });

  it('never on a row that is not lapsed, already taken down, or of unknown environment', () => {
    expect(closesWhenGone(lapsedRow('o', 's', { expires_at: new Date(NOW - 10 * 60_000).toISOString() }), CLEAN_SANDBOX_404, NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's', { taken_down_at: '2026-11-01T00:00:00Z' }), CLEAN_SANDBOX_404, NOW)).toBe(false);
    expect(closesWhenGone(lapsedRow('o', 's', { environment: null } as any), CLEAN_SANDBOX_404, NOW)).toBe(false);
  });

  it('Production: only with Apple\'s own word that it ended (a revocation or an ended notification stored last)', () => {
    const prod = (over: Partial<PurchaseRow>) => lapsedRow('o', 's', { environment: 'Production', ...over });
    const e = notFound({ Production: 404, Sandbox: 404 }, GONE);
    expect(closesWhenGone(prod({}), e, NOW)).toBe(false);
    expect(closesWhenGone(prod({ last_notification: 'DID_RENEW' }), e, NOW)).toBe(false);
    for (const t of ['EXPIRED', 'GRACE_PERIOD_EXPIRED', 'REVOKE']) expect(closesWhenGone(prod({ last_notification: t }), e, NOW)).toBe(true);
    expect(closesWhenGone(prod({ revoked_at: '2026-11-20T00:00:00Z' }), e, NOW)).toBe(true);
    expect(closesWhenGone(prod({ last_notification: 'EXPIRED' }), notFound({ Production: 401, Sandbox: 404 }, GONE), NOW)).toBe(false);
    // Follow-up: an ended Production row is still not closed on a 404 without Apple's code, or with a retryable one.
    expect(closesWhenGone(prod({ last_notification: 'EXPIRED' }), notFound({ Production: 404, Sandbox: 404 }), NOW)).toBe(false);
    expect(closesWhenGone(prod({ revoked_at: '2026-11-20T00:00:00Z' }), notFound({ Production: 404, Sandbox: 404 }, { Production: 4040006, Sandbox: 4040010 }), NOW)).toBe(false);
  });
});

describe('H175: the takedown pass', () => {
  it('reproduced, switch off: the row stays live for the gates, no stamp, the summary is today\'s', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const row = lapsedRow('o1', 'cuts');
    const w = world([row]);
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; });
    expect(w.markTakenDown).not.toHaveBeenCalled();
    expect(out.appleUnresolvable).toEqual(['cuts']);
    expect('unresolvableClosed' in out).toBe(false);
    expect(purchaseLive(row, NOW)).toBe(true); // Bookings, Store and the plan answer stay open
  });

  it('on: a lapsed Sandbox row Apple no longer finds gets taken_down_at (gates closed), website left up', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const row = lapsedRow('o1', 'cuts');
    const w = world([row]);
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; }, { closeUnresolvable: true });
    expect(w.markTakenDown).toHaveBeenCalledWith('o1', NOW);
    expect(w.deployOffline).not.toHaveBeenCalled();
    expect(out.unresolvableClosed).toEqual(['cuts']);
    expect(out.appleUnresolvable).toEqual(['cuts']);
    expect(purchaseLive({ ...row, taken_down_at: new Date(NOW).toISOString() }, NOW)).toBe(false);
  });

  it('on: a Sandbox row\'s website stays up even with IOS_TAKEDOWN_SANDBOX (takedownSandbox); a Production row is taken offline', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = world([lapsedRow('o1', 'sb'), lapsedRow('o2', 'pr', { environment: 'Production', last_notification: 'EXPIRED' })]);
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; }, { closeUnresolvable: true, takedownSandbox: true });
    expect(w.markTakenDown.mock.calls.map((c) => c[0])).toEqual(['o1', 'o2']);
    // Round 3: changed from "deployOffline never called" (a Production row stamped taken down with its website still live).
    expect(w.deployOffline.mock.calls.map((c) => c[0])).toEqual(['pr']);
    expect(out.unresolvableClosed).toEqual(['sb', 'pr']);
  });

  it('on: a Production row is stamped, then taken offline through the normal path (the app\'s "offline" lock and admin\'s taken-down are true)', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const order: string[] = [];
    const w = world([lapsedRow('o2', 'pr', { environment: 'Production', last_notification: 'EXPIRED' })]);
    w.markTakenDown.mockImplementation(async (o: string) => { order.push(`stamp:${o}`); });
    w.deployOffline.mockImplementation(async (s: string) => { order.push(`offline:${s}`); });
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; }, { closeUnresolvable: true });
    expect(order).toEqual(['stamp:o2', 'offline:pr']);
    expect(out.takenDown).toEqual(['pr']);
    expect(out.unresolvableClosed).toEqual(['pr']);
    expect(out.sandboxGatesClosed).toEqual([]);
    expect(w.repo.clearTakenDown).not.toHaveBeenCalled();
  });

  it('on, with TAKEDOWN_EMAIL\'s onTakenDown wired (Release 2 merge): an unresolvable Production takedown sends no letter (no Apple answer, not a failed payment) and nothing is logged as a mail failure', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onTakenDown = vi.fn(async () => 'sent');
    const w = world([lapsedRow('o2', 'pr', { environment: 'Production', last_notification: 'EXPIRED' })]);
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; }, { closeUnresolvable: true, onTakenDown });
    expect(out.takenDown).toEqual(['pr']);
    expect(out.unresolvableClosed).toEqual(['pr']);
    expect(onTakenDown).not.toHaveBeenCalled();
    expect(err.mock.calls.flat().join(' ')).not.toMatch(/takedown mail/);
  });

  it('on: a Production row whose offline deploy fails has its stamp cleared (retried next sweep); an unknown outcome keeps it', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const prod = (o: string, s: string) => lapsedRow(o, s, { environment: 'Production', revoked_at: '2026-11-20T00:00:00Z' });
    const w = world([prod('o1', 'fail'), prod('o2', 'unsure')]);
    w.deployOffline.mockImplementation(async (s: string) => {
      if (s === 'fail') throw new Error('vercel 500');
      throw Object.assign(new Error('timeout'), { indefinite: true });
    });
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; }, { closeUnresolvable: true });
    expect(w.repo.clearTakenDown).toHaveBeenCalledTimes(1);
    expect(w.repo.clearTakenDown).toHaveBeenCalledWith('o1');
    expect(out.takedownFailed).toEqual(['fail']);
    expect(out.takedownUncertain).toEqual(['unsure']);
    expect(out.unresolvableClosed).toEqual(['unsure']);
  });

  it('on: a 401, bad-product, an Apple error, or a Production row with no ended notification: no action, as before', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const errs: Record<string, unknown> = {
      a: notFound({ Production: 401, Sandbox: 401 }), b: new VerifyFailure('bad-product'), c: new Error('apple down'), d: CLEAN_SANDBOX_404,
    };
    const w = world([lapsedRow('a', 'sa'), lapsedRow('b', 'sb'), lapsedRow('c', 'sc'), lapsedRow('d', 'pd', { environment: 'Production' })]);
    const out = await run(w, async (otid) => { throw errs[otid]; }, { closeUnresolvable: true });
    expect(w.markTakenDown).not.toHaveBeenCalled();
    expect('unresolvableClosed' in out).toBe(false);
  });

  it('on: the publish and restore passes never stamp', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const unpublished = lapsedRow('p1', 'pub', { published_at: null });
    const restore = lapsedRow('r1', 'res', { taken_down_at: '2026-11-01T00:00:00Z', revoked_at: '2026-11-01T00:00:00Z' });
    const w = world([], [restore], [unpublished]);
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; }, { closeUnresolvable: true });
    expect(w.markTakenDown).not.toHaveBeenCalled();
    expect(w.publish).not.toHaveBeenCalled();
    expect('unresolvableClosed' in out).toBe(false);
  });

  it('on: a failed stamp is logged, not listed, and the sweep goes on', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = world([lapsedRow('o1', 'a'), lapsedRow('o2', 'b')]);
    w.markTakenDown.mockImplementationOnce(async () => { throw new Error('db down'); });
    const out = await run(w, async () => { throw CLEAN_SANDBOX_404; }, { closeUnresolvable: true });
    expect(out.unresolvableClosed).toEqual(['b']);
    expect(err.mock.calls.flat().join(' ')).toMatch(/closing an unresolvable lapsed row failed/);
  });
});
