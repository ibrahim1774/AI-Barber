// DOMAIN_KEEP_ON_OFFLINE=1 (default off): a web take offline keeps a paid, connected custom domain (H56 / H22), a waiting domain order
// is not closed in silence (H57), and an App Store domain paid again after it lapsed is renewed instead of waiting (H159).
// Real: releaseDomainsForRemoval (every web take offline), sweepDomains + sweepManualDomains (the 10 minute domain cron), statusBody /
// webStatusBody, webDomainRenewal, webDomainPanelStatus, onPlanEnded, runWebPublish's domain step. Fakes: the domains table, Vercel, Stripe, mail.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyPayerEvent, projectFor, refreshFromPayer, releaseDomainsForRemoval, statusBody, sweepDomains, type DomainFlowDeps } from '../../lib/ios/domainFlow.js';
import { OWNER_REMOVED, OWNER_REPUBLISHED, supabaseDomains, type DomainRow } from '../../lib/ios/domainsRepo.js';
import { makePayer } from '../../lib/ios/domainLive.js';
import { manualClaim, sweepManualDomains, webStatusBody, type ManualEnv } from '../../lib/webApp/domainManual.js';
import { domainSaleRefusal, stripePayerStatus, webDomainPanelStatus, webDomainRenewal, webRowFor, type PanelDeps } from '../../lib/webDomains.js';
import { onPlanEnded } from '../../lib/webApp/domainPlanEnd.js';
import { runWebPublish, type WebPublishDeps } from '../../lib/webApp/publishFlow.js';
import { VercelApiError } from '../../lib/ios/vercelDomains.js';
import { fakeRegistrar } from '../ios/fakeRegistrar.js';
import { blankRow, fakeDomainsRepo } from '../ios/fakeDomainsRepo.js';
import { fakeManual } from './fakeManual.js';

const T0 = 1_800_000_000_000;
const DAY = 24 * 3600_000;
const SLUG = 'keep-cuts';
const DOMAIN = 'keepcuts.com';
const KEY = 'stripe:sub_k1';
const iso = (ms: number) => new Date(ms).toISOString();

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
const keepOn = () => vi.stubEnv('DOMAIN_KEEP_ON_OFFLINE', '1');

function mkSub(over: Record<string, unknown> = {}) {
  return { id: 'sub_k1', status: 'active', livemode: true, customer: 'cus_k1', cancel_at_period_end: false, cancel_at: null, current_period_end: (T0 + 200 * DAY) / 1000, ...over };
}

/**
 * A web site whose $39 domain is CONNECTED. `hand`: set up by hand and marked live (manual_live, the web app's normal path), else bought by
 * the domain machine (live, vercel_bought_at). `outside`: a hand-set-up name registered at another registrar (no registration on the team).
 */
function world(opts: { hand?: boolean; outside?: boolean; siteLive?: () => Promise<boolean>; renewLagMs?: number } = {}) {
  let now = T0;
  const clock = () => now;
  const reg = fakeRegistrar({ now: clock, renewLagMs: opts.renewLagMs });
  const subs: Record<string, any> = { sub_k1: mkSub() };
  const getSubscription = vi.fn(async (id: string) => (subs[id] ? structuredClone(subs[id]) : null));
  const repo = fakeDomainsRepo([blankRow({
    original_transaction_id: KEY, source: 'stripe', site_slug: SLUG, domain: DOMAIN,
    state: opts.hand ? 'manual_live' : 'live',
    vercel_bought_at: opts.hand ? null : iso(T0 - 100 * DAY),
    linked_at: iso(T0 - 90 * DAY), dns_ready_at: iso(T0 - 90 * DAY), paid_until: iso(T0 + 200 * DAY),
    auto_renew: true, auto_renew_synced: true, payer_checked_at: iso(T0),
    alerts_sent: opts.hand ? { 'manual-origin': iso(T0 - 100 * DAY), order: iso(T0 - 100 * DAY), 'customer-ordered': iso(T0 - 100 * DAY), 'customer-live': iso(T0 - 90 * DAY) } : null,
    created_at: iso(T0 - 100 * DAY), updated_at: iso(T0 - 90 * DAY),
  })], clock);
  if (opts.outside) reg.takeByStranger(DOMAIN);
  else reg.seed(DOMAIN, 1, true);
  const project = projectFor(SLUG);
  void reg.api.addProjectDomain(project, DOMAIN); void reg.api.addProjectDomain(project, `www.${DOMAIN}`, DOMAIN);
  const hooks = { onDomainLinked: vi.fn(async (): Promise<unknown> => 'republished'), onDomainUnlinked: vi.fn(async (): Promise<unknown> => 'republished') };
  const cancelAndRefund = vi.fn(async (id: string) => { subs[id] = { ...subs[id], status: 'canceled', ended_at: Math.floor(now / 1000) }; });
  const notifySupport = vi.fn(async (_s: string, _t: string) => {});
  const flow = {
    repo, vercel: reg.api, contact: null,
    verifyDomain: vi.fn(async () => { throw new Error('no Apple'); }), verifySite: vi.fn(async () => { throw new Error('no Apple'); }),
    payer: makePayer(async () => { throw new Error('no Apple'); }, getSubscription, clock),
    sitePurchase: async () => null, hooks, now: clock, notifySupport, cancelAndRefund, probeHttps: vi.fn(async () => true),
  } as unknown as DomainFlowDeps;
  const fm = fakeManual({ getSubscription, isWebAppSite: vi.fn(async () => true), siteLive: vi.fn(opts.siteLive ?? (async () => true)) });
  const env: ManualEnv = { flow, manual: fm.deps, cancelAndRefund: (id) => cancelAndRefund(id), notifySupport };
  const setRenewal = vi.fn(async (id: string, cancel: boolean) => { subs[id] = { ...subs[id], cancel_at_period_end: cancel }; return { ok: true, status: 200, data: {} }; });
  const panel: PanelDeps = {
    authorize: async () => ({ ok: true, target: SLUG, actor: 'web-user', userId: 'u1' } as any),
    flow: { repo, now: clock },
    getSubscription,
    createPortalSession: vi.fn(async () => ({ ok: true, data: { url: 'https://portal.example.test' } })),
    hasActivePlan: vi.fn(async () => true),
    setRenewal,
  };
  return {
    reg, repo, subs, fm, flow, env, panel, hooks, setRenewal, cancelAndRefund, notifySupport, getSubscription, clock,
    tick: (ms: number) => { now += ms; },
    takeOffline: () => releaseDomainsForRemoval(SLUG, flow),
    sweep: async () => { await sweepDomains(flow, { deadline: now + 120_000 }); await sweepManualDomains(env, now + 120_000); now += 10 * 60_000; },
    row: (k = KEY) => repo.rows.get(k)!,
    onProject: () => [...(reg.projects.get(project)?.keys() ?? [])].sort(),
    renewsAtVercel: () => reg.registered.get(DOMAIN)?.renew,
  };
}

describe('H56: a connected website domain bought by the domain machine, taken offline', () => {
  it('switch off: unchanged. Reported expired, renewal cannot be turned off (404), and the sweep turns Vercel auto-renew OFF', async () => {
    const w = world();
    await w.takeOffline();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    const b = statusBody(w.row(), w.clock());
    expect(b.state).toBe('expired');
    expect(b).not.toHaveProperty('canReconnect');
    expect(b).not.toHaveProperty('canTurnOffRenewal');
    expect((await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock)).status).toBe(404);
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row().auto_renew).toBe(false);
    expect(w.renewsAtVercel()).toBe(false);
  });

  it('switch on: reported disconnected with canReconnect and canTurnOffRenewal; the registration keeps renewing while the subscription does', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    expect(w.onProject()).toEqual([]); // off the website
    const b = statusBody(w.row(), w.clock());
    expect(b).toMatchObject({ domain: DOMAIN, state: 'disconnected', canReconnect: true, canTurnOffRenewal: true, autoRenew: true });
    expect(webStatusBody(w.row(), w.clock())).toMatchObject({ state: 'disconnected', canReconnect: true, canTurnOffRenewal: true });
    w.tick(13 * 3600_000);
    await w.sweep(); await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: true });
    expect(w.renewsAtVercel()).toBe(true);
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalledWith(DOMAIN, false);
  });

  it('switch on: once the subscription is set not to renew, the registration stops renewing too (it mirrors Stripe)', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    w.subs.sub_k1 = mkSub({ cancel_at_period_end: true });
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row().auto_renew).toBe(false);
    expect(w.renewsAtVercel()).toBe(false);
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'disconnected', canTurnOffRenewal: false });
  });

  it('switch on: past the paid period (or refunded) it is no longer disconnected but expired', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    expect(statusBody({ ...w.row(), paid_until: iso(T0 - DAY) }, w.clock()).state).toBe('expired');
    expect(statusBody({ ...w.row(), refunded_at: iso(T0) }, w.clock()).state).toBe('expired');
    expect(statusBody({ ...w.row(), revoked_at: iso(T0) }, w.clock()).state).toBe('expired');
  });

  it('switch on: publishing again lifts the mark (owner-republished, reported linking), and the next domain sweep puts the domain back, nothing bought', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    await w.sweep();
    await w.repo.liftOwnerRemoved!(SLUG);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(statusBody(w.row(), w.clock()).state).toBe('linking');
    expect(w.onProject()).toEqual([]); // not the publish itself
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'live', failure_reason: null });
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    expect(w.reg.api.buy).not.toHaveBeenCalled();
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
    expect(w.hooks.onDomainLinked).toHaveBeenCalledWith(SLUG, DOMAIN);
  });

  it('switch on: cancel-renewal acts on the disconnected domain (Stripe cancel_at_period_end, row renewal off); resume waits for it to be connected', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    const r = await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock);
    expect(r.status).toBe(200);
    expect(w.setRenewal).toHaveBeenCalledWith('sub_k1', true, expect.any(String));
    expect(r.body).toMatchObject({ state: 'disconnected', autoRenew: false, canTurnOffRenewal: false, canReconnect: true });
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: false, auto_renew_synced: false });
    expect(w.row().alerts_sent).toHaveProperty('renewal-off-customer');
    // The machine row's registration follows: the sweep turns Vercel auto-renew off.
    await w.sweep();
    expect(w.renewsAtVercel()).toBe(false);
    expect((await webDomainRenewal('resume-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock)).status).toBe(404);
  });

  it('switch on: the status action reads Stripe for canTurnOffRenewal (the row can lag); a failed read keeps the row value', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    await w.repo.update(KEY, null, { auto_renew: false }); // a row detached before the switch went on: forced off by the old rule
    expect((await webDomainPanelStatus({ siteId: SLUG }, 'Bearer t', w.panel)).body).toMatchObject({ state: 'disconnected', canTurnOffRenewal: true });
    w.subs.sub_k1 = mkSub({ cancel_at_period_end: true });
    expect((await webDomainPanelStatus({ siteId: SLUG }, 'Bearer t', w.panel)).body).toMatchObject({ canTurnOffRenewal: false });
    await w.repo.update(KEY, null, { auto_renew: true });
    w.getSubscription.mockRejectedValueOnce(new Error('stripe down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await webDomainPanelStatus({ siteId: SLUG }, 'Bearer t', w.panel)).body).toMatchObject({ state: 'disconnected', canTurnOffRenewal: true });
  });

  it('switch on: the site\'s kept domain wins over a newer failed (refused or refunded) row in the panel', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    w.tick(DAY);
    w.repo.rows.set('stripe:sub_k2', blankRow({ original_transaction_id: 'stripe:sub_k2', source: 'stripe', site_slug: SLUG, domain: 'other.com', state: 'failed', failure_reason: 'taken', refunded_at: iso(T0 + DAY), updated_at: iso(T0 + DAY) }));
    expect((await webRowFor(SLUG, { flow: { repo: w.repo, now: w.clock } }))!.original_transaction_id).toBe(KEY);
    vi.unstubAllEnvs();
    expect((await webRowFor(SLUG, { flow: { repo: w.repo, now: w.clock } }))!.original_transaction_id).toBe('stripe:sub_k2'); // switch off: as before
  });
});

describe('H56: the plan end acts on a disconnected domain', () => {
  const END = Math.floor((T0 + 200 * DAY) / 1000);
  function planSetup(row: Partial<DomainRow>) {
    const repo = fakeDomainsRepo([blankRow({ original_transaction_id: KEY, source: 'stripe', site_slug: SLUG, domain: DOMAIN, state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: iso(T0 - DAY), linked_at: iso(T0 - DAY), paid_until: iso(T0 + 200 * DAY), auto_renew: true, ...row })]);
    let sub: any = { customer: 'cus_k1', status: 'active', current_period_end: END, cancel_at_period_end: false };
    const setRenewal = vi.fn(async (_id: string, cancel: boolean) => { sub = { ...sub, cancel_at_period_end: cancel }; return { ok: true, status: 200, data: {} }; });
    const sendMail = vi.fn(async () => 'sent');
    const deps = { repo, mode: 'live', getSubscription: vi.fn(async () => sub), setRenewal, contactEmail: vi.fn(async () => 'owner@example.test'), sendMail, now: () => T0 } as any;
    return { repo, deps, setRenewal, sendMail };
  }

  it('switch off: a detached row is ignored (as before)', async () => {
    const t = planSetup({});
    await onPlanEnded(SLUG, 'u1', t.deps);
    expect(t.setRenewal).not.toHaveBeenCalled();
    expect(t.sendMail).not.toHaveBeenCalled();
  });

  it('switch on: renewal is turned off and the plain letter goes out once; a waiting order or a refunded row is still ignored', async () => {
    keepOn();
    const t = planSetup({});
    await onPlanEnded(SLUG, 'u1', t.deps);
    expect(t.setRenewal).toHaveBeenCalledWith('sub_k1', true, expect.any(String));
    expect(t.sendMail).toHaveBeenCalledTimes(1);
    expect(t.repo.rows.get(KEY)!.auto_renew).toBe(false);
    for (const row of [{ linked_at: null, vercel_bought_at: null }, { refunded_at: iso(T0) }, { failure_reason: null }]) {
      const u = planSetup(row);
      await onPlanEnded(SLUG, 'u1', u.deps);
      expect(u.setRenewal).not.toHaveBeenCalled();
    }
  });
});

describe('H56: a web publish lifts the kept domain whatever SAFE_TAKE_OFFLINE says', () => {
  const USER = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
  const SITE = {
    shopName: 'Keep Cuts', area: 'Brooklyn', phone: '555-0100',
    hero: { heading: 'H', tagline: 'T', imageUrl: 'https://img.example/hero.jpg' },
    about: { heading: 'A', description: ['d'], imageUrl: '' },
    services: [{ title: 'Fade', name: 'Fade', price: '$30', imageUrl: 'https://img.example/svc.jpg' }],
    gallery: ['https://img.example/g0.jpg'], craftImages: [], staff: [],
    contact: { address: '1 Main St', email: 'a@b.co' },
  };
  async function publishOnce(after: Partial<{ removed_at: string | null; user_id: string }> = {}) {
    const row: any = { slug: SLUG, stripe_subscription_id: 'sub_1', user_id: USER, environment: 'live', published_at: 'x', taken_down_at: 'y', removed_at: 'z' };
    const clear = vi.fn(async () => {});
    const lift = vi.fn(async () => {});
    const deps: any = {
      environment: 'live',
      userOf: async () => ({ id: USER, email: 'o@example.com' }),
      entitlementOf: async () => ({ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: USER, site_slug: null, tier: 'website', billing_interval: 'month', status: 'active', environment: 'live', current_period_end: null, cancel_at_period_end: false } as any),
      sites: {
        byUser: async () => row, get: async () => row, insertIfAbsent: async () => false, releaseUnpublished: async () => {},
        markPublished: async () => { Object.assign(row, { removed_at: null, taken_down_at: null }, after); },
      },
      owners: { get: async () => ({ slug: SLUG, user_id: USER }), insertIfAbsent: async () => false },
      isTaken: async () => false, readPending: async () => null, writePending: async () => {},
      publish: async (slug: string) => ({ ok: true, siteId: slug, deployedUrl: `https://${slug}.x` }),
      render: () => [], rememberSlug: async () => {},
      clearDomainRemoval: clear, liftDomainRemoval: lift, now: () => 1,
    };
    const r = await runWebPublish({ siteData: SITE } as any, deps as WebPublishDeps, { authorization: 'Bearer tok' });
    return { r, clear, lift };
  }

  it('switch off: the lift is never called (SAFE_TAKE_OFFLINE keeps its own clear)', async () => {
    const a = await publishOnce();
    expect(a.r.status).toBe(200);
    expect(a.lift).not.toHaveBeenCalled();
    expect(a.clear).not.toHaveBeenCalled();
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    const b = await publishOnce();
    expect(b.lift).not.toHaveBeenCalled();
    expect(b.clear).toHaveBeenCalledWith(SLUG);
  });

  for (const safe of ['', '1']) {
    it(`switch on, SAFE_TAKE_OFFLINE ${safe || 'off'}: the lift runs with the slug and the unfiltered clear never does`, async () => {
      keepOn();
      if (safe) vi.stubEnv('SAFE_TAKE_OFFLINE', safe);
      const a = await publishOnce();
      expect(a.r.status).toBe(200);
      expect(a.lift).toHaveBeenCalledWith(SLUG);
      expect(a.clear).not.toHaveBeenCalled();
    });
  }

  it('switch on: not lifted when the site was removed again meanwhile, or is no longer the caller\'s', async () => {
    keepOn();
    expect((await publishOnce({ removed_at: 'later' })).lift).not.toHaveBeenCalled();
    expect((await publishOnce({ user_id: '00000000-0000-4000-8000-000000000000' })).lift).not.toHaveBeenCalled();
  });
});

describe('H56: liftOwnerRemoved', () => {
  it('fake: lifts only kept website rows that were connected; never a waiting order, a refunded row, an App Store row, another site', async () => {
    const base = { source: 'stripe' as const, site_slug: SLUG, state: 'detached' as const, failure_reason: OWNER_REMOVED, vercel_bought_at: iso(T0) };
    const repo = fakeDomainsRepo([
      blankRow({ ...base, original_transaction_id: 'stripe:a', domain: 'a.com' }),
      blankRow({ ...base, original_transaction_id: 'stripe:b', domain: 'b.com', vercel_bought_at: null }),
      blankRow({ ...base, original_transaction_id: 'stripe:c', domain: 'c.com', refunded_at: iso(T0) }),
      blankRow({ ...base, original_transaction_id: '123', domain: 'd.com', source: 'apple' }),
      blankRow({ ...base, original_transaction_id: 'stripe:e', domain: 'e.com', site_slug: 'other' }),
      blankRow({ ...base, original_transaction_id: 'stripe:f', domain: 'f.com', vercel_bought_at: null, linked_at: iso(T0) }), // H22: set up by hand, was live
    ]);
    await repo.liftOwnerRemoved!(SLUG);
    expect(repo.rows.get('stripe:a')!.failure_reason).toBe(OWNER_REPUBLISHED);
    expect(repo.rows.get('stripe:f')!.failure_reason).toBe(OWNER_REPUBLISHED);
    for (const k of ['stripe:b', 'stripe:c', '123', 'stripe:e']) expect(repo.rows.get(k)!.failure_reason).toBe(OWNER_REMOVED);
  });

  it('supabase: the same filter in SQL', async () => {
    const calls: { method: string; args: unknown[] }[] = [];
    const chain: any = { then: (res: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res) };
    for (const m of ['select', 'update', 'eq', 'is', 'not', 'or', 'gt', 'in', 'order', 'limit']) chain[m] = (...args: unknown[]) => { calls.push({ method: m, args }); return chain; };
    await supabaseDomains({ from: () => chain } as any).liftOwnerRemoved!(SLUG);
    expect(calls.find((c) => c.method === 'update')!.args[0]).toMatchObject({ failure_reason: OWNER_REPUBLISHED });
    const eqs = calls.filter((c) => c.method === 'eq').map((c) => c.args);
    expect(eqs).toEqual(expect.arrayContaining([['site_slug', SLUG], ['state', 'detached'], ['failure_reason', OWNER_REMOVED], ['source', 'stripe']]));
    expect(calls.filter((c) => c.method === 'is').map((c) => c.args)).toContainEqual(['refunded_at', null]);
    // H22: bought by the machine, or set up by hand and marked live.
    expect(calls.filter((c) => c.method === 'or').map((c) => c.args)).toContainEqual(['vercel_bought_at.not.is.null,linked_at.not.is.null']);
  });
});

