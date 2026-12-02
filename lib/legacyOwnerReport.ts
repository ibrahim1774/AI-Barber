// H76: who may own each legacy aibarber.org site, READ ONLY, for the owner to review before the
// LEGACY_DEPLOY_OWNER_ROWS switch goes on (lib/legacyDeployOwner.ts). scripts/legacy-owner-report.mjs
// reads the data and writes the local report file; this module only sorts it (tested with fakes)
// and never writes anything anywhere.
//
// A slug's claimants are found exactly as lib/deployAuth.ts finds them: `sites` rows whose
// deployed_url is https://{slug}.vercel.app or the slug's server stamp (the deployedUrl on
// pending-sites/{slug}.json), with or without a trailing slash. A `sites` row is NOT proof of
// ownership (users can write them): the report lists candidates for a person to check.
//
// Legacy slugs (no site_owners row, not an app (iOS) slug, not a web-app slug) are sorted into:
//   single-claimant  one account claims the address
//   multi-claimant   more than one account claims it (decide by hand)
//   unmatched        no account claims it (known only from a stamp, a `sites` address or a checkout)
// Slugs with an owner row, app slugs and web-app slugs are listed apart, never sorted.
// With Stripe checkouts given, each slug also shows its checkout email(s) and what the owner
// backfill rules (lib/siteOwnersBackfill.ts planBackfill, unchanged) would do with it, using the
// claimants above.
import { originOf } from './deployAuth.js';
import { slugify } from './publishSite.js';
import { normEmail } from './siteOwners.js';
import { planBackfill, type BackfillAccount, type BackfillSession } from './siteOwnersBackfill.js';

export interface ReportSitesRow { user_id: string | null; deployed_url: string | null; company_name?: string | null }
export interface ReportAccount { email: string | null; emailConfirmed: boolean }
export interface ReportOwnerRow { slug: string; user_id: string | null; claim_email: string | null; source: string }

export interface LegacyOwnerReportInput {
  /** `sites` rows with a deployed_url. */
  sites: ReportSitesRow[];
  /** auth.users by id. */
  accounts: Map<string, ReportAccount>;
  /** site_owners rows. */
  owners: ReportOwnerRow[];
  /** ios_purchases.site_slug values. */
  appSlugs: Set<string>;
  /** web_app_sites.slug values. */
  webAppSlugs: Set<string>;
  /** Server stamp (deployedUrl of pending-sites/{slug}.json) by slug; only stamped copies. */
  stamps: Map<string, string>;
  /** Stripe Checkout Sessions (optional: --with-stripe). */
  sessions?: BackfillSession[];
  /** ISO time of the run. */
  generatedAt: string;
}

export type ReportCategory = 'single-claimant' | 'multi-claimant' | 'unmatched';

export interface ReportClaimant {
  userId: string;
  /** null when the account no longer exists. */
  email: string | null;
  emailConfirmed: boolean;
  accountExists: boolean;
  companyNames: string[];
}

export interface ReportCheckout {
  /** Checkout emails of the paid aibarber site checkouts naming this slug. */
  emails: string[];
  /** What scripts/backfill-site-owners.mjs's rules would do (with the claimants above). */
  backfill: 'writes-owner' | 'writes-email-to-claim' | 'skipped';
  reason?: string;
  detail?: string;
}

export interface ReportSlug {
  slug: string;
  category: ReportCategory;
  /** The server stamp, or null (never published through the stamped path). */
  stamp: string | null;
  /** Known only from a `sites` address: may be a Vercel alias, not a project name. Check it. */
  addressOnly: boolean;
  claimants: ReportClaimant[];
  /** null without --with-stripe, or when no site checkout names the slug. */
  checkout: ReportCheckout | null;
  /** A suggested next step for a person; nothing is done automatically. */
  next: 'backfill' | 'check-then-set-web-owner' | 'decide-by-hand';
  /** For next = check-then-set-web-owner. */
  command?: string;
}

export interface LegacyOwnerReport {
  readOnly: true;
  generatedAt: string;
  withStripe: boolean;
  summary: {
    legacySlugs: number;
    singleClaimant: number;
    multiClaimant: number;
    unmatched: number;
    alreadyOwned: number;
    appSlugs: number;
    webAppSlugs: number;
    /** `sites` addresses that map to no slug (not *.vercel.app and no stamp). */
    unmappedAddresses: number;
  };
  slugs: ReportSlug[];
  /** Slugs claimed in `sites` or stamped that are not legacy: why each is left out. */
  excluded: { slug: string; reason: 'owner-row' | 'app-site' | 'web-app-site' }[];
  unmappedAddresses: string[];
}

