import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildText, easternMinutes, inWindow, isGsm7, liveSignupTextDeps, sanitizeShopName, sweepSignupTexts, usE164,
  SMS_MAX_LEN, TEXT_LINK, TEXT_TIMEOUT_MS, TEXT_REQUEST_ROOM_MS, TEXT_MAX_PER_RUN, TEXT1_WINDOW, TEXT2_WINDOW,
  type SignupTextDeps, type SignupTextPayload, type TextRow, type SendResult,
} from '../../lib/webApp/signupTexts.js';

vi.mock('../../lib/ios/siteUrlFor.js', () => ({ stampedSiteUrl: async (slug: string) => `https://${slug}.example.app` }));

const SINCE = '2026-12-01T00:00:00Z';
const ENV = { PRIMEBARBER_SMS_URL: 'https://sms.example.test/pb', PRIMEBARBER_SMS_SECRET: 'sec', SIGNUP_TEXTS_SINCE: SINCE };
const Z = (s: string) => Date.parse(s);
// 2026-12-09 is EST (UTC-5): 18:00Z = 13:00 ET.
const NOW = Z('2026-12-09T18:00:00Z');
const hAgo = (h: number, now = NOW) => new Date(now - h * 3600_000).toISOString();
const mAgo = (m: number, now = NOW) => new Date(now - m * 60_000).toISOString();

const row = (id: string, o: Partial<TextRow> = {}): TextRow => ({
  user_id: id, email: `${id}@gmail.com`, signup_at: hAgo(4), step1_sent_at: hAgo(3), text1_sent_at: null, text2_sent_at: null,
  text_claimed_at: null, text_stop_reason: null, stopped_at: null, stop_reason: null, ...o,
});
const text2Row = (id: string, o: Partial<TextRow> = {}) => row(id, { signup_at: hAgo(40), step1_sent_at: hAgo(39), text1_sent_at: hAgo(25), ...o });

