// A2 (plan 2026-12-01): OVERLAP_EMAIL_V2. Someone who pays twice (a card plan and an App Store subscription) gets the right advice.
//  (a) An Apple account (the App Store purchase holds the website's address) that also pays a card plan: today the owner is alerted only;
//      with the switch on the customer is also told to cancel the card plan, but only when every word of that letter is true for them.
//  (b) A web account whose shop is tied to an App Store purchase: today it gets the old "cancel your web plan" letter, which takes the web
//      site offline; with the switch on (and GATE_ANY_SOURCE=1) it gets "cancel the App Store subscription", or no letter when that is not true.
// The extra rule: a letter that calls one plan useless is never sent when that plan is a HIGHER tier than the one it says to keep (owner alert only).
// Switch off: every call, argument and mail is exactly as before (the last block proves it over the wire).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { iosOverlapEmail, nudgeFrom, overlapV2Email, replyToAddress } from '../../lib/webApp/emails.js';
import {
  appleHolderLetterFits, liveIosOverlapDeps, sweepIosOverlap, webHolderLetterFits,
  type OverlapRow, type OverlapV2Facts,
} from '../../lib/webApp/lapse.js';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

// The plan's two texts, word for word ({firstName} filled in).
const PLAN_A = 'Hi Sam, your website runs on your App Store subscription, and you also have a plan on the web. The web plan adds nothing now. To stop paying twice, cancel the web plan: sign in at primebarber.org, open Settings, then Manage card plan. Your website stays live. Ibrahim from Prime Barber';
const PLAN_B = 'Hi Sam, you have a Prime Barber plan on the web and one through the App Store. Your website runs on your web plan, so the App Store subscription adds nothing. To stop paying twice, cancel it on your iPhone: Settings, then your name, then Subscriptions. Keep your web plan, or your website goes offline. Ibrahim from Prime Barber';
const oneLine = (t: string) => t.split(/\n+/).map((x) => x.trim()).filter(Boolean).join(' ');
const htmlText = (h: string) => oneLine(h.replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));

describe('overlapV2Email: the two approved letters', () => {
  it('(a) word for word, subject "You are paying for Prime Barber twice"', () => {
    const m = overlapV2Email('apple-holder', { firstName: 'Sam Lee' });
    expect(m.subject).toBe('You are paying for Prime Barber twice');
    expect(oneLine(m.text)).toBe(PLAN_A);
    expect(htmlText(m.html)).toBe(PLAN_A);
  });
  it('(b) word for word; the subject is the existing "cancel the App Store subscription" letter\'s', () => {
    const m = overlapV2Email('web-holder', { firstName: 'Sam' });
    expect(m.subject).toBe('You now pay for Prime Barber twice');
    expect(oneLine(m.text)).toBe(PLAN_B);
    expect(htmlText(m.html)).toBe(PLAN_B);
    expect(m.text).not.toMatch(/goes offline when/); // no "the web site goes offline when the web plan ends" line (that was the old letter's)
  });
  it('no first name: "Hi there,", the rest unchanged', () => {
    expect(oneLine(overlapV2Email('apple-holder', { firstName: null }).text)).toBe(PLAN_A.replace('Hi Sam,', 'Hi there,'));
    expect(oneLine(overlapV2Email('web-holder', {}).text)).toBe(PLAN_B.replace('Hi Sam,', 'Hi there,'));
    expect(oneLine(overlapV2Email('web-holder', { firstName: '   ' }).text)).toBe(PLAN_B.replace('Hi Sam,', 'Hi there,'));
  });
  it('plain letter: no link, button, table, image, footer or unsubscribe header; From "Ibrahim from Prime Barber"; no price, no em dash', () => {
    vi.stubEnv('WEB_APP_NUDGE_FROM', ''); vi.stubEnv('WEB_APP_EMAIL_FROM', ''); vi.stubEnv('WEB_APP_REPLY_TO', '');
    for (const k of ['apple-holder', 'web-holder'] as const) {
      const m = overlapV2Email(k, { firstName: 'Sam' });
      expect(m.html).not.toMatch(/href=|<a |<img|<table|<td|<button|<div|background|style=/i);
      expect(m.text).not.toMatch(/https?:\/\//);
      expect(m.headers).toBeUndefined();
      expect(`${m.subject}\n${m.html}\n${m.text}`).not.toMatch(/[–—$]|unsubscribe|reset it|password/i);
      expect(m.from).toBe(nudgeFrom());
      expect(m.from).toBe('Ibrahim from Prime Barber <support@davoxa.com>');
      expect(m.replyTo).toBe(replyToAddress());
      expect(m.text.trimEnd().endsWith('Ibrahim from Prime Barber')).toBe(true);
    }
  });
  it('escapes a hostile first name in the HTML part', () => {
    const m = overlapV2Email('web-holder', { firstName: '<b>x</b>' });
    expect(m.html).not.toContain('<b>');
    expect(m.html).toContain('Hi &lt;b&gt;x&lt;/b&gt;,');
  });
});

// ---------------- the pure "is every word of this letter true?" checks ----------------
const factsA = (o: Partial<OverlapV2Facts> = {}): OverlapV2Facts => ({
  kind: 'apple', appleAlsoPaysCard: true, holdsWebAddress: false, liveWebSite: false,
  liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: true }], shops: [{ iosOtid: 'A1' }], ...o,
});
const factsB = (o: Partial<OverlapV2Facts> = {}): OverlapV2Facts => ({
  kind: 'web', appleAlsoPaysCard: false, holdsWebAddress: true, liveWebSite: true,
  liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: false, liveSite: false }], shops: [{ iosOtid: 'A1' }], ...o,
});

describe('appleHolderLetterFits (letter a: "the web plan adds nothing")', () => {
  it('fits: an Apple account, its one live App Store purchase holds the address, the shop is tied to it, the card plan is the same or a lower tier', () => {
    expect(appleHolderLetterFits(factsA(), 'bookings')).toBe(true);
    expect(appleHolderLetterFits(factsA(), 'website')).toBe(true);
    expect(appleHolderLetterFits(factsA({ liveApple: [{ otid: 'A1', tier: 'store', holdsAddress: true, liveSite: true }] }), 'store')).toBe(true);
    expect(appleHolderLetterFits(factsA({ shops: [] }), 'bookings')).toBe(true); // no shop: no gate can lose anything
  });
  it('the card plan is a HIGHER tier than the App Store plan: never', () => {
    expect(appleHolderLetterFits(factsA(), 'store')).toBe(false);
    expect(appleHolderLetterFits(factsA({ liveApple: [{ otid: 'A1', tier: 'website', holdsAddress: true, liveSite: true }] }), 'bookings')).toBe(false);
  });
  it('anything else that would make a word false: never', () => {
    expect(appleHolderLetterFits(factsA({ kind: 'mixed', appleAlsoPaysCard: false, holdsWebAddress: true }), 'bookings')).toBe(false); // a web site would go offline
    expect(appleHolderLetterFits(factsA({ appleAlsoPaysCard: false }), 'bookings')).toBe(false);
    expect(appleHolderLetterFits(factsA({ liveApple: [] }), 'bookings')).toBe(false); // the App Store plan ended
    expect(appleHolderLetterFits(factsA({ liveApple: [{ otid: 'A2', tier: 'bookings', holdsAddress: false, liveSite: false }] }), 'bookings')).toBe(false); // the address holder is not the live one
    expect(appleHolderLetterFits(factsA({ liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: true }, { otid: 'A2', tier: 'website', holdsAddress: false, liveSite: false }] }), 'website')).toBe(false); // two App Store plans
    expect(appleHolderLetterFits(factsA({ shops: [{ iosOtid: null }] }), 'bookings')).toBe(false); // an untied shop runs on the web plan
    expect(appleHolderLetterFits(factsA({ shops: [{ iosOtid: 'A9' }] }), 'bookings')).toBe(false);
    expect(appleHolderLetterFits(factsA({ liveApple: [{ otid: 'A1', tier: null, holdsAddress: true, liveSite: true }] }), 'bookings')).toBe(false);
    expect(appleHolderLetterFits(factsA(), 'gold')).toBe(false);
    // the App Store site is not online (taken offline from the app keeps the slug with removed_at; a slug can exist before the first publish)
    expect(appleHolderLetterFits(factsA({ liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: false }] }), 'bookings')).toBe(false);
  });
});

describe('webHolderLetterFits (letter b: "the App Store subscription adds nothing")', () => {
  it('fits: a web account with a web address, the shop tied to its one live App Store purchase (no address), the App Store plan the same or a lower tier', () => {
    expect(webHolderLetterFits(factsB(), 'bookings')).toBe(true);
    expect(webHolderLetterFits(factsB(), 'store')).toBe(true);
    expect(webHolderLetterFits(factsB({ shops: [{ iosOtid: 'A1' }, { iosOtid: null }] }), 'bookings')).toBe(true);
  });
  it('the App Store plan is a HIGHER tier than the card plan: never', () => {
    expect(webHolderLetterFits(factsB(), 'website')).toBe(false);
    expect(webHolderLetterFits(factsB({ liveApple: [{ otid: 'A1', tier: 'store', holdsAddress: false, liveSite: false }] }), 'bookings')).toBe(false);
  });
  it('anything else that would make a word false: never', () => {
    expect(webHolderLetterFits(factsB({ holdsWebAddress: false, liveWebSite: false }), 'bookings')).toBe(false); // no website runs on the web plan
    expect(webHolderLetterFits(factsB({ liveWebSite: false }), 'bookings')).toBe(false); // the web site is offline (taken offline or removed)
    expect(webHolderLetterFits(factsB({ kind: 'apple' }), 'bookings')).toBe(false);
    expect(webHolderLetterFits(factsB({ liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: true }] }), 'bookings')).toBe(false); // an App Store site would go offline
    expect(webHolderLetterFits(factsB({ liveApple: [] }), 'bookings')).toBe(false);
    expect(webHolderLetterFits(factsB({ liveApple: [{ otid: 'A2', tier: 'bookings', holdsAddress: false, liveSite: false }] }), 'bookings')).toBe(false); // the shop's purchase is not the live one
    expect(webHolderLetterFits(factsB({ liveApple: [{ otid: 'A1', tier: 'website', holdsAddress: false, liveSite: false }, { otid: 'A2', tier: 'website', holdsAddress: false, liveSite: false }] }), 'store')).toBe(false);
    expect(webHolderLetterFits(factsB({ shops: [] }), 'bookings')).toBe(false);
    expect(webHolderLetterFits(factsB({ shops: [{ iosOtid: 'A1' }, { iosOtid: 'A9' }] }), 'bookings')).toBe(false);
    expect(webHolderLetterFits(factsB({ liveApple: [{ otid: 'A1', tier: null, holdsAddress: false, liveSite: false }] }), 'bookings')).toBe(false);
  });
});

