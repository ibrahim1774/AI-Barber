// PLAN_EMAIL_PATHS (=== '1', default off): the plan emails name the real screen path, "open Settings, then Manage subscription"
// (the web Settings row that opens the billing portal). Off, or any other value: every email is byte for byte what it was.
// Golden: the switch-on email equals the switch-off email with ONLY the one sentence replaced.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failedPaymentEmail } from '../../lib/webApp/emails';

const O = 'https://www.aibarber.org';
const base = { email: 'a@b.co', siteUrl: 'https://joes.vercel.app', tier: 'bookings' };
const both = (m: { subject: string; html: string; text: string }) => [m.subject, m.html, m.text];

beforeEach(() => { vi.stubEnv('WEB_APP_REPLY_TO', ''); vi.stubEnv('PLAN_EMAIL_PATHS', ''); });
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