interface Opts {
  now?: number; send?: SendResult | Error | ((p: SignupTextPayload) => SendResult | Error);
  details?: Record<string, any>; paid?: string[]; stripePaid?: string[]; published?: string[]; free?: string[]; noDraft?: string[]; shop?: string | null;
  markSentFails?: boolean;
}
function make(rows: TextRow[], o: Opts = {}) {
  const store = new Map(rows.map((r) => [r.user_id, { ...r }]));
  let now = o.now ?? NOW;
  const calls: string[] = []; const posts: SignupTextPayload[] = []; const sleeps: number[] = [];
  const deps: SignupTextDeps = {
    pending: async () => [...store.values()].filter((r) => !r.text2_sent_at && !r.text_stop_reason).map((r) => ({ ...r })),
    claim: async (id, step, nowIso, staleIso) => {
      const r = store.get(id)!; calls.push(`claim:${id}:${step}`);
      if ((step === 1 ? r.text1_sent_at : r.text2_sent_at) || r.text_stop_reason) return null;
      if (r.text_claimed_at && r.text_claimed_at >= staleIso) return null;
      r.text_claimed_at = nowIso; return { ...r };
    },
    release: async (id, at) => { calls.push(`release:${id}`); const r = store.get(id)!; if (r.text_claimed_at === at) r.text_claimed_at = null; },
    markSent: async (id, step, at) => {
      calls.push(`markSent:${id}:${step}`);
      if (o.markSentFails) throw Object.assign(new Error('db'), { status: 500 });
      const r = store.get(id)!; if (step === 1) r.text1_sent_at = at; else r.text2_sent_at = at; r.text_claimed_at = null;
    },
    stop: async (id, step, reason) => { calls.push(`stop:${id}:${reason}`); const r = store.get(id)!; if (!(step === 1 ? r.text1_sent_at : r.text2_sent_at)) { r.text_stop_reason = reason; r.text_claimed_at = null; } },
    details: async (id) => { calls.push('details:' + id); const d = o.details?.[id]; if (d instanceof Error) throw d; return d === undefined ? { email: `${id}@gmail.com`, companyName: o.shop === undefined ? "Jake's Cuts" : (o.shop ?? ''), location: '', phone: '+15125550100', bookingLink: '', priceGroup: 'base' } : d; },
    typedPhone: async (id) => { const d = o.details?.[id]; return d === undefined ? '+15125550100' : (d?.phone ?? ''); },
    draftInfo: async (id) => (o.noDraft?.includes(id) ? null : { updatedAt: null, deployedUrl: null, shopName: o.shop === undefined ? "Jake's Cuts" : o.shop }),
    isEntitled: async (id) => !!o.paid?.includes(id),
    stripePaid: async (_e, id) => !!o.stripePaid?.includes(id),
    appStoreState: async () => null as any,
    hasIosPurchase: async () => false,
    hasLegacySite: async () => false,
    isFree: async (id) => !!o.free?.includes(id),
    isPublished: async (id) => !!o.published?.includes(id),
    hasWebSignal: async () => true,
    send: async (_u, _s, p) => {
      calls.push('send'); posts.push(p);
      const r = typeof o.send === 'function' ? o.send(p) : o.send ?? { status: 200, body: { status: 'sent', sid: 'SM1' } };
      if (r instanceof Error) throw r; return r;
    },
    now: () => now,
    sleep: async (ms) => { sleeps.push(ms); now += ms; },
  };
  return { deps, store, calls, posts, sleeps, setNow: (n: number) => { now = n; } };
}
const run = (m: ReturnType<typeof make>, extra: any = {}) => sweepSignupTexts(m.deps, { env: ENV, ...extra });

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('gates', () => {
  it.each([
    ['off', { ...ENV, PRIMEBARBER_SMS_URL: '' }],
    ['bad_url', { ...ENV, PRIMEBARBER_SMS_URL: 'http://sms.example.test/x' }],
    ['no_secret', { ...ENV, PRIMEBARBER_SMS_SECRET: '' }],
    ['no_since', { ...ENV, SIGNUP_TEXTS_SINCE: '' }],
    ['no_since', { ...ENV, SIGNUP_TEXTS_SINCE: 'junk' }],
  ])('%s: nothing is read or sent', async (reason, env) => {
    const m = make([row('u1')]);
    const pendingSpy = vi.spyOn(m.deps, 'pending');
    expect((await sweepSignupTexts(m.deps, { env })).skippedReason).toBe(reason);
    expect(pendingSpy).not.toHaveBeenCalled(); expect(m.calls).toEqual([]);
  });
  it('test mode never texts', async () => {
    const m = make([row('u1')]); const pendingSpy = vi.spyOn(m.deps, 'pending');
    expect((await run(m, { mode: 'test' })).skippedReason).toBe('not_live');
    expect(pendingSpy).not.toHaveBeenCalled();
  });
  it('missing columns (400) or table (404): skipped as no_columns, never thrown; other errors propagate', async () => {
    for (const status of [400, 404]) {
      const m = make([]); m.deps.pending = async () => { throw Object.assign(new Error('x'), { status }); };
      expect((await run(m)).skippedReason).toBe('no_columns');
    }
    const m = make([]); m.deps.pending = async () => { throw Object.assign(new Error('x'), { status: 500 }); };
    await expect(run(m)).rejects.toThrow();
  });
  it('only sign-ups at or after SIGNUP_TEXTS_SINCE are texted (the backlog is not)', async () => {
    const m = make([row('old', { signup_at: '2026-11-30T23:00:00Z' }), row('new', { signup_at: '2026-12-01T00:00:00Z' })], { now: Z('2026-12-01T17:00:00Z') });
    // 12:00 ET on 12-01: new is 17 h old (not late), step1 mail long ago
    m.store.get('new')!.step1_sent_at = '2026-12-01T10:00:00Z';
    const r = await run(m);
    expect(r.sent).toBe(1); expect(m.posts.map((p) => p.userId)).toEqual(['new']);
    expect(m.calls.some((c) => c.includes('old'))).toBe(false);
  });
});

describe('time helpers', () => {
  it('easternMinutes follows EST and EDT', () => {
    expect(easternMinutes(Z('2026-12-09T16:00:00Z'))).toBe(11 * 60); // EST
    expect(easternMinutes(Z('2026-07-09T15:00:00Z'))).toBe(11 * 60); // EDT
    expect(easternMinutes(Z('2026-12-09T05:00:00Z'))).toBe(0); // midnight, not 24:00
  });
  it('windows are half-open', () => {
    expect(inWindow(Z('2026-12-09T15:59:00Z'), TEXT1_WINDOW)).toBe(false); // 10:59
    expect(inWindow(Z('2026-12-09T16:00:00Z'), TEXT1_WINDOW)).toBe(true);
    expect(inWindow(Z('2026-12-10T00:00:00Z'), TEXT1_WINDOW)).toBe(false); // 19:00
    expect(inWindow(Z('2026-12-10T01:29:00Z'), TEXT2_WINDOW)).toBe(true); // 20:29
    expect(inWindow(Z('2026-12-10T01:30:00Z'), TEXT2_WINDOW)).toBe(false); // 20:30
  });
  it('spring-forward day: 11:00 EDT is 15:00Z, 11:00 EST would be 16:00Z', () => {
    expect(inWindow(Z('2026-03-08T15:00:00Z'), TEXT1_WINDOW)).toBe(true);
    expect(inWindow(Z('2026-03-08T14:59:00Z'), TEXT1_WINDOW)).toBe(false);
  });
});