describe('H56: a hand-set-up website domain (manual_live) taken offline', () => {
  it('switch on: disconnected, renewal can be turned off, and the machine never writes Vercel auto-renew for it', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'disconnected', canTurnOffRenewal: true, canReconnect: true }); // H22: a publish puts it back too
    w.tick(13 * 3600_000);
    await w.sweep(); await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: true });
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalled();
    expect(w.renewsAtVercel()).toBe(true);
    expect((await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock)).status).toBe(200);
    await w.sweep();
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalled(); // the column mirrors Stripe; the registration is managed by hand
  });

  it('switch off: unchanged. The sweep turns Vercel auto-renew OFF on the hand-set-up name', async () => {
    const w = world({ hand: true });
    await w.takeOffline();
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.reg.api.setAutoRenew).toHaveBeenCalledWith(DOMAIN, false);
    expect(statusBody(w.row(), w.clock()).state).toBe('expired');
  });
});

describe('H56: the app\'s take-offline outcome (domainFacts, read before the action)', () => {
  const row = (over: Partial<DomainRow>) => blankRow({ original_transaction_id: 'stripe:x', source: 'stripe', site_slug: SLUG, domain: DOMAIN, ...over });
  const facts = async (rows: DomainRow[], site: 'web' | 'apple' = 'web') => {
    const { domainFacts } = await import('../../lib/account/nativeRoutes.js');
    return domainFacts([SLUG], site, fakeDomainsRepo(rows), T0);
  };
  const machineLive = row({ state: 'live', vercel_bought_at: iso(T0), linked_at: iso(T0), paid_until: iso(T0 + 100 * DAY) });

  it('switch off: unchanged (a web site reattaches only with SAFE_TAKE_OFFLINE=1)', async () => {
    expect(await facts([machineLive])).toEqual({ domainDetached: true, domainReattachesOnPublish: false });
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    expect(await facts([machineLive])).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    expect(await facts([])).toEqual({ domainDetached: false, domainReattachesOnPublish: false });
  });

  it('switch on: true for a connected domain the machine bought (or one already kept), whatever SAFE_TAKE_OFFLINE says; false for a waiting order', async () => {
    keepOn();
    // H57 adds domainOrderCancelled with the switch on (true only for a waiting order).
    expect(await facts([machineLive])).toEqual({ domainDetached: true, domainReattachesOnPublish: true, domainOrderCancelled: false });
    expect(await facts([row({ state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: iso(T0), paid_until: iso(T0 + 100 * DAY) })])).toEqual({ domainDetached: true, domainReattachesOnPublish: true, domainOrderCancelled: false });
    expect(await facts([row({ state: 'awaiting_setup' })])).toEqual({ domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: true });
    expect(await facts([row({ state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: iso(T0), refunded_at: iso(T0) })])).toEqual({ domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: false });
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    expect(await facts([row({ state: 'awaiting_setup' })])).toEqual({ domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: true });
    // An App Store site: unchanged (always true when it has a domain).
    expect(await facts([row({ state: 'live', source: 'apple', original_transaction_id: '1' })], 'apple')).toEqual({ domainDetached: true, domainReattachesOnPublish: true, domainOrderCancelled: false });
  });
});

describe('H22: a hand-set-up website domain comes back on the next publish, without the Vercel registration check', () => {
  for (const outside of [false, true]) {
    it(`switch on, name ${outside ? 'at another registrar' : 'on the Vercel team'}: publish lifts it, the sweep re-adds it, runs the Mark live checks, republishes, manual_live again`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await w.takeOffline();
      await w.sweep();
      const mailsBefore = w.fm.sent.length;
      expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'disconnected', canReconnect: true });
      await w.repo.liftOwnerRemoved!(SLUG);
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
      expect(statusBody(w.row(), w.clock()).state).toBe('linking');
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null, detached_at: null, refunded_at: null });
      expect(w.row().linked_at).toBe(iso(w.clock() - 10 * 60_000));
      expect(w.row().alerts_sent).not.toHaveProperty('seen:reconnect');
      expect(w.row().alerts_sent).not.toHaveProperty('reconnect-try');
      expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
      expect(w.reg.projects.get(projectFor(SLUG))!.get(`www.${DOMAIN}`)).toEqual({ redirect: DOMAIN });
      expect(w.hooks.onDomainLinked).toHaveBeenCalledWith(SLUG, DOMAIN);
      expect(webStatusBody(w.row())).toMatchObject({ state: 'live', url: `https://${DOMAIN}` });
      // Never judged by the registration, never written at Vercel, nothing bought, refunded or mailed to the customer.
      expect(w.reg.api.setAutoRenew).not.toHaveBeenCalled();
      expect(w.reg.api.buy).not.toHaveBeenCalled();
      expect(w.cancelAndRefund).not.toHaveBeenCalled();
      expect(w.fm.sent.length).toBe(mailsBefore);
      await w.sweep(); await w.sweep();
      expect(w.row().state).toBe('manual_live');
      expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(1);
    });
  }

  it('switch off, SAFE_TAKE_OFFLINE=1, name at another registrar: unchanged (the sweep fails it registration-expired; the old path)', async () => {
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    const w = world({ hand: true, outside: true });
    await w.takeOffline();
    await w.repo.clearOwnerRemoved(SLUG); // what the web publish does with SAFE_TAKE_OFFLINE=1 and this switch off
    for (let i = 0; i < 4; i++) await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
  });

  it('switch on: while the site is not live again nothing is attached; after 24 hours support is told once', async () => {
    keepOn();
    const w = world({ hand: true, siteLive: async () => false });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(w.onProject()).toEqual([]);
    expect(w.notifySupport).not.toHaveBeenCalled();
    w.tick(25 * 3600_000);
    await w.sweep(); await w.sweep();
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    const [subject, text] = w.notifySupport.mock.calls[0];
    expect(subject).toBe(`Domain not reconnected after 24 hours: ${DOMAIN}`);
    expect(text).toContain('Last reason: the site is not live');
    expect(text).toContain(`Subscription: sub_k1`);
    // The whole text: from this alert on a republish is tried at most once a day (RECONNECT_RETRY_STUCK_MS), and the mail says so.
    expect(text).toBe(`The owner published the site again after taking it offline, but its hand-set-up custom domain has not been put back on the site for over 24 hours. The subscription is still paid. The sweep keeps checking every 10 minutes and from now on republishes at most once a day; check the Vercel project's domains, DNS and HTTPS.\n\nDomain: ${DOMAIN}\nSite: ${SLUG}\nVercel project: ${projectFor(SLUG)}\nSubscription: sub_k1\nLast reason: the site is not live`);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
  });

  it('switch on: a republish that lands on the offline page takes the name off the project again, and is tried again at most once an hour', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    w.hooks.onDomainLinked.mockResolvedValue('site-offline');
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(w.onProject()).toEqual([]);
    await w.sweep(); await w.sweep(); // 20 minutes: no second deploy
    expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(1);
    w.hooks.onDomainLinked.mockResolvedValue('republished');
    w.tick(3600_000);
    await w.sweep();
    expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(2);
    expect(w.row().state).toBe('manual_live');
  });

  it('switch on: DNS not ready yet: the name stays on the project, nothing republished, checked again by the next sweep', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    (w.reg.api.domainConfig as any).mockResolvedValue({ misconfigured: true });
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
    (w.reg.api.domainConfig as any).mockResolvedValue({ misconfigured: false });
    await w.sweep();
    expect(w.row().state).toBe('manual_live');
  });

  it('switch on: the subscription ended before the reconnect: off the project again, never manual_live', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    w.subs.sub_k1 = mkSub({ status: 'canceled' });
    await w.sweep();
    expect(w.row().state).toBe('detached');
    expect(w.onProject()).toEqual([]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
  });

  it('switch on: the site was taken offline again before the sweep: the removal re-marks it and nothing is reconnected', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    await w.takeOffline();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    await w.sweep();
    expect(w.row().state).toBe('detached');
    expect(w.onProject()).toEqual([]);
  });

  it('switch on: the operator gets the usual renewal reminder for a disconnected hand-set-up domain that renews within 30 days', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.sweep();
    expect(w.fm.toOrders().filter((x) => /^Domain renewal due/.test(x.mail.subject))).toHaveLength(0);
    w.tick(175 * DAY);
    w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 200 * DAY) / 1000 });
    await w.sweep(); await w.sweep();
    const due = w.fm.toOrders().filter((x) => /^Domain renewal due/.test(x.mail.subject));
    expect(due).toHaveLength(1);
    expect(due[0].mail.subject).toBe(`Domain renewal due: ${DOMAIN} renews ${iso(T0 + 200 * DAY).slice(0, 10)}`);
  });
});

describe('H22: no second domain subscription next to a kept one', () => {
  it('switch on: refused (409) while the kept domain is paid; sold again once its period is over. Switch off: the own name is sold again (as before)', async () => {
    const { domainSaleRefusal } = await import('../../lib/webDomains.js');
    const w = world();
    await w.takeOffline();
    expect(await domainSaleRefusal(w.flow, SLUG, DOMAIN)).toBeNull(); // switch off: own detached name, still registered to us
    keepOn();
    expect(await domainSaleRefusal(w.flow, SLUG, DOMAIN)).toEqual({ status: 409, body: { error: 'This site already has a custom domain' } });
    expect(await domainSaleRefusal(w.flow, SLUG, 'another.com')).toEqual({ status: 409, body: { error: 'This site already has a custom domain' } });
    await w.repo.update(KEY, null, { paid_until: iso(w.clock() - DAY) });
    expect(await domainSaleRefusal(w.flow, SLUG, 'another.com')).toBeNull();
  });
});

describe('H22: the app\'s take-offline outcome counts a hand-set-up connected domain', () => {
  it('switch on: manual_live and a kept hand-set-up row reattach on publish', async () => {
    keepOn();
    const { domainFacts } = await import('../../lib/account/nativeRoutes.js');
    const r = (over: Partial<DomainRow>) => blankRow({ original_transaction_id: 'stripe:x', source: 'stripe', site_slug: SLUG, domain: DOMAIN, ...over });
    expect(await domainFacts([SLUG], 'web', fakeDomainsRepo([r({ state: 'manual_live', linked_at: iso(T0), paid_until: iso(T0 + 100 * DAY) })]), T0)).toMatchObject({ domainDetached: true, domainReattachesOnPublish: true });
    expect(await domainFacts([SLUG], 'web', fakeDomainsRepo([r({ state: 'detached', failure_reason: OWNER_REMOVED, linked_at: iso(T0), paid_until: iso(T0 + 100 * DAY) })]), T0)).toMatchObject({ domainDetached: true, domainReattachesOnPublish: true });
  });
});

describe('H57: a take offline while a domain order is still waiting to be set up', () => {
  const SECRET = 'test-domain-secret';
  async function orderWorld() {
    const { DOMAIN_SESSION_APP, claimDomainSubscription, domainSig } = await import('../../lib/webDomains.js');
    let now = T0;
    const clock = () => now;
    const reg = fakeRegistrar({ now: clock });
    const repo = fakeDomainsRepo([], clock);
    const mk = (id: string) => ({
      id, status: 'active', livemode: true, customer: 'cus_cust0001', cancel_at_period_end: false, cancel_at: null, current_period_end: (T0 + 365 * DAY) / 1000,
      metadata: { type: 'domain_purchase', app: DOMAIN_SESSION_APP, domain: DOMAIN, siteId: SLUG, sig: domainSig(SECRET, DOMAIN, SLUG), fulfil: 'manual' },
      items: { data: [{ quantity: 1, price: { id: 'p', currency: 'usd', unit_amount: 3900, recurring: { interval: 'year', interval_count: 1 } } }] },
    });
    const subs: Record<string, any> = { sub_w1: mk('sub_w1'), sub_w2: mk('sub_w2') };
    const getSubscription = vi.fn(async (id: string) => (subs[id] ? structuredClone(subs[id]) : null));
    const hooks = { onDomainLinked: vi.fn(async (): Promise<unknown> => 'republished'), onDomainUnlinked: vi.fn(async () => {}) };
    const cancelAndRefund = vi.fn(async (id: string) => { subs[id] = { ...subs[id], status: 'canceled', ended_at: Math.floor(now / 1000) }; });
    const notifySupport = vi.fn(async () => {});
    const flow = {
      repo, vercel: reg.api, contact: null,
      verifyDomain: vi.fn(async () => { throw new Error('no Apple'); }), verifySite: vi.fn(async () => { throw new Error('no Apple'); }),
      payer: makePayer(async () => { throw new Error('no Apple'); }, getSubscription, clock),
      sitePurchase: async () => null, hooks, now: clock, notifySupport, cancelAndRefund, probeHttps: vi.fn(async () => true),
    } as unknown as DomainFlowDeps;
    const fm = fakeManual({ getSubscription, isWebAppSite: vi.fn(async () => true), siteLive: vi.fn(async () => true) });
    const env: ManualEnv = { flow, manual: fm.deps, cancelAndRefund: (id) => cancelAndRefund(id), notifySupport };
    const claimDeps = { flow, cancelAndRefund: (id: string) => cancelAndRefund(id), notifySupport, manual: fm.deps };
    const onOrderClosed = vi.fn(async (_r: DomainRow) => {});
    return {
      repo, subs, fm, flow, cancelAndRefund, onOrderClosed, clock,
      order: (id = 'sub_w1') => claimDomainSubscription(structuredClone(subs[id]), { domain: DOMAIN, slug: SLUG, subscriptionId: id }, false, claimDeps),
      takeOffline: () => releaseDomainsForRemoval(SLUG, { ...flow, onOrderClosed }),
      sweep: async () => { await sweepDomains(flow, { deadline: now + 120_000 }); await sweepManualDomains(env, now + 120_000); now += 10 * 60_000; },
      row: (k = 'stripe:sub_w1') => w_rows(repo, k),
    };
  }
  const w_rows = (repo: ReturnType<typeof fakeDomainsRepo>, k: string) => repo.rows.get(k)!;

  it('the owner alert: exact words (operator mail, never the customer)', async () => {
    const { orderClosedAlert } = await import('../../lib/ios/domainFlow.js');
    expect(orderClosedAlert({ domain: DOMAIN, site_slug: SLUG, original_transaction_id: 'stripe:sub_w1' })).toEqual({
      subject: `Domain order closed by take offline: ${DOMAIN}`,
      lines: [
        'The owner took the site offline (or deleted the account) while this paid custom domain order was still waiting to be set up.',
        'The order is closed. The next domain sweep cancels the $39 subscription and refunds it in full, and the orders inbox gets "Domain order void". Do not buy the name.',
        'The server sends the owner no email about this refund.',
        `Domain: ${DOMAIN}`,
        `Site: ${SLUG}`,
        'Subscription: sub_w1',
      ],
    });
  });

  it('switch off: no alert hook call, refunded by the sweep and left detached (as before)', async () => {
    const w = await orderWorld();
    expect((await w.order()).status).toBe(202);
    await w.takeOffline();
    expect(w.onOrderClosed).not.toHaveBeenCalled();
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.row().refunded_at).toBeTruthy();
  });

  it('switch on: the owner is alerted once when the removal closes the order (not for a connected domain, not on a repeat, a failing alert never fails it)', async () => {
    keepOn();
    const w = await orderWorld();
    await w.order();
    w.onOrderClosed.mockRejectedValueOnce(new Error('mail down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(w.takeOffline()).resolves.toBeUndefined();
    expect(w.onOrderClosed).toHaveBeenCalledTimes(1);
    expect(w.onOrderClosed.mock.calls[0][0]).toMatchObject({ original_transaction_id: 'stripe:sub_w1', domain: DOMAIN, state: 'detached', failure_reason: OWNER_REMOVED });
    await w.takeOffline();
    expect(w.onOrderClosed).toHaveBeenCalledTimes(1);
    const c = world({ hand: true });
    const spy = vi.fn(async () => {});
    await releaseDomainsForRemoval(SLUG, { ...c.flow, onOrderClosed: spy });
    expect(spy).not.toHaveBeenCalled();
  });

  it('switch on: a publish before the sweep never lifts the waiting order; it is refunded once, the orders inbox told, then freed: status refunded, the same name can be ordered again', async () => {
    keepOn();
    const w = await orderWorld();
    await w.order();
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG); // the owner published again before the sweep ran
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    await w.sweep();
    expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
    expect(w.fm.toOrders().filter((s) => /^Domain order void/.test(s.mail.subject))).toHaveLength(1);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: OWNER_REMOVED, auto_renew: false });
    expect(w.row().refunded_at).toBeTruthy();
    expect(webStatusBody(w.row())).toMatchObject({ domain: DOMAIN, state: `failed:${OWNER_REMOVED}`, refunded: true, canRetry: false, paidUntil: null, autoRenew: false });
    expect((await webRowFor(SLUG, { flow: { repo: w.repo } }))!.original_transaction_id).toBe('stripe:sub_w1');
    await w.sweep(); await w.sweep();
    expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
    // The name is free again: a new order for it is parked, not refused and refunded as taken.
    const again = await w.order('sub_w2');
    expect(again.status).toBe(202);
    expect(w.row('stripe:sub_w2')).toMatchObject({ state: 'awaiting_setup', domain: DOMAIN });
    expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
  });

  it('switch on: while the orders inbox mail has not gone out the row stays detached (the branch retries), then it is freed', async () => {
    keepOn();
    const w = await orderWorld();
    await w.order();
    await w.sweep(); // order mails
    await w.takeOffline();
    w.fm.state.failFor.add(w.fm.deps.ordersEmail);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached' });
    expect(w.row().refunded_at).toBeTruthy();
    w.fm.state.failFor.clear();
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: OWNER_REMOVED });
    expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
  });
});

