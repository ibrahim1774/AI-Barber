// H76: the old /api/deploy-site only on a server-side owner row (switch LEGACY_DEPLOY_OWNER_ROWS,
// read as === '1', default off).
//
// lib/deployAuth.ts lets a caller deploy a web site that has NO site_owners row under these
// interim rules. Switch on, none of them lets anyone in on such a slug:
//   - 'own-sites-row': the site is published (stamped) and the caller's own `sites` row is the
//     only claim on its address. `sites` rows are user-writable under RLS, so this is no proof.
//   - 'existing-project': the site is not stamped and its Vercel project exists. That is any
//     project in the team, PrimeHub sites included, and it needs no claim at all.
//   - 'paid-checkout': a fresh paid checkout naming a slug that is already live (stamp or
//     project). Any account can open a checkout for a slug with no owner row and pay the cheapest
//     plan. A real first publish is not live yet, and the buyer's own later deploys pass on the
//     owner row the checkout recorded (it carries the session).
//   - 'rename': a new project for the editor's old address, accepted on the caller's `sites` row
//     for that old address. Switch on, the caller must hold the OLD address's site_owners row
//     (renameOwnerRow), and the new address gets the same owner before anything is deployed.
// Each refusal is 403 'owner-not-set' (this request deploys nothing) and the owner is alerted
// (api/deploy-site.ts), so a real customer can be given an owner row by hand
// (scripts/admin-sites.mjs set-web-owner) after checking who paid.
//
// The switch covers /api/deploy-site only. A paid checkout's own server publish (the Stripe
// webhook after 90 s, api/publish-sweeper.ts for 48 h: lib/publishSite.ts) has no owner check: it
// deploys the stored copy (api/save-pending-site.ts needs no sign-in) to any slug whose live page
// does not answer with our published-at marker within 8 s, PrimeHub projects included. So a
// refused paid checkout may still be published by the webhook; the alert says so.
//
// Not changed by the switch: the owner list's own answer (owner, or 403 for anyone else), the
// admin, app (iOS) slugs, a checkout's first publish of a slug that is not live, the buyer's own
// replay, the co-claim refusal and the brand-new-project refusal. Known gap: a slug whose row is
// not claimed yet (claim email only) is still a row, so it keeps the interim rules
// (docs/one-account-app-contract.md 6f).
//
// H78 review round 3 (CLAIM_NEEDS_EMAIL_PROOF=1, lib/emailProof.ts): a rename whose old address has a row waiting for
// the caller's own email, refused only because the caller has no hand proof, gets the same 403 'owner-not-set' but no
// owner alert (a log line only). The alert says the site has no site_owners row and offers set-web-owner after checking
// the Stripe checkout email, which here is the caller's own email by construction: following it would make whoever
// registered the address the owner. The remedy is the hand proof (contract 2c), after which the caller claims the row
// and the rename goes through. Every other refused rename alerts as before.
//
// Turn it on ONLY after the owner backfill is applied (with the owner's yes) and every multi-claimant
// and unmatched site has its owner set by hand (scripts/legacy-owner-report.mjs lists them).
// Otherwise every legacy customer is locked out.
import { withTimeout } from './ios/timeout.js';
import { claimNeedsEmailProofOn } from './emailProof.js';
import { claimWaitsForProof, normEmail, webOwnerDecision, type OwnerUser, type SiteOwnerRow, type SiteOwnerStore } from './siteOwners.js';

export const legacyDeployOwnerRowsOn = (): boolean => process.env.LEGACY_DEPLOY_OWNER_ROWS === '1';

export const OWNER_NOT_SET = 'owner-not-set';

