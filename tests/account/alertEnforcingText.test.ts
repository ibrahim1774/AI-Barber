// H16: the owner alert for a refusal made while the guard is enforcing must not say "alert mode, the purchase was tied as before".
// BlockedInfo.enforcing (absent: read from `email`, exactly as before) and BlockedInfo.outcome (absent: the default line) decide the text.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportBlocked, resetFallbackAlerts, type BlockedDeps, type BlockedInfo, type Stamp } from '../../lib/account/blocked.js';
import { checkTie, type TieDeps } from '../../lib/account/mayTake.js';

const UID = '11111111-1111-4111-8111-111111111111';
const info = (over: Partial<BlockedInfo> = {}): BlockedInfo => ({ otid: '2000000123', uid: UID, reason: 'web-account', slug: 'cuts', environment: 'Production', email: true, where: 'ios/publish', ...over });

function fakeDeps(o: { missing?: boolean } = {}) {
  const rows = new Map<string, { alerted_at: string | null; emailed_at: string | null }>();
  const alerts: { subject: string; lines: string[] }[] = [];
  const sent: string[] = [];
  const k = (otid: string, uid: string) => `${otid}|${uid}`;
  const deps: BlockedDeps = {
    now: () => Date.now(),
    async record(otid, uid) { if (o.missing) throw Object.assign(new Error('404'), { status: 404 }); if (rows.has(k(otid, uid))) return false; rows.set(k(otid, uid), { alerted_at: null, emailed_at: null }); return true; },
    async claim(field: Stamp, otid, uid, stamp) { const r = rows.get(k(otid, uid))!; if (r[field]) return false; r[field] = stamp; return true; },
    async release(field: Stamp, otid, uid, stamp) { const r = rows.get(k(otid, uid))!; if (r[field] === stamp) r[field] = null; },
    adminUser: async () => ({ email: 'barber@gmail.com', name: 'Sam', emailConfirmedAt: null, createdAt: null, lastSignInAt: null }),
    isSuppressed: async () => false,
    send: async (to) => { sent.push(to); return 'id1'; },
    alert: async (subject, lines) => { alerts.push({ subject, lines }); },
  };
  return { deps, alerts, sent };
}

const text = (a: { subject: string; lines: string[] }) => `${a.subject}\n${a.lines.join('\n')}`;

describe('H16: owner alert wording follows the guard mode, not the email flag', () => {
  beforeEach(() => resetFallbackAlerts());

  it('enforcing with no barber email (a refused Move): says the purchase was not tied, never "alert mode"', async () => {
    const f = fakeDeps();
    await reportBlocked(info({ email: false, enforcing: true, where: 'ios/transfer move' }), f.deps);
    expect(f.alerts).toHaveLength(1);
    const t = text(f.alerts[0]);
    expect(t).not.toMatch(/alert mode/);
    expect(t).not.toMatch(/tied as before/);
    expect(t).toContain('enforcing: yes, the purchase was not tied');
    expect(f.sent).toHaveLength(0); // still no barber email
  });

  it('a caller outcome replaces the default line (a publish refusal where the purchase is already the account\'s)', async () => {
    const f = fakeDeps();
    await reportBlocked(info({ email: false, enforcing: true, outcome: 'yes, the publish was refused', where: 'ios/publish address' }), f.deps);
    const t = text(f.alerts[0]);
    expect(t).toContain('enforcing: yes, the publish was refused');
    expect(t).not.toMatch(/alert mode|not tied|tied as before/);
  });

  it('enforcing false is alert mode, as before', async () => {
    const f = fakeDeps();
    await reportBlocked(info({ email: false, enforcing: false }), f.deps);
    const t = text(f.alerts[0]);
    expect(f.alerts[0].subject).toBe('Prime Barber: one-site guard would refuse an Apple purchase (alert mode)');
    expect(t).toContain('enforcing: no (alert mode), the purchase was tied as before');
  });

  it('enforcing absent: today\'s text exactly (read from email)', async () => {
    const a = fakeDeps();
    await reportBlocked(info({ email: true }), a.deps);
    expect(a.alerts[0].subject).toBe('Prime Barber: Apple purchase not tied to a web account');
    expect(text(a.alerts[0])).toContain('enforcing: yes, the purchase was not tied');
    const b = fakeDeps();
    await reportBlocked(info({ email: false }), b.deps);
    expect(b.alerts[0].subject).toBe('Prime Barber: one-site guard would refuse an Apple purchase (alert mode)');
    expect(text(b.alerts[0])).toContain('enforcing: no (alert mode), the purchase was tied as before');
  });

  it('the no-ledger fallback alert follows the same flag', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = fakeDeps({ missing: true });
    await reportBlocked(info({ email: false, enforcing: true, where: 'ios/transfer link' }), f.deps);
    expect(text(f.alerts[0])).toContain('enforcing: yes');
    expect(text(f.alerts[0])).not.toMatch(/alert mode/);
  });

  it('checkTie passes enforcing at ONE_SITE_GUARD=1 (Move and publish alike) and false at alert', async () => {
    const report = vi.fn(async (_i: BlockedInfo) => {});
    const refuse: TieDeps['mayTake'] = async () => ({ may: false, reason: 'web-account', kind: 'web', slug: 'x', environment: 'Production' });
    await checkTie(UID, 'NEW', 'ios/transfer move', { mode: () => 'enforce', mayTake: refuse, report });
    await checkTie(UID, 'NEW', 'ios/publish', { mode: () => 'enforce', mayTake: refuse, report });
    await checkTie(UID, 'NEW', 'ios/transfer move', { mode: () => 'alert', mayTake: refuse, report });
    // Effective flag (absent = read from email, as reportBlocked does); passed only where it differs from email.
    expect(report.mock.calls.map((c) => [c[0].email, c[0].enforcing ?? c[0].email])).toEqual([[false, true], [true, true], [false, false]]);
    expect(report.mock.calls.map((c) => 'enforcing' in c[0])).toEqual([true, false, false]);
  });
});