describe('text 1', () => {
  it('sends after the step-1 mail (+5 min) with the right payload, marks it sent, claims first', async () => {
    const m = make([row('u1', { step1_sent_at: mAgo(5) })]);
    const r = await run(m);
    expect(r.sent).toBe(1);
    expect(m.posts[0]).toEqual({ to: '+15125550100', body: expect.stringContaining("Saw you started your Jake's Cuts site"), kind: 'pb_signup_1', userId: 'u1', shopName: "Jake's Cuts" });
    expect(m.posts[0]).not.toHaveProperty('noReplySince');
    expect(m.calls.indexOf('claim:u1:1')).toBeLessThan(m.calls.indexOf('send'));
    expect(m.store.get('u1')!.text1_sent_at).not.toBeNull(); expect(m.store.get('u1')!.text_claimed_at).toBeNull();
  });
  it('less than 5 minutes after the mail: waits; no step-1 mail yet: waits; nothing claimed', async () => {
    const m = make([row('a', { step1_sent_at: mAgo(4) }), row('b', { step1_sent_at: null })]);
    const r = await run(m); expect(r.sent).toBe(0); expect(r.skipped).toBe(2); expect(m.calls).toEqual([]);
  });
  it.each([
    ['10:59 ET (EST)', '2026-12-09T15:59:00Z', 0], ['11:00 ET (EST)', '2026-12-09T16:00:00Z', 1],
    ['18:59 ET (EST)', '2026-12-09T23:59:00Z', 1], ['19:00 ET (EST)', '2026-12-10T00:00:00Z', 0],
  ])('window edge %s', async (_label, iso, expected) => {
    const now = Z(iso);
    const m = make([row('u1', { signup_at: hAgo(5, now), step1_sent_at: hAgo(4, now) })], { now });
    expect((await run(m)).sent).toBe(expected);
  });
  it.each([['10:59 EDT', '2026-07-09T14:59:00Z', 0], ['11:00 EDT', '2026-07-09T15:00:00Z', 1], ['19:00 EDT', '2026-07-09T23:00:00Z', 0], ['18:59 EDT', '2026-07-09T22:59:00Z', 1]])('window edge %s', async (_l, iso, expected) => {
    const now = Z(iso);
    const m = make([row('u1', { signup_at: hAgo(5, now), step1_sent_at: hAgo(4, now) })], { now });
    expect((await sweepSignupTexts(m.deps, { env: { ...ENV, SIGNUP_TEXTS_SINCE: '2026-01-01T00:00:00Z' } })).sent).toBe(expected);
  });
  it('signup older than 20 h with no text 1: stopped late, never texted, even outside the window', async () => {
    const night = Z('2026-12-10T08:00:00Z'); // 03:00 ET
    for (const now of [NOW, night]) {
      const m2 = make([row('u1', { signup_at: hAgo(20.1, now), step1_sent_at: hAgo(19, now) })], { now });
      const out = await run(m2);
      expect(out.stopped).toBe(1); expect(m2.posts).toHaveLength(0); expect(m2.store.get('u1')!.text_stop_reason).toBe('late');
    }
  });
  it('a never-mailed row older than 20 h is late too (no step-1 mail, no text)', async () => {
    const m = make([row('u1', { signup_at: hAgo(21), step1_sent_at: null })]);
    await run(m); expect(m.store.get('u1')!.text_stop_reason).toBe('late'); expect(m.posts).toHaveLength(0);
  });
  it('a sign-up at exactly 20 h is still fine', async () => {
    const m = make([row('u1', { signup_at: hAgo(20), step1_sent_at: hAgo(10) })]);
    expect((await run(m)).sent).toBe(1);
  });
  it('no draft: the "signed up" copy; draft without a usable shop name: the website fallback', async () => {
    const m = make([row('a'), row('b')], { noDraft: ['a'], shop: '' });
    await run(m);
    expect(m.posts.find((p) => p.userId === 'a')!.body).toBe(`Hey, it's Ibrahim from Prime Barber. Saw you signed up. Your website takes about a minute to set up: ${TEXT_LINK}`);
    const b = m.posts.find((p) => p.userId === 'b')!;
    expect(b.body).toBe(`Hey, it's Ibrahim from Prime Barber. Saw you started your website, it's saved. Finish it here: ${TEXT_LINK}`); expect(b).not.toHaveProperty('shopName');
  });
});

