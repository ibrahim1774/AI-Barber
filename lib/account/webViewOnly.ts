// Web view-only for Apple accounts (Wave W2, server half). Switch WEB_APPLE_VIEW_ONLY, read as === '1', default off.
// Off: no route reads anything new and every answer is byte-identical to before. Only kind 'apple' is ever view-only:
// 'mixed', 'web' and 'neither' always get null. The plan's legacy site_owners lookup (aibarber.org customers) runs with the switch on, but never changes the result.
import { sbRest } from '../webApp/webAppServer.js';
import { accountPlan, defaultKindEnv, livePlanKindDeps, type AccountPlan, type PlanDeps } from './plan.js';
import { accountKindReading, countedApplePurchases, liveKindDeps, stripeModeOf, withoutFree, type AccountKind, type KindDeps, type KindEnv } from './kind.js';
import { unpaidDraftShareOn } from './siteMode.js';
import type { Tier } from '../ios/tiers.js';

export const webViewOnlyOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_APPLE_VIEW_ONLY === '1';

/** The `viewOnly` field of /api/web-app/me (contract section 6e). */
export interface ViewOnly {
  reason: 'apple';
  site: { slug: string; url: string } | null;
  planActive: boolean;
  tier: Tier | null;
  cardPlan: boolean;
  oldDraft: boolean;
}

export interface ViewOnlyDeps extends PlanDeps {
  /** A web_app_drafts row exists for the account in this Stripe mode. */
  oldDraft(uid: string, mode: 'live' | 'test'): Promise<boolean>;
  /** UNPAID_DRAFT_SHARE=1 only: the account's web_app_drafts row in this Stripe mode (its updated_at), null when there is none. */
  draftRow?(uid: string, mode: 'live' | 'test'): Promise<{ updatedAt: string | null } | null>;
}

export function liveViewOnlyDeps(): ViewOnlyDeps {
  return {
    ...livePlanKindDeps(),
    oldDraft: async (uid, mode) => (((await sbRest(`web_app_drafts?user_id=eq.${encodeURIComponent(uid)}&environment=eq.${mode}&select=user_id&limit=1`)) ?? []) as any[]).length > 0,
    draftRow: async (uid, mode) => {
      const r = (((await sbRest(`web_app_drafts?user_id=eq.${encodeURIComponent(uid)}&environment=eq.${mode}&select=updated_at&limit=1`)) ?? []) as any[])[0];
      return r ? { updatedAt: typeof r.updated_at === 'string' ? r.updated_at : null } : null;
    },
  };
}

/**
 * UNPAID_DRAFT_SHARE=1: with the share, the phone published the shared draft itself, so a draft saved no later than the Apple publish holds nothing
 * unpublished. oldDraft is then false when the draft's updated_at is not later than the published_at of the purchase holding the Apple address
 * (DECISION reading: on Production only Production rows). No draft row: false (as today). Anything that cannot be compared: true (today's answer).
 */
async function sharedOldDraft(site: { slug: string }, uid: string, env: KindEnv, deps: Required<Pick<ViewOnlyDeps, 'draftRow' | 'applePurchases'>>): Promise<boolean> {
  const row = await deps.draftRow(uid, stripeModeOf(env));
  if (!row) return false;
  const draftAt = Date.parse(row.updatedAt ?? '');
  const published = countedApplePurchases(await deps.applePurchases(uid), env)
    .filter((p) => p.site_slug === site.slug).map((p) => Date.parse(p.published_at ?? '')).filter(Number.isFinite);
  if (!Number.isFinite(draftAt) || !published.length) return true;
  return draftAt > Math.max(...published);
}

/** null unless the account's kind is 'apple'. Throws on a lookup error (callers decide: /me leaves the field out). */
export async function viewOnlyOf(uid: string, env: KindEnv = defaultKindEnv(), deps: ViewOnlyDeps = liveViewOnlyDeps()): Promise<ViewOnly | null> {
  return viewOnlyFromPlan(await accountPlan(uid, env, deps), uid, env, deps);
}

/** The same answer from a plan the caller already has (so /me with ACCOUNT_PLAN_V2 also on reads the plan once). */
export async function viewOnlyFromPlan(plan: AccountPlan, uid: string, env: KindEnv = defaultKindEnv(), deps: Pick<ViewOnlyDeps, 'oldDraft'> & Partial<Pick<ViewOnlyDeps, 'draftRow' | 'applePurchases'>> = liveViewOnlyDeps()): Promise<ViewOnly | null> {
  if (plan.kind !== 'apple') return null;
  // UNPAID_DRAFT_SHARE=1 (off: today's read exactly): a draft the phone shared and then published through the App Store is not an "old draft".
  const { draftRow, applePurchases } = deps;
  const oldDraft = unpaidDraftShareOn() && plan.site && draftRow && applePurchases
    ? await sharedOldDraft(plan.site, uid, env, { draftRow, applePurchases })
    : await deps.oldDraft(uid, stripeModeOf(env));
  return {
    reason: 'apple',
    site: plan.site ? { slug: plan.site.slug, url: plan.site.url } : null,
    planActive: !plan.holderPurchaseEnded,
    tier: plan.tier,
    cardPlan: plan.appleAlsoPaysCard,
    oldDraft,
  };
}

/** The account's kind for the draft, domain and publish guards: the lean kind reading (not the full plan). Throws on a lookup error.
 *  Free is never read: Free cannot change whether an account is 'apple' (apple is decided first), so FREE_IS_WEB=1 adds no read and no failure point. */
export async function webKindOf(uid: string, env: KindEnv = defaultKindEnv(), deps: KindDeps = liveKindDeps()): Promise<AccountKind> {
  return (await accountKindReading(uid, env, withoutFree(deps))).kind;
}
