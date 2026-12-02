// H76: who may own each legacy aibarber.org site, READ ONLY, for the owner to review before the
// LEGACY_DEPLOY_OWNER_ROWS switch goes on (lib/legacyDeployOwner.ts). scripts/legacy-owner-report.mjs
// reads the data and writes the local report file; this module only sorts it (tested with fakes)
// and never writes anything anywhere.
//
// Where a slug comes from ("foundBy"):
//   stamp      a stamped pending-sites/{slug}.json (published through this product)
//   checkout   a paid aibarber site checkout names it (only with Stripe; checkouts made before the
//              'aibarber' tag, c1093acf on 2026-06-20, carry no tag and are not counted)
//   shop-name  slugify(company_name) of an old-dashboard `sites` row that has a deployed_url: the
//              slug the old editor deploys to (services/publishService.ts builds siteId from the shop name)
//   address    the first label of a `sites` deployed_url (https://{label}.vercel.app). This can be a
//              Vercel alias (`ada-pearl-phi`, `<name>-client-sites-<hash>`), not a project name.
// A slug found ONLY by address or ONLY by shop name is not confirmed: check the Vercel project
// name first. No set-web-owner command is ever printed for it.
//
// Candidate owners of a slug are accounts whose `sites` row
//   - claims it the way lib/deployAuth.ts reads claims: deployed_url is https://{slug}.vercel.app
//     or the slug's stamp, with or without a trailing slash ("address"), or
//   - is an old-dashboard row with a deployed_url whose shop name gives this slug ("shop-name").
// A `sites` row is NOT proof of ownership (users can write them): these are candidates for a
// person to check.
//
// Legacy slugs (no site_owners row, not an app (iOS) slug, not a web-app slug) are sorted into:
//   single-claimant  one existing account is a candidate
//   multi-claimant   more than one (decide by hand)
//   unmatched        none (known only from a stamp, a checkout, or rows of deleted accounts)
// Slugs with an owner row, app slugs and web-app slugs are listed apart, never sorted.
// With Stripe checkouts given, each slug also shows its checkout email(s) and what the owner
// backfill rules (lib/siteOwnersBackfill.ts planBackfill, unchanged) would do with it, counting
// every candidate above as a claimant.
import { originOf } from './deployAuth.js';
import { slugify } from './publishSite.js';
import { normEmail } from './siteOwners.js';
import { planBackfill, type BackfillAccount, type BackfillSession } from './siteOwnersBackfill.js';

export interface ReportSitesRow {
  user_id: string | null;
  deployed_url: string | null;
  company_name?: string | null;
  /** site_data->>source: 'ios' on rows the app writes; null on old-dashboard rows. */
  source?: string | null;
}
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
export type FoundBy = 'stamp' | 'checkout' | 'shop-name' | 'address';

export interface ReportClaimant {
  userId: string;
  /** null when the account no longer exists. */
  email: string | null;
  emailConfirmed: boolean;
  accountExists: boolean;
  /** How this account's `sites` row points at the slug. */
  by: ('address' | 'shop-name')[];
  companyNames: string[];
}

export interface ReportCheckout {
  /** Checkout emails of the paid aibarber site checkouts naming this slug. */
  emails: string[];
  /** What scripts/backfill-site-owners.mjs's rules would do (with the candidates above as claimants). */
  backfill: 'writes-owner' | 'writes-email-to-claim' | 'skipped';
  reason?: string;
  detail?: string;
}

