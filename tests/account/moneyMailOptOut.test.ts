// H162: the sign-up reminder opt-out list (web_app_email_suppressions) also silenced two money letters: the blocked-purchase letter
// ("your Apple subscription was not used, cancel it") and the Apple "renewal failed" / "plan has ended" letter.
// MONEY_MAIL_BOUNCE_ONLY (=== '1', default off): those two letters are stopped only by a hard bounce (reason 'bounce'); an opt-out
// ("stop" reply, unsubscribe) or a spam complaint stops reminders only. Off: exactly as before (any row on the list stops them).
// Reminders ("not live yet") and the iOS welcome keep reading the whole list either way.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isBounced } from '../../lib/webApp/suppressions.js';
import { reportBlocked, resetFallbackAlerts, type BlockedDeps, type BlockedInfo, type Stamp } from '../../lib/account/blocked.js';
import { onAccountCreated, onSubscriptionNotice, sweepIosNotLive, type AccountRow, type IosEmailDeps, type PurchaseLite } from '../../lib/ios/emailFlows.js';

const err = (status: number) => Object.assign(new Error(`supabase ${status}`), { status });
const UID = '11111111-1111-4111-8111-111111111111';
type List = Record<string, 'unsubscribe' | 'bounce' | 'complaint'>;

/** The two list readers over one in-memory list, as the live ones read the table. */
const lists = (list: List) => ({
  isSuppressed: vi.fn(async (e: string) => e.trim().toLowerCase() in list),
  isBounced: vi.fn(async (e: string) => list[e.trim().toLowerCase()] === 'bounce'),
});

