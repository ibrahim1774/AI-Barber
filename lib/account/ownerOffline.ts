// OWNER_OFFLINE_NOT_ENDED (H2; read as === '1', default off). "Take my website offline" stamps removed_at and taken_down_at on the Apple
// purchase, and taken_down_at is also how a lapse closes the gates, so every "has the plan ended?" answer read it as ended while Apple still
// billed it. With the switch on, a purchase the owner took offline counts as ended only once the subscription itself has ended (refunded, or
// expired over an hour ago). The gates are NOT changed (lib/ios/lapse.ts purchaseLive): taking the site offline still pauses Bookings and Store.
// Switch off: nothing reads this, every answer is exactly as before.
import { isLapsed } from '../ios/lapse.js';
import { tierOf } from '../ios/tiers.js';

export const ownerOfflineNotEndedOn = (env: Record<string, string | undefined> = process.env): boolean => env.OWNER_OFFLINE_NOT_ENDED === '1';

/**
 * The owner took this purchase's site offline and the subscription has not ended: removed_at set, not refunded, one of the six site products,
 * and the stored expiry not lapsed (expired at least an hour ago: lib/ios/lapse.ts isLapsed, the rule an ended Sandbox purchase uses). Apple
 * renewals still move expires_at on such a row (notifications do not skip it). No stored expiry: not lapsed.
 */
export function offlineByOwnerStillPaid(p: { removed_at?: string | null; revoked_at: string | null; product_id: string | null; expires_at?: string | null }, now: number): boolean {
  return !!p.removed_at && !p.revoked_at && tierOf(p.product_id) != null && !isLapsed({ expires_at: p.expires_at ?? null, revoked_at: p.revoked_at }, now);
}
