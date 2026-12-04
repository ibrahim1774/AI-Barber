import { prepareIntent, readDraft, reliabilityOn, modeOf, enc } from '../../lib/webApp/reliability.js';
import { runJob, dispatchJob } from '../../lib/webApp/publishJobs.js';
import { callerFrom, sbRest, authOutage } from '../../lib/webApp/webAppServer.js';
// POST { siteData, baseVersion? } + Authorization: Bearer <supabase jwt>. Publishes the caller's web-app site.
// Same response shapes as POST /api/ios/publish (see lib/webApp/publishFlow.ts). 404 unless WEB_APP_ENTITLEMENTS=1.
import { clientIp, iosLimiter } from '../../lib/bookings/rateLimit.js';
import { liveWebPublishDeps, runWebPublish } from '../../lib/webApp/publishFlow.js';
import { webAppEntitlementsOn } from '../../lib/webApp/webAppServer.js';
import { entitlementOrFree, isFreeSubscriptionId } from '../../lib/webApp/priceGroup.js';
import { savedPhoneState } from '../../lib/webApp/contactPhoneLive.js';
import { nativeBuild, nativeModeGate } from '../../lib/account/siteMode.js';
import { bookingInputsFrom, nativePublication } from '../../lib/account/nativePublish.js';
import { webSiteOffline } from '../../lib/account/siteOffline.js';

