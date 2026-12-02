// POST /api/web-app/delete-account: the 200 answer says what happened (fix A5). It gains
//   outcome { cardPlanCanceled: boolean, appleSubscriptionActive?: boolean }   (the shape /api/ios/delete-account already returns)
// and nothing else changes: every other answer is as before, and a delete that is refused does not even read the Apple state.
// The handler, deleteAccount, liveWebDeleteDeps and appleSubscriptionActive are the REAL code. The fakes sit at the database, Stripe and storage
// boundaries (the same harness as tests/account/webRoutesBaseline.test.ts), and every call is logged in order.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({
  card: false, customer: false, site: false, free: false, domainSub: false, firstTime: false, alreadyGone: false,
  apple: [] as any[], appleSite: false, blocked: false, appleReadFails: false, appleReadHangs: false, blockedReadFails: false as boolean | number,
  stripeDown: false, publishInProgress: false, badToken: false, moveInProgress: false, takeDownFails: false, shopNotClosed: false, bookings: 0, kind: 'web',
  log: [] as string[],
}));
const L = (s: string) => w.log.push(s);
const FUT = new Date(Date.now() + 30 * 86_400_000).toISOString();
const PAST = new Date(Date.now() - 30 * 86_400_000).toISOString();

vi.mock('../../lib/webApp/webAppServer.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/webAppServer.js')>()),
  webAppCors: () => false, webAppEntitlementsOn: () => true,
  callerFrom: async () => (w.badToken ? null : { id: 'u1', email: 'a@b.co' }),
  stripeCall: vi.fn(async (path: string, _b: unknown, method = 'POST') => {
    L(`stripe ${method} ${path.replace(/\?.*/, '')}`);
    if (w.stripeDown) throw new Error('stripe down');
    if (path.startsWith('checkout/sessions?')) return { data: w.firstTime ? [{ id: 'cs_done', status: 'complete', customer: 'cus_ft', metadata: { app: 'aibarber-app', user_id: 'u1' } }] : [] };
    if (path.startsWith('subscriptions?customer=')) {
      const c = path.split('customer=')[1].split('&')[0];
      const data: any[] = [];
      if (c === 'cus_1' && w.domainSub) data.push({ id: 'sub_dom', status: 'active', metadata: { type: 'domain_purchase', app: 'aibarber-domain' } });
      if (c === 'cus_ft') data.push({ id: 'sub_ft', status: 'active', metadata: { app: 'aibarber-app' } });
      return { data };
    }
    if (path.startsWith('subscriptions/') && method === 'DELETE' && w.alreadyGone) throw Object.assign(new Error('No such subscription'), { status: 404, code: 'resource_missing' });
    if (path.startsWith('subscriptions/') && method === 'GET') return { status: 'canceled' };
    return {};
  }),
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    const [table] = path.split('?');
    const method = init.method || 'GET';
    L(`db ${method} ${table}`);
    if (method !== 'GET') return [];
    // The Apple rows belong to the caller (u1): a read that asks for anyone else finds nothing, so reading the wrong account shows up in the answer.
    const mine = /[?&]user_id=eq\.u1(&|$)/.test(path);
    if (table === 'ios_purchases') { if (w.appleReadFails) throw Object.assign(new Error('supabase 500'), { status: 500 }); if (w.appleReadHangs) return new Promise(() => {}); return mine ? w.apple : []; }
    if (table === 'blocked_purchases') {
      if (w.blockedReadFails) { const status = w.blockedReadFails === true ? 404 : w.blockedReadFails; throw Object.assign(new Error(`supabase ${status}`), { status }); } // 404: the table is missing (migration 039)
      return mine && w.blocked ? [{ original_transaction_id: '2000009' }] : [];
    }
    if (table === 'web_app_sites') return [...(w.site ? [{ slug: 'web-site', stripe_subscription_id: 'sub_1', environment: 'live', published_at: 'x' }] : []), ...(w.free ? [{ slug: 'free-site', stripe_subscription_id: 'free:u1', environment: 'live', published_at: 'x' }] : [])];
    if (table === 'web_app_entitlements') return w.card ? [{ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', status: 'active', environment: 'live' }] : [];
    if (table === 'web_app_customers') return w.card || w.customer ? [{ stripe_customer_id: 'cus_1' }] : [];
    if (table === 'web_app_price_groups') return w.free ? [{ user_id: 'u1', price_group: 'free' }] : [];
    return [];
  }),
}));
vi.mock('../../lib/ios/deleteAccount.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/ios/deleteAccount.js')>()),
  liveDeleteDeps: () => ({
    getUser: async () => (w.badToken ? null : { id: 'u1' }),
    moveInProgress: async () => w.moveInProgress,
    closeShop: async () => { L('closeShop'); return { ok: !w.shopNotClosed, bookingsCancelled: w.bookings, ordersCancelled: 0, needsRefund: [], notCancelled: [] }; },
    listSites: async () => { L('listSites'); return w.appleSite ? [{ original_transaction_id: '2000001', site_slug: 'apple-site', environment: 'Production', published_at: 'x' }] : []; },
    takeDown: async (s: any) => { L(`takeDown ${s.site_slug}`); if (w.takeDownFails) throw new Error('vercel down'); },
    purge: async (s: any) => { L(`purge ${s.site_slug}`); },
    deleteSites: async () => { L('deleteSites'); }, deleteUser: async () => { L('deleteUser'); },
  }),
}));
vi.mock('../../lib/ios/removeSiteLive.js', () => ({
  liveRemoveDeps: () => ({
    releaseDomains: async (s: string) => L(`releaseDomains ${s}`), clearSiteBase: async (s: string) => L(`clearSiteBase ${s}`),
    deleteContent: async (s: string) => L(`deleteContent ${s}`), deployOffline: async (s: string) => L(`deployOffline ${s}`),
    markRemoved: async () => L('markRemoved'), markTakenDown: async () => L('markTakenDown'), now: () => 1,
  }),
  liveDeleteAccountRows: async () => {},
}));
vi.mock('../../lib/webApp/reliability.js', async (orig) => ({
  ...(await orig<typeof import('../../lib/webApp/reliability.js')>()),
  suspendWork: async () => { L('suspendWork'); if (w.publishInProgress) throw new Error('publish-in-progress'); },
  markSiteOffline: async () => L('markSiteOffline'), resumeAfterFailedDelete: async () => L('resumeAfterFailedDelete'), forgetLiveAddress: async () => L('forgetLiveAddress'),
  reliabilityOn: () => true,
}));
vi.mock('../../lib/webApp/userExists.js', () => ({ emailOfUser: async () => 'a@example.com' }));
vi.mock('../../lib/webApp/emails.js', async (orig) => ({ ...(await orig<typeof import('../../lib/webApp/emails.js')>()), alertOwner: async () => L('alertOwner') }));
vi.mock('../../lib/webApp/checkoutSessions.js', () => ({ storedSessionId: async () => null, forgetSession: async () => L('forgetSession') }));
vi.mock('../../lib/account/kind.js', async (orig) => ({ ...(await orig<typeof import('../../lib/account/kind.js')>()), accountKind: async () => w.kind }));

