import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sweepSignupNudges = vi.hoisted(() => vi.fn(async (..._a: any[]) => ({ enrolled: 2, sent: 1, stopped: 0, skipped: 0, errors: 0 })));
const enrollSignups = vi.hoisted(() => vi.fn(async (..._a: any[]) => ({ enrolled: 3, errors: 0 })));
vi.mock('../../lib/webApp/signupNudges.js', () => ({ sweepSignupNudges, enrollSignups, liveSignupNudgeDeps: vi.fn(() => ({})) }));
const sweepSignupSheet = vi.hoisted(() => vi.fn(async (..._a: any[]) => ({ sent: 4, failed: 0, skipped: 0 })));
vi.mock('../../lib/webApp/signupSheet.js', () => ({ sweepSignupSheet, liveSignupSheetDeps: vi.fn(() => ({})) }));

const sweepSignupTexts = vi.hoisted(() => vi.fn(async (..._a: any[]) => ({ sent: 2, stopped: 0, skipped: 0, failed: 0 })));
vi.mock('../../lib/webApp/signupTexts.js', () => ({ sweepSignupTexts, liveSignupTextDeps: vi.fn(() => ({})) }));

import handler, { config } from '../../api/web-app/nudges.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; return r; };
const call = async (headers: any = { authorization: 'Bearer s3cret' }) => { const r = res(); await handler({ headers }, r); return r; };