/** What the owner is told about a refused deploy. */
export interface DeployOwnerAlert {
  /** The slug that was refused (for a rename: the NEW address). */
  slug: string;
  /** The signed-in caller; null only for a signed-out paid checkout. */
  userId: string | null;
  email: string | null;
  /** The interim rule that would have let the caller in with the switch off. */
  rule: 'own-sites-row' | 'existing-project' | 'paid-checkout' | 'rename';
  /** The editor's deployedUrl label when it names another slug (for a rename: the old address). */
  hint: string | null;
  /** 'paid-checkout' only: the session that was refused and who paid it. */
  checkout?: { sessionId: string; payerEmail: string | null };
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
  // A refused rename is fixed on the OLD address: once it has an owner row, the owner's next
  // publish creates the new address with the same owner.
  const fixSlug = a.rule === 'rename' && a.hint ? a.hint : a.slug;
  const why: Record<DeployOwnerAlert['rule'], string> = {
    'own-sites-row': 'Before the switch this was let in by the account\'s own sites row on a published site.',
    'existing-project': 'Before the switch this was let in only because the Vercel project exists (no stamp, no claim).',
    'paid-checkout': 'Before the switch this was let in by a paid checkout, although the site was already live and has no owner row.',
    rename: `Before the switch this was let in as a rename from ${a.hint ?? '(unknown)'}, on the account's own sites row for that address.`,
  };
  return {
    subject: `Site publish refused, no owner on record: ${a.slug}`,
    lines: [
      `site: ${a.slug} (https://${a.slug}.vercel.app)`,
      `account: ${a.userId ?? '(not signed in)'}`,
      `email: ${a.email ?? '(unknown)'}`,
      ...(a.checkout ? [`checkout: ${a.checkout.sessionId}, paid by ${a.checkout.payerEmail ?? '(no email)'}`] : []),
      why[a.rule],
      ...(a.rule === 'rename'
        ? [`It is a rename from ${fixSlug}: the account does not hold that address's site_owners row, so no new address was made.`]
        : a.hint ? [`The editor's last address was ${a.hint}. If the shop was renamed, the new address needs its own owner row.`] : []),
      'LEGACY_DEPLOY_OWNER_ROWS is on and this site has no site_owners row, so this publish was refused.',
      // The switch covers /api/deploy-site only. The checkout's own server publish (lib/publishSite.ts) has no owner check.
      ...(a.rule === 'paid-checkout'
        ? ['The Stripe webhook (about 90 seconds after payment) and the publish sweeper (for 48 hours) do not go through this check: they still publish the payer\'s stored copy unless the live page already answers as one of our sites. Check the live site now: it may already show the payer\'s page.']
        : []),
      'A refused publish is not proof of ownership. Check the Stripe checkout email for this site and its Vercel project before you set an owner.',
      `If you have confirmed who paid for ${fixSlug}: node scripts/admin-sites.mjs set-web-owner ${fixSlug} <their email>`
        + (a.rule === 'rename' ? ', then ask them to publish again.' : ''),
      a.rule === 'paid-checkout'
        ? 'If the payer does not own this site (for example a PrimeHub site in the same Vercel team): refund the payment, and check the live site, because the webhook may have replaced it with the payer\'s copy.'
        : 'If it does not (for example a PrimeHub site in the same Vercel team), there is nothing to do.',
    ],
  };
}

/**
 * Switch on, a rename (a new project for the editor's old address) needs the caller to own the
 * OLD address in site_owners (an unclaimed row is claimed on the way, as everywhere). The new
 * address then gets the same owner BEFORE the deploy (so a live project never exists without a
 * row): same owner email and source, no checkout session (the pay-first one-site-per-session
 * check reads that), except a web-app row's 'webapp:' tag. Answers:
 *   'ok'        the caller owns the old address, and now the new one;
 *   'not-owner' another account holds the old address's row, or got a row on the new one first;
 *   'no-owner'  the old address has no row the caller holds (or there is no owner list);
 *   'waits-for-proof'  only with CLAIM_NEEDS_EMAIL_PROOF=1: the old address's row waits for the caller's own email and
 *               the switch alone stopped the claim (no hand proof). Refused like 'no-owner', but with no owner alert.
 * Throws on a failed read or write (the caller answers 503).
 */
export async function renameOwnerRow(
  oldSlug: string,
  newSlug: string,
  user: OwnerUser,
  store: SiteOwnerStore | undefined,
  now: () => number,
  ms: number,
): Promise<'ok' | 'not-owner' | 'no-owner' | 'waits-for-proof'> {
  if (!store) return 'no-owner';
  const verdict = await withTimeout(webOwnerDecision(oldSlug, user, store, now), ms, 'old site owner lookup');
  // H78 review round 3: the extra read happens only with CLAIM_NEEDS_EMAIL_PROOF on (switch off: exactly as before).
  if (verdict === 'no-owner' && claimNeedsEmailProofOn()) {
    const waitingRow = await withTimeout(store.get(oldSlug), ms, 'old site owner read');
    if (waitingRow && claimWaitsForProof(waitingRow, user)) return 'waits-for-proof';
  }
  if (verdict !== 'owner') return verdict;
  const oldRow = await withTimeout(store.get(oldSlug), ms, 'old site owner read');
  if (!oldRow || oldRow.user_id !== user.id) return 'not-owner';
  const ownerEmail = normEmail(oldRow.owner_email) ?? normEmail(user.email);
  if (!ownerEmail) return 'no-owner'; // 013 needs an owner email on an owned row
  // A web-app row's 'webapp:<subscription>' tag is kept, so the account's legacy mark (lib/account/plan.ts: any owned row
  // without it) does not change. It is never a Checkout Session id, so the pay-first check never sees it.
  const tag = oldRow.checkout_session_id?.startsWith('webapp:') ? oldRow.checkout_session_id : null;
  const row: SiteOwnerRow = { slug: newSlug, user_id: user.id, claim_email: null, owner_email: ownerEmail, source: oldRow.source, checkout_session_id: tag };
  if (await withTimeout(store.insertIfAbsent(row), ms, 'new site owner write')) {
    console.log(`[Deploy Site] ${newSlug}: owner row copied from ${oldSlug} for a rename by ${user.id}`);
    return 'ok';
  }
  // Someone recorded a row first (e.g. a checkout email on a slug not live yet): only the caller's own counts.
  const newRow = await withTimeout(store.get(newSlug), ms, 'new site owner read');
  return newRow?.user_id === user.id ? 'ok' : 'not-owner';
}