const VERCEL_LABEL = /^https:\/\/([a-z0-9-]+)\.vercel\.app$/;

/** The deploy gate's claim addresses of a slug: its clean URL and its stamp's origin. */
export function claimOrigins(slug: string, stamp: string | null | undefined): string[] {
  const s = originOf(stamp ?? null);
  return [...new Set([`https://${slug}.vercel.app`, ...(s ? [s] : [])])];
}

export function buildLegacyOwnerReport(input: LegacyOwnerReportInput): LegacyOwnerReport {
  const owned = new Set(input.owners.map((o) => slugify(o.slug)).filter(Boolean));
  const notLegacy = (slug: string): 'owner-row' | 'app-site' | 'web-app-site' | null =>
    owned.has(slug) ? 'owner-row' : input.appSlugs.has(slug) ? 'app-site' : input.webAppSlugs.has(slug) ? 'web-app-site' : null;

  // 1. Every slug: stamped copies, `sites` addresses, checkouts.
  const stampOf = new Map<string, string>();
  for (const [slug, stamp] of input.stamps) {
    const s = slugify(slug);
    if (s && typeof stamp === 'string' && stamp) stampOf.set(s, stamp);
  }
  const stampOrigins = new Set([...stampOf.values()].map((v) => originOf(v)).filter((v): v is string => !!v));
  const slugs = new Set<string>(stampOf.keys());
  const addressOnly = new Set<string>();
  const unmapped = new Set<string>();
  for (const row of input.sites) {
    const o = originOf(row.deployed_url);
    if (!o) { if (row.deployed_url) unmapped.add(String(row.deployed_url).slice(0, 200)); continue; }
    if (stampOrigins.has(o)) continue; // a stamped address: mapped to its slug below
    const m = VERCEL_LABEL.exec(o);
    const label = m && slugify(m[1]) === m[1] ? m[1] : null;
    if (!label) { unmapped.add(o); continue; }
    if (!slugs.has(label)) addressOnly.add(label);
    slugs.add(label);
  }
  const sessions = input.sessions ?? [];
  const checkoutSlugs = new Map<string, Set<string>>();
  for (const s of sessions) {
    const slug = slugify(s.siteId || '');
    if (s.mode !== 'subscription' || s.status !== 'complete' || s.paymentStatus !== 'paid' || s.app !== 'aibarber' || !slug) continue;
    const e = normEmail(s.email);
    checkoutSlugs.set(slug, new Set([...(checkoutSlugs.get(slug) ?? []), ...(e ? [e] : [])]));
    if (!slugs.has(slug)) slugs.add(slug);
    addressOnly.delete(slug);
  }
  for (const s of stampOf.keys()) addressOnly.delete(s);

  // 2. Claimants of each slug, by the deploy gate's rule.
  const slugsByOrigin = new Map<string, string[]>();
  for (const slug of slugs) {
    for (const o of claimOrigins(slug, stampOf.get(slug))) slugsByOrigin.set(o, [...(slugsByOrigin.get(o) ?? []), slug]);
  }
  const claimRows = new Map<string, Map<string, Set<string>>>(); // slug -> user -> company names
  for (const row of input.sites) {
    const o = originOf(row.deployed_url);
    if (!o || !row.user_id) continue;
    for (const slug of slugsByOrigin.get(o) ?? []) {
      const byUser = claimRows.get(slug) ?? new Map<string, Set<string>>();
      const names = byUser.get(row.user_id) ?? new Set<string>();
      if (row.company_name) names.add(String(row.company_name).slice(0, 120));
      byUser.set(row.user_id, names);
      claimRows.set(slug, byUser);
    }
  }
  const claimantIds = (slug: string) => [...(claimRows.get(slug)?.keys() ?? [])].sort();

  // 3. The backfill rules on the checkouts, with these claimants (planBackfill unchanged).
  let plan: ReturnType<typeof planBackfill> | null = null;
  if (input.sessions) {
    const accountByEmail = new Map<string, BackfillAccount>();
    for (const [id, a] of input.accounts) {
      const e = normEmail(a.email);
      if (e) accountByEmail.set(e, { id, emailConfirmed: a.emailConfirmed });
    }
    const claimantsBySlug = new Map<string, string[]>([...slugs].map((s) => [s, claimantIds(s)]));
    plan = planBackfill(sessions, { accountByEmail, owned, appSlugs: input.appSlugs, claimantsBySlug });
  }

  // 4. The report.
  const excluded: LegacyOwnerReport['excluded'] = [];
  const out: ReportSlug[] = [];
  for (const slug of [...slugs].sort()) {
    const why = notLegacy(slug);
    if (why) { excluded.push({ slug, reason: why }); continue; }
    const claimants: ReportClaimant[] = claimantIds(slug).map((id) => {
      const a = input.accounts.get(id);
      return { userId: id, email: a ? normEmail(a.email) : null, emailConfirmed: !!a?.emailConfirmed, accountExists: !!a, companyNames: [...(claimRows.get(slug)!.get(id) ?? [])].sort() };
    });
    const live = claimants.filter((c) => c.accountExists);
    const category: ReportCategory = live.length === 0 ? 'unmatched' : live.length === 1 ? 'single-claimant' : 'multi-claimant';
    let checkout: ReportCheckout | null = null;
    if (plan && checkoutSlugs.has(slug)) {
      const ins = plan.insert.find((r) => r.slug === slug);
      const skip = plan.skipped.find((r) => r.slug === slug);
      checkout = {
        emails: [...checkoutSlugs.get(slug)!].sort(),
        backfill: ins ? (ins.user_id ? 'writes-owner' : 'writes-email-to-claim') : 'skipped',
        ...(skip ? { reason: skip.reason, ...(skip.detail ? { detail: skip.detail } : {}) } : {}),
      };
    }
    const one = live.length === 1 ? live[0] : null;
    const next: ReportSlug['next'] = checkout && checkout.backfill !== 'skipped' ? 'backfill'
      : one && one.emailConfirmed && one.email ? 'check-then-set-web-owner' : 'decide-by-hand';
    out.push({
      slug, category, stamp: stampOf.get(slug) ?? null, addressOnly: addressOnly.has(slug), claimants, checkout, next,
      ...(next === 'check-then-set-web-owner' ? { command: `node scripts/admin-sites.mjs set-web-owner ${slug} ${one!.email}` } : {}),
    });
  }
  const count = (c: ReportCategory) => out.filter((s) => s.category === c).length;
  return {
    readOnly: true,
    generatedAt: input.generatedAt,
    withStripe: !!input.sessions,
    summary: {
      legacySlugs: out.length,
      singleClaimant: count('single-claimant'),
      multiClaimant: count('multi-claimant'),
      unmatched: count('unmatched'),
      alreadyOwned: excluded.filter((e) => e.reason === 'owner-row').length,
      appSlugs: excluded.filter((e) => e.reason === 'app-site').length,
      webAppSlugs: excluded.filter((e) => e.reason === 'web-app-site').length,
      unmappedAddresses: unmapped.size,
    },
    slugs: out,
    excluded,
    unmappedAddresses: [...unmapped].sort(),
  };
}

