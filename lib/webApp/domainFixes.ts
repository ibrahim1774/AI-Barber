// WEB_DOMAIN_FIXES=1 (2026-12-01 bug hunt). Read as === '1'; unset or anything else = off, and then every reader behaves exactly
// as before. One switch for the web custom-domain fixes:
//  H161 a name another site already holds (a paid order still waiting to be set up by hand, a live name, or an older row that still
//       holds it) is refused BEFORE any charge on the web (one-click buy and the web Checkout: 409 'Domain is not available', the
//       answer a Vercel-taken name already gets), and shows as taken in the domain search. The legacy dashboard's Checkout is not
//       changed. A lookup error in the search leaves the results as Vercel gave them (the buy checks again before any charge).
//  H59  a web site whose domain order was ended by hand (Mark ended: the row stays 'transferred' / 'manual-ended' and keeps holding the
//       name) can order the SAME name again: the web sale lets it through when the registration is still ours (Vercel owned) or was
//       released (Vercel says available), and the manual claim hands the old row over (state failed, 'moved-to-new-subscription', the
//       same hand-over an own detached name gets) so the new order is not refused and refunded. A name still ours is flagged in the
//       order mail as already on the Vercel team. Another site's ended name, or a name someone else registered, is refused as today.
import type { DomainRow, DomainsRepo } from '../ios/domainsRepo.js';
import type { DomainFlowDeps, SearchResult } from '../ios/domainFlow.js';
import { withTimeout } from '../ios/timeout.js';

export const webDomainFixesOn = (env: Record<string, string | undefined> = process.env): boolean => env.WEB_DOMAIN_FIXES === '1';

/** A web order that the operator ended by hand (Mark ended): its row stays 'transferred' and still holds the name. */
export const isManualEnded = (row: Pick<DomainRow, 'state' | 'transferred_by'>): boolean => row.state === 'transferred' && row.transferred_by === 'manual-ended';

/**
 * H161: the name is held by an ios_domains row that is not this site's own name. This site's own 'detached' row and its own
 * manually ended row are left to the own-name rules of the claim (re-attach or hand over). Throws on a lookup error (the caller
 * answers 503 before any charge).
 */
export async function heldByOther(repo: Pick<DomainsRepo, 'byDomain'>, slug: string, domain: string): Promise<boolean> {
  const held = await repo.byDomain(domain);
  if (!held) return false;
  return !(held.site_slug === slug && (held.state === 'detached' || isManualEnded(held)));
}

/**
 * H59: this site's own manually ended row of this name, when the site may order the name again: the registration is still ours
 * (`pre` 'domain-taken' and Vercel owns it) or was released (`pre` null). Off, a price refusal, a test-mode row, another site's row: null.
 */
export async function ownEndedName(
  flow: Pick<DomainFlowDeps, 'repo' | 'vercel'>, slug: string, domain: string, pre: 'domain-taken' | 'domain-not-eligible' | null,
): Promise<DomainRow | null> {
  if (!webDomainFixesOn() || pre === 'domain-not-eligible') return null;
  const row = await flow.repo.byDomain(domain);
  if (!row || row.site_slug !== slug || row.simulated || !isManualEnded(row)) return null;
  if (pre === 'domain-taken' && !(flow.vercel && (await flow.vercel.owned(domain)))) return null;
  return row;
}

/** H161: the search's results with every name an ios_domains row holds shown as taken. Off, or no repo: unchanged. Never throws. */
export async function markHeldTaken(results: SearchResult[], repo: Pick<DomainsRepo, 'byDomain'> | undefined, env: Record<string, string | undefined> = process.env): Promise<SearchResult[]> {
  if (!webDomainFixesOn(env) || !repo) return results;
  const open = results.filter((r) => r.available);
  if (!open.length) return results;
  try {
    const held = await withTimeout(Promise.all(open.map(async (r) => ((await repo.byDomain(r.domain)) ? r.domain : null))), 3_000, 'held names');
    const taken = new Set(held.filter((d): d is string => !!d));
    return taken.size ? results.map((r) => (taken.has(r.domain) ? { ...r, available: false, eligible: false } : r)) : results;
  } catch (e: any) {
    console.error('[domains/search] held-name lookup failed (results as Vercel gave them; the buy checks again):', e?.code || e?.message || e);
    return results;
  }
}
