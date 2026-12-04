import { resumeAfterFailedDelete } from '../../lib/webApp/reliability.js';
// POST + Authorization: Bearer <supabase jwt> -> deletes the caller's account, the web twin of /api/ios/delete-account
// (see lib/webApp/deleteAccount.ts). 404 unless WEB_APP_ENTITLEMENTS=1.
// The 200 answer says what happened, in the shape /api/ios/delete-account returns: outcome { cardPlanCanceled, appleSubscriptionActive? }. Only added: no other answer changes.
//   cardPlanCanceled: the delete cancelled a Stripe subscription (the site plan or the domain subscription). False for Free and for an account with no plan.
//   appleSubscriptionActive: a linked Apple purchase may still bill (lib/account/nativeRoutes.ts). It only drives a reminder to cancel at Apple, never a decision.
//     Read once the shop is closed and the card plan cancelled (so a refused delete reads nothing new) and BEFORE any site goes down: a takedown stamp and the user's
//     deletion both change what the purchase rows say. A read that fails, or does not answer within 3 seconds, leaves the field out. It never fails the delete.
//     That holds for both reads: the linked purchases, and the list of purchases the one-site guard refused (blockedReadThrows; a missing table is a failed read too).
//     false is answered only when both were read. true can come from the linked purchases alone (the list is then not asked).
// AUTH_OUTAGE_503=1 only (contract 2b): a sign-in outage answers 503 temporarily-unavailable with nothing done, never 401. Switch off: the caller is checked exactly as before.
import { nativeDeleteGate, nativeSingleRoute } from '../../lib/account/siteMode.js';
import { appleSubscriptionActive } from '../../lib/account/nativeRoutes.js';
import { deleteAccount } from '../../lib/ios/deleteAccount.js';
import { liveWebDeleteDeps } from '../../lib/webApp/deleteAccount.js';
import { authOutage, authOutage503On, callerFrom, isAuthUnavailable, webAppCors, webAppEntitlementsOn } from '../../lib/webApp/webAppServer.js';

export const config = { maxDuration: 300 };

const APPLE_READ_TIMEOUT_MS = 3000;
/** The Apple reminder flag, or undefined when it could not be read (a failed read, or no answer in time). Never throws. */
async function appleStateOf(userId: string): Promise<boolean | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([appleSubscriptionActive(userId, { blockedReadThrows: true }), new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), APPLE_READ_TIMEOUT_MS); })]);
  } catch (e: any) {
    console.error('[web-app/delete-account] Apple state not read, the answer leaves it out:', e?.status ?? e?.message ?? e);
    return undefined;
  } finally { if (timer) clearTimeout(timer); }
}

export default async function handler(req: any, res: any) {
  if (webAppCors(req, res)) return;
  if (!webAppEntitlementsOn()) return res.status(404).json({ error: 'not_found' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });
  let deletingUser: string | null = null;
  try {
    // A native caller (X-PB-Build): a web account (account or web-only mode) may delete here; a device account keeps /api/ios/delete-account. Browsers are asked nothing.
    if (nativeSingleRoute(req)) {
      const who = await callerFrom(req.headers?.authorization);
      if (who) { const gate = await nativeDeleteGate(req, who.id); if (gate) return res.status(gate.status).json(gate.body); }
    }
    const cancelled: string[] = [];
    let apple: boolean | undefined;
    const deps = liveWebDeleteDeps({ onCancelled: (ids) => cancelled.push(...ids) });
    if (deps.closeShop) {
      const close = deps.closeShop;
      deps.closeShop = async uid => {
        deletingUser = uid;
        const closed = await close(uid);
        if (closed.ok) apple = await appleStateOf(uid);
        return closed;
      };
    }
    // AUTH_OUTAGE_503=1 only: the caller is checked the way every other web-app route checks it (callerFrom), which tells "the sign-in service could not be asked" from
    // "this token is not valid". deleteAccount answers 401 for both and is shared with /api/ios/delete-account, which must not change, so the outage is remembered here.
    // The check is deleteAccount's first step: when it fails, nothing has been done to the account.
    let outage: unknown = null;
    if (authOutage503On()) {
      deps.getUser = async (jwt) => {
        try { const who = await callerFrom(`Bearer ${jwt}`); return who ? { id: who.id } : null; }
        catch (e) { if (isAuthUnavailable(e)) outage = e; throw e; }
      };
    }
    const r = await deleteAccount(req.headers?.authorization, deps);
    if (r.status === 401 && outage && authOutage(res, outage)) return;
    if (r.status !== 200 && deletingUser) await resumeAfterFailedDelete(deletingUser);
    if (r.status === 200) return res.status(200).json({ ...r.body, outcome: { cardPlanCanceled: cancelled.length > 0, ...(apple === undefined ? {} : { appleSubscriptionActive: apple }) } });
    return res.status(r.status).json(r.body);
  } catch (e: any) {
    if (authOutage(res, e)) return;
    if (deletingUser) await resumeAfterFailedDelete(deletingUser).catch(() => {});
    console.error('[web-app/delete-account] handler error:', e?.message || e);
    return res.status(500).json({ error: 'delete-failed' });
  }
}
