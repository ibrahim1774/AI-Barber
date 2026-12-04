// H71 review round 1: the legacy /recover page with RECOVER_SITE_V2 on. lib/recoverPage.ts decides what the page
// does with each answer from /api/recover-site; components/RecoverPage.tsx and App.tsx act on it. With the switch
// off the server sends no refusal code and no signedIn, so the page acts as at b2692669 (pinned below).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../services/checkoutClient', () => ({ authHeaders: async () => ({}) }));

import { readRecoverAnswer, RECOVER_INTRO, SIGN_IN_CODES } from '../lib/recoverPage.js';
import { NOT_PUBLISHED, SIGN_IN_FIRST, SIGN_IN_UNAVAILABLE, WRONG_EMAIL } from '../lib/recoverSiteV2.js';
import { RecoverPage } from '../components/RecoverPage';

const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const instance = { id: 'fresh-cuts', deployedUrl: 'https://fresh-cuts.vercel.app', deploymentStatus: 'deployed' };

describe('readRecoverAnswer: refusals', () => {
  it('the two V2 refusals a sign-in can fix open sign-in, with the server text', () => {
    expect(SIGN_IN_CODES).toEqual([SIGN_IN_FIRST.body.code, WRONG_EMAIL.body.code]);
    expect(readRecoverAnswer(false, 401, SIGN_IN_FIRST.body, 'jo@example.com')).toEqual({ kind: 'sign-in', error: SIGN_IN_FIRST.body.error });
    expect(readRecoverAnswer(false, 403, WRONG_EMAIL.body, 'jo@example.com')).toEqual({ kind: 'sign-in', error: WRONG_EMAIL.body.error });
  });

  it('not-published, an auth outage, a 404 and a body with no text are plain errors (no sign-in)', () => {
    expect(readRecoverAnswer(false, 409, NOT_PUBLISHED.body, 'jo@example.com')).toEqual({ kind: 'error', error: NOT_PUBLISHED.body.error });
    expect(readRecoverAnswer(false, 503, SIGN_IN_UNAVAILABLE.body, null)).toEqual({ kind: 'error', error: SIGN_IN_UNAVAILABLE.body.error });
    expect(readRecoverAnswer(false, 404, { ok: false, error: 'No paid Stripe sessions found for that email' }, null))
      .toEqual({ kind: 'error', error: 'No paid Stripe sessions found for that email' });
    expect(readRecoverAnswer(false, 500, {}, null)).toEqual({ kind: 'error', error: 'Recovery failed (HTTP 500)' });
    expect(readRecoverAnswer(true, 200, { ok: false, code: 'sign-in-required' }, null)).toEqual({ kind: 'sign-in', error: 'Recovery failed (HTTP 200)' });
  });
});

describe('readRecoverAnswer: found sites', () => {
  it('switch-off email answer, live site: found, for the sign-up path (toAccount false)', () => {
    const data = { ok: true, siteId: 'fresh-cuts', deployedUrl: instance.deployedUrl, customerEmail: 'jo@example.com', shopName: 'Fresh Cuts', siteInstance: instance, needsDeploy: false, sessionId: null, plan: 'monthly', pendingSite: null };
    expect(readRecoverAnswer(true, 200, data, 'typed@example.com')).toEqual({
      kind: 'found', shop: 'Fresh Cuts', url: instance.deployedUrl, siteInstance: instance, customerEmail: 'jo@example.com', toAccount: false,
    });
  });

  it('V2 email answer (signedIn): found, added to the signed-in account (toAccount true)', () => {
    const data = { ok: true, deployedUrl: instance.deployedUrl, customerEmail: 'jo@example.com', shopName: 'Fresh Cuts', siteInstance: instance, needsDeploy: false, signedIn: true };
    expect(readRecoverAnswer(true, 200, data, 'jo@example.com')).toMatchObject({ kind: 'found', toAccount: true });
    expect(readRecoverAnswer(true, 200, { ...data, signedIn: 'yes' }, null)).toMatchObject({ toAccount: false });
  });

  it('the email falls back to the typed one, and the shop name to "Your site"', () => {
    expect(readRecoverAnswer(true, 200, { ok: true, siteInstance: instance }, 'typed@example.com'))
      .toEqual({ kind: 'found', shop: 'Your site', url: null, siteInstance: instance, customerEmail: 'typed@example.com', toAccount: false });
    expect(readRecoverAnswer(true, 200, { ok: true, siteInstance: instance }, null)).toMatchObject({ customerEmail: null });
  });

  it('paid, never built, with session id and copy (switch off, or a receipt id lookup): the replay', () => {
    const pendingSite = { siteData: { shopName: 'Fresh Cuts' } };
    expect(readRecoverAnswer(true, 200, { ok: true, needsDeploy: true, pendingSite, sessionId: 'cs_test_1', plan: 'monthly', shopName: 'Fresh Cuts' }, null))
      .toEqual({ kind: 'replay', shop: 'Fresh Cuts', pendingSite, sessionId: 'cs_test_1', plan: 'monthly' });
    const awaiting = { siteData: { shopName: 'Sample Shop', awaitingDetails: true } };
    expect(readRecoverAnswer(true, 200, { ok: true, needsDeploy: true, pendingSite: awaiting, sessionId: 'cs_test_1', shopName: 'Sample Shop' }, null))
      .toMatchObject({ kind: 'replay', shop: 'Your site', plan: null });
  });
});

