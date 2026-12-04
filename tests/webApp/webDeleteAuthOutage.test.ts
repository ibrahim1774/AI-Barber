// POST /api/web-app/delete-account and a sign-in outage (fix A7, contract 2b).
// AUTH_OUTAGE_503=1: "the sign-in service could not be asked" answers 503 temporarily-unavailable with nothing done; "this token is not valid" stays 401.
// Switch unset or anything but '1': the route checks the caller exactly as before (the shared getUser of lib/ios/deleteAccount.ts) and never asks callerFrom for a browser.
// The handler, deleteAccount and liveWebDeleteDeps are the REAL code; the sign-in check, the database and Stripe are fakes that log every call.
// (The real sign-in wiring, with fetch stubbed, is covered in tests/account/authOutage.test.ts.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({
  caller: 'ok' as 'ok' | 'invalid' | 'outage' | 'boom', base: 'ok' as 'ok' | 'invalid' | 'throws', kind: 'web',
  log: [] as string[],
}));
const L = (s: string) => w.log.push(s);

vi.mock('../../lib/webApp/webAppServer.js', async (orig) => {
  const real = await orig<typeof import('../../lib/webApp/webAppServer.js')>();
  return {
    ...real,
    webAppCors: () => false, webAppEntitlementsOn: () => true,
    // What the real callerFrom does with AUTH_OUTAGE_503=1: null for a token that is not valid, AuthUnavailableError when the sign-in service could not be asked.
    callerFrom: vi.fn(async (authorization: unknown) => {
      L(`callerFrom ${String(authorization)}`);
      if (w.caller === 'outage') throw new real.AuthUnavailableError('status 500');
      if (w.caller === 'boom') throw new Error('something else');
      return w.caller === 'ok' ? { id: 'u-caller', email: 'a@b.co' } : null;
    }),
    stripeCall: vi.fn(async (path: string, _b: unknown, method = 'POST') => { L(`stripe ${method} ${path.replace(/\?.*/, '')}`); return { data: [] }; }),
    sbRest: vi.fn(async (path: string, init: any = {}) => { L(`db ${init.method || 'GET'} ${path.split('?')[0]} ${/user_id=eq\.([\w-]+)/.exec(path)?.[1] ?? ''}`.trim()); return []; }),
  };
});
vi.mock('../../lib/ios/deleteAccount.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/deleteAccount.js')>()),
  liveDeleteDeps: () => ({
    getUser: async (jwt: string) => { L(`base getUser ${jwt}`); if (w.base === 'throws') throw new Error('auth down'); return w.base === 'ok' ? { id: 'u-base' } : null; },
    closeShop: async (uid: string) => { L(`closeShop ${uid}`); return { ok: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] }; },
    listSites: async () => [], takeDown: async () => {}, purge: async () => {},
    deleteSites: async (uid: string) => { L(`deleteSites ${uid}`); }, deleteUser: async (uid: string) => { L(`deleteUser ${uid}`); },
  }),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({ liveRemoveDeps: () => ({}), liveDeleteAccountRows: async () => {} }));
vi.mock('../../lib/webApp/reliability.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/reliability.js')>()),
  suspendWork: async () => { L('suspendWork'); }, markSiteOffline: async () => {}, resumeAfterFailedDelete: async () => { L('resumeAfterFailedDelete'); }, forgetLiveAddress: async () => {},
}));
vi.mock('../../lib/webApp/userExists.js', () => ({ emailOfUser: async () => 'a@example.com' }));
vi.mock('../../lib/webApp/checkoutSessions.js', () => ({ storedSessionId: async () => null, forgetSession: async () => {} }));
vi.mock('../../lib/account/kind.js', async (orig) => ({ ...(await orig<typeof import('../../lib/account/kind.js')>()), accountKind: async () => w.kind }));

import webDelete from '../../api/web-app/delete-account.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const run = async (world: Partial<typeof w> = {}, headers: Record<string, string> = {}) => {
  Object.assign(w, { caller: 'ok', base: 'ok', kind: 'web', log: [] }, world);
  const r = res();
  await webDelete({ method: 'POST', headers: { authorization: 'Bearer tok', ...headers }, body: {} }, r);
  return { code: r.code as number, body: r.body as any, log: [...w.log] };
};
const DONE = { deleted: true, outcome: { cardPlanCanceled: false, appleSubscriptionActive: false } };
/** Every user id that a database call of this run was filtered by. */
const usersRead = (log: string[]) => [...new Set(log.map((l) => /^db \w+ \w+ (\S+)$/.exec(l)?.[1]).filter(Boolean))];

