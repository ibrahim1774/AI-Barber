// Site mode (one-account plan, lane C2). Who may use the account draft store and the drafted publish from a native app.
//   'account'  : kind 'web' AND the switch covers the user. The phone uses the draft store and the account publish.
//   'web-only' : kind 'web' and NOT covered (including when ACCOUNT_DRAFTS_IOS is fully off): a web account is never 'device'.
//   'device'   : everything else (apple, mixed, neither). Never 'account' for those.
// Switch: ACCOUNT_DRAFTS_IOS = 'allowlist' (with ACCOUNT_DRAFTS_IOS_USERS, comma-separated user ids) | 'all' | anything else = off.
// The kind is the DECISION reading of lib/account/kind.ts. siteModeOf THROWS on a lookup failure (and when the Stripe key cannot decide the
// environment): a native caller then fails closed (503), never falls through to device behaviour for a web account.
// A request counts as native only when the X-PB-Build header is present (nativeBuild); browsers never send it.
// UNPAID_DRAFT_SHARE=1 (default off) adds one exception for the draft GET/PUT only, while the mode stays 'device': see unpaidDraftAllowed.
import type { AccountKind } from './kind.js';
import { sbRest } from '../webApp/webAppServer.js';
import { keyMode } from '../webApp/stripeCore.js';

export type SiteMode = 'device' | 'account' | 'web-only';
/** What GET /api/shop/plan can say: a SiteMode, or 'unknown' when ACCOUNT_PLAN_V2 is on and the account lookup failed. siteModeOf and siteModeFromKind never return 'unknown'. */
export type PlanSiteMode = SiteMode | 'unknown';