beforeEach(() => {
  resetFallbackAlerts();
  vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', '');
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('isBounced (the money-letter reader)', () => {
  it('asks only for a bounce row of the lowercased, encoded address', async () => {
    const rest = vi.fn(async () => [{ email: 'a+b@c.co' }]);
    expect(await isBounced(' A+B@C.co ', rest as any)).toBe(true);
    expect((rest.mock.calls[0] as any)[0]).toBe('web_app_email_suppressions?email=eq.a%2Bb%40c.co&reason=eq.bounce&select=email&limit=1');
    expect(await isBounced('x@y.co', (async () => []) as any)).toBe(false);
  });
  it('a missing table is nobody; any other error throws (never fails open)', async () => {
    expect(await isBounced('a@b.co', (async () => { throw err(404); }) as any)).toBe(false);
    await expect(isBounced('a@b.co', (async () => { throw err(500); }) as any)).rejects.toThrow();
  });
});

// ---------- blocked-purchase letter ----------
const info = (over: Partial<BlockedInfo> = {}): BlockedInfo => ({ otid: '2000000123', uid: UID, reason: 'web-account', slug: 'cuts', environment: 'Production', email: true, where: 'ios/publish', ...over });
function blockedFake(list: List, over: Partial<BlockedDeps> = {}) {
  const rows = new Map<string, { alerted_at: string | null; emailed_at: string | null }>();
  const sent: string[] = [];
  const deps: BlockedDeps = {
    now: () => Date.now(),
    async record(otid, uid) { if (rows.has(`${otid}|${uid}`)) return false; rows.set(`${otid}|${uid}`, { alerted_at: null, emailed_at: null }); return true; },
    async claim(field: Stamp, otid, uid, stamp) { const r = rows.get(`${otid}|${uid}`)!; if (r[field]) return false; r[field] = stamp; return true; },
    async release(field: Stamp, otid, uid, stamp) { const r = rows.get(`${otid}|${uid}`)!; if (r[field] === stamp) r[field] = null; },
    adminUser: async () => ({ email: 'Barber@Gmail.com', name: 'Sam', emailConfirmedAt: null, createdAt: null, lastSignInAt: null }),
    ...lists(list),
    send: async (to) => { sent.push(to); return 'id1'; },
    alert: async () => {},
    ...over,
  };
  return { deps, rows, sent };
}

describe('blocked-purchase letter', () => {
  for (const reason of ['unsubscribe', 'complaint', 'bounce'] as const) {
    it(`switch off: a "${reason}" row stops it (today)`, async () => {
      const f = blockedFake({ 'barber@gmail.com': reason });
      await reportBlocked(info(), f.deps);
      expect(f.sent).toEqual([]);
      expect(f.deps.isBounced).not.toHaveBeenCalled();
    });
  }
  it('switch on: an opt-out or a complaint no longer stops it; only a bounce does', async () => {
    vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', '1');
    for (const [reason, n] of [['unsubscribe', 1], ['complaint', 1], ['bounce', 0]] as const) {
      const f = blockedFake({ 'barber@gmail.com': reason });
      await reportBlocked(info(), f.deps);
      expect(f.sent, reason).toHaveLength(n);
      expect(f.deps.isSuppressed).not.toHaveBeenCalled();
      expect(f.rows.get(`2000000123|${UID}`)!.emailed_at === null, reason).toBe(n === 0); // a bounce takes no claim
    }
  });
  it('switch on, the bounce read fails: no letter, no claim (sent on a later report)', async () => {
    vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', '1');
    const f = blockedFake({}, { isBounced: async () => { throw err(500); } });
    await reportBlocked(info(), f.deps);
    expect(f.sent).toEqual([]);
    expect(f.rows.get(`2000000123|${UID}`)!.emailed_at).toBeNull();
  });
  it('switch on, other values than exactly "1" are off', async () => {
    for (const v of ['true', '0', ' 1', 'yes']) {
      vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', v);
      const f = blockedFake({ 'barber@gmail.com': 'unsubscribe' });
      await reportBlocked(info(), f.deps);
      expect(f.sent, v).toEqual([]);
    }
  });
  it('switch on, a deps without isBounced (older wiring) falls back to the whole list', async () => {
    vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', '1');
    const f = blockedFake({ 'barber@gmail.com': 'unsubscribe' });
    delete (f.deps as any).isBounced;
    await reportBlocked(info(), f.deps);
    expect(f.sent).toEqual([]);
  });
});

// ---------- Apple billing letter, and the two mails that must stay on the whole list ----------
const NOW = Date.parse('2026-12-10T12:00:00Z');
const H = 3600_000;
const ON = { IOS_EMAIL_WELCOME: '1', IOS_EMAIL_NOT_LIVE: '1', IOS_EMAIL_BILLING: '1', IOS_EMAIL_NOT_LIVE_SINCE: '2026-12-01T00:00:00Z', RESEND_API_KEY: 're_x' };
const purchase = (o: Partial<PurchaseLite> = {}): PurchaseLite => ({
  original_transaction_id: 'otid1', product_id: 'p', environment: 'Production', site_slug: null, user_id: 'u1',
  expires_at: new Date(NOW + 20 * 24 * H).toISOString(), revoked_at: null, published_at: null, taken_down_at: null, removed_at: null, ...o,
});
const arow = (o: Partial<AccountRow> = {}): AccountRow => ({
  user_id: 'u1', original_transaction_id: 'otid1', signup_at: new Date(NOW - 25 * H).toISOString(),
  welcome_sent_at: null, step1_sent_at: null, step2_sent_at: null, claimed_step: null, claimed_at: null, stopped_at: null, stop_reason: null, ...o,
});
function iosFake(list: List, env: Record<string, string | undefined>, over: Partial<IosEmailDeps> = {}) {
  const sent: string[] = [];
  const billing = new Set<string>();
  const rows = [arow()];
  const d = {
    env: { ...ON, ...env }, now: () => NOW, sleep: async () => {},
    insertAccount: async (r: any) => { if (rows.some((x) => x.user_id === r.user_id && x.welcome_sent_at !== 'fresh')) { rows.length = 0; } rows.push(arow({ ...r })); return true; },
    markWelcome: async () => {},
    activeRows: async () => rows.filter((r) => !r.stopped_at),
    claim: async (uid: string) => { const r = rows.find((x) => x.user_id === uid); if (!r || r.claimed_at) return null; r.claimed_at = 'c'; return { ...r }; },
    release: async () => {}, markSent: async () => {},
    stop: async (uid: string, reason: any, at: string) => { const r = rows.find((x) => x.user_id === uid)!; r.stopped_at = at; r.stop_reason = reason; },
    stampChecked: async () => {},
    adminUser: async () => ({ email: 'sam@example.com', emailConfirmedAt: 'x', createdAt: 'x', lastSignInAt: null, name: 'Sam Cutter' }),
    purchase: async () => purchase(),
    hasPublishedSite: async () => false,
    ...lists(list),
    siteUrl: async (slug: string) => `https://${slug}.vercel.app`,
    send: async (to: string) => { sent.push(to); return 'rid'; },
    claimBilling: vi.fn(async (k: any) => { const id = `${k.otid}|${k.kind}|${k.period}`; if (billing.has(id)) return false; billing.add(id); return true; }),
    markBilling: async () => {}, releaseBilling: async () => {},
    ...over,
  } as unknown as IosEmailDeps;
  return { d, sent, rows };
}
const failed = { otid: 'otid1', type: 'DID_FAIL_TO_RENEW', environment: 'Production' as const, expiresAt: 1000 };
const ended = { ...failed, type: 'EXPIRED', subtype: 'BILLING_RETRY' };

describe('Apple billing letter (renewal failed, plan ended after a failed payment)', () => {
  it('switch off: any row on the list stops it (today)', async () => {
    for (const reason of ['unsubscribe', 'complaint', 'bounce'] as const) {
      for (const n of [failed, ended]) {
        const f = iosFake({ 'sam@example.com': reason }, {});
        expect(await onSubscriptionNotice(f.d, n)).toBe('suppressed');
        expect(f.sent).toEqual([]);
        expect(f.d.isBounced).not.toHaveBeenCalled();
      }
    }
  });
  it('switch on: an opt-out or a complaint no longer stops it; a bounce does (before any claim)', async () => {
    for (const n of [failed, ended]) {
      for (const [reason, want] of [['unsubscribe', 'sent'], ['complaint', 'sent'], ['bounce', 'suppressed']] as const) {
        const f = iosFake({ 'sam@example.com': reason }, { MONEY_MAIL_BOUNCE_ONLY: '1' });
        expect(await onSubscriptionNotice(f.d, n), reason).toBe(want);
        expect(f.sent).toHaveLength(want === 'sent' ? 1 : 0);
        expect(f.d.isSuppressed).not.toHaveBeenCalled();
        if (want === 'suppressed') expect(f.d.claimBilling).not.toHaveBeenCalled();
      }
    }
  });
  it('switch on in process.env but not in deps.env: off (the flow reads its own env)', async () => {
    vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', '1');
    const f = iosFake({ 'sam@example.com': 'unsubscribe' }, {});
    expect(await onSubscriptionNotice(f.d, failed)).toBe('suppressed');
  });
  it('switch on, the bounce read fails: error, nothing sent, no claim', async () => {
    const f = iosFake({}, { MONEY_MAIL_BOUNCE_ONLY: '1' }, { isBounced: async () => { throw err(500); } });
    expect(await onSubscriptionNotice(f.d, failed)).toBe('error');
    expect(f.sent).toEqual([]);
    expect(f.d.claimBilling).not.toHaveBeenCalled();
  });
  it('switch on, a deps without isBounced falls back to the whole list', async () => {
    const f = iosFake({ 'sam@example.com': 'unsubscribe' }, { MONEY_MAIL_BOUNCE_ONLY: '1' });
    delete (f.d as any).isBounced;
    expect(await onSubscriptionNotice(f.d, failed)).toBe('suppressed');
  });
  it('switch on: the "not live yet" reminder still stops on an opt-out', async () => {
    const sweep = iosFake({ 'sam@example.com': 'unsubscribe' }, { MONEY_MAIL_BOUNCE_ONLY: '1' });
    await sweepIosNotLive(sweep.d);
    expect(sweep.sent).toEqual([]);
    expect(sweep.rows[0].stop_reason).toBe('suppressed');
    expect(sweep.d.isBounced).not.toHaveBeenCalled();
  });
  // Review round 1: the welcome confirms the plan and names the site; it is not a reminder, so it follows the money-letter rule (was: still stopped on an opt-out).
  it('switch on: the welcome is stopped only by a bounce; off: any row, as before', async () => {
    const created = { userId: 'u9', email: 'sam@example.com', name: 'Sam', originalTransactionId: 'otid9', environment: 'Production' as const };
    for (const [reason, on, want] of [['unsubscribe', '1', 'sent'], ['complaint', '1', 'sent'], ['bounce', '1', 'suppressed'], ['unsubscribe', '', 'suppressed'], ['complaint', '', 'suppressed'], ['bounce', '', 'suppressed']] as const) {
      const welcome = iosFake({ 'sam@example.com': reason }, { MONEY_MAIL_BOUNCE_ONLY: on });
      expect(await onAccountCreated(welcome.d, created), `${reason} ${on}`).toBe(want);
      expect(welcome.sent, `${reason} ${on}`).toHaveLength(want === 'sent' ? 1 : 0);
      if (on) expect(welcome.d.isSuppressed, reason).not.toHaveBeenCalled();
      else expect(welcome.d.isBounced, reason).not.toHaveBeenCalled();
    }
  });
});
