import { Storage } from '@google-cloud/storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { liveDeployAuthDeps } from '../lib/deployAuth.js';
import { randomUUID } from 'node:crypto';
import { isUuid } from '../lib/ensureUuid.js';
import {
  callerCopyId, emailLookupCaller, isCheckoutSessionId, isNotASiteId, isSiteCheckoutApp, NOT_PUBLISHED, recoverSiteV2On, SIGN_IN_UNAVAILABLE,
  type RecoverSiteRowOwner, type RecoverUserOf,
} from '../lib/recoverSiteV2.js';
import type { DeployUser } from '../lib/deployAuth.js';

// /recover endpoint — finds a customer's already-deployed site when
// the post-payment flow failed to surface it.
//
// Flow:
//   1. POST { email | sessionId } from the /recover page
//   2. Look up the Stripe Checkout Session
//        - sessionId given: fetch directly
//        - email given:    Stripe Search API by customer_email
//   3. Verify the session is paid + extract client_reference_id (siteId)
//   4. Read the pending-site backup from GCS at
//        pending-sites/${siteId}.json
//      (preparePendingSite wrote this BEFORE the Stripe modal opened,
//      so it exists for every customer who got as far as paying)
//   5. Build the SiteInstance payload the client needs to hydrate
//      activeSite + return the deployedUrl — AFTER checking that URL
//      actually serves a page (see below).
//
// This endpoint does NOT write to Supabase (with RECOVER_SITE_V2=1 an email lookup reads the
// caller's token and at most one `sites` row, see H71 below). The client takes the
// returned payload, sets it as activeSite, and runs the normal
// AuthModal signup flow — handleAuthSuccess then upserts the recovered
// SiteInstance into Supabase under the new user.id automatically.
//
// Deploying happens ONLY in the buyer's browser after it returns from
// Stripe, so a closed tab or a lost redirect means the payment lands
// and the site is never built. This endpoint used to paper over that:
// it synthesised `https://{slug}.vercel.app`, stamped
// deploymentStatus:'deployed', and returned 200 — handing the customer
// a URL that 404s and writing a row that claims a site exists. Two
// $15/mo customers hit exactly that on 2026-08-10.
//
// So: verify the URL before claiming it, and when the site was never
// built, say so and return the pending payload + session id. /recover
// replays them through the normal post-Stripe deploy path, which is
// the one code path that can actually build the site.
//
// H71 (2026-12-01 review), RECOVER_SITE_V2=1 (off when unset): an email lookup needs the signed-in account
// whose confirmed email is that email (Authorization: Bearer), refused before any Stripe or storage call;
// and only paid site checkouts are used (metadata.app 'aibarber', subscription mode, naming a real site).
// A confirmed email is not proof of the mailbox while sign-ups are confirmed at once (H78), so an email
// lookup's answer never carries the paid session id, the unpublished copy, the site id, the plan or the
// payment date and amount: a never-published site gets NOT_PUBLISHED, a live one its public instance.
// That instance carries the copy's existing `sites` row id only when the row is already the caller's
// (a server-side read, H71 follow-up); otherwise an id of the caller's own, stable per account and copy.
// See lib/recoverSiteV2.ts. With the switch off the header is never read and nothing below changes.

interface RecoverBody {
  email?: string;
  sessionId?: string;
}