export interface ReportSlug {
  slug: string;
  category: ReportCategory;
  foundBy: FoundBy[];
  /** Found by a stamp or a checkout, or by both a shop name and an address. Otherwise check the Vercel project name first. */
  slugConfirmed: boolean;
  /** The server stamp, or null. */
  stamp: string | null;
  claimants: ReportClaimant[];
  /** Other slugs the same `sites` rows point at (an alias address, or the shop-name slug of an alias). */
  seeAlso: string[];
  /** null without --with-stripe, or when no tagged site checkout names the slug. */
  checkout: ReportCheckout | null;
  /** A suggested next step for a person; nothing is done automatically. */
  next: 'backfill' | 'check-slug-first' | 'check-then-set-web-owner' | 'decide-by-hand';
  /** Only for next = check-then-set-web-owner. */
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
    unconfirmedSlugs: number;
    alreadyOwned: number;
    appSlugs: number;
    webAppSlugs: number;
    /** `sites` addresses that map to no slug (not an https *.vercel.app address and no stamp). */
    unmappedAddresses: number;
  };
  slugs: ReportSlug[];
  /** Slugs found but not legacy: why each is left out. */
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

  const found = new Map<string, Set<FoundBy>>();
  const mark = (slug: string, how: FoundBy) => found.set(slug, (found.get(slug) ?? new Set<FoundBy>()).add(how));
  const seeAlso = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (a === b) return;
    seeAlso.set(a, (seeAlso.get(a) ?? new Set<string>()).add(b));
    seeAlso.set(b, (seeAlso.get(b) ?? new Set<string>()).add(a));
  };
  // slug -> account -> { how, company names }
  const cands = new Map<string, Map<string, { by: Set<'address' | 'shop-name'>; names: Set<string> }>>();
  const addCand = (slug: string, row: ReportSitesRow, how: 'address' | 'shop-name') => {
    if (!row.user_id) return;
    const bySlug = cands.get(slug) ?? new Map();
    const c = bySlug.get(row.user_id) ?? { by: new Set(), names: new Set() };
    c.by.add(how);
    if (row.company_name) c.names.add(String(row.company_name).slice(0, 120));
    bySlug.set(row.user_id, c);
    cands.set(slug, bySlug);
  };

  // 1. Stamps.
  const stampOf = new Map<string, string>();
  for (const [slug, stamp] of input.stamps) {
    const s = slugify(slug);
    if (s && typeof stamp === 'string' && stamp) { stampOf.set(s, stamp); mark(s, 'stamp'); }
  }
  const stampSlugsByOrigin = new Map<string, string[]>();
  for (const [s, stamp] of stampOf) {
    const o = originOf(stamp);
    if (o) stampSlugsByOrigin.set(o, [...(stampSlugsByOrigin.get(o) ?? []), s]);
  }

  // 2. `sites` rows: the address label, and the shop-name slug of old-dashboard rows.
  const unmapped = new Set<string>();
  for (const row of input.sites) {
    const o = originOf(row.deployed_url);
    if (!o) { if (row.deployed_url) unmapped.add(String(row.deployed_url).slice(0, 200)); continue; }
    const m = VERCEL_LABEL.exec(o);
    const label = m && slugify(m[1]) === m[1] ? m[1] : null;
    // A stamped address belongs to the stamped slug(s); its label is then only an alias, unless it is that slug.
    const stamped = stampSlugsByOrigin.get(o) ?? [];
    const targets = stamped.length ? stamped : label ? [label] : [];
    if (label && (!stamped.length || stamped.includes(label))) mark(label, 'address');
    if (!targets.length) unmapped.add(o);
    const legacyRow = row.source == null || row.source === '';
    const nameSlug = legacyRow ? slugify(String(row.company_name ?? '')) : '';
    if (nameSlug) {
      mark(nameSlug, 'shop-name');
      addCand(nameSlug, row, 'shop-name');
      for (const s of targets) link(nameSlug, s);
    }
  }

  // 3. Checkouts.
  const sessions = input.sessions ?? [];
  const checkoutEmails = new Map<string, Set<string>>();
  for (const s of sessions) {
    const slug = slugify(s.siteId || '');
    if (s.mode !== 'subscription' || s.status !== 'complete' || s.paymentStatus !== 'paid' || s.app !== 'aibarber' || !slug) continue;
    const e = normEmail(s.email);
    checkoutEmails.set(slug, new Set([...(checkoutEmails.get(slug) ?? []), ...(e ? [e] : [])]));
    mark(slug, 'checkout');
  }

  // 4. Address claims, by the deploy gate's rule (clean URL or stamp).
  const slugsByOrigin = new Map<string, string[]>();
  for (const slug of found.keys()) {
    for (const o of claimOrigins(slug, stampOf.get(slug))) slugsByOrigin.set(o, [...(slugsByOrigin.get(o) ?? []), slug]);
  }
  for (const row of input.sites) {
    const o = originOf(row.deployed_url);
    for (const slug of (o && slugsByOrigin.get(o)) || []) addCand(slug, row, 'address');
  }
  const candIds = (slug: string) => [...(cands.get(slug)?.keys() ?? [])].sort();

  // 5. The backfill rules on the checkouts, with every candidate as a claimant (planBackfill unchanged).
  let plan: ReturnType<typeof planBackfill> | null = null;
  if (input.sessions) {
    const accountByEmail = new Map<string, BackfillAccount>();
    for (const [id, a] of input.accounts) {
      const e = normEmail(a.email);
      if (e) accountByEmail.set(e, { id, emailConfirmed: a.emailConfirmed });
    }
    const claimantsBySlug = new Map<string, string[]>([...found.keys()].map((s) => [s, candIds(s)]));
    plan = planBackfill(sessions, { accountByEmail, owned, appSlugs: input.appSlugs, claimantsBySlug });
  }

  // 6. The report.
  const ORDER: FoundBy[] = ['stamp', 'checkout', 'shop-name', 'address'];
  const excluded: LegacyOwnerReport['excluded'] = [];
  const out: ReportSlug[] = [];
  for (const slug of [...found.keys()].sort()) {
    const why = notLegacy(slug);
    if (why) { excluded.push({ slug, reason: why }); continue; }
    const how = found.get(slug)!;
    const foundBy = ORDER.filter((h) => how.has(h));
    const slugConfirmed = how.has('stamp') || how.has('checkout') || (how.has('shop-name') && how.has('address'));
    const claimants: ReportClaimant[] = candIds(slug).map((id) => {
      const a = input.accounts.get(id);
      const c = cands.get(slug)!.get(id)!;
      return {
        userId: id, email: a ? normEmail(a.email) : null, emailConfirmed: !!a?.emailConfirmed, accountExists: !!a,
        by: (['address', 'shop-name'] as const).filter((h) => c.by.has(h)), companyNames: [...c.names].sort(),
      };
    });
    const live = claimants.filter((c) => c.accountExists);
    const category: ReportCategory = live.length === 0 ? 'unmatched' : live.length === 1 ? 'single-claimant' : 'multi-claimant';
    let checkout: ReportCheckout | null = null;
    if (plan && checkoutEmails.has(slug)) {
      const ins = plan.insert.find((r) => r.slug === slug);
      const skip = plan.skipped.find((r) => r.slug === slug);
      checkout = {
        emails: [...checkoutEmails.get(slug)!].sort(),
        backfill: ins ? (ins.user_id ? 'writes-owner' : 'writes-email-to-claim') : 'skipped',
        ...(skip ? { reason: skip.reason, ...(skip.detail ? { detail: skip.detail } : {}) } : {}),
      };
    }
    const one = live.length === 1 ? live[0] : null;
    const next: ReportSlug['next'] = checkout && checkout.backfill !== 'skipped' ? 'backfill'
      : !slugConfirmed ? 'check-slug-first'
        : one && one.emailConfirmed && one.email ? 'check-then-set-web-owner' : 'decide-by-hand';
    out.push({
      slug, category, foundBy, slugConfirmed, stamp: stampOf.get(slug) ?? null, claimants,
      seeAlso: [...(seeAlso.get(slug) ?? [])].sort(), checkout, next,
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
      unconfirmedSlugs: out.filter((s) => !s.slugConfirmed).length,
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
  const list = (c: ReportCategory) => r.slugs.filter((x) => x.category === c)
    .map((x) => `  ${x.slug} [${x.foundBy.join(', ')}]${x.seeAlso.length ? ` see also ${x.seeAlso.join(', ')}` : ''} -> ${x.next}`);
  return [
    `Read only: nothing was written anywhere except the report file.${r.withStripe ? '' : ' (No Stripe: run with --with-stripe for checkout emails.)'}`,
    `${s.legacySlugs} legacy slug(s) with no owner row: ${s.singleClaimant} single claimant, ${s.multiClaimant} multi-claimant, ${s.unmatched} unmatched.`,
    `${s.unconfirmedSlugs} of them were found only by an address or only by a shop name: check the Vercel project name before setting an owner.`,
    `Left out: ${s.alreadyOwned} with an owner row, ${s.appSlugs} app (iOS), ${s.webAppSlugs} web app. ${s.unmappedAddresses} sites address(es) map to no slug.`,
    ...(s.singleClaimant ? ['Single claimant:', ...list('single-claimant')] : []),
    ...(s.multiClaimant ? ['Multi-claimant (decide by hand):', ...list('multi-claimant')] : []),
    ...(s.unmatched ? ['Unmatched:', ...list('unmatched')] : []),
    'Checkouts made before 2026-06-20 carry no app tag: those sites get no backfill row and need set-web-owner by hand.',
    'LEGACY_DEPLOY_OWNER_ROWS must stay off until every legacy slug a customer edits has an owner row (owner\'s yes).',
  ];
}
