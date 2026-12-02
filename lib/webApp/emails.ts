// Welcome and failed-payment emails for the web app. Never include a password: the email carries the site
// address, a sign-in link and a reset-password link. Table layout + inline CSS so it renders in every mail client.
import { randomUUID } from 'node:crypto';
import { APP_ORIGIN } from './webAppServer.js';

export interface EmailInput {
  email: string; siteUrl: string | null; tier: string;
  /** Account holder's first name, when known (used in the failed-payment subject). */
  firstName?: string | null;
  /** Stripe-hosted page where this customer fixes the payment (hosted invoice). Falls back to sign-in. */
  updateUrl?: string | null;
  /** 0 = the first notice; 1+ = a follow-up reminder. */
  reminder?: number;
  /**
   * The overlap email only: the caller (the sweep) decided the "cancel the app subscription" wording is safe (OVERLAP_EMAIL_BY_HOLDER and STRIPE_REFUND_ALERTS on, no
   * Apple address, and the shop does not run on the Apple link or GATE_ANY_SOURCE is on). Absent or false: today's email, exactly.
   */
  overlapByHolder?: boolean;
  /** The account's OWN sign-in email (never the Stripe customer's). Unknown: the new wording leaves out the address. */
  accountEmail?: string | null;
}
export interface Mail {
  subject: string; html: string; text: string;
  /** Optional Reply-To address (a real, monitored mailbox). */ replyTo?: string;
  /** Optional sender override (full "Name <addr>"). Absent: WEB_APP_EMAIL_FROM or the default. */ from?: string;
  /** Optional extra mail headers (List-Unsubscribe etc.). Only sent to Resend when present. */ headers?: Record<string, string>;
  /** Optional Resend tags. Only sent to Resend when present. */ tags?: { name: string; value: string }[];
}

// Same names as the paywall and the app's Plan screen (aibarber-ios src/lib/plan.ts planLabel): Website / Bookings / Store.
export const TIER_NAME: Record<string, string> = { website: 'Website', bookings: 'Bookings', store: 'Store' };
/** What the plan includes, in a few words. */
const WHAT: Record<string, string> = { website: 'website hosting', bookings: 'website hosting + bookings', store: 'website hosting + bookings + store' };
/** Plan names used in subjects, kept short. */
const PLAN: Record<string, string> = { website: 'barber site hosting', bookings: 'barber booking + site plan', store: 'barber store + booking + site plan' };
export const firstOf = (n?: string | null) => (n || '').trim().split(/\s+/)[0];
/** "Jack, your barber site hosting payment failed" (name dropped when unknown). */
const personal = (n: string | null | undefined, rest: (plan: string) => string, tier: string) => {
  const f = firstOf(n); const t = rest(PLAN[tier] ?? 'barber site hosting');
  return f ? `${f}, ${t}` : t.charAt(0).toUpperCase() + t.slice(1);
};
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
export const signInLink = (origin: string) => `${origin}/app/sign-in`;
export const resetLink = (origin: string) => `${origin}/app/forgot-password`;

const AMBER = '#f4a100';
const INK = '#0d0d0d';

export interface Layout {
  subject?: string;
  preheader: string;
  headline: string;
  lead: string;
  /** Plain "label: value" lines (also used for the text version). */
  facts: Array<[string, string, string?]>; // [label, text value, html value]
  /** Absent: no button (the new overlap wording has none). Every other email passes one, so their output is unchanged. */
  cta?: { label: string; href: string };
  note?: string;
  origin: string;
}