import webDelete from '../../api/web-app/delete-account.js';
import { appleSubscriptionActive } from '../../lib/account/nativeRoutes.js';

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: any) => { r.body = b; return r; }; r.setHeader = () => {}; r.end = () => r; return r; };
const run = async (world: Partial<typeof w> = {}, headers: Record<string, string> = {}) => {
  Object.assign(w, world);
  const r = res();
  await webDelete({ method: 'POST', headers: { authorization: 'Bearer t', ...headers }, body: {} }, r);
  return { code: r.code as number, body: r.body as any, log: [...w.log] };
};
const reset = () => Object.assign(w, {
  card: false, customer: false, site: false, free: false, domainSub: false, firstTime: false, alreadyGone: false,
  apple: [], appleSite: false, blocked: false, appleReadFails: false, appleReadHangs: false, blockedReadFails: false,
  stripeDown: false, publishInProgress: false, badToken: false, moveInProgress: false, takeDownFails: false, shopNotClosed: false, bookings: 0, kind: 'web', log: [],
});
const cancels = (log: string[]) => log.filter((l) => l.startsWith('stripe DELETE subscriptions/'));
const purchase = (over: Record<string, unknown> = {}) => ({ original_transaction_id: '2000001', product_id: 'p', environment: 'Production', expires_at: FUT, revoked_at: null, taken_down_at: null, site_slug: 'apple-site', published_at: PAST, ...over });

