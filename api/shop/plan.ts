import type { VercelRequest, VercelResponse } from '@vercel/node';
import { endpoint, readBody, setCors } from '../../lib/bookings/http.js';
import { getPlan, livePlanDeps, refreshPlan, type PlanDeps } from '../../lib/ios/planFlow.js';
import { nativeBuild, unpaidDraftAllowed, unpaidDraftShareOn } from '../../lib/account/siteMode.js';

// Owner only (Authorization: Bearer <Supabase access token>).
// GET -> the plan (the shop's purchase, or with no shop the caller's own newest active purchase): { linked, tier, entitlements, active, expiresAt,
// takenDownAt, revoked, purchaseAccount: 'self'|'other'|null }.
// POST { transactionId } -> right after a purchase or upgrade: verify with Apple (the latest
// product), record it, link (or relink) the shop to it when Apple says it is active (409
// purchase-in-use under setup's rules), then the GET body. Per-user write limit (429).
// UNPAID_DRAFT_SHARE=1 and X-PB-Build: the GET may also say `capabilities.unpaidWebDraft: true` (lib/ios/planFlow.ts), never while the draft route is off
// (unpaidDraftAllowed checks WEB_APP_CHECKOUT and WEB_APP_RELIABILITY first). Otherwise the deps are exactly livePlanDeps().
const getDeps = (req: VercelRequest): PlanDeps => {
  const deps = livePlanDeps();
  if (!unpaidDraftShareOn() || !nativeBuild(req)) return deps;
  // getPlan asks only when the plan answer's kind is 'neither', so that kind is reused here (no second kind read).
  return { ...deps, unpaidWebDraft: (uid) => unpaidDraftAllowed(req, uid, { kind: async () => 'neither' }) };
};
const get = endpoint('GET', (req) => getPlan(req.headers.authorization, getDeps(req)), { tag: 'shop/plan' });
const post = endpoint('POST', (req) => refreshPlan(req.headers.authorization, readBody(req), livePlanDeps()), { tag: 'shop/plan' });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'POST') return post(req, res);
  if (req.method === 'OPTIONS') {
    setCors(res, 'GET,POST');
    return res.status(200).end();
  }
  return get(req, res);
}
