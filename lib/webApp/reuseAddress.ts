// H26, REUSE_DELETED_ADDRESS=1 (default off): the same person gets back the web address of their own deleted account.
// An account delete keeps the address's server rows (web_app_sites stamped removed, site_owners with user_id null and the old
// owner's email as claim_email) and the Vercel project with its offline page, so every later first publish saw the address as
// taken and gave out "<name>-xxxx", even to the same person signing up again with the same email.
// With the switch on, a first web publish may bind such an address when ALL of these hold (anything else, or any failed read,
// means "taken", exactly as before):
//   - the web_app_sites row is REMOVED, in this server's Stripe mode, was published (so the Vercel project is the one this
//     server deployed and took down), and belongs to an account the auth service says is gone (404);
//   - the site_owners row is a web-app checkout row ('checkout', 'webapp:...') that the caller may claim by email on the usual
//     terms (lib/siteOwners.ts canClaim: confirmed and, with EMAIL_PROOF_FOR_CLAIM=1, proven), or that the caller already claimed
//     on an earlier try of this same reuse;
//   - no custom-domain row names the address, no stored copy and no bucket object under <slug>/ is left, and no Apple purchase
//     holds it. (The account address row, ONE_SITE_GUARD, is still checked by the caller, as for any address.)
// The Vercel project check and the "does the URL answer" check are the only ones skipped: both see the deleted account's offline page.
// NOT SAFE TO TURN ON YET (contract 8v): a claim by email proves only that the caller registered the old email, not that it is the same
// person. Per plan entry H78, Supabase "Confirm email" is effectively off in production (every password account is confirmed at sign-up
// with no email sent), and EMAIL_PROOF_FOR_CLAIM marks only server-made accounts, so today whoever registers the old email gets the
// address. Keep the switch off until H78 is fixed and verified (a real mailbox proof for every sign-up) AND EMAIL_PROOF_FOR_CLAIM=1.
import type { OwnerUser, SiteOwnerRow, SiteOwnerStore } from '../siteOwners.js';
import { canClaim } from '../siteOwners.js';
import { isReservedSlug } from '../ios/reservedSlugs.js';
import type { WebSiteRow } from './publishFlow.js';

export const reuseDeletedAddressOn = (): boolean => process.env.REUSE_DELETED_ADDRESS === '1';

export interface ReuseDeletedDeps {
  /** The caller's auth facts for a claim by email (email, confirmed, proven). null = cannot tell: no reuse. */
  ownerUser(userId: string): Promise<OwnerUser | null>;
  /** True only when the auth service says this account no longer exists. */
  userGone(userId: string): Promise<boolean>;
  /** Some custom-domain row (any state but failed or transferred) names this address. */
  hasDomain(slug: string): Promise<boolean>;
  /** Nothing else holds the address: no stored copy, no bucket object under <slug>/, no Apple purchase. */
  contentFree(slug: string): Promise<boolean>;
  /** site_owners: claim the row where user_id is null and claim_email = email (lib/siteOwners.ts claim). True when claimed. */
  claimOwner(slug: string, userId: string, email: string, at: string): Promise<boolean>;
  /** web_app_sites: move the removed row of `fromUserId` to the caller as a fresh unpublished bind (movedRowPatch). True when moved. */
  takeRow(slug: string, fromUserId: string, to: { user_id: string; stripe_subscription_id: string; environment: 'live' | 'test' }): Promise<boolean>;
}

/**
 * The web_app_sites columns a reuse bind writes (only on a row that is still removed): for the columns the one-site-per-user
 * index and the gates read, the moved row is a fresh unpublished bind (insertIfAbsent's shape), so migration 022's index
 * (`where removed_at is null`) guards a same-user race and the Bookings and Store gates (taken_down_at) read it as for any
 * fresh bind, also after a failed first deploy. Other columns (contact_phone, contact_phone_at, published_paths) are not reset.
 */
export function movedRowPatch(to: { user_id: string; stripe_subscription_id: string }, at: string) {
  return {
    user_id: to.user_id, stripe_subscription_id: to.stripe_subscription_id,
    published_at: null, taken_down_at: null, removed_at: null, lapse_checked_at: null, updated_at: at,
  };
}

export interface ReusableAddress {
  slug: string;
  /** The deleted account the web_app_sites row still names. */
  fromUserId: string;
  /** The email to claim the site_owners row with; null when the caller already holds that row. */
  claimEmail: string | null;
}

const isWebAppOwnerRow = (o: SiteOwnerRow) => o.source === 'checkout' && typeof o.checkout_session_id === 'string' && o.checkout_session_id.startsWith('webapp:');

/** Is `slug` the address of the caller's own deleted web account, held by nothing else? null = no (also on any doubt). Throws on a failed read. */
export async function reusableAddress(
  slug: string,
  caller: { id: string },
  env: 'live' | 'test',
  stores: { sites: { get(slug: string): Promise<WebSiteRow | null> }; owners: Pick<SiteOwnerStore, 'get'> },
  deps: ReuseDeletedDeps,
): Promise<ReusableAddress | null> {
  if (isReservedSlug(slug)) return null;
  const row = await stores.sites.get(slug);
  if (!row || !row.removed_at || !row.published_at || row.environment !== env || !row.user_id || row.user_id === caller.id) return null;
  const owner = await stores.owners.get(slug);
  if (!owner || !isWebAppOwnerRow(owner)) return null;
  let claimEmail: string | null = null;
  if (owner.user_id !== caller.id) {
    if (owner.user_id) return null;
    const me = await deps.ownerUser(caller.id);
    if (!me || me.id !== caller.id || !canClaim(owner, me)) return null;
    claimEmail = owner.claim_email;
  }
  if (!(await deps.userGone(row.user_id))) return null;
  if (await deps.hasDomain(slug)) return null;
  if (!(await deps.contentFree(slug))) return null;
  return { slug, fromUserId: row.user_id, claimEmail };
}

/**
 * Bind a reusable address to the caller: the owner row first (so a race on it decides who gets it), then the site row.
 * True only when the site row is now the caller's. Throws on a failed write (the caller treats it like a failed insert).
 */
export async function takeReusable(
  r: ReusableAddress,
  caller: { id: string },
  to: { stripe_subscription_id: string; environment: 'live' | 'test' },
  deps: ReuseDeletedDeps,
  now: number,
): Promise<boolean> {
  if (r.claimEmail && !(await deps.claimOwner(r.slug, caller.id, r.claimEmail, new Date(now).toISOString()))) return false;
  return deps.takeRow(r.slug, r.fromUserId, { user_id: caller.id, ...to });
}