describe('the /recover page', () => {
  it('the intro is true with the switch on and off: no promise to link the site to a new account', () => {
    expect(RECOVER_INTRO).toBe('If your card was charged but you saw "Publishing Failed," your site is still live. Enter the email you used at checkout to find your site.');
    expect(RECOVER_INTRO).not.toMatch(/—/);
    const html = renderToStaticMarkup(createElement(RecoverPage, { onRecovered: () => {} }));
    expect(html).toContain('Enter the email you used at checkout to find your site.');
    expect(html).not.toContain('link it to a new account');
  });

  it('the V2 refusal texts and the not-published text: plain, no em dash, no invitation to create an account', () => {
    for (const r of [SIGN_IN_FIRST, WRONG_EMAIL, NOT_PUBLISHED, SIGN_IN_UNAVAILABLE]) expect(r.body.error).not.toMatch(/—/);
    expect(SIGN_IN_FIRST.body.error).not.toMatch(/create an account/i);
    expect(NOT_PUBLISHED.body.error).toContain('support@davoxa.com');
  });

  it('RecoverPage acts on the answer: sign-in opens App.tsx sign-in, toAccount is handed on, a retry looks again', () => {
    const page = src('components/RecoverPage.tsx');
    expect(page).toContain('const answer = readRecoverAnswer(resp.ok, resp.status, data, payload.email || null);');
    expect(page).toContain("if (answer.kind === 'sign-in') onSignInNeeded?.(payload.email || null);");
    expect(page).toContain('onRecovered(answer.siteInstance as SiteInstance, answer.customerEmail, answer.toAccount);');
    expect(page).toMatch(/useEffect\(\(\) => \{\s*if \(retrySignal > 0\) void lookUp\(\);/);
    expect(page).toContain("{foundToAccount ? 'Adding it to your account…' : 'Opening sign-up to finish linking…'}");
  });

  it('App.tsx: the /recover route opens sign-in on a refusal, retries after it, and adds a signedIn site to the account', () => {
    const app = src('App.tsx');
    expect(app).toContain('<RecoverPage onRecovered={handleRecoveredSite} onSignInNeeded={handleRecoverSignInNeeded} retrySignal={recoverRetry} />');
    expect(app).toContain('onSuccess={recoverSignIn ? handleRecoverSignedIn : handleAuthSuccess}');
    const signIn = app.slice(app.indexOf('const handleRecoverSignInNeeded'), app.indexOf('const handleRecoverSignedIn'));
    expect(signIn).toContain("setAuthModalMode('signin');");
    expect(signIn).toContain('setRecoverSignIn(true);');
    const signedIn = app.slice(app.indexOf('const handleRecoverSignedIn'), app.indexOf('const handleRecoverSignedIn') + 200);
    expect(signedIn).toContain('setRecoverRetry(n => n + 1);');
    const recovered = app.slice(app.indexOf('const handleRecoveredSite'), app.indexOf('const attachRecoveredToAccount'));
    expect(recovered).toContain('if (toAccount && (await attachRecoveredToAccount(site))) return;');
    const attach = app.slice(app.indexOf('const attachRecoveredToAccount'), app.indexOf('const [recoverSignIn'));
    expect(attach).toContain('const siteToAttach = { ...site, id: ensureUuid(site.id) };');
    expect(attach).toContain('await upsertSiteToSupabase(siteToAttach, authedUser.id);');
    expect(attach).toContain("window.location.assign('/');");
  });

  // Round 2 review: two branches the pins above did not hold (App.tsx cannot be rendered here: no DOM in vitest).
  const between = (text: string, from: string, to: string) => {
    const start = text.indexOf(from);
    const end = text.indexOf(to, start + 1);
    expect(start, from).toBeGreaterThanOrEqual(0);
    expect(end, to).toBeGreaterThan(start);
    return text.slice(start, end);
  };

  it('App.tsx attach: nobody signed in returns false (the sign-up fallback runs), before any upsert or redirect', () => {
    const attach = between(src('App.tsx'), 'const attachRecoveredToAccount', 'const [recoverSignIn');
    const noUser = attach.indexOf('if (!authedUser) return false;');
    expect(noUser).toBeGreaterThan(attach.indexOf('const { data } = await supabase.auth.getUser();'));
    expect(noUser).toBeLessThan(attach.indexOf('upsertSiteToSupabase('));
    expect(noUser).toBeLessThan(attach.indexOf("window.location.assign('/');"));
    expect(attach.match(/return (true|false);/g)).toEqual(['return false;', 'return true;']);
  });

  it('App.tsx /recover modal: closing it clears the sign-in intent, so a later sign-up there attaches the found site', () => {
    const route = between(src('App.tsx'), 'if (isRecoverPath())', 'if (isClientEditPath())');
    expect(route).toContain('onClose={() => { setShowAuthModal(false); setRecoveryEmail(undefined); setRecoverSignIn(false); }}');
    expect(route).toContain('onSuccess={recoverSignIn ? handleRecoverSignedIn : handleAuthSuccess}');
  });
});