describe('text 2', () => {
  it('sends 24 h+ after text 1 inside 18:00-20:30 ET with noReplySince = text1_sent_at', async () => {
    const now = Z('2026-12-10T00:00:00Z'); // 19:00 ET
    const t1 = hAgo(25, now);
    const m = make([text2Row('u1', { signup_at: hAgo(60, now), step1_sent_at: hAgo(59, now), text1_sent_at: t1 })], { now });
    const r = await run(m);
    expect(r.sent).toBe(1);
    expect(m.posts[0]).toMatchObject({ kind: 'pb_signup_2', userId: 'u1', noReplySince: t1, shopName: "Jake's Cuts" });
    expect(m.posts[0].body).toContain('still saved and ready to go live');
    expect(m.store.get('u1')!.text2_sent_at).not.toBeNull();
  });
  it('before 24 h: waits; outside the window: waits; 20:29 sends, 20:30 does not, 17:59 does not, 18:00 does', async () => {
    const mk = (now: number, ageH: number) => make([text2Row('u1', { text1_sent_at: hAgo(ageH, now) })], { now });
    expect((await run(mk(Z('2026-12-10T00:00:00Z'), 23.9))).sent).toBe(0);
    expect((await run(mk(Z('2026-12-09T18:00:00Z'), 30))).sent).toBe(0); // 13:00 ET
    expect((await run(mk(Z('2026-12-10T01:29:00Z'), 30))).sent).toBe(1);
    expect((await run(mk(Z('2026-12-10T01:30:00Z'), 30))).sent).toBe(0);
    expect((await run(mk(Z('2026-12-09T22:59:00Z'), 30))).sent).toBe(0);
    expect((await run(mk(Z('2026-12-09T23:00:00Z'), 30))).sent).toBe(1);
  });
  it('more than 72 h after text 1: stopped late (any hour), no text', async () => {
    const m = make([text2Row('u1', { text1_sent_at: hAgo(72.5) })]);
    const r = await run(m); expect(r.stopped).toBe(1); expect(m.store.get('u1')!.text_stop_reason).toBe('late'); expect(m.posts).toHaveLength(0);
  });
  it('text 2 uses the no-draft copy; a row that already has text 2 is never read again', async () => {
    const now = Z('2026-12-10T00:00:00Z');
    const m = make([text2Row('u1', { text1_sent_at: hAgo(25, now) })], { now, noDraft: ['u1'] });
    await run(m); expect(m.posts[0].body).toBe(`Hey, Ibrahim from Prime Barber again. Your website is still waiting and takes about a minute: ${TEXT_LINK}`);
    const again = await run(m); expect(again.sent).toBe(0); expect(m.posts).toHaveLength(1);
  });
});

describe('who is never texted', () => {
  const stopCases: Array<[string, Opts, string]> = [
    ['paid (entitlement row)', { paid: ['u1'] }, 'paid'],
    ['paid (Stripe re-check)', { stripePaid: ['u1'] }, 'paid'],
    ['live site', { published: ['u1'] }, 'live'],
    ['free account', { free: ['u1'] }, 'free'],
    ['deleted account', { details: { u1: null } }, 'deleted'],
    ['internal test email on the account', { details: { u1: { email: 'ibrahim3709+qa@gmail.com', companyName: 'x', phone: '+15125550100' } } }, 'internal'],
    ['non-US number', { details: { u1: { email: 'a@b.com', companyName: 'x', phone: '+442071838750' } } }, 'non_us'],
    ['non-NANP area code', { details: { u1: { email: 'a@b.com', companyName: 'x', phone: '+10005550100' } } }, 'non_us'],
    ['exchange starting with 1 (Montivaro rule)', { details: { u1: { email: 'a@b.com', companyName: 'x', phone: '+15121550100' } } }, 'non_us'],
  ];
  it.each(stopCases)('%s: stopped, claim released, nothing sent', async (_n, o, reason) => {
    const m = make([row('u1')], o);
    const r = await run(m);
    expect(r.stopped).toBe(1); expect(m.posts).toHaveLength(0); expect(m.store.get('u1')!.text_stop_reason).toBe(reason); expect(m.store.get('u1')!.text_claimed_at).toBeNull();
  });
  it('internal test email on the row: never even claimed', async () => {
    const m = make([row('u1', { email: 'ibrahim3709+x@gmail.com' })]);
    await run(m); expect(m.calls).toEqual([]);
  });
  it.each(['paid', 'deleted', 'live', 'suppressed', 'not_web', 'free'])('mail row stopped as %s: texts stop too, nothing sent', async (why) => {
    const m = make([row('u1', { stopped_at: hAgo(1), stop_reason: why })]);
    await run(m); expect(m.posts).toHaveLength(0); expect(m.store.get('u1')!.text_stop_reason).toBe(why); expect(m.calls.some((c) => c.startsWith('claim'))).toBe(false);
  });
  it('mail row finished by its own schedule (done / expired) does not block texts', async () => {
    const m = make([text2Row('u1', { stopped_at: hAgo(1), stop_reason: 'done', text1_sent_at: hAgo(25, Z('2026-12-10T00:00:00Z')) })], { now: Z('2026-12-10T00:00:00Z') });
    expect((await run(m)).sent).toBe(1);
  });
  it('paid after text 1: text 2 is never sent', async () => {
    const now = Z('2026-12-10T00:00:00Z');
    const m = make([text2Row('u1', { text1_sent_at: hAgo(25, now) })], { now, paid: ['u1'] });
    await run(m); expect(m.posts).toHaveLength(0); expect(m.store.get('u1')!.text_stop_reason).toBe('paid');
  });
  it('no phone yet: claim released, retried next run, not stopped', async () => {
    const m = make([row('u1')], { details: { u1: { email: 'a@b.com', companyName: 'x', phone: '' } } });
    const r = await run(m); expect(r.stopped).toBe(0); expect(m.store.get('u1')!.text_stop_reason).toBeNull(); expect(m.store.get('u1')!.text_claimed_at).toBeNull(); expect(m.posts).toHaveLength(0);
  });
  it('phone normalizes to +1XXXXXXXXXX before it is sent', async () => {
    const m = make([row('u1')], { details: { u1: { email: 'a@b.com', companyName: 'x', phone: '(512) 555-0100' } } });
    await run(m); expect(m.posts[0].to).toBe('+15125550100');
    expect(usE164('15125550100')).toBe('+15125550100'); expect(usE164('+442071838750')).toBeNull(); expect(usE164('abc')).toBeNull(); expect(usE164('+15120550100')).toBeNull(); expect(usE164('+15125550100')).toBe('+15125550100'); expect(usE164('+1512555010')).toBeNull();
  });
});