describe('H57 review round 2: a retried take offline', () => {
  it('switch on: still says domainOrderCancelled for the order an earlier call closed, until the sweep refunded and freed it', async () => {
    keepOn();
    const { domainFacts } = await import('../../lib/account/nativeRoutes.js');
    const { DOMAIN_SESSION_APP, claimDomainSubscription, domainSig } = await import('../../lib/webDomains.js');
    let now = T0;
    const clock = () => now;
    const repo = fakeDomainsRepo([], clock);
    const sub = {
      id: 'sub_w1', status: 'active', livemode: true, customer: 'cus_cust0001', cancel_at_period_end: false, cancel_at: null, current_period_end: (T0 + 365 * DAY) / 1000,
      metadata: { type: 'domain_purchase', app: DOMAIN_SESSION_APP, domain: DOMAIN, siteId: SLUG, sig: domainSig('test-domain-secret', DOMAIN, SLUG), fulfil: 'manual' },
      items: { data: [{ quantity: 1, price: { id: 'p', currency: 'usd', unit_amount: 3900, recurring: { interval: 'year', interval_count: 1 } } }] },
    };
    const subs: Record<string, any> = { sub_w1: sub };
    const getSubscription = vi.fn(async (id: string) => (subs[id] ? structuredClone(subs[id]) : null));
    const cancelAndRefund = vi.fn(async (id: string) => { subs[id] = { ...subs[id], status: 'canceled', ended_at: Math.floor(now / 1000) }; });
    const reg = fakeRegistrar({ now: clock });
    const flow = {
      repo, vercel: reg.api, contact: null, verifyDomain: vi.fn(), verifySite: vi.fn(),
      payer: makePayer(async () => { throw new Error('no Apple'); }, getSubscription, clock),
      sitePurchase: async () => null, hooks: { onDomainLinked: vi.fn(), onDomainUnlinked: vi.fn() }, now: clock, notifySupport: vi.fn(async () => {}), cancelAndRefund,
    } as unknown as DomainFlowDeps;
    const fm = fakeManual({ getSubscription, isWebAppSite: vi.fn(async () => true), siteLive: vi.fn(async () => true) });
    const env: ManualEnv = { flow, manual: fm.deps, cancelAndRefund: (id) => cancelAndRefund(id), notifySupport: vi.fn(async () => {}) };
    expect((await claimDomainSubscription(structuredClone(sub), { domain: DOMAIN, slug: SLUG, subscriptionId: 'sub_w1' }, false, { flow, cancelAndRefund, notifySupport: vi.fn(async () => {}), manual: fm.deps })).status).toBe(202);
    const facts = () => domainFacts([SLUG], 'web', repo, clock());
    expect(await facts()).toEqual({ domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: true }); // call 1, read before the removal
    await releaseDomainsForRemoval(SLUG, flow); // call 1 closed the order, then its answer was lost (a later step threw, or the client timed out)
    expect(repo.rows.get('stripe:sub_w1')).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    now += 5 * 60_000;
    expect(await facts()).toEqual({ domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: true }); // the retry
    await sweepDomains(flow, { deadline: now + 120_000 }); await sweepManualDomains(env, now + 120_000); // refunded, the orders inbox told, freed
    expect(repo.rows.get('stripe:sub_w1')!.state).toBe('failed');
    expect(cancelAndRefund).toHaveBeenCalledTimes(1);
    expect(await facts()).toEqual({ domainDetached: false, domainReattachesOnPublish: false, domainOrderCancelled: false });
  });

  it('switch on: an order closed more than 30 days ago (the sweep no longer refunds it) is not reported as closed by this call', async () => {
    keepOn();
    const { domainFacts } = await import('../../lib/account/nativeRoutes.js');
    const closed = blankRow({
      original_transaction_id: 'stripe:sub_old', source: 'stripe', site_slug: SLUG, domain: DOMAIN, state: 'detached', failure_reason: OWNER_REMOVED,
      alerts_sent: { 'manual-origin': iso(T0 - 40 * DAY) }, detached_at: iso(T0 - 31 * DAY), created_at: iso(T0 - 40 * DAY), updated_at: iso(T0 - 31 * DAY),
    });
    expect(await domainFacts([SLUG], 'web', fakeDomainsRepo([closed]), T0)).toEqual({ domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: false });
    expect(await domainFacts([SLUG], 'web', fakeDomainsRepo([{ ...closed, detached_at: iso(T0 - 29 * DAY) }]), T0)).toMatchObject({ domainOrderCancelled: true });
    // A connected domain kept by an earlier take offline (linked) is never a closed order.
    expect(await domainFacts([SLUG], 'web', fakeDomainsRepo([{ ...closed, detached_at: iso(T0 - DAY), linked_at: iso(T0 - 90 * DAY), paid_until: iso(T0 + DAY) }]), T0)).toMatchObject({ domainOrderCancelled: false, domainReattachesOnPublish: true });
  });
});

describe('H159: an App Store domain paid again after it lapsed, whose registration expired', () => {
  const OTID = '2000000777';
  const YEAR = 365 * DAY;
  /** Registered at T0 for a year with auto-renew off, lapsed and detached; the clock is `daysAfterExpiry` past the registration's expiry; paid again. */
  function appleWorld(daysAfterExpiry: number, payer: Partial<{ active: boolean; autoRenew: boolean | null }> = {}) {
    let now = T0;
    const clock = () => now;
    const reg = fakeRegistrar({ now: clock });
    reg.seed(DOMAIN, 1, false);
    now = T0 + YEAR + daysAfterExpiry * DAY;
    const repo = fakeDomainsRepo([blankRow({
      original_transaction_id: OTID, source: 'apple', site_slug: SLUG, domain: DOMAIN, state: 'detached', failure_reason: null,
      vercel_bought_at: iso(T0), linked_at: iso(T0), registration_expires_at: iso(T0 + YEAR), detached_at: iso(T0 + YEAR - DAY),
      paid_until: iso(now + YEAR), auto_renew: false, auto_renew_synced: true, payer_checked_at: iso(now),
    })], clock);
    const hooks = { onDomainLinked: vi.fn(async (): Promise<unknown> => 'republished'), onDomainUnlinked: vi.fn(async () => {}) };
    const notifySupport = vi.fn(async (_s: string, _t: string) => {});
    const s = { active: true, autoRenew: true as boolean | null, expiresAt: now + YEAR, revoked: false, ...payer };
    const flow = {
      repo, vercel: reg.api, contact: null, verifyDomain: vi.fn(), verifySite: vi.fn(), payer: vi.fn(async () => s),
      sitePurchase: async () => null, hooks, now: clock, notifySupport,
    } as unknown as DomainFlowDeps;
    return {
      reg, repo, hooks, notifySupport, flow, clock,
      tick: (ms: number) => { now += ms; },
      sweep: async () => { await sweepDomains(flow, { deadline: now + 120_000 }); now += 10 * 60_000; },
      row: () => repo.rows.get(OTID)!,
    };
  }

  it('switch off: unchanged. It waits with renewal off and is reported expired; nothing is asked of Vercel or support', async () => {
    const w = appleWorld(10);
    await w.sweep(); await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: false, last_error: 'registration expired at Vercel; waiting (it may still renew)' });
    expect(statusBody(w.row(), w.clock()).state).toBe('expired');
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalledWith(DOMAIN, true);
    expect(w.notifySupport).not.toHaveBeenCalled();
  });

  it('switch on: Vercel auto-renew back on, support told once to renew it by hand, reported linking with renewing; back live once registered again', async () => {
    keepOn();
    const w = appleWorld(10);
    w.reg.api.setAutoRenew = vi.fn(async (d: string, on: boolean) => { if (d === DOMAIN && on) return; throw new Error('unexpected'); }) as any; // Vercel takes the flag; the name stays expired for now
    await w.sweep();
    expect(w.reg.api.setAutoRenew).toHaveBeenCalledWith(DOMAIN, true);
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true });
    expect(w.row().alerts_sent).toHaveProperty('renew-asked');
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'linking', renewing: true });
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    // An App Store notification between sweeps (refreshFromPayer outside the step) keeps the stored desire on, so no pass turns Vercel off.
    const { applyPayerEvent, syncAutoRenew } = await import('../../lib/ios/domainFlow.js');
    await applyPayerEvent(OTID, 'DID_RENEW', w.flow);
    expect(w.row()).toMatchObject({ auto_renew: true });
    await syncAutoRenew({ ...w.row(), auto_renew_synced: false }, w.flow);
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalledWith(DOMAIN, false);
    const [subject, text] = w.notifySupport.mock.calls[0];
    expect(subject).toBe(`Paid domain expired at the registrar, renew it: ${DOMAIN}`);
    expect(text).toBe(`An App Store custom domain was paid again after it lapsed, but its registration has expired at Vercel (it is not released yet). Auto-renew was turned back on at Vercel. Vercel may not renew an expired name by itself: renew it by hand in Vercel now. Once Vercel shows it registered again, the domain sweep puts it back on the site. If it cannot be renewed, the row is failed 45 days after the expiry and the barber picks another name on the paid slot.\n\nDomain: ${DOMAIN}\nSite: ${SLUG}\nLast known expiry: ${iso(T0 + YEAR)}`);
    // Later sweeps and the 12-hour payer refresh keep it on (never turned off again), and support is not mailed twice.
    w.tick(13 * 3600_000);
    await w.sweep(); await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true });
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalledWith(DOMAIN, false);
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    // Support renews it by hand: the next sweep re-attaches it.
    w.reg.registered.get(DOMAIN)!.expiresAt = w.clock() + YEAR;
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'live', failure_reason: null });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('renew-asked');
    expect(w.hooks.onDomainLinked).toHaveBeenCalledWith(SLUG, DOMAIN);
  });

  it('switch on: the payer turned its own renewal off after paying: the registration is still renewed for the paid period', async () => {
    keepOn();
    const w = appleWorld(10, { autoRenew: false });
    const calls: boolean[] = [];
    w.reg.api.setAutoRenew = vi.fn(async (_d: string, on: boolean) => { calls.push(on); }) as any; // the name stays expired for now
    await w.sweep();
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true });
    expect(calls).toEqual([true, true]); // asked again by each sweep while it waits; never turned off
  });

  it('switch on: a registration really gone (45 days past expiry) is failed registration-expired as before: canRetry, a new name on the paid slot, no Renew', async () => {
    keepOn();
    const w = appleWorld(50);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', auto_renew: false });
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'failed:registration-expired', canRetry: true });
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalledWith(DOMAIN, true);
    expect(w.notifySupport).not.toHaveBeenCalled();
  });

  it('switch on: a website (Stripe) row in the same spot keeps the old wait (legacy and web domains unchanged by H159)', async () => {
    keepOn();
    const w = appleWorld(10);
    const r = w.row();
    w.repo.rows.delete(OTID);
    w.repo.rows.set('stripe:sub_legacy', { ...r, original_transaction_id: 'stripe:sub_legacy', source: 'stripe' });
    await w.sweep();
    expect(w.repo.rows.get('stripe:sub_legacy')).toMatchObject({ state: 'detached', auto_renew: false, last_error: 'registration expired at Vercel; waiting (it may still renew)' });
    expect(w.notifySupport).not.toHaveBeenCalled();
  });
});

describe('H22 review: a hand-set-up name is left alone only while paid; reconnect retries slow down; a new removal resets the clock', () => {
  it('switch on, name at another registrar, still paid: the refresh pass writes nothing at Vercel and keeps the row', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await w.takeOffline();
    w.tick(13 * 3600_000);
    await w.sweep(); await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalled();
  });

  it('switch on, name at another registrar, subscription ended: retired as before (failed, registration-expired), so it does not hold the name', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await w.takeOffline();
    w.subs.sub_k1 = mkSub({ status: 'canceled' });
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', auto_renew: false });
  });

  it('switch on: once support was alerted, a reconnect that keeps failing is tried once a day, not every hour', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    w.hooks.onDomainLinked.mockResolvedValue('site-offline');
    await w.sweep(); // attempt 1, the clock starts
    expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(1);
    w.tick(25 * 3600_000);
    await w.sweep(); // attempt 2; over 24 hours: support alerted
    expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(2);
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    expect(w.row().alerts_sent).toHaveProperty('reconnect-stuck');
    w.tick(2 * 3600_000);
    await w.sweep();
    expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(2); // not hourly any more
    w.tick(22 * 3600_000);
    await w.sweep();
    expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(3);
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
  });

  it('switch on: a removal while a reconnect waits drops its markers, so the next publish starts a fresh clock (no false 24 hour alert)', async () => {
    keepOn();
    let live = false;
    const w = world({ hand: true, siteLive: async () => live });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    await w.sweep();
    expect(w.row().alerts_sent).toHaveProperty('seen:reconnect');
    await w.takeOffline();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('seen:reconnect');
    expect(w.row().alerts_sent).toHaveProperty('manual-origin'); // other markers kept
    w.tick(30 * 3600_000);
    await w.repo.liftOwnerRemoved!(SLUG);
    await w.sweep();
    expect(w.notifySupport).not.toHaveBeenCalled();
    live = true;
    w.tick(3600_000);
    await w.sweep();
    expect(w.row().state).toBe('manual_live');
  });
});

describe('H56 review round 1: kept rows, unpaid hand-set-up names, the reconnect undo, H159 owner-removed rows, slotPaid', () => {
  it('switch on: a kept domain whose paid period is over does not hide a newer refused and refunded order in the panel', async () => {
    keepOn();
    const now = Date.now();
    const repo = fakeDomainsRepo([
      blankRow({ original_transaction_id: 'stripe:old', source: 'stripe', site_slug: SLUG, domain: 'old.com', state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: iso(now - 400 * DAY), linked_at: iso(now - 390 * DAY), paid_until: iso(now - 5 * DAY), auto_renew: false, updated_at: iso(now - 5 * DAY) }),
      blankRow({ original_transaction_id: 'stripe:new', source: 'stripe', site_slug: SLUG, domain: 'new.com', state: 'failed', failure_reason: 'taken', refunded_at: iso(now - DAY), updated_at: iso(now - DAY) }),
    ]);
    const panel = { authorize: async () => ({ ok: true, target: SLUG, actor: 'web-user', userId: 'u1' } as any), flow: { repo }, getSubscription: vi.fn(async () => null) } as unknown as PanelDeps;
    expect((await webRowFor(SLUG, { flow: { repo } }))!.original_transaction_id).toBe('stripe:new');
    expect((await webDomainPanelStatus({ siteId: SLUG }, 'Bearer t', panel)).body).toMatchObject({ domain: 'new.com', state: 'failed:taken', refunded: true });
    // Still paid: the kept one wins (as before this fix).
    await repo.update('stripe:old', null, { paid_until: iso(now + 100 * DAY) });
    expect((await webRowFor(SLUG, { flow: { repo } }))!.original_transaction_id).toBe('stripe:old');
  });

  it('switch on, hand-set-up name on the Vercel team: left alone while the renewal is off but paid; once the paid period is over the sweep turns Vercel auto-renew off', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    expect((await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock)).status).toBe(200);
    await w.sweep();
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalled(); // still paid: the registration is not touched
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'canceled', cancel_at_period_end: true, ended_at: (T0 + 200 * DAY) / 1000 });
    await w.sweep();
    expect(w.reg.api.setAutoRenew).toHaveBeenCalledWith(DOMAIN, false);
    expect(w.renewsAtVercel()).toBe(false);
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: false });
    expect(statusBody(w.row(), w.clock()).state).toBe('expired');
  });

  it('switch on, hand-set-up name on the Vercel team: past due turns Vercel auto-renew off, and paying after all turns it back on', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
    await w.sweep();
    expect(w.renewsAtVercel()).toBe(false);
    w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: true });
    expect(w.renewsAtVercel()).toBe(true);
    expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
  });

  it('switch on: DNS pending left the name on the project, then the subscription is cancelled: the next sweep takes it off again', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    (w.reg.api.domainConfig as any).mockResolvedValue({ misconfigured: true });
    await w.sweep();
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    expect(w.row().alerts_sent).toHaveProperty('reconnect-on-project');
    w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000) });
    await w.sweep();
    expect(w.onProject()).toEqual([]);
    expect(w.row()).toMatchObject({ state: 'detached' });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
    // Round 3: the "already off the project" ended mail goes out only once the name really is off it.
    expect(w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject))).toHaveLength(0);
    for (let i = 0; i < 3; i++) { w.tick(13 * 3600_000); await w.sweep(); }
    expect(w.onProject()).toEqual([]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
    expect(w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject)).map((x) => x.mail.subject)).toEqual([`Domain period ended: ${DOMAIN} - do not renew it`]);
  });

  it('switch on: DNS pending left the name on the project, then the paid period ran out (renewal was off): the next sweep takes it off again', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    expect((await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock)).status).toBe(200);
    await w.repo.liftOwnerRemoved!(SLUG);
    (w.reg.api.domainConfig as any).mockResolvedValue({ misconfigured: true });
    await w.sweep();
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'canceled', cancel_at_period_end: true, ended_at: (T0 + 200 * DAY) / 1000 });
    await w.sweep();
    expect(w.onProject()).toEqual([]);
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
  });

  it('switch on, name at another registrar: an unpaid row is not retired while a reconnect attempt may have left the name on the project; off the project first, retired after', async () => {
    keepOn();
    let live = true;
    const w = world({ hand: true, outside: true, siteLive: async () => live });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    (w.reg.api.domainConfig as any).mockResolvedValue({ misconfigured: true });
    await w.sweep();
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    live = false; // no attempt (so no payer read) for a while
    w.tick(13 * 3600_000);
    w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000) });
    await w.sweep(); // the refresh pass sees the cancel first; the row is kept until the web pass took the name off
    expect(w.onProject()).toEqual([]);
    expect(w.row().state).toBe('detached');
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(w.onProject()).toEqual([]);
  });

  it('switch on: the Mark live checks find the subscription ended after the first payer read: off the project again, never manual_live', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    let reads = 0;
    w.getSubscription.mockImplementation(async () => (++reads === 1 ? mkSub() : mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000) })));
    await w.sweep();
    expect(reads).toBeGreaterThanOrEqual(2);
    expect(w.onProject()).toEqual([]);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
  });

  it('switch on: the public base after the republish must be the domain: a mismatch keeps it linking (retried), a match makes it manual_live', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    w.fm.deps.resolveBase = vi.fn(async () => `https://${SLUG}.vercel.app`);
    await w.sweep();
    expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(1);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(statusBody(w.row(), w.clock()).state).toBe('linking');
    w.fm.deps.resolveBase = vi.fn(async () => `https://${DOMAIN}/`);
    w.tick(3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
  });

  it('switch on: a take offline between the first read and the lease: re-read under the lease, nothing attached', async () => {
    keepOn();
    const box: { w?: ReturnType<typeof world> } = {};
    const w = world({ hand: true, siteLive: async () => { await box.w!.takeOffline(); return true; } });
    box.w = w;
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.onProject()).toEqual([]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
  });

  it('switch on: a lifted row whose paid period is over is not put back, even while Stripe still reads active', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    await w.repo.update(KEY, null, { paid_until: iso(T0 - DAY) });
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(w.onProject()).toEqual([]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
  });

  it('switch on: no renewal reminder for a disconnected hand-set-up domain whose paid period is already over', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.update(KEY, null, { paid_until: iso(T0 - DAY) });
    await w.sweep(); await w.sweep();
    expect(w.fm.toOrders().filter((x) => /^Domain renewal due/.test(x.mail.subject))).toHaveLength(0);
  });

  it('switch on: canTurnOffRenewal is false when the subscription has a cancel date (cancel_at)', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    w.subs.sub_k1 = mkSub({ cancel_at: (T0 + 100 * DAY) / 1000 });
    expect((await webDomainPanelStatus({ siteId: SLUG }, 'Bearer t', w.panel)).body).toMatchObject({ state: 'disconnected', canTurnOffRenewal: false });
  });
});

