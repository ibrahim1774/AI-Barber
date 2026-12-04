// Backfill of the web site owner list (013 site_owners) from past Stripe checkout sessions:
// metadata.siteId + the checkout email -> the Supabase account with that CONFIRMED email.
// Pure planner here (tested with fakes); scripts/backfill-site-owners.mjs fetches the sessions and
// accounts and applies the plan (dry run unless --yes).
//
// Rules:
// - Only paid, complete, subscription-mode aibarber sessions with a siteId count (the same
//   sessions lib/deployAuth.ts accepts as checkout proof; a domain purchase never does).
// - A slug whose sessions name more than one email is reported and skipped (ambiguous: the
//   admin decides with set-web-owner).
// - A slug that already has an owner row is skipped (never replaced); an iOS app slug too.
// - Review fix round 1 (finding 3): when the site already has `sites` claimants (the accounts
//   that edit it today under the interim rule), the email-matched account must be the ONLY
//   claimant; otherwise the slug is skipped as `claimant-differs` (the buyer may edit from a
//   second account, which the backfill would lock out). The admin resolves it with set-web-owner.
// - A confirmed account with exactly that email becomes the owner. Otherwise (no account, or
//   one whose email is unconfirmed) the email is stored to be claimed at a confirmed sign-in:
//   an unconfirmed account may be someone who pre-registered the buyer's address.
// - H78 review round 1 (CLAIM_NEEDS_EMAIL_PROOF=1, lib/emailProof.ts): the rows written are unchanged, but a
//   confirmed email is no proof (a password sign-up is confirmed with no email sent), so each owner row that goes to
//   an account without the owner's hand proof (app_metadata.email_proven === true) is also listed in
//   needsPayerCheck, to be decided before the write run (its email matches the checkout by construction, so only the
//   hand-proof steps of contract section 2c tell the payer from whoever registered the address). Writing such rows as
//   waiting rows instead is an owner decision (every such backfilled customer would then wait for the hand proof).
//   Off: no new field.
import { slugify } from './publishSite.js';
import { normEmail, type SiteOwnerRow } from './siteOwners.js';
import { claimNeedsEmailProofOn, emailCountsForClaim, emailHandProvenOf, emailProvenOf, type AuthUserForProof } from './emailProof.js';

export interface BackfillSession {
  id: string;
  mode: string | null;
  status: string | null;
  paymentStatus: string | null;
  app: string | null;
  siteId: string | null;
  email: string | null;
  /** Unix seconds. */
  created: number;
}

/**
 * emailProven (H27): false for an account the server created without proof of the address (lib/emailProof.ts emailProvenOf).
 * emailHandProven (H78): app_metadata.email_proven === true; set by backfillAccountOf only with CLAIM_NEEDS_EMAIL_PROOF=1.
 */
export interface BackfillAccount { id: string; emailConfirmed: boolean; emailProven?: boolean; emailHandProven?: boolean }

/**
 * A Supabase auth user (admin listUsers) -> the planner's account. H27 review round 2: the script's own mapping lives
 * here so that it is tested; dropping emailProven would let an unproven server-made account be written as the owner.
 */
export function backfillAccountOf(u: AuthUserForProof & { id: string; email_confirmed_at?: string | null }): BackfillAccount {
  return {
    id: u.id, emailConfirmed: !!u.email_confirmed_at, emailProven: emailProvenOf(u),
    ...(claimNeedsEmailProofOn() ? { emailHandProven: emailHandProvenOf(u) } : {}),
  };
}

export interface BackfillPlan {
  insert: SiteOwnerRow[];
  skipped: { slug: string; reason: 'already-owned' | 'app-site' | 'several-emails' | 'no-email' | 'claimant-differs'; detail?: string }[];
  /** Sessions that are not site checkouts (counted, not listed). */
  ignoredSessions: number;
  /**
   * H78 review round 1, present only with CLAIM_NEEDS_EMAIL_PROOF=1: the rows in `insert` that make an account without
   * the owner's hand proof the owner. Decide each before the write run (contract section 8 step 14a).
   */
  needsPayerCheck?: { slug: string; userId: string; email: string }[];
}

