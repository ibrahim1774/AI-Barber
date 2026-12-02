// DOMAIN_KEEP_ON_OFFLINE=1 (default off): a web take offline keeps a paid, connected custom domain (H56 / H22), a waiting domain order
// is not closed in silence (H57), and an App Store domain paid again after it lapsed is renewed instead of waiting (H159).
// Real: releaseDomainsForRemoval (every web take offline), sweepDomains + sweepManualDomains (the 10 minute domain cron), statusBody /
// webStatusBody, webDomainRenewal, webDomainPanelStatus, onPlanEnded, runWebPublish's domain step. Fakes: the domains table, Vercel, Stripe, mail.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { projectFor, releaseDomainsForRemoval, statusBody, sweepDomains, type DomainFlowDeps } from '../../lib/ios/domainFlow.js';
import { OWNER_REMOVED, OWNER_REPUBLISHED, supabaseDomains, type DomainRow } from '../../lib/ios/domainsRepo.js';
import { makePayer } from '../../lib/ios/domainLive.js';
import { sweepManualDomains, webStatusBody, type ManualEnv } from '../../lib/webApp/domainManual.js';
import { webDomainPanelStatus, webDomainRenewal, webRowFor, type PanelDeps } from '../../lib/webDomains.js';
import { onPlanEnded } from '../../lib/webApp/domainPlanEnd.js';
import { runWebPublish, type WebPublishDeps } from '../../lib/webApp/publishFlow.js';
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
function world(opts: { hand?: boolean; outside?: boolean } = {}) {
  let now = T0;
  const clock = () => now;
  const reg = fakeRegistrar({ now: clock });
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
  const fm = fakeManual({ getSubscription, isWebAppSite: vi.fn(async () => true) });
  const env: ManualEnv = { flow, manual: fm.deps, cancelAndRefund: (id) => cancelAndRefund(id), notifySupport };
  const setRenewal = vi.fn(async (id: string, cancel: boolean) => { subs[id] = { ...subs[id], cancel_at_period_end: cancel }; return { ok: true, status: 200, data: {} }; });
  const panel: PanelDeps = {
    authorize: async () => ({ ok: true, target: SLUG, actor: 'web-user', userId: 'u1' } as any),
    flow: { repo },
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
    expect(webStatusBody(w.row())).toMatchObject({ state: 'disconnected', canReconnect: true, canTurnOffRenewal: true });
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
    expect((await webRowFor(SLUG, { flow: { repo: w.repo } }))!.original_transaction_id).toBe(KEY);
    vi.unstubAllEnvs();
    expect((await webRowFor(SLUG, { flow: { repo: w.repo } }))!.original_transaction_id).toBe('stripe:sub_k2'); // switch off: as before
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
  it('fake: lifts only kept website rows the machine bought; never a waiting order, a refunded row, an App Store row, another site', async () => {
    const base = { source: 'stripe' as const, site_slug: SLUG, state: 'detached' as const, failure_reason: OWNER_REMOVED, vercel_bought_at: iso(T0) };
    const repo = fakeDomainsRepo([
      blankRow({ ...base, original_transaction_id: 'stripe:a', domain: 'a.com' }),
      blankRow({ ...base, original_transaction_id: 'stripe:b', domain: 'b.com', vercel_bought_at: null }),
      blankRow({ ...base, original_transaction_id: 'stripe:c', domain: 'c.com', refunded_at: iso(T0) }),
      blankRow({ ...base, original_transaction_id: '123', domain: 'd.com', source: 'apple' }),
      blankRow({ ...base, original_transaction_id: 'stripe:e', domain: 'e.com', site_slug: 'other' }),
    ]);
    await repo.liftOwnerRemoved!(SLUG);
    expect(repo.rows.get('stripe:a')!.failure_reason).toBe(OWNER_REPUBLISHED);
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
    expect(calls.filter((c) => c.method === 'not').map((c) => c.args)).toContainEqual(['vercel_bought_at', 'is', null]);
  });
});

describe('H56: a hand-set-up website domain (manual_live) taken offline', () => {
  it('switch on: disconnected, renewal can be turned off, and the machine never writes Vercel auto-renew for it', async () => {
    keepOn();
    const w = world({ hand: true });
    await w.takeOffline();
    expect(statusBody(w.row(), w.clock())).toMatchObject({ state: 'disconnected', canTurnOffRenewal: true, canReconnect: false });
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
    return domainFacts([SLUG], site, fakeDomainsRepo(rows));
  };
  const machineLive = row({ state: 'live', vercel_bought_at: iso(T0), linked_at: iso(T0) });

  it('switch off: unchanged (a web site reattaches only with SAFE_TAKE_OFFLINE=1)', async () => {
    expect(await facts([machineLive])).toEqual({ domainDetached: true, domainReattachesOnPublish: false });
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    expect(await facts([machineLive])).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    expect(await facts([])).toEqual({ domainDetached: false, domainReattachesOnPublish: false });
  });

  it('switch on: true for a connected domain the machine bought (or one already kept), whatever SAFE_TAKE_OFFLINE says; false for a waiting order', async () => {
    keepOn();
    expect(await facts([machineLive])).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    expect(await facts([row({ state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: iso(T0) })])).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
    expect(await facts([row({ state: 'awaiting_setup' })])).toEqual({ domainDetached: true, domainReattachesOnPublish: false });
    expect(await facts([row({ state: 'detached', failure_reason: OWNER_REMOVED, vercel_bought_at: iso(T0), refunded_at: iso(T0) })])).toEqual({ domainDetached: true, domainReattachesOnPublish: false });
    vi.stubEnv('SAFE_TAKE_OFFLINE', '1');
    expect(await facts([row({ state: 'awaiting_setup' })])).toEqual({ domainDetached: true, domainReattachesOnPublish: false });
    // An App Store site: unchanged (always true when it has a domain).
    expect(await facts([row({ state: 'live', source: 'apple', original_transaction_id: '1' })], 'apple')).toEqual({ domainDetached: true, domainReattachesOnPublish: true });
  });
});
