// H163 (Apple half): TAKEDOWN_EMAIL (=== '1', default off). When the iOS sweep has really taken a Production site offline and Apple says
// the subscription is in billing retry (status 3: the renewal payment failed), the owner gets one "your website is offline" letter right
// then, instead of only Apple's final EXPIRED notice weeks later. It claims the same once-only row as the "plan has ended" letter
// (ios_billing_emails: otid, 'expired', the period's expiresDate), so that later notice sends nothing more. Voluntary expiry (status 2),
// a refund or revocation, Sandbox: no letter. Off: nothing is read or written, and the sweep is exactly as before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { iosOfflineEmail } from '../../lib/ios/emails.js';
import { onIosTakedown, onSubscriptionNotice, type IosEmailDeps, type PurchaseLite } from '../../lib/ios/emailFlows.js';
import { sweepIos } from '../../lib/ios/sweep.js';
import type { PurchaseRow, PurchasesRepo } from '../../lib/ios/purchases.js';
import type { VerifiedTx } from '../../lib/ios/appleVerify.js';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const EXP = NOW - 2 * 3600_000;
beforeEach(() => { vi.stubEnv('WEB_APP_REPLY_TO', ''); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('iosOfflineEmail (proposed wording, owner to approve)', () => {
  it('golden: named', () => {
    const m = iosOfflineEmail({ firstName: 'Sam Cutter' });
    expect(m.subject).toBe('Sam, your website is offline');
    expect(m.text).toBe([
      'Your website is offline', '',
      'Hi Sam,', '',
      'Apple could not renew your Prime Barber plan, so your website is offline. We keep your website. To bring it back, update your payment method in your Apple ID subscription settings.', '',
      'Open Settings on your iPhone, tap your name, then Subscriptions.', '',
      'You are getting this because you have a Prime Barber plan. Questions? Reply to this email.',
    ].join('\n'));
    expect(m.tags).toEqual([{ name: 'kind', value: 'ios_offline' }]);
    expect(m.replyTo).toBe('support@davoxa.com');
    expect((m as any).from).toBeUndefined();
  });
  it('no name: plain subject and greeting', () => {
    const m = iosOfflineEmail({ firstName: null });
    expect(m.subject).toBe('Your website is offline');
    expect(m.text).toContain('Hi there,');
  });
  it('the iOS letter rules: no link at all, no price, no other company, Apple only with "Apple ID", no sign-in or web app, no em dash', () => {
    for (const m of [iosOfflineEmail({ firstName: 'Sam' }), iosOfflineEmail({})]) {
      const all = `${m.subject}\n${m.text}\n${m.html.replace(/style="[^"]*"/g, '')}`;
      expect(all).not.toMatch(/https?:\/\/|href=/i);
      expect(all).not.toMatch(/\$|€|£|usd|price|per month|per year|\/mo\b|\/yr\b|\d+\.\d{2}/i);
      expect(all).not.toMatch(/stripe|google|paypal|venmo|zelle|superwall|revenuecat|testflight/i);
      expect(all).toContain('Apple ID subscription settings');
      expect(m.text).not.toMatch(/sign in|web app|pay online|primebarber/i);
      expect(all).not.toMatch(/[–—]/);
    }
  });
});

const purchase = (o: Partial<PurchaseLite> = {}): PurchaseLite => ({
  original_transaction_id: 'otid1', product_id: 'p', environment: 'Production', site_slug: 'sams', user_id: 'u1',
  expires_at: new Date(EXP).toISOString(), revoked_at: null, published_at: '2026-11-01T00:00:00Z', taken_down_at: new Date(NOW).toISOString(), removed_at: null, ...o,
});
function fake(o: { env?: Record<string, string | undefined>; p?: PurchaseLite | null; email?: string; list?: Record<string, string>; sendFails?: boolean } = {}) {
  const sent: { to: string; subject: string; key: string }[] = [];
  const billing = new Set<string>();
  const writes: string[] = [];
  const list = o.list ?? {};
  const d = {
    env: { TAKEDOWN_EMAIL: '1', IOS_EMAIL_BILLING: '1', ...(o.env ?? {}) }, now: () => NOW, sleep: async () => {},
    adminUser: vi.fn(async () => ({ email: o.email ?? 'sam@example.com', emailConfirmedAt: 'x', createdAt: 'x', lastSignInAt: null, name: 'Sam Cutter' })),
    purchase: vi.fn(async () => (o.p === undefined ? purchase() : o.p)),
    isSuppressed: vi.fn(async (e: string) => e in list),
    isBounced: vi.fn(async (e: string) => list[e] === 'bounce'),
    send: vi.fn(async (to: string, mail: any, key: string) => { if (o.sendFails) throw new Error('resend 500'); sent.push({ to, subject: mail.subject, key }); return 'rid'; }),
    claimBilling: vi.fn(async (k: any) => { writes.push('claimBilling'); const id = `${k.otid}|${k.kind}|${k.period}`; if (billing.has(id)) return false; billing.add(id); return true; }),
    markBilling: vi.fn(async () => { writes.push('markBilling'); }),
    releaseBilling: vi.fn(async (k: any) => { writes.push('releaseBilling'); billing.delete(`${k.otid}|${k.kind}|${k.period}`); }),
  } as unknown as IosEmailDeps;
  return { d, sent, billing, writes };
}
const td = (o: object = {}) => ({ otid: 'otid1', environment: 'Production' as const, status: 3, revoked: false, expiresAt: EXP, ...o });

describe('onIosTakedown', () => {
  it('off (unset or anything but "1"): nothing read or written', async () => {
    for (const v of [undefined, '', '0', 'true']) {
      const f = fake({ env: { TAKEDOWN_EMAIL: v } });
      expect(await onIosTakedown(f.d, td())).toBe('off');
      expect(f.d.purchase).not.toHaveBeenCalled(); expect(f.writes).toEqual([]); expect(f.sent).toEqual([]);
    }
  });
  it('billing retry: one letter, claimed on the "plan has ended" row of that period', async () => {
    const f = fake();
    expect(await onIosTakedown(f.d, td())).toBe('sent');
    expect(f.sent).toEqual([{ to: 'sam@example.com', subject: 'Sam, your website is offline', key: `aibarber-ios:offline:otid1:${EXP}` }]);
    expect([...f.billing]).toEqual([`otid1|expired|${EXP}`]);
    expect(f.writes).toEqual(['claimBilling', 'markBilling']);
  });
  it('then Apple\'s later EXPIRED (BILLING_RETRY) notice for the same period sends nothing more; a second takedown letter neither', async () => {
    const f = fake();
    await onIosTakedown(f.d, td());
    expect(await onSubscriptionNotice(f.d, { otid: 'otid1', type: 'EXPIRED', subtype: 'BILLING_RETRY', environment: 'Production', expiresAt: EXP })).toBe('duplicate');
    expect(await onIosTakedown(f.d, td())).toBe('duplicate');
    expect(f.sent).toHaveLength(1);
  });
  it('when the "plan has ended" letter already went for that period, no takedown letter', async () => {
    const f = fake();
    expect(await onSubscriptionNotice(f.d, { otid: 'otid1', type: 'EXPIRED', subtype: 'BILLING_RETRY', environment: 'Production', expiresAt: EXP })).toBe('sent');
    expect(await onIosTakedown(f.d, td())).toBe('duplicate');
    expect(f.sent).toHaveLength(1);
  });
  it('not a failed payment (expired on purpose, active, grace, revoked, no status), or Sandbox: no letter, nothing read', async () => {
    for (const o of [{ status: 2 }, { status: 1 }, { status: 4 }, { status: 5 }, { status: undefined }, { revoked: true }, { environment: 'Sandbox' as const }]) {
      const f = fake();
      expect(await onIosTakedown(f.d, td(o)), JSON.stringify(o)).not.toBe('sent');
      expect(f.d.purchase).not.toHaveBeenCalled(); expect(f.writes).toEqual([]);
    }
  });
  it('the purchase row says Sandbox, refunded, removed, or no account: no letter, no claim', async () => {
    for (const p of [purchase({ environment: 'Sandbox' }), purchase({ revoked_at: 'x' }), purchase({ removed_at: 'x' }), purchase({ user_id: null }), null]) {
      const f = fake({ p });
      expect(await onIosTakedown(f.d, td())).not.toBe('sent');
      expect(f.writes).toEqual([]);
    }
  });
  it('internal test address, or a hard bounce (the only list reason that stops it, whatever MONEY_MAIL_BOUNCE_ONLY says): checked before the claim', async () => {
    const a = fake({ email: 'ibrahim3709+qa@gmail.com' });
    expect(await onIosTakedown(a.d, td())).toBe('suppressed'); expect(a.writes).toEqual([]);
    for (const [reason, bounceOnly, want] of [['unsubscribe', '', 'sent'], ['complaint', '', 'sent'], ['bounce', '', 'suppressed'], ['unsubscribe', '1', 'sent'], ['bounce', '1', 'suppressed']] as const) {
      const f = fake({ list: { 'sam@example.com': reason }, env: { MONEY_MAIL_BOUNCE_ONLY: bounceOnly } });
      expect(await onIosTakedown(f.d, td()), `${reason} ${bounceOnly}`).toBe(want);
      expect(f.d.isSuppressed, `${reason} ${bounceOnly}`).not.toHaveBeenCalled();
      if (want === 'suppressed') expect(f.writes).toEqual([]);
    }
  });
  it('a deps without isBounced falls back to the whole list', async () => {
    const f = fake({ list: { 'sam@example.com': 'unsubscribe' } });
    delete (f.d as any).isBounced;
    expect(await onIosTakedown(f.d, td())).toBe('suppressed');
    expect(f.writes).toEqual([]);
  });
  it('a failed send gives the claim back (so Apple\'s later notice can still send) and never throws', async () => {
    const f = fake({ sendFails: true });
    expect(await onIosTakedown(f.d, td())).toBe('error');
    expect(f.billing.size).toBe(0);
  });
  it('a missing table (migration 037 not applied) is no_table', async () => {
    const f = fake();
    (f.d.claimBilling as any).mockRejectedValueOnce(Object.assign(new Error('404'), { status: 404 }));
    expect(await onIosTakedown(f.d, td())).toBe('no_table');
  });
});

// ---------- the sweep calls it only after a confirmed Production takedown ----------
const row = (otid: string, slug: string, env: 'Production' | 'Sandbox' = 'Production'): PurchaseRow => ({
  original_transaction_id: otid, product_id: 'p', environment: env, site_slug: slug,
  user_id: 'u1', expires_at: new Date(EXP).toISOString(), revoked_at: null, last_notification: null, published_at: '2026-11-01T00:00:00Z', taken_down_at: null, lapse_checked_at: null,
});
function repo(takedowns: PurchaseRow[]) {
  return {
    unpublishedBound: vi.fn(async () => []), markPublished: vi.fn(async () => {}), restoreCandidates: vi.fn(async () => []),
    takedownCandidates: vi.fn(async () => takedowns), markTakenDown: vi.fn(async () => {}), clearTakenDown: vi.fn(async () => {}),
    upsertVerified: vi.fn(async () => ({})), markLapseChecked: vi.fn(async () => {}),
  } as unknown as PurchasesRepo;
}
const apple = (status: number) => async (otid: string): Promise<VerifiedTx> => ({ originalTransactionId: otid, transactionId: 't', productId: 'p', environment: 'Production', expiresAt: EXP, revoked: status === 5, status });

describe('sweepIos and the takedown letter', () => {
  it('called once with the row and Apple\'s answer, after the offline deploy; the summary is the same as without it', async () => {
    const onTakenDown = vi.fn(async () => 'sent');
    const deployOffline = vi.fn(async () => {});
    const a = await sweepIos({ repo: repo([row('o1', 'a')]), publish: vi.fn(), deployOffline, verify: apple(3), onTakenDown }, 50, { now: () => NOW });
    const b = await sweepIos({ repo: repo([row('o1', 'a')]), publish: vi.fn(), deployOffline: vi.fn(async () => {}), verify: apple(3) }, 50, { now: () => NOW });
    expect(a).toEqual(b);
    expect(a.takenDown).toEqual(['a']);
    expect(onTakenDown).toHaveBeenCalledTimes(1);
    expect(onTakenDown).toHaveBeenCalledWith(expect.objectContaining({ original_transaction_id: 'o1' }), expect.objectContaining({ status: 3, expiresAt: EXP }));
    expect(deployOffline.mock.invocationCallOrder[0]).toBeLessThan(onTakenDown.mock.invocationCallOrder[0]);
  });
  it('not called for a Sandbox row whose website is left up, a row Apple says is active, or a failed or unknown deploy', async () => {
    const cases: Array<[PurchaseRow, number, () => Promise<void>]> = [
      [row('o1', 'a', 'Sandbox'), 3, async () => {}],
      [row('o1', 'a'), 1, async () => {}],
      [row('o1', 'a'), 4, async () => {}],
      [row('o1', 'a'), 3, async () => { throw new Error('vercel 500'); }],
      [row('o1', 'a'), 3, async () => { throw Object.assign(new Error('timeout'), { indefinite: true }); }],
    ];
    for (const [r, status, deployOffline] of cases) {
      const onTakenDown = vi.fn(async () => 'sent');
      await sweepIos({ repo: repo([r]), publish: vi.fn(), deployOffline, verify: apple(status), onTakenDown }, 50, { now: () => NOW });
      expect(onTakenDown).not.toHaveBeenCalled();
    }
  });
  it('a letter that throws or hangs never changes the takedown and is cut off', async () => {
    vi.useFakeTimers();
    try {
      const throws = vi.fn(async () => { throw new Error('boom'); });
      expect((await sweepIos({ repo: repo([row('o1', 'a')]), publish: vi.fn(), deployOffline: async () => {}, verify: apple(3), onTakenDown: throws }, 50, { now: () => NOW })).takenDown).toEqual(['a']);
      const syncThrow = vi.fn((() => { throw new Error('sync boom'); }) as any);
      const r = repo([row('o1', 'a')]);
      const out = await sweepIos({ repo: r, publish: vi.fn(), deployOffline: async () => {}, verify: apple(3), onTakenDown: syncThrow }, 50, { now: () => NOW });
      expect(syncThrow).toHaveBeenCalledTimes(1);
      expect(out.takenDown).toEqual(['a']);
      expect(out.takedownFailed).toEqual([]);
      expect(r.clearTakenDown).not.toHaveBeenCalled();
      const hangs = vi.fn(() => new Promise<never>(() => {}));
      const p = sweepIos({ repo: repo([row('o1', 'a'), row('o2', 'b')]), publish: vi.fn(), deployOffline: async () => {}, verify: apple(3), onTakenDown: hangs }, 50, { now: () => NOW });
      await vi.advanceTimersByTimeAsync(30_000);
      expect((await p).takenDown).toEqual(['a', 'b']);
      expect(hangs).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });
});
