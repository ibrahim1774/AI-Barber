// H163 (web half): TAKEDOWN_EMAIL (=== '1', default off). When the lapse sweep has really taken a web site offline because the plan
// ended for NON-PAYMENT (Stripe 'unpaid', or 'canceled' with cancellation_details.reason 'payment_failed'), the owner gets one plain
// "your website is offline" letter. A customer's own cancel, a dispute or anything unknown: no letter. Off: nothing is read or sent,
// and the sweep is exactly as before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webOfflineEmail } from '../../lib/webApp/emails.js';
import { endedForNonPayment, onWebTakedown, takedownEmailOn, type WebTakedownMailDeps } from '../../lib/webApp/takedownMail.js';
import { sweepWebApp, TAKEDOWN_MAIL_MS, webTakedownMailStep, type WebSweepDeps } from '../../lib/webApp/lapse.js';
import { TimeoutError } from '../../lib/ios/timeout.js';
import type { WebSiteRow } from '../../lib/webApp/publishFlow.js';

const O = 'https://www.primebarber.org';
const err = (status: number) => Object.assign(new Error(`supabase ${status}`), { status });
beforeEach(() => { vi.stubEnv('WEB_APP_REPLY_TO', ''); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('switch', () => {
  it('is on only for exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', ' 1', 'yes']) expect(takedownEmailOn({ TAKEDOWN_EMAIL: v })).toBe(false);
    expect(takedownEmailOn({ TAKEDOWN_EMAIL: '1' })).toBe(true);
  });
});

describe('endedForNonPayment', () => {
  it('unpaid, or canceled because the payment failed: yes', () => {
    expect(endedForNonPayment({ status: 'unpaid' })).toBe(true);
    expect(endedForNonPayment({ status: 'canceled', cancellation_details: { reason: 'payment_failed' } })).toBe(true);
  });
  it('the customer cancelled, a dispute, a missing reason, still entitled, or no object: no', () => {
    for (const s of [
      { status: 'canceled', cancellation_details: { reason: 'cancellation_requested' } },
      { status: 'canceled', cancellation_details: { reason: 'payment_disputed' } },
      { status: 'canceled', cancellation_details: { reason: null } },
      { status: 'canceled' },
      { status: 'incomplete_expired' },
      { status: 'past_due' }, { status: 'active' }, { status: 'trialing' },
      null, undefined, {},
    ]) expect(endedForNonPayment(s), JSON.stringify(s)).toBe(false);
  });
});