const slugify = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[''`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 50);

// Fetch the page body, or null if the URL doesn't serve one. A
// never-deployed slug and a deleted project both return Vercel's 404,
// which is the whole signal we need. Anything that isn't a clean
// response — timeout, DNS failure, network error — counts as not live:
// claiming "deployed" wrongly is the bug being fixed, so uncertainty
// has to fall on the safe side.
async function fetchPage(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'aibarber-recover/1.0' },
    });
    if (resp.status < 200 || resp.status >= 400) return null;
    return await resp.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Every page these renderers produce carries this meta tag, and nothing
// else does — it is the marker for "this URL is a site WE built".
const OURS_MARKER = 'name="published-at"';

// The siteId a session names, derived as the lookup below derives it (client_reference_id first).
const sessionSiteId = (s: any): string =>
  slugify(
    (typeof s?.client_reference_id === 'string' && s.client_reference_id) ||
    (s?.metadata && typeof s.metadata.siteId === 'string' && s.metadata.siteId) ||
    '',
  );

/** RECOVER_SITE_V2: a legacy site checkout (subscription, tagged 'aibarber') that names a real site. */
const isSiteCheckout = (s: any): boolean => {
  if (!isSiteCheckoutApp(s) || s?.mode !== 'subscription') return false;
  const id = sessionSiteId(s);
  return !!id && !isNotASiteId(id);
};

export interface RecoverSiteDeps {
  /** Token -> user (null for a bad token; throws on an outage). Read only with RECOVER_SITE_V2=1, for an email lookup. */
  userOf: RecoverUserOf;
  /** sites.id -> its user_id (null: no such row; throws on an outage). Read only with RECOVER_SITE_V2=1, for an email lookup of a live site whose copy names a UUID existingSiteId. */
  siteRowOwner: RecoverSiteRowOwner;
}

let liveAuth: ReturnType<typeof liveDeployAuthDeps> | undefined;
let liveDb: SupabaseClient | undefined;
const db = () => (liveDb ??= createClient(
  (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
));
const liveDeps: RecoverSiteDeps = {
  userOf: (token) => (liveAuth ??= liveDeployAuthDeps()).userOf(token),
  async siteRowOwner(siteRowId) {
    const { data, error } = await db().from('sites').select('user_id').eq('id', siteRowId).maybeSingle();
    if (error) throw new Error(`sites row lookup failed: ${error.message}`);
    const owner = (data as { user_id?: unknown } | null)?.user_id;
    return typeof owner === 'string' ? owner : null;
  },
};

export default async function handler(req: any, res: any) {
  return recoverSite(req, res, liveDeps);
}

export async function recoverSite(req: any, res: any, deps: RecoverSiteDeps) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version',
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeSecretKey) {
    return res.status(500).json({ ok: false, error: 'Server configuration error: missing STRIPE_SECRET_KEY' });
  }

  const { email, sessionId } = (req.body || {}) as RecoverBody;
  if (!email && !sessionId) {
    return res.status(400).json({ ok: false, error: 'Provide either email or sessionId' });
  }

  const v2 = recoverSiteV2On();
  // RECOVER_SITE_V2: a lookup by email alone. Only a signed-in account with that confirmed email may make it,
  // and (that being weak proof today, H78) its answer carries nothing a stranger could use: see the returns below.
  const v2Email = v2 && !sessionId;
  let caller: DeployUser | undefined;
  if (v2Email) {
    const lookup = await emailLookupCaller(req.headers?.authorization, email, deps.userOf);
    if (lookup.refusal) return res.status(lookup.refusal.status).json(lookup.refusal.body);
    caller = lookup.user;
  }

  try {
    // 1. Resolve the Stripe session.
    let session: any = null;
    if (sessionId) {
      if (v2 && !isCheckoutSessionId(sessionId)) {
        return res.status(404).json({ ok: false, error: 'Stripe session not found' });
      }
      const resp = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
      );
      if (!resp.ok) {
        return res.status(404).json({ ok: false, error: 'Stripe session not found' });
      }
      session = await resp.json();
      // Another product's checkout (the web app names the account id), a funnel or a one-off payment: not a site to recover.
      if (v2 && !isSiteCheckout(session)) {
        return res.status(404).json({ ok: false, error: 'Stripe session not found' });
      }
    } else if (email) {
      // Search the most recent paid sessions for this email. The
      // Search API supports `customer_email` queries. We sort by
      // created desc and pick the most recent paid one — for the
      // recovery use-case this is what the customer means by "my
      // session".
      // Stripe has NO /checkout/sessions/search endpoint (the old code
      // called one and 502'd on every request — recover-by-email never
      // worked). The real API: list sessions filtered by
      // customer_details[email], with a Customers-search fallback for
      // sessions created against a Customer whose email was set there.
      const sessions: any[] = [];
      const listResp = await fetch(
        `https://api.stripe.com/v1/checkout/sessions?customer_details%5Bemail%5D=${encodeURIComponent(email)}&limit=100`,
        { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
      );
      if (listResp.ok) {
        const listBody = await listResp.json();
        sessions.push(...(listBody?.data || []));
      } else {
        const errBody = await listResp.json().catch(() => ({}));
        console.error('[recover-site] Stripe session list error:', listResp.status, errBody);
      }
      if (sessions.length === 0) {
        // Fallback: find the Customer by email (Customers ARE searchable),
        // then list their sessions.
        const custResp = await fetch(
          `https://api.stripe.com/v1/customers/search?query=${encodeURIComponent(`email:'${email.replace(/'/g, "\\'")}'`)}&limit=5`,
          { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
        );
        if (custResp.ok) {
          const custBody = await custResp.json();
          for (const cust of custBody?.data || []) {
            const byCust = await fetch(
              `https://api.stripe.com/v1/checkout/sessions?customer=${encodeURIComponent(cust.id)}&limit=100`,
              { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
            );
            if (byCust.ok) {
              const byCustBody = await byCust.json();
              sessions.push(...(byCustBody?.data || []));
            }
          }
        }
      }
      const paid = sessions
        .filter(s => s.payment_status === 'paid' && (!v2 || isSiteCheckout(s)))
        .sort((a, b) => (b.created || 0) - (a.created || 0));
      if (paid.length === 0) {
        return res.status(404).json({ ok: false, error: 'No paid Stripe sessions found for that email' });
      }
      session = paid[0];
    }

    if (!session) {
      return res.status(404).json({ ok: false, error: 'No matching session' });
    }
    if (session.payment_status !== 'paid') {
      return res.status(400).json({ ok: false, error: 'Payment is not in a paid state' });
    }

    const siteIdRaw: string | null =
      (typeof session.client_reference_id === 'string' && session.client_reference_id) ||
      (session.metadata && typeof session.metadata.siteId === 'string' && session.metadata.siteId) ||
      null;
    if (!siteIdRaw) {
      return res.status(404).json({ ok: false, error: 'No siteId on the Stripe session — cannot recover automatically' });
    }
    const siteId = slugify(siteIdRaw);
    if (!siteId) {
      return res.status(404).json({ ok: false, error: 'Invalid siteId on session' });
    }

    // 2. Pull the pending-site backup from GCS.
    const credentialsJson = process.env.GCP_SERVICE_ACCOUNT_JSON || process.env.GCS_CREDENTIALS;
    const bucketName = process.env.GCS_BUCKET_NAME;
    if (!credentialsJson || !bucketName) {
      return res.status(500).json({ ok: false, error: 'Server configuration error: GCS credentials missing' });
    }
    const credentials = JSON.parse(credentialsJson);
    const storage = new Storage({ credentials, projectId: credentials.project_id });
    const file = storage.bucket(bucketName).file(`pending-sites/${siteId}.json`);

    const [exists] = await file.exists();
    if (!exists) {
      // Include what Stripe knows so manual/backfill recovery can still
      // locate the deployed Vercel project even without the backup.
      // RECOVER_SITE_V2 email lookup: the text only (no site id, date or amount).
      return res.status(404).json({
        ok: false,
        error: 'Pending-site backup not found on the server — site may need manual recovery',
        ...(v2Email ? {} : {
          siteId,
          sessionCreated: session.created || null,
          amountTotal: typeof session.amount_total === 'number' ? session.amount_total / 100 : null,
        }),
      });
    }
    const [buf] = await file.download();
    let backup: any;
    try {
      backup = JSON.parse(buf.toString('utf-8'));
    } catch {
      return res.status(500).json({ ok: false, error: 'Pending-site backup is corrupted' });
    }

    const pending = backup?.data;
    if (!pending?.siteData || !pending?.imageUrlMap) {
      return res.status(500).json({ ok: false, error: 'Pending-site backup missing required fields' });
    }

    // 3. Resolve the deployed Vercel URL, then CHECK it.
    // Prefer the URL the deploy API actually resolved (the post-deploy
    // backup refresh stamps it onto the pending payload). The computed
    // `https://<siteId>.vercel.app` fallback is unsafe — Vercel suffixes
    // collided project names, so the slug URL can 404 or belong to a
    // stranger's project — and it's also what a never-deployed site
    // looks like. One request settles which case this is.
    // Deliberately the full-slug URL, not siteUrlOf(): a long slug's truncated alias could serve another
    // customer's page (OURS_MARKER is generic to the template), which would report this site as published
    // or stamp the stranger's URL. The full form just reports a long-slug site as not published.
    const candidateUrl = pending.deployedUrl || `https://${siteId}.vercel.app`;
    const page = await fetchPage(candidateUrl);

    // A 200 is not enough, and a stamp is not either. Both the guessed slug
    // and the STAMP can point at a stranger: pending-sites/asr.json carries a
    // stamped https://asr.vercel.app that belongs to someone else entirely.
    // So the test is whether the page is one WE generated — every template
    // emits the published-at meta, and nothing else does.
    //
    // Deliberately not a shop-name match. That reads as the obvious check and
    // is wrong twice over: too weak for short names (punctuation-stripped,
    // "ASR" matches inside ordinary prose like "...has resources..."), and it
    // would report a customer who RENAMED their shop as unpublished.
    const isLive = page !== null && page.includes(OURS_MARKER);
    const deployedUrl = isLive ? candidateUrl : null;
    // The replay (paid session id + unpublished copy) is for a receipt id lookup only.
    if (v2Email && !isLive) return res.status(NOT_PUBLISHED.status).json(NOT_PUBLISHED.body);

    // 4. Build the SiteInstance payload the client expects. Mirror the
    //    same shape handleStripeReturn produces on success (lines
    //    528-562 in App.tsx) so the existing dashboard + editor render
    //    it without surprises.
    const imageUrlMap: Record<string, string> = pending.imageUrlMap || {};
    const siteData = pending.siteData || {};
    const fullSiteData = {
      ...siteData,
      hero: { ...siteData.hero, imageUrl: imageUrlMap['hero'] || siteData.hero?.imageUrl || '' },
      about: { ...siteData.about, imageUrl: imageUrlMap['about'] || siteData.about?.imageUrl || '' },
      gallery: (siteData.gallery || []).map((_: any, i: number) =>
        imageUrlMap[`gallery${i}`] || ''
      ),
      craftImages: (siteData.craftImages || []).map((_: any, i: number) =>
        imageUrlMap[`craft${i}`] || ''
      ),
      staff: (siteData.staff || []).map((s: any, i: number) => ({
        ...s,
        photo: imageUrlMap[`staff${i}`] || s.photo || '',
      })),
    };

    const siteInstance = {
      id: pending.existingSiteId || siteId,
      data: fullSiteData,
      lastSaved: Date.now(),
      formInputs: {
        shopName: siteData.shopName,
        area: siteData.area,
        phone: siteData.phone,
      },
      deployedUrl,
      // Honest status. A recovered-but-unbuilt site is a draft; saying
      // 'deployed' here is what let dead URLs reach both the dashboard
      // self-heal and the Supabase row it writes.
      deploymentStatus: (isLive ? 'deployed' : 'draft') as 'deployed' | 'draft',
      customDomain: null,
      domainOrderId: null,
    };

    const customerEmail = session.customer_details?.email || session.customer_email || null;
    if (v2Email) {
      // A live site's public instance, and no checkout field. Its id is never the site id: every caller
      // (RecoverPage via App.tsx, the post-sign-up attach, the dashboard self-heal) runs ensureUuid() on it,
      // which keeps a UUID and replaces anything else, so doing the same here changes nothing for them.
      // signedIn: the account that asked may have it added straight away (the /recover page does that).
      // H71 follow-up: the copy's existing `sites` row id (existingSiteId) only when that row is already the
      // caller's, so the owner's attach updates it instead of adding a second row. Anyone else who shows this
      // email (weak proof, H78), or no such row: callerCopyId, an id derived from the caller and the copy, the
      // same on every lookup by that account (review round 1: a new random id per lookup gave a payer whose row
      // was never written one row per attach). See callerCopyId for the case left to the owner. A failed read:
      // 503, since any other id would give the owner a duplicate row. No UUID existingSiteId: a fresh UUID, as before.
      let id: string = randomUUID();
      if (isUuid(pending.existingSiteId)) {
        const existingSiteId = pending.existingSiteId as string;
        let owner: string | null;
        try {
          owner = await deps.siteRowOwner(existingSiteId);
        } catch (e: any) {
          console.error('[recover-site] sites row check failed (refusing):', e?.message || e);
          return res.status(SIGN_IN_UNAVAILABLE.status).json(SIGN_IN_UNAVAILABLE.body);
        }
        if (caller) id = owner === caller.id ? existingSiteId : callerCopyId(caller.id, existingSiteId);
      }
      return res.status(200).json({
        ok: true, deployedUrl, customerEmail, shopName: siteData.shopName || null,
        siteInstance: { ...siteInstance, id }, needsDeploy: false, signedIn: true,
      });
    }
    return res.status(200).json({
      ok: true,
      siteId,
      deployedUrl,
      customerEmail,
      shopName: siteData.shopName || null,
      siteInstance,
      // Paid, but the site was never built. The client can finish the
      // job by replaying the post-Stripe deploy path with these two.
      needsDeploy: !isLive,
      // Only for the replay. A paid session id is proof of a first publish for its slug
      // (/api/deploy-site). With RECOVER_SITE_V2 off this endpoint answers anyone who knows the email.
      sessionId: isLive ? null : (session.id || null),
      plan: session.metadata?.plan || null,
      pendingSite: isLive ? null : pending,
    });
  } catch (error: any) {
    console.error('[recover-site] Error:', error);
    return res.status(500).json({ ok: false, error: error.message || 'Internal error' });
  }
}