// ---------------- the sweep ----------------
type Opts = {
  holder?: boolean; live?: number; state?: 'active' | 'linked' | null; link?: boolean | 'absent' | 'throw';
  facts?: OverlapV2Facts | 'throw' | 'absent'; ledger?: boolean; mail?: 'ok' | 'none' | 'throw'; alertErr?: boolean; row?: Partial<OverlapRow>;
  /** mailOwner (the subscriber alert of the second path) rejects. */
  ownerErr?: boolean;
  /** release rejects and leaves the row claimed (the same Supabase outage as a failed read). */
  releaseErr?: boolean;
  /** Review round 4: wire the customerContact reader (absent by default, as before round 4): 'ok' Sam, 'none' no address, 'throw' the read fails. */
  contact?: 'ok' | 'none' | 'throw';
};
function deps(o: Opts = {}) {
  const claimed = new Set<string>();
  // cancel_at_period_end: false, as the live candidates reader returns it with the switch on (the column is NOT NULL, default false).
  const row: OverlapRow = { stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', tier: 'bookings', site_slug: null, status: 'active', cancel_at_period_end: false, ...o.row };
  const d: any = {
    candidates: vi.fn(async () => [row].filter((r) => !claimed.has(r.stripe_subscription_id))),
    stampChecked: vi.fn(async () => {}),
    appStoreState: vi.fn(async () => (o.state === undefined ? 'active' : o.state)),
    claim: vi.fn(async (id: string) => { if (claimed.has(id)) return false; claimed.add(id); return true; }),
    release: vi.fn(async (id: string) => { if (o.releaseErr) throw new Error('supabase 503'); claimed.delete(id); }),
    mailCustomer: vi.fn(async () => { if (o.mail === 'throw') throw new Error('resend 500'); return o.mail !== 'none'; }),
    mailOwner: vi.fn(async () => { if (o.ownerErr) throw new Error('resend 500'); }),
    holdsAppleAddress: vi.fn(async () => !!o.holder),
    liveApplePurchases: vi.fn(async () => o.live ?? 1),
    alert: vi.fn(async () => { if (o.alertErr) throw new Error('alert down'); }),
    accountFacts: vi.fn(async () => ({ email: 'sam@x.co', appleSubs: ['A1'], hasSite: true, ledgerAlerted: !!o.ledger })),
  };
  if (o.link !== 'absent') d.shopHasIosLink = vi.fn(async () => { if (o.link === 'throw') throw new Error('db'); return !!o.link; });
  if (o.contact) d.customerContact = vi.fn(async () => { if (o.contact === 'throw') throw new TypeError('fetch failed'); return { email: o.contact === 'none' ? null : 'sam@example.com', firstName: 'Sam' }; });
  if (o.facts !== 'absent') d.overlapV2Facts = vi.fn(async () => { if (o.facts === 'throw') throw new Error('db'); return o.facts ?? (o.holder ? factsA() : factsB()); });
  return d; // any: the vi.fn mocks stay reachable (d.alert.mock...); the sweep takes it as IosOverlapDeps
}
// Production today, plus the new switch.
const PROD = { STRIPE_REFUND_ALERTS: '1', OVERLAP_EMAIL_BY_HOLDER: '1', GATE_ANY_SOURCE: '1', WEB_APPLE_VIEW_ONLY: '1' };
const env = (extra: Record<string, string> = {}) => { for (const [k, v] of Object.entries({ ...PROD, ...extra })) vi.stubEnv(k, v); };
const on = (extra: Record<string, string> = {}) => env({ OVERLAP_EMAIL_V2: '1', ...extra });
const opts = (d: any) => d.mailCustomer.mock.calls[0]?.[1];
const APPLE_SUBJECT = 'Prime Barber web: an Apple account also pays a card plan';

/** What today (switch off) does with the same account: the reference every "no new letter" case must equal. */
async function today(o: Opts, extra: Record<string, string> = {}) {
  vi.unstubAllEnvs(); env(extra);
  const d = deps(o); const r = await sweepIosOverlap(d);
  vi.unstubAllEnvs();
  return { d, r };
}

describe('sweep (a): an Apple account that also pays a card plan', () => {
  it('every word true: the customer gets letter (a) once, then the owner alert says so; a second run sends nothing', async () => {
    on(); const d = deps({ holder: true });
    const r = await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1);
    expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'apple-holder' });
    expect(d.alert).toHaveBeenCalledTimes(1);
    const [subject, lines] = d.alert.mock.calls[0];
    expect(subject).toBe(APPLE_SUBJECT);
    expect(lines.join('\n')).toContain('The customer was emailed to cancel the card plan');
    expect(lines.join('\n')).not.toContain('NOT emailed');
    expect(r.notified).toEqual(['sub_1']); expect(r.ownerOnly).toEqual([]);
    await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1); expect(d.alert).toHaveBeenCalledTimes(1);
    expect(d.mailOwner).not.toHaveBeenCalled();
  });
  it('a lower-tier card plan also gets it (the web plan really adds nothing)', async () => {
    on(); const d = deps({ holder: true, row: { tier: 'website' } }); await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'apple-holder' });
  });

  const noLetter: Array<[string, Opts, Record<string, string>?]> = [
    ['the card plan is a higher tier (card Store, App Store Bookings)', { holder: true, row: { tier: 'store' } }],
    ['the card plan is a higher tier, GATE_BEST_SOURCE on', { holder: true, row: { tier: 'store' } }, { GATE_BEST_SOURCE: '1' }],
    ['the card plan is a higher tier (card Bookings, App Store Website)', { holder: true, facts: factsA({ liveApple: [{ otid: 'A1', tier: 'website', holdsAddress: true, liveSite: true }] }) }],
    ['WEB_APPLE_VIEW_ONLY off (no "Manage card plan" on the web)', { holder: true }, { WEB_APPLE_VIEW_ONLY: '' }],
    ['two live App Store purchases', { holder: true, live: 2 }],
    ['the card plan is past_due', { holder: true, row: { status: 'past_due' } }],
    ['the card plan is trialing', { holder: true, row: { status: 'trialing' } }],
    ['no card plan status known', { holder: true, row: { status: undefined } }],
    ['a mixed account (a web site would go offline)', { holder: true, facts: factsA({ kind: 'mixed', appleAlsoPaysCard: false, holdsWebAddress: true }) }],
    ['the App Store plan holding the address has ended', { holder: true, facts: factsA({ liveApple: [{ otid: 'A2', tier: 'bookings', holdsAddress: false, liveSite: false }] }) }],
    ['the shop is not tied to the App Store purchase', { holder: true, facts: factsA({ shops: [{ iosOtid: null }] }) }],
    ['the App Store site is offline (taken offline from the app)', { holder: true, facts: factsA({ liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: false }] }) }],
    ['the facts reader is not wired', { holder: true, facts: 'absent' }],
    ['the card plan is already set to cancel at the end of its period', { holder: true, row: { cancel_at_period_end: true } }],
    ['whether the card plan is set to cancel is unknown', { holder: true, row: { cancel_at_period_end: undefined } }],
  ];
  for (const [name, o, extra] of noLetter) {
    it(`${name}: no customer letter, exactly today's owner alert`, async () => {
      const ref = await today(o, extra);
      on(extra); const d = deps(o); const r = await sweepIosOverlap(d);
      expect(d.mailCustomer).not.toHaveBeenCalled();
      expect(d.alert.mock.calls).toEqual(ref.d.alert.mock.calls);
      expect(d.alert).toHaveBeenCalledTimes(1);
      expect(d.alert.mock.calls[0][1].join('\n')).toContain('NOT emailed');
      expect(r).toEqual(ref.r);
      expect(d.release).not.toHaveBeenCalled();
    });
  }
  it('the facts read fails: nothing is claimed or sent, it is retried next run', async () => {
    on(); const d = deps({ holder: true, facts: 'throw' });
    const r = await sweepIosOverlap(d);
    expect(r.lookupFailed).toBe(1);
    expect(d.claim).not.toHaveBeenCalled(); expect(d.alert).not.toHaveBeenCalled(); expect(d.mailCustomer).not.toHaveBeenCalled();
    d.overlapV2Facts = vi.fn(async () => factsA());
    await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'apple-holder' });
  });
  it('the customer mail fails: the claim is released, no owner alert yet, and the next run sends both', async () => {
    on(); const d = deps({ holder: true, mail: 'throw' });
    const r = await sweepIosOverlap(d);
    expect(r.mailFailed).toEqual(['sub_1']);
    expect(d.release).toHaveBeenCalledWith('sub_1');
    expect(d.alert).not.toHaveBeenCalled();
    d.mailCustomer.mockImplementation(async () => true);
    await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(2); expect(d.alert).toHaveBeenCalledTimes(1);
  });
  it('the owner alert fails after the letter went: the claim stays (the customer is never emailed twice)', async () => {
    on(); const d = deps({ holder: true, alertErr: true });
    const r = await sweepIosOverlap(d);
    expect(r.notified).toEqual(['sub_1']); expect(r.mailFailed).toEqual([]);
    expect(d.release).not.toHaveBeenCalled();
    await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1);
  });
  it('no email address: nothing reached the customer, so exactly today\'s alert (and its retry when it fails)', async () => {
    const ref = await today({ holder: true });
    on(); const d = deps({ holder: true, mail: 'none' });
    const r = await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1);
    expect(d.alert.mock.calls).toEqual(ref.d.alert.mock.calls);
    expect(r.ownerOnly).toEqual(['sub_1']);
    const e = deps({ holder: true, mail: 'none', alertErr: true });
    const r2 = await sweepIosOverlap(e);
    expect(e.release).toHaveBeenCalledWith('sub_1'); expect(r2.mailFailed).toEqual(['sub_1']);
  });
  it('switch off: the letter facts are never read, no customer letter, today\'s alert', async () => {
    env(); const d = deps({ holder: true });
    await sweepIosOverlap(d);
    expect(d.overlapV2Facts).not.toHaveBeenCalled(); expect(d.mailCustomer).not.toHaveBeenCalled();
    expect(d.alert).toHaveBeenCalledTimes(1);
  });
  it('STRIPE_REFUND_ALERTS off: the Apple-holder check never runs, so neither does the new letter (today\'s path)', async () => {
    on({ STRIPE_REFUND_ALERTS: '' }); const d = deps({ holder: true, link: true });
    await sweepIosOverlap(d);
    expect(d.overlapV2Facts).not.toHaveBeenCalled();
    expect(opts(d)).toEqual({ byHolder: false });
  });
});

