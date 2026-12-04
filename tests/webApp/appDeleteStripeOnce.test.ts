// H95: the header-less iOS delete route (old builds, APP_DELETE_CANCELS_WEB=1) asked Stripe a second time after the shop was closed, with
// no timeout, even when the first answer found nothing at Stripe (an Apple-only account). APP_DELETE_STRIPE_ONCE=1: when the first plan
// call found no subscription, no customer and no open session, Stripe is not asked again (the local forget still runs); otherwise every
// later Stripe call of the cancel has a timeout. Off: exactly as before.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const db = vi.hoisted(() => ({ tables: {} as Record<string, any[]>, failPath: '' as string }));
const baseClose = vi.hoisted(() => vi.fn(async () => ({ ok: true, bookingsCancelled: 0, ordersCancelled: 0, needsRefund: [], notCancelled: [] })));
const stripeImpl = vi.hoisted(() => ({ fn: null as any }));
const alerts = vi.hoisted(() => ({ alert: vi.fn(async (..._a: any[]) => {}) }));
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  sbRest: vi.fn(async (p: string) => { if (db.failPath && p.startsWith(db.failPath)) throw new Error('supabase 500'); return db.tables[p.split('?')[0]] ?? []; }),
  stripeCall: vi.fn((...a: any[]) => stripeImpl.fn(...a)),
}));
vi.mock('../../lib/ios/deleteAccount.js', () => ({
  liveDeleteDeps: vi.fn(() => ({ closeShop: baseClose, listSites: async () => [], takeDown: async () => {}, purge: async () => {}, deleteUser: async () => {} })),
  deleteAccount: vi.fn(async () => ({ status: 200, body: { deleted: true } })),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({ liveRemoveDeps: vi.fn(() => ({})) }));
vi.mock('../../lib/webApp/reliability.js', () => ({ suspendWork: vi.fn(async () => {}), markSiteOffline: vi.fn(async () => {}), resumeAfterFailedDelete: vi.fn(async () => {}), reliabilityOn: () => false, enc: encodeURIComponent, draftPath: () => '' }));
vi.mock('../../lib/webApp/userExists.js', () => ({ emailOfUser: vi.fn(async () => 'a@example.com') }));
vi.mock('../../lib/webApp/emails.js', () => ({ alertOwner: alerts.alert }));

import { sbRest, stripeCall } from '../../lib/webApp/webAppServer.js';
import { deleteAccount } from '../../lib/ios/deleteAccount.js';
import { DELETE_STRIPE_CALL_TIMEOUT_MS, liveWebDeleteDeps } from '../../lib/webApp/deleteAccount.js';
import handler from '../../api/ios/delete-account.js';

const calls = () => (stripeCall as any).mock.calls.map((c: any[]) => `${c[2] ?? 'POST'} ${c[0]}`);
const deletes = () => (sbRest as any).mock.calls.filter((c: any[]) => c[1]?.method === 'DELETE').map((c: any[]) => c[0].split('?')[0]);
const hang = () => new Promise(() => {});
/** Resolves 'hung' when `p` has not settled within `ms` (real timers). */
const settles = (p: Promise<unknown>, ms = 300) => Promise.race([p.then(() => 'settled', () => 'settled'), new Promise((r) => setTimeout(() => r('hung'), ms))]);

beforeEach(() => {
  db.tables = {}; db.failPath = ''; baseClose.mockClear(); alerts.alert.mockClear(); (stripeCall as any).mockClear(); (sbRest as any).mockClear();
  stripeImpl.fn = async () => ({ data: [] });
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_test_x');
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

const sub = (id = 'sub_1') => ({ id, status: 'active', metadata: { app: 'aibarber-app' } });
const oldRoute = (stripeOnce: boolean) => liveWebDeleteDeps({ allowNoStripe: true, ...(stripeOnce ? { stripeOnce: true } : {}) }).closeShop!('u1');

describe('the reproduction: an Apple-only account with nothing at Stripe', () => {
  it('today (no option): Stripe is asked again after the shop is closed, and a Stripe that stops answering then stalls the delete', async () => {
    let n = 0;
    stripeImpl.fn = () => (n++ === 0 ? Promise.resolve({ data: [] }) : hang());
    expect(await settles(oldRoute(false))).toBe('hung');
    expect(baseClose).toHaveBeenCalledTimes(1); // the shop was already closed when it stalled
  });
  it('stripeOnce: the first answer found nothing, so Stripe is not asked again and the delete goes on', async () => {
    let n = 0;
    stripeImpl.fn = () => (n++ === 0 ? Promise.resolve({ data: [] }) : hang());
    const r: any = await oldRoute(true);
    expect(r.ok).toBe(true);
    expect(calls()).toEqual(['GET checkout/sessions?customer_details[email]=a%40example.com&limit=100']);
    expect(alerts.alert).not.toHaveBeenCalled();
  });
  it('stripeOnce, nothing found: the local forget still runs (stored session row and stored customers), exactly as the cancel would', async () => {
    await oldRoute(true);
    expect(deletes()).toEqual(['web_app_checkout_sessions', 'web_app_customers']);
  });
  it('stripeOnce, nothing found: the old route without the option deletes the same local rows (after asking Stripe twice more)', async () => {
    await oldRoute(false);
    expect(deletes()).toEqual(['web_app_checkout_sessions', 'web_app_customers']);
    expect(calls().filter((c: string) => c.startsWith('GET checkout/sessions?'))).toHaveLength(3);
  });
});

describe('stripeOnce when Stripe found something: the cancel runs as before, each later Stripe call with a timeout', () => {
  it('a stored customer with a live subscription: cancelled; every Stripe call after the plan carries the timeout', async () => {
    db.tables = { web_app_customers: [{ stripe_customer_id: 'cus_1' }] };
    stripeImpl.fn = async (p: string, _b: any, m = 'POST') => (p.startsWith('subscriptions?') ? { data: [sub()] } : p === 'subscriptions/sub_1' && m === 'DELETE' ? {} : { data: [] });
    const r: any = await oldRoute(true);
    expect(r.ok).toBe(true);
    expect(calls()).toContain('DELETE subscriptions/sub_1');
    const all = (stripeCall as any).mock.calls as any[][];
    const planCalls = 2; // the plan: the session list, then the customer's subscriptions
    expect(all.slice(0, planCalls).every((c) => c[3] === undefined)).toBe(true);
    expect(all.length).toBeGreaterThan(planCalls);
    for (const c of all.slice(planCalls)) expect(c[3]).toEqual({ timeoutMs: DELETE_STRIPE_CALL_TIMEOUT_MS });
  });
  it('an open Checkout session (no customer yet): not skipped, the session is expired', async () => {
    stripeImpl.fn = async (p: string) => (p.startsWith('checkout/sessions?') ? { data: [{ id: 'cs_open', status: 'open', metadata: { app: 'aibarber-app', user_id: 'u1' } }] } : {});
    await oldRoute(true);
    expect(calls()).toContain('POST checkout/sessions/cs_open/expire');
  });
  it('an entitled row in this mode: not skipped, the subscription is cancelled', async () => {
    db.tables = { web_app_entitlements: [{ stripe_subscription_id: 'sub_9', status: 'active', environment: 'test' }] };
    stripeImpl.fn = async (_p: string) => ({ data: [] });
    await oldRoute(true);
    expect(calls()).toContain('DELETE subscriptions/sub_9');
  });
  it('a Stripe failure on the later cancel still fails the delete, marked as a card cancel (no change)', async () => {
    db.tables = { web_app_customers: [{ stripe_customer_id: 'cus_1' }] };
    let n = 0;
    stripeImpl.fn = async (p: string, _b: any, m = 'POST') => {
      if (n++ < 2) return p.startsWith('subscriptions?') ? { data: [sub()] } : { data: [] };
      if (m === 'DELETE' || p === 'subscriptions/sub_1') throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
      return p.startsWith('subscriptions?') ? { data: [sub()] } : { data: [] };
    };
    await expect(oldRoute(true)).rejects.toMatchObject({ cardCancel: true, closure: expect.objectContaining({ ok: true }) });
  });
  it('Stripe unreachable at the plan: the no-Stripe fallback decides, as before', async () => {
    stripeImpl.fn = async () => { throw new Error('ECONNRESET'); };
    db.tables = { ios_purchases: [{ original_transaction_id: 'o1' }] };
    const r: any = await oldRoute(true);
    expect(r.ok).toBe(true);
    expect(alerts.alert).toHaveBeenCalledTimes(1);
  });
});

describe('api/ios/delete-account: only the header-less route with APP_DELETE_STRIPE_ONCE=1', () => {
  const res = () => { const r: any = {}; r.setHeader = () => r; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.end = () => r; return r; };
  const depsOf = async () => { (deleteAccount as any).mockClear(); await handler({ method: 'POST', headers: { authorization: 'Bearer t' } } as any, res()); return (deleteAccount as any).mock.calls[0][1]; };
  it('switch on: an Apple-only account asks Stripe once', async () => {
    vi.stubEnv('APP_DELETE_CANCELS_WEB', '1');
    vi.stubEnv('APP_DELETE_STRIPE_ONCE', '1');
    const deps = await depsOf();
    await deps.closeShop('u1');
    expect(calls()).toHaveLength(1);
  });
  it('switch off: asks Stripe again after the shop is closed, as before', async () => {
    vi.stubEnv('APP_DELETE_CANCELS_WEB', '1');
    const deps = await depsOf();
    await deps.closeShop('u1');
    expect(calls()).toHaveLength(3);
  });
  it('switch on with any other value than 1: off', async () => {
    vi.stubEnv('APP_DELETE_CANCELS_WEB', '1');
    vi.stubEnv('APP_DELETE_STRIPE_ONCE', 'true');
    const deps = await depsOf();
    await deps.closeShop('u1');
    expect(calls()).toHaveLength(3);
  });
});