export function accountDraftsCovers(uid: string, env: Record<string, string | undefined> = process.env): boolean {
  const v = env.ACCOUNT_DRAFTS_IOS;
  if (v === 'all') return true;
  if (v === 'allowlist') return (env.ACCOUNT_DRAFTS_IOS_USERS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(uid.toLowerCase());
  return false;
}

/** Pure. */
export function siteModeFromKind(kind: AccountKind, uid: string, env: Record<string, string | undefined> = process.env): SiteMode {
  if (kind !== 'web') return 'device';
  // `account` only when the draft engine is really usable for a native caller (draft engine, web checkout and the account routes all on); otherwise `web-only`.
  return accountDraftsCovers(uid, env) && draftEngineUsable(env) ? 'account' : 'web-only';
}
/** reliabilityOn() && webAppCheckoutOn() && entitlements on, read from `env`. */
export const draftEngineUsable = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_APP_RELIABILITY === '1' && env.WEB_APP_CHECKOUT === '1' && env.WEB_APP_ENTITLEMENTS === '1';

/** The DECISION kind siteModeOf reads by default (lib/account/kind.ts accountKind with this deployment's environment; Free counts with FREE_IS_WEB=1). Throws on a lookup failure. */
async function liveAccountKind(uid: string): Promise<AccountKind> {
  const [{ accountKind }, { defaultKindEnv }] = await Promise.all([import('./kind.js'), import('./plan.js')]);
  return accountKind(uid, defaultKindEnv());
}

export async function siteModeOf(uid: string, deps: { kind?(uid: string): Promise<AccountKind>; env?: Record<string, string | undefined> } = {}): Promise<SiteMode> {
  const kind = deps.kind ? await deps.kind(uid) : await liveAccountKind(uid);
  return siteModeFromKind(kind, uid, deps.env);
}

/** The X-PB-Build header (any case), trimmed; null when absent or empty. */
export function nativeBuild(req: { headers?: Record<string, unknown> }): string | null {
  const v = req?.headers?.['x-pb-build'];
  const s = (Array.isArray(v) ? v[0] : v);
  return typeof s === 'string' && s.trim() ? s.trim() : null;
}

export type NativeGate = { status: 403 | 503; body: { error: string } };
/**
 * Draft GET/PUT and the drafted publish: a native caller whose mode is not 'account' is refused (403 not-account-mode); a lookup failure
 * is 503. A request without the header returns null at once and reads NOTHING.
 */
export async function nativeModeGate(req: { headers?: Record<string, unknown> }, uid: string, deps?: Parameters<typeof siteModeOf>[1]): Promise<NativeGate | null> {
  if (!nativeBuild(req)) return null;
  try {
    return (await siteModeOf(uid, deps)) === 'account' ? null : { status: 403, body: { error: 'not-account-mode' } };
  } catch (e: any) {
    console.error('[site mode] lookup failed for a native caller (refusing):', e?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }
}

/**
 * UNPAID_DRAFT_SHARE (read as === '1', default off): an unpaid account that STARTED on the web shares its one web draft with the phone, which stays in
 * 'device' mode (Apple paywall and /api/ios/publish unchanged). Off: nothing below is read and every route answers exactly as before.
 */
export const unpaidDraftShareOn = (env: Record<string, string | undefined> = process.env): boolean => env.UNPAID_DRAFT_SHARE === '1';
/**
 * The draft route's own on-switches, read from `env`: api/web-app/draft.ts answers 404 not_found before anything else unless webAppCheckoutOn() && reliabilityOn()
 * (WEB_APP_CHECKOUT and WEB_APP_RELIABILITY both '1'). The share is never offered while the route that serves it is off.
 */
export const draftRouteOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_APP_CHECKOUT === '1' && env.WEB_APP_RELIABILITY === '1';

/** What unpaidDraftAllowed reads. Each reader throws on a lookup error (the gate then answers false). */
export interface UnpaidDraftDeps {
  /** The DECISION kind (the reading siteModeOf uses). Default: the live one. */
  kind?(uid: string): Promise<AccountKind>;
  /** A web_app_drafts row of the account in this deployment's Stripe mode. */
  hasDraft?(uid: string): Promise<boolean>;
  /**
   * Any ios_purchases row tied to the account, in any state, among the rows the DECISION kind counts (lib/account/kind.ts countedApplePurchases):
   * a Production deployment (live key) counts Production rows only, so a Sandbox purchase never changes a production answer; a test key counts
   * Production and Sandbox rows.
   */
  hasApplePurchase?(uid: string): Promise<boolean>;
  /** Any site_owners row of the account (legacy aibarber.org, or a web-app publish). */
  hasSiteOwner?(uid: string): Promise<boolean>;
  env?: Record<string, string | undefined>;
}

const encId = encodeURIComponent;
const anyRow = async (path: string): Promise<boolean> => (((await sbRest(path)) ?? []) as unknown[]).length > 0;
/** The draft store's environment (lib/webApp/reliability.ts modeOf: the Stripe key's mode); throws when the key cannot decide it. */
const draftMode = (): 'live' | 'test' => {
  const mode = keyMode(process.env.STRIPE_WEBAPP_SECRET_KEY);
  if (!mode) throw new Error('web billing mode missing');
  return mode;
};
/** The ios_purchases environments the DECISION kind counts for this Stripe mode (the same rule as countedApplePurchases), as a PostgREST filter. */
const countedAppleEnvironments = (mode: 'live' | 'test'): string => (mode === 'live' ? 'eq.Production' : 'in.(Production,Sandbox)');
const liveUnpaidDraftDeps = {
  hasDraft: (uid: string) => anyRow(`web_app_drafts?user_id=eq.${encId(uid)}&environment=eq.${draftMode()}&select=user_id&limit=1`),
  hasApplePurchase: (uid: string) => anyRow(`ios_purchases?user_id=eq.${encId(uid)}&environment=${countedAppleEnvironments(draftMode())}&select=original_transaction_id&limit=1`),
  hasSiteOwner: (uid: string) => anyRow(`site_owners?user_id=eq.${encId(uid)}&select=slug&limit=1`),
};

/**
 * May this native caller read and write its web draft although it is not in account mode? True only when ALL hold: UNPAID_DRAFT_SHARE=1; the
 * request carries X-PB-Build; the draft route is on (draftRouteOn: WEB_APP_CHECKOUT and WEB_APP_RELIABILITY, else that route is 404 and the plan
 * answer must not offer the share); the kind is exactly 'neither'; the account has a web_app_drafts row in this Stripe mode (it started on the web: a
 * phone-only account never gets a draft row); no ios_purchases row of any state is tied to it among the rows the DECISION kind counts (on a live
 * key Production rows only: a Sandbox row never changes a production answer); no site_owners row. The switches and the header are checked before
 * anything is read. Any failed read answers false (the caller keeps today's 403).
 */
export async function unpaidDraftAllowed(req: { headers?: Record<string, unknown> }, uid: string, deps: UnpaidDraftDeps = {}): Promise<boolean> {
  if (!unpaidDraftShareOn(deps.env) || !nativeBuild(req) || !draftRouteOn(deps.env)) return false;
  try {
    if ((await (deps.kind ?? liveAccountKind)(uid)) !== 'neither') return false;
    const [draft, apple, owner] = await Promise.all([
      (deps.hasDraft ?? liveUnpaidDraftDeps.hasDraft)(uid),
      (deps.hasApplePurchase ?? liveUnpaidDraftDeps.hasApplePurchase)(uid),
      (deps.hasSiteOwner ?? liveUnpaidDraftDeps.hasSiteOwner)(uid),
    ]);
    return draft === true && apple === false && owner === false;
  } catch (e: any) {
    console.error('[site mode] unpaid draft lookup failed (refusing):', e?.message || e);
    return false;
  }
}

/**
 * GET/PUT /api/web-app/draft only (never the publish or kept-copy routes): nativeModeGate plus the UNPAID_DRAFT_SHARE exception.
 * Switch off or no header: exactly nativeModeGate(req, uid), nothing more read. On: only a 403 not-account-mode for a caller whose kind is exactly
 * 'neither' can be lifted, and only when unpaidDraftAllowed says so (`unpaid: true`, `refuse: null`). Account mode, a 503 and every other refusal
 * are nativeModeGate's own answers. The kind is read once and shared with the unpaid check.
 */
export async function nativeDraftGate(req: { headers?: Record<string, unknown> }, uid: string, deps: { kind?(uid: string): Promise<AccountKind>; unpaid?: UnpaidDraftDeps } = {}): Promise<{ refuse: NativeGate | null; unpaid: boolean }> {
  if (!unpaidDraftShareOn(deps.unpaid?.env) || !nativeBuild(req)) return { refuse: await nativeModeGate(req, uid, deps.kind ? { kind: deps.kind } : undefined), unpaid: false };
  const seen: { kind?: AccountKind } = {};
  const read = deps.kind ?? liveAccountKind;
  const refuse = await nativeModeGate(req, uid, { kind: async (u) => (seen.kind = await read(u)) });
  if (!refuse || refuse.status !== 403 || refuse.body.error !== 'not-account-mode' || seen.kind !== 'neither') return { refuse, unpaid: false };
  return (await unpaidDraftAllowed(req, uid, { ...deps.unpaid, kind: async () => 'neither' })) ? { refuse: null, unpaid: true } : { refuse, unpaid: false };
}

/**
 * /api/web-app/delete-account: a native caller (X-PB-Build) whose mode is 'account' or 'web-only' (a web account) may delete through the web route; a
 * 'device' caller keeps /api/ios/delete-account and is refused here (403 not-account-mode). No header: null at once, nothing read. Lookup failure: 503.
 */
export async function nativeDeleteGate(req: { headers?: Record<string, unknown> }, uid: string, deps?: Parameters<typeof siteModeOf>[1]): Promise<NativeGate | null> {
  if (!nativeBuild(req)) return null;
  try {
    return (await siteModeOf(uid, deps)) === 'device' ? { status: 403, body: { error: 'not-account-mode' } } : null;
  } catch (e: any) {
    console.error('[site mode] lookup failed for a native delete (refusing):', e?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }
}

/** The account kind for the OLD iOS routes: an undecidable environment (missing or unknown Stripe key) reads as 'neither' (device), logged; never a 503 for an Apple-only caller. */
export async function oldRouteKind(uid: string, opts: { ignoreFree?: boolean } = {}): Promise<AccountKind> {
  const [{ accountKind, freeIsWebOn, liveKindDeps, withoutFree }, { defaultKindEnv }] = await Promise.all([import('./kind.js'), import('./plan.js')]);
  let env;
  try { env = defaultKindEnv(); } catch (e: any) { console.error('[site mode] environment unknown, treating the caller as device on the old route:', e?.message || e); return 'neither'; }
  // ignoreFree (the request names a transaction): Free alone is not a web account here; only a published address or a card plan is. Switch off: the call is exactly as before.
  return opts.ignoreFree && freeIsWebOn() ? accountKind(uid, env, withoutFree(liveKindDeps())) : accountKind(uid, env);
}

/** The 1.2 app's single-route mode: ACCOUNT_PLAN_V2=1 AND X-PB-Build. Anything else keeps today's behaviour exactly (no new fields, no new reads). */
export const nativeSingleRoute = (req: { headers?: Record<string, unknown> }): boolean => process.env.ACCOUNT_PLAN_V2 === '1' && !!nativeBuild(req);

export type OldRouteGate = { status: 409 | 503; body: { error: string } };
/**
 * /api/ios/publish and /api/ios/site (Restore): a caller WITH X-PB-Build whose mode is not 'device' (account or web-only) must use the account publish (409
 * use-account-publish). No header: null at once, nothing read (builds 55 and 1.1 send none). No or invalid token: null (the flow answers 401).
 * A lookup failure for a native caller: 503.
 */
export async function oldRouteGate(req: { headers?: Record<string, unknown> }, userOf: (token: string) => Promise<{ id: string } | null>, deps?: Parameters<typeof siteModeOf>[1], body?: unknown): Promise<OldRouteGate | null> {
  if (!nativeBuild(req)) return null;
  // Active ONLY with ACCOUNT_PLAN_V2=1, the switch that makes the plan answer carry siteMode: the 1.2 app always sends the header, and with the switch
  // off it believes it is in device mode, so these routes must answer exactly as they do for a header-less call (no kind read, no refusal, no 503).
  if (process.env.ACCOUNT_PLAN_V2 !== '1') return null;
  try {
    const h = req.headers?.authorization;
    const token = (Array.isArray(h) ? h[0] : h);
    const t = typeof token === 'string' ? token.replace(/^Bearer\s+/i, '').trim() : '';
    if (!t) return null;
    const user = await userOf(t);
    if (!user?.id) return null;
    // Both 'account' and 'web-only' come from kind web: a web account never uses the old route.
    // The kind is decided WITHOUT defaultKindEnv() being able to 503 an Apple-only caller: a missing or unknown Stripe key makes the environment
    // undecidable, and then the caller is treated as device on these OLD routes only (logged). Any other failed read is still a 503.
    // A request that names a transaction (publish, restore) may be the first call that ties a fresh purchase: a Free account with no site must reach the tie logic (as on
    // origin/main), not be refused after paying. Free alone is ignored for it (FREE_IS_WEB only); a real web account (address or card plan) is still refused.
    const named = typeof (body as { transactionId?: unknown } | null)?.transactionId === 'string' && !!(body as { transactionId: string }).transactionId.trim();
    const kind = deps?.kind ?? ((uid: string) => oldRouteKind(uid, { ignoreFree: named }));
    return (await siteModeOf(user.id, { ...deps, kind })) !== 'device' ? { status: 409, body: { error: 'use-account-publish' } } : null;
  } catch (e: any) {
    console.error('[site mode] lookup failed for a native caller on the old route (refusing):', e?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }
}
