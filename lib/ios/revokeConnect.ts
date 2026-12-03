// H113 (DELETE_REVOKES_CONNECT=1, read as === '1'; off: nothing here runs). A barber's Stripe account is connected to the platform with
// read_write access (Standard account, by OAuth or made by the platform). Deleting the account cascades the shop away but never dropped that
// access. With the switch on, an account delete (every delete route, lib/ios/deleteAccount.ts):
//   1. reads, BEFORE the account is deleted (the shop goes with it), the shop's connected account id, but only when the closure finished with
//      nothing owed (no needsRefund, no notCancelled) and no closure_refund_owed record with money owed names this shop or account (an earlier
//      delete attempt may have let a refund go: support may still have to refund it through the platform, so access is kept);
//   2. AFTER the account is deleted, deauthorizes it (POST connect.stripe.com/oauth/deauthorize), unless another shop still stores it.
// Best effort: a failed read or deauthorize is logged and never changes the delete's answer. When money is owed nothing deauthorizes it later:
// support does it by hand once it is settled. Logs carry ids only.
import type { SupabaseClient } from '@supabase/supabase-js';
import { serviceClient } from '../bookings/repo.js';
import type { FetchLike } from '../bookings/payments.js';

export const deleteRevokesConnectOn = (): boolean => process.env.DELETE_REVOKES_CONNECT === '1';
/** Same as the other Connect calls (lib/bookings/payments.ts STRIPE_TIMEOUT_MS). */
export const DEAUTHORIZE_TIMEOUT_MS = 10_000;
const ACCT = /^acct_\w+$/;
const OWED_READ_MAX = 500;

export interface ConnectRevokeDeps {
  /** The account's own shop (owner), with its stored connected account id. */
  shopOf(userId: string): Promise<{ id: string; stripe_account_id: string | null } | null>;
  /** True when a closure_refund_owed record with money still owed names this shop or this connected account. Throws on a failed read. */
  moneyOwed(shopId: string, accountId: string): Promise<boolean>;
  /** The shop (if any) that stores this connected account id. */
  shopIdByAccount(accountId: string): Promise<string | null>;
  fetch?: FetchLike;
}

/** Step 1 (before the account is deleted): the connected account to revoke, or null to keep access. Throws on a failed read (the caller keeps access). */
export async function connectToRevoke(userId: string, deps: ConnectRevokeDeps): Promise<string | null> {
  const shop = await deps.shopOf(userId);
  const account = shop?.stripe_account_id;
  if (!shop || typeof account !== 'string' || !ACCT.test(account)) return null;
  if (await deps.moneyOwed(shop.id, account)) {
    console.warn(`[ios/delete-account] money is still recorded as owed for shop ${shop.id}: Stripe Connect access kept`);
    return null;
  }
  return account;
}

export type RevokeOutcome = 'revoked' | 'held-by-shop' | 'not-configured' | 'refused' | 'failed';

/** Step 2 (after the account is deleted): drop the platform's access to the account. Never throws. */
export async function revokeConnect(accountId: string, deps: ConnectRevokeDeps): Promise<RevokeOutcome> {
  try {
    const key = process.env.STRIPE_CONNECT_SECRET_KEY;
    const clientId = process.env.STRIPE_CONNECT_CLIENT_ID;
    if (!key || !clientId) {
      console.error(`[ios/delete-account] Stripe Connect access to ${accountId} NOT revoked: STRIPE_CONNECT_SECRET_KEY or STRIPE_CONNECT_CLIENT_ID missing`);
      return 'not-configured';
    }
    const holder = await deps.shopIdByAccount(accountId);
    if (holder) {
      console.warn(`[ios/delete-account] Stripe Connect access to ${accountId} kept: shop ${holder} still uses it`);
      return 'held-by-shop';
    }
    const res = await (deps.fetch ?? (fetch as unknown as FetchLike))('https://connect.stripe.com/oauth/deauthorize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, stripe_user_id: accountId }).toString(),
      signal: AbortSignal.timeout(DEAUTHORIZE_TIMEOUT_MS),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      console.error(`[ios/delete-account] Stripe refused to revoke Connect access to ${accountId}:`, res.status, typeof j?.error === 'string' ? j.error : '');
      return 'refused';
    }
    console.log(`[ios/delete-account] Stripe Connect access to ${accountId} revoked`);
    return 'revoked';
  } catch (e: any) {
    console.error(`[ios/delete-account] revoking Stripe Connect access to ${accountId} failed:`, e?.name || e?.message || e);
    return 'failed';
  }
}

/** Live wiring (service role). The client is made on first use; `given` (tests) replaces it. */
export function liveConnectRevokeDeps(given?: SupabaseClient): ConnectRevokeDeps {
  let client: SupabaseClient | null = given ?? null;
  const db = () => (client ??= serviceClient());
  const owedRows = async (column: 'shop_id' | 'stripe_account_id', value: string): Promise<boolean> => {
    const { data, error } = await db().from('ab_events').select('payload')
      .is('shop_id', null).eq('kind', 'closure_refund_owed').eq(`payload->>${column}`, value).limit(OWED_READ_MAX);
    if (error) throw new Error(`reading the refund-owed records failed: ${error.message ?? 'unknown'}`);
    // As owedRecordedLive (lib/ios/closeShop.ts): money owed, or a paid hold the webhook never recorded. An amount that is not a number counts as owed.
    return ((data as Array<{ payload?: { owed_cents?: unknown; reason?: unknown } | null }>) ?? []).some((r) => {
      const cents = Number(r.payload?.owed_cents);
      return !Number.isFinite(cents) || cents > 0 || r.payload?.reason === 'paid-hold-unrecorded';
    });
  };
  return {
    async shopOf(userId) {
      const { data, error } = await db().from('ab_shops').select('id, stripe_account_id').eq('owner_id', userId).maybeSingle();
      if (error) throw new Error(`shop lookup failed: ${error.message ?? 'unknown'}`);
      return (data as { id: string; stripe_account_id: string | null } | null) ?? null;
    },
    async moneyOwed(shopId, accountId) {
      return (await owedRows('shop_id', shopId)) || (await owedRows('stripe_account_id', accountId));
    },
    async shopIdByAccount(accountId) {
      const { data, error } = await db().from('ab_shops').select('id').eq('stripe_account_id', accountId).limit(1);
      if (error) throw new Error(`shop lookup failed: ${error.message ?? 'unknown'}`);
      return (data as Array<{ id: string }> | null)?.[0]?.id ?? null;
    },
  };
}