describe('sweep (b): a web account whose shop is tied to an App Store purchase', () => {
  it('every word true: letter (b) instead of the old "cancel your web plan" letter, then the owner alert', async () => {
    on(); const d = deps({ link: true });
    const r = await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1);
    expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'web-holder' });
    expect(r.notified).toEqual(['sub_1']);
    expect(d.mailOwner).toHaveBeenCalledTimes(1);
    expect(d.mailOwner.mock.calls[0][2]).toBe('The customer was emailed; nothing was cancelled or refunded.');
    expect(d.shopHasIosLink).toHaveBeenCalledTimes(1); // read once, shared with the old wording check
    await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1);
  });
  it('the App Store plan is a lower tier: letter (b)', async () => {
    on(); const d = deps({ link: true, row: { tier: 'store' } }); await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'web-holder' });
  });

  const noLetter: Array<[string, Opts, Record<string, string>?]> = [
    ['the App Store plan is a higher tier (App Store Bookings, card Website)', { link: true, row: { tier: 'website' } }],
    ['the App Store plan is a higher tier, GATE_BEST_SOURCE on', { link: true, row: { tier: 'website' } }, { GATE_BEST_SOURCE: '1' }],
    ['the App Store plan is a higher tier (App Store Store, card Bookings)', { link: true, facts: factsB({ liveApple: [{ otid: 'A1', tier: 'store', holdsAddress: false, liveSite: false }] }) }],
    ['the card plan is past_due', { link: true, row: { status: 'past_due' } }],
    ['no web site', { link: true, facts: factsB({ holdsWebAddress: false, liveWebSite: false }) }],
    ['the web site is offline', { link: true, facts: factsB({ liveWebSite: false }) }],
    ['the tied App Store purchase holds an address', { link: true, facts: factsB({ liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: true }] }) }],
    ['the tied purchase ended and another one is live', { link: true, facts: factsB({ liveApple: [{ otid: 'A2', tier: 'bookings', holdsAddress: false, liveSite: false }] }) }],
    ['the facts reader is not wired', { link: true, facts: 'absent' }],
    // The customer already cancelled the card plan (it runs to the period end): "cancel the App Store subscription, keep your web plan" is false,
    // and doing it would end both plans.
    ['the card plan is already set to cancel at the end of its period', { link: true, row: { cancel_at_period_end: true } }],
    ['whether the card plan is set to cancel is unknown', { link: true, row: { cancel_at_period_end: undefined } }],
  ];
  for (const [name, o, extra] of noLetter) {
    it(`${name}: NO customer letter (never the old one), the owner alert says so`, async () => {
      on(extra); const d = deps(o); const r = await sweepIosOverlap(d);
      expect(d.mailCustomer).not.toHaveBeenCalled();
      expect(r.ownerOnly).toEqual(['sub_1']); expect(r.notified).toEqual([]);
      expect(d.mailOwner).toHaveBeenCalledTimes(1);
      expect(d.mailOwner.mock.calls[0][2]).toMatch(/NOT emailed/);
      expect(d.release).not.toHaveBeenCalled();
    });
  }
  it('no letter and the blocked-purchase ledger already alerted: the owner alert still goes (nobody else told the customer)', async () => {
    on(); const d = deps({ link: true, ledger: true, row: { tier: 'website' } }); await sweepIosOverlap(d);
    expect(d.mailCustomer).not.toHaveBeenCalled(); expect(d.mailOwner).toHaveBeenCalledTimes(1);
  });
  it('letter (b) sent and the ledger already alerted: no second owner alert (today\'s rule)', async () => {
    on(); const d = deps({ link: true, ledger: true }); await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1); expect(d.mailOwner).not.toHaveBeenCalled();
  });
  it('the facts read fails: nothing is claimed, nothing is sent, retried next run', async () => {
    on(); const d = deps({ link: true, facts: 'throw' });
    const r = await sweepIosOverlap(d);
    expect(r.lookupFailed).toBe(1);
    expect(d.claim).not.toHaveBeenCalled(); expect(d.release).not.toHaveBeenCalled();
    expect(d.mailCustomer).not.toHaveBeenCalled(); expect(d.mailOwner).not.toHaveBeenCalled();
    d.overlapV2Facts = vi.fn(async () => factsB());
    await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'web-holder' });
  });
  it('GATE_ANY_SOURCE off: today\'s old letter (cancelling the App Store plan would close the shop), facts never read', async () => {
    on({ GATE_ANY_SOURCE: '' }); const d = deps({ link: true }); await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: false });
    expect(d.overlapV2Facts).not.toHaveBeenCalled();
  });
  it('the shop is not tied: today\'s "cancel the app subscription" letter (byHolder), facts never read', async () => {
    on(); const d = deps({ link: false }); await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: true });
    expect(d.overlapV2Facts).not.toHaveBeenCalled();
  });
  it('the link read fails: nothing is sent (never the old letter), nothing is claimed, the next run decides again', async () => {
    on(); const a = deps({ link: 'throw' });
    const r = await sweepIosOverlap(a);
    expect(a.mailCustomer).not.toHaveBeenCalled(); expect(a.mailOwner).not.toHaveBeenCalled(); expect(a.overlapV2Facts).not.toHaveBeenCalled();
    expect(a.claim).not.toHaveBeenCalled(); expect(a.release).not.toHaveBeenCalled();
    expect(r).toEqual({ checked: 1, notified: [], lookupFailed: 1, mailFailed: [], noEmail: [], ownerOnly: [] });
    a.shopHasIosLink.mockImplementation(async () => true);
    const r2 = await sweepIosOverlap(a);
    expect(a.mailCustomer).toHaveBeenCalledTimes(1);
    expect(opts(a)).toEqual({ byHolder: false, overlapV2: 'web-holder' });
    expect(r2.notified).toEqual(['sub_1']); expect(a.mailOwner).toHaveBeenCalledTimes(1);
  });
  it('the link read fails with OVERLAP_EMAIL_BY_HOLDER off (read only for letter b): the same, nothing sent, nothing claimed', async () => {
    on({ OVERLAP_EMAIL_BY_HOLDER: '' }); const a = deps({ link: 'throw' });
    const r = await sweepIosOverlap(a);
    expect(a.shopHasIosLink).toHaveBeenCalledTimes(1);
    expect(a.mailCustomer).not.toHaveBeenCalled(); expect(a.mailOwner).not.toHaveBeenCalled();
    expect(a.claim).not.toHaveBeenCalled(); expect(a.release).not.toHaveBeenCalled(); expect(r.lookupFailed).toBe(1);
  });
  it('the link reader is not wired: today\'s old letter', async () => {
    on(); const b = deps({ link: 'absent' }); await sweepIosOverlap(b);
    expect(opts(b)).toEqual({ byHolder: false }); expect(b.overlapV2Facts).not.toHaveBeenCalled();
  });
  it('switch off, the link read fails: today\'s old letter, unchanged', async () => {
    env(); const a = deps({ link: 'throw' }); const r = await sweepIosOverlap(a);
    expect(opts(a)).toEqual({ byHolder: false });
    expect(a.release).not.toHaveBeenCalled(); expect(r.notified).toEqual(['sub_1']);
  });
  it('no letter and the owner alert fails: the claim is released and the next run sends the alert again', async () => {
    on(); const d = deps({ link: true, row: { tier: 'website' }, ownerErr: true });
    const r = await sweepIosOverlap(d);
    expect(d.mailCustomer).not.toHaveBeenCalled();
    expect(d.mailOwner).toHaveBeenCalledTimes(1);
    expect(d.release).toHaveBeenCalledWith('sub_1');
    expect(r.mailFailed).toEqual(['sub_1']); expect(r.ownerOnly).toEqual([]);
    d.mailOwner.mockImplementation(async () => {});
    const r2 = await sweepIosOverlap(d);
    expect(d.mailCustomer).not.toHaveBeenCalled();
    expect(d.mailOwner).toHaveBeenCalledTimes(2);
    expect(d.mailOwner.mock.calls[1][2]).toMatch(/NOT emailed/);
    expect(r2.ownerOnly).toEqual(['sub_1']); expect(r2.mailFailed).toEqual([]);
    await sweepIosOverlap(d);
    expect(d.mailOwner).toHaveBeenCalledTimes(2); // claimed: never alerted twice
  });
  it('letter (b) sent and the owner alert fails: the claim stays (the customer is never emailed twice)', async () => {
    on(); const d = deps({ link: true, ownerErr: true });
    const r = await sweepIosOverlap(d);
    expect(r.notified).toEqual(['sub_1']); expect(r.mailFailed).toEqual([]);
    expect(d.release).not.toHaveBeenCalled();
    await sweepIosOverlap(d);
    expect(d.mailCustomer).toHaveBeenCalledTimes(1);
  });
  it('OVERLAP_EMAIL_BY_HOLDER off: the link is still read once for letter (b)', async () => {
    on({ OVERLAP_EMAIL_BY_HOLDER: '' }); const d = deps({ link: true }); await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'web-holder' });
    expect(d.shopHasIosLink).toHaveBeenCalledTimes(1);
  });
  it('the App Store plan has lapsed (linked state): no customer letter at all, as today', async () => {
    on(); const d = deps({ link: true, state: 'linked' }); await sweepIosOverlap(d);
    expect(d.mailCustomer).not.toHaveBeenCalled(); expect(d.overlapV2Facts).not.toHaveBeenCalled();
  });
  it('switch off: exactly { byHolder: false } for a tied shop, facts never read, link read once', async () => {
    env(); const d = deps({ link: true }); await sweepIosOverlap(d);
    expect(opts(d)).toEqual({ byHolder: false });
    expect(d.overlapV2Facts).not.toHaveBeenCalled();
    expect(d.shopHasIosLink).toHaveBeenCalledTimes(1);
  });

  // Review round 3: the two reads for letter (b) come before the claim, as in (a). A failed read takes no claim, so a release that fails in the
  // same Supabase outage can never leave the row claimed (a claimed row is never picked again: no letter, no owner alert, ever).
  const outage: Array<[string, Opts]> = [['the link read', { link: 'throw' }], ['the letter facts read', { link: true, facts: 'throw' }]];
  for (const [name, o] of outage) {
    it(`${name} fails and the release would fail too: nothing is claimed, the next run picks the row again and sends letter (b)`, async () => {
      on(); const d = deps({ ...o, releaseErr: true });
      const r = await sweepIosOverlap(d);
      expect(r).toEqual({ checked: 1, notified: [], lookupFailed: 1, mailFailed: [], noEmail: [], ownerOnly: [] });
      expect(d.claim).not.toHaveBeenCalled(); expect(d.release).not.toHaveBeenCalled();
      expect(d.mailCustomer).not.toHaveBeenCalled(); expect(d.mailOwner).not.toHaveBeenCalled();
      // Supabase is back.
      d.shopHasIosLink.mockImplementation(async () => true);
      d.overlapV2Facts.mockImplementation(async () => factsB());
      const r2 = await sweepIosOverlap(d);
      expect(r2.checked).toBe(1); expect(r2.notified).toEqual(['sub_1']);
      expect(opts(d)).toEqual({ byHolder: false, overlapV2: 'web-holder' });
      expect(d.mailCustomer).toHaveBeenCalledTimes(1); expect(d.mailOwner).toHaveBeenCalledTimes(1);
      const r3 = await sweepIosOverlap(d);
      expect(r3.checked).toBe(0); expect(d.mailCustomer).toHaveBeenCalledTimes(1);
    });
  }
  it('the row is claimed elsewhere: switch off (and GATE_ANY_SOURCE off) reads nothing after the lost claim, as today; switch on reads (b)\'s facts first and sends nothing', async () => {
    for (const set of [() => env(), () => on({ GATE_ANY_SOURCE: '' })]) {
      vi.unstubAllEnvs(); set();
      const d = deps({ link: true }); d.claim.mockImplementation(async () => false);
      const r = await sweepIosOverlap(d);
      expect(d.shopHasIosLink).not.toHaveBeenCalled(); expect(d.overlapV2Facts).not.toHaveBeenCalled(); expect(d.accountFacts).not.toHaveBeenCalled();
      expect(d.mailCustomer).not.toHaveBeenCalled(); expect(d.mailOwner).not.toHaveBeenCalled();
      expect(r).toEqual({ checked: 1, notified: [], lookupFailed: 0, mailFailed: [], noEmail: [], ownerOnly: [] });
    }
    vi.unstubAllEnvs(); on();
    const d = deps({ link: true }); d.claim.mockImplementation(async () => false);
    const r = await sweepIosOverlap(d);
    expect(d.shopHasIosLink).toHaveBeenCalledTimes(1); expect(d.overlapV2Facts).toHaveBeenCalledTimes(1);
    expect(d.accountFacts).not.toHaveBeenCalled(); expect(d.release).not.toHaveBeenCalled();
    expect(d.mailCustomer).not.toHaveBeenCalled(); expect(d.mailOwner).not.toHaveBeenCalled();
    expect(r).toEqual({ checked: 1, notified: [], lookupFailed: 0, mailFailed: [], noEmail: [], ownerOnly: [] });
  });
});

