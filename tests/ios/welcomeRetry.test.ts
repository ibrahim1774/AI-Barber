// H65: the iPhone welcome got one attempt; a failed send was lost for good (the state row already existed, so it was never tried again).
// IOS_WELCOME_RETRY=1: a failed first send marks the row, and the iOS sweep retries it inside the first 23 h with the same key.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  WELCOME_RETRY_MARK, WELCOME_RETRY_MIN_AGE_MS, WELCOME_RETRY_WINDOW_MS, liveIosEmailDeps, onAccountCreated, retryIosWelcomes, welcomeRetryOn,
  type AccountRow, type IosEmailDeps, type PurchaseLite,
} from '../../lib/ios/emailFlows.js';

const H = 3600_000;
const NOW = Date.parse('2026-12-10T12:00:00Z');
const ON = { IOS_EMAIL_WELCOME: '1', IOS_WELCOME_RETRY: '1', RESEND_API_KEY: 're_x' };

const purchase = (o: Partial<PurchaseLite> = {}): PurchaseLite => ({
  original_transaction_id: 'otid1', product_id: 'p', environment: 'Production', site_slug: null, user_id: 'u1',
  expires_at: new Date(NOW + 20 * 24 * H).toISOString(), revoked_at: null, published_at: null, taken_down_at: null, removed_at: null, ...o,
});
const arow = (o: Partial<AccountRow> = {}): AccountRow => ({
  user_id: 'u1', original_transaction_id: 'otid1', signup_at: new Date(NOW - 2 * H).toISOString(),
  welcome_sent_at: null, step1_sent_at: null, step2_sent_at: null, claimed_step: null, claimed_at: null, stopped_at: null, stop_reason: null, ...o,
});