describe('exactly once', () => {
  it('two overlapping runs send one text', async () => {
    const m = make([row('u1')]);
    const [a, b] = await Promise.all([run(m), run(m)]);
    expect(a.sent + b.sent).toBe(1); expect(m.posts).toHaveLength(1);
  });
  it('a fresh claim by another run blocks; a stale one (>15 min) does not', async () => {
    const fresh = make([row('u1', { text_claimed_at: mAgo(5) })]); await run(fresh); expect(fresh.posts).toHaveLength(0);
    const stale = make([row('u1', { text_claimed_at: mAgo(16) })]); await run(stale); expect(stale.posts).toHaveLength(1);
  });
  it('stale pre-claim list: a row sent meanwhile by another run is not sent again', async () => {
    const m = make([row('u1')]);
    const pre = (await m.deps.pending('', 10));
    m.store.get('u1')!.text1_sent_at = mAgo(1); // the other run finished
    m.deps.pending = async () => pre;
    await run(m); expect(m.posts).toHaveLength(0);
  });
  it('a failed markSent after a sent text keeps the claim (no release, so no resend inside 15 min) and does not throw', async () => {
    const m = make([row('u1')], { markSentFails: true });
    const r = await run(m); expect(m.posts).toHaveLength(1); expect(r.sent).toBe(1);
    expect(m.calls).not.toContain('release:u1'); expect(m.store.get('u1')!.text_claimed_at).not.toBeNull();
    expect((await run(m)).sent).toBe(0); expect(m.posts).toHaveLength(1);
  });
});

describe('service replies', () => {
  const body = (b: any, status = 200): SendResult => ({ status, body: b });
  it('200 sent: marks text 1 sent', async () => {
    const m = make([row('u1')]); await run(m); expect(m.store.get('u1')!.text1_sent_at).not.toBeNull();
  });
  it('200 skipped duplicate: marked as sent (so it is never retried), no stop reason', async () => {
    const m = make([row('u1')], { send: body({ status: 'skipped', reason: 'duplicate' }) });
    await run(m); expect(m.store.get('u1')!.text1_sent_at).not.toBeNull(); expect(m.store.get('u1')!.text_stop_reason).toBeNull();
  });
  it.each(['replied', 'opted_out', 'invalid_number'])('200 skipped %s: stop reason set, no more texts', async (reason) => {
    const m = make([row('u1')], { send: body({ status: 'skipped', reason }) });
    await run(m); expect(m.store.get('u1')!.text_stop_reason).toBe(reason); expect(m.store.get('u1')!.text1_sent_at).toBeNull();
    await run(m); expect(m.posts).toHaveLength(1);
  });
  it.each([['429', 429], ['500', 500], ['502', 502]])('%s: claim released, nothing recorded, retried next run', async (_n, status) => {
    const m = make([row('u1')], { send: body({ error: 'x' }, status as number) });
    const r = await run(m); expect(r.failed).toBe(1); expect(m.store.get('u1')!.text1_sent_at).toBeNull(); expect(m.store.get('u1')!.text_claimed_at).toBeNull(); expect(m.store.get('u1')!.text_stop_reason).toBeNull();
    const ok = make([row('u1')]); expect((await run(ok)).sent).toBe(1);
  });
  it('network error / timeout: claim released, retried next run', async () => {
    const m = make([row('u1')], { send: new Error('timeout') });
    const r = await run(m); expect(r.failed).toBe(1); expect(m.store.get('u1')!.text_claimed_at).toBeNull(); expect(m.store.get('u1')!.text1_sent_at).toBeNull();
  });
  it.each([401, 503])('%i: config error, claim released, the sweep stops (second person not attempted), logged once', async (status) => {
    const m = make([row('u1'), row('u2', { signup_at: hAgo(3.9) })], { send: body({ error: 'x' }, status) });
    const r = await run(m);
    expect(r.aborted).toBe('config'); expect(m.posts).toHaveLength(1); expect(m.store.get('u1')!.text_claimed_at).toBeNull(); expect(m.store.get('u1')!.text_stop_reason).toBeNull();
    expect((console.error as any).mock.calls.filter((c: any[]) => String(c[0]).includes('refused')).length).toBe(1);
  });
  it('an unknown answer (200 with junk) is treated as a failure and retried', async () => {
    const m = make([row('u1')], { send: body({ nope: 1 }) });
    await run(m); expect(m.store.get('u1')!.text1_sent_at).toBeNull(); expect(m.store.get('u1')!.text_claimed_at).toBeNull();
  });
  it('5 failures in a row stop the run', async () => {
    const m = make(Array.from({ length: 8 }, (_, i) => row('u' + i, { signup_at: hAgo(4 + i / 100) })), { send: new Error('down') });
    const r = await run(m); expect(r.aborted).toBe('failures'); expect(m.posts).toHaveLength(5);
  });
});

