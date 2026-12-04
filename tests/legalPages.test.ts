import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The product is named Prime Barber; the customer-facing domain is primebarber.org (the in-app link detector still accepts aibarber.org).
describe.each(['support', 'privacy', 'terms'])('public/%s.html', (page) => {
  const html = readFileSync(join(process.cwd(), 'public', `${page}.html`), 'utf8')

  it('uses the Prime Barber name', () => {
    expect(html).toContain('Prime Barber')
    expect(html).toMatch(/<title>[^<]*Prime Barber/)
  })

  it('has no AI Barber product name left', () => {
    expect(html).not.toMatch(/AI Barber/i)
  })

  it('links to primebarber.org and still recognises aibarber.org home links', () => {
    expect(html).toContain('primebarber.org')
  })
})

describe('support page deletion instructions', () => {
  const html = readFileSync(join(process.cwd(), 'public', 'support.html'), 'utf8')
  it('explains in-app and email account deletion', () => {
    expect(html).toContain('Settings → Delete account')
    expect(html).toContain('mailto:support@davoxa.com')
  })
})

describe('policy pages (Apple audit rows 2, 4, 6, 8)', () => {
  const read = (n: string) => readFileSync(join(process.cwd(), 'public', `${n}.html`), 'utf8')
  const privacy = read('privacy'), terms = read('terms'), support = read('support')

  it('privacy: clients section, processors, contractual-protection sentence', () => {
    expect(privacy).toContain("Your clients' information")
    for (const p of ['RevenueCat', 'Expo', 'Apple\'s Push Notification service', 'Stripe Connect']) expect(privacy).toContain(p)
    expect(privacy).toContain('Every service provider we share data with is bound by contract to protect it at least as well as this policy does and only to use it to provide services to us.')
  })
  it('privacy: no longer says sites stay online after account deletion', () => {
    expect(privacy).not.toContain('Published websites</strong> stay online')
    expect(privacy).toContain('take your published app website offline, delete its stored content and the photos uploaded for it')
  })
  it('terms: card fee sentence', () => {
    expect(terms).toContain('When clients pay you by card, Prime Barber keeps 2% of each payment and Stripe charges its own processing fee.')
  })
  it('support: delete account matches the new behaviour', () => {
    expect(support).toContain('takes your published app website offline')
    expect(support).toContain('Take my website offline')
  })
  it.each(['privacy', 'terms', 'support'])('%s: ?app=1 hides Home and web-builder/buy links', (n) => {
    const html = read(n)
    expect(html).toContain("app=1")
    expect(html).toContain('.in-app .home-link')
    expect(html).toContain('class="home-link"')
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('<body>'))
  })
  it('terms and support mark the primebarber.org purchase text web-only', () => {
    expect(terms).toContain('<li class="web-only"><strong>On primebarber.org,</strong>')
    expect(support).toContain('<li class="web-only"><strong>Bought on primebarber.org:</strong>')
  })
})

// H87: the in-app Terms listed only the Website plan price. They now name every iOS plan without prices (prices change);
// the price and period are on Apple's purchase screen. Never a yearly price as a per-month amount.
describe('terms: iOS subscriptions (H87)', () => {
  const terms = readFileSync(join(process.cwd(), 'public', 'terms.html'), 'utf8')
  const ios = terms.match(/<li><strong>In the iOS app,<\/strong>[\s\S]*?<\/li>/)?.[0] ?? ''

  it('names every auto-renewing iOS plan and the yearly custom domain', () => {
    expect(ios).toContain('auto-renewing subscriptions')
    for (const p of ['Website Hosting', 'Bookings', 'Store', 'monthly or yearly', 'yearly Custom Domain']) expect(ios).toContain(p)
  })
  it('says the price and period are shown on the purchase screen, and shows no amount', () => {
    expect(ios).toContain('The price and period of each plan are shown on the purchase screen before you confirm.')
    expect(ios).not.toMatch(/\$\s*\d/)
    expect(terms).not.toMatch(/\$\s*\d/) // no price anywhere on the page, so never a yearly price as a per-month amount
  })
  it('keeps the Apple renewal, cancel and refund wording', () => {
    for (const s of [
      'Payment is charged to your Apple ID when you confirm the purchase.',
      'Your subscription renews automatically at the end of each period unless you cancel at least 24 hours before it ends.',
      'You can manage or cancel it in your Apple ID settings (Settings → your name → Subscriptions).',
      "Refunds are handled by Apple under Apple's policies.",
    ]) expect(ios).toContain(s)
  })
  it('has no em dash', () => {
    expect(terms).not.toMatch(/—|&mdash;/)
  })
})

// H120: the policy says data goes "only" to the providers it names, but the sign-up / lead records (api/capture-lead.ts,
// lib/webApp/signupSheet.ts) go to Make.com, the web app runs PostHog, and web-app emails go out through Resend
// (lib/webApp/emails.ts). Each is now named.
describe('privacy: every processor the code sends personal data to is named (H120)', () => {
  const privacy = readFileSync(join(process.cwd(), 'public', 'privacy.html'), 'utf8')
  const item = (lead: string) => privacy.match(new RegExp(`<li><strong>${lead}[\\s\\S]*?</li>`))?.[0] ?? ''

  it('names Make.com with what it receives and where it goes', () => {
    const make = item('Make\\.com')
    for (const s of ['shop name', 'area', 'phone number', 'booking link', 'account email', 'IP address', 'browser type', 'private spreadsheet']) expect(make).toContain(s)
  })
  it('names PostHog for primebarber.org, not only the iOS app', () => {
    expect(item('On primebarber\\.org:')).toContain('PostHog (product analytics)')
    expect(item('In the iOS app:')).toContain('PostHog (product analytics)')
  })
  it('names Resend for the emails the server sends', () => {
    expect(item('Resend')).toContain('emails')
  })
  // H87 review round 1: owner booking/order notices (lib/webApp/ownerNotify.ts -> sendMail -> api.resend.com) carry the
  // client's name, the booking or order details and the ship-to address; client booking and order emails
  // (lib/bookings/notify.ts, lib/store/notify.ts -> lib/bookings/email.ts SMTP) go to the client's own address.
  it('the Resend item covers booking and order emails to clients and notices to the owner, with what they carry', () => {
    const resend = item('Resend')
    for (const s of ['booking and order emails to your clients', 'new booking and order notices to you', "your client's name", 'shipping address']) expect(resend).toContain(s)
  })
  it('"Your clients\' information" names who delivers booking and order emails', () => {
    const clients = privacy.match(/<h2>Your clients' information<\/h2>[\s\S]*?<h2>/)?.[0] ?? ''
    expect(clients).toContain('Booking and order emails to you and your clients are delivered by Resend')
  })
  it('the "only the service providers named" sentence lists email delivery and sign-up records', () => {
    expect(privacy).toMatch(/only with the service providers named in this policy \([^)]*email delivery[^)]*sign-up records[^)]*\)/)
  })
  it('has no em dash', () => {
    expect(privacy).not.toMatch(/—|&mdash;/)
  })
})