const ALERT_WINDOW_MS = 6 * 3600 * 1000;
const ALERT_TIMEOUT_MS = 4000;
const ALERT_MAX_KEYS = 500;
const ALERT_MAX_PER_HOUR = 10;
const HOUR_MS = 3600 * 1000;

/** The one mail sent when the hourly cap is reached (operator only). */
export function deployOwnerAlertsPausedMail(maxPerHour: number): { subject: string; lines: string[] } {
  return {
    subject: 'Site publish refusals: owner alerts paused for the rest of the hour',
    lines: [
      `More than ${maxPerHour} publishes were refused for a missing site_owners row within one hour on one server, so the rest of this hour's refusals are not mailed.`,
      'Each one is still logged: search the server logs for "owner alert not mailed".',
      'This many can mean someone is trying many sites, or LEGACY_DEPLOY_OWNER_ROWS went on before the owner backfill was applied.',
    ],
  };
}

/**
 * Sends the alert at most once per site and account (a rename: per old address and account; signed
 * out: per site and checkout session) per window on this instance: any signed-in
 * account can cause a refusal, and the mail quota is shared with customer mail. On top of that, at
 * most `maxPerHour` alerts are attempted per hour on this instance in all, then one "paused" mail;
 * each further refusal that hour is only logged and is not remembered (a later one is mailed once
 * the hour is over). A warm instance therefore sends at most maxPerHour + 1 mails an hour; a cold
 * instance starts afresh. Never throws, and waits at most `timeoutMs` per mail. A failed or
 * timed-out send still counts toward the cap, and its key is forgotten, so a later refusal tries again.
 */
export function makeDeployOwnerAlerter(
  send: (subject: string, lines: string[]) => Promise<void>,
  opts: { now?: () => number; windowMs?: number; timeoutMs?: number; maxKeys?: number; maxPerHour?: number } = {},
): (a: DeployOwnerAlert) => Promise<boolean> {
  const now = opts.now ?? Date.now;
  const windowMs = opts.windowMs ?? ALERT_WINDOW_MS;
  const timeoutMs = opts.timeoutMs ?? ALERT_TIMEOUT_MS;
  const maxKeys = opts.maxKeys ?? ALERT_MAX_KEYS;
  const maxPerHour = opts.maxPerHour ?? ALERT_MAX_PER_HOUR;
  const sent = new Map<string, number>();
  let hourStart = -Infinity;
  let hourCount = 0;
  let pausedSent = false;
  const mail = async (subject: string, lines: string[]) =>
    withTimeout(Promise.resolve().then(() => send(subject, lines)), timeoutMs, 'deploy owner alert');
  return async (a) => {
    // A refused rename is keyed on the OLD address (the one to fix): the new name is the caller's
    // choice, so keying on it would let one account send a mail per name asked for.
    const site = a.rule === 'rename' && a.hint ? `rename:${a.hint}` : a.slug;
    const key = `${site}|${a.userId ?? `checkout:${a.checkout?.sessionId ?? ''}`}`;
    const t = now();
    const last = sent.get(key);
    if (last !== undefined && t - last < windowMs) return false;
    // The overall cap: the per-key window alone lets K accounts × N un-owned projects send K × N mails.
    if (t - hourStart >= HOUR_MS) { hourStart = t; hourCount = 0; pausedSent = false; }
    if (hourCount >= maxPerHour) {
      console.warn(`[Deploy Site] ${a.slug}: owner alert not mailed (over ${maxPerHour} this hour on this instance): rule ${a.rule}, account ${a.userId ?? '(not signed in)'}${a.checkout ? `, checkout ${a.checkout.sessionId}` : ''}${a.hint ? `, hint ${a.hint}` : ''}`);
      if (!pausedSent) {
        pausedSent = true;
        const { subject, lines } = deployOwnerAlertsPausedMail(maxPerHour);
        await mail(subject, lines).catch((e: any) => console.error('[Deploy Site] owner alerts paused mail failed (ignored):', e?.message || e));
      }
      return false;
    }
    hourCount++;
    sent.delete(key);
    sent.set(key, t);
    while (sent.size > maxKeys) sent.delete(sent.keys().next().value as string);
    try {
      const { subject, lines } = deployOwnerAlertMail(a);
      await mail(subject, lines);
      return true;
    } catch (e: any) {
      sent.delete(key);
      console.error(`[Deploy Site] ${a.slug}: owner alert failed (ignored):`, e?.message || e);
      return false;
    }
  };
}
