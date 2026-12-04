import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthUnavailableError, callerFrom } from '../../lib/webApp/webAppServer.js';
import draft from '../../api/web-app/draft.js';
import takeOffline from '../../api/web-app/take-offline.js';
import portal from '../../api/web-app/portal.js';
import checkout from '../../api/web-app/checkout.js';
import me from '../../api/web-app/me.js';
import keptCopy from '../../api/account/kept-copy.js';
import webDelete from '../../api/web-app/delete-account.js';
import iosDelete from '../../api/ios/delete-account.js';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const setup = (authStatus: number | 'network', on: boolean) => {
  for (const [k, v] of Object.entries({ SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'k', WEB_APP_CHECKOUT: '1', WEB_APP_ENTITLEMENTS: '1', WEB_APP_RELIABILITY: '1', STRIPE_WEBAPP_SECRET_KEY: 'sk_test_x', AUTH_OUTAGE_503: on ? '1' : '' })) vi.stubEnv(k, v);
  vi.stubGlobal('fetch', vi.fn(async () => { if (authStatus === 'network') throw new TypeError('fetch failed'); return new Response(authStatus === 200 ? JSON.stringify({ id: 'u1', email: 'a@b.co' }) : '{}', { status: authStatus }); }));
};
const A = 'Bearer tok';
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };

describe('callerFrom', () => {
  it('OFF (default): every non-OK answer is null, exactly as today; a network error throws as today', async () => {
    for (const s of [401, 403, 429, 500, 503]) { setup(s, false); expect(await callerFrom(A), String(s)).toBeNull(); }
    setup('network', false); await expect(callerFrom(A)).rejects.toThrow('fetch failed');
    setup(200, false); expect(await callerFrom(A)).toEqual({ id: 'u1', email: 'a@b.co' });
  });
  it('AUTH_OUTAGE_503=1: 401 and 403 are an invalid token (null); 429, 5xx and network errors are an outage', async () => {
    for (const s of [401, 403]) { setup(s, true); expect(await callerFrom(A), String(s)).toBeNull(); }
    for (const s of [429, 500, 502, 503]) { setup(s, true); await expect(callerFrom(A), String(s)).rejects.toBeInstanceOf(AuthUnavailableError); }
    setup('network', true); await expect(callerFrom(A)).rejects.toBeInstanceOf(AuthUnavailableError);
    setup(200, true); expect(await callerFrom(A)).toEqual({ id: 'u1', email: 'a@b.co' });
  });
  it('no or malformed header is null without any request', async () => {
    setup(500, true);
    expect(await callerFrom(undefined)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('endpoints through an auth outage', () => {
  const calls: [string, (q: any, r: any) => Promise<any>, any][] = [
    ['draft GET', draft, { method: 'GET' }], ['draft PUT', draft, { method: 'PUT', body: {} }], ['take-offline', takeOffline, { method: 'POST' }],
    ['portal', portal, { method: 'POST' }], ['checkout', checkout, { method: 'POST', body: {} }], ['me', me, { method: 'GET' }], ['kept-copy', keptCopy, { method: 'POST', body: {} }],
    ['delete-account', webDelete, { method: 'POST' }], // (fix A7: a browser's delete used to answer 401 in an outage even with the switch on)
  ];
  for (const [name, h, req] of calls) {
    it(`${name}: outage answers 503 temporarily-unavailable with the switch on, 401 for a bad token, and today's answer with the switch off`, async () => {
      setup(500, true);
      let r = res(); await h({ headers: { authorization: A }, ...req }, r);
      expect([r.code, r.body], 'outage').toEqual([503, { error: 'temporarily-unavailable' }]);
      setup('network', true);
      r = res(); await h({ headers: { authorization: A }, ...req }, r);
      expect(r.code, 'network').toBe(503);
      setup(401, true);
      r = res(); await h({ headers: { authorization: A }, ...req }, r);
      expect(r.code, 'invalid token').toBe(401);
      setup(500, false);
      r = res(); await h({ headers: { authorization: A }, ...req }, r);
      expect(r.code, 'switch off, auth 500').toBe(401);
    });
  }
});

// Fix A7 is for the web delete only. The iOS delete route shares deleteAccount and its sign-in check, and must answer exactly as before whatever AUTH_OUTAGE_503 says.
describe('POST /api/ios/delete-account is left alone by AUTH_OUTAGE_503', () => {
  const UNAUTH = [401, { error: 'unauthorized' }];
  const BUSY = [503, { error: 'temporarily-unavailable' }];
  // The single route asks the sign-in service itself before anything else and already answers 503 when it cannot be reached (lib/ios/publishFlow.ts liveUserOf).
  const modes: [string, Record<string, string>, Record<string, string>, Record<string, unknown[]>][] = [
    ['today (no header)', {}, {}, { 500: UNAUTH, 429: UNAUTH, network: UNAUTH, 401: UNAUTH, 403: UNAUTH }],
    ['APP_DELETE_CANCELS_WEB=1', { APP_DELETE_CANCELS_WEB: '1' }, {}, { 500: UNAUTH, 429: UNAUTH, network: UNAUTH, 401: UNAUTH, 403: UNAUTH }],
    ['the single route (ACCOUNT_PLAN_V2=1 and X-PB-Build)', { ACCOUNT_PLAN_V2: '1', APP_DELETE_CANCELS_WEB: '1' }, { 'x-pb-build': '66' }, { 500: BUSY, 429: UNAUTH, network: BUSY, 401: UNAUTH, 403: UNAUTH }],
  ];
  afterEach(() => { vi.restoreAllMocks(); });
  for (const [name, env, headers, want] of modes) {
    it(`${name}: the same answer with the switch on and off, for an outage, a network error and a bad token`, async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      for (const auth of [500, 429, 'network', 401, 403] as const) {
        for (const on of [false, true]) {
          setup(auth, on);
          for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
          const r = res(); await iosDelete({ method: 'POST', headers: { authorization: A, ...headers }, body: {} } as any, r);
          expect([r.code, r.body], `${name}, auth ${auth}, switch ${on ? 'on' : 'off'}`).toEqual(want[String(auth)]);
        }
      }
    });
  }
});