beforeEach(() => {
  reset();
  vi.stubEnv('STRIPE_WEBAPP_SECRET_KEY', 'sk_live_x'); vi.stubEnv('WEB_APP_ENTITLEMENTS', '1');
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

// The one-site guard does not take part in a delete: the answers are the same at both of its values.
for (const guard of ['alert', '1']) describe(`web delete answer, ONE_SITE_GUARD=${guard}`, () => {
  beforeEach(() => { vi.stubEnv('ONE_SITE_GUARD', guard); });

  it('a card plan: the subscription is cancelled at Stripe and the answer says so', async () => {
    const r = await run({ card: true, site: true });
    expect(r.code).toBe(200);
    expect(r.body).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: true, appleSubscriptionActive: false } });
    expect(cancels(r.log)).toEqual(['stripe DELETE subscriptions/sub_1']);
    expect(r.log).toContain('deleteUser');
  });

  it('Free, and an account with no plan at all: nothing is cancelled and the answer never claims a cancel', async () => {
    for (const world of [{ free: true }, {}, { site: false, customer: true }]) {
      reset();
      const r = await run(world);
      expect(r.body, JSON.stringify(world)).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: false, appleSubscriptionActive: false } });
      expect(cancels(r.log)).toEqual([]);
    }
  });

  it('the domain subscription alone, or a first payment whose webhook has not landed, also count: a Stripe subscription was cancelled', async () => {
    let r = await run({ customer: true, domainSub: true });
    expect(r.body.outcome.cardPlanCanceled).toBe(true);
    expect(cancels(r.log)).toEqual(['stripe DELETE subscriptions/sub_dom']);
    reset();
    r = await run({ firstTime: true });
    expect(r.body.outcome.cardPlanCanceled).toBe(true);
    expect(cancels(r.log)).toEqual(['stripe DELETE subscriptions/sub_ft']);
  });

  it('cardPlanCanceled is true exactly when this call sent a cancel to Stripe, in every world', async () => {
    const bools = [false, true];
    for (const card of bools) for (const customer of bools) for (const site of bools) for (const free of bools) for (const domainSub of bools) for (const firstTime of bools) {
      reset();
      const r = await run({ card, customer, site, free, domainSub, firstTime });
      const name = `card=${card} customer=${customer} site=${site} free=${free} domainSub=${domainSub} firstTime=${firstTime}`;
      expect(r.code, name).toBe(200);
      expect(r.body.outcome.cardPlanCanceled, name).toBe(cancels(r.log).length > 0);
    }
  });

  it('a subscription Stripe says is already gone counts as cancelled, the same rule as /api/ios/delete-account', async () => {
    const r = await run({ card: true, site: true, alreadyGone: true });
    expect(r.body).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: true, appleSubscriptionActive: false } });
  });

  it('appleSubscriptionActive: true for a linked Apple purchase that may still bill, or a purchase the guard refused; false once expired or refunded', async () => {
    const worlds: [Partial<typeof w>, boolean][] = [
      [{ apple: [purchase()] }, true],
      [{ apple: [purchase({ environment: 'Sandbox' })] }, true], // a reminder only, never a decision: the same reading as the iOS route
      [{ apple: [purchase({ expires_at: PAST, taken_down_at: PAST })] }, false],
      [{ apple: [purchase({ revoked_at: PAST })] }, false],
      [{ apple: [purchase({ expires_at: PAST })] }, true], // expired but still watched by the sweep: billing retry or grace
      [{ blocked: true }, true],
      [{ apple: [purchase()], card: true, site: true }, true],
      [{}, false],
    ];
    for (const [world, want] of worlds) {
      reset();
      const r = await run(world);
      expect(r.code, JSON.stringify(world)).toBe(200);
      expect(r.body.outcome.appleSubscriptionActive, JSON.stringify(world)).toBe(want);
    }
  });

  it('the Apple state is read after the shop is closed and the card plan cancelled, and before any site goes down or the user is deleted', async () => {
    const r = await run({ card: true, site: true, appleSite: true, apple: [purchase({ expires_at: PAST })] });
    expect(r.body).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: true, appleSubscriptionActive: true } });
    const at = (s: string) => r.log.indexOf(s);
    const read = at('db GET ios_purchases');
    expect(read).toBeGreaterThan(at('closeShop'));
    expect(read).toBeGreaterThan(at('stripe DELETE subscriptions/sub_1'));
    for (const later of ['listSites', 'takeDown apple-site', 'db PATCH web_app_sites', 'deployOffline web-site', 'purge apple-site', 'deleteSites', 'deleteUser']) {
      expect(at(later), later).toBeGreaterThan(read);
    }
    expect(r.log.filter((l) => l === 'db GET ios_purchases')).toHaveLength(1);
  });

  it('a failed read of the Apple state leaves appleSubscriptionActive out and the delete goes through', async () => {
    const r = await run({ card: true, site: true, appleReadFails: true });
    expect(r.code).toBe(200);
    expect(r.body).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: true } });
    expect('appleSubscriptionActive' in r.body.outcome).toBe(false);
    expect(r.log).toContain('deleteUser');
    expect(r.log).not.toContain('resumeAfterFailedDelete');
  });

  it('a failed read of the refused-purchase list alone also leaves appleSubscriptionActive out (the server could not tell, so it does not answer false), and the delete goes through', async () => {
    for (const blockedReadFails of [404, 500, true]) { // 404 and true: the table is missing; 500: the database did not answer
      reset();
      const r = await run({ card: true, site: true, blockedReadFails });
      expect(r.code, String(blockedReadFails)).toBe(200);
      expect(r.body, String(blockedReadFails)).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: true } });
      expect('appleSubscriptionActive' in r.body.outcome, String(blockedReadFails)).toBe(false);
      expect(r.log).toContain('db GET blocked_purchases'); // it was asked, and failed
      expect(r.log).toContain('deleteUser');
      expect(r.log).not.toContain('resumeAfterFailedDelete');
    }
    // The same for an account with no plan, and for expired or refunded purchases: nothing said true, so the list was needed and could not be read.
    for (const world of [{}, { apple: [purchase({ expires_at: PAST, taken_down_at: PAST })] }, { apple: [purchase({ revoked_at: PAST })] }]) {
      reset();
      const r = await run({ ...world, blockedReadFails: 500 });
      expect(r.body, JSON.stringify(world)).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: false } });
      expect(r.log).toContain('deleteUser');
    }
  });

  it('a linked purchase that already says true answers true: the refused-purchase list is not asked, so its failed read changes nothing', async () => {
    const r = await run({ apple: [purchase()], blockedReadFails: 500 });
    expect(r.body).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: false, appleSubscriptionActive: true } });
    expect(r.log).not.toContain('db GET blocked_purchases');
  });

  it('an Apple read that never answers holds the delete up for 3 seconds at most, then the delete goes on without the field', async () => {
    vi.useFakeTimers();
    Object.assign(w, { card: true, site: true, appleReadHangs: true });
    const r = res();
    let done = false;
    const p = webDelete({ method: 'POST', headers: { authorization: 'Bearer t' }, body: {} }, r).then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(2900);
    expect(done).toBe(false);
    expect(w.log).toContain('db GET ios_purchases');
    expect(w.log).not.toContain('deleteUser');
    await vi.advanceTimersByTimeAsync(200);
    await p;
    expect(r.code).toBe(200);
    expect(r.body).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: true } });
    expect(w.log).toContain('deleteUser');
  });

  it('what the shop closing reports stays next to outcome', async () => {
    const r = await run({ card: true, bookings: 2 });
    expect(r.body).toStrictEqual({ deleted: true, bookingsCancelled: 2, ordersCancelled: 0, needsRefund: [], notCancelled: [], outcome: { cardPlanCanceled: true, appleSubscriptionActive: false } });
  });

  it('only a 200 carries outcome: every other answer is exactly as before', async () => {
    const worlds: [Partial<typeof w>, number, object][] = [
      [{ badToken: true }, 401, { error: 'unauthorized' }],
      [{ moveInProgress: true }, 409, { error: 'move-in-progress' }],
      [{ card: true, stripeDown: true }, 500, { error: 'delete-failed', retryable: true }],
      [{ card: true, publishInProgress: true }, 500, { error: 'delete-failed', retryable: true }],
      [{ card: true, shopNotClosed: true }, 500, { error: 'delete-failed', retryable: true }],
      [{ card: true, appleSite: true, takeDownFails: true }, 500, { error: 'delete-failed' }],
    ];
    for (const [world, code, body] of worlds) {
      reset();
      const r = await run({ ...world, apple: [purchase()] });
      expect([r.code, r.body], JSON.stringify(world)).toStrictEqual([code, body]);
      expect(r.log, JSON.stringify(world)).not.toContain('deleteUser');
    }
  });

  it('a delete that is refused before the shop is closed never reads the Apple state', async () => {
    for (const world of [{ badToken: true }, { moveInProgress: true }, { card: true, stripeDown: true }, { card: true, publishInProgress: true }, { card: true, shopNotClosed: true }]) {
      reset();
      const r = await run(world);
      expect(r.log.filter((l) => /ios_purchases|blocked_purchases/.test(l)), JSON.stringify(world)).toEqual([]);
    }
  });

  it('a native caller with a web account gets the same answer; a device caller is refused before anything is read', async () => {
    vi.stubEnv('ACCOUNT_PLAN_V2', '1');
    let r = await run({ card: true, site: true, kind: 'web' }, { 'x-pb-build': '66' });
    expect(r.body).toStrictEqual({ deleted: true, outcome: { cardPlanCanceled: true, appleSubscriptionActive: false } });
    reset();
    r = await run({ card: true, site: true, kind: 'apple' }, { 'x-pb-build': '66' });
    expect([r.code, r.body]).toStrictEqual([403, { error: 'not-account-mode' }]);
    expect(r.log).toEqual([]);
  });
});