export function render(l: Layout): Mail {
  const factRows = l.facts
    .map(([k, v, h]) => `<tr><td style="padding:10px 0;border-top:1px solid #2a2a2a;color:#8b919e;font-size:13px;width:64px;vertical-align:top">${esc(k)}</td><td style="padding:10px 0;border-top:1px solid #2a2a2a;color:#f4f5f8;font-size:15px;font-weight:600;white-space:nowrap">${h ?? esc(v)}</td></tr>`)
    .join('');
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f1ec">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(l.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ec;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:${INK};border-radius:18px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif">
<tr><td style="padding:26px 28px 0 28px"><span style="font-size:13px;letter-spacing:3px;font-weight:700;color:#fff">PRIME<span style="color:${AMBER}">BARBER</span></span></td></tr>
<tr><td style="padding:22px 28px 0 28px"><div style="font-size:24px;line-height:30px;font-weight:700;color:#fff">${esc(l.headline)}</div><div style="margin-top:10px;font-size:15px;line-height:22px;color:#c9ccd4">${l.lead}</div></td></tr>
<tr><td style="padding:20px 28px 0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid #2a2a2a">${factRows}</table></td></tr>
${l.cta ? `<tr><td style="padding:26px 28px 6px 28px"><a href="${l.cta.href}" style="display:block;text-align:center;background:${AMBER};color:#15130c;text-decoration:none;padding:15px 20px;border-radius:12px;font-size:15px;font-weight:700">${esc(l.cta.label)}</a></td></tr>` : `<tr><td style="padding:14px 28px 0 28px"></td></tr>`}
${l.note ? `<tr><td style="padding:14px 28px 0 28px;font-size:13px;line-height:19px;color:#8b919e">${l.note}</td></tr>` : ''}
<tr><td style="padding:22px 28px 26px 28px;font-size:12px;line-height:18px;color:#6b7280">Forgot your password? <a href="${resetLink(l.origin)}" style="color:#c9ccd4">Reset it</a>. We never email passwords.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    l.headline, '', l.lead.replace(/<[^>]+>/g, ''), '',
    ...l.facts.map(([k, v]) => `${k}: ${v}`), '',
    ...(l.cta ? [`${l.cta.label}: ${l.cta.href}`] : []),
    ...(l.note ? ['', l.note.replace(/<br\s*\/?>\s*<br\s*\/?>/g, '\n\n').replace(/<[^>]+>/g, '')] : []),
    '', `Forgot your password? ${resetLink(l.origin)}`, 'We never email passwords.',
  ].join('\n');
  return { subject: l.subject ?? l.headline, html, text };
}

function facts(i: EmailInput): Layout['facts'] {
  const f: Layout['facts'] = [];
  if (i.siteUrl) f.push(['Site', i.siteUrl, `<a href="${esc(i.siteUrl)}" style="color:${AMBER};text-decoration:none">${esc(i.siteUrl.replace(/^https?:\/\//, ''))}</a>`]);
  f.push(['Plan', TIER_NAME[i.tier] ?? i.tier]);
  f.push(['Account', i.email]);
  return f;
}

export function welcomeEmail(i: EmailInput, origin = APP_ORIGIN()): Mail {
  const plan = TIER_NAME[i.tier] ?? 'Prime Barber';
  const first = firstOf(i.firstName);
  return render({
    // Short and the same for every plan so a phone preview never cuts it off; the plan is named in the body.
    subject: `${first ? `Welcome ${first}! ` : 'Welcome! '}Barber plan active`,
    preheader: `Your plan: ${plan}.`,
    headline: "You're signed up",
    lead: `Your plan is active: <b style="color:#fff">${esc(plan)}</b>. Sign in to edit your site and manage your plan.`,
    facts: facts(i),
    cta: { label: 'Sign in', href: signInLink(origin) },
    origin,
  });
}

/**
 * PLAN_EMAIL_PATHS (=== '1', default off): the plan emails name the screen that exists, "open Settings, then Manage subscription" (the web
 * Settings row that opens the billing portal), instead of "Billing" / "Manage plan", which exist nowhere. Off: every email unchanged. Read per call.
 */
export const planEmailPathsOn = (): boolean => process.env.PLAN_EMAIL_PATHS === '1';

/**
 * The Settings row that opens the card plan, for the PLAN_EMAIL_PATHS wording. "Manage subscription" opens the billing portal for every
 * card payer EXCEPT a view-only Apple account (WEB_APPLE_VIEW_ONLY=1, kind 'apple': it holds an Apple address and may also pay a card plan).
 * There "Manage subscription" only says the plan is billed through the App Store, and the card plan is behind a separate "Manage card plan"
 * row. These emails go out without reading the account's kind, so with WEB_APPLE_VIEW_ONLY=1 they name both rows. Read per call.
 */
