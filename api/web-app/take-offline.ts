// POST + Authorization: Bearer <supabase jwt> -> takes the caller's web-app site offline for good (the account and the
// subscription stay). The web twin of /api/ios/take-offline. 404 unless WEB_APP_ENTITLEMENTS=1.
// 200 { ok: true, contentKept }: contentKept says whether the published copy and photos were kept (true) or deleted (false). It follows the same rule as
// removeWebSitesOf: kept for the native account-mode caller always, for a browser only with SAFE_TAKE_OFFLINE=1 or WEB_SAFE_TAKE_OFFLINE=1. It says nothing about the mobile number or the custom domain (docs/one-account-app-contract.md 6b).
// DOMAIN_KEEP_ON_OFFLINE=1 adds domainOrderCancelled (docs 6f): a paid domain order still waiting to be set up was closed (the sweep refunds it).
import { nativeDeleteGate, nativeSingleRoute } from '../../lib/account/siteMode.js';
import { removeWebSitesOf } from '../../lib/webApp/deleteAccount.js';
import { webTakeOfflineKeepsContent } from '../../lib/ios/removeSite.js';
import { callerFrom, webAppCors, webAppEntitlementsOn, authOutage } from '../../lib/webApp/webAppServer.js';
import { domainKeepOnOfflineOn } from '../../lib/ios/domainsRepo.js';
import { domainFacts, webSlugsOf } from '../../lib/account/nativeRoutes.js';

export const config = { maxDuration: 300 };

export default async function handler(req: any, res: any) {
  if (webAppCors(req, res)) return;
  if (!webAppEntitlementsOn()) return res.status(404).json({ error: 'not_found' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });
  try {
    const caller = await callerFrom(req.headers?.authorization);
    if (!caller) return res.status(401).json({ error: 'unauthorized' });
    // A native caller (X-PB-Build) must have a web account (mode account or web-only; device keeps /api/ios/take-offline, 403 not-account-mode); a browser (no header) is asked nothing.
    const native = nativeSingleRoute(req); // header AND ACCOUNT_PLAN_V2: with V2 off a header-carrying call behaves exactly as a browser call
    const gate = native ? await nativeDeleteGate(req, caller.id) : null;
    if (gate) return res.status(gate.status).json(gate.body);
    // The 1.2 app in account mode (the gate above passed for a native caller) never deletes the stored copy or photos; the web's own take offline is unchanged.
    const contentKept = native || webTakeOfflineKeepsContent(); // read before the removal, the same inputs removeWebSitesOf decides on (SAFE_TAKE_OFFLINE or WEB_SAFE_TAKE_OFFLINE, H134)
    // DOMAIN_KEEP_ON_OFFLINE=1 only (H57): does this call close a paid domain order that is still waiting to be set up? Read before the removal,
    // best effort: a failed read leaves the field out (unknown), never fails the take offline.
    let orderCancelled: boolean | undefined;
    if (domainKeepOnOfflineOn()) {
      try { orderCancelled = (await domainFacts(await webSlugsOf(caller.id), 'web')).domainOrderCancelled; }
      catch (e: any) { console.error('[web-app/take-offline] domain order lookup failed (field left out):', e?.message || e); }
    }
    const n = await removeWebSitesOf(caller.id, native ? { keepContent: true } : undefined);
    return n ? res.status(200).json({ ok: true, contentKept, ...(orderCancelled !== undefined ? { domainOrderCancelled: orderCancelled } : {}) }) : res.status(404).json({ error: 'no-site' });
  } catch (e: any) {
    if (authOutage(res, e)) return;
    // A publish is running: suspendWork refused before touching anything. The app is told so (409); the browser's answer is unchanged (500 remove-failed).
    if (nativeSingleRoute(req) && e?.message === 'publish-in-progress') return res.status(409).json({ error: 'publish-in-progress' });
    console.error('[web-app/take-offline] failed:', e?.message || e);
    return res.status(500).json({ error: 'remove-failed' });
  }
}
