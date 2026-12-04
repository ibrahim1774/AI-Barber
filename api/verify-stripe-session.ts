import { isCheckoutSessionId, isSiteCheckoutApp, recoverSiteV2On } from '../lib/recoverSiteV2.js';

// H71 (2026-12-01 review). Always: only a Checkout Session id (cs_test_ / cs_live_ + letters and digits) is
// read, path-encoded; anything else gets the 400 a Stripe refusal gives. With RECOVER_SITE_V2=1: only a legacy
// site checkout (metadata.app 'aibarber', funnels included) is answered, any other session gets that same 400,
// and the answer carries only the fields the legacy return page reads (App.tsx handleStripeReturn and
// fireCustomDesignPixels), so no plan. See lib/recoverSiteV2.ts.
export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') return res.status(405).end();

  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({ verified: false, reason: 'Missing sessionId' });
    }

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
      return res.status(500).json({ verified: false, reason: 'Server configuration error' });
    }

    if (!isCheckoutSessionId(sessionId)) {
      return res.status(400).json({ verified: false, reason: 'Invalid session' });
    }

    const response = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: {
          'Authorization': `Bearer ${stripeSecretKey}`,
        },
      }
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      console.error('[Stripe Verify] API error:', response.status, errData);
      return res.status(400).json({ verified: false, reason: 'Invalid session' });
    }

    const session = await response.json();
    const v2 = recoverSiteV2On();
    if (v2 && !isSiteCheckoutApp(session)) {
      console.warn('[Stripe Verify] not a site checkout (refused)');
      return res.status(400).json({ verified: false, reason: 'Invalid session' });
    }

    if (session.payment_status === 'paid') {
      // amount_total is in the smallest currency unit (cents for USD)
      const amountTotal = typeof session.amount_total === 'number' ? session.amount_total / 100 : null;
      const cd = session.customer_details || {};
      const addr = cd.address || {};
      return res.status(200).json({
        verified: true,
        customerEmail: cd.email || null,
        customerPhone: cd.phone || null,
        customerName: cd.name || null,
        customerAddress: {
          city: addr.city || null,
          state: addr.state || null,
          zip: addr.postal_code || null,
          country: addr.country || null,
        },
        amountTotal,
        currency: (session.currency || 'usd').toUpperCase(),
        ...(v2 ? {} : { plan: session.metadata?.plan || null }),
      });
    }

    // Unpaid (usually: a session that was created but never completed).
    // `verified` stays false and no caller's behaviour changes — but the
    // amount is reported anyway, because creating a session and reading its
    // price back is the ONLY way to confirm a price change actually reached
    // Stripe. Without this the check is impossible: the hosted checkout page
    // fetches its line items client-side, so the amount is not in its HTML.
    // Not sensitive: a session id is unguessable, and the amount is the
    // number Stripe is about to show the buyer anyway.
    return res.status(200).json({
      verified: false,
      reason: `Payment status: ${session.payment_status}`,
      amountTotal: typeof session.amount_total === 'number' ? session.amount_total / 100 : null,
      currency: (session.currency || 'usd').toUpperCase(),
      ...(v2 ? {} : { plan: session.metadata?.plan || null }),
    });
  } catch (error: any) {
    console.error('[Stripe Verify] Error:', error);
    return res.status(500).json({ verified: false, reason: error.message || 'Internal error' });
  }
}
