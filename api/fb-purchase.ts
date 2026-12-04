import { buildUserData, extractClientIp } from './_buildUserData.js';
import { priceGroupField } from '../lib/priceGroupField.js';
import { clientIp } from '../lib/bookings/rateLimit.js';
import { AD_LIMITED, adEventGuardOn, adEventLimit, verifyPurchase, type VerifiedPurchase } from '../lib/adEventGuard.js';
import { sendLimited } from '../lib/abuseLimits.js';

// Meta CAPI Purchase event. Mirrors the browser-side fbq('track',
// 'Purchase', ...) with shared event_id so Meta dedupes them.
// Accepts the full advanced-matching field set (em, ph, fn, ln, ct,
// st, zp, country, external_id, fbc, fbp) so the Event Match Quality
// score in Events Manager moves from baseline (em-only) to 9+/10.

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

  // H174: AD_EVENT_GUARD=1 (lib/adEventGuard.ts) limits each address and sends only a Purchase Stripe confirms, with
  // Stripe's value, currency and time; off = as before.
  const guard = adEventGuardOn();
  const refused = guard ? await adEventLimit('fb-purchase', clientIp(req.headers)) : null;
  if (refused) return sendLimited(res, refused, AD_LIMITED);

  try {
    const {
      eventId,
      eventTime, // optional Unix seconds for backfill flows; defaults to now
      value,
      currency,
      customerEmail,
      customerPhone,
      firstName,
      lastName,
      city,
      state,
      zip,
      country,
      externalId,
      fbc,
      fbp,
      eventSourceUrl,
      clientUserAgent,
      content_id,
      content_name,
      content_type,
      contents,
    } = req.body || {};

    const accessToken = process.env.FB_ACCESS_TOKEN;
    const pixelId = process.env.FB_PIXEL_ID;

    if (!accessToken || !pixelId) {
      console.error('[FB CAPI] Missing FB_ACCESS_TOKEN or FB_PIXEL_ID');
      return res.status(500).json({ error: 'Server configuration error' });
    }

    let verified: VerifiedPurchase | null = null;
    if (guard) {
      const check = await verifyPurchase(eventId);
      if (check.ok === false) {
        console.warn(`[FB CAPI] Purchase not sent (${check.reason})`);
        return res.status(check.status).json({ error: check.error });
      }
      verified = check.purchase;
    }
    const amount = verified ? verified.value : value;
    const time = verified ? verified.eventTime : eventTime;

    const userData = buildUserData({
      email: customerEmail,
      phone: customerPhone,
      firstName,
      lastName,
      city,
      state,
      zip,
      country,
      // Default external_id to the Stripe session id (passed in as
      // eventId) so the field is always populated even if the caller
      // forgot to pass one explicitly.
      externalId: externalId || eventId || null,
      fbc,
      fbp,
      clientIp: extractClientIp(req.headers),
      clientUserAgent: clientUserAgent || req.headers['user-agent'] || '',
    });

    const customData: Record<string, any> = {
      currency: (verified ? verified.currency : currency) || 'USD',
      value: typeof amount === 'number' ? amount : 9.0,
    };
    if (content_id) {
      customData.content_ids = [content_id];
      customData.content_type = content_type || 'product';
      if (content_name) customData.content_name = content_name;
      customData.contents = !verified && Array.isArray(contents) && contents.length > 0
        ? contents
        : [{ id: content_id, quantity: 1, item_price: typeof amount === 'number' ? amount : 9 }];
    }

    const priceGroup = priceGroupField(req.body);
    if (priceGroup) customData.price_group = priceGroup;

    const eventData = {
      data: [
        {
          event_name: 'Purchase',
          // Allow callers to backdate event_time (e.g. backfill scripts
          // replaying Stripe Checkout Sessions after a CAPI outage).
          // Meta accepts event_time up to 7 days in the past.
          event_time: typeof time === 'number' && time > 0
            ? Math.floor(time)
            : Math.floor(Date.now() / 1000),
          event_id: eventId || `purchase_${Date.now()}`,
          action_source: 'website',
          event_source_url: eventSourceUrl || 'https://www.aibarber.org/',
          user_data: userData,
          custom_data: customData,
        },
      ],
      access_token: accessToken,
    };

    const fbResponse = await fetch(
      `https://graph.facebook.com/v21.0/${pixelId}/events`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eventData),
      }
    );

    const fbResult = await fbResponse.json();

    if (!fbResponse.ok) {
      console.error('[FB CAPI] Error:', fbResult);
      return res.status(fbResponse.status).json({ error: fbResult.error?.message || 'FB API error' });
    }

    console.log(
      `[FB CAPI] Purchase sent. event_id=${eventId}, content_id=${content_id || '-'}, ` +
      `fields=${Object.keys(userData).filter((k) => !['client_ip_address', 'client_user_agent'].includes(k)).join(',')}`
    );
    return res.status(200).json({ success: true, result: fbResult });
  } catch (error: any) {
    console.error('[FB CAPI] Error:', error);
    return res.status(500).json({ error: error.message || 'Internal error' });
  }
}