describe('400 replies and duplicate priors', () => {
  const b = (body: any, status = 200): SendResult => ({ status, body });
  it('400 invalid_to: that row stops as invalid_number and the run goes on', async () => {
    const m = make([row('u1'), row('u2', { signup_at: hAgo(3.9) })], { send: (p) => (p.userId === 'u1' ? b({ error: 'invalid_to' }, 400) : b({ status: 'sent' })) });
    const r = await run(m);
    expect(m.store.get('u1')!.text_stop_reason).toBe('invalid_number'); expect(m.store.get('u1')!.text_claimed_at).toBeNull();
    expect(r.aborted).toBeUndefined(); expect(r.sent).toBe(1); expect(m.posts).toHaveLength(2);
  });
  it.each([[{ error: 'invalid_body' }], [{}], [null]])('any other 400 (%j): stopped as bad_request, run goes on', async (body) => {
    const m = make([row('u1'), row('u2', { signup_at: hAgo(3.9) })], { send: (p) => (p.userId === 'u1' ? b(body, 400) : b({ status: 'sent' })) });
    const r = await run(m);
    expect(m.store.get('u1')!.text_stop_reason).toBe('bad_request'); expect(r.sent).toBe(1); expect(r.aborted).toBeUndefined();
  });
  it.each([['sent'], ['unknown'], [undefined]])('duplicate with prior %s: marked sent', async (prior) => {
    const m = make([row('u1')], { send: b({ status: 'skipped', reason: 'duplicate', ...(prior ? { prior } : {}) }) });
    await run(m); expect(m.store.get('u1')!.text1_sent_at).not.toBeNull(); expect(m.store.get('u1')!.text_stop_reason).toBeNull();
  });
  it.each([['skipped_replied', 'replied'], ['skipped_opted_out', 'opted_out'], ['skipped_invalid', 'invalid_number'], ['failed', 'send_failed']])('duplicate with prior %s: stop %s, never stamped sent', async (prior, reason) => {
    const m = make([row('u1')], { send: b({ status: 'skipped', reason: 'duplicate', prior }) });
    await run(m); expect(m.store.get('u1')!.text_stop_reason).toBe(reason); expect(m.store.get('u1')!.text1_sent_at).toBeNull();
  });
  it('duplicate with an unknown prior value: nothing recorded, claim released (retry)', async () => {
    const m = make([row('u1')], { send: b({ status: 'skipped', reason: 'duplicate', prior: 'weird' }) });
    await run(m); expect(m.store.get('u1')!.text1_sent_at).toBeNull(); expect(m.store.get('u1')!.text_stop_reason).toBeNull(); expect(m.store.get('u1')!.text_claimed_at).toBeNull();
  });
});

describe('timeout and run deadline', () => {
  it('the request timeout is 28 s and a person is only started while a whole request still fits in the deadline', async () => {
    expect(TEXT_TIMEOUT_MS).toBe(28_000);
    const m = make([row('u1')]);
    expect((await run(m, { deadlineMs: TEXT_REQUEST_ROOM_MS - 1 })).sent).toBe(0);
    expect((await run(m, { deadlineMs: TEXT_REQUEST_ROOM_MS })).sent).toBe(1);
  });
  it('the live send uses a 28 s abort signal', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 })) as any;
    await liveSignupTextDeps('live', (async () => null) as any, fetchImpl).send('https://x.test', 's', { to: '+15125550100', body: 'b', kind: 'pb_signup_1', userId: 'u' });
    expect(spy).toHaveBeenCalledWith(28_000);
  });
});

