// H76: the old /api/deploy-site only on a server-side owner row (switch LEGACY_DEPLOY_OWNER_ROWS,
// read as === '1', default off).
//
// lib/deployAuth.ts lets a signed-in, non-admin caller deploy a web site that has NO site_owners
// row under two interim rules:
//   - 'own-sites-row': the site is published (stamped) and the caller's own `sites` row is the
//     only claim on its address. `sites` rows are user-writable under RLS, so this is no proof.
//   - 'existing-project': the site is not stamped and its Vercel project exists. That is any
//     project in the team, PrimeHub sites included, and it needs no claim at all.
// Switch on: neither rule lets anyone in. The deploy is refused with 403 'owner-not-set' (nothing
// is deployed) and the owner is alerted (api/deploy-site.ts), so a real customer can be given
// an owner row by hand (scripts/admin-sites.mjs set-web-owner).
//
// Not changed by the switch: the owner list's own answer (owner, or 403 for anyone else), the
// admin, app (iOS) slugs, the paid checkout proof, the co-claim refusal, and the brand-new-project
// and rename rules. After a rename the new address has no owner row, so the owner's next publish
// there is refused until it gets one. Known gap: a slug whose row is not claimed yet (claim email
// only) is still a row, so it keeps the interim rules (docs/one-account-app-contract.md 6f).
//
// Turn it on ONLY after the owner backfill is applied (with the owner's yes) and every multi-claimant
// and unmatched site has its owner set by hand (scripts/legacy-owner-report.mjs lists them).
// Otherwise every legacy customer is locked out.
import { withTimeout } from './ios/timeout.js';
import type { SiteOwnerStore } from './siteOwners.js';

export const legacyDeployOwnerRowsOn = (): boolean => process.env.LEGACY_DEPLOY_OWNER_ROWS === '1';

export const OWNER_NOT_SET = 'owner-not-set';

/** What the owner is told about a refused deploy. */
export interface DeployOwnerAlert {
  slug: string;
  userId: string;
  email: string | null;
  /** The interim rule that would have let the caller in with the switch off. */
  rule: 'own-sites-row' | 'existing-project';
  /** The editor's deployedUrl label when it names another slug (e.g. the old address of a renamed shop). */
  hint: string | null;
}

/**
 * True when the switch is on and the slug has no site_owners row (or there is no owner list at
 * all). Always false with the switch off, and then nothing is read. A failed read throws (the
 * caller answers 503).
 */
export async function ownerRowMissing(slug: string, siteOwners: SiteOwnerStore | undefined, ms: number): Promise<boolean> {
  if (!legacyDeployOwnerRowsOn()) return false;
  if (!siteOwners) return true;
  return !(await withTimeout(siteOwners.get(slug), ms, 'site owner row lookup'));
}

/** The plain operator alert (WEB_APP_ALERT_EMAIL). Never shown to a customer. */
export function deployOwnerAlertMail(a: DeployOwnerAlert): { subject: string; lines: string[] } {
  return {
    subject: `Site publish refused, no owner on record: ${a.slug}`,
    lines: [
      `site: ${a.slug} (https://${a.slug}.vercel.app)`,
      `account: ${a.userId}`,
      `email: ${a.email ?? '(unknown)'}`,
      a.rule === 'own-sites-row'
        ? 'Before the switch this was let in by the account\'s own sites row on a published site.'
        : 'Before the switch this was let in only because the Vercel project exists (no stamp, no claim).',
      ...(a.hint ? [`The editor's last address was ${a.hint}. If the shop was renamed, the new address needs its own owner row.`] : []),
      'LEGACY_DEPLOY_OWNER_ROWS is on and this site has no site_owners row, so nothing was published.',
      `If this account owns the site: node scripts/admin-sites.mjs set-web-owner ${a.slug} <their email>`,
      'If it does not (for example a PrimeHub site in the same Vercel team), there is nothing to do.',
    ],
  };
}

const ALERT_WINDOW_MS = 6 * 3600 * 1000;
const ALERT_TIMEOUT_MS = 4000;
const ALERT_MAX_KEYS = 500;

/**
 * Sends the alert at most once per site and account per window on this instance: any signed-in
 * account can cause a refusal, and the mail quota is shared with customer mail. Never throws, and
 * waits at most `timeoutMs`. A failed or timed-out send is forgotten, so a later refusal tries again.
 */
export function makeDeployOwnerAlerter(
  send: (subject: string, lines: string[]) => Promise<void>,
  opts: { now?: () => number; windowMs?: number; timeoutMs?: number; maxKeys?: number } = {},
): (a: DeployOwnerAlert) => Promise<boolean> {
  const now = opts.now ?? Date.now;
  const windowMs = opts.windowMs ?? ALERT_WINDOW_MS;
  const timeoutMs = opts.timeoutMs ?? ALERT_TIMEOUT_MS;
  const maxKeys = opts.maxKeys ?? ALERT_MAX_KEYS;
  const sent = new Map<string, number>();
  return async (a) => {
    const key = `${a.slug}|${a.userId}`;
    const t = now();
    const last = sent.get(key);
    if (last !== undefined && t - last < windowMs) return false;
    sent.delete(key);
    sent.set(key, t);
    while (sent.size > maxKeys) sent.delete(sent.keys().next().value as string);
    try {
      const { subject, lines } = deployOwnerAlertMail(a);
      await withTimeout(Promise.resolve().then(() => send(subject, lines)), timeoutMs, 'deploy owner alert');
      return true;
    } catch (e: any) {
      sent.delete(key);
      console.error(`[Deploy Site] ${a.slug}: owner alert failed (ignored):`, e?.message || e);
      return false;
    }
  };
}
