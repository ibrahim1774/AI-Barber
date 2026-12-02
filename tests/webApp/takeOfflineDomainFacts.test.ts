// A4 (review round 1): what a web take offline does to the site's CUSTOM DOMAIN, pinned on the real code, and the words of
// docs/one-account-app-contract.md 6b that state it (the app's and the web's wording is built from that table).
// Real: releaseDomainsForRemoval (what every web take offline runs, lib/ios/removeSiteLive.ts releaseDomains), sweepManualDomains and sweepDomains
// (the 10 minute domain sweep, api/ios/domain-sweep.ts), claimDomainSubscription, domainSaleRefusal, the Mark live link. Fakes: the domains table, Vercel, Stripe, mail.
// "Publish again" is modelled by what lib/webApp/publishFlow.ts does to the domain: nothing with SAFE_TAKE_OFFLINE off, clearOwnerRemoved(slug) with it on
// (pinned in tests/webApp/safeTakeOffline.test.ts).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { DOMAIN_SESSION_APP, claimDomainSubscription, domainSaleRefusal, domainSig } from '../../lib/webDomains.js';
import { projectFor, releaseDomainsForRemoval, sweepDomains, type DomainFlowDeps } from '../../lib/ios/domainFlow.js';
import { OWNER_REMOVED } from '../../lib/ios/domainsRepo.js';
import { makePayer } from '../../lib/ios/domainLive.js';
import { runDomainAction, signDomainAction, sweepManualDomains, type ManualEnv } from '../../lib/webApp/domainManual.js';
import { fakeRegistrar } from '../ios/fakeRegistrar.js';
import { fakeDomainsRepo } from '../ios/fakeDomainsRepo.js';
import { fakeManual } from './fakeManual.js';

const T0 = 1_800_000_000_000;
const DAY = 24 * 3600_000;
const SECRET = 'test-domain-secret';
const SLUG = 'fresh-cuts';
const DOMAIN = 'freshcuts.com';
const FIRST = 'stripe:sub_m1';
const SECOND = 'stripe:sub_m2';

afterEach(() => vi.restoreAllMocks());

function mkSub(id: string) {
  return {
    id, status: 'active', livemode: true, customer: 'cus_cust0001', cancel_at_period_end: false, cancel_at: null, current_period_end: (T0 + 365 * DAY) / 1000,
    metadata: { type: 'domain_purchase', app: DOMAIN_SESSION_APP, domain: DOMAIN, siteId: SLUG, sig: domainSig(SECRET, DOMAIN, SLUG), fulfil: 'manual' },
    items: { data: [{ quantity: 1, price: { id: 'p', currency: 'usd', unit_amount: 3900, recurring: { interval: 'year', interval_count: 1 } } }] },
  };
}

