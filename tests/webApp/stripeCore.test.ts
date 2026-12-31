import { describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { INTERVALS, PORTAL_CONFIG_ENV, PRICES, PRICE_CENTS, PRICE_ENV, PRICE_GROUPS, TIERS, groupConfigured, paidGroupOf, portalConfigFor, priceIdClashes, isEntitledStatus, keyMode, priceIdFor, rowFromSubscription, tierForPriceId, verifyStripeSignature } from '../../lib/webApp/stripeCore';

const env = { STRIPE_WEBAPP_PRICE_WEBSITE_MONTH: 'p_wm', STRIPE_WEBAPP_PRICE_BOOKINGS_YEAR: 'p_by' };
const sign = (raw: string, secret: string, t: number) => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')}`;
const sub = (over: any = {}) => ({ id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at_period_end: false, metadata: { app: 'aibarber-app', user_id: 'u1', site_slug: 'joes' }, items: { data: [{ price: { id: 'p_by' }, current_period_end: 1800000000 }] }, ...over });

describe('web app stripe core', () => {
  it('the standard web prices: $10 / $19 / $29 a month, $96 / $182 / $278 a year', () => {
    expect(PRICES).toEqual({ website: { month: 1000, year: 9600 }, bookings: { month: 1900, year: 18200 }, store: { month: 2900, year: 27800 } });
  });
  it('yearly is 20% off twelve months, rounded down to a whole dollar', () => {
    for (const t of TIERS) expect(PRICES[t].year).toBe(Math.floor((PRICES[t].month * 12 * 0.8) / 100) * 100);
  });
  it('maps price ids both ways', () => {
    expect(priceIdFor('website', 'month', env)).toBe('p_wm');
    expect(priceIdFor('store', 'year', env)).toBeNull();
    expect(tierForPriceId('p_by', env)).toEqual({ tier: 'bookings', interval: 'year', group: 'base' });
    expect(tierForPriceId('other', env)).toBeNull();
  });
  it('verifies signatures, rejects tampering and stale timestamps', () => {
    const now = 1_700_000_000;
    expect(verifyStripeSignature('{"a":1}', sign('{"a":1}', 's', now), 's', now)).toBe(true);
    expect(verifyStripeSignature('{"a":2}', sign('{"a":1}', 's', now), 's', now)).toBe(false);
    expect(verifyStripeSignature('{"a":1}', sign('{"a":1}', 'x', now), 's', now)).toBe(false);
    expect(verifyStripeSignature('{"a":1}', sign('{"a":1}', 's', now - 1000), 's', now)).toBe(false);
    expect(verifyStripeSignature('{"a":1}', undefined, 's', now)).toBe(false);
  });
  it('builds a row only for our tagged subscriptions', () => {
    expect(rowFromSubscription(sub(), false, env)).toMatchObject({ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', site_slug: 'joes', tier: 'bookings', billing_interval: 'year', status: 'active', environment: 'test' });
    expect(rowFromSubscription(sub({ metadata: {} }), true, env)).toBeNull();
    expect(rowFromSubscription(sub({ metadata: { app: 'other' } }), true, env)).toBeNull();
    expect(rowFromSubscription(sub(), true, env, true)?.status).toBe('canceled');
    // unknown price: stored but not entitled, so access can still end
    const bad = rowFromSubscription(sub({ items: { data: [{ price: { id: 'nope', recurring: { interval: 'year' } } }] } }), true, env);
    expect(bad).toMatchObject({ status: 'invalid_price', billing_interval: 'year' });
    expect(isEntitledStatus(bad!.status)).toBe(false);
    expect(rowFromSubscription(sub(), true, env)?.environment).toBe('live');
  });
  it('reads the stripe mode from the key', () => {
    expect(keyMode('sk_live_x')).toBe('live');
    expect(keyMode('sk_test_x')).toBe('test');
    expect(keyMode('rk_test_x')).toBe('test');
    expect(keyMode(undefined)).toBeNull();
  });
  it('treats past_due as still entitled, canceled as not', () => {
    expect(['active', 'trialing', 'past_due'].every(isEntitledStatus)).toBe(true);
    expect(['canceled', 'unpaid', 'incomplete_expired'].some(isEntitledStatus)).toBe(false);
  });
});

describe('price test groups', () => {
  const genv: Record<string, string> = {
    STRIPE_WEBAPP_PRICE_WEBSITE_MONTH: 'p_wm',
    STRIPE_WEBAPP_PRICE_G10_WEBSITE_MONTH: 'g10_wm', STRIPE_WEBAPP_PRICE_G10_STORE_YEAR: 'g10_sy',
    STRIPE_WEBAPP_PRICE_G20_BOOKINGS_MONTH: 'g20_bm',
  };
  it('env names: base unchanged, groups add the group', () => {
    expect(PRICE_ENV('website', 'month')).toBe('STRIPE_WEBAPP_PRICE_WEBSITE_MONTH');
    expect(PRICE_ENV('store', 'year', 'g10')).toBe('STRIPE_WEBAPP_PRICE_G10_STORE_YEAR');
    expect(PRICE_ENV('bookings', 'month', 'g20')).toBe('STRIPE_WEBAPP_PRICE_G20_BOOKINGS_MONTH');
  });
  it('priceIdFor picks by group and never crosses groups', () => {
    expect(priceIdFor('website', 'month', genv)).toBe('p_wm');
    expect(priceIdFor('website', 'month', genv, 'g10')).toBe('g10_wm');
    expect(priceIdFor('website', 'month', genv, 'g20')).toBeNull();
    expect(priceIdFor('bookings', 'month', genv, 'g20')).toBe('g20_bm');
  });
  it('tierForPriceId recognises every group', () => {
    expect(tierForPriceId('g10_sy', genv)).toEqual({ tier: 'store', interval: 'year', group: 'g10' });
    expect(tierForPriceId('g20_bm', genv)).toEqual({ tier: 'bookings', interval: 'month', group: 'g20' });
    expect(tierForPriceId('p_wm', genv)).toEqual({ tier: 'website', interval: 'month', group: 'base' });
    expect(tierForPriceId('unknown', genv)).toBeNull();
  });
  it('empty or missing env vars never match', () => {
    expect(tierForPriceId('', genv)).toBeNull();
    expect(tierForPriceId('', { STRIPE_WEBAPP_PRICE_G10_WEBSITE_MONTH: '' })).toBeNull();
    expect(tierForPriceId('undefined', {})).toBeNull();
  });
  it('rowFromSubscription: every known price writes its group, base too (null then only means a row from before the price change); unknown stays invalid_price with no group', () => {
    const g = rowFromSubscription(sub({ items: { data: [{ price: { id: 'g10_sy' }, current_period_end: 1800000000 }] } }), false, genv)!;
    expect(g).toMatchObject({ tier: 'store', billing_interval: 'year', status: 'active', price_group: 'g10' });
    const b = rowFromSubscription(sub({ items: { data: [{ price: { id: 'p_wm' }, current_period_end: 1800000000 }] } }), false, genv)!;
    expect(b.status).toBe('active');
    expect(b.price_group).toBe('base');
    const bad = rowFromSubscription(sub({ items: { data: [{ price: { id: 'nope' } }] } }), false, genv)!;
    expect(bad).toMatchObject({ status: 'invalid_price' });
    expect('price_group' in bad).toBe(false); // never overwrites the group already stored
  });
  it('PRICE_CENTS', () => {
    expect(PRICE_CENTS.base).toBe(PRICES);
    expect(PRICE_CENTS.g10).toEqual({ website: { month: 1000, year: 9600 }, bookings: { month: 2000, year: 19200 }, store: { month: 4000, year: 38400 } });
    expect(PRICE_CENTS.g20).toEqual({ website: { month: 2000, year: 19200 }, bookings: { month: 3000, year: 28800 }, store: { month: 4000, year: 38400 } });
  });
  it('portalConfigFor', () => {
    expect(portalConfigFor('base', { STRIPE_WEBAPP_PORTAL_CONFIG: 'bpc_b' })).toBe('bpc_b');
    expect(portalConfigFor('g10', { STRIPE_WEBAPP_PORTAL_CONFIG: 'bpc_b' })).toBeNull();
    expect(portalConfigFor('g20', { STRIPE_WEBAPP_PORTAL_CONFIG_G20: 'bpc_20' })).toBe('bpc_20');
  });
});

describe('legacy: the standard prices before 2027, for people already paying them', () => {
  const id = (g: string, t: string, i: string) => `p_${g}_${t}_${i}`;
  const all: Record<string, string> = {};
  for (const g of ['base', 'legacy', 'g10', 'g20'] as const) {
    for (const t of TIERS) for (const i of INTERVALS) all[PRICE_ENV(t, i, g)] = id(g, t, i);
    all[PORTAL_CONFIG_ENV(g)] = `bpc_${g}`;
  }
  it('amounts and env names', () => {
    expect(PRICE_CENTS.legacy).toEqual({ website: { month: 1999, year: 19199 }, bookings: { month: 2999, year: 28799 }, store: { month: 3999, year: 37999 } });
    expect(PRICE_CENTS.free).toBe(PRICES);
    expect(PRICE_ENV('website', 'month', 'legacy')).toBe('STRIPE_WEBAPP_PRICE_LEGACY_WEBSITE_MONTH');
    expect(PORTAL_CONFIG_ENV('legacy')).toBe('STRIPE_WEBAPP_PORTAL_CONFIG_LEGACY');
  });
  it('every id of every group resolves to its own tier, interval and group, and its subscription stays entitled', () => {
    for (const g of ['base', 'legacy', 'g10', 'g20'] as const) for (const t of TIERS) for (const i of INTERVALS) {
      expect(tierForPriceId(id(g, t, i), all)).toEqual({ tier: t, interval: i, group: g });
      const row = rowFromSubscription(sub({ items: { data: [{ price: { id: id(g, t, i) } }] } }), true, all)!;
      expect(row).toMatchObject({ tier: t, billing_interval: i, status: 'active', price_group: g });
      expect(isEntitledStatus(row.status)).toBe(true);
    }
    expect(priceIdClashes(all)).toEqual([]);
  });
  it('the same id in two groups: the older group wins (its amount is what the id charges), base is last; the clash is reported by setting name', () => {
    // The step where the LEGACY settings are filled in and the base settings still hold the same old ids.
    const step = { ...all }; for (const t of TIERS) for (const i of INTERVALS) step[PRICE_ENV(t, i)] = id('legacy', t, i);
    for (const t of TIERS) for (const i of INTERVALS) expect(tierForPriceId(id('legacy', t, i), step)).toEqual({ tier: t, interval: i, group: 'legacy' });
    expect(priceIdClashes(step)).toHaveLength(6);
    expect(priceIdClashes(step)[0]).toEqual(['STRIPE_WEBAPP_PRICE_LEGACY_WEBSITE_MONTH', 'STRIPE_WEBAPP_PRICE_WEBSITE_MONTH']);
    expect(JSON.stringify(priceIdClashes(step))).not.toContain('p_'); // names only, never an id
    expect(tierForPriceId('x', { [PRICE_ENV('website', 'month', 'g10')]: 'x', [PRICE_ENV('website', 'month')]: 'x' })?.group).toBe('g10');
    expect(tierForPriceId('x', { [PRICE_ENV('website', 'month', 'g10')]: 'x', [PRICE_ENV('website', 'month', 'legacy')]: 'x' })?.group).toBe('legacy');
  });
  it('nothing set: no throw, nothing configured, nothing matched; a missing LEGACY setting never touches the base prices', () => {
    for (const g of ['legacy', 'g10', 'g20'] as const) expect(groupConfigured(g, {})).toBe(false);
    expect(tierForPriceId('x', {})).toBeNull(); expect(priceIdClashes({})).toEqual([]); expect(portalConfigFor('legacy', {})).toBeNull();
    expect(groupConfigured('legacy', all)).toBe(true);
    for (const k of Object.keys(all).filter((x) => x.includes('LEGACY'))) {
      const e = { ...all, [k]: '' };
      expect(groupConfigured('legacy', e)).toBe(false);
      for (const t of TIERS) for (const i of INTERVALS) expect(tierForPriceId(priceIdFor(t, i, e)!, e)?.group).toBe('base');
    }
    expect(portalConfigFor('legacy', { STRIPE_WEBAPP_PORTAL_CONFIG: 'bpc_b' })).toBeNull(); // never the base configuration
  });
  it('paidGroupOf: the group stored with a paid row; none stored = a row from before the price change = legacy', () => {
    expect(paidGroupOf({ price_group: null })).toBe('legacy'); expect(paidGroupOf({})).toBe('legacy'); expect(paidGroupOf(null)).toBe('legacy');
    for (const g of ['base', 'legacy', 'g10', 'g20']) expect(paidGroupOf({ price_group: g })).toBe(g);
    expect(paidGroupOf({ price_group: 'junk' })).toBe('legacy');
    expect([...PRICE_GROUPS].sort()).toEqual(['base', 'free', 'g10', 'g20', 'legacy']);
  });
});
