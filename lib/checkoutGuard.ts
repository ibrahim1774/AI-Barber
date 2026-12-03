// Who may open a site Checkout for a slug (review fix round 1 finding 2, narrowed in re-review R1).
//
// A paid checkout is deploy proof for its slug (lib/deployAuth.ts), but since fix round 1 a
// checkout is never proof against the owner list there: with an owner row, only the row's own
// session (or a checkout paid with the owner's email, R2) counts. So the only checkout worth
// refusing up front is one for a slug that HAS an owner, by someone who isn't that owner (signed
// in) or the admin: it could never deploy, and the payer would have paid for nothing.
// Published slugs with no owner row stay open (re-checkout after a lapse before the backfill, a
// shop name that matches an old project): deployAuth decides those deploys.
//
// Fails OPEN on a lookup error (logged): a Supabase or auth hiccup must not stop every sale, and
// refusing here protects nobody's site (deployAuth does).
//
// H74 (DEPLOY_DENY_OWN_PROJECTS=1, lib/ownProjectDeny.ts): the product's own Vercel project names are
// refused (409 site-owned) for everyone, before anything is read, so no checkout is ever paid for one:
// its Stripe webhook and sweeper publish (lib/publishSite.ts) do not go through deployAuth.
//
// H78 review round 1 (CLAIM_NEEDS_EMAIL_PROOF=1, lib/emailProof.ts): a signed-in caller whose confirmed email is the
// one the slug's row waits for, but who has no hand proof, still gets 409 site-owned (a matching email is no proof).
// That may be the real buyer, so the operator is alerted (lib/claimProofAlert.ts; the hand-proof steps, contract 2c).
// Only when the switch alone stopped the claim; the alert never changes the answer. Switch off: nothing new.
import { ADMIN_EMAIL } from './admin/auth.js';
import { bearerOf, type DeployUser } from './deployAuth.js';
import { slugify } from './publishSite.js';
import { claimWaitsForProof, normEmail, webOwnerDecision, type SiteOwnerStore } from './siteOwners.js';
import { isDeniedOwnProject } from './ownProjectDeny.js';
import type { ClaimProofAlert } from './claimProofAlert.js';

/**
 * Fixed siteIds of checkouts that are not a site's own (funnels that create the site later):
 * PrimeBarberLanding ('primebarber-landing'), PrePaymentBanner before the site is prepared
 * ('pre-publish') and the custom-design Google Form plan ('custom-design-request'). Never refused.
 */
export const FUNNEL_SITE_IDS: ReadonlySet<string> = new Set(['primebarber-landing', 'pre-publish', 'custom-design-request']);

export interface CheckoutGuardDeps {
  userOf(token: string): Promise<DeployUser | null>;
  siteOwners?: SiteOwnerStore;
  now(): number;
  /** H78 review round 1: the operator alert when CLAIM_NEEDS_EMAIL_PROOF stopped the caller's claim (capped, never throws). Absent: none. */
  claimProofAlert?: (a: ClaimProofAlert) => Promise<boolean>;
}

export type CheckoutGuardResult = { ok: true; slug: string } | { ok: false; status: 400 | 409; error: string };

export async function checkoutSlugAllowed(siteId: unknown, authorization: unknown, deps: CheckoutGuardDeps): Promise<CheckoutGuardResult> {
  const slug = slugify(String(siteId ?? ''));
  if (!slug) return { ok: false, status: 400, error: 'Invalid siteId' };
  if (isDeniedOwnProject(slug)) {
    console.warn(`[checkout] ${slug}: one of the product's own project names (DEPLOY_DENY_OWN_PROJECTS); refusing the checkout`);
    return { ok: false, status: 409, error: 'site-owned' };
  }
  if (FUNNEL_SITE_IDS.has(slug) || !deps.siteOwners) return { ok: true, slug };
  try {
    const row = await deps.siteOwners.get(slug);
    if (!row) return { ok: true, slug };
    const token = bearerOf(authorization);
    const user = token ? await deps.userOf(token) : null;
    if (user && (user.email || '').toLowerCase() === ADMIN_EMAIL) return { ok: true, slug };
    const verdict = user ? await webOwnerDecision(slug, user, deps.siteOwners, deps.now) : null;
    if (verdict === 'owner') return { ok: true, slug };
    console.warn(`[checkout] ${slug} has an owner; refusing a checkout from ${user ? user.id : 'a signed-out caller'}`);
    if (user && verdict === 'no-owner' && deps.claimProofAlert && claimWaitsForProof(row, user)) {
      console.warn(`[checkout] ${slug}: the row waits for ${user.id}'s email, but CLAIM_NEEDS_EMAIL_PROOF needs hand proof; alerting the operator`);
      await deps.claimProofAlert({ slug, userId: user.id, email: normEmail(user.email) })
        .catch((e: any) => console.error(`[checkout] ${slug}: claim-proof alert failed (ignored):`, e?.message || e));
    }
    return { ok: false, status: 409, error: 'site-owned' };
  } catch (e: any) {
    console.error(`[checkout] ${slug}: owner check failed; allowing the checkout (deploys are still authorised):`, e?.message || e);
    return { ok: true, slug };
  }
}