describe('caps and pacing', () => {
  it('sends at most 25 per run and paces the sends', async () => {
    const m = make(Array.from({ length: 40 }, (_, i) => row('u' + i, { signup_at: hAgo(4 + i / 1000) })));
    const r = await run(m); expect(r.sent).toBe(TEXT_MAX_PER_RUN); expect(m.posts).toHaveLength(25); expect(m.sleeps.length).toBe(24);
  });
  it('stops at the time budget', async () => {
    const m = make([row('u1'), row('u2')]);
    const r = await run(m, { deadlineMs: 1000 }); expect(r.sent).toBe(0); expect(m.posts).toHaveLength(0);
  });
  it('a throwing lookup releases the claim, sends nothing, and the next person is still handled', async () => {
    const m = make([row('u1'), row('u2', { signup_at: hAgo(3.9) })], { details: { u1: Object.assign(new Error('x'), { status: 500 }) } });
    const r = await run(m); expect(r.failed).toBe(1); expect(r.sent).toBe(1); expect(m.store.get('u1')!.text_claimed_at).toBeNull(); expect(m.posts.map((p) => p.userId)).toEqual(['u2']);
  });
});

describe('copy', () => {
  const longName = 'A'.repeat(200);
  const cases: Array<[string, 1 | 2, string | null, boolean]> = [
    ['t1 shop', 1, "Jake's Cuts", false], ['t1 no shop', 1, '', false], ['t1 no draft', 1, 'ignored', true],
    ['t2 shop', 2, "Jake's Cuts", false], ['t2 no shop', 2, null, false], ['t2 no draft', 2, 'ignored', true],
    ['t1 very long shop', 1, longName, false], ['t2 very long shop', 2, longName, false],
    ['t1 curly quotes + emoji', 1, 'Jake’s “Fresh” Cuts 💈', false],
  ];
  it.each(cases)('%s: <= 160 chars, GSM-7 only, no STOP line, link present', (_n, step, shop, noDraft) => {
    const { body } = buildText(step, shop, noDraft);
    expect(body.length).toBeLessThanOrEqual(SMS_MAX_LEN); expect(isGsm7(body)).toBe(true);
    expect(body).not.toMatch(/stop/i); expect(body).toContain(TEXT_LINK); expect(body).not.toMatch(/[‘’“”]/);
  });
  it('exact templates', () => {
    expect(buildText(1, 'Cutz', false).body).toBe("Hey, it's Ibrahim from Prime Barber. Saw you started your Cutz site, it's saved. Finish it here: www.primebarber.org/app");
    expect(buildText(2, 'Cutz', false).body).toBe('Hey, Ibrahim from Prime Barber again. Your Cutz site is still saved and ready to go live. Finish it here: www.primebarber.org/app');
    expect(buildText(2, '', false).body).toBe('Hey, Ibrahim from Prime Barber again. Your website is still saved and ready to go live. Finish it here: www.primebarber.org/app');
  });
  it('a long shop name uses the fallback and sends no shopName; the boundary name still fits', () => {
    expect(buildText(1, longName, false)).toEqual({ body: expect.stringContaining('started your website,'), shopName: null });
    const room = SMS_MAX_LEN - buildText(1, 'x', false).body.length + 1; // longest name that still fits text 1
    const fits = 'B'.repeat(room); expect(buildText(1, fits, false).shopName).toBe(fits);
    expect(buildText(1, fits + 'B', false).shopName).toBeNull();
    for (const s of [1, 2] as const) for (const n of [3, 40, 70, 90, 100]) expect(buildText(s, 'W'.repeat(n), false).body.length).toBeLessThanOrEqual(160);
  });
  it('sanitizer: collapses whitespace, straightens quotes, strips accents/emoji/non-GSM', () => {
    expect(sanitizeShopName('  Jake’s \n  “Fresh”   Cuts 💈 ')).toBe('Jake\'s "Fresh" Cuts');
    expect(sanitizeShopName('Café Ñandú [x]{y}|~^\\')).toBe('Cafe Nandu x y');
    expect(sanitizeShopName(null)).toBe(''); expect(sanitizeShopName('💈💈')).toBe('');
  });
});

describe('logging', () => {
  it('never logs phone numbers, message bodies or the secret', async () => {
    const m = make([row('u1'), row('u2')], { send: (p) => (p.userId === 'u2' ? { status: 500, body: null } : { status: 200, body: { status: 'sent' } }) });
    await run(m);
    const all = [...(console.info as any).mock.calls, ...(console.error as any).mock.calls].map((c: any[]) => c.map((x) => JSON.stringify(x)).join(' ')).join('\n');
    expect(all).not.toMatch(/\+1\d{10}|5125550100|Prime Barber|sec\b|sms\.example/);
  });
});