// ---------------- over the wire: a tiny PostgREST fake, Resend captured ----------------
type Row = Record<string, any>;
function fakeWorld(tables: Record<string, Row[]>, users: Record<string, Row>) {
  const outbox: any[] = []; const calls: string[] = [];
  const match = (row: Row, k: string, v: string): boolean => {
    if (v === 'not.is.null') return row[k] != null;
    if (v === 'is.null') return row[k] == null;
    if (v.startsWith('eq.')) return String(row[k]) === v.slice(3);
    if (v.startsWith('in.(')) return v.slice(4, -1).split(',').includes(String(row[k]));
    if (v.startsWith('not.like.')) return !String(row[k] ?? '').startsWith(v.slice(9).replace(/\*$/, ''));
    throw new Error(`fake PostgREST: unknown filter ${k}=${v}`);
  };
  const query = (table: string, qs: URLSearchParams) => (tables[table] ?? []).filter((r) => [...qs.entries()].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || match(r, k, v)));
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: any = {}) => {
    const url = new URL(input); calls.push(`${init.method ?? 'GET'} ${decodeURIComponent(url.pathname + url.search)}`);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.hostname === 'api.resend.com') { outbox.push(JSON.parse(init.body)); return json({ id: `m${outbox.length}` }); }
    if (url.pathname.startsWith('/auth/v1/admin/users/')) { const u = users[decodeURIComponent(url.pathname.split('/').pop()!)]; return u ? json(u) : json({}, 404); }
    if (url.hostname === 'api.stripe.com') return json({ email: null });
    const m = /^\/rest\/v1\/(\w+)$/.exec(url.pathname);
    if (!m) throw new Error(`unexpected fetch ${input}`);
    const rows = query(m[1], url.searchParams);
    if ((init.method ?? 'GET') === 'PATCH') { const body = JSON.parse(init.body); for (const r of rows) Object.assign(r, body); return json(rows); }
    return json(rows);
  }));
  return { outbox, calls };
}
const FUT = new Date(Date.now() + 30 * 86_400_000).toISOString();
const purchase = (o: Row = {}): Row => ({ original_transaction_id: 'A1', user_id: 'u1', product_id: 'com.ibrahim1774.aibarber.bookings.monthly', environment: 'Production', expires_at: FUT, revoked_at: null, taken_down_at: null, site_slug: null, published_at: null, removed_at: null, last_notification: null, ...o });
const entitlement = (o: Row = {}): Row => ({ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', tier: 'bookings', billing_interval: 'month', site_slug: null, status: 'active', environment: 'live', cancel_at_period_end: false, ios_overlap_notified_at: null, ios_overlap_checked_at: null, created_at: '2026-11-01T00:00:00Z', ...o });
// Ended App Store purchases (Production, a site product, no address): expired long past the grace hour, or refunded (revoked) with time left.
const PAST = new Date(Date.now() - 60 * 86_400_000).toISOString();
const ended = () => [
  purchase({ original_transaction_id: 'E1', product_id: 'com.ibrahim1774.aibarber.bookings.monthly', expires_at: PAST }),
  purchase({ original_transaction_id: 'R1', product_id: 'com.ibrahim1774.aibarber.store.monthly', revoked_at: '2026-11-15T00:00:00Z' }),
];
// The candidates read (fakeWorld ignores `select`, so the column list is pinned from the request itself).
const candidatesCall = (calls: string[]) => calls.find((c) => c.startsWith('GET /rest/v1/web_app_entitlements?') && c.includes('ios_overlap_notified_at=is.null'));
const OLD_CANDIDATES_SELECT = 'select=stripe_subscription_id,stripe_customer_id,user_id,tier,site_slug,status&order=';
const wire = () => { for (const [k, v] of Object.entries({ SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'k', STRIPE_WEBAPP_SECRET_KEY: 'sk_live_x', RESEND_API_KEY: 'rk', WEB_APP_ALERT_EMAIL: 'owner@example.com', WEB_APP_EMAIL_FROM: '', WEB_APP_NUDGE_FROM: '', WEB_APP_REPLY_TO: '' })) vi.stubEnv(k, v); };
const USERS = { u1: { email: 'sam@example.com', user_metadata: { first_name: 'Sam' } } };
const appleWorld = (extra: Row[] = []) => ({ ios_purchases: [purchase({ site_slug: 'sams-cuts', published_at: '2026-11-02T00:00:00Z' }), ...extra], ab_shops: [{ owner_id: 'u1', ios_otid: 'A1' }], web_app_sites: [], web_app_entitlements: [entitlement()], blocked_purchases: [] });
const webWorld = (extra: Row[] = []) => ({ ios_purchases: [purchase(), ...extra], ab_shops: [{ owner_id: 'u1', ios_otid: 'A1' }], web_app_sites: [{ slug: 'sams-cuts', user_id: 'u1', environment: 'live', published_at: '2026-11-02T00:00:00Z', removed_at: null, taken_down_at: null }], web_app_entitlements: [entitlement()], blocked_purchases: [] });
const customerMails = (outbox: any[]) => outbox.filter((m) => m.to[0] !== 'owner@example.com');

describe('liveIosOverlapDeps over the wire', () => {
  it('overlapV2Facts: kind, web address, the live App Store purchases (own and the shop\'s), shops; a Sandbox row never counts on live', async () => {
    wire();
    const { calls } = fakeWorld({
      ios_purchases: [purchase({ site_slug: 'sams-cuts', published_at: '2026-11-02T00:00:00Z' }), purchase({ original_transaction_id: 'S1', environment: 'Sandbox', product_id: 'com.ibrahim1774.aibarber.store.monthly' }), purchase({ original_transaction_id: 'T1', user_id: null, product_id: 'com.ibrahim1774.aibarber.store.yearly' })],
      ab_shops: [{ owner_id: 'u1', ios_otid: 'T1' }],
      web_app_sites: [], web_app_entitlements: [entitlement()],
    }, USERS);
    const f = await liveIosOverlapDeps('live').overlapV2Facts!('u1');
    expect(f).toEqual({
      kind: 'apple', appleAlsoPaysCard: true, holdsWebAddress: false, liveWebSite: false,
      liveApple: [{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: true }, { otid: 'T1', tier: 'store', holdsAddress: false, liveSite: false }],
      shops: [{ iosOtid: 'T1' }],
    });
    expect(calls.some((c) => c.includes('web_app_sites?') && c.includes('environment=eq.live'))).toBe(true);
    // A Sandbox deployment (test mode) counts Sandbox rows too, as every other overlap reader does.
    const t = await liveIosOverlapDeps('test').overlapV2Facts!('u1');
    expect(t.liveApple.map((p) => p.otid)).toEqual(['A1', 'S1', 'T1']);
  });

  it('mailCustomer with a letter sends exactly that letter to the contact address', async () => {
    wire(); const { outbox } = fakeWorld({}, USERS);
    expect(await liveIosOverlapDeps('live').mailCustomer({ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', tier: 'bookings', site_slug: null }, { byHolder: false, overlapV2: 'web-holder' })).toBe(true);
    const m = overlapV2Email('web-holder', { firstName: 'Sam' });
    expect(outbox).toEqual([{ from: m.from, to: ['sam@example.com'], subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo }]);
  });

  it('switch OFF, an Apple account that pays a card plan: the outbox is today\'s (owner alert only); switch ON: letter (a) plus the alert', async () => {
    wire(); env();
    const off = fakeWorld(appleWorld(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(customerMails(off.outbox)).toEqual([]);
    expect(off.outbox).toHaveLength(1);
    expect(off.outbox[0].subject).toBe(APPLE_SUBJECT);
    expect(off.outbox[0].text).toContain('The customer was NOT emailed');
    expect(off.calls.some((c) => c.includes('ab_shops?owner_id=eq.u1&select=ios_otid&limit=20'))).toBe(false); // nothing new is read

    vi.stubEnv('OVERLAP_EMAIL_V2', '1');
    const on1 = fakeWorld(appleWorld(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const a = overlapV2Email('apple-holder', { firstName: 'Sam' });
    expect(customerMails(on1.outbox)).toEqual([{ from: a.from, to: ['sam@example.com'], subject: a.subject, html: a.html, text: a.text, reply_to: a.replyTo }]);
    expect(on1.outbox.filter((m) => m.to[0] === 'owner@example.com').map((m) => m.subject)).toEqual([APPLE_SUBJECT]);
  });

  it('switch ON, an Apple account whose card plan is a higher tier: no customer letter, the outbox equals today\'s', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    const w = appleWorld(); w.web_app_entitlements = [entitlement({ tier: 'store' })];
    const { outbox } = fakeWorld(w, USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    vi.stubEnv('OVERLAP_EMAIL_V2', '');
    const w0 = appleWorld(); w0.web_app_entitlements = [entitlement({ tier: 'store' })];
    const ref = fakeWorld(w0, USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(outbox).toEqual(ref.outbox);
    expect(customerMails(outbox)).toEqual([]);
  });

  it('a Sandbox App Store purchase never changes the live decision (letter a still goes)', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    const { outbox } = fakeWorld(appleWorld([purchase({ original_transaction_id: 'S1', environment: 'Sandbox', product_id: 'com.ibrahim1774.aibarber.hosting.monthly' })]), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(customerMails(outbox).map((m) => m.subject)).toEqual(['You are paying for Prime Barber twice']);
  });

  it('switch ON, the Apple account took its site offline in the app (removed_at, slug kept), or never published: no customer letter', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    for (const over of [{ removed_at: '2026-11-20T00:00:00Z' }, { published_at: null }]) {
      const w = appleWorld(); Object.assign(w.ios_purchases[0], over);
      const { outbox } = fakeWorld(w, USERS);
      await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(customerMails(outbox), JSON.stringify(over)).toEqual([]);
      expect(outbox.map((m) => m.subject)).toEqual([APPLE_SUBJECT]);
    }
  });

  it('switch ON, the web account\'s site is offline (taken down or removed): no customer letter, the owner is told', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    for (const over of [{ taken_down_at: '2026-11-20T00:00:00Z' }, { removed_at: '2026-11-20T00:00:00Z' }]) {
      const w = webWorld(); Object.assign(w.web_app_sites[0], over);
      const { outbox } = fakeWorld(w, USERS);
      await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(customerMails(outbox), JSON.stringify(over)).toEqual([]);
      expect(outbox).toHaveLength(1);
      expect(outbox[0].text).toContain('NOT emailed');
    }
  });

  it('switch OFF, a web account whose shop is tied: today\'s old letter, byte for byte; switch ON: letter (b) instead', async () => {
    wire(); env();
    const off = fakeWorld(webWorld(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const old = iosOverlapEmail({ email: 'sam@example.com', firstName: 'Sam', siteUrl: null, tier: 'bookings' });
    expect(customerMails(off.outbox)).toEqual([{ from: 'Prime Barber <support@davoxa.com>', to: ['sam@example.com'], subject: old.subject, html: old.html, text: old.text }]);

    vi.stubEnv('OVERLAP_EMAIL_V2', '1');
    const on1 = fakeWorld(webWorld(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const b = overlapV2Email('web-holder', { firstName: 'Sam' });
    expect(customerMails(on1.outbox)).toEqual([{ from: b.from, to: ['sam@example.com'], subject: b.subject, html: b.html, text: b.text, reply_to: b.replyTo }]);
  });

  it('switch ON, a web account whose tied App Store plan is a higher tier: no customer letter at all, the owner is told', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    const w = webWorld(); w.web_app_entitlements = [entitlement({ tier: 'website' })];
    const { outbox } = fakeWorld(w, USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(customerMails(outbox)).toEqual([]);
    expect(outbox).toHaveLength(1);
    expect(outbox[0].text).toContain('NOT emailed');
  });

  it('switch OFF, a web account whose shop is NOT tied: today\'s "cancel the app subscription" letter, unchanged', async () => {
    wire(); env();
    const w = webWorld(); w.ab_shops = [{ owner_id: 'u1', ios_otid: null }];
    const off = fakeWorld(w, USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const w2 = webWorld(); w2.ab_shops = [{ owner_id: 'u1', ios_otid: null }];
    vi.stubEnv('OVERLAP_EMAIL_V2', '1');
    const on1 = fakeWorld(w2, USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(customerMails(off.outbox)).toHaveLength(1);
    expect(customerMails(off.outbox)[0].subject).toBe('You now pay for Prime Barber twice');
    expect(customerMails(off.outbox)[0].text).toContain('So that you are not charged twice, cancel the app subscription');
    expect(on1.outbox).toEqual(off.outbox);
  });

  // Pins the contract sentence (section 7, "Paying twice"): the shop's tie is read as the shop's gates read it (any environment), so on live a
  // shop tied to a Sandbox purchase counts as tied. With the switch on that can only hold a letter back, never send the old or a wrong one.
  it('live, the shop is tied to a Sandbox purchase: switch OFF today\'s old letter; switch ON no customer letter, the owner is told', async () => {
    wire(); env();
    const sandboxTied = () => { const w = webWorld([purchase({ original_transaction_id: 'S1', environment: 'Sandbox' })]); w.ab_shops = [{ owner_id: 'u1', ios_otid: 'S1' }]; return w; };
    const off = fakeWorld(sandboxTied(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const old = iosOverlapEmail({ email: 'sam@example.com', firstName: 'Sam', siteUrl: null, tier: 'bookings' });
    expect(customerMails(off.outbox).map((m) => m.subject)).toEqual([old.subject]);
    expect(customerMails(off.outbox)[0].text).toBe(old.text);

    vi.stubEnv('OVERLAP_EMAIL_V2', '1');
    const on1 = fakeWorld(sandboxTied(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(customerMails(on1.outbox)).toEqual([]);
    expect(on1.outbox).toHaveLength(1);
    expect(on1.outbox[0].text).toContain('NOT emailed');
  });

  // Review round 2: a card plan the customer already cancelled (cancel_at_period_end, active until the period ends).
  it('the card plan is already set to cancel: switch OFF today\'s old letter and the old candidates read; switch ON no letter (b), the owner is told', async () => {
    wire(); env();
    const cancelling = () => { const w = webWorld(); w.web_app_entitlements = [entitlement({ cancel_at_period_end: true })]; return w; };
    const off = fakeWorld(cancelling(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const old = iosOverlapEmail({ email: 'sam@example.com', firstName: 'Sam', siteUrl: null, tier: 'bookings' });
    expect(customerMails(off.outbox)).toEqual([{ from: 'Prime Barber <support@davoxa.com>', to: ['sam@example.com'], subject: old.subject, html: old.html, text: old.text }]);
    expect(candidatesCall(off.calls)).toContain(OLD_CANDIDATES_SELECT); // switch off: the request is today's, the column is never read

    vi.stubEnv('OVERLAP_EMAIL_V2', '1');
    const on1 = fakeWorld(cancelling(), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(candidatesCall(on1.calls)).toContain('select=stripe_subscription_id,stripe_customer_id,user_id,tier,site_slug,status,cancel_at_period_end&');
    expect(customerMails(on1.outbox)).toEqual([]);
    expect(on1.outbox).toHaveLength(1);
    expect(on1.outbox[0].to).toEqual(['owner@example.com']);
    expect(on1.outbox[0].text).toContain('NOT emailed');
    expect(on1.outbox[0].text).toContain('set to cancel');
    expect(on1.calls.some((c) => c.includes('ab_shops?owner_id=eq.u1&select=ios_otid&limit=20'))).toBe(false); // decided before the letter facts are read
  });

  it('switch ON, an Apple account whose card plan is already set to cancel: no letter (a), the outbox equals today\'s', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    const w = appleWorld(); w.web_app_entitlements = [entitlement({ cancel_at_period_end: true })];
    const { outbox } = fakeWorld(w, USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    vi.stubEnv('OVERLAP_EMAIL_V2', '');
    const w0 = appleWorld(); w0.web_app_entitlements = [entitlement({ cancel_at_period_end: true })];
    const ref = fakeWorld(w0, USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(outbox).toEqual(ref.outbox);
    expect(customerMails(outbox)).toEqual([]);
    expect(outbox.map((m) => m.subject)).toEqual([APPLE_SUBJECT]);
  });

  // Review round 2: only LIVE App Store purchases count in liveApple; an ended one (expired or refunded) must not hold a true letter back.
  it('overlapV2Facts leaves ended App Store purchases out of liveApple (expired or refunded; the account\'s own and a shop\'s)', async () => {
    wire();
    fakeWorld({
      ios_purchases: [
        purchase({ site_slug: 'sams-cuts', published_at: '2026-11-02T00:00:00Z' }), ...ended(),
        purchase({ original_transaction_id: 'T9', user_id: null, product_id: 'com.ibrahim1774.aibarber.store.yearly', revoked_at: '2026-11-15T00:00:00Z' }),
      ],
      ab_shops: [{ owner_id: 'u1', ios_otid: 'A1' }, { owner_id: 'u1', ios_otid: 'T9' }],
      web_app_sites: [], web_app_entitlements: [entitlement()],
    }, USERS);
    const f = await liveIosOverlapDeps('live').overlapV2Facts!('u1');
    expect(f.liveApple).toEqual([{ otid: 'A1', tier: 'bookings', holdsAddress: true, liveSite: true }]);
    expect(f.kind).toBe('apple');
  });

  it('switch ON, an ended App Store purchase next to the live one: letter (a) still goes to an Apple account', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    const a = fakeWorld(appleWorld(ended()), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const la = overlapV2Email('apple-holder', { firstName: 'Sam' });
    expect(customerMails(a.outbox)).toEqual([{ from: la.from, to: ['sam@example.com'], subject: la.subject, html: la.html, text: la.text, reply_to: la.replyTo }]);
  });

  it('switch ON, an ended App Store purchase next to the live one: letter (b) still goes to a web account', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    const b = fakeWorld(webWorld(ended()), USERS);
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const lb = overlapV2Email('web-holder', { firstName: 'Sam' });
    expect(customerMails(b.outbox)).toEqual([{ from: lb.from, to: ['sam@example.com'], subject: lb.subject, html: lb.html, text: lb.text, reply_to: lb.replyTo }]);
  });

  // Review round 3: one Supabase outage fails the letter facts read AND the release PATCH (the claim PATCH still works). The row must not stay
  // claimed: a claimed row is never a candidate again, so the customer would never get letter (b) and the owner would never be told.
  it('switch ON, Supabase answers 503 to the letter facts read and to the release: no claim is left, the next run sends letter (b)', async () => {
    wire(); env({ OVERLAP_EMAIL_V2: '1' });
    const w = webWorld(); const world = fakeWorld(w, USERS);
    const inner = globalThis.fetch; let down = true;
    vi.stubGlobal('fetch', vi.fn(async (input: string, init: any = {}) => {
      const u = decodeURIComponent(String(input));
      const factsRead = u.includes('/rest/v1/ab_shops?owner_id=eq.u1&select=ios_otid&limit=20');
      const release = init.method === 'PATCH' && u.includes('/rest/v1/web_app_entitlements?') && JSON.parse(init.body ?? '{}').ios_overlap_notified_at === null;
      if (down && (factsRead || release)) return new Response('{"message":"unavailable"}', { status: 503 });
      return inner(input, init);
    }));
    const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(r1).toEqual({ checked: 1, notified: [], lookupFailed: 1, mailFailed: [], noEmail: [], ownerOnly: [] });
    expect(world.outbox).toEqual([]);
    expect(w.web_app_entitlements[0].ios_overlap_notified_at).toBeNull();
    down = false;
    const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(r2.notified).toEqual(['sub_1']);
    const lb = overlapV2Email('web-holder', { firstName: 'Sam' });
    expect(customerMails(world.outbox)).toEqual([{ from: lb.from, to: ['sam@example.com'], subject: lb.subject, html: lb.html, text: lb.text, reply_to: lb.replyTo }]);
    expect(w.web_app_entitlements[0].ios_overlap_notified_at).not.toBeNull();
  });
});

// ---------------- review round 4: nothing but the send sits between the claim and the letter ----------------
// A claimed row is never a candidate again. So with OVERLAP_EMAIL_V2=1 the customer's address and name are read BEFORE the claim (a read that
// throws takes no claim; an auth read that answers badly falls back to the Stripe email, see the round-2 block at the end), and after the claim no read can fail the letter (in (b) only the owner alert's best-effort account facts read is left there). The two letters are sent with an Idempotency-Key fixed
// per subscription and letter, so a send whose answer was lost (released, then retried) is never delivered twice.
const SAM = { email: 'sam@example.com', firstName: 'Sam' };
describe('sweep: the customer contact is read before the claim (OVERLAP_EMAIL_V2)', () => {
  const cases: Array<[string, Opts, 'apple-holder' | 'web-holder']> = [['(a)', { holder: true }, 'apple-holder'], ['(b)', { link: true }, 'web-holder']];
  for (const [name, o, letter] of cases) {
    it(`${name}: the contact is read before the claim and handed to the send`, async () => {
      on(); const d = deps({ ...o, contact: 'ok' });
      const r = await sweepIosOverlap(d);
      expect(r.notified).toEqual(['sub_1']);
      expect(d.customerContact).toHaveBeenCalledTimes(1);
      expect(d.customerContact.mock.invocationCallOrder[0]).toBeLessThan(d.claim.mock.invocationCallOrder[0]);
      expect(opts(d)).toEqual({ byHolder: false, overlapV2: letter, contact: SAM });
    });
    it(`${name}: the contact read fails: nothing is claimed or sent (a release that would fail too cannot strand the row); the next run sends once`, async () => {
      on(); const d = deps({ ...o, contact: 'throw', releaseErr: true });
      const r = await sweepIosOverlap(d);
      expect(r).toEqual({ checked: 1, notified: [], lookupFailed: 1, mailFailed: [], noEmail: [], ownerOnly: [] });
      expect(d.claim).not.toHaveBeenCalled(); expect(d.release).not.toHaveBeenCalled();
      expect(d.mailCustomer).not.toHaveBeenCalled(); expect(d.mailOwner).not.toHaveBeenCalled(); expect(d.alert).not.toHaveBeenCalled();
      d.customerContact.mockImplementation(async () => SAM);
      const r2 = await sweepIosOverlap(d);
      expect(r2.notified).toEqual(['sub_1']);
      expect(d.mailCustomer).toHaveBeenCalledTimes(1);
      const r3 = await sweepIosOverlap(d);
      expect(r3.checked).toBe(0); expect(d.mailCustomer).toHaveBeenCalledTimes(1);
    });
  }
  it('(a) no email address: the send says so and today\'s alert goes, as before', async () => {
    const ref = await today({ holder: true });
    on(); const d = deps({ holder: true, contact: 'none', mail: 'none' });
    const r = await sweepIosOverlap(d);
    expect(d.alert.mock.calls).toEqual(ref.d.alert.mock.calls);
    expect(r.ownerOnly).toEqual(['sub_1']);
  });
  it('switch off, or no letter fits: the contact reader is never called (today\'s calls)', async () => {
    for (const o of [{ holder: true }, { link: true }, { link: false }, { holder: true, row: { tier: 'store' } }] as Opts[]) {
      vi.unstubAllEnvs(); env();
      const off = deps({ ...o, contact: 'ok' }); await sweepIosOverlap(off);
      expect(off.customerContact).not.toHaveBeenCalled();
      if (off.mailCustomer.mock.calls.length) expect(opts(off).contact).toBeUndefined();
    }
    for (const o of [{ holder: true, row: { tier: 'store' } }, { link: true, facts: factsB({ liveWebSite: false }) }, { link: false }] as Opts[]) {
      vi.unstubAllEnvs(); on();
      const d = deps({ ...o, contact: 'ok' }); await sweepIosOverlap(d);
      expect(d.customerContact).not.toHaveBeenCalled();
    }
  });
});

/** Wraps fakeWorld's fetch: `sbDown()` true makes every Supabase request throw at the network level (a 503 does not show the bug: contactFor
 * falls back to Stripe on a non-OK answer). Resend honours the Idempotency-Key (one delivery per key, a repeat gets the first answer back);
 * `resend(key, body)` may return 'lost' (delivered, the answer never arrives), 'down' (not delivered, fetch throws) or a Response. */
function outage(world: { outbox: any[]; calls: string[] }, o: { sbDown: (u: string, init: any) => boolean; resend?: (key: string, body: any) => 'lost' | 'down' | Response | undefined }) {
  const inner = globalThis.fetch; const keys = new Map<string, string>(); const sent: { key: string; to: string }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: any = {}) => {
    const u = decodeURIComponent(String(input));
    if (u.startsWith('https://sb.test') && o.sbDown(u, init)) { world.calls.push(`DOWN ${init.method ?? 'GET'} ${u}`); throw new TypeError('fetch failed'); }
    if (u.startsWith('https://api.resend.com')) {
      const key = init.headers['Idempotency-Key']; const body = JSON.parse(init.body);
      const r = o.resend?.(key, body);
      if (r === 'down') { world.calls.push(`DOWN POST resend ${body.to[0]}`); throw new TypeError('fetch failed'); }
      if (r instanceof Response) return r;
      if (keys.has(key)) return new Response(JSON.stringify({ id: keys.get(key) }), { status: 200 });
      world.calls.push(`POST resend ${body.to[0]}`);
      const res = await inner(input, init); const id = (await res.clone().json()).id; keys.set(key, id); sent.push({ key, to: body.to[0] });
      if (r === 'lost') throw new TypeError('fetch failed');
      return res;
    }
    return inner(input, init);
  }));
  return { sent };
}
const isClaim = (u: string, init: any) => init.method === 'PATCH' && u.includes('/rest/v1/web_app_entitlements?') && u.includes('ios_overlap_notified_at=is.null') && !!JSON.parse(init.body ?? '{}').ios_overlap_notified_at;
const claimCall = (c: string) => c.startsWith('PATCH /rest/v1/web_app_entitlements?') && c.includes('ios_overlap_notified_at=is.null');
const authCall = (c: string) => c.includes('/auth/v1/admin/users/');

describe('liveIosOverlapDeps over the wire: Supabase unreachable around the claim (review round 4)', () => {
  const worlds: Array<['(a)' | '(b)', () => any, 'apple-holder' | 'web-holder', (o: any[]) => string[]]> = [
    ['(a)', appleWorld, 'apple-holder', (o) => o.filter((m) => m.to[0] === 'owner@example.com').map((m) => m.subject)],
    ['(b)', webWorld, 'web-holder', (o) => o.filter((m) => m.to[0] === 'owner@example.com').map((m) => m.subject)],
  ];
  for (const [name, world, letter, ownerSubjects] of worlds) {
    const letterMail = () => { const m = overlapV2Email(letter, { firstName: 'Sam' }); return { from: m.from, to: ['sam@example.com'], subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo }; };

    it(`${name}: Supabase goes down right after the claim (the release would fail too): the letter still goes, once, with its owner alert`, async () => {
      wire(); env({ OVERLAP_EMAIL_V2: '1' });
      const w = world(); const fw = fakeWorld(w, USERS); let down = false;
      const inner = globalThis.fetch;
      vi.stubGlobal('fetch', vi.fn(async (input: string, init: any = {}) => {
        const u = decodeURIComponent(String(input));
        if (down && u.startsWith('https://sb.test')) { fw.calls.push(`DOWN ${init.method ?? 'GET'} ${u}`); throw new TypeError('fetch failed'); }
        const res = await inner(input, init);
        if (isClaim(u, init)) down = true;
        return res;
      }));
      const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r1.notified).toEqual(['sub_1']); expect(r1.mailFailed).toEqual([]);
      expect(customerMails(fw.outbox)).toEqual([letterMail()]);
      expect(ownerSubjects(fw.outbox)).toHaveLength(1);
      // Nothing between the claim and the letter's send can fail the send. In (a) there is no call at all; in (b) only the owner alert's
      // account facts (today's read, best effort: a failure sends the alert without them and never touches the letter).
      const iClaim = fw.calls.findIndex(claimCall);
      const iSend = fw.calls.findIndex((c) => c.startsWith('POST /emails'));
      expect(iClaim).toBeGreaterThanOrEqual(0); expect(iSend).toBeGreaterThan(iClaim);
      expect(fw.calls.slice(iClaim + 1, iSend)).toEqual(name === '(a)' ? [] : ['DOWN GET https://sb.test/rest/v1/ios_purchases?user_id=eq.u1&select=original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at&limit=20']);
      expect(fw.calls.findIndex(authCall)).toBeLessThan(iClaim);
      down = false;
      const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r2.checked).toBe(0);
      expect(customerMails(fw.outbox)).toHaveLength(1);
    });

    it(`${name}: Supabase goes down at the contact read and stays down for the run: no claim, nothing sent; back up, the letter goes once`, async () => {
      wire(); env({ OVERLAP_EMAIL_V2: '1' });
      const w = world(); const fw = fakeWorld(w, USERS); let down = false; let up = false;
      outage(fw, { sbDown: (u) => { if (!up && authCall(u)) down = true; return down && !up; } });
      const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r1).toEqual({ checked: 1, notified: [], lookupFailed: 1, mailFailed: [], noEmail: [], ownerOnly: [] });
      expect(fw.outbox).toEqual([]);
      expect(w.web_app_entitlements[0].ios_overlap_notified_at).toBeNull();
      expect(fw.calls.some(claimCall)).toBe(false);
      up = true;
      const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r2.notified).toEqual(['sub_1']);
      expect(customerMails(fw.outbox)).toEqual([letterMail()]);
      expect(ownerSubjects(fw.outbox)).toHaveLength(1);
      const r3 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r3.checked).toBe(0); expect(fw.outbox).toHaveLength(2);
    });

    it(`${name}: Resend cannot be reached for the letter: the claim is released and the next run sends it once`, async () => {
      wire(); env({ OVERLAP_EMAIL_V2: '1' });
      const w = world(); const fw = fakeWorld(w, USERS); let resendDown = true;
      const o = outage(fw, { sbDown: () => false, resend: () => (resendDown ? 'down' : undefined) });
      const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r1.mailFailed).toEqual(['sub_1']); expect(fw.outbox).toEqual([]);
      expect(w.web_app_entitlements[0].ios_overlap_notified_at).toBeNull();
      resendDown = false;
      const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r2.notified).toEqual(['sub_1']);
      expect(customerMails(fw.outbox)).toEqual([letterMail()]);
      expect(o.sent.filter((s) => s.to === 'sam@example.com').map((s) => s.key)).toEqual([`ios-overlap-v2-${letter}-sub_1`]);
    });

    it(`${name}: the letter was delivered but its answer was lost: released, and the retry is never delivered twice (same Idempotency-Key)`, async () => {
      wire(); env({ OVERLAP_EMAIL_V2: '1' });
      const w = world(); const fw = fakeWorld(w, USERS); let first = true;
      const o = outage(fw, { sbDown: () => false, resend: (_k, body) => (body.to[0] === 'sam@example.com' && first ? (first = false, 'lost') : undefined) });
      const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r1.mailFailed).toEqual(['sub_1']);
      expect(w.web_app_entitlements[0].ios_overlap_notified_at).toBeNull();
      const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r2.notified).toEqual(['sub_1']);
      expect(customerMails(fw.outbox)).toEqual([letterMail()]);
      expect(o.sent.filter((s) => s.to === 'sam@example.com')).toHaveLength(1);
      expect(ownerSubjects(fw.outbox)).toHaveLength(1);
      expect(w.web_app_entitlements[0].ios_overlap_notified_at).not.toBeNull();
    });

    it(`${name}: the retry gets Resend's "invalid_idempotent_request" (an earlier attempt with this key was taken): counted as sent, nothing delivered twice`, async () => {
      wire(); env({ OVERLAP_EMAIL_V2: '1' });
      const w = world(); const fw = fakeWorld(w, USERS); let n = 0;
      outage(fw, { sbDown: () => false, resend: (_k, body) => {
        if (body.to[0] !== 'sam@example.com') return undefined;
        n++;
        return n === 1 ? 'lost' : new Response(JSON.stringify({ name: 'invalid_idempotent_request', message: 'same key, different body' }), { status: 409 });
      } });
      await sweepIosOverlap(liveIosOverlapDeps('live'));
      const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r2.notified).toEqual(['sub_1']); expect(r2.mailFailed).toEqual([]);
      expect(customerMails(fw.outbox)).toHaveLength(1);
      expect(w.web_app_entitlements[0].ios_overlap_notified_at).not.toBeNull();
    });

    it(`${name}: a 409 under another name ("concurrent_idempotent_requests") is not a send: released, no owner alert, the next run sends once`, async () => {
      wire(); env({ OVERLAP_EMAIL_V2: '1' });
      const w = world(); const fw = fakeWorld(w, USERS); let busy = true;
      const o = outage(fw, { sbDown: () => false, resend: (_k, body) => (body.to[0] === 'sam@example.com' && busy
        ? new Response(JSON.stringify({ name: 'concurrent_idempotent_requests', message: 'an earlier request with this key is in progress' }), { status: 409 })
        : undefined) });
      const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r1.mailFailed).toEqual(['sub_1']); expect(r1.notified).toEqual([]);
      expect(w.web_app_entitlements[0].ios_overlap_notified_at).toBeNull();
      expect(fw.outbox).toEqual([]);
      busy = false;
      const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
      expect(r2.notified).toEqual(['sub_1']); expect(r2.mailFailed).toEqual([]);
      expect(customerMails(fw.outbox)).toEqual([letterMail()]);
      expect(o.sent.filter((s) => s.to === 'sam@example.com').map((s) => s.key)).toEqual([`ios-overlap-v2-${letter}-sub_1`]);
      expect(ownerSubjects(fw.outbox)).toHaveLength(1);
      expect(w.web_app_entitlements[0].ios_overlap_notified_at).not.toBeNull();
    });
  }

  it('switch OFF: today\'s order (the old letter reads the contact after the claim), a fresh random Idempotency-Key, and the Apple account never read', async () => {
    wire(); env();
    const w = webWorld(); const fw = fakeWorld(w, USERS);
    const o = outage(fw, { sbDown: () => false });
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    const iClaim = fw.calls.findIndex(claimCall);
    expect(iClaim).toBeGreaterThanOrEqual(0);
    expect(fw.calls.findIndex(authCall)).toBeGreaterThan(iClaim);
    expect(customerMails(fw.outbox).map((m) => m.subject)).toEqual([iosOverlapEmail({ email: 'sam@example.com', firstName: 'Sam', siteUrl: null, tier: 'bookings' }).subject]);
    const key = o.sent.find((s) => s.to === 'sam@example.com')!.key;
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

    const a = fakeWorld(appleWorld(), USERS); outage(a, { sbDown: () => false });
    await sweepIosOverlap(liveIosOverlapDeps('live'));
    expect(a.calls.some(authCall)).toBe(false);
    expect(customerMails(a.outbox)).toEqual([]);
  });
  it('mailCustomer without a letter ignores a contact (only the two letters carry one); with a letter it sends to that contact without reading Supabase', async () => {
    wire(); const fw = fakeWorld({}, USERS);
    const row = { stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', tier: 'bookings', site_slug: null };
    expect(await liveIosOverlapDeps('live').mailCustomer(row, { byHolder: false, overlapV2: 'apple-holder', contact: { email: 'other@example.com', firstName: 'Al' } })).toBe(true);
    expect(fw.calls.some(authCall)).toBe(false);
    const m = overlapV2Email('apple-holder', { firstName: 'Al' });
    expect(fw.outbox).toEqual([{ from: m.from, to: ['other@example.com'], subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo }]);
    expect(await liveIosOverlapDeps('live').mailCustomer(row, { byHolder: false, overlapV2: 'apple-holder', contact: { email: null, firstName: null } })).toBe(false);
    expect(fw.outbox).toHaveLength(1);
    // Without a letter the contact is ignored: today's read (the account's own sign-in email) and today's old letter, to that address.
    expect(fw.calls.some(authCall)).toBe(false);
    expect(await liveIosOverlapDeps('live').mailCustomer(row, { byHolder: false, contact: { email: 'other@example.com', firstName: 'Al' } })).toBe(true);
    expect(fw.calls.some(authCall)).toBe(true);
    expect(fw.outbox).toHaveLength(2);
    expect(fw.outbox[1].to).toEqual(['sam@example.com']);
    expect(fw.outbox[1].subject).toBe(iosOverlapEmail({ email: 'sam@example.com', firstName: 'Sam', siteUrl: null, tier: 'bookings' }).subject);
    expect(fw.outbox.filter((x) => x.to[0] === 'other@example.com')).toHaveLength(1);
  });
  it('customerContact reads the account\'s contact (contactFor)', async () => {
    wire(); fakeWorld({}, USERS);
    expect(await liveIosOverlapDeps('live').customerContact!({ stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', user_id: 'u1', tier: 'bookings', site_slug: null })).toEqual(SAM);
  });
});

// Review round 2 (follow-up): only a thrown fetch at the contact read takes no claim. Supabase auth answering (a non-OK status, or a 200 whose body
// cannot be read) is not a failed read: contactFor falls back to the Stripe customer's email, as it always has (unchanged since before this item).
// These tests pin what then happens, so the comments and the contract say exactly that.
describe('liveIosOverlapDeps over the wire: Supabase auth ANSWERS badly at the contact read (review round 2)', () => {
  const worlds: Array<['(a)' | '(b)', () => any, 'apple-holder' | 'web-holder', string, string]> = [
    ['(a)', appleWorld, 'apple-holder', APPLE_SUBJECT, 'The customer was NOT emailed and nothing was cancelled. Settle it by hand.'],
    ['(b)', webWorld, 'web-holder', 'Prime Barber web: subscriber also has an App Store plan', 'The customer has NO email address, so nobody was told. Contact them.'],
  ];
  const answers: Array<[string, () => Response]> = [
    ['503', () => new Response('{"msg":"unavailable"}', { status: 503 })],
    ['200 with a body that is not JSON', () => new Response('<html>gateway</html>', { status: 200 })],
  ];
  /** Over fakeWorld: the auth admin read answers `bad()` while `authBad()`; Stripe's customer read answers `stripeEmail`. */
  const badAuth = (fw: { calls: string[] }, authBad: () => boolean, bad: () => Response, stripeEmail: string | null) => {
    const inner = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (input: string, init: any = {}) => {
      const u = decodeURIComponent(String(input));
      if (authCall(u) && authBad()) { fw.calls.push(`BAD ${u}`); return bad(); }
      if (u.startsWith('https://api.stripe.com/v1/customers/')) { fw.calls.push(`GET ${u}`); return new Response(JSON.stringify({ email: stripeEmail }), { status: 200 }); }
      return inner(input, init);
    }));
  };
  for (const [name, world, letter, ownerSubject, noAddressLine] of worlds) {
    for (const [answer, bad] of answers) {
      it(`${name}: auth answers ${answer} and Stripe has no email: not a failed read, so the claim is taken and is final; the owner is told, the customer never is`, async () => {
        wire(); env({ OVERLAP_EMAIL_V2: '1' });
        const w = world(); const fw = fakeWorld(w, USERS); let authBad = true;
        badAuth(fw, () => authBad, bad, null);
        const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
        expect(r1).toEqual({ checked: 1, notified: [], lookupFailed: 0, mailFailed: [], noEmail: name === '(b)' ? ['sub_1'] : [], ownerOnly: name === '(a)' ? ['sub_1'] : [] });
        // The contact read (auth, then the Stripe fallback) came before the claim.
        const iClaim = fw.calls.findIndex(claimCall);
        const iBad = fw.calls.findIndex((c) => c.startsWith('BAD ') && authCall(c));
        const iStripe = fw.calls.findIndex((c) => c.startsWith('GET https://api.stripe.com/v1/customers/cus_1'));
        expect(iBad).toBeGreaterThanOrEqual(0); expect(iStripe).toBeGreaterThan(iBad); expect(iClaim).toBeGreaterThan(iStripe);
        expect(customerMails(fw.outbox)).toEqual([]);
        expect(fw.outbox.map((m) => m.subject)).toEqual([ownerSubject]);
        expect(fw.outbox[0].text).toContain(noAddressLine);
        expect(w.web_app_entitlements[0].ios_overlap_notified_at).not.toBeNull();
        // Auth healthy again: the row is never picked again, so the letter never goes.
        authBad = false;
        const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
        expect(r2.checked).toBe(0);
        expect(fw.outbox).toHaveLength(1);
      });

      it(`${name}: auth answers ${answer} and Stripe has an email: the letter goes once to the Stripe address with no first name, with the fixed key`, async () => {
        wire(); env({ OVERLAP_EMAIL_V2: '1' });
        const w = world(); const fw = fakeWorld(w, USERS); let authBad = true;
        badAuth(fw, () => authBad, bad, 'billing@example.com');
        const o = outage(fw, { sbDown: () => false });
        const r1 = await sweepIosOverlap(liveIosOverlapDeps('live'));
        expect(r1.notified).toEqual(['sub_1']); expect(r1.lookupFailed).toBe(0); expect(r1.mailFailed).toEqual([]);
        const m = overlapV2Email(letter, { firstName: null });
        expect(customerMails(fw.outbox)).toEqual([{ from: m.from, to: ['billing@example.com'], subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo }]);
        expect(o.sent.filter((s) => s.to === 'billing@example.com').map((s) => s.key)).toEqual([`ios-overlap-v2-${letter}-sub_1`]);
        expect(w.web_app_entitlements[0].ios_overlap_notified_at).not.toBeNull();
        authBad = false;
        const r2 = await sweepIosOverlap(liveIosOverlapDeps('live'));
        expect(r2.checked).toBe(0);
        expect(customerMails(fw.outbox)).toHaveLength(1);
      });
    }
  }
});