describe('webOfflineEmail (proposed wording, owner to approve)', () => {
  it('golden: named, with the site address', () => {
    const m = webOfflineEmail({ firstName: 'Jack Smith', siteUrl: 'https://joes.vercel.app' }, O);
    expect(m.subject).toBe('Jack, your website is offline');
    expect(m.text).toBe([
      'Your website is offline', '',
      "We couldn't renew your Prime Barber plan, so it has ended and your website is offline. Your website is saved. To bring it back, sign in and choose a plan.", '',
      'Site: joes.vercel.app', '',
      `Sign in to Prime Barber: ${O}/app/sign-in`, '',
      'You are getting this because you have a Prime Barber plan. Questions? Reply to this email.',
    ].join('\n'));
    expect(m.replyTo).toBe('support@davoxa.com');
  });
  it('unpaid (the subscription still exists, so a new checkout is refused): the way back is Settings, then Manage subscription', () => {
    const m = webOfflineEmail({ firstName: 'Jack', siteUrl: null, unpaid: true }, O);
    expect(m.subject).toBe('Jack, your website is offline');
    expect(m.text).toBe([
      'Your website is offline', '',
      "We couldn't renew your Prime Barber plan, so your website is offline. Your website is saved. To bring it back, sign in, open Settings, then Manage subscription to check your details.", '',
      `Sign in to Prime Barber: ${O}/app/sign-in`, '',
      'You are getting this because you have a Prime Barber plan. Questions? Reply to this email.',
    ].join('\n'));
    expect(m.text).not.toContain('choose a plan');
  });
  it('no name, no site: plain subject, no site row', () => {
    const m = webOfflineEmail({ firstName: null, siteUrl: null }, O);
    expect(m.subject).toBe('Your website is offline');
    expect(m.text).not.toContain('Site:');
  });
  it('content rules: one link (our sign-in page), no price, no other company, no em dash, html mirrors the text', () => {
    for (const m of [webOfflineEmail({ firstName: 'Jack', siteUrl: 'https://joes.vercel.app' }, O), webOfflineEmail({ siteUrl: 'https://x.app/<b>"' }, O)]) {
      expect(m.html.match(/href="/g)).toHaveLength(1);
      expect(m.html).toContain(`href="${O}/app/sign-in"`);
      const all = `${m.subject}\n${m.html.replace(/style="[^"]*"/g, '')}\n${m.text}`; // the font list names -apple-system
      expect(all).not.toMatch(/\$|price|per month|per year|stripe|apple|google|[–—]/i);
      expect(m.html).not.toContain('<b>');
      expect(m.html).toContain("We couldn't renew your Prime Barber plan");
    }
  });
});

function mailDeps(o: { sub?: any; email?: string | null; list?: Record<string, string>; sendFails?: boolean; env?: Record<string, string | undefined> } = {}) {
  const sent: { to: string; subject: string; text: string; key: string }[] = [];
  const list = o.list ?? {};
  const d: WebTakedownMailDeps = {
    env: { TAKEDOWN_EMAIL: '1', ...(o.env ?? {}) },
    subscription: vi.fn(async () => (o.sub === undefined ? { status: 'unpaid', customer: 'cus_1' } : o.sub)),
    contact: vi.fn(async () => ({ email: o.email === undefined ? 'jack@example.com' : o.email, firstName: 'Jack' })),
    isBounced: vi.fn(async (e: string) => list[e] === 'bounce'),
    siteUrl: vi.fn(async (slug: string) => `https://${slug}.vercel.app`),
    send: vi.fn(async (to, mail, key) => { if (o.sendFails) throw new Error('resend 500'); sent.push({ to, subject: mail.subject, text: mail.text, key }); return 'rid'; }),
  };
  return { d, sent };
}
const site = { slug: 'joes', stripe_subscription_id: 'sub_1', user_id: 'u1' };

describe('onWebTakedown', () => {
  it('off: nothing is read or sent', async () => {
    const { d, sent } = mailDeps({ env: { TAKEDOWN_EMAIL: '' } });
    expect(await onWebTakedown(d, site)).toBe('off');
    expect(d.subscription).not.toHaveBeenCalled(); expect(d.contact).not.toHaveBeenCalled(); expect(sent).toEqual([]);
  });
  it('non-payment: one letter to the account address, with an idempotency key per site and subscription', async () => {
    const { d, sent } = mailDeps();
    expect(await onWebTakedown(d, site)).toBe('sent');
    expect(sent).toEqual([{ to: 'jack@example.com', subject: 'Jack, your website is offline', text: expect.stringContaining('Site: joes.vercel.app'), key: 'web-app:offline:joes:sub_1' }]);
    expect(sent[0].text).toContain('Manage subscription'); // 'unpaid': checkout would answer already_subscribed
    expect(d.contact).toHaveBeenCalledWith('u1', 'cus_1');
    const c = mailDeps({ sub: { status: 'canceled', cancellation_details: { reason: 'payment_failed' }, customer: { id: 'cus_2' } } });
    expect(await onWebTakedown(c.d, site)).toBe('sent');
    expect(c.sent[0].text).toContain('sign in and choose a plan');
    expect(c.d.contact).toHaveBeenCalledWith('u1', 'cus_2');
  });
  it('a plan the customer cancelled (or any other ending) gets no letter, and no address is read', async () => {
    const { d, sent } = mailDeps({ sub: { status: 'canceled', cancellation_details: { reason: 'cancellation_requested' }, customer: 'cus_1' } });
    expect(await onWebTakedown(d, site)).toBe('not_non_payment');
    expect(sent).toEqual([]); expect(d.contact).not.toHaveBeenCalled();
  });
  it('no address: no letter', async () => {
    const { d, sent } = mailDeps({ email: null });
    expect(await onWebTakedown(d, site)).toBe('no_email');
    expect(sent).toEqual([]);
  });
  it('the opt-out list: only a bounce stops it, whatever MONEY_MAIL_BOUNCE_ONLY says (an opt-out or complaint is about the reminders)', async () => {
    for (const [reason, bounceOnly, want] of [['unsubscribe', '', 'sent'], ['complaint', '', 'sent'], ['bounce', '', 'suppressed'], ['unsubscribe', '1', 'sent'], ['complaint', '1', 'sent'], ['bounce', '1', 'suppressed']] as const) {
      const { d, sent } = mailDeps({ list: { 'jack@example.com': reason }, env: { MONEY_MAIL_BOUNCE_ONLY: bounceOnly } });
      expect(await onWebTakedown(d, site), `${reason} ${bounceOnly}`).toBe(want);
      expect(sent, `${reason} ${bounceOnly}`).toHaveLength(want === 'sent' ? 1 : 0);
      expect(d.isBounced).toHaveBeenCalledWith('jack@example.com');
    }
  });
  it('never throws: a Stripe, address, list or send failure is "error" and nothing else happens', async () => {
    const a = mailDeps(); (a.d.subscription as any).mockRejectedValueOnce(new Error('stripe 500'));
    expect(await onWebTakedown(a.d, site)).toBe('error');
    const b = mailDeps(); (b.d.isBounced as any).mockRejectedValueOnce(err(500));
    expect(await onWebTakedown(b.d, site)).toBe('error'); expect(b.sent).toEqual([]);
    const c = mailDeps({ sendFails: true });
    expect(await onWebTakedown(c.d, site)).toBe('error');
  });
  it('a free row (no Stripe subscription) is never read', async () => {
    const { d } = mailDeps();
    expect(await onWebTakedown(d, { ...site, stripe_subscription_id: 'free:u1' })).toBe('not_non_payment');
    expect(d.subscription).not.toHaveBeenCalled();
  });
});

// ---------- the sweep calls it only after a confirmed takedown ----------
const row = (over: Partial<WebSiteRow> = {}): WebSiteRow => ({
  slug: 's1', stripe_subscription_id: 'sub_1', user_id: 'u1', environment: 'live',
  published_at: '2026-10-01T00:00:00Z', taken_down_at: null, removed_at: null, ...over,
});
function sweepDeps(o: { status?: string; deployErr?: any; entitled?: boolean } = {}, mail?: WebSweepDeps['takenDownMail']) {
  const deps: WebSweepDeps = {
    takedownCandidates: vi.fn(async () => [row()]),
    restoreCandidates: vi.fn(async () => []),
    iosOwnsSlug: vi.fn(async () => false),
    hasEntitledRow: vi.fn(async () => !!o.entitled),
    subscriptionStatus: vi.fn(async () => o.status ?? 'canceled'),
    customerHasActive: vi.fn(async () => false),
    stampChecked: vi.fn(async () => {}),
    markTakenDown: vi.fn(async () => {}),
    clearTakenDown: vi.fn(async () => {}),
    deployOffline: vi.fn(async () => { if (o.deployErr) throw o.deployErr; }),
    publish: vi.fn(async (slug) => ({ ok: true, siteId: slug })),
    now: () => 0,
    ...(mail ? { takenDownMail: mail } : {}),
  };
  return deps;
}

describe('sweepWebApp and the takedown letter', () => {
  it('called once, after the offline deploy landed; the summary is the same as without it', async () => {
    const mail = vi.fn(async () => 'sent');
    const withMail = sweepDeps({}, mail);
    const without = sweepDeps({});
    const a = await sweepWebApp(withMail); const b = await sweepWebApp(without);
    expect(a).toEqual(b);
    expect(a.takenDown).toEqual(['s1']);
    expect(mail).toHaveBeenCalledTimes(1);
    expect(mail).toHaveBeenCalledWith(expect.objectContaining({ slug: 's1', stripe_subscription_id: 'sub_1' }));
    expect((withMail.deployOffline as any).mock.invocationCallOrder[0]).toBeLessThan(mail.mock.invocationCallOrder[0]);
  });
  it('not called when the site stays up, the deploy failed, or its outcome is unknown', async () => {
    for (const o of [{ status: 'active' }, { entitled: true }, { deployErr: new Error('vercel 500') }, { deployErr: Object.assign(new Error('timeout'), { indefinite: true }) }]) {
      const mail = vi.fn(async () => 'sent');
      await sweepWebApp(sweepDeps(o, mail));
      expect(mail, JSON.stringify(o)).not.toHaveBeenCalled();
    }
  });
  it('a letter that throws never changes the takedown', async () => {
    const throws = vi.fn(async () => { throw new Error('boom'); });
    expect((await sweepWebApp(sweepDeps({}, throws))).takenDown).toEqual(['s1']);
    const syncThrow = vi.fn((() => { throw new Error('sync boom'); }) as any);
    const d = sweepDeps({}, syncThrow);
    const out = await sweepWebApp(d);
    expect(out.takenDown).toEqual(['s1']);
    expect(out.takedownFailed).toEqual([]);
    expect(d.clearTakenDown).not.toHaveBeenCalled();
  });
});

describe('webTakedownMailStep: the live mail step is cut off after TAKEDOWN_MAIL_MS', () => {
  it('a letter that never settles rejects at 15 s, not before', async () => {
    vi.useFakeTimers();
    try {
      expect(TAKEDOWN_MAIL_MS).toBe(15_000);
      const hangs = vi.fn(() => new Promise<never>(() => {}));
      let settled: unknown = 'pending';
      webTakedownMailStep(hangs)(row()).then((v) => { settled = v; }, (e) => { settled = e; });
      await vi.advanceTimersByTimeAsync(TAKEDOWN_MAIL_MS - 1);
      expect(settled).toBe('pending');
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBeInstanceOf(TimeoutError);
      expect(hangs).toHaveBeenCalledWith(expect.objectContaining({ slug: 's1' }));
    } finally { vi.useRealTimers(); }
  });
  it('a letter that answers in time: its answer; a synchronous throw: a rejection, not a throw', async () => {
    expect(await webTakedownMailStep(async () => 'sent', 50)(row())).toBe('sent');
    const step = webTakedownMailStep((() => { throw new Error('sync boom'); }) as any, 50);
    let p: Promise<unknown> | undefined;
    expect(() => { p = step(row()); }).not.toThrow();
    await expect(p).rejects.toThrow('sync boom');
  });
  it('in the sweep: a hanging letter holds a row for at most TAKEDOWN_MAIL_MS, and the next row is still taken down', async () => {
    vi.useFakeTimers();
    try {
      const hangs = vi.fn(() => new Promise<never>(() => {}));
      const d = sweepDeps({}, webTakedownMailStep(hangs));
      (d.takedownCandidates as any).mockResolvedValue([row({ slug: 's1' }), row({ slug: 's2', stripe_subscription_id: 'sub_2' })]);
      let out: any = 'pending';
      sweepWebApp(d).then((v) => { out = v; });
      await vi.advanceTimersByTimeAsync(TAKEDOWN_MAIL_MS);
      expect(out).toBe('pending'); // the first row's letter has just been cut off; the second row's letter is waiting
      await vi.advanceTimersByTimeAsync(TAKEDOWN_MAIL_MS);
      expect(out.takenDown).toEqual(['s1', 's2']);
      expect(out.takedownFailed).toEqual([]);
      expect(hangs).toHaveBeenCalledTimes(2);
      expect(d.clearTakenDown).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
});

describe('live wiring: the sweep gets a mail step only with TAKEDOWN_EMAIL=1', () => {
  it('liveWebSweepDeps', async () => {
    vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
    const { liveWebSweepDeps } = await import('../../lib/webApp/lapse.js');
    for (const v of [undefined, '', '0', 'true']) {
      if (v === undefined) vi.stubEnv('TAKEDOWN_EMAIL', undefined as any); else vi.stubEnv('TAKEDOWN_EMAIL', v);
      expect('takenDownMail' in (await liveWebSweepDeps()), String(v)).toBe(false);
    }
    vi.stubEnv('TAKEDOWN_EMAIL', '1');
    expect(typeof (await liveWebSweepDeps()).takenDownMail).toBe('function');
  });
});
