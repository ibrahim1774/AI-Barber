import { createClient } from '@supabase/supabase-js';
import { liveRemoveDeps } from './removeSiteLive.js';

// In-app account deletion (App Store guideline 5.1.1(v)).
// Only the bearer token decides whose data is deleted. Order matters:
//   1. every site the account owns is taken down (offline page, taken_down_at); if ANY takedown
//      fails nothing else is deleted and the call answers 500 (the app keeps the account and can retry);
//   2. then each site's custom domain is released and its stored copy + photos are deleted;
//   3. then the legacy sites rows and the auth user. users_profile cascades from auth.users and
//      ios_purchases.user_id is ON DELETE SET NULL (the purchase row survives, so the slug stays
//      reserved and the subscription keeps working in Apple's eyes).
// Every step is idempotent, so a retry after a partial failure finishes the job. The lapse sweep
// cannot bring a deleted site back: its restore path needs the stored copy, which step 2 deletes.
import { purge, takeDown, type RemovableSite } from './removeSite.js';
import { liveCloseShop, type ClosureResult } from './closeShop.js';
import { deleteDraftPhotosOn, liveDeleteAccountDraftPhotos } from './draftPhotos.js';
import { connectToRevoke, deleteRevokesConnectOn, liveConnectRevokeDeps, revokeConnect } from './revokeConnect.js';

export interface DeleteAccountDeps {
  getUser(jwt: string): Promise<{ id: string } | null>;
  /** Every iOS purchase of this account that is bound to a site slug. */
  listSites(userId: string): Promise<RemovableSite[]>;
  takeDown(site: RemovableSite): Promise<void>;
  purge(site: RemovableSite): Promise<void>;
  deleteSites(userId: string): Promise<void>;
  deleteUser(userId: string): Promise<void>;
  /** True while an unfinished business move names this account as the previous owner (its data is still being moved). */
  moveInProgress?(userId: string): Promise<boolean>;
  /**
   * Cancels the account's upcoming bookings and open orders (customers are emailed, card money refunded
   * through the existing paths) BEFORE anything is taken down or deleted. { ok: false } = retry later.
   */
  closeShop?(userId: string): Promise<ClosureResult>;
  /** H25 (DELETE_DRAFT_PHOTOS=1 only): delete the account's own draft photo folders (lib/ios/draftPhotos.ts); `purgedSlugs`: the sites this delete purged. Throws on a failure; absent = skipped. */
  deleteDraftPhotos?(userId: string, purgedSlugs: string[]): Promise<void>;
  /**
   * H113 (DELETE_REVOKES_CONNECT=1 only; both absent otherwise, lib/ios/revokeConnect.ts): read before the account is deleted (its shop goes with it), only after a
   * closure with nothing owed: the shop's connected Stripe account to revoke, or null to keep access. A failure is logged and keeps access; it never fails the delete.
   */
  connectToRevoke?(userId: string): Promise<string | null>;
  /** H113: after the account is deleted, drop the platform's Stripe Connect access to that account. Best effort: a failure is logged, the answer is unchanged. */
  revokeConnect?(accountId: string): Promise<void>;
}

/**
 * H113 review round 1: the app gives the whole delete 30 s, so the Stripe Connect steps (best effort, switch on only) get short caps. The read
 * before the account is deleted waits at most REVOKE_READ_WAIT_MS (slower: access kept, the delete goes on); the revoke after it at most
 * REVOKE_WAIT_MS before the answer (lib/ios/revokeConnect.ts aborts its own work at REVOKE_BUDGET_MS, a little sooner).
 */
export const REVOKE_READ_WAIT_MS = 2_000;
export const REVOKE_WAIT_MS = 3_000;