function world() {
  let now = T0;
  const clock = () => now;
  const reg = fakeRegistrar({ now: clock });
  const repo = fakeDomainsRepo([], clock);
  const subs: Record<string, any> = { sub_m1: mkSub('sub_m1'), sub_m2: mkSub('sub_m2') };
  const getSubscription = vi.fn(async (id: string) => (subs[id] ? structuredClone(subs[id]) : null));
  const hooks = { onDomainLinked: vi.fn(async (): Promise<unknown> => 'republished'), onDomainUnlinked: vi.fn(async () => {}) };
  // Like Stripe: the subscription is cancelled now, before its period ended.
  const cancelAndRefund = vi.fn(async (id: string) => { subs[id] = { ...subs[id], status: 'canceled', ended_at: Math.floor(now / 1000) }; });
  const notifySupport = vi.fn(async () => {});
  const flow = {
    repo, vercel: reg.api, contact: null,
    verifyDomain: vi.fn(async () => { throw new Error('no Apple'); }), verifySite: vi.fn(async () => { throw new Error('no Apple'); }),
    payer: makePayer(async () => { throw new Error('no Apple'); }, getSubscription, clock),
    sitePurchase: async () => null, hooks, now: clock, notifySupport, cancelAndRefund, probeHttps: vi.fn(async () => true),
  } as unknown as DomainFlowDeps;
  const fm = fakeManual({ getSubscription, isWebAppSite: vi.fn(async () => true) }); // a web-app site: its orders are always set up by hand
  const env: ManualEnv = { flow, manual: fm.deps, cancelAndRefund: (id) => cancelAndRefund(id), notifySupport };
  const claimDeps = { flow, cancelAndRefund: (id: string) => cancelAndRefund(id), notifySupport, manual: fm.deps };
  const w = {
    reg, repo, subs, fm, flow, cancelAndRefund,
    tick: (ms: number) => { now += ms; },
    /** The barber paid for the domain (hosted Checkout return or one-click): the order waits to be set up by hand. */
    order: (id = 'sub_m1') => claimDomainSubscription(structuredClone(subs[id]), { domain: DOMAIN, slug: SLUG, subscriptionId: id }, false, claimDeps),
    /**
     * The order was set up by hand and marked live: the domain is CONNECTED (state manual_live, linked_at set).
     * `outside`: the name was bought at another registrar, not through the server's Vercel team (the order mail allows it, and Mark live
     * does not check the registration). The registrar then knows no registration of ours, and the name reads as taken.
     */
    connect: async (outside = false) => {
      if (outside) reg.takeByStranger(DOMAIN);
      else reg.seed(DOMAIN, 1, false);
      await reg.api.addProjectDomain(projectFor(SLUG), DOMAIN); await reg.api.addProjectDomain(projectFor(SLUG), `www.${DOMAIN}`, DOMAIN);
      const t = signDomainAction(fm.deps.linkSecret, { a: 'live', k: FIRST, d: DOMAIN, s: SLUG, exp: now + 30 * DAY });
      expect((await runDomainAction(t, env)).status).toBe(200);
    },
    /** The domain step of every web take offline (browser with the switch off or on, and the native web account). */
    takeOffline: () => releaseDomainsForRemoval(SLUG, flow),
    /** The domain step of a web publish: only with SAFE_TAKE_OFFLINE=1 is the owner-removed mark lifted. */
    publishAgain: async (safe: boolean) => { if (safe) await repo.clearOwnerRemoved(SLUG); },
    /** One run of the domain cron: the state machine's sweep, then the manual orders' sweep (api/ios/domain-sweep.ts). */
    sweep: async () => { await sweepDomains(flow, { deadline: now + 120_000 }); await sweepManualDomains(env, now + 120_000); now += 10 * 60_000; },
    row: (k = FIRST) => repo.rows.get(k)!,
    onProject: () => [...(reg.projects.get(projectFor(SLUG))?.keys() ?? [])].sort(),
  };
  return w;
}

describe('a web take offline and a domain order that is paid but NOT set up yet (awaiting_setup)', () => {
  for (const safe of [false, true]) {
    it(`SAFE_TAKE_OFFLINE ${safe ? '1' : 'off'}: the order is closed, the next sweep cancels the domain subscription and refunds it in full, once; publishing again does not bring it back`, async () => {
      const w = world();
      expect((await w.order()).status).toBe(202);
      expect(w.row()).toMatchObject({ state: 'awaiting_setup', linked_at: null });
      await w.sweep(); // the order mails
      const mailsBefore = w.fm.toCustomer().length;

      await w.takeOffline(); // not refused: awaiting_setup is not a purchase in flight
      expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
      expect(w.cancelAndRefund).not.toHaveBeenCalled(); // the call itself moves no money

      await w.sweep(); await w.sweep();
      expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
      expect(w.cancelAndRefund).toHaveBeenCalledWith('sub_m1');
      expect(w.subs.sub_m1.status).toBe('canceled');
      expect(w.row().refunded_at).toBeTruthy();
      // Only the orders inbox is told ("order void, do not buy"). The barber gets no email from this.
      expect(w.fm.toOrders().filter((s) => /^Domain order void/.test(s.mail.subject))).toHaveLength(1);
      expect(w.fm.toCustomer()).toHaveLength(mailsBefore);

      await w.publishAgain(safe);
      await w.sweep(); await w.sweep();
      expect(w.row().state).toBe('detached');
      expect(w.row().refunded_at).toBeTruthy();
      expect(w.onProject()).toEqual([]);
      expect(w.reg.api.buy).not.toHaveBeenCalled();
      expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
    });
  }
});

