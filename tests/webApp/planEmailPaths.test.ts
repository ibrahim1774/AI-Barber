// PLAN_EMAIL_PATHS (=== '1', default off): the plan emails name the real screen path, "open Settings, then Manage subscription"
// (the web Settings row that opens the billing portal). Off, or any other value: every email is byte for byte what it was.
// Golden: the switch-on email equals the switch-off email with ONLY the one sentence replaced.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duplicateRefundEmail, failedPaymentEmail, iosOverlapEmail } from '../../lib/webApp/emails';

const O = 'https://www.aibarber.org';
const base = { email: 'a@b.co', siteUrl: 'https://joes.vercel.app', tier: 'bookings' };
const both = (m: { subject: string; html: string; text: string }) => [m.subject, m.html, m.text];

beforeEach(() => { vi.stubEnv('WEB_APP_REPLY_TO', ''); vi.stubEnv('PLAN_EMAIL_PATHS', ''); vi.stubEnv('WEB_APPLE_VIEW_ONLY', ''); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('H6 failed-payment email: "open Billing" (no such screen) becomes the real path behind PLAN_EMAIL_PATHS', () => {
  const OLD = 'sign in and open Billing to check your details.';
  const NEW = 'sign in, open Settings, then Manage subscription to check your details.';
  const inputs = [
    { ...base, firstName: 'Jack Smith', updateUrl: 'https://invoice.stripe.com/i/x' },
    { ...base, reminder: 2 },
    { email: 'a@b.co', siteUrl: null, tier: 'store' },
  ];

  it('off (unset, blank, "true", "0"): the old sentence, unchanged', () => {
    for (const v of ['', 'true', '0', ' 1']) {
      vi.stubEnv('PLAN_EMAIL_PATHS', v);
      for (const i of inputs) {
        const m = failedPaymentEmail(i, O);
        expect(m.text).toContain(OLD);
        expect(m.html).toContain(OLD);
        expect(`${m.html}${m.text}`).not.toContain('Manage subscription');
      }
    }
  });

  it('on: only that sentence changes, in the HTML and the text part', () => {
    for (const i of inputs) {
      vi.stubEnv('PLAN_EMAIL_PATHS', '');
      const off = failedPaymentEmail(i, O);
      vi.stubEnv('PLAN_EMAIL_PATHS', '1');
      const on = failedPaymentEmail(i, O);
      expect(both(on)).toEqual(both(off).map((s) => s.split(OLD).join(NEW)));
      expect(on.replyTo).toBe(off.replyTo);
      expect(`${on.html}${on.text}`).not.toMatch(/Billing/);
      expect(`${on.html}${on.text}`).not.toMatch(/[–—]/);
    }
  });

  it('on: the exact lead', () => {
    vi.stubEnv('PLAN_EMAIL_PATHS', '1');
    expect(failedPaymentEmail({ ...base, tier: 'website' }, O).text).toContain(
      "The renewal for your barber site hosting didn't complete. To keep your site online, sign in, open Settings, then Manage subscription to check your details.",
    );
  });
});

describe('H63 duplicate-refund and legacy double-payment emails: "Manage plan" (no such row) becomes "Manage subscription" behind PLAN_EMAIL_PATHS', () => {
  const cases: Array<[string, () => { subject: string; html: string; text: string }, string, string]> = [
    ['duplicate refund', () => duplicateRefundEmail(base, O),
      'To change your plan, sign in and open Settings, then Manage plan.', 'To change your plan, sign in, open Settings, then Manage subscription.'],
    ['legacy overlap, with site', () => iosOverlapEmail(base, O),
      'cancel your web plan: sign in, open Settings, then Manage plan.', 'cancel your web plan: sign in, open Settings, then Manage subscription.'],
    ['legacy overlap, no site', () => iosOverlapEmail({ ...base, siteUrl: null }, O),
      'cancel your web plan: sign in, open Settings, then Manage plan.', 'cancel your web plan: sign in, open Settings, then Manage subscription.'],
  ];

  it('off: the old sentence, unchanged', () => {
    for (const v of ['', 'true', '0']) {
      vi.stubEnv('PLAN_EMAIL_PATHS', v);
      for (const [, make, OLD] of cases) { const m = make(); expect(m.html).toContain(OLD); expect(m.text).toContain(OLD); }
    }
  });

  it('on: only that sentence changes (the button label "Manage web plan" and everything else stay)', () => {
    for (const [name, make, OLD, NEW] of cases) {
      vi.stubEnv('PLAN_EMAIL_PATHS', '');
      const off = make();
      vi.stubEnv('PLAN_EMAIL_PATHS', '1');
      const on = make();
      expect(both(on), name).toEqual(both(off).map((s) => s.split(OLD).join(NEW)));
      expect(`${on.html}${on.text}`, name).not.toContain('Manage plan.');
      expect(`${on.html}${on.text}`, name).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('on: the new-wording overlap letter (overlapByHolder) is not touched', () => {
    vi.stubEnv('PLAN_EMAIL_PATHS', '');
    const off = iosOverlapEmail({ ...base, overlapByHolder: true, accountEmail: 'a@b.co' }, O);
    vi.stubEnv('PLAN_EMAIL_PATHS', '1');
    expect(both(iosOverlapEmail({ ...base, overlapByHolder: true, accountEmail: 'a@b.co' }, O))).toEqual(both(off));
  });
});

// Review round 1: with WEB_APPLE_VIEW_ONLY=1 an Apple account (kind 'apple') that also pays a card plan sees two rows on the web:
// "Manage subscription" (App Store words only, no portal) and "Manage card plan" (the billing portal). The emails do not know the
// account's kind, so with both switches on they name both rows. PLAN_EMAIL_PATHS off: the old words whatever WEB_APPLE_VIEW_ONLY says.
describe('PLAN_EMAIL_PATHS with WEB_APPLE_VIEW_ONLY=1: the path names Manage card plan first, then Manage subscription', () => {
  const BOTH = 'Manage card plan (or Manage subscription if you do not see it)';
  const cases: Array<[string, () => { subject: string; html: string; text: string }, string, string]> = [
    ['failed payment', () => failedPaymentEmail({ ...base, firstName: 'Jack' }, O),
      'sign in and open Billing to check your details.', `sign in, open Settings, then ${BOTH} to check your details.`],
    ['duplicate refund', () => duplicateRefundEmail(base, O),
      'To change your plan, sign in and open Settings, then Manage plan.', `To change your plan, sign in, open Settings, then ${BOTH}.`],
    ['legacy overlap', () => iosOverlapEmail(base, O),
      'cancel your web plan: sign in, open Settings, then Manage plan.', `cancel your web plan: sign in, open Settings, then ${BOTH}.`],
  ];

  it('both on: only that sentence changes, in the HTML and the text part', () => {
    for (const [name, make, OLD, NEW] of cases) {
      vi.stubEnv('PLAN_EMAIL_PATHS', ''); vi.stubEnv('WEB_APPLE_VIEW_ONLY', '');
      const off = make();
      vi.stubEnv('PLAN_EMAIL_PATHS', '1'); vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
      const on = make();
      expect(both(on), name).toEqual(both(off).map((s) => s.split(OLD).join(NEW)));
      expect(on.text, name).toContain(NEW);
      expect(`${on.html}${on.text}`, name).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('PLAN_EMAIL_PATHS off, WEB_APPLE_VIEW_ONLY=1: the old words, unchanged', () => {
    for (const [name, make, OLD] of cases) {
      vi.stubEnv('PLAN_EMAIL_PATHS', ''); vi.stubEnv('WEB_APPLE_VIEW_ONLY', '');
      const plain = make();
      vi.stubEnv('WEB_APPLE_VIEW_ONLY', '1');
      const viewOnly = make();
      expect(both(viewOnly), name).toEqual(both(plain));
      expect(viewOnly.text, name).toContain(OLD);
    }
  });

  it('WEB_APPLE_VIEW_ONLY anything but "1": the single-row wording', () => {
    vi.stubEnv('PLAN_EMAIL_PATHS', '1');
    for (const v of ['', '0', 'true', ' 1']) {
      vi.stubEnv('WEB_APPLE_VIEW_ONLY', v);
      expect(failedPaymentEmail(base, O).text, v).toContain('sign in, open Settings, then Manage subscription to check your details.');
      expect(failedPaymentEmail(base, O).text, v).not.toContain('Manage card plan');
    }
  });
});