describe('H159 review round 1: owner-removed rows, a failing auto-renew write, slotPaid', () => {
  const OTID = '2000000777';
  const YEAR = 365 * DAY;
  function appleWorld(daysAfterExpiry: number, payer: Partial<{ active: boolean; autoRenew: boolean | null; expiresAt: number }> = {}) {
    let now = T0;
    const clock = () => now;
    const reg = fakeRegistrar({ now: clock });
    reg.seed(DOMAIN, 1, false);
    now = T0 + YEAR + daysAfterExpiry * DAY;
    const repo = fakeDomainsRepo([blankRow({
      original_transaction_id: OTID, source: 'apple', site_slug: SLUG, domain: DOMAIN, state: 'detached', failure_reason: null,
      vercel_bought_at: iso(T0), linked_at: iso(T0), registration_expires_at: iso(T0 + YEAR), detached_at: iso(T0 + YEAR - DAY),
      paid_until: iso(now + YEAR), auto_renew: false, auto_renew_synced: true, payer_checked_at: iso(now),
    })], clock);
    const hooks = { onDomainLinked: vi.fn(async (): Promise<unknown> => 'republished'), onDomainUnlinked: vi.fn(async () => {}) };
    const notifySupport = vi.fn(async (_s: string, _t: string) => {});
    const s = { active: true, autoRenew: true as boolean | null, expiresAt: now + YEAR, revoked: false, ...payer };
    const flow = {
      repo, vercel: reg.api, contact: null, verifyDomain: vi.fn(), verifySite: vi.fn(), payer: vi.fn(async () => s),
      sitePurchase: async () => null, hooks, now: clock, notifySupport,
    } as unknown as DomainFlowDeps;
    return {
      reg, repo, hooks, notifySupport, flow, clock, s,
      tick: (ms: number) => { now += ms; },
      sweep: async () => { await sweepDomains(flow, { deadline: now + 120_000 }); now += 10 * 60_000; },
      row: () => repo.rows.get(OTID)!,
    };
  }

  it('switch on: an explicit claim on a row its owner removed keeps the old wait (nothing asked, nothing turned on); once a publish lifts the mark the sweep asks for the renewal', async () => {
    keepOn();
    const w = appleWorld(10);
    await w.repo.update(OTID, null, { failure_reason: OWNER_REMOVED });
    const { advanceSlot } = await import('../../lib/ios/domainFlow.js');
    const r = await advanceSlot(OTID, w.s, w.flow);
    expect(r.status).toBe(202);
    expect(r.body).toMatchObject({ state: 'expired' });
    expect(r.body).not.toHaveProperty('renewing');
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalledWith(DOMAIN, true);
    expect(w.notifySupport).not.toHaveBeenCalled();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: false, last_error: 'registration expired at Vercel; waiting (it may still renew)' });
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.reg.api.setAutoRenew).not.toHaveBeenCalledWith(DOMAIN, true);
    expect(w.notifySupport).not.toHaveBeenCalled();
    await w.repo.clearOwnerRemoved(SLUG); // the app's publish lifts the owner's removal
    await w.sweep();
    expect(w.reg.api.setAutoRenew).toHaveBeenCalledWith(DOMAIN, true);
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'linking', renewing: true });
  });

  it('switch on: turning Vercel auto-renew back on fails: support is told so, the row still wants it on, and the next sweep asks Vercel again', async () => {
    keepOn();
    const w = appleWorld(10);
    const real = w.reg.api.setAutoRenew;
    w.reg.api.setAutoRenew = vi.fn(async () => { throw new Error('vercel 500'); }) as any;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true });
    expect(w.row().alerts_sent).toHaveProperty('renew-asked');
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'linking', renewing: true });
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    expect(w.notifySupport.mock.calls[0][1]).toBe(`An App Store custom domain was paid again after it lapsed, but its registration has expired at Vercel (it is not released yet). Turning auto-renew back on at Vercel failed; the sweep retries it every 10 minutes. Vercel may not renew an expired name by itself: renew it by hand in Vercel now. Once Vercel shows it registered again, the domain sweep puts it back on the site. If it cannot be renewed, the row is failed 45 days after the expiry and the barber picks another name on the paid slot.\n\nDomain: ${DOMAIN}\nSite: ${SLUG}\nLast known expiry: ${iso(T0 + YEAR)}`);
    w.reg.api.setAutoRenew = real;
    await w.sweep();
    expect(w.reg.api.setAutoRenew).toHaveBeenCalledWith(DOMAIN, true);
    expect(w.reg.registered.get(DOMAIN)!.renew).toBe(true);
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
  });

  it('switch on: the name gone on a paid slot answers slotPaid true', async () => {
    keepOn();
    const w = appleWorld(50);
    await w.sweep();
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'failed:registration-expired', canRetry: true, slotPaid: true });
  });

  it('switch on: an unpaid lapsed domain retired 45 days after its expiry answers slotPaid false; switch off: no slotPaid', async () => {
    for (const on of [true, false]) {
      vi.unstubAllEnvs();
      if (on) keepOn();
      const w = appleWorld(50, { active: false, autoRenew: false, expiresAt: T0 + YEAR });
      await w.repo.update(OTID, null, { paid_until: iso(T0 + YEAR) });
      w.tick(13 * 3600_000);
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
      const b = statusBody(w.row(), w.clock());
      expect(b).toMatchObject({ state: 'failed:registration-expired', canRetry: true });
      if (on) expect(b.slotPaid).toBe(false);
      else expect(b).not.toHaveProperty('slotPaid');
    }
  });

  it('switch on: a website (Stripe) row never carries slotPaid', () => {
    keepOn();
    const b = statusBody(blankRow({ original_transaction_id: 'stripe:x', source: 'stripe', site_slug: SLUG, domain: DOMAIN, state: 'failed', failure_reason: 'registration-expired', paid_until: iso(T0 + DAY) }), T0);
    expect(b).not.toHaveProperty('slotPaid');
  });

  it('switch on (round 2): the site taken offline after the renewal was asked: expired again (not renewing), and the next payer refresh turns Vercel auto-renew off', async () => {
    keepOn();
    const w = appleWorld(10);
    await w.sweep();
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'linking', renewing: true });
    expect(w.reg.registered.get(DOMAIN)!.renew).toBe(true);
    await releaseDomainsForRemoval(SLUG, w.flow);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.row().alerts_sent).toHaveProperty('renew-asked'); // a removal drops only the reconnect markers
    const b = statusBody(w.row(), w.clock());
    expect(b.state).toBe('expired');
    expect(b).not.toHaveProperty('renewing');
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: false });
    expect(w.reg.api.setAutoRenew).toHaveBeenLastCalledWith(DOMAIN, false);
    expect(w.reg.registered.get(DOMAIN)!.renew).toBe(false);
  });

  it('switch on (round 2): the step that asks for the renewal stores auto_renew_synced false when turning Vercel auto-renew on failed, true when it worked', async () => {
    // At the step itself: advance() ends with syncAutoRenew, which marks an expired (not owned) name synced without a write either way.
    keepOn();
    const { step } = await import('../../lib/ios/domainFlow.js');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = appleWorld(10);
    failing.reg.api.setAutoRenew = vi.fn(async () => { throw new Error('vercel 500'); }) as any;
    expect((await step(failing.row(), failing.flow, { payer: failing.s })).next).toBe('wait');
    expect(failing.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: false });
    expect(failing.row().alerts_sent).toHaveProperty('renew-asked');
    const working = appleWorld(10);
    expect((await step(working.row(), working.flow, { payer: working.s })).next).toBe('wait');
    expect(working.reg.api.setAutoRenew).toHaveBeenCalledWith(DOMAIN, true);
    expect(working.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: true });
  });
});

describe('H56 review round 2: the take-offline outcome, the ended mail, Stripe retries, reminders while lifted, small branches', () => {
  const ended = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject));
  const renewalDue = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain renewal due/.test(x.mail.subject));
  const keptRow = (over: Partial<DomainRow>) => blankRow({
    original_transaction_id: KEY, source: 'stripe', site_slug: SLUG, domain: DOMAIN, state: 'detached', failure_reason: OWNER_REMOVED,
    linked_at: iso(T0 - 90 * DAY), auto_renew: false, ...over,
  });

  it('switch on: a kept domain whose paid period is over is not promised back on publish (it reads expired); still paid, it is', async () => {
    keepOn();
    const { domainFacts } = await import('../../lib/account/nativeRoutes.js');
    for (const reason of [OWNER_REMOVED, OWNER_REPUBLISHED]) {
      for (const bought of [null, iso(T0 - 100 * DAY)]) {
        const over = keptRow({ failure_reason: reason, vercel_bought_at: bought, paid_until: iso(T0 - 5 * DAY) });
        expect(await domainFacts([SLUG], 'web', fakeDomainsRepo([over]), T0)).toEqual({ domainDetached: true, domainReattachesOnPublish: false, domainOrderCancelled: false });
        expect(statusBody(over, T0).state).toBe('expired');
        const paid = { ...over, paid_until: iso(T0 + 5 * DAY) };
        expect(await domainFacts([SLUG], 'web', fakeDomainsRepo([paid]), T0)).toEqual({ domainDetached: true, domainReattachesOnPublish: true, domainOrderCancelled: false });
        expect(statusBody(paid, T0).state).toBe(reason === OWNER_REMOVED ? 'disconnected' : 'linking');
      }
    }
  });

  it('switch on: a hand-set-up domain put back live by the older machine path (linked, never bought by it) is promised back, as the panel says', async () => {
    keepOn();
    const { domainFacts } = await import('../../lib/account/nativeRoutes.js');
    const repo = fakeDomainsRepo([blankRow({
      original_transaction_id: KEY, source: 'stripe', site_slug: SLUG, domain: DOMAIN, state: 'live', vercel_bought_at: null,
      linked_at: iso(T0 - 90 * DAY), paid_until: iso(T0 + 200 * DAY), auto_renew: true,
    })], () => T0);
    expect(await domainFacts([SLUG], 'web', repo, T0)).toEqual({ domainDetached: true, domainReattachesOnPublish: true, domainOrderCancelled: false });
    await releaseDomainsForRemoval(SLUG, { repo, vercel: fakeRegistrar({ now: () => T0 }).api, now: () => T0 });
    expect(statusBody(repo.rows.get(KEY)!, T0)).toMatchObject({ state: 'disconnected', canReconnect: true, canTurnOffRenewal: true });
    await repo.liftOwnerRemoved!(SLUG);
    expect(repo.rows.get(KEY)!.failure_reason).toBe(OWNER_REPUBLISHED);
  });

  for (const outside of [true, false]) {
    it(`switch on, hand-set-up name ${outside ? 'at another registrar' : 'on the Vercel team'}: renewal off, then the period ended: the orders inbox is told once to stop renewing the name`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await w.takeOffline();
      expect((await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock)).status).toBe(200);
      await w.sweep();
      expect(ended(w)).toHaveLength(0);
      w.tick(201 * DAY);
      w.subs.sub_k1 = mkSub({ status: 'canceled', cancel_at_period_end: true, ended_at: (T0 + 200 * DAY) / 1000 });
      await w.sweep();
      const mails = ended(w);
      expect(mails).toHaveLength(1);
      // Round 3: the kept variant. The take offline already took the name off the project and the sweep closes the row by itself, so the mail
      // asks for nothing else (no "remove it from the project", no Mark ended link: that page answers "Not live" for a row that is not manual_live).
      expect(mails[0].mail.subject).toBe(`Domain period ended: ${DOMAIN} - do not renew it`);
      expect(mails[0].mail.text).toBe([
        `The subscription for ${DOMAIN} is no longer active, so the paid period is over.`,
        `${DOMAIN} is already off Vercel project ${projectFor(SLUG)} (its owner took the site offline), and the order closes by itself.`,
        '',
        'What to do:',
        'Do not renew the registration at your registrar.',
        '',
        `Domain: ${DOMAIN}`,
        'Vercel quote: not available at Vercel (taken, or already on the team), $11.25 first year, $11.25 renewal',
        'Customer: shop@customer.test (Fresh Cuts)',
        `Site: ${SLUG}`,
        `Current address: https://${SLUG}.vercel.app`,
        `Vercel project: ${projectFor(SLUG)}`,
        `Project domains: https://vercel.com/team-x/${projectFor(SLUG)}/settings/domains`,
        'Stripe subscription: sub_k1 https://dashboard.stripe.com/subscriptions/sub_k1',
        'Stripe customer: cus_k1 https://dashboard.stripe.com/customers/cus_k1',
        `Paid: $39.00 for one year (to ${iso(T0 + 200 * DAY).replace('T', ' ').replace(/\.\d+Z$/, '')} UTC)`,
        `Ordered: ${iso(T0 - 100 * DAY).replace('T', ' ').replace(/\.\d+Z$/, '')} UTC`,
      ].join('\n'));
      expect(mails[0].mail.text).not.toMatch(/domain-action|Mark ended|Remove |close the order by hand|republish/i);
      expect(w.onProject()).toEqual([]);
      expect(w.row().alerts_sent).toHaveProperty('kept-ended');
      expect(w.row().alerts_sent).toHaveProperty('ended');
      // Retired at once when the name is not on the team (as before); a name on the team stays until it is gone (as before).
      expect(w.row()).toMatchObject(outside ? { state: 'failed', failure_reason: 'registration-expired' } : { state: 'detached', failure_reason: OWNER_REMOVED });
      for (let i = 0; i < 3; i++) { w.tick(13 * 3600_000); await w.sweep(); }
      expect(ended(w)).toHaveLength(1);
    });
  }

  it('switch on, name at another registrar: a subscription Stripe no longer has is treated as ended (retired, the orders inbox told)', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await w.takeOffline();
    delete w.subs.sub_k1;
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(ended(w)).toHaveLength(1);
  });

  it('no ended mail with the switch off (retired as before), nor for a kept domain the domain machine bought (it handles its own registration)', async () => {
    const off = world({ hand: true, outside: true });
    await off.takeOffline();
    off.subs.sub_k1 = mkSub({ status: 'canceled' });
    off.tick(13 * 3600_000);
    await off.sweep();
    expect(off.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(off.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
    expect(ended(off)).toHaveLength(0);
    keepOn();
    const machine = world();
    await machine.takeOffline();
    machine.subs.sub_k1 = mkSub({ status: 'canceled' });
    machine.tick(13 * 3600_000);
    await machine.sweep(); await machine.sweep();
    expect(machine.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
    expect(ended(machine)).toHaveLength(0);
  });

  it('stripePayerStatus: ended only for a subscription that has really ended (the key is absent otherwise)', () => {
    const base = { status: 'active', current_period_end: 2000 };
    expect(stripePayerStatus(base, 0)).not.toHaveProperty('ended');
    // Round 4: 'unpaid' is not ended (paying its open invoice makes it active again); it has its own key, unpaid (the round 4 tests).
    for (const status of ['past_due', 'unpaid', 'incomplete', 'trialing', 'paused', '']) expect(stripePayerStatus({ ...base, status }, 0)).not.toHaveProperty('ended');
    for (const status of ['canceled', 'incomplete_expired']) expect(stripePayerStatus({ ...base, status }, 0)).toMatchObject({ active: false, ended: true });
  });

  for (const retrying of ['past_due']) { // round 3: 'unpaid' is no longer retrying (it ends the domain): see the round 3 tests
    it(`switch on, name at another registrar: while Stripe still retries (${retrying}) it is kept (reads expired); paid after all it is disconnected again and comes back on publish`, async () => {
      keepOn();
      const w = world({ hand: true, outside: true });
      await w.takeOffline();
      w.tick(201 * DAY);
      w.subs.sub_k1 = mkSub({ status: retrying, current_period_end: (T0 + 565 * DAY) / 1000 });
      await w.sweep();
      w.tick(13 * 3600_000);
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
      expect(statusBody(w.row(), w.clock()).state).toBe('expired');
      expect(ended(w)).toHaveLength(0);
      w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 }); // the retried card went through
      w.tick(13 * 3600_000);
      await w.sweep();
      expect(w.row().paid_until).toBe(iso(T0 + 565 * DAY));
      expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'disconnected', canReconnect: true });
      await w.repo.liftOwnerRemoved!(SLUG);
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
    });
  }

  it('switch on, name at another registrar: past due and then cancelled: retired once it has really ended, and the orders inbox is told', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
    await w.sweep();
    expect(w.row().state).toBe('detached');
    w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000), current_period_end: (T0 + 565 * DAY) / 1000 });
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(ended(w)).toHaveLength(1);
  });

  for (const outside of [true, false]) {
    it(`switch on, name ${outside ? 'at another registrar' : 'on the Vercel team'}: a lifted domain whose reconnect is stuck still gets the renewal reminder 30 days before it renews`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await w.takeOffline();
      await w.repo.liftOwnerRemoved!(SLUG);
      (w.reg.api.domainConfig as any).mockResolvedValue({ misconfigured: true });
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
      expect(renewalDue(w)).toHaveLength(0);
      w.tick(175 * DAY);
      await w.sweep(); await w.sweep();
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
      const due = renewalDue(w);
      expect(due).toHaveLength(1);
      expect(due[0].mail.subject).toBe(`Domain renewal due: ${DOMAIN} renews ${iso(T0 + 200 * DAY).slice(0, 10)}`);
    });
  }

  for (const lifted of [false, true]) {
    it(`switch on: no renewal reminder for a ${lifted ? 'lifted' : 'disconnected'} hand-set-up domain whose renewal was turned off, even inside the 30 days`, async () => {
      keepOn();
      const w = world({ hand: true });
      await w.takeOffline();
      expect((await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', w.panel, w.clock)).status).toBe(200);
      if (lifted) {
        await w.repo.liftOwnerRemoved!(SLUG);
        (w.reg.api.domainConfig as any).mockResolvedValue({ misconfigured: true }); // stays off the website
      }
      w.tick(175 * DAY);
      await w.sweep(); await w.sweep();
      expect(w.row()).toMatchObject({ state: 'detached', auto_renew: false, failure_reason: lifted ? OWNER_REPUBLISHED : OWNER_REMOVED });
      expect(renewalDue(w)).toHaveLength(0);
      expect(Object.keys(w.row().alerts_sent ?? {}).filter((k) => k.startsWith('renewal-due:'))).toEqual([]);
    });
  }

  it('switch on: cancel-renewal racing a take offline stores the customer\'s choice on the kept row', async () => {
    keepOn();
    const w = world();
    let raced = false;
    const racing = {
      ...w.repo,
      update: async (otid: string, from: any, patch: any, where?: any) => {
        if (!raced) { raced = true; await w.takeOffline(); return null; } // the row moved to kept detached between the read and the write
        return w.repo.update(otid, from, patch, where);
      },
    } as typeof w.repo;
    const r = await webDomainRenewal('cancel-renewal', { siteId: SLUG }, 'Bearer t', { ...w.panel, flow: { repo: racing, now: w.clock } }, w.clock);
    expect(r.status).toBe(200);
    expect(raced).toBe(true);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: false, auto_renew_synced: false });
    expect(w.row().alerts_sent).toHaveProperty('renewal-off-customer');
    expect(r.body).toMatchObject({ state: 'disconnected', autoRenew: false });
  });

  it('switch on: the status action answers canTurnOffRenewal false when Stripe no longer has the domain subscription', async () => {
    keepOn();
    const w = world();
    await w.takeOffline();
    expect(w.row().auto_renew).toBe(true); // the row alone would say true
    w.getSubscription.mockResolvedValue(null);
    expect((await webDomainPanelStatus({ siteId: SLUG }, 'Bearer t', w.panel)).body).toMatchObject({ state: 'disconnected', canTurnOffRenewal: false });
  });
});

