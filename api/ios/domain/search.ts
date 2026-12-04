import { endpoint, readBody } from '../../../lib/bookings/http.js';
import { clientIp, publicLimiter } from '../../../lib/bookings/rateLimit.js';
import { runDomainSearch } from '../../../lib/ios/domainFlow.js';
import { liveVercelDomains, registrantContact } from '../../../lib/ios/vercelDomains.js';
import { supabaseDomains, type DomainsRepo } from '../../../lib/ios/domainsRepo.js';
import { serviceClient } from '../../../lib/bookings/repo.js';
import { webDomainFixesOn } from '../../../lib/webApp/domainFixes.js';

/** WEB_DOMAIN_FIXES (H161): the held-name lookup, built on first use so a database set-up error stays inside the search's fail-open check. */
function heldRepo(): Pick<DomainsRepo, 'byDomain'> {
  let repo: DomainsRepo | null = null;
  return { byDomain: (d) => (repo ??= supabaseDomains(serviceClient())).byDomain(d) };
}

// POST { transactionId?, q } → { results: [{ domain, available, eligible }] } (.com only).
// Never asks Apple (the transactionId is only a hashed rate-limit key). 10/min per IP and
// 10/min per transaction, shared across instances (lib/ios/domainFlow.ts).
export default endpoint('POST', (req) => runDomainSearch(readBody(req), { vercel: liveVercelDomains(), contact: registrantContact(), limiter: publicLimiter, ...(webDomainFixesOn() ? { repo: heldRepo() } : {}) }, clientIp(req.headers as any)), {
  tag: 'ios/domain/search',
});