beforeEach(() => {
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('AUTH_OUTAGE_503=1: the web delete tells an outage from a bad token', () => {
  beforeEach(() => { vi.stubEnv('AUTH_OUTAGE_503', '1'); });

  it('the sign-in service could not be asked: 503 temporarily-unavailable, and nothing at all is done', async () => {
    const r = await run({ caller: 'outage' });
    expect([r.code, r.body]).toStrictEqual([503, { error: 'temporarily-unavailable' }]);
    expect(r.log).toEqual(['callerFrom Bearer tok']);
  });

  it('a token that is not valid: 401 unauthorized as before, nothing done', async () => {
    const r = await run({ caller: 'invalid' });
    expect([r.code, r.body]).toStrictEqual([401, { error: 'unauthorized' }]);
    expect(r.log).toEqual(['callerFrom Bearer tok']);
  });

  it('a valid token: the account that the sign-in service names is deleted, and the answer is the usual one', async () => {
    const r = await run({ caller: 'ok' });
    expect([r.code, r.body]).toStrictEqual([200, DONE]);
    expect(r.log).toContain('closeShop u-caller');
    expect(r.log).toContain('deleteUser u-caller');
    expect(r.log.filter((l) => l.startsWith('base getUser'))).toEqual([]); // one sign-in check, not two
    expect(r.log.filter((l) => l.startsWith('callerFrom'))).toEqual(['callerFrom Bearer tok']);
    expect(r.log.some((l) => l.includes('u-base'))).toBe(false);
    // The Apple state in the answer is the caller's own: both reads ask for that account, once each, and no database call asks for anyone else.
    expect(r.log.filter((l) => /ios_purchases|blocked_purchases/.test(l))).toEqual(['db GET ios_purchases u-caller', 'db GET blocked_purchases u-caller']);
    expect(usersRead(r.log)).toEqual(['u-caller']);
  });

  it('any other failure of the check is not called an outage: 401 as a failed check answers today, nothing done', async () => {
    const r = await run({ caller: 'boom' });
    expect([r.code, r.body]).toStrictEqual([401, { error: 'unauthorized' }]);
    expect(r.log).toEqual(['callerFrom Bearer tok']);
  });

  it('no bearer at all is 401 without asking anyone', async () => {
    Object.assign(w, { caller: 'outage', base: 'ok', log: [] });
    const r = res();
    await webDelete({ method: 'POST', headers: {}, body: {} }, r);
    expect([r.code, r.body]).toStrictEqual([401, { error: 'unauthorized' }]);
    expect(w.log).toEqual([]);
  });

  it('a native caller (X-PB-Build, ACCOUNT_PLAN_V2=1): an outage is 503 as it already was, nothing done; a valid token deletes', async () => {
    vi.stubEnv('ACCOUNT_PLAN_V2', '1');
    let r = await run({ caller: 'outage' }, { 'x-pb-build': '66' });
    expect([r.code, r.body]).toStrictEqual([503, { error: 'temporarily-unavailable' }]);
    expect(r.log).toEqual(['callerFrom Bearer tok']);
    r = await run({ caller: 'ok' }, { 'x-pb-build': '66' });
    expect([r.code, r.body]).toStrictEqual([200, DONE]);
    expect(r.log).toContain('deleteUser u-caller');
  });
});

describe('AUTH_OUTAGE_503 unset (or not exactly 1): the web delete checks the caller exactly as before', () => {
  for (const value of [undefined, '', '0', 'true']) {
    it(`value ${JSON.stringify(value)}: the shared check is used, callerFrom is never asked for a browser, and every failure of the check is 401`, async () => {
      if (value !== undefined) vi.stubEnv('AUTH_OUTAGE_503', value);
      // (callerFrom would say "outage" here: it must not be asked.)
      let r = await run({ caller: 'outage', base: 'ok' });
      expect([r.code, r.body]).toStrictEqual([200, DONE]);
      expect(r.log[0]).toBe('base getUser tok');
      expect(r.log).toContain('deleteUser u-base');
      expect(r.log.filter((l) => l.startsWith('callerFrom'))).toEqual([]);
      // The Apple state in the answer is that same account's.
      expect(r.log.filter((l) => /ios_purchases|blocked_purchases/.test(l))).toEqual(['db GET ios_purchases u-base', 'db GET blocked_purchases u-base']);
      expect(usersRead(r.log)).toEqual(['u-base']);

      r = await run({ caller: 'outage', base: 'invalid' });
      expect([r.code, r.body]).toStrictEqual([401, { error: 'unauthorized' }]);
      expect(r.log).toEqual(['base getUser tok']);

      r = await run({ caller: 'outage', base: 'throws' });
      expect([r.code, r.body]).toStrictEqual([401, { error: 'unauthorized' }]);
      expect(r.log).toEqual(['base getUser tok']);
    });
  }
});