describe('H56 review round 3: the take-offline outcome matches the status after it; an unpaid subscription holds the kept domain (round 4/5)', () => {
  const ended = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject));

  it('switch on: domainReattachesOnPublish is true exactly when the domain reads disconnected after the take offline (and linking after a publish)', async () => {
    keepOn();
    const { domainFacts } = await import('../../lib/account/nativeRoutes.js');
    const kinds: Record<string, Partial<DomainRow>> = {
      'hand-set-up, marked live': { state: 'manual_live', vercel_bought_at: null },
      'bought by the domain machine': { state: 'live', vercel_bought_at: iso(T0 - 100 * DAY) },
      'hand-set-up, put back by the older machine path': { state: 'live', vercel_bought_at: null },
    };
    const pays: Record<string, Partial<DomainRow>> = {
      paid: { paid_until: iso(T0 + 5 * DAY) },
      'period over': { paid_until: iso(T0 - 3 * DAY) },
      revoked: { paid_until: iso(T0 + 5 * DAY), revoked_at: iso(T0 - DAY) },
      'no paid_until': { paid_until: null },
    };
    for (const [kind, k] of Object.entries(kinds)) {
      for (const [pay, p] of Object.entries(pays)) {
        const label = `${kind}, ${pay}`;
        const repo = fakeDomainsRepo([blankRow({
          original_transaction_id: KEY, source: 'stripe', site_slug: SLUG, domain: DOMAIN, linked_at: iso(T0 - 90 * DAY), auto_renew: true, ...k, ...p,
        })], () => T0);
        const facts = await domainFacts([SLUG], 'web', repo, T0);
        await releaseDomainsForRemoval(SLUG, { repo, vercel: fakeRegistrar({ now: () => T0 }).api, now: () => T0 });
        const offline = statusBody(repo.rows.get(KEY)!, T0).state;
        await repo.liftOwnerRemoved!(SLUG);
        const published = statusBody(repo.rows.get(KEY)!, T0).state;
        expect(facts.domainReattachesOnPublish, label).toBe(pay === 'paid');
        expect(offline, label).toBe(pay === 'paid' ? 'disconnected' : 'expired');
        expect(published, label).toBe(pay === 'paid' ? 'linking' : 'expired');
      }
    }
  });

  for (const outside of [true, false]) {
    it(`switch on, hand-set-up name ${outside ? 'at another registrar' : 'on the Vercel team'}: a renewal that ends 'unpaid' (Stripe stopped retrying): the kept domain is held and the orders inbox is not told (round 4: not retired, it may still be paid; round 5: no "do not renew it" mail while it may still be paid)`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await w.takeOffline();
      w.tick(201 * DAY);
      w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
      expect(ended(w)).toHaveLength(0); // past due: Stripe is still retrying
      w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 565 * DAY) / 1000 });
      w.tick(13 * 3600_000);
      await w.sweep();
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended'); // round 5: unpaid is not ended
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED }); // round 4: held at either registrar while unpaid
      expect(statusBody(w.row(), w.clock()).state).toBe('expired');
      if (!outside) expect(w.renewsAtVercel()).toBe(false);
      for (let i = 0; i < 3; i++) { w.tick(13 * 3600_000); await w.sweep(); }
      expect(ended(w)).toEqual([]); // round 5: the kept mail says the order closes by itself, which is not true while it may still be paid
      expect(w.onProject()).toEqual([]);
    });
  }
});

describe('H56 review round 4: an unpaid subscription paid again is not ended (not retired, no stale ended mark)', () => {
  const ordersEnded = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject)).map((x) => x.mail.subject);
  const KEPT_SUBJECT = `Domain period ended: ${DOMAIN} - do not renew it`;
  const CONNECTED_SUBJECT = `Domain period ended: ${DOMAIN} - detach it`;
  /** Take offline, then the renewal fails: past due, then unpaid (Stripe stopped retrying). */
  async function unpaidKept(w: ReturnType<typeof world>) {
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
    await w.sweep();
    w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 565 * DAY) / 1000 });
    w.tick(13 * 3600_000);
    await w.sweep();
  }

  it('stripePayerStatus: unpaid is told apart from ended (its own key; ended only once it is really over)', () => {
    const base = { status: 'active', current_period_end: 2000 };
    expect(stripePayerStatus({ ...base, status: 'unpaid' }, 0)).toMatchObject({ active: false, unpaid: true });
    expect(stripePayerStatus({ ...base, status: 'unpaid' }, 0)).not.toHaveProperty('ended');
    for (const status of ['active', 'past_due', 'canceled', 'incomplete_expired', 'incomplete', 'trialing', 'paused', '']) {
      expect(stripePayerStatus({ ...base, status }, 0), status).not.toHaveProperty('unpaid');
    }
  });

  for (const outside of [true, false]) {
    const where = outside ? 'at another registrar' : 'on the Vercel team';
    it(`switch on, hand-set-up name ${where}: unpaid keeps the row and tells nobody to stop renewing; paid again it is disconnected with no ended mark, comes back on publish, and a later real end mails once`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await unpaidKept(w);
      // Unpaid: the row is kept (not retired), it reads expired. Round 5: no ended mark and no "do not renew it" mail (it may still be paid).
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
      expect(statusBody(w.row(), w.clock()).state).toBe('expired');
      expect(ordersEnded(w)).toEqual([]);
      if (!outside) expect(w.renewsAtVercel()).toBe(false);
      w.tick(13 * 3600_000); await w.sweep(); await w.sweep();
      expect(w.row().state).toBe('detached');
      expect(ordersEnded(w)).toEqual([]);
      // The barber pays the open invoice: active again.
      w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
      w.tick(13 * 3600_000);
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, paid_until: iso(T0 + 565 * DAY), auto_renew: true });
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('ended');
      expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'disconnected', canReconnect: true });
      if (!outside) expect(w.renewsAtVercel()).toBe(true);
      await w.repo.liftOwnerRemoved!(SLUG);
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('ended');
      expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
      // Later it really ends: the connected domain's ended mail goes out (detach it), once.
      w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000), current_period_end: (T0 + 565 * DAY) / 1000 });
      for (let i = 0; i < 4; i++) { w.tick(13 * 3600_000); await w.sweep(); }
      expect(ordersEnded(w)).toEqual([CONNECTED_SUBJECT]);
    });

    it(`switch on, hand-set-up name ${where}: ended marks an earlier read left (a payer failure read as ended), then paid again by a Stripe event (no sweep in between): the marks are cleared there too`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await unpaidKept(w);
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended'); // round 5: unpaid itself leaves no ended mark
      const t = iso(w.clock());
      await w.repo.update(KEY, null, { alerts_sent: { ...(w.row().alerts_sent ?? {}), 'kept-ended': t, ended: t } });
      w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
      expect(await applyPayerEvent(KEY, 'customer.subscription.updated', w.flow)).toEqual({ ok: true });
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, paid_until: iso(T0 + 565 * DAY) });
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('ended');
      expect(w.row().alerts_sent).toHaveProperty('manual-origin'); // other markers are kept
      expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
    });

    it(`switch on, hand-set-up name ${where}: unpaid twice (paid in between): kept both times, the orders inbox is never told to stop renewing it`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await unpaidKept(w);
      w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
      w.tick(13 * 3600_000); await w.sweep();
      expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
      w.tick(366 * DAY);
      w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 930 * DAY) / 1000 });
      w.tick(13 * 3600_000); await w.sweep(); await w.sweep();
      expect(w.row().state).toBe('detached');
      expect(ordersEnded(w)).toEqual([]);
    });

    it(`switch on, hand-set-up name ${where}: unpaid and then cancelled: the orders inbox is told once, at the cancel; retired once it has really ended`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await unpaidKept(w);
      expect(ordersEnded(w)).toEqual([]); // round 5: not while it is only unpaid
      w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000), current_period_end: (T0 + 565 * DAY) / 1000 });
      for (let i = 0; i < 3; i++) { w.tick(13 * 3600_000); await w.sweep(); }
      expect(w.row()).toMatchObject(outside ? { state: 'failed', failure_reason: 'registration-expired' } : { state: 'detached', failure_reason: OWNER_REMOVED });
      expect(ordersEnded(w)).toEqual([KEPT_SUBJECT]);
      expect(w.onProject()).toEqual([]);
    });
  }
});

describe('H22 review round 4: a kept hand-set-up domain paid again after the site got another domain is never put back on it', () => {
  const OTHER = 'newcuts.com';
  const OTHER_KEY = 'stripe:sub_n2';
  const TAKEN_SUBJECT = `Domain not reconnected, the site has another domain: ${DOMAIN}`;
  const supportSubjects = (w: ReturnType<typeof world>) => w.notifySupport.mock.calls.map((c) => c[0]);
  const addedNames = (w: ReturnType<typeof world>) => (w.reg.api.addProjectDomain as any).mock.calls.map((c: unknown[]) => c[1]);
  /** The site's second domain B, bought while A was not paid (A read expired): set up and live (manual_live), or still waiting (awaiting_setup). */
  function secondDomain(w: ReturnType<typeof world>, state: 'manual_live' | 'awaiting_setup') {
    const at = iso(w.clock());
    w.subs.sub_n2 = { ...mkSub({ current_period_end: (T0 + 600 * DAY) / 1000 }), id: 'sub_n2' };
    w.repo.rows.set(OTHER_KEY, blankRow({
      original_transaction_id: OTHER_KEY, source: 'stripe', site_slug: SLUG, domain: OTHER, state, vercel_bought_at: null,
      linked_at: state === 'manual_live' ? at : null, dns_ready_at: state === 'manual_live' ? at : null, paid_until: iso(T0 + 600 * DAY),
      auto_renew: true, auto_renew_synced: true, payer_checked_at: at,
      alerts_sent: { 'manual-origin': at, order: at, 'customer-ordered': at, ...(state === 'manual_live' ? { 'customer-live': at } : {}) },
      created_at: at, updated_at: at,
    }));
    if (state === 'manual_live') { void w.reg.api.addProjectDomain(projectFor(SLUG), OTHER); void w.reg.api.addProjectDomain(projectFor(SLUG), `www.${OTHER}`, OTHER); }
  }
  /** A kept through a take offline, its renewal past due (it reads expired, so a second domain may be sold), then paid again. */
  async function paidAgainAfterSecond(w: ReturnType<typeof world>, state: 'manual_live' | 'awaiting_setup', via: 'past_due' | 'unpaid') {
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
    await w.sweep();
    if (via === 'unpaid') { w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 565 * DAY) / 1000 }); w.tick(13 * 3600_000); await w.sweep(); }
    expect(statusBody(w.row(), w.clock()).state).toBe('expired');
    expect(await domainSaleRefusal(w.flow, SLUG, OTHER)).toBeNull(); // the sale the finding starts from
    secondDomain(w, state);
    w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 }); // A's card retry (or the open invoice) is paid
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
    await w.repo.liftOwnerRemoved!(SLUG); // the owner publishes again
    expect(w.row().failure_reason).toBe(OWNER_REPUBLISHED);
    (w.reg.api.addProjectDomain as any).mockClear();
    w.hooks.onDomainLinked.mockClear();
  }

  for (const outside of [true, false]) {
    for (const state of ['manual_live', 'awaiting_setup'] as const) {
      for (const via of ['past_due', 'unpaid'] as const) {
        it(`switch on, A ${outside ? 'at another registrar' : 'on the Vercel team'}, B ${state}, A ${via} then paid: A is never added to the project or republished; support is told once; it settles`, async () => {
          keepOn();
          const w = world({ hand: true, outside });
          await paidAgainAfterSecond(w, state, via);
          for (let i = 0; i < 8; i++) await w.sweep();
          w.tick(25 * 3600_000);
          for (let i = 0; i < 4; i++) await w.sweep();
          w.tick(25 * 3600_000);
          for (let i = 0; i < 4; i++) await w.sweep();
          expect(addedNames(w)).not.toContain(DOMAIN);
          expect(addedNames(w)).not.toContain(`www.${DOMAIN}`);
          expect(w.onProject()).toEqual(state === 'manual_live' ? [OTHER, `www.${OTHER}`] : []);
          expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
          expect(supportSubjects(w).filter((s) => s === TAKEN_SUBJECT)).toHaveLength(1);
          expect(supportSubjects(w).filter((s) => /not reconnected after 24 hours/.test(s))).toEqual([]);
          expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
          expect(w.row().alerts_sent).toHaveProperty('reconnect-conflict');
          expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
          expect(w.row(OTHER_KEY).state).toBe(state);
          const text = w.notifySupport.mock.calls.find((c) => c[0] === TAKEN_SUBJECT)![1];
          expect(text).toContain(OTHER);
          expect(text).toContain('sub_k1');
        });
      }
    }

    it(`switch on, A ${outside ? 'at another registrar' : 'on the Vercel team'}: the stuck state an earlier sweep left (A on the project, retried) settles: A comes off, support is told once, no more republishes`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await paidAgainAfterSecond(w, 'manual_live', 'past_due');
      // What the round-3 code left: A's names added to the live site's project, retried hourly, the 24 hour alert already sent.
      const project = projectFor(SLUG);
      await w.reg.api.addProjectDomain(project, DOMAIN); await w.reg.api.addProjectDomain(project, `www.${DOMAIN}`, DOMAIN);
      const t = iso(w.clock() - 30 * 3600_000);
      await w.repo.update(KEY, null, { alerts_sent: { ...(w.row().alerts_sent ?? {}), 'reconnect-on-project': t, 'reconnect-try': t, 'seen:reconnect': t, 'reconnect-stuck': t } });
      (w.reg.api.addProjectDomain as any).mockClear();
      await w.sweep();
      expect(w.onProject()).toEqual([OTHER, `www.${OTHER}`]);
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
      w.tick(25 * 3600_000);
      for (let i = 0; i < 4; i++) await w.sweep();
      expect(addedNames(w)).toEqual([]);
      expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
      expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
    });

    it(`switch on, A ${outside ? 'at another registrar' : 'on the Vercel team'}: a second domain that takes the site during A's reconnect attempt: A comes off the project at the next sweep, support is told once`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await w.takeOffline();
      await w.repo.liftOwnerRemoved!(SLUG);
      w.hooks.onDomainLinked.mockImplementationOnce(async () => { secondDomain(w, 'manual_live'); return 'republished'; });
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED }); // the final move met B
      await w.sweep();
      expect(w.onProject()).toEqual([OTHER, `www.${OTHER}`]);
      w.tick(25 * 3600_000);
      for (let i = 0; i < 4; i++) await w.sweep();
      expect(w.hooks.onDomainLinked).toHaveBeenCalledTimes(1);
      expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
    });
  }

  it('switch on: taken offline and published again with both domains still paid: the newer one (B) comes back, A waits, support is not told again', async () => {
    keepOn();
    const w = world({ hand: true });
    await paidAgainAfterSecond(w, 'manual_live', 'past_due');
    await w.sweep(); await w.sweep();
    expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
    await w.takeOffline(); // both kept
    expect(w.onProject()).toEqual([]);
    expect(w.row(OTHER_KEY)).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    await w.repo.liftOwnerRemoved!(SLUG); // both lifted
    w.hooks.onDomainLinked.mockClear();
    for (let i = 0; i < 4; i++) await w.sweep();
    w.tick(25 * 3600_000);
    for (let i = 0; i < 4; i++) await w.sweep();
    expect(w.row(OTHER_KEY)).toMatchObject({ state: 'manual_live' });
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(w.onProject()).toEqual([OTHER, `www.${OTHER}`]);
    expect(w.hooks.onDomainLinked.mock.calls).toEqual([[SLUG, OTHER]]);
    expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
  });

  it('switch on: once the other domain has ended and left the site, A (still paid, published) is put back', async () => {
    keepOn();
    const w = world({ hand: true });
    await paidAgainAfterSecond(w, 'manual_live', 'past_due');
    await w.sweep();
    expect(w.row().alerts_sent).toHaveProperty('reconnect-conflict');
    await w.repo.update(OTHER_KEY, null, { state: 'transferred', transferred_by: 'manual-ended', auto_renew: false });
    await w.reg.api.removeProjectDomain(projectFor(SLUG), `www.${OTHER}`); await w.reg.api.removeProjectDomain(projectFor(SLUG), OTHER);
    w.tick(2 * 3600_000);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-conflict'); // back on its site: a later conflict is told again
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
  });

  it('switch on: the support alert says what happened and what to do (full text)', async () => {
    keepOn();
    const w = world({ hand: true });
    await paidAgainAfterSecond(w, 'manual_live', 'past_due');
    await w.sweep();
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    expect(w.notifySupport.mock.calls[0][0]).toBe(TAKEN_SUBJECT);
    expect(w.notifySupport.mock.calls[0][1]).toBe(
      `The owner published the site again after taking it offline, but the site already has another custom domain, ${OTHER} (state: manual_live), so ${DOMAIN} was not put back on it. ${DOMAIN} is still paid, so the customer now pays for two domains. The domain screen shows only ${OTHER}, so the barber cannot turn off the renewal of ${DOMAIN} there. Ask the customer which one to keep, then cancel the other subscription in Stripe. The sweep does not try ${DOMAIN} again while the site has another domain; once that one is ended and off the site, ${DOMAIN} is put back by itself while it is still paid.\n\n`
      + `Domain: ${DOMAIN}\nSite: ${SLUG}\nVercel project: ${projectFor(SLUG)}\nSubscription: sub_k1\nOther domain: ${OTHER}\nOther subscription: sub_n2`);
    expect(w.notifySupport.mock.calls[0][1]).not.toMatch(/—/);
  });

  it('switch off: unchanged (the conflict check never runs, even for a row a switch-on publish lifted: no conflict alert, no marker)', async () => {
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.update(KEY, null, { failure_reason: OWNER_REPUBLISHED }); // what a publish with the switch on leaves
    secondDomain(w, 'manual_live');
    for (let i = 0; i < 3; i++) await w.sweep();
    expect(supportSubjects(w)).not.toContain(TAKEN_SUBJECT);
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-conflict');
  });

  // Round 5: the check fails closed. Each case fails if its guard is removed (a read error or a missing lease falling through to the reconnect).
  it('switch on (round 5): reading which domain holds the site fails: A is not added to the project or republished; the next sweep settles', async () => {
    keepOn();
    const w = world({ hand: true });
    await paidAgainAfterSecond(w, 'manual_live', 'past_due');
    vi.spyOn(w.repo, 'holdingSite').mockRejectedValueOnce(new Error('database down'));
    await sweepManualDomains(w.env, w.clock() + 120_000);
    expect(w.repo.holdingSite).toHaveBeenCalled();
    expect(addedNames(w)).toEqual([]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(w.onProject()).toEqual([OTHER, `www.${OTHER}`]);
    expect(supportSubjects(w)).toEqual([]);
    for (let i = 0; i < 3; i++) await w.sweep();
    expect(addedNames(w)).toEqual([]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
    expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
    expect(w.row(OTHER_KEY).state).toBe('manual_live');
  });

  it('switch on (round 5): reading the site\'s other domains fails while both kept domains are put back: the older one waits, the newer one comes back, then the older one meets it', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    w.subs.sub_n2 = { ...mkSub({ current_period_end: (T0 + 300 * DAY) / 1000 }), id: 'sub_n2' };
    w.repo.rows.set(OTHER_KEY, blankRow({
      original_transaction_id: OTHER_KEY, source: 'stripe', site_slug: SLUG, domain: OTHER, state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: null,
      linked_at: iso(T0 - 5 * DAY), detached_at: iso(T0), paid_until: iso(T0 + 300 * DAY), auto_renew: true, auto_renew_synced: true, payer_checked_at: iso(T0),
      alerts_sent: { 'manual-origin': iso(T0 - 10 * DAY) }, created_at: iso(T0 - 10 * DAY), updated_at: iso(T0),
    }));
    await w.repo.liftOwnerRemoved!(SLUG); // both lifted; B is the newer one
    (w.reg.api.addProjectDomain as any).mockClear();
    vi.spyOn(w.repo, 'forSite').mockRejectedValueOnce(new Error('database down'));
    await sweepManualDomains(w.env, w.clock() + 120_000);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    expect(addedNames(w)).not.toContain(DOMAIN);
    expect(w.row(OTHER_KEY).state).toBe('manual_live');
    expect(w.hooks.onDomainLinked.mock.calls).toEqual([[SLUG, OTHER]]);
    for (let i = 0; i < 3; i++) await w.sweep();
    expect(addedNames(w)).not.toContain(DOMAIN);
    expect(w.onProject()).toEqual([OTHER, `www.${OTHER}`]);
    expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
  });

  it('switch on (round 5): A\'s lease is held elsewhere when it meets the other domain: nothing is taken off and support is not told yet; once the lease is free it settles', async () => {
    keepOn();
    const w = world({ hand: true });
    await paidAgainAfterSecond(w, 'manual_live', 'past_due');
    // A's names left on the project by an earlier attempt (what the round-3 code could leave).
    const project = projectFor(SLUG);
    await w.reg.api.addProjectDomain(project, DOMAIN); await w.reg.api.addProjectDomain(project, `www.${DOMAIN}`, DOMAIN);
    await w.repo.update(KEY, null, { alerts_sent: { ...(w.row().alerts_sent ?? {}), 'reconnect-on-project': iso(w.clock()) } });
    const both = [DOMAIN, OTHER, `www.${DOMAIN}`, `www.${OTHER}`].sort();
    const acquire = w.repo.acquireLease.bind(w.repo);
    const lease = vi.spyOn(w.repo, 'acquireLease').mockImplementation(async (otid, at, ms) => (otid === KEY ? null : acquire(otid, at, ms)));
    await sweepManualDomains(w.env, w.clock() + 120_000);
    expect(lease).toHaveBeenCalledWith(KEY, expect.any(Number), expect.any(Number));
    expect(w.onProject()).toEqual(both);
    expect(w.row().alerts_sent).toHaveProperty('reconnect-on-project');
    expect(supportSubjects(w)).toEqual([]);
    lease.mockRestore();
    await w.sweep();
    expect(w.onProject()).toEqual([OTHER, `www.${OTHER}`]);
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
    expect(supportSubjects(w)).toEqual([TAKEN_SUBJECT]);
    expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
  });
});

