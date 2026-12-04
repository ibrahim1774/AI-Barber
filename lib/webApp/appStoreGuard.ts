// Does this account already pay (or is it still tied) through the iOS App Store? READ-ONLY: only GETs on
// ab_shops / ios_purchases, never a write. The web side only refuses or warns; it never links to an iOS purchase.
import { purchaseLive, type GateFields } from '../ios/lapse.js';
import { sbRest } from './webAppServer.js';

export type AppStoreState = 'active' | 'linked' | null;
export type IosPurchaseRow = GateFields & { original_transaction_id?: string | null };

/** Live deployments only count Production purchases; test (staging) deployments also count Sandbox ones. */
function counts(row: IosPurchaseRow, mode: 'live' | 'test'): boolean {
  return mode === 'live' ? row.environment === 'Production' : row.environment === 'Production' || row.environment === 'Sandbox';
}

/**
 * Pure decision. `shop` is the caller's ab_shops row, `shopPurchase` the purchase its ios_otid points at,
 * `ownPurchases` every ios_purchases row whose user_id is the caller.
 *  - 'active': some counted purchase is live right now.
 *  - 'linked': the shop has an ios_otid that is not a counted live purchase (lapsed, missing, Sandbox in live): a web payment would not reopen its gates.
 */
export function appStoreStateFrom(
  shop: { ios_otid: string | null } | null,
  shopPurchase: IosPurchaseRow | null,
  ownPurchases: IosPurchaseRow[],
  mode: 'live' | 'test',
  now: number,
): AppStoreState {
  if (ownPurchases.some((p) => counts(p, mode) && purchaseLive(p, now))) return 'active';
  // The gates follow the iOS purchase whenever ios_otid is set (the web plan is never consulted), so ANY link that is not a
  // counted, live purchase (lapsed, missing row, Sandbox under a live key) must block a web payment that could never open them.
  if (shop?.ios_otid) return shopPurchase && counts(shopPurchase, mode) && purchaseLive(shopPurchase, now) ? 'active' : 'linked';
  return null;
}

const COLS = 'original_transaction_id,product_id,environment,expires_at,revoked_at,taken_down_at,site_slug,published_at';
const enc = encodeURIComponent;

/** Live lookup. Throws on a lookup error: the caller decides whether to fail closed (checkout) or open (/me). */
export async function appStoreStateOf(userId: string, mode: 'live' | 'test', now = Date.now(), rest: typeof sbRest = sbRest): Promise<AppStoreState> {
  const shop: { ios_otid: string | null } | null = ((await rest(`ab_shops?owner_id=eq.${enc(userId)}&select=ios_otid&limit=1`)) ?? [])[0] ?? null;
  const shopPurchase: IosPurchaseRow | null = shop?.ios_otid
    ? ((await rest(`ios_purchases?original_transaction_id=eq.${enc(shop.ios_otid)}&select=${COLS}&limit=1`)) ?? [])[0] ?? null
    : null;
  const own: IosPurchaseRow[] = (await rest(`ios_purchases?user_id=eq.${enc(userId)}&select=${COLS}&limit=20`)) ?? [];
  return appStoreStateFrom(shop, shopPurchase, own, mode, now);
}

/**
 * The same reads and the same decision as appStoreStateOf, plus the live counted purchases behind an 'active' answer (the caller's own and the
 * one the shop is tied to). For the owner alert of GUARD_CARD_FIRST (lib/account/cardFirst.ts) only. Throws on a lookup error.
 */
export async function appStoreDetailOf(userId: string, mode: 'live' | 'test', now = Date.now(), rest: typeof sbRest = sbRest): Promise<{ state: AppStoreState; liveOtids: string[] }> {
  const shop: { ios_otid: string | null } | null = ((await rest(`ab_shops?owner_id=eq.${enc(userId)}&select=ios_otid&limit=1`)) ?? [])[0] ?? null;
  const shopPurchase: IosPurchaseRow | null = shop?.ios_otid
    ? ((await rest(`ios_purchases?original_transaction_id=eq.${enc(shop.ios_otid)}&select=${COLS}&limit=1`)) ?? [])[0] ?? null
    : null;
  const own: IosPurchaseRow[] = (await rest(`ios_purchases?user_id=eq.${enc(userId)}&select=${COLS}&limit=20`)) ?? [];
  const live = (p: IosPurchaseRow) => counts(p, mode) && purchaseLive(p, now);
  const ids = new Set<string>();
  for (const p of own) if (p.original_transaction_id && live(p)) ids.add(p.original_transaction_id);
  if (shop?.ios_otid && shopPurchase && live(shopPurchase)) ids.add(shop.ios_otid);
  return { state: appStoreStateFrom(shop, shopPurchase, own, mode, now), liveOtids: [...ids] };
}