// The web route asks appleSubscriptionActive to pass a failed refused-purchase read on (blockedReadThrows). Nobody else does: /api/ios/delete-account calls it without the option,
// and its reading must stay what it was (a failed read of that list alone is "no row", answered false).
describe('appleSubscriptionActive and a failed read of the refused-purchase list', () => {
  it('without the option (the iPhone route): false, never a throw, for a missing table and for a database error', async () => {
    for (const blockedReadFails of [404, 500]) {
      reset(); Object.assign(w, { blockedReadFails });
      await expect(appleSubscriptionActive('u1')).resolves.toBe(false);
      await expect(appleSubscriptionActive('u1', { transactionVerified: false })).resolves.toBe(false);
      await expect(appleSubscriptionActive('u1', { blockedReadThrows: false })).resolves.toBe(false);
    }
  });

  it('with blockedReadThrows (the web delete): the failure is passed on, with its status', async () => {
    for (const blockedReadFails of [404, 500]) {
      reset(); Object.assign(w, { blockedReadFails });
      await expect(appleSubscriptionActive('u1', { blockedReadThrows: true })).rejects.toMatchObject({ status: blockedReadFails });
    }
  });

  it('with blockedReadThrows nothing else changes: a linked purchase or a verified transaction answers true without the list, and a list that reads answers as before', async () => {
    reset(); Object.assign(w, { apple: [purchase()], blockedReadFails: 500 });
    await expect(appleSubscriptionActive('u1', { blockedReadThrows: true })).resolves.toBe(true);
    reset(); Object.assign(w, { blockedReadFails: 500 });
    await expect(appleSubscriptionActive('u1', { blockedReadThrows: true, transactionVerified: true })).resolves.toBe(true);
    reset(); Object.assign(w, { blocked: true });
    await expect(appleSubscriptionActive('u1', { blockedReadThrows: true })).resolves.toBe(true);
    reset();
    await expect(appleSubscriptionActive('u1', { blockedReadThrows: true })).resolves.toBe(false);
  });

  it('a failed read of the linked purchases throws with or without the option, as before', async () => {
    reset(); Object.assign(w, { appleReadFails: true });
    await expect(appleSubscriptionActive('u1')).rejects.toMatchObject({ status: 500 });
    await expect(appleSubscriptionActive('u1', { blockedReadThrows: true })).rejects.toMatchObject({ status: 500 });
  });
});