/** What the script prints: counts and slugs by category, no emails or account ids. */
export function reportSummaryLines(r: LegacyOwnerReport): string[] {
  const s = r.summary;
  const list = (c: ReportCategory) => r.slugs.filter((x) => x.category === c).map((x) => `  ${x.slug}${x.addressOnly ? ' (address only)' : ''} -> ${x.next}`);
  return [
    `Read only: nothing was written anywhere except the report file.${r.withStripe ? '' : ' (No Stripe: run with --with-stripe for checkout emails.)'}`,
    `${s.legacySlugs} legacy slug(s) with no owner row: ${s.singleClaimant} single claimant, ${s.multiClaimant} multi-claimant, ${s.unmatched} unmatched.`,
    `Left out: ${s.alreadyOwned} with an owner row, ${s.appSlugs} app (iOS), ${s.webAppSlugs} web app. ${s.unmappedAddresses} sites address(es) map to no slug.`,
    ...(s.singleClaimant ? ['Single claimant:', ...list('single-claimant')] : []),
    ...(s.multiClaimant ? ['Multi-claimant (decide by hand):', ...list('multi-claimant')] : []),
    ...(s.unmatched ? ['Unmatched:', ...list('unmatched')] : []),
    'LEGACY_DEPLOY_OWNER_ROWS must stay off until every legacy slug above has an owner row (owner\'s yes).',
  ];
}
