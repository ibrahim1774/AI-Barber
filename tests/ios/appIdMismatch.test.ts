// H101: with APPLE_APP_ID set to a wrong number (or APPLE_BUNDLE_ID wrong), purchases keep working (transactions are checked against the
// bundle id and environment only) but every Production App Store notification is answered 400 bad-signature and never recorded, and the
// only log line printed an empty VerificationException. The setting mismatch is now named in one ALERT line. The answer is unchanged.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Environment, SignedDataVerifier, VerificationException, VerificationStatus } from '@apple/app-store-server-library';

const verifiers = vi.hoisted(() => ({ errs: {} as Record<string, unknown> }));
vi.mock('../../lib/ios/appleVerify.js', async (orig) => ({
  ...(await orig<object>()),
  signedDataVerifierFor: (env: string) => ({ verifyAndDecodeNotification: async () => { throw verifiers.errs[env]; } }),
}));

import { appIdMismatchAlert, handleAppleNotification, liveNotificationDeps } from '../../lib/ios/notifications.js';

const BUNDLE = 'com.ibrahim1774.aibarber';
const vx = (s: VerificationStatus) => new VerificationException(s);
/** A JWS-shaped string whose payload (unverified) names an app id and bundle id. */
const jws = (data: object) => `h.${Buffer.from(JSON.stringify({ notificationType: 'DID_RENEW', data })).toString('base64url')}.s`;
const PAYLOAD = jws({ appAppleId: 6700000001, bundleId: BUNDLE, environment: 'Production' });

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('H101 reproduced: the library refuses a Production notification for another app id (transactions are not checked)', () => {
  // verifyNotification runs after Apple's signature chain is checked; called directly here (no Apple-signed payload in a unit test).
  const prod = new SignedDataVerifier([], false, Environment.PRODUCTION, BUNDLE, 6700000002) as any;
  const sandbox = new SignedDataVerifier([], false, Environment.SANDBOX, BUNDLE) as any;
  const status = (f: () => void) => { try { f(); } catch (e) { return (e as VerificationException).status; } return null; };

  it('Production verifier: a different app id is INVALID_APP_IDENTIFIER; the right one passes', () => {
    expect(status(() => prod.verifyNotification(BUNDLE, 6700000001, Environment.PRODUCTION))).toBe(VerificationStatus.INVALID_APP_IDENTIFIER);
    expect(status(() => prod.verifyNotification(BUNDLE, 6700000002, Environment.PRODUCTION))).toBeNull();
  });
  it('Sandbox verifier: the same Production payload is INVALID_ENVIRONMENT, so both fail and the route answers 400', () => {
    expect(status(() => sandbox.verifyNotification(BUNDLE, 6700000001, Environment.PRODUCTION))).toBe(VerificationStatus.INVALID_ENVIRONMENT);
  });
});

describe('H101: appIdMismatchAlert', () => {
  const env = { APPLE_APP_ID: '6700000002', APPLE_BUNDLE_ID: BUNDLE };

  it('names both settings and the notification\'s own ids when Production says INVALID_APP_IDENTIFIER and Sandbox refuses it too', () => {
    for (const s of [VerificationStatus.INVALID_ENVIRONMENT, VerificationStatus.INVALID_APP_IDENTIFIER]) {
      const line = appIdMismatchAlert({ Production: vx(VerificationStatus.INVALID_APP_IDENTIFIER), Sandbox: vx(s) }, PAYLOAD, env);
      expect(line).toMatch(/^\[ios\/apple-notification\] ALERT: /);
      expect(line).toContain('appAppleId 6700000001');
      expect(line).toContain('APPLE_APP_ID 6700000002');
      expect(line).toContain(`APPLE_BUNDLE_ID ${BUNDLE}`);
    }
  });

  it('a forged or broken payload (signature failure), a network error, or a Sandbox that is not a refusal: no alert', () => {
    expect(appIdMismatchAlert({ Production: vx(VerificationStatus.VERIFICATION_FAILURE), Sandbox: vx(VerificationStatus.VERIFICATION_FAILURE) }, PAYLOAD, env)).toBeNull();
    expect(appIdMismatchAlert({ Production: vx(VerificationStatus.INVALID_APP_IDENTIFIER), Sandbox: vx(VerificationStatus.VERIFICATION_FAILURE) }, PAYLOAD, env)).toBeNull();
    expect(appIdMismatchAlert({ Production: new Error('x'), Sandbox: new Error('y') }, PAYLOAD, env)).toBeNull();
    expect(appIdMismatchAlert({}, PAYLOAD, env)).toBeNull();
  });

  it('an unreadable payload still alerts, without its ids; an unset APPLE_APP_ID reads "unset"', () => {
    const line = appIdMismatchAlert({ Production: vx(VerificationStatus.INVALID_APP_IDENTIFIER), Sandbox: vx(VerificationStatus.INVALID_ENVIRONMENT) }, 'garbage', { APPLE_BUNDLE_ID: BUNDLE });
    expect(line).toContain('ids unreadable');
    expect(line).toContain('APPLE_APP_ID unset');
  });
});

describe('H101: the live notification route', () => {
  it('logs the ALERT line once, and the answer is still 400 bad-signature', async () => {
    vi.stubEnv('APPLE_BUNDLE_ID', BUNDLE); vi.stubEnv('APPLE_APP_ID', '6700000002');
    verifiers.errs = { Production: vx(VerificationStatus.INVALID_APP_IDENTIFIER), Sandbox: vx(VerificationStatus.INVALID_ENVIRONMENT) };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await handleAppleNotification(PAYLOAD, liveNotificationDeps());
    expect(r).toEqual({ status: 400, body: { error: 'bad-signature' } });
    const alerts = err.mock.calls.filter((c) => String(c[0]).includes('ALERT'));
    expect(alerts).toHaveLength(1);
    expect(String(alerts[0][0])).toContain('APPLE_APP_ID 6700000002');
  });

  it('a junk payload: 400 as before, no ALERT line', async () => {
    vi.stubEnv('APPLE_BUNDLE_ID', BUNDLE);
    verifiers.errs = { Production: vx(VerificationStatus.VERIFICATION_FAILURE), Sandbox: vx(VerificationStatus.VERIFICATION_FAILURE) };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await handleAppleNotification('junk', liveNotificationDeps())).toEqual({ status: 400, body: { error: 'bad-signature' } });
    expect(err.mock.calls.some((c) => String(c[0]).includes('ALERT'))).toBe(false);
  });
});