beforeEach(() => {
  sweepSignupTexts.mockClear(); sweepSignupNudges.mockClear(); enrollSignups.mockClear(); sweepSignupSheet.mockClear();
  vi.stubEnv('WEB_APP_ENTITLEMENTS', '1'); vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x'); vi.stubEnv('CRON_SECRET', 's3cret');
  vi.stubEnv('WEB_APP_NUDGES', ''); vi.stubEnv('MAKE_SIGNUP_WEBHOOK_URL', ''); vi.stubEnv('PRIMEBARBER_SMS_URL', '');
  vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('/api/web-app/nudges cron', () => {
  it('has its own 300 s budget, a 10-minute cron entry and a functions entry in vercel.json', async () => {
    expect(config.maxDuration).toBe(300);
    const v = JSON.parse((await import('node:fs')).readFileSync('vercel.json', 'utf8'));
    expect(v.crons).toContainEqual({ path: '/api/web-app/nudges', schedule: '*/10 * * * *' });
    expect(v.functions['api/web-app/nudges.ts']).toEqual({ maxDuration: 300 });
    expect(v.crons.filter((c: any) => c.path === '/api/web-app/lapse')).toHaveLength(1);
  });
  it('flag off: 200 skipped, nothing runs, secret or not', async () => {
    vi.stubEnv('WEB_APP_ENTITLEMENTS', '');
    const r = await call({}); expect(r.code).toBe(200); expect(r.body).toEqual({ skipped: true });
    expect(sweepSignupNudges).not.toHaveBeenCalled();
  });
  it('no CRON_SECRET: 503; wrong or missing bearer: 401', async () => {
    vi.stubEnv('CRON_SECRET', ''); expect((await call({})).code).toBe(503);
    vi.stubEnv('CRON_SECRET', 's3cret');
    expect((await call({})).code).toBe(401); expect((await call({ authorization: 'Bearer nope' })).code).toBe(401);
    expect(sweepSignupNudges).not.toHaveBeenCalled();
  });
  it('WEB_APP_NUDGES=1: sweeps with the Stripe mode and a deadline inside the 300 s budget; the summary is returned and logged', async () => {
    vi.stubEnv('WEB_APP_NUDGES', '1');
    const r = await call();
    expect(r.code).toBe(200); expect(sweepSignupNudges).toHaveBeenCalledTimes(1);
    const o = (sweepSignupNudges.mock.calls[0] as any[])[1];
    expect(o.mode).toBe('test'); expect(o.deadlineMs).toBeGreaterThanOrEqual(100_000); expect(o.deadlineMs).toBeLessThanOrEqual(200_000);
    expect(r.body.nudges).toEqual({ enrolled: 2, sent: 1, stopped: 0, skipped: 0, errors: 0 });
    expect((console.log as any).mock.calls.some((c: any[]) => String(c[0]).includes('[web-app nudges] run'))).toBe(true);
  });
  it('WEB_APP_NUDGES unset: the nudge sweep is not called', async () => {
    const r = await call(); expect(r.code).toBe(200); expect(sweepSignupNudges).not.toHaveBeenCalled(); expect(r.body.nudges).toBeNull();
  });
  it('a nudge sweep that throws still answers 200 with a visible error flag', async () => {
    vi.stubEnv('WEB_APP_NUDGES', '1'); sweepSignupNudges.mockRejectedValueOnce(new Error('boom'));
    const r = await call(); expect(r.code).toBe(200); expect(r.body.ok).toBe(true); expect(r.body.nudges).toEqual({ error: true });
  });
});

describe('/api/web-app/nudges sheet log', () => {
  it('MAKE_SIGNUP_WEBHOOK_URL unset: the sheet sweep is not called', async () => {
    vi.stubEnv('WEB_APP_NUDGES', '1');
    // H177: the answer (and the logged run summary) says the step is off instead of a bare null.
    const r = await call(); expect(sweepSignupSheet).not.toHaveBeenCalled(); expect(r.body.sheet).toEqual({ sent: 0, failed: 0, skipped: 0, skippedReason: 'off' });
  });
  it('MAKE_SIGNUP_WEBHOOK_URL unset with the mails off: still nothing enrolled, the sheet reported off in the logged summary', async () => {
    const r = await call();
    expect(enrollSignups).not.toHaveBeenCalled(); expect(sweepSignupSheet).not.toHaveBeenCalled(); expect(r.body.enrolled).toBeUndefined();
    expect(r.body.sheet).toEqual({ sent: 0, failed: 0, skipped: 0, skippedReason: 'off' });
    const line = (console.log as any).mock.calls.map((c: any[]) => c.map(String).join(' ')).find((l: string) => l.includes('[web-app nudges] run'));
    expect(line).toContain('"skippedReason":"off"');
  });
  it('with the URL set and the mails on: the sheet runs after the nudge sweep (which already enrolled), no second enrollment', async () => {
    vi.stubEnv('WEB_APP_NUDGES', '1'); vi.stubEnv('MAKE_SIGNUP_WEBHOOK_URL', 'https://hook.make.test/x');
    const r = await call();
    expect(sweepSignupNudges).toHaveBeenCalledTimes(1); expect(enrollSignups).not.toHaveBeenCalled();
    expect(sweepSignupSheet).toHaveBeenCalledTimes(1); expect(r.body.sheet).toEqual({ sent: 4, failed: 0, skipped: 0 });
  });
  it('mails off but the URL set: sign-ups are still enrolled (as never-mailable rows) and posted', async () => {
    vi.stubEnv('MAKE_SIGNUP_WEBHOOK_URL', 'https://hook.make.test/x');
    const r = await call();
    expect(sweepSignupNudges).not.toHaveBeenCalled();
    expect(enrollSignups).toHaveBeenCalledTimes(1); expect((enrollSignups.mock.calls[0] as any[])[1].since).toBe(Number.POSITIVE_INFINITY);
    expect(sweepSignupSheet).toHaveBeenCalledTimes(1); expect(r.body.enrolled).toEqual({ enrolled: 3, errors: 0 });
  });
  it('a nudge sweep that throws does not stop the sheet and enrolls nothing as stopped; a sheet sweep that throws does not fail the cron', async () => {
    vi.stubEnv('WEB_APP_NUDGES', '1'); vi.stubEnv('MAKE_SIGNUP_WEBHOOK_URL', 'https://hook.make.test/x');
    sweepSignupNudges.mockRejectedValueOnce(new Error('boom'));
    expect((await call()).body.sheet).toEqual({ sent: 4, failed: 0, skipped: 0 });
    sweepSignupSheet.mockRejectedValueOnce(new Error('boom2'));
    const r = await call(); expect(r.code).toBe(200); expect(r.body.sheet).toEqual({ error: true });
  });
});

describe('/api/web-app/nudges: stopped-enroll only when the mails are OFF', () => {
  it('nudges on but the sweep skipped itself (misconfigured): NO stopped enrollment (rows must stay mailable later)', async () => {
    vi.stubEnv('WEB_APP_NUDGES', '1'); vi.stubEnv('MAKE_SIGNUP_WEBHOOK_URL', 'https://hook.make.test/x');
    sweepSignupNudges.mockResolvedValueOnce({ enrolled: 0, sent: 0, stopped: 0, skipped: 0, errors: 0, skippedReason: 'misconfigured' } as any);
    await call();
    expect(enrollSignups).not.toHaveBeenCalled(); expect(sweepSignupSheet).toHaveBeenCalledTimes(1);
  });
});

describe('/api/web-app/nudges sign-up texts', () => {
  it('URL unset: not called, reported off', async () => {
    const r = await call(); expect(sweepSignupTexts).not.toHaveBeenCalled(); expect(r.body.texts).toMatchObject({ skippedReason: 'off' });
  });
  it('URL set but the Stripe key is a test key: never texts (live mode only)', async () => {
    vi.stubEnv('PRIMEBARBER_SMS_URL', 'https://sms.example.test/x');
    const r = await call(); expect(sweepSignupTexts).not.toHaveBeenCalled(); expect(r.body.texts).toMatchObject({ skippedReason: 'not_live' });
  });
  it('live key + URL: runs after the mail and sheet sweeps with a bounded deadline', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('PRIMEBARBER_SMS_URL', 'https://sms.example.test/x'); vi.stubEnv('WEB_APP_NUDGES', '1');
    const order: string[] = [];
    sweepSignupNudges.mockImplementationOnce(async () => { order.push('nudges'); return { enrolled: 0, sent: 0, stopped: 0, skipped: 0, errors: 0 }; });
    sweepSignupTexts.mockImplementationOnce(async () => { order.push('texts'); return { sent: 2, stopped: 0, skipped: 0, failed: 0 }; });
    const r = await call();
    expect(order).toEqual(['nudges', 'texts']); expect(r.body.texts).toEqual({ sent: 2, stopped: 0, skipped: 0, failed: 0 });
    const o = (sweepSignupTexts.mock.calls[0] as any[])[1]; expect(o.mode).toBe('live'); expect(o.deadlineMs).toBeLessThanOrEqual(60_000); expect(o.deadlineMs).toBeGreaterThan(0);
  });
  it('with less than 35 s of the budget left the texts step is skipped (no_time); with room the deadline never overruns the budget', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('PRIMEBARBER_SMS_URL', 'https://sms.example.test/x'); vi.stubEnv('WEB_APP_NUDGES', '1');
    const real = Date.now; let t = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => t);
    sweepSignupNudges.mockImplementationOnce(async () => { t += 270_000; return { enrolled: 0, sent: 0, stopped: 0, skipped: 0, errors: 0 }; });
    const r = await call(); expect(sweepSignupTexts).not.toHaveBeenCalled(); expect(r.body.texts).toMatchObject({ skippedReason: 'no_time' });
    sweepSignupNudges.mockImplementationOnce(async () => { t += 250_000; return { enrolled: 0, sent: 0, stopped: 0, skipped: 0, errors: 0 }; });
    await call(); const o = (sweepSignupTexts.mock.calls[0] as any[])[1]; expect(o.deadlineMs).toBeLessThanOrEqual(45_000); expect(o.deadlineMs).toBeGreaterThanOrEqual(30_000);
    void real;
  });
  it('a texts sweep that throws never breaks the mails, the sheet or the cron answer', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('PRIMEBARBER_SMS_URL', 'https://sms.example.test/x');
    vi.stubEnv('WEB_APP_NUDGES', '1'); vi.stubEnv('MAKE_SIGNUP_WEBHOOK_URL', 'https://hook.make.test/x');
    sweepSignupTexts.mockRejectedValueOnce(new Error('boom'));
    const r = await call();
    expect(r.code).toBe(200); expect(r.body.ok).toBe(true); expect(r.body.texts).toEqual({ error: true });
    expect(r.body.nudges).toEqual({ enrolled: 2, sent: 1, stopped: 0, skipped: 0, errors: 0 }); expect(r.body.sheet).toEqual({ sent: 4, failed: 0, skipped: 0 });
  });
  it('a nudge or sheet sweep that throws does not stop the texts', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('PRIMEBARBER_SMS_URL', 'https://sms.example.test/x');
    vi.stubEnv('WEB_APP_NUDGES', '1'); vi.stubEnv('MAKE_SIGNUP_WEBHOOK_URL', 'https://hook.make.test/x');
    sweepSignupNudges.mockRejectedValueOnce(new Error('a')); sweepSignupSheet.mockRejectedValueOnce(new Error('b'));
    const r = await call(); expect(r.body.texts).toEqual({ sent: 2, stopped: 0, skipped: 0, failed: 0 });
  });
});