describe('H22 review round 4: "newer wins" waits only for a newer domain that is being put back and still paid', () => {
  for (const [label, other] of [
    ['a newer kept domain whose paid period is over', { failure_reason: OWNER_REPUBLISHED, paid_until: iso(T0 - DAY) }],
    ['a newer kept domain that is not being put back (still marked owner-removed)', { failure_reason: OWNER_REMOVED, paid_until: iso(T0 + 300 * DAY) }],
  ] as const) {
    it(`switch on: ${label} does not hold A back: A is put back`, async () => {
      keepOn();
      const w = world({ hand: true });
      await w.takeOffline();
      w.subs.sub_n2 = { ...mkSub(), id: 'sub_n2' };
      w.repo.rows.set('stripe:sub_n2', blankRow({
        original_transaction_id: 'stripe:sub_n2', source: 'stripe', site_slug: SLUG, domain: 'newcuts.com', state: 'detached', vercel_bought_at: null,
        linked_at: iso(T0 - 5 * DAY), detached_at: iso(T0), auto_renew: false, payer_checked_at: iso(T0),
        alerts_sent: { 'manual-origin': iso(T0 - 10 * DAY) }, created_at: iso(T0 - 10 * DAY), updated_at: iso(T0), ...other,
      }));
      await w.repo.update(KEY, null, { failure_reason: OWNER_REPUBLISHED }); // A only: the owner published
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
      expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
      expect(w.notifySupport).not.toHaveBeenCalled();
    });
  }
});

describe('H56 review round 4: the reconnect itself drops an ended mark written meanwhile', () => {
  it('switch on: an ended mark written while the reconnect republishes (an overlapping sweep\'s kept mail) is not carried into manual_live', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    await w.repo.liftOwnerRemoved!(SLUG);
    w.hooks.onDomainLinked.mockImplementationOnce(async () => {
      const t = iso(w.clock());
      await w.repo.update(KEY, null, { alerts_sent: { ...(w.row().alerts_sent ?? {}), 'kept-ended': t, ended: t } });
      return 'republished';
    });
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('ended');
  });
});

describe('H56 review round 5: an unpaid kept domain is never told "do not renew it"; on the Vercel team it is let go once its registration is released', () => {
  const NEW_SUB = 'sub_n3';
  const ordersEnded = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject)).map((x) => x.mail.subject);
  /** Kept through a take offline; the renewal fails (past due, then unpaid) and is never paid; sweeps every 10 days until `until`. */
  async function unpaidNeverPaid(w: ReturnType<typeof world>, until: number) {
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
    await w.sweep();
    w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 565 * DAY) / 1000 });
    w.tick(13 * 3600_000);
    await w.sweep();
    while (w.clock() < until) { w.tick(10 * DAY); await w.sweep(); }
  }
  /** The same site orders the same name again, paid with a new subscription. */
  function orderAgain(w: ReturnType<typeof world>) {
    w.subs[NEW_SUB] = { ...mkSub({ current_period_end: (w.clock() + 365 * DAY) / 1000 }), id: NEW_SUB };
    return manualClaim(w.subs[NEW_SUB], { domain: DOMAIN, slug: SLUG, subscriptionId: NEW_SUB }, false,
      { flow: w.flow, cancelAndRefund: w.cancelAndRefund, notifySupport: w.notifySupport, manual: w.fm.deps });
  }

  it('switch on, hand-set-up name on the Vercel team: unpaid and never paid, held while its registration may still be renewed; once it is released (45 days past expiry) the row is let go and the same name can be ordered again, nothing refunded', async () => {
    keepOn();
    const w = world({ hand: true }); // the registration on the team runs to T0 + 365 days; renewal is off once the period is over
    await unpaidNeverPaid(w, T0 + 380 * DAY);
    expect(w.renewsAtVercel()).toBe(false);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED }); // expired 15 days ago: inside the grace window
    await unpaidNeverPaid(w, T0 + 420 * DAY);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', auto_renew: false });
    expect(ordersEnded(w)).toEqual([]); // nothing to renew: the server let the name go (renewal was off)
    expect(w.notifySupport).not.toHaveBeenCalled();
    const r = await orderAgain(w);
    expect(r).toMatchObject({ kind: 'row', created: true, row: { state: 'awaiting_setup', domain: DOMAIN, original_transaction_id: `stripe:${NEW_SUB}` } });
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
  });

  it('switch on, hand-set-up name at another registrar: unpaid and never paid over the same time: held (the server cannot see that registration), nobody told to stop renewing it', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await unpaidNeverPaid(w, T0 + 420 * DAY);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(statusBody(w.row(), w.clock()).state).toBe('expired');
    expect(ordersEnded(w)).toEqual([]);
    // Round 6: support (not the orders inbox) is told once that it is held, 45 days after its paid period (see the round 6 tests).
    expect(w.notifySupport.mock.calls.map((c) => c[0])).toEqual([`Domain unpaid, name still held: ${DOMAIN}`]);
  });

  it('switch on, hand-set-up name on the Vercel team: unpaid, then paid inside the grace window: not let go later (it reads disconnected), and its expired registration is renewed (H56G)', async () => {
    keepOn();
    const w = world({ hand: true });
    await unpaidNeverPaid(w, T0 + 380 * DAY);
    expect(await w.reg.api.owned(DOMAIN)).toBeNull(); // expired at T0 + 365 days, not released
    w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 745 * DAY) / 1000 });
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
    // H56G: Vercel auto-renew is back on and the registration is renewed (here the fake renews at once): nobody needs to be told.
    expect(w.renewsAtVercel()).toBe(true);
    expect(w.reg.registered.get(DOMAIN)!.expiresAt).toBeGreaterThan(w.clock());
    while (w.clock() < T0 + 430 * DAY) { w.tick(10 * DAY); await w.sweep(); }
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, paid_until: iso(T0 + 745 * DAY) });
    expect(await w.reg.api.owned(DOMAIN)).not.toBeNull();
    expect((await w.reg.api.availability([DOMAIN])).get(DOMAIN)).toBe(false);
    expect(w.notifySupport).not.toHaveBeenCalled();
    expect(ordersEnded(w)).toEqual([]);
  });

  it('switch off: unchanged. The same unpaid hand-set-up name is let go once its registration is gone, as before', async () => {
    const w = world({ hand: true });
    await unpaidNeverPaid(w, T0 + 420 * DAY);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
  });

  it('switch on, hand-set-up name on the Vercel team: unpaid and the Vercel lookup fails: held (an outage is never read as released)', async () => {
    keepOn();
    const w = world({ hand: true });
    (w.reg.api.lookup as any).mockRejectedValue(new Error('vercel 500'));
    await unpaidNeverPaid(w, T0 + 420 * DAY);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
  });

  it('switch on: clearing the ended marks of a kept row read paid again starts from a fresh read, so a marker written since (reconnect-on-project) is kept', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    const t = iso(w.clock());
    await w.repo.update(KEY, null, { alerts_sent: { ...(w.row().alerts_sent ?? {}), 'kept-ended': t, ended: t } });
    const stale = structuredClone(w.row());
    await w.repo.update(KEY, null, { alerts_sent: { ...(w.row().alerts_sent ?? {}), 'reconnect-on-project': t } });
    await refreshFromPayer(stale, { active: true, autoRenew: true, expiresAt: T0 + 200 * DAY, revoked: false }, w.flow);
    expect(w.row().alerts_sent).toHaveProperty('reconnect-on-project');
    expect(w.row().alerts_sent).toHaveProperty('manual-origin');
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('ended');
  });
});

describe('H22 review round 5: "newer wins" never holds an older kept domain back for good', () => {
  const OTHER = 'newcuts.com';
  const OTHER_KEY = 'stripe:sub_n2';
  for (const mail of ['works', 'fails'] as const) {
    it(`switch on: the newer kept domain cannot be put back (its HTTPS never answers; support mail ${mail}): after 24 hours the older one is put back instead, and the newer one comes off the site`, async () => {
      keepOn();
      const w = world({ hand: true });
      await w.takeOffline();
      w.subs.sub_n2 = { ...mkSub({ current_period_end: (T0 + 300 * DAY) / 1000 }), id: 'sub_n2' };
      w.repo.rows.set(OTHER_KEY, blankRow({
        original_transaction_id: OTHER_KEY, source: 'stripe', site_slug: SLUG, domain: OTHER, state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: null,
        linked_at: iso(T0 - 5 * DAY), detached_at: iso(T0), paid_until: iso(T0 + 300 * DAY), auto_renew: true, auto_renew_synced: true, payer_checked_at: iso(T0),
        alerts_sent: { 'manual-origin': iso(T0 - 10 * DAY) }, created_at: iso(T0 - 10 * DAY), updated_at: iso(T0),
      }));
      (w.flow.probeHttps as any).mockImplementation(async (d: string) => d !== OTHER);
      if (mail === 'fails') w.notifySupport.mockRejectedValue(new Error('resend 500'));
      await w.repo.liftOwnerRemoved!(SLUG); // both lifted; B (newcuts.com) is the newer one
      expect(w.row(OTHER_KEY).failure_reason).toBe(OWNER_REPUBLISHED);
      for (let i = 0; i < 120; i++) await w.sweep(); // 20 hours: B is still being tried, A waits
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
      expect(w.hooks.onDomainLinked).not.toHaveBeenCalled();
      for (let i = 0; i < 180; i++) await w.sweep(); // 50 hours in all
      expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
      expect(w.hooks.onDomainLinked.mock.calls).toEqual([[SLUG, DOMAIN]]);
      expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
      expect(w.row(OTHER_KEY)).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
      expect(w.row(OTHER_KEY).alerts_sent ?? {}).not.toHaveProperty('reconnect-on-project');
      const subjects = w.notifySupport.mock.calls.map((c) => c[0]);
      if (mail === 'works') {
        // Support hears about B (the one not put back), once; never a false alert about A. Whether B's own 24 hour alert goes out first
        // depends on which row the sweep reaches first in the run where B's clock passes 24 hours.
        expect(subjects.filter((x) => x === `Domain not reconnected, the site has another domain: ${OTHER}`)).toHaveLength(1);
        expect(subjects.every((x) => x.endsWith(`: ${OTHER}`))).toBe(true);
        expect(w.row(OTHER_KEY).alerts_sent).toHaveProperty('reconnect-conflict');
      }
    });
  }

  it('switch on: the same, but the site\'s public address still resolves to the newer name (both on the project): the older one is tried, support hears about each one once, and republishes slow to one a day', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    w.subs.sub_n2 = { ...mkSub({ current_period_end: (T0 + 300 * DAY) / 1000 }), id: 'sub_n2' };
    w.repo.rows.set(OTHER_KEY, blankRow({
      original_transaction_id: OTHER_KEY, source: 'stripe', site_slug: SLUG, domain: OTHER, state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: null,
      linked_at: iso(T0 - 5 * DAY), detached_at: iso(T0), paid_until: iso(T0 + 300 * DAY), auto_renew: true, auto_renew_synced: true, payer_checked_at: iso(T0),
      alerts_sent: { 'manual-origin': iso(T0 - 10 * DAY) }, created_at: iso(T0 - 10 * DAY), updated_at: iso(T0),
    }));
    (w.flow.probeHttps as any).mockImplementation(async (d: string) => d !== OTHER);
    w.fm.deps.resolveBase = vi.fn(async () => `https://${OTHER}`); // production picks the shortest serving name
    await w.repo.liftOwnerRemoved!(SLUG);
    for (let i = 0; i < 300; i++) await w.sweep(); // 50 hours
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REPUBLISHED });
    const subjects = w.notifySupport.mock.calls.map((c) => c[0]);
    expect(subjects.filter((x) => x === `Domain not reconnected after 24 hours: ${DOMAIN}`)).toHaveLength(1);
    expect(subjects.filter((x) => x === `Domain not reconnected after 24 hours: ${OTHER}`)).toHaveLength(1);
    const tries = () => w.hooks.onDomainLinked.mock.calls.filter((c) => (c as unknown[])[1] === DOMAIN).length;
    expect(tries()).toBeGreaterThan(0);
    const before = tries();
    for (let i = 0; i < 288; i++) await w.sweep(); // 48 more hours
    expect(tries() - before).toBeLessThanOrEqual(2);
  });
});

describe('H56 review round 6: the kept "do not renew it" mail has its own key per end; the ended-mark clear needs the switch', () => {
  const KEPT_SUBJECT = `Domain period ended: ${DOMAIN} - do not renew it`;
  const CONNECTED_SUBJECT = `Domain period ended: ${DOMAIN} - detach it`;
  const ordersEnded = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject));

  for (const outside of [true, false]) {
    it(`switch on, hand-set-up name ${outside ? 'at another registrar' : 'on the Vercel team'}: a payer failure read as ended sends the kept mail; paid again, put back, then cancelled: the connected "detach it" mail goes out too (not taken for a repeat)`, async () => {
      keepOn();
      const w = world({ hand: true, outside });
      await w.takeOffline();
      // Stripe answers "no such subscription" (a permanent failure, read as ended). At another registrar a Vercel outage on that same sweep
      // keeps the row (an error is never read as gone); on the team the registration is still there, so it is kept anyway.
      delete w.subs.sub_k1;
      const lookup = w.reg.api.lookup as any;
      const realLookup = lookup.getMockImplementation();
      if (outside) lookup.mockRejectedValue(new Error('vercel 500'));
      w.tick(13 * 3600_000);
      await w.sweep();
      lookup.mockImplementation(realLookup);
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
      expect(w.row().alerts_sent).toHaveProperty('kept-ended');
      expect(ordersEnded(w).map((x) => x.mail.subject)).toEqual([KEPT_SUBJECT]);
      // Stripe has it again and it is paid: the ended marks go, it reads disconnected, and a publish puts it back.
      w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
      w.tick(13 * 3600_000);
      await w.sweep();
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-ended');
      expect(w.row().alerts_sent ?? {}).not.toHaveProperty('ended');
      expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
      await w.repo.liftOwnerRemoved!(SLUG);
      await w.sweep();
      expect(w.row()).toMatchObject({ state: 'manual_live', failure_reason: null });
      expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
      // Now it really ends while connected: the operator must be told to detach the name.
      w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000), current_period_end: (T0 + 565 * DAY) / 1000 });
      for (let i = 0; i < 4; i++) { w.tick(13 * 3600_000); await w.sweep(); }
      const mails = ordersEnded(w);
      expect(mails.map((x) => x.mail.subject)).toEqual([KEPT_SUBJECT, CONNECTED_SUBJECT]);
      expect(mails[0].key).toMatch(new RegExp(`^domain-ended:${KEY}:kept:\\d{4}-`));
      expect(mails[1].key).toBe(`domain-ended:${KEY}`);
    });
  }

  for (const outside of [true, false]) {
    it(`switch off, hand-set-up name ${outside ? 'at another registrar' : 'on the Vercel team'}: a connected domain that went unpaid (ended mail sent), taken offline, then paid: its marks are not touched (as before)`, async () => {
      const w = world({ hand: true, outside });
      w.subs.sub_k1 = mkSub({ status: 'unpaid' });
      for (let i = 0; i < 3; i++) { w.tick(13 * 3600_000); await w.sweep(); }
      expect(w.row().state).toBe('manual_live');
      expect(w.row().alerts_sent).toHaveProperty('ended');
      await w.takeOffline();
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
      const before = structuredClone(w.row().alerts_sent);
      w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
      expect(await applyPayerEvent(KEY, 'customer.subscription.updated', w.flow)).toEqual({ ok: true });
      expect(w.row().alerts_sent).toEqual(before);
      await w.sweep();
      expect(w.row().alerts_sent).toHaveProperty('ended');
    });
  }

  it('switch off: a kept row that carries both ended marks (written while the switch was on), paid again: both marks stay, by event and by sweep', async () => {
    const w = world({ hand: true });
    await w.takeOffline();
    const t = iso(w.clock());
    await w.repo.update(KEY, null, { alerts_sent: { ...(w.row().alerts_sent ?? {}), 'kept-ended': t, ended: t } });
    const before = structuredClone(w.row().alerts_sent);
    w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
    expect(await applyPayerEvent(KEY, 'customer.subscription.updated', w.flow)).toEqual({ ok: true });
    expect(w.row().alerts_sent).toEqual(before);
    w.tick(13 * 3600_000);
    await w.sweep();
    expect(w.row().alerts_sent).toHaveProperty('kept-ended', t);
    expect(w.row().alerts_sent).toHaveProperty('ended', t);
  });
});