/** In-memory ios_account_emails with the welcome columns. */
function fake(over: Partial<IosEmailDeps> & { p?: PurchaseLite | null } = {}) {
  const rows: Array<AccountRow & { welcome_resend_id?: string | null }> = [];
  const sent: { to: string; subject: string; text: string; key: string }[] = [];
  let now = NOW;
  const d: IosEmailDeps = {
    env: { ...ON }, now: () => now, sleep: vi.fn(async () => {}),
    insertAccount: vi.fn(async (r) => { if (rows.some((x) => x.user_id === r.user_id)) return false; rows.push({ ...arow(r), welcome_resend_id: null }); return true; }),
    markWelcome: vi.fn(async (uid, id, at) => { const r = rows.find((x) => x.user_id === uid)!; r.welcome_sent_at = at; r.welcome_resend_id = id; }),
    markWelcomeRetry: vi.fn(async (uid) => { const r = rows.find((x) => x.user_id === uid)!; if (!r.welcome_sent_at) r.welcome_resend_id = WELCOME_RETRY_MARK; }),
    welcomeRetryRows: vi.fn(async (after, before, limit) => rows.filter((r) => !r.welcome_sent_at && r.welcome_resend_id === WELCOME_RETRY_MARK && r.signup_at > after && r.signup_at < before).slice(0, limit)),
    activeRows: vi.fn(async () => []), claim: vi.fn(async () => null), release: vi.fn(async () => {}), markSent: vi.fn(async () => {}),
    stop: vi.fn(async () => {}), stampChecked: vi.fn(async () => {}),
    adminUser: vi.fn(async () => ({ email: 'sam@example.com', emailConfirmedAt: 'x', createdAt: 'x', lastSignInAt: null, name: 'Sam Cutter' })),
    purchase: vi.fn(async () => (over.p === undefined ? purchase() : over.p)),
    hasPublishedSite: vi.fn(async () => false), isSuppressed: vi.fn(async () => false),
    siteUrl: vi.fn(async (slug) => `https://${slug}.vercel.app`),
    send: vi.fn(async (to, mail, key) => { sent.push({ to, subject: mail.subject, text: mail.text, key }); return 'rid'; }),
    claimBilling: vi.fn(async () => true), markBilling: vi.fn(async () => {}), releaseBilling: vi.fn(async () => {}),
    ...over,
  } as IosEmailDeps;
  return { d, rows, sent, at: (ms: number) => { now = ms; } };
}
const acct = { userId: 'u1', email: 'sam@example.com', name: 'Sam Cutter', originalTransactionId: 'otid1', environment: 'Production' as const };
const failOnce = () => { let n = 0; return vi.fn(async (to: string, mail: any, key: string) => { if (n++ === 0) throw Object.assign(new Error('resend 500'), { status: 500 }); return 'rid2'; }); };

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('H65: a failed first welcome is retried by the sweep', () => {
  it('switch on: the failed send marks the row; the sweep sends the same welcome with the same key and records it once', async () => {
    const f = fake();
    f.d.send = failOnce() as any;
    f.d.env = { ...ON };
    // signup at NOW - 2 h, so the row's age is inside the retry window when the sweep runs at NOW
    f.at(NOW - 2 * H);
    expect(await onAccountCreated(f.d, acct)).toBe('error');
    expect(f.rows[0]).toMatchObject({ welcome_sent_at: null, welcome_resend_id: WELCOME_RETRY_MARK });
    f.at(NOW);
    expect(await retryIosWelcomes(f.d)).toEqual({ sent: 1, skipped: 0, errors: 0 });
    expect((f.d.send as any).mock.calls[1][2]).toBe('aibarber-ios:welcome:u1');
    expect((f.d.send as any).mock.calls[1][1].subject).toBe('Welcome Sam! Barber plan active');
    expect(f.rows[0].welcome_sent_at).toBe(new Date(NOW).toISOString());
    expect(await retryIosWelcomes(f.d)).toEqual({ sent: 0, skipped: 0, errors: 0 });
    expect(f.d.send).toHaveBeenCalledTimes(2);
  });
  it('switch off: a failed send writes nothing more (as before) and the sweep step reads nothing', async () => {
    const f = fake();
    f.d.env = { IOS_EMAIL_WELCOME: '1' };
    f.d.send = failOnce() as any;
    expect(await onAccountCreated(f.d, acct)).toBe('error');
    expect(f.d.markWelcomeRetry).not.toHaveBeenCalled();
    expect(await retryIosWelcomes(f.d)).toEqual({ sent: 0, skipped: 0, errors: 0, skippedReason: 'off' });
    expect(f.d.welcomeRetryRows).not.toHaveBeenCalled();
  });
  it('IOS_EMAIL_WELCOME off: the retry is off whatever IOS_WELCOME_RETRY says', async () => {
    const f = fake();
    f.d.env = { IOS_WELCOME_RETRY: '1', IOS_EMAIL_NOT_LIVE: '1' };
    expect((await retryIosWelcomes(f.d)).skippedReason).toBe('off');
    expect(f.d.welcomeRetryRows).not.toHaveBeenCalled();
  });
  it('no backlog: a sent, suppressed or never-attempted welcome is never marked, so the sweep never mails it', async () => {
    const sentOk = fake();
    await onAccountCreated(sentOk.d, acct);
    const supp = fake({ isSuppressed: vi.fn(async () => true) });
    expect(await onAccountCreated(supp.d, acct)).toBe('suppressed');
    const offAtSignup = fake();
    offAtSignup.d.env = { IOS_EMAIL_NOT_LIVE: '1', IOS_WELCOME_RETRY: '1' };
    expect(await onAccountCreated(offAtSignup.d, acct)).toBe('off');
    for (const f of [sentOk, supp, offAtSignup]) {
      f.d.env = { ...ON };
      expect(f.d.markWelcomeRetry).not.toHaveBeenCalled();
      expect((await retryIosWelcomes(f.d)).sent).toBe(0);
    }
  });
  it('a row this call did not create (exists) is never marked', async () => {
    const f = fake();
    await onAccountCreated(f.d, acct);
    f.d.insertAccount = vi.fn(async () => { throw Object.assign(new Error('supabase 500'), { status: 500 }); });
    await onAccountCreated(f.d, acct);
    expect(f.d.markWelcomeRetry).not.toHaveBeenCalled();
  });
  it('switch values other than "1" are off', () => {
    for (const v of [undefined, '', '0', 'true']) expect(welcomeRetryOn({ IOS_WELCOME_RETRY: v })).toBe(false);
    expect(welcomeRetryOn({ IOS_WELCOME_RETRY: '1' })).toBe(true);
  });
});

