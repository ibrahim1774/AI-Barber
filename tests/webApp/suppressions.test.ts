import { afterEach, describe, it, expect, vi } from 'vitest';
import { isBounced, isSuppressed, suppress } from '../../lib/webApp/suppressions.js';
import { handleResendEvent } from '../../lib/webApp/resendWebhook.js';

const err = (status: number) => Object.assign(new Error(`supabase ${status}`), { status });

describe('suppressions', () => {
  it('suppress lowercases, trims and ignores duplicates server-side', async () => {
    const rest = vi.fn(async () => null);
    expect(await suppress('  Jake@Gmail.COM ', 'unsubscribe', 'one-click', 'u1', rest as any)).toBe(true);
    const [path, init] = rest.mock.calls[0] as any;
    expect(path).toBe('web_app_email_suppressions?on_conflict=email');
    expect(init.prefer).toContain('resolution=ignore-duplicates');
    expect(init.body).toEqual({ email: 'jake@gmail.com', reason: 'unsubscribe', source: 'one-click', user_id: 'u1' });
  });
  it('omits user_id when unknown', async () => {
    const rest = vi.fn(async () => null);
    await suppress('a@b.co', 'bounce', 'resend:email.bounced', undefined, rest as any);
    expect((rest.mock.calls[0] as any)[1].body).not.toHaveProperty('user_id');
  });
  it('isSuppressed queries the lowercased, encoded address', async () => {
    const rest = vi.fn(async () => [{ email: 'a+b@c.co' }]);
    expect(await isSuppressed('A+B@C.co', rest as any)).toBe(true);
    expect((rest.mock.calls[0] as any)[0]).toContain('email=eq.a%2Bb%40c.co');
    expect(await isSuppressed('x@y.co', (async () => []) as any)).toBe(false);
  });
  it('fails soft when the table is missing (404)', async () => {
    const rest = vi.fn(async () => { throw err(404); });
    expect(await isSuppressed('a@b.co', rest as any)).toBe(false);
    expect(await suppress('a@b.co', 'complaint', 's', null, rest as any)).toBe(false);
  });
  it('other errors throw, so an outage never reads as "not suppressed"', async () => {
    const rest = vi.fn(async () => { throw err(500); });
    await expect(isSuppressed('a@b.co', rest as any)).rejects.toThrow();
    await expect(suppress('a@b.co', 'bounce', 's', null, rest as any)).rejects.toThrow();
  });
});

// A bounce that arrives after an opt-out or a complaint. The table keys on the email; PostgREST's on_conflict with
// resolution=ignore-duplicates keeps the old row, resolution=merge-duplicates overwrites the columns sent.
function fakeTable() {
  const rows = new Map<string, Record<string, unknown>>();
  const rest = vi.fn(async (path: string, init?: any) => {
    if (init?.method === 'POST') {
      const body = init.body as Record<string, unknown>;
      const old = rows.get(body.email as string);
      if (!old) rows.set(body.email as string, { ...body });
      else if (String(init.prefer).includes('resolution=merge-duplicates')) rows.set(body.email as string, { ...old, ...body });
      else if (!String(init.prefer).includes('resolution=ignore-duplicates')) throw Object.assign(new Error('duplicate key'), { status: 409 });
      return null;
    }
    const email = decodeURIComponent(path.match(/email=eq\.([^&]+)/)![1]);
    const want = path.match(/reason=eq\.([^&]+)/)?.[1];
    const r = rows.get(email);
    return r && (!want || r.reason === want) ? [{ email }] : [];
  });
  return { rows, rest: rest as any };
}

describe('a bounce after an opt-out (MONEY_MAIL_BOUNCE_ONLY / TAKEDOWN_EMAIL)', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it('both switches off: exactly as before, the first reason stays and nothing is overwritten', async () => {
    for (const first of ['unsubscribe', 'complaint'] as const) {
      const t = fakeTable();
      await suppress('jack@example.com', first, 'one-click', 'u1', t.rest, {});
      await suppress('Jack@Example.com', 'bounce', 'resend:email.bounced', undefined, t.rest, {});
      expect(t.rest.mock.calls[1][1].prefer).toBe('resolution=ignore-duplicates,return=minimal');
      expect(t.rows.get('jack@example.com')).toEqual({ email: 'jack@example.com', reason: first, source: 'one-click', user_id: 'u1' });
    }
  });
  it('either switch on: the bounce raises the row to bounce, so isBounced sees it', async () => {
    for (const env of [{ MONEY_MAIL_BOUNCE_ONLY: '1' }, { TAKEDOWN_EMAIL: '1' }]) {
      for (const first of ['unsubscribe', 'complaint'] as const) {
        const t = fakeTable();
        await suppress('jack@example.com', first, 'one-click', 'u1', t.rest, env);
        expect(await isBounced('jack@example.com', t.rest), `${first} ${JSON.stringify(env)}`).toBe(false);
        await suppress('Jack@Example.com', 'bounce', 'resend:email.bounced', undefined, t.rest, env);
        expect(t.rest.mock.calls.filter((c: any) => c[1]?.method === 'POST')[1][1].prefer).toBe('resolution=merge-duplicates,return=minimal');
        expect(await isBounced('jack@example.com', t.rest), `${first} ${JSON.stringify(env)}`).toBe(true);
        expect(await isSuppressed('jack@example.com', t.rest)).toBe(true); // the reminders still stop
        expect(t.rows.get('jack@example.com')).toEqual({ email: 'jack@example.com', reason: 'bounce', source: 'resend:email.bounced', user_id: 'u1' });
      }
    }
  });
  it('switch on: an opt-out or a complaint never overwrites a bounce, and only a bounce asks to overwrite', async () => {
    const env = { MONEY_MAIL_BOUNCE_ONLY: '1', TAKEDOWN_EMAIL: '1' };
    const t = fakeTable();
    await suppress('jack@example.com', 'bounce', 'resend:email.bounced', undefined, t.rest, env);
    await suppress('jack@example.com', 'unsubscribe', 'one-click', 'u1', t.rest, env);
    await suppress('jack@example.com', 'complaint', 'resend:email.complained', undefined, t.rest, env);
    expect(t.rest.mock.calls.map((c: any) => c[1].prefer)).toEqual(['resolution=merge-duplicates,return=minimal', 'resolution=ignore-duplicates,return=minimal', 'resolution=ignore-duplicates,return=minimal']);
    expect(await isBounced('jack@example.com', t.rest)).toBe(true);
  });
  it('end to end through the Resend webhook: "stop" first, then a permanent bounce', async () => {
    const t = fakeTable();
    const viaTable = (e: string, r: any, s: string) => suppress(e, r, s, undefined, t.rest);
    await suppress('jack@example.com', 'unsubscribe', 'page', 'u1', t.rest, {});
    vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', '1');
    const out = await handleResendEvent({ type: 'email.bounced', data: { to: ['Jack <jack@example.com>'], bounce: { type: 'Permanent' } } }, viaTable as any);
    expect(out).toEqual({ handled: true, suppressed: 1 });
    expect(await isBounced('jack@example.com', t.rest)).toBe(true);
    vi.stubEnv('MONEY_MAIL_BOUNCE_ONLY', '');
    const u = fakeTable();
    await suppress('jack@example.com', 'unsubscribe', 'page', 'u1', u.rest, {});
    await handleResendEvent({ type: 'email.bounced', data: { to: ['jack@example.com'], bounce: { type: 'Permanent' } } }, ((e: string, r: any, s: string) => suppress(e, r, s, undefined, u.rest)) as any);
    expect(await isBounced('jack@example.com', u.rest)).toBe(false); // switches off: as before
  });
});
