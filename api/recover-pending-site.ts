import { Storage } from '@google-cloud/storage';
import { slugify } from '../lib/publishSite.js';
import { supabasePurchases } from '../lib/ios/purchases.js';

// Server-side recovery for the pendingSite payload when the visitor
// returns to the Stripe success URL from a context that lost the
// localStorage write (different browser, incognito, cleared cache).
//
// POST { sessionId } → verifies the Stripe checkout session, extracts
//                      siteId from session.client_reference_id +
//                      metadata.siteId, fetches the pending JSON saved
//                      by /api/save-pending-site, returns the data.
//
// Caller MUST pass a real Stripe session id — we verify it against
// Stripe before serving the pending site so a tampered request can't
// drain pending payloads for siteIds they didn't pay for.
//
// H172 (2026-12-01 review): that check only showed the session exists, not that it was paid. Anyone can
// open a site checkout for a slug with no site_owners row (lib/checkoutGuard.ts: every iOS app slug and
// every legacy site without one), and the embedded checkout answers with the session id at once, so anyone
// could read any such site's stored copy, offline sites and admin edit notes included.
// RECOVER_PENDING_PAID=1 (read as === '1' per request, default off): an unpaid session is 403
// 'Session not paid' (payment_status must be 'paid', as api/verify-stripe-session.ts requires), an iOS
// app slug is 409 'slug-taken' (a failed lookup 503 'lookup-failed'), and the answer never carries the
// server-only fields (note, version, editedBy, editedAt, adminVersion, deployedUrl). Off: every answer as
// at b2692669.

export const recoverPendingPaidOn = (env: Record<string, string | undefined> = process.env): boolean => env.RECOVER_PENDING_PAID === '1';

/** The fields only server code writes on a stored copy (api/save-pending-site.ts SERVER_ONLY_FIELDS; a test pins the two together). */
export const PENDING_SERVER_FIELDS = ['version', 'editedBy', 'editedAt', 'adminVersion', 'note', 'deployedUrl'] as const;

export interface RecoverPendingDeps {
  /** Is this slug bound to an iOS purchase (ios_purchases.site_slug)? Throws when the lookup fails. */
  isAppSlug(slug: string): Promise<boolean>;
}

function withoutServerFields(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const out: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  for (const k of PENDING_SERVER_FIELDS) delete out[k];
  return out;
}

const liveDeps: RecoverPendingDeps = {
  isAppSlug: async (slug) => (await supabasePurchases().findBySlug(slug)) != null,
};

export default function handler(req: any, res: any) {
  return recoverPendingSite(req, res, liveDeps);
}

export async function recoverPendingSite(req: any, res: any, deps: RecoverPendingDeps) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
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
    const { sessionId } = req.body || {};
    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ ok: false, error: 'Missing sessionId' });
    }

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
      return res.status(500).json({ ok: false, error: 'Server configuration error: missing STRIPE_SECRET_KEY' });
    }

    // Verify the Stripe session exists + belongs to us (Stripe rejects
    // session ids from other accounts). Read siteId from
    // client_reference_id / metadata.siteId — both are set when the
    // session is created in /api/create-checkout-session.
    const stripeResp = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
    );
    if (!stripeResp.ok) {
      return res.status(404).json({ ok: false, error: 'Invalid session' });
    }
    const session = await stripeResp.json();
    // H172 (RECOVER_PENDING_PAID=1): only a paid session, the same test as api/verify-stripe-session.ts, the next
    // step of the return page. Anyone can open a checkout for a slug with no owner row and read its id at once.
    const paidOnly = recoverPendingPaidOn();
    if (paidOnly && session?.payment_status !== 'paid') {
      console.warn('[recover-pending-site] session not paid (refused)');
      return res.status(403).json({ ok: false, error: 'Session not paid' });
    }
    const siteIdRaw: string | null =
      (typeof session.client_reference_id === 'string' && session.client_reference_id) ||
      (session.metadata && typeof session.metadata.siteId === 'string' && session.metadata.siteId) ||
      null;
    if (!siteIdRaw) {
      return res.status(404).json({ ok: false, error: 'No siteId on session' });
    }
    // Same canonical key api/save-pending-site writes and the server reads.
    const safeSiteId = slugify(siteIdRaw);
    if (!safeSiteId) {
      return res.status(404).json({ ok: false, error: 'Invalid siteId on session' });
    }
    // H172: an iOS app site's stored copy is never a checkout's to read (api/save-pending-site.ts refuses to
    // write one the same way). A failed lookup refuses too.
    if (paidOnly) {
      try {
        if (await deps.isAppSlug(safeSiteId)) {
          console.warn(`[recover-pending-site] ${safeSiteId} is an iOS app site (refused)`);
          return res.status(409).json({ ok: false, error: 'slug-taken' });
        }
      } catch (e: any) {
        console.error(`[recover-pending-site] ${safeSiteId}: ios_purchases lookup failed (refusing):`, e?.message || e);
        return res.status(503).json({ ok: false, error: 'lookup-failed' });
      }
    }

    const credentialsJson = process.env.GCP_SERVICE_ACCOUNT_JSON || process.env.GCS_CREDENTIALS;
    const bucketName = process.env.GCS_BUCKET_NAME;
    if (!credentialsJson || !bucketName) {
      return res.status(500).json({ ok: false, error: 'Server configuration error' });
    }

    const credentials = JSON.parse(credentialsJson);
    const storage = new Storage({ credentials, projectId: credentials.project_id });
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(`pending-sites/${safeSiteId}.json`);

    const [exists] = await file.exists();
    if (!exists) {
      return res.status(404).json({ ok: false, error: 'No pending site found for this session' });
    }

    const [buf] = await file.download();
    let payload: any;
    try {
      payload = JSON.parse(buf.toString('utf-8'));
    } catch {
      return res.status(500).json({ ok: false, error: 'Pending site payload corrupted' });
    }

    return res.status(200).json({
      ok: true,
      siteId: safeSiteId,
      // H172: never the fields only the server writes (admin note, versions, the live stamp). The return page
      // reads siteId, siteData, imageUrlMap, existingSiteId, movedTo and movedFrom, which stay.
      data: paidOnly ? withoutServerFields(payload?.data) : payload?.data ?? null,
      savedAt: payload?.savedAt ?? null,
    });
  } catch (error: any) {
    console.error('[recover-pending-site] Error:', error);
    return res.status(500).json({ ok: false, error: error.message || 'Internal error' });
  }
}