describe('retryIosWelcomes checks', () => {
  const marked = (f: ReturnType<typeof fake>, o: Partial<AccountRow> = {}) => { f.rows.push({ ...arow(o), welcome_resend_id: WELCOME_RETRY_MARK }); };
  it('reads only marked rows inside (23 h, 10 min) after sign-up, and checks the age again in code', async () => {
    const f = fake();
    marked(f);
    await retryIosWelcomes(f.d);
    expect(f.d.welcomeRetryRows).toHaveBeenCalledWith(new Date(NOW - WELCOME_RETRY_WINDOW_MS).toISOString(), new Date(NOW - WELCOME_RETRY_MIN_AGE_MS).toISOString(), 20);
    const g = fake({ welcomeRetryRows: vi.fn(async () => [arow({ signup_at: new Date(NOW - 23 * H).toISOString() }), arow({ user_id: 'u2', signup_at: new Date(NOW - 60_000).toISOString() })]) });
    expect(await retryIosWelcomes(g.d)).toMatchObject({ sent: 0, skipped: 2 });
    expect(g.d.send).not.toHaveBeenCalled();
  });
  it.each([
    ['deleted account', { adminUser: vi.fn(async () => null) }],
    ['suppressed address', { isSuppressed: vi.fn(async () => true) }],
    ['Sandbox purchase', { p: purchase({ environment: 'Sandbox' }) }],
    ['refunded purchase', { p: purchase({ revoked_at: 'x' }) }],
    ['purchase not found', { p: null }],
  ])('%s: skipped, nothing sent, the mark stays', async (_n, over) => {
    const f = fake(over as any);
    marked(f);
    expect(await retryIosWelcomes(f.d)).toMatchObject({ sent: 0, skipped: 1 });
    expect(f.d.send).not.toHaveBeenCalled();
    expect(f.rows[0].welcome_resend_id).toBe(WELCOME_RETRY_MARK);
  });
  it('names the live site when it went live since', async () => {
    const f = fake({ p: purchase({ site_slug: 'sams-cuts', published_at: 'x' }) });
    marked(f);
    await retryIosWelcomes(f.d);
    expect((f.d.send as any).mock.calls[0][1].text).toContain('https://sams-cuts.vercel.app');
  });
  it('the same key with another body (Resend 409 invalid_idempotent_request): recorded as sent, never retried', async () => {
    const f = fake({ send: vi.fn(async () => { throw Object.assign(new Error('resend 409'), { status: 409, resendName: 'invalid_idempotent_request' }); }) });
    marked(f);
    expect(await retryIosWelcomes(f.d)).toMatchObject({ sent: 0, skipped: 1, errors: 0 });
    expect(f.rows[0].welcome_sent_at).not.toBeNull();
  });
  it('another failure: counted, the row keeps its mark for the next run; a failed read is one error', async () => {
    const f = fake({ send: vi.fn(async () => { throw Object.assign(new Error('resend 500'), { status: 500 }); }) });
    marked(f);
    expect(await retryIosWelcomes(f.d)).toMatchObject({ errors: 1 });
    expect(f.rows[0]).toMatchObject({ welcome_sent_at: null, welcome_resend_id: WELCOME_RETRY_MARK });
    const g = fake({ welcomeRetryRows: vi.fn(async () => { throw new Error('db'); }) });
    expect(await retryIosWelcomes(g.d)).toEqual({ sent: 0, skipped: 0, errors: 1 });
  });
  it('a missing table (migration 037 not applied) behaves as off: no error, no log', async () => {
    const f = fake({ welcomeRetryRows: vi.fn(async () => { throw Object.assign(new Error('supabase 404'), { status: 404 }); }) });
    expect(await retryIosWelcomes(f.d)).toEqual({ sent: 0, skipped: 0, errors: 0, skippedReason: 'no_table' });
    expect(console.error).not.toHaveBeenCalled();
  });
  it('stops at maxSends', async () => {
    const f = fake();
    marked(f); marked(f, { user_id: 'u2' }); marked(f, { user_id: 'u3' });
    expect((await retryIosWelcomes(f.d, { maxSends: 2 })).sent).toBe(2);
  });
});

describe('live deps', () => {
  it('markWelcomeRetry and welcomeRetryRows: the mark, the unsent welcome, both sign-up bounds', async () => {
    const calls: Array<{ path: string; init: any }> = [];
    const rest = vi.fn(async (path: string, init: any = {}) => { calls.push({ path, init }); return []; });
    const d = liveIosEmailDeps(rest as any, {});
    await d.markWelcomeRetry!('u1');
    await d.welcomeRetryRows!('2026-12-09T13:00:00.000Z', '2026-12-10T11:50:00.000Z', 20);
    expect(calls[0].path).toBe('ios_account_emails?user_id=eq.u1&welcome_sent_at=is.null');
    expect(calls[0].init).toMatchObject({ method: 'PATCH', body: { welcome_resend_id: 'retry' } });
    const q = calls[1].path;
    expect(q).toContain('welcome_sent_at=is.null');
    expect(q).toContain('welcome_resend_id=eq.retry');
    expect(q).toContain(`signup_at=gt.${encodeURIComponent('2026-12-09T13:00:00.000Z')}`);
    expect(q).toContain(`signup_at=lt.${encodeURIComponent('2026-12-10T11:50:00.000Z')}`);
    expect(q).toContain('limit=20');
  });
});