describe('liveSignupTextDeps', () => {
  it('send: POST with the secret header and JSON body, parsed reply', async () => {
    const fetchImpl = vi.fn(async (_u: any, init: any) => new Response(JSON.stringify({ status: 'sent', sid: 'SM1' }), { status: 200 })) as any;
    const d = liveSignupTextDeps('live', (async () => null) as any, fetchImpl);
    const p: SignupTextPayload = { to: '+15125550100', body: 'hi', kind: 'pb_signup_1', userId: 'u1' };
    expect(await d.send('https://sms.example.test/pb', 'sec', p)).toEqual({ status: 200, body: { status: 'sent', sid: 'SM1' } });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://sms.example.test/pb'); expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'content-type': 'application/json', 'x-primebarber-secret': 'sec' });
    expect(JSON.parse(init.body)).toEqual(p); expect(init.signal).toBeDefined();
  });
  it('pending / claim / markSent / stop / release hit the ledger row for live mode with the guards', async () => {
    const rest = vi.fn(async (path: string, init?: any) => (init?.prefer === 'return=representation' ? [{ user_id: 'u1' }] : [])) as any;
    const d = liveSignupTextDeps('live', rest);
    await d.pending('2026-12-01T00:00:00.000Z', 50);
    const q = rest.mock.calls[0][0] as string;
    expect(q).toContain('environment=eq.live'); expect(q).toContain('text2_sent_at=is.null'); expect(q).toContain('text_stop_reason=is.null'); expect(q).toContain('ibrahim3709%2B');
    const q2 = rest.mock.calls[1][0] as string;
    expect(q).toContain('text1_sent_at=is.null'); expect(q).toContain('order=signup_at.desc'); expect(q).toContain('limit=50'); expect(q).toContain('text_claimed_at.lt.');
    expect(q2).toContain('text1_sent_at=not.is.null'); expect(q2).toContain('order=text1_sent_at.asc'); expect(q2).toContain('limit=50'); expect(q2).not.toContain('stopped_at=is.null');
    rest.mockClear();
    expect(await d.claim('u1', 2, 'N', 'S')).toEqual({ user_id: 'u1' });
    const c = rest.mock.calls[0]; expect(c[0]).toContain('text2_sent_at=is.null'); expect(c[0]).toContain('text_stop_reason=is.null'); expect(c[0]).toContain('text_claimed_at.lt.S'); expect(c[1].body).toEqual({ text_claimed_at: 'N' });
    await d.markSent('u1', 1, 'T'); expect(rest.mock.calls[1][1].body).toEqual({ text1_sent_at: 'T', text_claimed_at: null });
    await d.stop('u1', 1, 'paid', 'T'); expect(rest.mock.calls[2][0]).toContain('text1_sent_at=is.null'); expect(rest.mock.calls[2][1].body).toEqual({ text_stop_reason: 'paid', text_claimed_at: null });
    await d.release('u1', 'N'); expect(rest.mock.calls[3][0]).toContain('text_claimed_at=eq.N');
  });
});

describe('typed phone only (texts)', () => {
  const setup = (o: { contact?: string | null; auth?: string | null; meta?: any; site?: string | null; draft?: { phone: string | null; imported: string | null } | null }) => {
    vi.stubEnv('SUPABASE_URL', 'https://sb.test'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
    const rest = vi.fn(async (path: string) => {
      if (path.startsWith('customer_contacts')) return o.contact ? [{ phone_e164: o.contact }] : [];
      if (path.startsWith('web_app_sites')) return o.site ? [{ contact_phone: o.site }] : [];
      if (path.startsWith('web_app_drafts')) return o.draft ? [o.draft] : [];
      return [];
    }) as any;
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ phone: o.auth ?? undefined, user_metadata: o.meta ?? {} }), { status: 200 })) as any;
    return { d: liveSignupTextDeps('live', rest, fetchImpl), rest };
  };
  afterEach(() => vi.unstubAllEnvs());
  it('draft phone from a draft made from scratch (no importedFrom) is used', async () => {
    expect(await setup({ draft: { phone: '(512) 555-0100', imported: null } }).d.typedPhone('u1')).toBe('+15125550100');
  });
  it.each(['booking', 'gbp', 'website'])('draft phone from an import (%s) is NOT used', async (imported) => {
    expect(await setup({ draft: { phone: '(512) 555-0100', imported } }).d.typedPhone('u1')).toBe('');
  });
  it('contact phone, auth phone, metadata phone and the stamped site phone are typed and used (in that order)', async () => {
    expect(await setup({ contact: '+15125550101', auth: '15125550102', draft: { phone: '5125550103', imported: null } }).d.typedPhone('u1')).toBe('+15125550101');
    expect(await setup({ auth: '15125550102' }).d.typedPhone('u1')).toBe('+15125550102');
    expect(await setup({ meta: { phone_number: '5125550104' } }).d.typedPhone('u1')).toBe('+15125550104');
    expect(await setup({ site: '+15125550105' }).d.typedPhone('u1')).toBe('+15125550105');
  });
  it('the legacy sites table is never read for texts', async () => {
    const t = setup({ contact: '+15125550101' }); await t.d.typedPhone('u1');
    expect(t.rest.mock.calls.some((c: any[]) => /^sites\?/.test(c[0]))).toBe(false);
  });
});
