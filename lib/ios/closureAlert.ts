// H110 (DELETE_CLOSURE_V2=1): an account delete's shop closure that ends with customers still owed money (needsRefund) or rows left
// as they were (notCancelled) tells the operator once, by alertOwner (WEB_APP_ALERT_EMAIL; unset = logged). Nobody else is told: the app
// only reads `outcome`, and the closure_refund_owed records in ab_events are read by no code. Ids only: no customer names or emails.
// The owner's email is read while the account still exists (the closure runs before anything is deleted), so the operator can reach them.
// Never throws, and the whole read + alert is capped at 4 s so it can never hold a delete. Called again by a retried closure: over-alerting is fine.
import { alertOwner } from '../webApp/emails.js';
import { emailOfUser } from '../webApp/userExists.js';
import type { ClosureOk } from './closeShop.js';

export interface ClosureAlertDeps {
  email(userId: string): Promise<string | null>;
  alert(subject: string, lines: string[]): Promise<void>;
}

export const liveClosureAlertDeps = (): ClosureAlertDeps => ({ email: (u) => emailOfUser(u), alert: alertOwner });

const CLOSURE_ALERT_TIMEOUT_MS = 4000;

export async function alertClosureOwed(
  userId: string, shopId: string, r: Pick<ClosureOk, 'bookingsCancelled' | 'ordersCancelled' | 'needsRefund' | 'notCancelled'>,
  deps: ClosureAlertDeps = liveClosureAlertDeps(), timeoutMs = CLOSURE_ALERT_TIMEOUT_MS,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      send(userId, shopId, r, deps),
      new Promise<boolean>((resolve) => { timer = setTimeout(() => { console.error('[ios/delete-account] owed alert timed out (ignored)'); resolve(false); }, timeoutMs); }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}

async function send(userId: string, shopId: string, r: Pick<ClosureOk, 'bookingsCancelled' | 'ordersCancelled' | 'needsRefund' | 'notCancelled'>, deps: ClosureAlertDeps): Promise<boolean> {
  try {
    const email = await deps.email(userId).catch(() => null);
    await deps.alert('Account delete: customers still to settle by hand', [
      `user: ${userId}`,
      `owner email: ${email ?? '(unknown)'}`,
      `shop: ${shopId}`,
      `cancelled by this call: ${r.bookingsCancelled} bookings, ${r.ordersCancelled} orders`,
      `paid and NOT refunded automatically (the business must refund them): ${r.needsRefund.join(', ') || '(none)'}`,
      `left as they were, not cancelled: ${r.notCancelled.join(', ') || '(none)'}`,
      `Each owed amount (with the Stripe account and payment intent) is in ab_events, kind closure_refund_owed, payload shop_id ${shopId}, including any from earlier attempts. The rows themselves go with the account.`,
    ]);
    return true;
  } catch (e: any) {
    console.error('[ios/delete-account] owed alert failed (ignored):', e?.message || e);
    return false;
  }
}