export function planBackfill(
  sessions: BackfillSession[],
  ctx: {
    accountByEmail: Map<string, BackfillAccount>;
    owned: Set<string>;
    appSlugs: Set<string>;
    /** `sites` claimants (user ids) of each slug's URL. Absent / empty: nobody edits it yet. */
    claimantsBySlug?: Map<string, string[]>;
  },
): BackfillPlan {
  const bySlug = new Map<string, BackfillSession[]>();
  let ignored = 0;
  for (const s of sessions) {
    const slug = slugify(s.siteId || '');
    if (s.mode !== 'subscription' || s.status !== 'complete' || s.paymentStatus !== 'paid' || s.app !== 'aibarber' || !slug) {
      ignored++;
      continue;
    }
    bySlug.set(slug, [...(bySlug.get(slug) ?? []), s]);
  }
  const plan: BackfillPlan = { insert: [], skipped: [], ignoredSessions: ignored };
  const proofOn = claimNeedsEmailProofOn();
  if (proofOn) plan.needsPayerCheck = [];
  for (const slug of [...bySlug.keys()].sort()) {
    const list = bySlug.get(slug)!.sort((a, b) => a.created - b.created);
    if (ctx.owned.has(slug)) { plan.skipped.push({ slug, reason: 'already-owned' }); continue; }
    if (ctx.appSlugs.has(slug)) { plan.skipped.push({ slug, reason: 'app-site' }); continue; }
    const emails = [...new Set(list.map((s) => normEmail(s.email)).filter((e): e is string => !!e))];
    if (emails.length === 0) { plan.skipped.push({ slug, reason: 'no-email' }); continue; }
    if (emails.length > 1) { plan.skipped.push({ slug, reason: 'several-emails', detail: emails.join(', ') }); continue; }
    const email = emails[0];
    const account = ctx.accountByEmail.get(email);
    const claimants = [...new Set(ctx.claimantsBySlug?.get(slug) ?? [])];
    if (claimants.length > 0 && !(claimants.length === 1 && account && claimants[0] === account.id)) {
      plan.skipped.push({
        slug, reason: 'claimant-differs',
        detail: `checkout email ${email} (${account ? `account ${account.id}` : 'no account'}); sites claimants: ${claimants.join(', ')}`,
      });
      continue;
    }
    const first = list[0];
    // H27: with EMAIL_PROOF_FOR_CLAIM=1 an unproven server-made account is treated like an unconfirmed one.
    const owns = !!account && emailCountsForClaim(account);
    plan.insert.push({
      slug,
      user_id: owns ? account!.id : null,
      claim_email: owns ? null : email,
      owner_email: owns ? email : null,
      source: 'backfill',
      checkout_session_id: first.id,
    });
    if (proofOn && owns && account!.emailHandProven !== true) plan.needsPayerCheck!.push({ slug, userId: account!.id, email });
  }
  return plan;
}

/** A Stripe Checkout Session object -> BackfillSession. */
export function toBackfillSession(s: any): BackfillSession {
  return {
    id: String(s?.id ?? ''),
    mode: typeof s?.mode === 'string' ? s.mode : null,
    status: typeof s?.status === 'string' ? s.status : null,
    paymentStatus: typeof s?.payment_status === 'string' ? s.payment_status : null,
    app: typeof s?.metadata?.app === 'string' ? s.metadata.app : null,
    siteId: (typeof s?.metadata?.siteId === 'string' && s.metadata.siteId) || (typeof s?.client_reference_id === 'string' && s.client_reference_id) || null,
    email: (typeof s?.customer_details?.email === 'string' && s.customer_details.email) || (typeof s?.customer_email === 'string' && s.customer_email) || null,
    created: typeof s?.created === 'number' ? s.created : 0,
  };
}