export const manageCardPlanRow = (): string =>
  process.env.WEB_APPLE_VIEW_ONLY === '1' ? 'Manage card plan (or Manage subscription if you do not see it)' : 'Manage subscription';

/** Reply-To for customer and owner mail: WEB_APP_REPLY_TO when set, else support@davoxa.com. Read per call so tests and env changes apply. */
export const replyToAddress = (): string => process.env.WEB_APP_REPLY_TO?.trim() || 'support@davoxa.com';

/**
 * Plain, light failed-payment mail: white page, dark text, ONE action link (the update-payment button), a text part
 * that mirrors the HTML, no hidden preheader, no sign-in or reset links, a one-line reason for the email.
 */
export function failedPaymentEmail(i: EmailInput, origin = APP_ORIGIN()): Mail {
  // Gmail filed the "payment didn't go through / Update payment method" version (link to invoice.stripe.com) as spam
  // while the welcome mail reached the inbox. So: no alarm words, and the one link goes to our own sign-in page, never
  // to Stripe (the customer opens Settings, then Manage subscription). i.updateUrl is accepted but deliberately not used.
  const reminder = (i.reminder ?? 0) > 0;
  const href = signInLink(origin);
  const first = firstOf(i.firstName);
  const subject = first ? `${first}, about your Prime Barber plan` : 'About your Prime Barber plan';
  const headline = reminder ? 'Your renewal still needs attention' : 'Your renewal needs attention';
  const planName = PLAN[i.tier] ?? 'barber site hosting';
  // PLAN_EMAIL_PATHS off: "open Billing", today's words (no such screen exists anywhere).
  const path = planEmailPathsOn() ? `sign in, open Settings, then ${manageCardPlanRow()}` : 'sign in and open Billing';
  const lead = `The renewal for your ${planName} didn't complete. To keep your site online, ${path} to check your details.`;
  const rows: Array<[string, string]> = [];
  if (i.siteUrl) rows.push(['Site', i.siteUrl.replace(/^https?:\/\//, '')]);
  rows.push(['Plan', TIER_NAME[i.tier] ?? i.tier]);
  const footer = 'You are getting this because you have a Prime Barber plan. Questions? Reply to this email.';
  const factRows = rows.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#555;font-size:14px;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;color:#111;font-size:14px">${esc(v)}</td></tr>`).join('');
  const html = `<!doctype html><html><body style="margin:0;padding:16px;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#111">
<p style="margin:0 0 12px;font-size:16px;font-weight:600">${esc(headline)}</p>
<p style="margin:0 0 12px;font-size:15px;line-height:22px">${esc(lead)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${factRows}</table>
<p style="margin:0 0 16px;font-size:15px"><a href="${esc(href)}" style="color:#0b57d0">Sign in to Prime Barber</a></p>
<p style="margin:0;font-size:12px;line-height:18px;color:#666">${esc(footer)}</p>
</body></html>`;
  const text = [headline, '', lead, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', `Sign in to Prime Barber: ${href}`, '', footer].join('\n');
  return { subject, html, text, replyTo: replyToAddress() };
}

/** TAKEDOWN_EMAIL (=== '1', default off): the "your website is offline" letters (lib/webApp/takedownMail.ts, lib/ios/emailFlows.ts onIosTakedown). Read per call. */
export const takedownEmailOn = (env: Record<string, string | undefined> = process.env): boolean => env.TAKEDOWN_EMAIL === '1';

/**
 * TAKEDOWN_EMAIL (lib/webApp/takedownMail.ts): the lapse sweep took the site offline because the plan was not paid. Same plain, light
 * layout as failedPaymentEmail: ONE link (our sign-in page), the site address as text, the same footer and Reply-To.
 * PROPOSED wording, not yet approved by the owner: the switch stays off until it is.
 */
export function webOfflineEmail(i: {
  firstName?: string | null; siteUrl?: string | null; /** Stripe left the plan 'unpaid' (not cancelled): a new checkout is refused, so the way back is the open invoice. */ unpaid?: boolean;
  /** Ended plan only: checkout would refuse this account (an App Store plan, or no account to check), so "choose a plan" would be wrong. */ helpOnly?: boolean;
}, origin = APP_ORIGIN()): Mail {
  const href = signInLink(origin);
  const first = firstOf(i.firstName);
  const subject = first ? `${first}, your website is offline` : 'Your website is offline';
  const headline = 'Your website is offline';
  // 'unpaid': the subscription still exists and checkout answers already_subscribed, so "choose a plan" would be wrong: the real path (H6).
  // Plain "Manage subscription" (not manageCardPlanRow): the taken-down web site keeps its published_at, so its account holds a web address
  // and is never kind 'apple' (lib/account/kind.ts readKind), and never view-only.
  // helpOnly: checkout answers 409 for an account with an App Store plan (api/web-app/checkout.ts), so the letter names no path and asks for a reply.
  const lead = i.unpaid
    ? "We couldn't renew your Prime Barber plan, so your website is offline. Your website is saved. To bring it back, sign in, open Settings, then Manage subscription to check your details."
    : i.helpOnly
      ? "We couldn't renew your Prime Barber plan, so it has ended and your website is offline. Your website is saved. To bring it back, reply to this email and we will help."
      : "We couldn't renew your Prime Barber plan, so it has ended and your website is offline. Your website is saved. To bring it back, sign in and choose a plan.";
  const rows: Array<[string, string]> = i.siteUrl ? [['Site', i.siteUrl.replace(/^https?:\/\//, '')]] : [];
  const footer = 'You are getting this because you have a Prime Barber plan. Questions? Reply to this email.';
  const factRows = rows.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#555;font-size:14px;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;color:#111;font-size:14px">${esc(v)}</td></tr>`).join('');
  const html = `<!doctype html><html><body style="margin:0;padding:16px;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#111">
<p style="margin:0 0 12px;font-size:16px;font-weight:600">${esc(headline)}</p>
<p style="margin:0 0 12px;font-size:15px;line-height:22px">${esc(lead)}</p>
${factRows ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${factRows}</table>\n` : ''}<p style="margin:0 0 16px;font-size:15px"><a href="${esc(href)}" style="color:#0b57d0">Sign in to Prime Barber</a></p>
<p style="margin:0;font-size:12px;line-height:18px;color:#666">${esc(footer)}</p>
</body></html>`;
  const text = [headline, '', lead, '', ...(rows.length ? [...rows.map(([k, v]) => `${k}: ${v}`), ''] : []), `Sign in to Prime Barber: ${href}`, '', footer].join('\n');
  return { subject, html, text, replyTo: replyToAddress(), tags: [{ name: 'kind', value: 'web_offline' }] };
}

export interface NudgeInput {
  email: string;
  firstName?: string | null;
  /** Shop name from the draft; omitted phrasing when blank. */
  shopName?: string | null;
  /** Signed one-tap sign-in link (on the app origin). The only link in the mail. */
  continueUrl: string;
  /** true = the account never saved a draft: the wording says "get started" instead of "pick up where you left off". */
  noDraft?: boolean;
}

/** "Ibrahim from Prime Barber <addr>": the address comes from WEB_APP_NUDGE_FROM, else WEB_APP_EMAIL_FROM, else support@davoxa.com. */
export function nudgeFrom(): string {
  const raw = process.env.WEB_APP_NUDGE_FROM?.trim() || process.env.WEB_APP_EMAIL_FROM?.trim() || 'support@davoxa.com';
  const addr = raw.match(/<([^>]+)>/)?.[1] ?? raw;
  return `Ibrahim from Prime Barber <${addr}>`;
}

/** The grey P.S. opt-out line every personal reminder ends with (reply "stop"; no unsubscribe link or header). */
export const NUDGE_OPT_OUT = 'P.S. If you\'d rather not hear from me about this, just reply "stop" and I won\'t email you about it again.';

/** Body of a personal reminder letter: paragraphs, optional ONE link, closing lines, signature, grey opt-out. HTML and text mirror each other. */
export function renderNudgeLetter(l: { paragraphs: string[]; link?: { label: string; href: string }; closing: string[] }): { html: string; text: string } {
  const p = (t: string) => `<p>${esc(t)}</p>`;
  const grey = (t: string) => `<p style="color:#777777;font-size:13px">${esc(t)}</p>`;
  const html = [
    '<!doctype html><html><body>',
    ...l.paragraphs.map(p),
    ...(l.link ? [`<p><a href="${esc(l.link.href)}">${esc(l.link.label)}</a></p>`] : []),
    ...l.closing.map(p),
    '<p>Ibrahim<br>Prime Barber</p>',
    grey(NUDGE_OPT_OUT),
    '</body></html>',
  ].join('\n');
  const text = [
    ...l.paragraphs.flatMap((x) => [x, '']),
    ...(l.link ? [`${l.link.label}: ${l.link.href}`, ''] : []),
    ...l.closing.flatMap((x) => [x, '']),
    'Ibrahim', 'Prime Barber', '',
    NUDGE_OPT_OUT,
  ].join('\n');
  return { html, text };
}

/**
 * Unpaid sign-up reminder, step 1 (1 h), 2 (24 h) or 3 (72 h). A plain personal letter, built to reach the Primary tab:
 * no logo, header, button or table, ONE plain text link, no footer, no List-Unsubscribe headers and no unsubscribe link (the opt-out
 * is a grey P.S. line: reply "stop"), no prices, no images or tracking. The text part mirrors the HTML.
 */
export function signupNudgeEmail(step: 1 | 2 | 3, i: NudgeInput): Mail {
  const first = firstOf(i.firstName);
  const shop = (i.shopName || '').replace(/\s+/g, ' ').trim();
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const hi = first ? `Hi ${first},` : 'Hi there,';
  const site = shop ? `your ${shop} website` : 'your website';
  let subject: string; let paragraphs: string[]; let closing: string[];
  if (i.noDraft) {
    // Signed up but never started a draft: nothing to "pick up", so invite them to begin.
    if (step === 1) {
      subject = 'Your Prime Barber website';
      paragraphs = [hi, 'I saw you signed up earlier today. Your website takes about a minute to set up, and you can start whenever you like.',
        "Here's the link to get going:"];
      closing = ['If anything got in the way, just reply and let me know.'];
    } else if (step === 2) {
      subject = 'Did you get stuck setting up your website?';
      paragraphs = [hi, 'Just checking in. Your website is still waiting, and it only takes a minute to start.', "Here's the link to jump in:"];
      closing = ["If something wasn't clear, reply and tell me. I read every email."];
    } else {
      subject = 'Still want your website?';
      paragraphs = [hi, 'This is the last reminder from me. Your account is ready, and your website takes about a minute to set up.',
        'Tap the link below to sign back in and start it.'];
      closing = ["If you decided it's not for you, no problem. You won't get any more emails about it."];
    }
  } else if (step === 1) {
    subject = shop ? `Your ${shop} website` : 'Your website';
    paragraphs = [hi, `I saw you started a website${shop ? ` for ${shop}` : ''} earlier today. It's still there whenever you want to finish it.`,
      "Here's the link to pick up where you left off:"];
    closing = ['If anything got in the way, just reply and let me know.'];
  } else if (step === 2) {
    subject = shop ? `Did you get stuck on ${shop}?` : 'Did you get stuck on your website?';
    paragraphs = [hi, `Just checking in. ${cap(site)} is still right where you left it, and it only takes a minute to finish.`,
      "Here's the link to jump back in:"];
    closing = ['If something wasn\'t clear, reply and tell me. I read every email.'];
  } else {
    subject = `Still want ${site}?`;
    paragraphs = [hi, `This is the last reminder from me. ${cap(site)} is still saved and ready to finish whenever you want.`,
      'Tap the link below to sign back in and open it.'];
    closing = ["If you decided it's not for you, no problem. You won't get any more emails about it."];
  }
  const linkLabel = i.noDraft ? 'Start my website' : 'Finish my website';
  const { html, text } = renderNudgeLetter({ paragraphs, link: { label: linkLabel, href: i.continueUrl }, closing });
  return {
    subject, html, text, replyTo: replyToAddress(), from: nudgeFrom(),
    tags: [{ name: 'kind', value: 'signup_nudge' }, { name: 'step', value: String(step) }],
  };
}

export async function sendMail(to: string, mail: Mail, fetchImpl: typeof fetch = fetch, idempotencyKey: string = randomUUID()): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY missing');
  const init = {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ from: mail.from || process.env.WEB_APP_EMAIL_FROM || 'Prime Barber <support@davoxa.com>', to: [to], subject: mail.subject, html: mail.html, text: mail.text, ...(mail.replyTo ? { reply_to: mail.replyTo } : {}), ...(mail.headers && Object.keys(mail.headers).length ? { headers: mail.headers } : {}), ...(mail.tags && mail.tags.length ? { tags: mail.tags } : {}) }),
  };
  // Resend allows ~2 requests/s per key and an order fires several mails at once: retry a 429/5xx once.
  let r = await fetchImpl('https://api.resend.com/emails', init);
  if (r.status === 429 || r.status >= 500) {
    await new Promise((res) => setTimeout(res, 1100));
    r = await fetchImpl('https://api.resend.com/emails', init);
  }
  if (!r.ok) {
    // Keep Resend's error name and message (callers must not log either unredacted) so callers can tell an Idempotency-Key conflict from an outage.
    const j: any = await r.json().catch(() => null);
    const name = j?.name;
    throw Object.assign(new Error(`resend ${r.status}`), { status: r.status, resendName: typeof name === 'string' ? name : undefined, resendMessage: typeof j?.message === 'string' ? j.message.slice(0, 200) : undefined });
  }
  // A 2xx without a message id is not an accepted email: never report it as sent.
  const body: any = await r.json().catch(() => null);
  if (!body || typeof body.id !== 'string' || !body.id) throw new Error('resend accepted without a message id');
  return body.id;
}

/** Customer was charged twice and the second charge was refunded (only sent when WEB_APP_DUP_REFUND=1 acted). */
export function duplicateRefundEmail(i: EmailInput, origin = APP_ORIGIN()): Mail {
  const plan = TIER_NAME[i.tier] ?? 'Prime Barber';
  return render({
    subject: 'We refunded a duplicate Prime Barber charge',
    preheader: 'You were charged twice. We refunded the second charge.',
    headline: 'We refunded a duplicate charge',
    lead: `You were charged twice for Prime Barber, so we cancelled the second subscription and refunded it. Your plan stays active: <b style="color:#fff">${esc(plan)}</b>.`,
    facts: facts(i),
    cta: { label: 'Sign in', href: signInLink(origin) },
    note: planEmailPathsOn() ? `To change your plan, sign in, open Settings, then ${manageCardPlanRow()}.` : 'To change your plan, sign in and open Settings, then Manage plan.',
    origin,
  });
}

/** A web subscriber who also bought through the App Store now pays twice. We only tell them; we never cancel for them. */
export function iosOverlapEmail(i: EmailInput, origin = APP_ORIGIN()): Mail {
  // overlapByHolder (the sweep sets it only with OVERLAP_EMAIL_BY_HOLDER=1 and STRIPE_REFUND_ALERTS=1, an account with no Apple address, and a shop that does NOT
  // run on its Apple link unless GATE_ANY_SOURCE=1): the web account is told which account its plan is on, how to sign in with it (password, or the emailed
  // sign-in code the app offers), and how to cancel the Apple subscription so it is not charged twice. No button (nothing here suggests cancelling the web plan).
  // Anything else is today's email below, byte for byte.
  if (i.overlapByHolder) {
    const e = (i.accountEmail ?? '').trim();
    return render({
      subject: 'You now pay for Prime Barber twice',
      preheader: `${e ? `Your plan is on ${e}. ` : ''}Cancel the new App Store subscription so you are not charged twice.`,
      headline: 'You now pay for Prime Barber twice',
      lead: esc(`You have a Prime Barber plan on the web${e ? `, on the account ${e}` : ''}, and you also bought one in the iPhone app. The app subscription adds nothing, so you are paying twice.`),
      facts: [...(i.siteUrl ? facts(i).slice(0, 1) : []), ['Plan', TIER_NAME[i.tier] ?? i.tier], ...(e ? [['Account', e] as [string, string]] : [])],
      // HTML joins the two notes with <br><br>; the text part gets a real blank line (render() strips tags for the text part, which would run them together).
      note: [
        'So that you are not charged twice, cancel the app subscription on your iPhone: Settings, your name, Subscriptions. To ask for your money back, go to reportaproblem.apple.com.',
        `To use the app with the plan you already have, open the app and sign in${e ? ` with ${e}` : ''}. If you do not remember your password, tap Email me a sign-in code and we will email you a code.`,
      ].map(esc).join('<br><br>'),
      origin,
    });
  }
  const site = i.siteUrl ? i.siteUrl.replace(/^https?:\/\//, '') : null;
  return render({
    subject: 'You now pay for Prime Barber twice',
    preheader: 'You have an App Store plan and a web plan. Cancel the web plan to stop paying twice.',
    headline: 'You now pay for Prime Barber twice',
    lead: `You have a Prime Barber plan through the App Store and one on the web. Your shop now runs on your App Store plan, so the web plan no longer adds anything. To stop paying twice, cancel your web plan: sign in, open Settings, then ${planEmailPathsOn() ? manageCardPlanRow() : 'Manage plan'}.`,
    facts: facts(i),
    cta: { label: 'Manage web plan', href: signInLink(origin) },
    note: site ? `Note: your web site address ${esc(site)} goes offline when the web plan ends.` : undefined,
    origin,
  });
}

/** OVERLAP_EMAIL_V2: which of the two double-payment letters (lib/webApp/lapse.ts sweepIosOverlap decides; nothing else sends them). */
export type OverlapV2Letter = 'apple-holder' | 'web-holder';

/**
 * OVERLAP_EMAIL_V2 (plan 2026-12-01 A2): the approved words, exactly, as a plain letter that reaches the Primary tab: no logo, button, table,
 * link, footer or unsubscribe header; From "Ibrahim from Prime Barber"; the text part says the same as the HTML. Only the greeting falls back
 * to "Hi there," when the first name is unknown (as the other plain letters do).
 *  - 'apple-holder': the website runs on the App Store subscription and a card plan is also paid: cancel the card plan on the web.
 *  - 'web-holder': the website runs on the web plan and the shop is tied to an App Store subscription: cancel that on the iPhone.
 *    The subject is the one the existing "cancel the app subscription" letter uses.
 */
export function overlapV2Email(letter: OverlapV2Letter, i: { firstName?: string | null }): Mail {
  const hi = `Hi ${firstOf(i.firstName) || 'there'},`;
  const [subject, paragraphs]: [string, string[]] = letter === 'apple-holder'
    ? ['You are paying for Prime Barber twice', [
      `${hi} your website runs on your App Store subscription, and you also have a plan on the web. The web plan adds nothing now.`,
      'To stop paying twice, cancel the web plan: sign in at primebarber.org, open Settings, then Manage card plan. Your website stays live.',
    ]]
    : ['You now pay for Prime Barber twice', [
      `${hi} you have a Prime Barber plan on the web and one through the App Store. Your website runs on your web plan, so the App Store subscription adds nothing.`,
      'To stop paying twice, cancel it on your iPhone: Settings, then your name, then Subscriptions. Keep your web plan, or your website goes offline.',
    ]];
  const all = [...paragraphs, 'Ibrahim from Prime Barber'];
  const html = ['<!doctype html><html><body>', ...all.map((t) => `<p>${esc(t)}</p>`), '</body></html>'].join('\n');
  return { subject, html, text: all.join('\n\n'), replyTo: replyToAddress(), from: nudgeFrom() };
}

/** Plain operator alert. */
export function alertMail(subject: string, lines: string[]): Mail {
  return { subject, text: lines.join('\n'), html: `<pre style="font-family:ui-monospace,Menlo,monospace;font-size:13px;white-space:pre-wrap">${esc(lines.join('\n'))}</pre>` };
}

/**
 * Email the operator at WEB_APP_ALERT_EMAIL (no default address). Unset: log instead and resolve.
 * A mail failure throws, so the caller can choose to retry later.
 */
export async function alertOwner(subject: string, lines: string[]): Promise<void> {
  const to = process.env.WEB_APP_ALERT_EMAIL;
  if (!to) { console.error(`[web-app] ALERT ${subject}\n${lines.join('\n')}`); return; }
  await sendMail(to, alertMail(subject, lines));
}