describe('the refund of a waiting order does not depend on when the payer was last asked', () => {
  // The cron runs the state machine's sweep first; its refresh pass also visits detached rows whose payer check is old or missing.
  for (const [name, before] of [
    ['never asked (the take offline lands before any sweep)', async (_w: ReturnType<typeof world>) => {}],
    ['asked 13 hours ago', async (w: ReturnType<typeof world>) => { await w.sweep(); w.tick(13 * 3600_000); }],
  ] as const) {
    it(`${name}: still one cancel and full refund by the next sweep`, async () => {
      const w = world();
      await w.order();
      await before(w);
      await w.takeOffline();
      await w.sweep();
      expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
      expect(w.cancelAndRefund).toHaveBeenCalledWith('sub_m1');
      expect(w.row().refunded_at).toBeTruthy();
      await w.sweep(); await w.sweep();
      expect(w.cancelAndRefund).toHaveBeenCalledTimes(1);
    });
  }
});

describe('a web take offline and a domain that is already CONNECTED (manual_live)', () => {
  it('SAFE_TAKE_OFFLINE off: detached and left detached. Not cancelled, not refunded, still billing; publishing again does not bring it back', async () => {
    const w = world();
    await w.order(); await w.connect();
    expect(w.row()).toMatchObject({ state: 'manual_live' });
    expect(w.row().linked_at).toBeTruthy();
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);

    await w.takeOffline();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.onProject()).toEqual([]); // off the website

    await w.sweep(); await w.sweep();
    await w.publishAgain(false);
    await w.sweep(); await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, refunded_at: null });
    expect(w.onProject()).toEqual([]);
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
    expect(w.subs.sub_m1.status).toBe('active'); // the $39 a year keeps billing until the owner cancels it
  });

  it('SAFE_TAKE_OFFLINE=1: publishing again lifts the mark and the next domain sweep puts the domain back on the website (not the publish itself)', async () => {
    const w = world();
    await w.order(); await w.connect();
    await w.takeOffline();
    await w.sweep();
    expect(w.onProject()).toEqual([]);

    await w.publishAgain(true);
    expect(w.onProject()).toEqual([]); // not yet: the publish only lifts the mark
    await w.sweep(); await w.sweep();
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    expect(['attached', 'live']).toContain(w.row().state);
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
    expect(w.subs.sub_m1.status).toBe('active');
  });

  it('SAFE_TAKE_OFFLINE off: the web has no free way back. Replaying the first purchase changes nothing; buying the same name again is a NEW $39 a year subscription and a new order, and the first subscription is not cancelled', async () => {
    const w = world();
    await w.order(); await w.connect();
    await w.takeOffline();
    await w.sweep();
    await w.publishAgain(false);

    // The first, still paid subscription again (the Checkout return replayed): its detached row is answered as is.
    const replay = await w.order('sub_m1');
    expect(replay.body).not.toMatchObject({ state: 'awaiting-setup' });
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.onProject()).toEqual([]);

    // The server does sell the site its own detached name again.
    expect(await domainSaleRefusal(w.flow, SLUG, DOMAIN)).toBeNull();
    const again = await w.order('sub_m2');
    expect(again.status).toBe(202);
    expect(again.body).toMatchObject({ state: 'awaiting-setup' }); // a new order that waits to be set up by hand again
    expect(w.row(SECOND)).toMatchObject({ state: 'awaiting_setup', domain: DOMAIN, site_slug: SLUG });
    expect(w.row(FIRST)).toMatchObject({ state: 'failed', failure_reason: 'moved-to-new-subscription' });
    await w.sweep(); await w.sweep();
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
    expect(w.subs.sub_m1.status).toBe('active'); // two domain subscriptions now bill, until the owner cancels the first
    expect(w.subs.sub_m2.status).toBe('active');
  });
});

