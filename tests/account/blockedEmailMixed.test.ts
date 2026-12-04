// H131: a guard refusal with reason `mixed` (an account that holds a web and an Apple address) was alerted to the owner but never emailed, so a
// web payer on an old iPhone build (which shows "This account already runs a live website. Use a different account") got no cancel advice at all.
// With BLOCKED_EMAIL_MIXED=1 a `mixed` refusal gets the same once-only letter as `web-account` (the existing web-account letter, no new wording),
// under the same rules: ONE_SITE_GUARD=1 (email: true), a Production purchase, not suppressed. Off: alert only, as before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportBlocked, resetFallbackAlerts, type BlockedDeps, type BlockedInfo, type Stamp } from '../../lib/account/blocked.js';
import { blockedPurchaseEmail } from '../../lib/account/blockedEmails.js';

const UID = '11111111-1111-4111-8111-111111111111';
const info = (over: Partial<BlockedInfo> = {}): BlockedInfo => ({ otid: '2000000123', uid: UID, reason: 'mixed', slug: 'cuts', environment: 'Production', email: true, where: 'ios/publish', ...over });

function fakeDeps() {
  const rows = new Map<string, { alerted_at: string | null; emailed_at: string | null }>();
  const sent: { to: string; subject: string; text: string; key: string; tag?: string }[] = [];
  const alerts: string[] = [];
  const k = (otid: string, uid: string) => `${otid}|${uid}`;
  const deps: BlockedDeps = {
    now: () => Date.now(),
    async record(otid, uid) { if (rows.has(k(otid, uid))) return false; rows.set(k(otid, uid), { alerted_at: null, emailed_at: null }); return true; },
    async claim(field: Stamp, otid, uid, stamp) { const r = rows.get(k(otid, uid))!; if (r[field]) return false; r[field] = stamp; return true; },
    async release(field: Stamp, otid, uid, stamp) { const r = rows.get(k(otid, uid))!; if (r[field] === stamp) r[field] = null; },
    adminUser: async () => ({ email: 'barber@gmail.com', name: 'Sam', emailConfirmedAt: null, createdAt: null, lastSignInAt: null }),
    isSuppressed: async () => false,
    send: async (to, mail, key) => { sent.push({ to, subject: mail.subject, text: mail.text, key, tag: mail.tags?.[0]?.value }); return 'id1'; },
    alert: async (subject) => { alerts.push(subject); },
  };
  return { deps, sent, alerts };
}

beforeEach(() => resetFallbackAlerts());
afterEach(() => vi.unstubAllEnvs());

describe('H131: the letter for a mixed refusal (BLOCKED_EMAIL_MIXED)', () => {
  it('off (today): a mixed refusal is alerted, never emailed', async () => {
    const f = fakeDeps();
    await reportBlocked(info(), f.deps);
    expect(f.alerts).toHaveLength(1);
    expect(f.sent).toHaveLength(0);
  });

  it('any value but "1" is off', async () => {
    vi.stubEnv('BLOCKED_EMAIL_MIXED', 'true');
    const f = fakeDeps();
    await reportBlocked(info(), f.deps);
    expect(f.sent).toHaveLength(0);
  });

  it('on: a mixed refusal at ONE_SITE_GUARD=1 on a Production purchase gets the web-account letter once', async () => {
    vi.stubEnv('BLOCKED_EMAIL_MIXED', '1');
    const f = fakeDeps();
    await reportBlocked(info(), f.deps);
    await reportBlocked(info(), f.deps);
    expect(f.sent).toHaveLength(1);
    const want = blockedPurchaseEmail('web-account', 'barber@gmail.com', true);
    expect(f.sent[0]).toMatchObject({ to: 'barber@gmail.com', subject: want.subject, text: want.text, key: `one-site:blocked:2000000123:${UID}`, tag: 'blocked_purchase_web_account' });
    expect(f.sent[0].text).toContain('cancel the new subscription on your iPhone');
  });

  it('on: planLive false gives the "web plan has ended" letter, as for web-account', async () => {
    vi.stubEnv('BLOCKED_EMAIL_MIXED', '1');
    const f = fakeDeps();
    await reportBlocked(info({ planLive: false }), f.deps);
    expect(f.sent[0].text).toBe(blockedPurchaseEmail('mixed', 'barber@gmail.com', false).text);
  });

  it('on: never for alert mode (email: false), a Sandbox purchase, or a record with no purchase (environment null)', async () => {
    vi.stubEnv('BLOCKED_EMAIL_MIXED', '1');
    for (const over of [{ email: false }, { environment: 'Sandbox' as const }, { environment: null, email: false, otid: 'web-publish:cuts' }]) {
      const f = fakeDeps();
      await reportBlocked(info(over), f.deps);
      expect(f.alerts).toHaveLength(1);
      expect(f.sent).toHaveLength(0);
    }
  });

  it('on: web-account and other-apple-id letters are unchanged', async () => {
    vi.stubEnv('BLOCKED_EMAIL_MIXED', '1');
    for (const reason of ['web-account', 'other-apple-id'] as const) {
      const f = fakeDeps();
      await reportBlocked(info({ reason }), f.deps);
      expect(f.sent).toHaveLength(1);
      expect(f.sent[0].text).toBe(blockedPurchaseEmail(reason, 'barber@gmail.com', true).text);
    }
  });
});
