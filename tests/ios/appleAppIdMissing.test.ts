// H176: defaultVerifier with APPLE_APP_ID missing or not a positive number. The Apple library's API client is faked (no network):
// Production is never asked, a purchase Sandbox does not know answers apple-unavailable (503) instead of not-found (404), and the
// missing setting is logged once per server instance. With APPLE_APP_ID set (production today) nothing changes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apple = vi.hoisted(() => ({ envs: [] as string[], calls: [] as string[] }));
vi.mock('@apple/app-store-server-library', async (orig) => {
  const real = await orig<any>();
  class FakeClient {
    constructor(_k: string, _id: string, _iss: string, _b: string, private env: string) { apple.envs.push(env); }
    async getTransactionInfo(id: string) { apple.calls.push(`${this.env}:${id}`); throw new real.APIException(404); }
    async getAllSubscriptionStatuses() { throw new real.APIException(404); }
  }
  return { ...real, AppStoreServerAPIClient: FakeClient };
});

let err: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.resetModules(); apple.envs.length = 0; apple.calls.length = 0;
  vi.stubEnv('APPLE_IAP_KEY_ID', 'KEY'); vi.stubEnv('APPLE_IAP_ISSUER_ID', 'ISS'); vi.stubEnv('APPLE_IAP_PRIVATE_KEY', 'PK'); vi.stubEnv('APPLE_BUNDLE_ID', 'com.ibrahim1774.aibarber');
  err = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); err.mockRestore(); });

const code = async (p: Promise<unknown>) => { try { await p; } catch (e: any) { return e?.code; } return null; };
const appIdLogs = () => err.mock.calls.filter((c) => String(c[0]).includes('APPLE_APP_ID')).length;

describe('defaultVerifier and APPLE_APP_ID', () => {
  it.each([['unset', undefined], ['empty', ''], ['zero', '0'], ['negative', '-5'], ['not a number', 'abc']])('%s: Sandbox only, unknown id is apple-unavailable, logged once', async (_l, v) => {
    if (v !== undefined) vi.stubEnv('APPLE_APP_ID', v); else vi.stubEnv('APPLE_APP_ID', undefined as unknown as string);
    const { defaultVerifier } = await import('../../lib/ios/appleVerify.js');
    const verify = defaultVerifier();
    expect(await code(verify('2000000000000001'))).toBe('apple-unavailable');
    expect(apple.calls).toEqual(['Sandbox:2000000000000001']);
    defaultVerifier(); defaultVerifier({ includeAccount: true });
    expect(appIdLogs()).toBe(1);
  });
  it('set to a positive number: Production then Sandbox are asked, an unknown id is not-found (404) as before, nothing logged', async () => {
    vi.stubEnv('APPLE_APP_ID', '6740000000');
    const { defaultVerifier } = await import('../../lib/ios/appleVerify.js');
    expect(await code(defaultVerifier()('2000000000000001'))).toBe('not-found');
    expect(apple.calls).toEqual(['Production:2000000000000001', 'Sandbox:2000000000000001']);
    expect(appIdLogs()).toBe(0);
  });
  it('lazyDefaultVerifier (the routes) gets the same answer', async () => {
    vi.stubEnv('APPLE_APP_ID', '');
    const { lazyDefaultVerifier } = await import('../../lib/ios/appleVerify.js');
    expect(await code(lazyDefaultVerifier()('2000000000000001'))).toBe('apple-unavailable');
  });
});