describe('H56 review round 6: an unpaid kept domain the Vercel team does not hold is never let go by itself; support is told once', () => {
  const NEW_SUB = 'sub_n3';
  const HELD_SUBJECT = `Domain unpaid, name still held: ${DOMAIN}`;
  const KEPT_SUBJECT = `Domain period ended: ${DOMAIN} - do not renew it`;
  const ordersEnded = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject)).map((x) => x.mail.subject);
  const held = (w: ReturnType<typeof world>) => w.notifySupport.mock.calls.filter((c) => c[0] === HELD_SUBJECT);
  /** Kept through a take offline; the renewal fails (past due, then unpaid at about T0 + 201.5 days; paid to T0 + 200 days). */
  async function goesUnpaid(w: ReturnType<typeof world>) {
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
    await w.sweep();
    w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 565 * DAY) / 1000 });
    w.tick(13 * 3600_000);
    await w.sweep();
  }
  const sweepUntil = async (w: ReturnType<typeof world>, until: number, step = DAY) => { while (w.clock() < until) { w.tick(step); await w.sweep(); } };
  function orderAgain(w: ReturnType<typeof world>, sub: string) {
    w.subs[sub] = { ...mkSub({ current_period_end: (w.clock() + 365 * DAY) / 1000 }), id: sub };
    return manualClaim(w.subs[sub], { domain: DOMAIN, slug: SLUG, subscriptionId: sub }, false,
      { flow: w.flow, cancelAndRefund: w.cancelAndRefund, notifySupport: w.notifySupport, manual: w.fm.deps });
  }

  it('switch on, name at another registrar: unpaid and never paid: nothing while it may still be paid; 45 days after the paid period support is told once, the row is kept; cancelled in Stripe it closes and the name can be ordered again', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await goesUnpaid(w);
    await sweepUntil(w, T0 + 244 * DAY);
    expect(held(w)).toHaveLength(0);
    await sweepUntil(w, T0 + 420 * DAY);
    expect(held(w)).toHaveLength(1);
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, paid_until: iso(T0 + 200 * DAY) });
    expect(w.row().alerts_sent).toHaveProperty(`kept-unpaid:${iso(T0 + 200 * DAY)}`);
    expect(statusBody(w.row(), w.clock()).state).toBe('expired');
    expect(ordersEnded(w)).toEqual([]);
    // As the alert says: while it is held, a new order for the name (free again at its registrar) is charged and then refunded.
    (w.reg.api.availability as any).mockImplementation(async (ds: string[]) => new Map(ds.map((d) => [d, true])));
    expect(await orderAgain(w, NEW_SUB)).toMatchObject({ kind: 'refunded', domain: DOMAIN });
    expect(w.cancelAndRefund.mock.calls.map((c) => c[0])).toEqual([NEW_SUB]);
    // What the alert says to do: cancel the subscription in Stripe. The sweep then closes the order and tells the orders inbox.
    w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000), current_period_end: (T0 + 565 * DAY) / 1000 });
    for (let i = 0; i < 3; i++) { w.tick(13 * 3600_000); await w.sweep(); }
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(ordersEnded(w)).toEqual([KEPT_SUBJECT]);
    expect(held(w)).toHaveLength(1);
    const r = await orderAgain(w, 'sub_n4');
    expect(r).toMatchObject({ kind: 'row', created: true, row: { state: 'awaiting_setup', domain: DOMAIN, original_transaction_id: 'stripe:sub_n4' } });
    expect(w.cancelAndRefund.mock.calls.map((c) => c[0])).toEqual([NEW_SUB]);
  });

  it('switch on: the support alert says what happened and what to do (full text, no em dash)', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await goesUnpaid(w);
    await sweepUntil(w, T0 + 250 * DAY);
    expect(held(w)).toHaveLength(1);
    expect(held(w)[0][1]).toBe(
      `The subscription for ${DOMAIN} is unpaid: its renewal was not paid and Stripe stopped retrying. Its paid period ended over 45 days ago, and its owner had taken the site offline, so the name is not on the site. The server's Vercel team does not hold this name (it is registered elsewhere, or no longer on the team), so the server cannot see when the registration runs out, and it keeps the order open for as long as the open invoice can be paid. The customer is not paying for the domain now; check whether its registrar renews it automatically. While the order is open, ${DOMAIN} cannot be ordered again: a new order for it is refused, or charged and then refunded.\n\n`
      + `Ask the customer if they want to keep ${DOMAIN}. If they pay the open invoice, the domain is kept and the next publish tries to put it back on the site. If not, cancel the subscription in Stripe: the sweep then closes the order and the orders inbox is told not to renew the name.\n\n`
      + `Domain: ${DOMAIN}\nSite: ${SLUG}\nSubscription: sub_k1\nPaid until: ${iso(T0 + 200 * DAY)}`);
    expect(held(w)[0][1]).not.toMatch(/—/);
  });

  it('switch on, name at another registrar: paid after the alert, it reads disconnected (no alert while paid); unpaid again a year later, support is told again for that period, once', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await goesUnpaid(w);
    await sweepUntil(w, T0 + 250 * DAY);
    expect(held(w)).toHaveLength(1);
    w.subs.sub_k1 = mkSub({ current_period_end: (T0 + 565 * DAY) / 1000 });
    await sweepUntil(w, T0 + 560 * DAY, 10 * DAY);
    expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
    expect(held(w)).toHaveLength(1);
    w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 930 * DAY) / 1000 });
    await sweepUntil(w, T0 + 605 * DAY);
    expect(held(w)).toHaveLength(1);
    await sweepUntil(w, T0 + 700 * DAY);
    expect(held(w)).toHaveLength(2);
    expect(held(w)[1][1]).toContain(`Paid until: ${iso(T0 + 565 * DAY)}`);
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
  });

  it('switch on: never for a name on the Vercel team (it is let go once released), nor while the Vercel lookup fails (an outage is not "not on the team")', async () => {
    keepOn();
    const team = world({ hand: true });
    await goesUnpaid(team);
    await sweepUntil(team, T0 + 420 * DAY, 10 * DAY);
    expect(team.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(team.notifySupport).not.toHaveBeenCalled();
    const outage = world({ hand: true, outside: true });
    (outage.reg.api.lookup as any).mockRejectedValue(new Error('vercel 500'));
    await goesUnpaid(outage);
    await sweepUntil(outage, T0 + 420 * DAY, 10 * DAY);
    expect(outage.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(outage.notifySupport).not.toHaveBeenCalled();
  });

  it('switch off: unchanged. The same unpaid name at another registrar is let go at once, as before; support is not told', async () => {
    const w = world({ hand: true, outside: true });
    await goesUnpaid(w);
    await sweepUntil(w, T0 + 420 * DAY, 10 * DAY);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(w.notifySupport).not.toHaveBeenCalled();
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty(`kept-unpaid:${iso(T0 + 200 * DAY)}`);
  });
});

describe('H56 review round 7: an unpaid kept domain let go on the Vercel team, then active again: support is told', () => {
  const PAID_SUBJECT = `Domain subscription active again, name let go: ${DOMAIN}`;
  const paidAlerts = (w: ReturnType<typeof world>) => w.notifySupport.mock.calls.filter((c) => c[0] === PAID_SUBJECT);
  const ordersEnded = (w: ReturnType<typeof world>) => w.fm.toOrders().filter((x) => /^Domain period ended/.test(x.mail.subject)).map((x) => x.mail.subject);
  /** Kept through a take offline; the renewal fails (past due, then unpaid); sweeps every 10 days until the row is let go (T0 + 420 days). */
  async function letGo(w: ReturnType<typeof world>) {
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: (T0 + 565 * DAY) / 1000 });
    await w.sweep();
    w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: (T0 + 565 * DAY) / 1000 });
    w.tick(13 * 3600_000);
    await w.sweep();
    while (w.clock() < T0 + 420 * DAY) { w.tick(10 * DAY); await w.sweep(); }
  }
  /** The open invoice is paid: active again, and the Stripe event reaches the server (the failed row is not re-asked by the sweep). */
  async function activeAgain(w: ReturnType<typeof world>, end = T0 + 565 * DAY) {
    w.subs.sub_k1 = mkSub({ current_period_end: end / 1000 });
    expect(await applyPayerEvent(KEY, 'invoice.paid', w.flow)).toEqual({ ok: true });
  }
  const sweeps = async (w: ReturnType<typeof world>, n: number) => { for (let i = 0; i < n; i++) { w.tick(13 * 3600_000); await w.sweep(); } };

  it('switch on, name on the Vercel team: let go while unpaid (failed, registration-expired), then the subscription is active again: support is told once, naming the subscription; nothing else is done', async () => {
    keepOn();
    const w = world({ hand: true });
    await letGo(w);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', auto_renew: false });
    expect(w.row().alerts_sent).toHaveProperty('kept-unpaid-released');
    await sweeps(w, 3);
    expect(w.notifySupport).not.toHaveBeenCalled(); // still unpaid: nothing to tell
    await activeAgain(w);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', paid_until: iso(T0 + 565 * DAY) });
    await w.sweep();
    expect(paidAlerts(w)).toHaveLength(1);
    expect(paidAlerts(w)[0][1]).toContain('Subscription: sub_k1\n');
    expect(w.row().alerts_sent).toHaveProperty(`kept-released-paid:${iso(T0 + 565 * DAY)}`);
    await sweeps(w, 6);
    expect(w.notifySupport).toHaveBeenCalledTimes(1);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(statusBody(w.row(), w.clock()).state).toBe('failed:registration-expired');
    expect(ordersEnded(w)).toEqual([]);
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
  });

  it('switch on: the support alert says what happened and what to do (full text, no em dash)', async () => {
    keepOn();
    const w = world({ hand: true });
    await letGo(w);
    await activeAgain(w);
    await w.sweep();
    expect(paidAlerts(w)).toHaveLength(1);
    expect(paidAlerts(w)[0][1]).toBe(
      `The subscription for ${DOMAIN} is active again, but the server had already let the name go: its owner had taken the site offline, the subscription went unpaid, and the name's registration on the server's Vercel team had been expired for over 45 days, so the order was closed (failed, registration-expired). Nothing puts ${DOMAIN} back on the site.\n\n`
      + `Check the subscription in Stripe and settle it with the customer, for example refund the payment and cancel the subscription.\n\n`
      + `Domain: ${DOMAIN}\nSite: ${SLUG}\nSubscription: sub_k1\nPaid until: ${iso(T0 + 565 * DAY)}`);
    expect(paidAlerts(w)[0][1]).not.toMatch(/—/);
  });

  it('switch on: a failed send is retried by the next sweep, then never again for that period; the next paid period is told again, once; refunded and cancelled, nothing more', async () => {
    keepOn();
    const w = world({ hand: true });
    await letGo(w);
    await activeAgain(w);
    w.notifySupport.mockRejectedValueOnce(new Error('mail down'));
    await w.sweep();
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty(`kept-released-paid:${iso(T0 + 565 * DAY)}`);
    await w.sweep();
    expect(paidAlerts(w)).toHaveLength(2); // the failed try and the one that went out
    await sweeps(w, 4);
    expect(paidAlerts(w)).toHaveLength(2);
    // Nobody settled it and it renews a year later: told again for that period, once.
    while (w.clock() < T0 + 566 * DAY) { w.tick(10 * DAY); await w.sweep(); }
    await activeAgain(w, T0 + 930 * DAY);
    await sweeps(w, 4);
    expect(paidAlerts(w)).toHaveLength(3);
    expect(paidAlerts(w)[2][1]).toContain(`Paid until: ${iso(T0 + 930 * DAY)}`);
    // Support refunds and cancels it: revoked, nothing more.
    await w.cancelAndRefund('sub_k1');
    expect(await applyPayerEvent(KEY, 'customer.subscription.deleted', w.flow)).toEqual({ ok: true });
    expect(w.row().revoked_at).toBeTruthy();
    await sweeps(w, 4);
    expect(paidAlerts(w)).toHaveLength(3);
  });

  it('switch off: unchanged. Let go as before, and active again afterwards nobody is told (no marker is written)', async () => {
    const w = world({ hand: true });
    await letGo(w);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', auto_renew: false });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-unpaid-released');
    await activeAgain(w);
    await sweeps(w, 4);
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', paid_until: iso(T0 + 565 * DAY) });
    expect(w.notifySupport).not.toHaveBeenCalled();
  });

  it('switch turned off after the row was let go (marked): active again, nobody is told', async () => {
    keepOn();
    const w = world({ hand: true });
    await letGo(w);
    expect(w.row().alerts_sent).toHaveProperty('kept-unpaid-released');
    vi.unstubAllEnvs();
    await activeAgain(w);
    await sweeps(w, 4);
    expect(w.notifySupport).not.toHaveBeenCalled();
  });

  it('switch on: a row let go because its subscription really ended (cancelled) carries no such marker', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'canceled', ended_at: Math.floor(w.clock() / 1000), current_period_end: (T0 + 200 * DAY) / 1000 });
    while (w.clock() < T0 + 420 * DAY) { w.tick(10 * DAY); await w.sweep(); }
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired' });
    expect(w.row().alerts_sent ?? {}).not.toHaveProperty('kept-unpaid-released');
  });
});