/** `work` within `ms`, else a rejection (the work itself is left to finish or fail on its own). */
async function within<T>(work: () => Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(work),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** The closure part of a failed delete's answer (H109). */
export interface ClosureDone {
  shopPaused: boolean;
  bookingsCancelled: number;
  ordersCancelled: number;
  needsRefund: string[];
  notCancelled: string[];
  /** H135: the only reason this call stopped is that more is left than one call handles (CLOSE_CAP per lane): call again at once. */
  moreRemaining?: true;
  /** DELETE_CLOSURE_V2 only (H110, review round 3): the closure finished and needsRefund is the whole list of who is still owed (ClosureOk.needsRefundAll). */
  needsRefundAll?: true;
}

/**
 * H109, only added: a delete that fails AFTER the shop closure did something says what it did, so the app can tell the owner that
 * customers were already told and the booking page and store are switched off. `{}` when the closure did nothing (no shop, a failed
 * lookup or pause, no closure at all): that answer is exactly as before.
 */
function closureDone(c: Partial<ClosureResult> | null | undefined): { closure?: ClosureDone } {
  if (!c || typeof c !== 'object') return {};
  const needsRefund = Array.isArray(c.needsRefund) ? c.needsRefund : [];
  const notCancelled = Array.isArray(c.notCancelled) ? c.notCancelled : [];
  const bookingsCancelled = c.bookingsCancelled ?? 0;
  const ordersCancelled = c.ordersCancelled ?? 0;
  const all = c.ok === true && c.needsRefundAll === true; // only a finished closure reads the whole list (DELETE_CLOSURE_V2)
  if (!(c.shopPaused === true || bookingsCancelled || ordersCancelled || needsRefund.length || notCancelled.length || all)) return {};
  const more = c.ok === false && (c as { reason?: string }).reason === 'more-remaining';
  return { closure: {
    shopPaused: c.shopPaused === true, bookingsCancelled, ordersCancelled, needsRefund, notCancelled,
    ...(more ? { moreRemaining: true as const } : {}), ...(all ? { needsRefundAll: true as const } : {}),
  } };
}

export async function deleteAccount(
  authorization: string | undefined,
  deps: DeleteAccountDeps,
): Promise<{ status: 200 | 401 | 409 | 500; body: object }> {
  const m = typeof authorization === 'string' ? /^Bearer\s+(\S+)\s*$/i.exec(authorization) : null;
  if (!m) return { status: 401, body: { error: 'unauthorized' } };

  let user: { id: string } | null = null;
  try {
    user = await deps.getUser(m[1]);
  } catch {
    user = null;
  }
  if (!user?.id) return { status: 401, body: { error: 'unauthorized' } };

  // The business of this account is mid-move to another account: deleting now would cascade-delete it.
  try {
    if (deps.moveInProgress && (await deps.moveInProgress(user.id))) return { status: 409, body: { error: 'move-in-progress' } };
  } catch (e: any) {
    console.error('[ios/delete-account] move check failed:', e?.message || e);
    return { status: 500, body: { error: 'delete-failed' } };
  }

  // Customers with upcoming bookings or open orders are cancelled and told first. If that cannot
  // finish, nothing at all is taken down or deleted and the app retries.
  let closure: ClosureResult | null = null;
  if (deps.closeShop) {
    try {
      closure = await deps.closeShop(user.id);
    } catch (e: any) {
      console.error('[ios/delete-account] closing the shop failed:', e?.message || e);
      // A step after the closure threw (the card plan cancel): the error carries the closure's result (lib/webApp/deleteAccount.ts).
      return { status: 500, body: { error: 'delete-failed', retryable: true, ...closureDone(e?.closure) } };
    }
    if (!closure.ok) return { status: 500, body: { error: 'delete-failed', retryable: true, ...closureDone(closure) } };
  }

  let revokeAccount: string | null = null;
  try {
    const sites = await deps.listSites(user.id);
    // 1. Take every site down first; surface failures before anything is deleted.
    const failed: string[] = [];
    for (const s of sites) {
      try {
        await deps.takeDown(s);
      } catch (e: any) {
        console.error(`[ios/delete-account] takedown failed for ${s.site_slug}:`, e?.message || e);
        failed.push(String(s.site_slug));
      }
    }
    if (failed.length) return { status: 500, body: { error: 'delete-failed', ...closureDone(closure) } };
    // 2. Then delete their content and release their domains.
    for (const s of sites) await deps.purge(s);
    // 2b. DELETE_DRAFT_PHOTOS=1 (H25): the draft photo folders, while the rows that name them still exist. Absent with the switch off.
    if (deps.deleteDraftPhotos) await deps.deleteDraftPhotos(user.id, sites.map((s) => s.site_slug).filter((s): s is string => typeof s === 'string' && !!s));
    // 2c. DELETE_REVOKES_CONNECT=1 (H113): which connected Stripe account to revoke, read while the shop still exists, and only when the closure left nothing owed.
    if (deps.connectToRevoke && deps.revokeConnect && closure?.ok === true && closure.needsRefund.length === 0 && closure.notCancelled.length === 0) {
      const uid = user.id;
      try { revokeAccount = await within(() => deps.connectToRevoke!(uid), REVOKE_READ_WAIT_MS); } catch (e: any) { console.error('[ios/delete-account] Stripe Connect lookup failed (access kept):', e?.message || e); }
    }
    // 3. Then the account.
    await deps.deleteSites(user.id);
    await deps.deleteUser(user.id);
  } catch (e: any) {
    console.error('[ios/delete-account] failed:', e?.message || e);
    return { status: 500, body: { error: 'delete-failed', ...closureDone(closure) } };
  }
  // 4. H113: the account is gone, so its shop is too: drop the platform's access to the barber's own Stripe account. Never changes the answer.
  //    Capped (REVOKE_WAIT_MS): the account is already gone, so the answer never waits long on this.
  if (revokeAccount && deps.revokeConnect) {
    const account = revokeAccount;
    try { await within(() => deps.revokeConnect!(account), REVOKE_WAIT_MS); } catch (e: any) { console.error(`[ios/delete-account] Stripe Connect revoke of ${account} failed or not confirmed (check it by hand):`, e?.message || e); }
  }
  // DELETE_CLOSURE_V2 (review round 3): with needsRefundAll the summary is sent even when it is all zeros and empty lists, so the app
  // knows nobody is still owed and drops what earlier answers listed.
  if (closure && (closure.bookingsCancelled || closure.ordersCancelled || closure.needsRefund.length || closure.notCancelled.length || (closure.ok && closure.needsRefundAll))) {
    const { ok: _ok, shopPaused: _paused, ...summary } = closure;
    return { status: 200, body: { deleted: true, ...summary } };
  }
  return { status: 200, body: { deleted: true } };
}

export function liveDeleteDeps(): DeleteAccountDeps {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('missing Supabase configuration');
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const remove = liveRemoveDeps();
  return {
    async getUser(jwt) {
      const { data, error } = await admin.auth.getUser(jwt);
      if (error || !data?.user) return null;
      return { id: data.user.id };
    },
    async listSites(userId) {
      const { data, error } = await admin
        .from('ios_purchases')
        .select('original_transaction_id, site_slug, environment, published_at')
        .eq('user_id', userId)
        .not('site_slug', 'is', null);
      if (error) throw new Error(error.message);
      return (data ?? []) as RemovableSite[];
    },
    closeShop: liveCloseShop(),
    // H25: only with the switch on (off: the key is absent and nothing new runs).
    ...(deleteDraftPhotosOn() ? { deleteDraftPhotos: async (userId: string, purgedSlugs: string[]) => { await liveDeleteAccountDraftPhotos(userId, purgedSlugs); } } : {}),
    // H113: only with the switch on (off: both keys are absent and nothing new runs).
    ...(deleteRevokesConnectOn() ? (() => {
      const c = liveConnectRevokeDeps();
      return { connectToRevoke: (userId: string) => connectToRevoke(userId, c), revokeConnect: async (accountId: string) => { await revokeConnect(accountId, c); } };
    })() : {}),
    takeDown: (site) => takeDown(site, remove),
    purge: (site) => purge(site, remove),
    async deleteSites(userId) {
      const { error } = await admin.from('sites').delete().eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
    async moveInProgress(userId) {
      const { liveMoveIntents, moveInProgressFrom } = await import('./moveIntent.js');
      const { supabasePurchases } = await import('./purchases.js');
      const purchases = supabasePurchases();
      return moveInProgressFrom(userId, liveMoveIntents(), (otid) => purchases.get(otid));
    },
    async deleteUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw new Error(error.message);
    },
  };
}
