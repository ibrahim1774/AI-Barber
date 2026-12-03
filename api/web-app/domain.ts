// POST { action, siteId, ... } + Authorization: Bearer <the site owner's Supabase token>: the web app's
// custom-domain endpoint (primebarber.org). Everything the web client needs from one place, with the
// web app's CORS (the staging host included), so the app never calls the legacy first-party endpoints.
//   card      → { oneClick, card: { brand, last4, expMonth, expYear } | null }: the card a one-click buy would charge
//   buy       → one-click purchase on the plan's saved card (lib/webApp/domainOneClick.ts); 402 { fallback: true } → use checkout
//   checkout  → { url } of the hosted Stripe Checkout (the fallback), returning to /app/domain?domain_payment=...
//   purchase  → { sessionId } after that Checkout: claim the domain slot (idempotent)
//   status    → the domain's state with the DNS/TLS probe
//   portal    → a Stripe customer-portal URL to cancel the domain (works until the paid year ends)
// Off (404) unless WEB_APP_CHECKOUT=1. Owner of a web site only (authorizeSiteOwner); iOS sites buy in the app.
// One-click is switched by WEB_DOMAIN_ONECLICK (default on) and falls back to Checkout by itself.
import { STRIPE_API_VERSION } from '../../lib/stripeVersion.js';
import { authorizeSiteOwner, liveDeployAuthDeps } from '../../lib/deployAuth.js';
import { createDomainCheckout, purchaseDomain, webDomainPanelStatus, webDomainPortal, webDomainRenewal } from '../../lib/webDomains.js';
import { oneClickCard, oneClickDomainPurchase } from '../../lib/webApp/domainOneClick.js';
import { liveOneClickDeps, livePanelDeps, webPlanOf } from '../../lib/webApp/domainOneClickLive.js';
import { liveWebDomainDeps } from '../../lib/ios/domainLive.js';
import { liveVercelDomains, registrantContact } from '../../lib/ios/vercelDomains.js';
import { supabaseDomains } from '../../lib/ios/domainsRepo.js';
import { serviceClient } from '../../lib/bookings/repo.js';
import { APP_ORIGIN, callerFrom, webAppCheckoutOn, webAppCors, authOutage, isAuthUnavailable } from '../../lib/webApp/webAppServer.js';
import { isFree } from '../../lib/webApp/priceGroup.js';

export const config = { maxDuration: 300 };

export default async function handler(req: any, res: any) {
  if (webAppCors(req, res)) return;
  if (!webAppCheckoutOn()) return res.status(404).json({ error: 'not_found' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  res.setHeader('Cache-Control', 'no-store');
  let buyStarted = false; // H58: set just before the one-click buy runs; an outage before it charged nothing
  try {
    if (!process.env.STRIPE_SECRET_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) return res.status(500).json({ error: 'Server configuration error' });
    const body = req.body || {};
    const auth = req.headers?.authorization;
    const authDeps = liveDeployAuthDeps();
    const authorize = (siteId: unknown, authorization: unknown) => authorizeSiteOwner({ siteId, authorization }, authDeps);
    // A free-plan account (stored group 'free', no paid plan) gets no custom domain: it must upgrade first. 'purchase' (claiming a
    // domain already paid for) and the status / portal / renewal actions are never blocked.
    if (body.action === 'card' || body.action === 'buy' || body.action === 'checkout') {
      const caller = await callerFrom(auth);
      if (caller && (await isFree(caller.id)) && !(await webPlanOf(caller.id))) return res.status(403).json({ error: 'free_plan', plan: 'free' });
    }
    // WEB_APPLE_VIEW_ONLY (default off): authorizeSiteOwner passes for an Apple site's owner (an ios_purchases row with their user_id), so an Apple
    // account is refused here for buy and checkout. Fails open on a kind lookup error (as the draft guard does).
    if (process.env.WEB_APPLE_VIEW_ONLY === '1' && (body.action === 'buy' || body.action === 'checkout')) {
      const caller = await callerFrom(auth);
      if (caller) {
        let kind: string | null = null;
        try { const { webKindOf } = await import('../../lib/account/webViewOnly.js'); kind = await webKindOf(caller.id); }
        catch (e: any) { console.error('[web-app/domain] view-only kind lookup failed, continuing as today:', e?.message || e); }
        if (kind === 'apple') return res.status(403).json({ error: 'app-store-account' });
      }
    }
    let r: { status: number; body: unknown };
    switch (body.action) {
      case 'card': r = await oneClickCard(body, auth, liveOneClickDeps(authorize)); break;
      case 'buy': buyStarted = true; r = await oneClickDomainPurchase(body, auth, liveOneClickDeps(authorize)); break;
      case 'checkout': {
        const key = process.env.STRIPE_SECRET_KEY;
        r = await createDomainCheckout({ domain: body.domain, siteId: body.siteId, app: 'web' }, APP_ORIGIN(), auth, {
          authorize,
          flow: { vercel: liveVercelDomains(), contact: registrantContact(), repo: supabaseDomains(serviceClient()) },
          secret: process.env.DOMAIN_CHECKOUT_SECRET || '',
          priceId: process.env.STRIPE_DOMAIN_PRICE_ID || undefined,
          async createStripeSession(params) {
            const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
              method: 'POST',
              headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': STRIPE_API_VERSION },
              body: params.toString(),
            });
            return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) };
          },
        }, { returnBase: APP_ORIGIN(), customerOf: async (userId) => (await webPlanOf(userId))?.customer ?? null });
        break;
      }
      case 'purchase':
        if (!process.env.DOMAIN_CHECKOUT_SECRET) return res.status(500).json({ error: 'Server configuration error' });
        r = await purchaseDomain(body, auth, liveWebDomainDeps(authorize));
        break;
      case 'status': r = await webDomainPanelStatus(body, auth, livePanelDeps(authorize)); break;
      case 'portal': r = await webDomainPortal(body, auth, `${APP_ORIGIN()}/app/domain`, livePanelDeps(authorize)); break;
      case 'cancel-renewal': case 'resume-renewal': r = await webDomainRenewal(body.action, body, auth, livePanelDeps(authorize)); break;
      default: return res.status(400).json({ error: 'bad-request' });
    }
    return res.status(r.status).json(r.body);
  } catch (e: any) {
    // H58: a sign-in outage in the checks before a one-click buy charged nothing: say so (additive), as the buy's own pre-charge 503s do.
    if (req.body?.action === 'buy' && !buyStarted && isAuthUnavailable(e)) return res.status(503).json({ error: 'temporarily-unavailable', charged: false });
    if (authOutage(res, e)) return;
    console.error('[web-app/domain] error:', e?.message || e);
    return res.status(500).json({ error: 'Internal error' });
  }
}