describe('H56G: a kept domain paid inside the registrar grace window gets its expired registration renewed, or support is told', () => {
  const SUBJECT = `Paid domain expired at the registrar, renew it: ${DOMAIN}`;
  const PAID_UNTIL = T0 + 565 * DAY;
  const REG_EXPIRED = iso(T0 + 365 * DAY); // seeded at T0 for one year; renewal off since the renewal failed (T0 + 201 days)
  const A = 'Auto-renew was turned back on at Vercel, but the name is not registered again yet.';
  const B = 'Turning auto-renew back on at Vercel failed; the sweep retries it.';
  const C = 'The subscription is set to end at the end of the paid period, so auto-renew was not turned back on; decide by hand whether to renew it.';
  const body = (sentence: string) =>
    `A website custom domain whose owner took the site offline was paid again after its renewal failed, but its registration on the server's Vercel team has expired (it is not released yet). ${sentence} Vercel may not renew an expired name by itself: renew it by hand in Vercel now. The domain stays off the website until its owner publishes again; the next publish tries to put it back. If it cannot be renewed, refund the payment and cancel the subscription in Stripe.\n\n`
    + `Domain: ${DOMAIN}\nSite: ${SLUG}\nSubscription: sub_k1\nPaid until: ${iso(PAID_UNTIL)}\nRegistration expired: ${REG_EXPIRED}`;
  const renewAlerts = (w: ReturnType<typeof world>) => w.notifySupport.mock.calls.filter((c) => c[0] === SUBJECT);
  const renewOnCalls = (w: ReturnType<typeof world>) => vi.mocked(w.reg.api.setAutoRenew).mock.calls.filter((c) => c[0] === DOMAIN && c[1] === true).length;
  const expiresAt = (w: ReturnType<typeof world>) => w.reg.registered.get(DOMAIN)?.expiresAt ?? NaN;
  const kinds = [{ hand: true, kind: 'hand-set-up name on the Vercel team' }, { hand: false, kind: 'name the domain system bought' }] as const;

  /** Kept through a take offline; the renewal fails at T0 + 201 days (past due, then unpaid unless 'past_due'); swept every 10 days to T0 + 380 days. */
  async function lapse(w: ReturnType<typeof world>, status: 'unpaid' | 'past_due' = 'unpaid') {
    await w.takeOffline();
    w.tick(201 * DAY);
    w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: PAID_UNTIL / 1000 });
    await w.sweep();
    if (status === 'unpaid') {
      w.subs.sub_k1 = mkSub({ status: 'unpaid', current_period_end: PAID_UNTIL / 1000 });
      w.tick(13 * 3600_000);
      await w.sweep();
    }
    while (w.clock() < T0 + 380 * DAY) { w.tick(10 * DAY); await w.sweep(); }
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
  }
  /** The open invoice is paid; the next sweep's 12-hour payer refresh reads it. */
  async function pay(w: ReturnType<typeof world>, over: Record<string, unknown> = {}) {
    w.subs.sub_k1 = mkSub({ current_period_end: PAID_UNTIL / 1000, ...over });
    w.tick(13 * 3600_000);
    await w.sweep();
  }
  const sweeps = async (w: ReturnType<typeof world>, n: number) => { for (let i = 0; i < n; i++) await w.sweep(); };

  for (const { hand, kind } of kinds) {
    for (const status of ['unpaid', 'past_due'] as const) {
      it(`switch on, ${kind}, ${status}, then paid inside the grace window: Vercel auto-renew back on and the registration renewed; nobody told`, async () => {
        keepOn();
        const w = world({ hand });
        await lapse(w, status);
        expect(w.renewsAtVercel()).toBe(false);
        expect(await w.reg.api.owned(DOMAIN)).toBeNull(); // expired 15 days ago, not released
        await pay(w);
        expect(renewOnCalls(w)).toBe(1);
        expect(w.renewsAtVercel()).toBe(true);
        expect(expiresAt(w)).toBe(T0 + 730 * DAY);
        expect(w.reg.renewals(DOMAIN)).toBe(1);
        expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: true, auto_renew_synced: true, registration_expires_at: iso(T0 + 730 * DAY) });
        expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
        await sweeps(w, 3);
        expect(w.notifySupport).not.toHaveBeenCalled();
        expect(renewOnCalls(w)).toBe(1); // registered again: the usual rule (already on)
      });
    }

    it(`switch on, ${kind}: the renewal has not landed after auto-renew is back on: support is told once (sentence A); renewed later, not told again`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 30 * DAY }); // Vercel's renewal lands 30 days after the expiry
      await lapse(w);
      w.subs.sub_k1 = mkSub({ current_period_end: PAID_UNTIL / 1000 });
      expect(await applyPayerEvent(KEY, 'invoice.paid', w.flow)).toEqual({ ok: true }); // the Stripe event; the sweep's auto-renew pass acts on it
      await w.sweep();
      expect(renewOnCalls(w)).toBe(1);
      expect(w.renewsAtVercel()).toBe(true);
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(A)]]);
      expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: true, registration_expires_at: REG_EXPIRED });
      expect(w.row().alerts_sent).toHaveProperty(`kept-renew-asked:${REG_EXPIRED}`);
      expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
      w.tick(13 * 3600_000);
      await sweeps(w, 2); // the 12-hour refresh asks again; no second mail
      expect(renewAlerts(w)).toHaveLength(1);
      while (w.clock() < T0 + 400 * DAY) { w.tick(5 * DAY); await w.sweep(); }
      expect(expiresAt(w)).toBe(T0 + 730 * DAY);
      expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, registration_expires_at: iso(T0 + 730 * DAY) });
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
    });

    it(`switch on, ${kind}: Vercel refuses to turn auto-renew back on (domain_not_renewable): support is told once (sentence B), the sweep retries it until it works`, async () => {
      keepOn();
      const w = world({ hand });
      await lapse(w);
      const impl = vi.mocked(w.reg.api.setAutoRenew).getMockImplementation()!;
      vi.mocked(w.reg.api.setAutoRenew).mockImplementation(async (d: string, on: boolean) => {
        if (on) throw new VercelApiError(400, 'domain_not_renewable');
        return impl(d, on);
      });
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await pay(w);
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(B)]]);
      expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: false });
      const tries = renewOnCalls(w);
      expect(tries).toBeGreaterThanOrEqual(1);
      await w.sweep();
      expect(renewOnCalls(w)).toBeGreaterThan(tries); // retried, not taken as "gone"
      expect(renewAlerts(w)).toHaveLength(1);
      vi.mocked(w.reg.api.setAutoRenew).mockImplementation(impl);
      await w.sweep();
      expect(w.renewsAtVercel()).toBe(true);
      expect(expiresAt(w)).toBe(T0 + 730 * DAY);
      expect(w.row()).toMatchObject({ auto_renew: true, auto_renew_synced: true });
      await sweeps(w, 2);
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
    });

    it(`switch on, ${kind}: paid but set to end at the end of the paid period: auto-renew is not turned back on; support is told once (sentence C)`, async () => {
      keepOn();
      const w = world({ hand });
      await lapse(w);
      await pay(w, { cancel_at_period_end: true });
      expect(renewOnCalls(w)).toBe(0);
      expect(w.renewsAtVercel()).toBe(false);
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(C)]]);
      expect(w.row()).toMatchObject({ state: 'detached', auto_renew: false });
      expect(Object.keys(w.row().alerts_sent ?? {})).toContain(`kept-renew-asked:${REG_EXPIRED}:end`); // its own key (review round 1)
      w.tick(13 * 3600_000);
      await sweeps(w, 3);
      expect(renewOnCalls(w)).toBe(0);
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
    });
  }

  it('switch on, the domain system\'s name, published again before it is paid: renewed, then put back on the site', async () => {
    keepOn();
    const w = world();
    await lapse(w);
    await w.repo.liftOwnerRemoved!(SLUG);
    await pay(w);
    await w.sweep();
    expect(w.row()).toMatchObject({ state: 'live', failure_reason: null });
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    expect(expiresAt(w)).toBe(T0 + 730 * DAY);
    expect(w.reg.api.buy).not.toHaveBeenCalled();
    expect(w.notifySupport).not.toHaveBeenCalled();
  });

  it('switch on, hand-set-up name at another registrar: paid again, auto-renew is not turned on and nobody is told (unchanged)', async () => {
    keepOn();
    const w = world({ hand: true, outside: true });
    await lapse(w, 'past_due');
    await pay(w);
    await sweeps(w, 3);
    expect(renewOnCalls(w)).toBe(0);
    expect(w.notifySupport).not.toHaveBeenCalled();
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: true });
    expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
  });

  it('switch on: the Vercel lookup fails: nothing is told or turned on, the row stays unsynced and the next pass does it', async () => {
    keepOn();
    const w = world({ hand: true });
    await lapse(w);
    const impl = vi.mocked(w.reg.api.lookup).getMockImplementation()!;
    vi.mocked(w.reg.api.lookup).mockRejectedValue(new Error('vercel 500'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await pay(w);
    expect(renewOnCalls(w)).toBe(0);
    expect(w.notifySupport).not.toHaveBeenCalled();
    expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: false });
    vi.mocked(w.reg.api.lookup).mockImplementation(impl);
    await w.sweep();
    expect(w.renewsAtVercel()).toBe(true);
    expect(expiresAt(w)).toBe(T0 + 730 * DAY);
    expect(w.notifySupport).not.toHaveBeenCalled();
  });

  it('switch on: a registration released (over 45 days past its expiry) is left to the rules that were there before', async () => {
    keepOn();
    const w = world();
    await lapse(w, 'past_due');
    while (w.clock() < T0 + 415 * DAY) { w.tick(10 * DAY); await w.sweep(); }
    await pay(w);
    await sweeps(w, 2);
    expect(renewOnCalls(w)).toBe(0);
    expect(renewAlerts(w)).toEqual([]);
  });

  for (const { hand, kind } of kinds) {
    it(`switch off, ${kind}: unchanged. Paid inside the grace window, Vercel auto-renew stays off and nobody is told`, async () => {
      const w = world({ hand });
      await lapse(w);
      await pay(w);
      await sweeps(w, 3);
      expect(renewOnCalls(w)).toBe(0);
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(w.notifySupport).not.toHaveBeenCalled();
      expect(statusBody(w.row(), w.clock()).state).toBe('expired');
    });
  }

  // ─── H56G review round 1 ───

  const keys = (w: ReturnType<typeof world>) => Object.keys(w.row().alerts_sent ?? {});
  /** The open invoice is paid, read straight by the payer refresh (no sweep), so one syncAutoRenew call can be watched on its own. */
  async function payDirect(w: ReturnType<typeof world>) {
    w.subs.sub_k1 = mkSub({ current_period_end: PAID_UNTIL / 1000 });
    w.tick(13 * 3600_000);
    const row = await refreshFromPayer(w.row(), stripePayerStatus(w.subs.sub_k1, w.clock()), w.flow);
    expect(row).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: false });
    return row;
  }

  for (const { hand, kind } of kinds) {
    it(`switch on, ${kind}: paid but set to end (sentence C), then renewal turned back on while the name is still not registered: auto-renew back on and support is told again (sentence A)`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 200 * DAY }); // Vercel's renewal does not land before the name is released
      await lapse(w);
      await pay(w, { cancel_at_period_end: true });
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(C)]]);
      expect(renewOnCalls(w)).toBe(0);
      await pay(w); // the owner turns renewal back on
      expect(renewOnCalls(w)).toBe(1);
      expect(w.renewsAtVercel()).toBe(true);
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(C)], [SUBJECT, body(A)]]);
      expect(keys(w)).toEqual(expect.arrayContaining([`kept-renew-asked:${REG_EXPIRED}`, `kept-renew-asked:${REG_EXPIRED}:end`]));
      w.tick(13 * 3600_000);
      await sweeps(w, 3);
      expect(w.notifySupport).toHaveBeenCalledTimes(2);
    });

    it(`switch on, ${kind}: told to renew by hand (sentence A), then set to end: no second mail (sentence C would say auto-renew was not turned back on)`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 200 * DAY });
      await lapse(w);
      await pay(w);
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(A)]]);
      await pay(w, { cancel_at_period_end: true });
      w.tick(13 * 3600_000);
      await sweeps(w, 3);
      expect(w.row().auto_renew).toBe(false);
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
    });

    it(`switch on, ${kind}: a subscription that never lapsed while Vercel's own renewal has not landed yet: auto-renew is PATCHed on once and support is told once (sentence A; review round 2)`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 30 * DAY });
      await w.takeOffline();
      w.tick(200 * DAY);
      w.subs.sub_k1 = mkSub({ current_period_end: PAID_UNTIL / 1000 }); // renewed normally, never past due
      while (w.clock() < T0 + 400 * DAY) { w.tick(13 * 3600_000); await w.sweep(); } // expired at T0 + 365 days, renewed 30 days later
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: true });
      expect(w.renewsAtVercel()).toBe(true);
      expect(renewOnCalls(w)).toBe(1); // review round 2 (was 0): Vercel's flag is not trusted while the name reads expired
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(A)]]); // review round 2 (was: nobody told)
      expect(expiresAt(w)).toBe(T0 + 730 * DAY); // Vercel renewed it by itself
    });

    it(`switch on, ${kind}: a registration released over 45 days ago is not turned back on and nobody is told by this rule`, async () => {
      keepOn();
      const w = world({ hand });
      await lapse(w);
      w.reg.registered.get(DOMAIN)!.expiresAt = w.clock() - 46 * DAY; // released at the registry
      const row = await payDirect(w);
      expect(row).toMatchObject({ failure_reason: OWNER_REMOVED });
      expect((await w.reg.api.lookup(DOMAIN))!.expiresAt).toBeLessThan(w.clock() - 45 * DAY);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { syncAutoRenew } = await import('../../lib/ios/domainFlow.js');
      await syncAutoRenew(row, w.flow);
      expect(renewOnCalls(w)).toBe(0);
      expect(renewAlerts(w)).toEqual([]);
    });

    for (const lag of [0, 200 * DAY]) {
      it(`switch on, ${kind}: reading Vercel fails right after auto-renew is turned back on: unsynced and nobody told yet; the next sweep finishes it (${lag ? 'still not registered: sentence A' : 'renewed: nobody told'})`, async () => {
        keepOn();
        const w = world({ hand, renewLagMs: lag });
        await lapse(w);
        const row = await payDirect(w);
        const setImpl = vi.mocked(w.reg.api.setAutoRenew).getMockImplementation()!;
        const ownedImpl = vi.mocked(w.reg.api.owned).getMockImplementation()!;
        let armed = true; // once: only the read right after the first auto-renew ON fails
        let failNextRead = false;
        vi.mocked(w.reg.api.setAutoRenew).mockImplementation(async (d: string, on: boolean) => { await setImpl(d, on); if (on && armed) { armed = false; failNextRead = true; } });
        vi.mocked(w.reg.api.owned).mockImplementation(async (d: string) => {
          if (failNextRead) { failNextRead = false; throw new Error('vercel 502'); }
          return ownedImpl(d);
        });
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { syncAutoRenew } = await import('../../lib/ios/domainFlow.js');
        await syncAutoRenew(row, w.flow);
        expect(renewOnCalls(w)).toBe(1);
        expect(w.renewsAtVercel()).toBe(true);
        expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: false });
        expect(w.notifySupport).not.toHaveBeenCalled();
        await w.sweep();
        expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: true });
        if (lag) {
          expect(await w.reg.api.owned(DOMAIN)).toBeNull();
          expect(renewAlerts(w)).toEqual([[SUBJECT, body(A)]]);
        } else {
          expect(expiresAt(w)).toBe(T0 + 730 * DAY);
          expect(w.notifySupport).not.toHaveBeenCalled();
        }
        w.tick(13 * 3600_000);
        await sweeps(w, 2);
        expect(w.notifySupport).toHaveBeenCalledTimes(lag ? 1 : 0);
      });
    }
  }

  for (const { hand, kind } of kinds) {
    it(`switch on, ${kind}: the sentence A mail fails to send once: the next refresh sends it (auto-renew already back on at Vercel by then)`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 200 * DAY });
      await lapse(w);
      w.notifySupport.mockRejectedValueOnce(new Error('mail down'));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await pay(w);
      expect(renewOnCalls(w)).toBe(1);
      expect(w.renewsAtVercel()).toBe(true);
      expect(w.notifySupport).toHaveBeenCalledTimes(1); // the failed send
      w.tick(13 * 3600_000);
      await sweeps(w, 2);
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(A)], [SUBJECT, body(A)]]); // the failed one, then the one that went out
      expect(Object.keys(w.row().alerts_sent ?? {})).toContain(`kept-renew-asked:${REG_EXPIRED}`);
      expect(renewOnCalls(w)).toBe(1); // already on: not sent again
      w.tick(13 * 3600_000);
      await sweeps(w, 2);
      expect(w.notifySupport).toHaveBeenCalledTimes(2);
    });
  }

  it('switch on, hand-set-up name past due until its registration was released (over 45 days past its expiry), then paid: not turned back on, nobody told by this rule', async () => {
    keepOn();
    const w = world({ hand: true });
    await lapse(w, 'past_due');
    while (w.clock() < T0 + 415 * DAY) { w.tick(10 * DAY); await w.sweep(); }
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED }); // still kept: the bound below is what decides
    expect((await w.reg.api.lookup(DOMAIN))!.expiresAt).toBeLessThan(w.clock() - 45 * DAY);
    await pay(w);
    await sweeps(w, 2);
    expect(renewOnCalls(w)).toBe(0);
    expect(renewAlerts(w)).toEqual([]);
  });

  // ─── H56G review round 2: Vercel's auto-renew flag is not trusted ───

  const daily = async (w: ReturnType<typeof world>, until: number) => { while (w.clock() < until) { w.tick(DAY); await w.sweep(); } };
  const PAID1 = T0 + 372 * DAY; // the renewal at T0 + 200 days paid the period to here (past the registration's expiry at T0 + 365 days)
  /** Vercel refuses auto-renew OFF (domain_not_renewable, swallowed as gone by the usual rule), and ON too when `onFails`. */
  function refuseAtVercel(w: ReturnType<typeof world>, onFails: boolean) {
    const impl = vi.mocked(w.reg.api.setAutoRenew).getMockImplementation()!;
    vi.mocked(w.reg.api.setAutoRenew).mockImplementation(async (d: string, on: boolean) => {
      if (!on || onFails) throw new VercelApiError(400, 'domain_not_renewable');
      return impl(d, on);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  }

  for (const { hand, kind } of kinds) {
    it(`switch on, ${kind}: never lapsed, Vercel auto-renew on but its renewal never lands before the release: support is told once (sentence A), not left 'disconnected' in silence`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 200 * DAY });
      await w.takeOffline();
      w.tick(200 * DAY);
      w.subs.sub_k1 = mkSub({ current_period_end: PAID_UNTIL / 1000 }); // renewed normally, never past due
      await daily(w, T0 + 380 * DAY);
      expect(w.renewsAtVercel()).toBe(true);
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(renewOnCalls(w)).toBe(1);
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(A)]]);
      expect(keys(w)).toEqual(expect.arrayContaining([`kept-renew-asked:${REG_EXPIRED}`, `kept-renew-on:${REG_EXPIRED}`]));
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: true, auto_renew_synced: true, registration_expires_at: REG_EXPIRED });
      expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
      await daily(w, T0 + 409 * DAY); // up to the 45-day release: not PATCHed again, not told again
      expect(renewOnCalls(w)).toBe(1);
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
    });

    for (const onFails of [false, true]) {
      it(`switch on, ${kind}: expired with Vercel auto-renew on, then past due (OFF refused: domain_not_renewable), then paid: ${onFails ? 'ON refused too: support is told once (sentence B), the row stays unsynced' : 'auto-renew ON and support is told once (sentence A)'}`, async () => {
        keepOn();
        const w = world({ hand, renewLagMs: 200 * DAY });
        await w.takeOffline();
        refuseAtVercel(w, onFails);
        w.tick(200 * DAY);
        w.subs.sub_k1 = mkSub({ current_period_end: PAID1 / 1000 });
        await daily(w, T0 + 373 * DAY);
        w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: PAID1 / 1000 });
        await daily(w, T0 + 379 * DAY);
        expect(w.renewsAtVercel()).toBe(true); // the OFF for the lapse was refused
        w.subs.sub_k1 = mkSub({ current_period_end: (PAID1 + 365 * DAY) / 1000 }); // paid after all
        await daily(w, T0 + 409 * DAY);
        const mails = renewAlerts(w);
        expect(mails).toHaveLength(1);
        expect(mails[0][1]).toContain(` ${onFails ? B : A} `);
        expect(mails[0][1]).toContain(`Registration expired: ${REG_EXPIRED}`);
        expect(w.notifySupport).toHaveBeenCalledTimes(1);
        expect(renewOnCalls(w)).toBeGreaterThanOrEqual(1);
        expect(keys(w)).toContain(`kept-renew-asked:${REG_EXPIRED}`);
        expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, auto_renew: true, auto_renew_synced: !onFails });
        expect(statusBody(w.row(), w.clock()).state).toBe('disconnected');
      });
    }

    it(`switch on, ${kind}: expired with Vercel auto-renew on (turned on, told once), then past due (OFF accepted), then paid: auto-renew is turned on again, not told again`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 200 * DAY });
      await w.takeOffline();
      w.tick(200 * DAY);
      w.subs.sub_k1 = mkSub({ current_period_end: PAID1 / 1000 });
      await daily(w, T0 + 373 * DAY);
      expect(renewOnCalls(w)).toBe(1);
      expect(keys(w)).toContain(`kept-renew-on:${REG_EXPIRED}`);
      w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: PAID1 / 1000 });
      await daily(w, T0 + 379 * DAY);
      expect(w.renewsAtVercel()).toBe(false); // the OFF for the lapse went through
      w.subs.sub_k1 = mkSub({ current_period_end: (PAID1 + 365 * DAY) / 1000 }); // paid after all
      await daily(w, T0 + 409 * DAY);
      expect(renewOnCalls(w)).toBe(2);
      expect(w.renewsAtVercel()).toBe(true);
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(renewAlerts(w)).toHaveLength(1);
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
      expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: true });
    });

    it(`switch on, ${kind}: past due before the expiry (OFF refused: domain_not_renewable, Vercel auto-renew stays on), expired while past due, then paid: auto-renew ON and support is told once (sentence A)`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 200 * DAY });
      await w.takeOffline();
      refuseAtVercel(w, false);
      w.tick(200 * DAY);
      const PAID0 = T0 + 355 * DAY;
      w.subs.sub_k1 = mkSub({ current_period_end: PAID0 / 1000 });
      await daily(w, PAID0 + DAY);
      w.subs.sub_k1 = mkSub({ status: 'past_due', current_period_end: PAID0 / 1000 });
      await daily(w, T0 + 375 * DAY); // expired at T0 + 365 days while past due: nothing to say yet (not paid)
      expect(w.renewsAtVercel()).toBe(true);
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(renewAlerts(w)).toEqual([]);
      w.subs.sub_k1 = mkSub({ current_period_end: (PAID0 + 365 * DAY) / 1000 }); // paid after all
      await daily(w, T0 + 405 * DAY);
      expect(renewOnCalls(w)).toBe(1);
      const mails = renewAlerts(w);
      expect(mails).toHaveLength(1);
      expect(mails[0][1]).toContain(` ${A} `);
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
      expect(w.row()).toMatchObject({ state: 'detached', auto_renew: true, auto_renew_synced: true });
    });

    it(`switch on, ${kind}: never lapsed but set to end, Vercel's renewal not landed at the expiry: auto-renew is not turned on by this rule and support is told once (sentence C)`, async () => {
      keepOn();
      const w = world({ hand, renewLagMs: 200 * DAY });
      await w.takeOffline();
      w.tick(200 * DAY);
      w.subs.sub_k1 = mkSub({ current_period_end: PAID_UNTIL / 1000, cancel_at_period_end: true });
      await daily(w, T0 + 360 * DAY);
      const before = renewOnCalls(w);
      await daily(w, T0 + 400 * DAY);
      expect(renewOnCalls(w)).toBe(before); // nothing turned on after the expiry
      expect(await w.reg.api.owned(DOMAIN)).toBeNull();
      expect(renewAlerts(w)).toEqual([[SUBJECT, body(C)]]);
      expect(keys(w)).toContain(`kept-renew-asked:${REG_EXPIRED}:end`);
      expect(w.notifySupport).toHaveBeenCalledTimes(1);
    });
  }
});