export const config = { maxDuration: 300 };

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type, Authorization');
  if (!webAppEntitlementsOn()) return res.status(404).json({ error: 'not_found' });
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });
  let allowed = true;
  try { allowed = await iosLimiter.allow(clientIp(req.headers as any), 'write'); }
  catch (e: any) { console.error('[web-app/publish] rate limiter failed, allowing:', e?.message || e); }
  if (!allowed) { res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'rate-limited' }); }
  try {
    let body: unknown;
    try { body = req.body; } catch { return res.status(400).json({ error: 'bad-request' }); }
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'bad-request' }); } }
    const input = body as any;
    const drafted = typeof input?.draftId === 'string' && Number.isSafeInteger(input?.revision);
    // A native caller (X-PB-Build) must be in account mode (403 not-account-mode; 503 when that cannot be decided). A browser sends no such header and is asked nothing.
    const native = !!nativeBuild(req);
    if (native) {
      const who = await callerFrom(req.headers?.authorization);
      if (who) { const gate = await nativeModeGate(req, who.id); if (gate) return res.status(gate.status).json(gate.body); }
      // The draft engine is off: a native caller has nothing to publish through (503, explicitly), and never reaches runWebPublish with the phone's own siteData.
      if (!reliabilityOn()) return res.status(503).json({ error: 'temporarily-unavailable' });
      // A native caller never publishes the phone's own siteData through the browser path: it must name a saved draft revision.
      if (!drafted) return res.status(409).json({ error: 'use-drafted-publish' });
    }
    if (reliabilityOn() && !drafted) {
      // An older web client (no draft engine): the pre-reliability browser publish, unchanged. Never deploy alongside this account's running server job.
      const caller = await callerFrom(req.headers?.authorization);
      if (caller) {
        const d = await readDraft(caller.id);
        if (d?.publish_lease && Date.parse(d.lease_until ?? '') > Date.now()) return res.status(503).json({ error: 'temporarily-unavailable' });
      }
    }
    if (reliabilityOn() && drafted) {
      const caller = await callerFrom(req.headers?.authorization);
      if (!caller) return res.status(401).json({ error: 'unauthorized' });
      // WEB_APPLE_VIEW_ONLY (default off; off: nothing is read): an Apple account is refused here, before the plan check and before any intent row or lease exists
      // (with a card plan too, or with no web plan at all): the same 403 the publish job would give, never 402 subscription-inactive.
      // A kind lookup error changes no earlier answer: the plan and phone checks below run as before, and only then does it answer the existing 503 (runWebPublish answers its 503 at once).
      let kindFailed = false;
      if (process.env.WEB_APPLE_VIEW_ONLY === '1') {
        let kind: string | null = null;
        try { const { webKindOf } = await import('../../lib/account/webViewOnly.js'); kind = await webKindOf(caller.id); }
        catch (e: any) { console.error('[web-app/publish] view-only kind lookup failed:', e?.message || e); kindFailed = true; }
        if (kind === 'apple') return res.status(403).json({ error: 'app-store-account' });
      }
      const paidRow = (await sbRest(`web_app_entitlements?user_id=eq.${enc(caller.id)}&environment=eq.${modeOf()}&status=in.(active,trialing,past_due)&select=stripe_subscription_id&order=created_at.desc&limit=1`))?.[0];
      // A free-group account counts as entitled (in-memory 'free:<uid>' id, never a stored row), but only with a saved phone.
      const ent = paidRow ?? (await entitlementOrFree(caller.id, null, modeOf()));
      if (!ent) return res.status(402).json({ error: 'subscription-inactive' });
      if (isFreeSubscriptionId(ent.stripe_subscription_id)) {
        const ps = await savedPhoneState(caller.id); // contacts unreadable: skip the check rather than 403 forever
        if (!ps.phone && ps.contactsOk) return res.status(403).json({ error: 'phone-required' });
      }
      // The view-only kind could not be read (logged above): the existing 503, before any intent row or lease exists.
      if (kindFailed) return res.status(503).json({ error: 'temporarily-unavailable' });
      // Native account publish: the server decides the Book/Shop links and refreshes the team cards (lib/account/nativePublish.ts). A browser's own list stays as is.
      let publication = input?.siteData;
      let nativeDraft: any;
      if (native) {
        try {
          const inputs = bookingInputsFrom(input);
          // Links and team come from the SAME row the intent uses, and only for the revision the caller named (else the usual 409).
          nativeDraft = await readDraft(caller.id);
          if (!nativeDraft || nativeDraft.draft_id !== input.draftId || nativeDraft.revision !== input.revision) return res.status(409).json({ error: 'publish_in_progress_or_draft_changed' });
          publication = await nativePublication(caller.id, nativeDraft.site_data, inputs);
        } catch (e: any) {
          if (e?.status === 400) return res.status(400).json({ error: 'invalid_booking_fields' });
          console.error('[web-app/publish] native links/team lookup failed (refusing):', e?.message || e);
          return res.status(503).json({ error: 'temporarily-unavailable' });
        }
      }
      // A native publish of a site that is offline is always a republish: it is never answered from an old live record (the draft's deployed_url may be stale).
      const republish = input?.republish === true || (native && !!(nativeDraft?.deployed_url || nativeDraft?.published_binding) && (await webSiteOffline(caller.id)));
      const job = await prepareIntent(caller.id, input?.draftId, input?.revision, 'publish', input?.baseVersion ?? null, publication, republish, nativeDraft);
      await sbRest(`web_app_publish_intents?id=eq.${job.id}&status=in.(queued,failed,awaiting_payment)`, { method: 'PATCH', body: { stripe_subscription_id: ent.stripe_subscription_id, status: 'queued' } });
      await runJob(job.id);
      const finished = (await sbRest(`web_app_publish_intents?id=eq.${job.id}&select=status,result&limit=1`))?.[0];
      if (finished?.status === 'live') return res.status(200).json(finished.result.body);
      // A refusal the user can act on (400 logo-folder / render refusal, 403, 409) is passed through as it is.
      const refused = Number(finished?.result?.status);
      if (refused >= 400 && refused < 500) return res.status(refused).json(finished.result.body);
      dispatchJob(job.id);
      return res.status(503).json({ error: 'publish_retry_required', intentId: job.id });
    }
    const r = await runWebPublish((body ?? {}) as any, liveWebPublishDeps(), { authorization: req.headers?.authorization });
    return res.status(r.status).json(r.body);
  } catch (e: any) {
    if (authOutage(res, e)) return;
    console.error('[web-app/publish] handler error:', e?.message || e);
    // H21 (additive): a saved draft the server refuses to render says why (`reason`: logo-folder | invalid_snapshot, set by planIntent), as checkout does.
    // Any other 400 (a database answer) has no reason and keeps the old body.
    if (e?.status === 400 && typeof e?.reason === 'string') return res.status(400).json({ error: 'invalid_draft', reason: e.reason });
    return res.status(e?.status === 409 ? 409 : e?.status === 400 ? 400 : 503).json({ error: e?.status === 409 ? 'publish_in_progress_or_draft_changed' : e?.status === 400 ? 'invalid_draft' : 'temporarily-unavailable' });
  }
}
