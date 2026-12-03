// H64: an unused one-tap reminder link (valid 7 days) must not sign straight in to an account that has since become Free
// or has a live web site. NUDGE_LINK_FREE_LIVE=1: a row stopped as 'free' gets plain sign-in, and Free or a live web site
// (draft deployed_url, or a published web site of this mode that is not removed or taken down) is checked at click time.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const isFree = vi.hoisted(() => vi.fn(async (_u: string) => false));
vi.mock('../../lib/webApp/priceGroup.js', async (orig) => ({ ...(await orig<any>()), isFree }));

import { performContinue, liveContinueDeps, SIGN_IN_PATH, type ContinueDeps, type ContinueRow } from '../../lib/webApp/nudgeContinue.js';
import { signContinueToken } from '../../lib/webApp/nudgeToken.js';

const S = 'continue-secret';
const U = 'user-1';
const NOW = 1_800_000_000_000;
const tok = (step: 1 | 2 | 3 = 1) => signContinueToken(U, step, 'test', NOW, S);

function deps(o: { row?: Partial<ContinueRow>; paid?: boolean; freeOrLive?: boolean | Error | 'absent' } = {}) {
  const calls: string[] = [];
  const row: ContinueRow = { step1_sent_at: '2026-11-10T00:00:00Z', step2_sent_at: null, step3_sent_at: null, links_used: null, ...o.row };
  const d: ContinueDeps = {
    mode: 'test', secret: S, now: () => NOW + 1000,
    row: async () => { calls.push('row'); return row; },
    email: async () => { calls.push('email'); return 'jake@gmail.com'; },
    isPaid: async () => { calls.push('paid'); return !!o.paid; },
    isNotWeb: async () => { calls.push('notweb'); return false; },
    markPaid: async () => { calls.push('markPaid'); },
    stampLinkUsed: async () => { calls.push('stamp'); },
    generateLink: async () => { calls.push('generate'); return 'HASH'; },
    consume: async () => { calls.push('consume'); return { refreshToken: 'RT', userId: U }; },
    ...(o.freeOrLive === 'absent' ? {} : {
      isFreeOrLive: async () => { calls.push('freeOrLive'); if (o.freeOrLive instanceof Error) throw o.freeOrLive; return !!o.freeOrLive; },
    }),
  };
  return { d, calls };
}

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); isFree.mockReset(); isFree.mockResolvedValue(false); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('H64 performContinue with the click-time Free / live check', () => {
  it('Free or live at click time: plain sign-in, no session minted, the link is not stamped as used', async () => {
    const { d, calls } = deps({ freeOrLive: true });
    expect(await performContinue(tok(), d)).toEqual({ kind: 'redirect', location: SIGN_IN_PATH, cookies: [] });
    expect(calls).toEqual(['row', 'email', 'notweb', 'paid', 'freeOrLive']);
  });
  it('a row the sweep stopped as free: plain sign-in before any lookup', async () => {
    const { d, calls } = deps({ row: { stopped_at: 'x', stop_reason: 'free' }, freeOrLive: false });
    expect(await performContinue(tok(), d)).toEqual({ kind: 'redirect', location: SIGN_IN_PATH, cookies: [] });
    expect(calls).toEqual(['row']);
  });
  it('the check fails: the "unavailable" page, never a sign-in', async () => {
    const { d, calls } = deps({ freeOrLive: new Error('db 500') });
    expect(await performContinue(tok(), d)).toEqual({ kind: 'page', state: 'unavailable' });
    expect(calls).not.toContain('generate');
  });
  it('neither Free nor live: signs in exactly as before (the check sits after the paid check)', async () => {
    const { d, calls } = deps({ freeOrLive: false });
    const out: any = await performContinue(tok(), d);
    expect(out.kind).toBe('redirect'); expect(out.location).toBe('/app/?from=nudge1'); expect(out.cookies).toHaveLength(2);
    expect(calls).toEqual(['row', 'email', 'notweb', 'paid', 'freeOrLive', 'generate', 'consume', 'stamp']);
  });
  it('a paid account is still marked paid and sent to sign-in without the new check', async () => {
    const { d, calls } = deps({ paid: true, freeOrLive: true });
    expect(await performContinue(tok(), d)).toEqual({ kind: 'redirect', location: SIGN_IN_PATH, cookies: [] });
    expect(calls).toEqual(['row', 'email', 'notweb', 'paid', 'markPaid']);
  });
  it('dep absent (switch off): a free-stopped row and a Free account still sign in, as before', async () => {
    const a = deps({ row: { stopped_at: 'x', stop_reason: 'free' }, freeOrLive: 'absent' });
    expect(((await performContinue(tok(), a.d)) as any).location).toBe('/app/?from=nudge1');
    expect(a.calls).toEqual(['row', 'email', 'notweb', 'paid', 'generate', 'consume', 'stamp']);
  });
});

describe('H64 live wiring (NUDGE_LINK_FREE_LIVE)', () => {
  const rest = (o: { deployed?: boolean; published?: boolean } = {}) => vi.fn(async (p: string) => {
    if (p.startsWith('web_app_drafts')) return [{ updated_at: 'x', deployed_url: o.deployed ? 'https://a.primebarber.org' : null, shop: 'A' }];
    if (p.startsWith('web_app_sites')) return o.published ? [{ slug: 'a' }] : [];
    return [];
  });
  it('switch off (unset or not "1"): no isFreeOrLive dep at all', () => {
    for (const v of ['', '0', 'true']) {
      vi.stubEnv('NUDGE_LINK_FREE_LIVE', v);
      expect('isFreeOrLive' in liveContinueDeps('test', S, rest() as any)).toBe(false);
    }
  });
  it('switch on: Free, a deployed draft, or a published web site of this mode each count; none of them does not', async () => {
    vi.stubEnv('NUDGE_LINK_FREE_LIVE', '1');
    isFree.mockResolvedValueOnce(true);
    expect(await liveContinueDeps('test', S, rest() as any).isFreeOrLive!(U)).toBe(true);
    expect(await liveContinueDeps('test', S, rest({ deployed: true }) as any).isFreeOrLive!(U)).toBe(true);
    const r = rest({ published: true });
    expect(await liveContinueDeps('test', S, r as any).isFreeOrLive!(U)).toBe(true);
    expect(r.mock.calls.map((c: any[]) => String(c[0])).find((p) => p.startsWith('web_app_sites'))).toBe(
      `web_app_sites?user_id=eq.${U}&environment=eq.test&published_at=not.is.null&removed_at=is.null&taken_down_at=is.null&select=slug&limit=1`);
    expect(await liveContinueDeps('test', S, rest() as any).isFreeOrLive!(U)).toBe(false);
  });
  it('switch on: a Free lookup error throws (the caller shows "unavailable")', async () => {
    vi.stubEnv('NUDGE_LINK_FREE_LIVE', '1');
    isFree.mockRejectedValueOnce(Object.assign(new Error('db'), { status: 500 }));
    await expect(liveContinueDeps('test', S, rest() as any).isFreeOrLive!(U)).rejects.toThrow('db');
  });
});
