// H114: the custom-domain owner check only on a site_owners row (switch DOMAIN_OWNER_ROWS, read as
// === '1' at each request, default off).
//
// authorizeSiteOwner (lib/deployAuth.ts) decides who may buy, claim, see, open the billing portal for, and
// turn renewal off or on for a web site's $39/year custom domain: the old domain routes
// (api/create-domain-checkout.ts, api/purchase-domain.ts, api/web-domain.ts) and POST /api/web-app/domain.
// When the slug has no site_owners row the caller holds, it fell back to the interim `sites` rule: the
// caller's own `sites` row claiming the slug's address (or the stored copy's stamp) is enough when no other
// account claims it. `sites` rows are user-writable under RLS (any account may insert one with any
// deployed_url), so that is no proof:
//   - a legacy customer with no `sites` row of their own (or none on that address) could have a stranger
//     insert one, become the only claimant, open the billing portal and cancel the domain or turn its
//     renewal off;
//   - a stranger's extra row on the owner's address makes two claimants, and the owner is refused (403).
//
// Switch on, a web slug (no ios_purchases row) passes only when the owner list says the caller is the owner:
// a site_owners row with their account, or an unclaimed row whose checkout email is the caller's confirmed
// email (claimed on the way, as everywhere; EMAIL_PROOF_FOR_CLAIM and CLAIM_NEEDS_EMAIL_PROOF apply). Anything else (no row, a row
// waiting for another email, no owner list) is 403 not-authorized, the same answer a refused caller gets
// today. Neither `sites` nor the stored copy is read. A failed owner-list read is 503, as before.
// Unchanged: no sign-in (401), the admin, app (iOS) slugs, DEPLOY_DENY_OWN_PROJECTS, and every caller the
// owner list already decided. Switch off: every answer is exactly as before and nothing new is read.
//
// Turn it on only after the owner backfill is applied and every legacy site with a domain has its owner
// set (docs/one-account-app-contract.md 6f). Until a site has a row its owner holds, its owner cannot see
// the domain panel, open the billing portal or turn renewal off (the Stripe webhook still finishes a paid
// domain and renews it), so support has to act for them. Review round 3: while CLAIM_NEEDS_EMAIL_PROOF is on, a row
// waiting for an email is resolved by the hand-proof steps of contract 2c for the account whose email it waits for
// (that account then claims it at its next domain call), never by set-web-owner on the email match alone.
export const domainOwnerRowsOn = (): boolean => process.env.DOMAIN_OWNER_ROWS === '1';