// Review round 2. The connected rows above hold only for a name bought through the server's Vercel team (connect() seeds it there).
// The order mail also allows another registrar, and Mark live does not check where the name is registered.
describe('a connected domain whose name was NOT bought through the server\'s Vercel team (another registrar)', () => {
  it('Mark live accepts it: the domain is connected (manual_live) although the registrar knows no registration of ours', async () => {
    const w = world();
    await w.order(); await w.connect(true);
    expect(w.row()).toMatchObject({ state: 'manual_live' });
    expect(w.onProject()).toEqual([DOMAIN, `www.${DOMAIN}`]);
    expect(await w.reg.api.owned(DOMAIN)).toBeNull();
    expect(await w.reg.api.lookup(DOMAIN)).toBeNull();
  });

  it('SAFE_TAKE_OFFLINE off: no way back on the web at all. The server refuses to sell the name again (409), publishing again changes nothing, and the subscription keeps billing', async () => {
    const w = world();
    await w.order(); await w.connect(true);
    await w.takeOffline();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED });
    expect(w.onProject()).toEqual([]);

    await w.sweep(); await w.sweep();
    await w.publishAgain(false);
    await w.sweep(); await w.sweep();
    expect(w.row()).toMatchObject({ state: 'detached', failure_reason: OWNER_REMOVED, refunded_at: null });
    expect(w.onProject()).toEqual([]);

    // Unlike a name on the Vercel team (domainSaleRefusal null in the test above), this one cannot be bought back.
    expect(await domainSaleRefusal(w.flow, SLUG, DOMAIN)).toEqual({ status: 409, body: { error: 'Domain is not available' } });
    expect(w.reg.api.buy).not.toHaveBeenCalled();
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
    expect(w.subs.sub_m1.status).toBe('active');
  });

  it('SAFE_TAKE_OFFLINE=1: publishing again does NOT bring it back. The sweep finds no registration, the row goes to failed (registration-expired), nothing is attached, cancelled or refunded, and the barber gets no email', async () => {
    const w = world();
    await w.order(); await w.connect(true);
    await w.takeOffline();
    await w.sweep();
    const mailsBefore = w.fm.toCustomer().length;

    await w.publishAgain(true);
    for (let i = 0; i < 6; i++) await w.sweep();
    expect(w.row()).toMatchObject({ state: 'failed', failure_reason: 'registration-expired', refunded_at: null });
    expect(w.onProject()).toEqual([]);
    expect(w.reg.api.buy).not.toHaveBeenCalled();
    expect(w.cancelAndRefund).not.toHaveBeenCalled();
    expect(w.subs.sub_m1.status).toBe('active'); // still billing
    expect(w.fm.toCustomer()).toHaveLength(mailsBefore);
    // And the name still cannot be bought back on the web.
    expect(await domainSaleRefusal(w.flow, SLUG, DOMAIN)).toEqual({ status: 409, body: { error: 'Domain is not available' } });
  });
});

// The words. A doc-only fix can only be pinned by reading the doc: these fail on the round-0 text of 6b and pass on the corrected one.
describe('docs/one-account-app-contract.md 6b states those facts', () => {
  const doc = readFileSync(new URL('../../docs/one-account-app-contract.md', import.meta.url), 'utf8');
  const sec = doc.slice(doc.indexOf('\n## 6b.'), doc.indexOf('\n## 6c.'));
  const rowsOf = (start: string) => sec.split('\n').filter((l) => l.startsWith(`| ${start}`));
  const cells = (line: string) => line.split('|').slice(2, 5).map((c) => c.trim());

  it('the section and its table are found', () => {
    expect(sec.length).toBeGreaterThan(1000);
    expect(rowsOf('The live website')).toHaveLength(1);
  });

  it('never promises a free way to add the detached domain again', () => {
    expect(sec).not.toMatch(/6a: free/);
    expect(sec).not.toMatch(/adds the same name again/);
    expect(sec).not.toMatch(/domain needing to be added again/);
    expect(sec).toMatch(/Never tell the owner the domain can be added again for free/);
    expect(sec).toMatch(/overrides 6a/);
  });

  // Review round 2: 6a is the section the app is told to use. Its custom domain bullet must not say what this table calls false.
  it('6a (the routes the app uses) no longer says a web site\'s detached domain is added again in Settings for free, and points to this table', () => {
    const a = doc.slice(doc.indexOf('\n## 6. '), doc.indexOf('\n## 6b.'));
    expect(a.length).toBeGreaterThan(1000);
    const bullets = a.split('\n').filter((l) => l.startsWith('- Custom domain: '));
    expect(bullets).toHaveLength(1);
    const [b] = bullets;
    expect(b).toMatch(/domainDetached/);
    expect(b).toMatch(/domainReattachesOnPublish/);
    expect(b).not.toMatch(/that is free/);
    expect(b).not.toMatch(/adds the same name again in Settings/);
    expect(b).not.toMatch(/no new purchase/);
    expect(b).toMatch(/6b/);
    expect(b).toMatch(/Never tell the owner of a web site to connect the domain again in Settings/);
    expect(b).toMatch(/\/api\/ios\/domain\/claim/); // why Settings cannot do it: that route needs App Store purchases
    expect(a).not.toMatch(/must be reconnected by the barber/); // the last bullet of the take-offline list said this
    expect(sec).not.toMatch(/6a still says/); // 6b no longer has to correct 6a
  });

  it('the connected row says it holds only for a name bought through the server\'s Vercel team, and what happens to any other name', () => {
    const [off, on, native] = cells(rowsOf('Custom domain that is already connected')[0]);
    // Switch off: the web refuses to sell such a name again, so there is no way back at all.
    expect(off).toMatch(/not bought through the server's Vercel team/);
    expect(off).toMatch(/409/);
    expect(off).toMatch(/no way back/);
    // Switch on: the sweep puts back only a name bought through the team; any other is not put back and keeps billing.
    expect(on).toMatch(/only (for|when|if) /);
    expect(on).toMatch(/bought through the server's Vercel team/);
    expect(on).toMatch(/is NOT put back/);
    expect(on).toMatch(/`failed`/);
    expect(on).toMatch(/keeps billing/);
    expect(native).toMatch(/does not say whether the name will really come back/);
  });

  it('the wording rules no longer allow "publishing again brings the domain back" as a promise', () => {
    expect(sec).not.toMatch(/Say that publishing again brings the domain back only when/);
    expect(sec).toMatch(/Never promise that publishing again brings the domain back/);
    expect(sec).not.toMatch(/a connected domain comes back by itself some minutes after the next publish\. In every column/);
  });

  it('splits the domain into two rows: already connected, and paid but not set up yet', () => {
    expect(rowsOf('Custom domain |')).toHaveLength(0); // the one blanket row is gone
    const [connected] = rowsOf('Custom domain that is already connected');
    const [waiting] = rowsOf('Custom domain order that is paid but not set up yet');
    expect(connected).toBeTruthy();
    expect(waiting).toBeTruthy();

    const [off, on, native] = cells(connected);
    expect(off).toMatch(/NOT cancelled and NOT refunded/);
    expect(off).toMatch(/keeps billing/);
    expect(off).toMatch(/does NOT bring the domain back/);
    expect(off).toMatch(/NEW \$39 a year subscription/);
    expect(on).toMatch(/domain sweep/); // back by the sweep after the publish, not by the publish itself
    expect(native).toMatch(/domainReattachesOnPublish/);

    for (const c of cells(waiting)) {
      expect(c).toMatch(/CLOSED/);
      expect(c).toMatch(/refund/);
      expect(c).not.toMatch(/keeps billing until the owner cancels/);
    }
    expect(cells(waiting)[0]).toMatch(/cancels the domain subscription and refunds the \$39 in full/);
    expect(cells(waiting)[0]).toMatch(/does NOT bring the order back/);
  });

  it('the summary under the table no longer says the switch brings every domain back', () => {
    expect(sec).not.toMatch(/publishing again brings the site and the domain back/);
    expect(sec).toMatch(/closed and refunded/);
  });
});
