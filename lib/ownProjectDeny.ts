// H74: the product's own Vercel projects are never a customer site (switch DEPLOY_DENY_OWN_PROJECTS,
// read as === '1' at each request, default off).
//
// lib/deploySite.ts deploys by project NAME into the scope of VERCEL_TOKEN (no team parameter), and
// lib/deployAuth.ts lets a signed-in account into any existing project with no owner row (the
// existing-project rule; LEGACY_DEPLOY_OWNER_ROWS closes it, but only after the owner backfill). So if
// one of the product's own projects sits in that scope, any account could replace it with its own
// HTML, and the custom-domain owner check (authorizeSiteOwner) takes the caller's own `sites` row as
// proof. Whether they share the scope was not checked here (no Vercel access): this list is a guard.
// Switch on, lib/deployAuth.ts refuses these names on a web slug (no ios_purchases row) with 403
// not-authorized, in authorizeDeploy and authorizeSiteOwner, for everyone, the admin included (no
// admin task deploys a customer site under one of these names). An app (iOS) slug keeps its rules.
// lib/checkoutGuard.ts also opens no site checkout for them (409 site-owned, nothing read), since the
// checkout's own server publish (Stripe webhook, sweeper: lib/publishSite.ts) skips deployAuth.
//
// The names are the ones this repo names as its own Vercel projects:
//   prime-barber-ai   the server and the old aibarber.org dashboard (package.json, docs/RUNBOOK-app-sites.md)
//   prime-barber-web  the live web client (vercel.json and middleware.ts rewrite primebarber.org to it)
//   prime-barber-app  the staging web client (docs/WEB-APP-REVIEW-2026-11-01.md, lib/webApp/webAppServer.ts)
//   prime-barber-blog the public blog (vercel.json rewrites /guides, /compare and /tools on primebarber.org to it)
// tests/ownProjectDeny.test.ts fails when vercel.json rewrites to a *.vercel.app project missing here.
// A slug is the exact project name (lib/deploySite.ts applies the same transform as slugify).

export const denyOwnProjectsOn = (): boolean => process.env.DEPLOY_DENY_OWN_PROJECTS === '1';

export const OWN_PROJECT_NAMES: ReadonlySet<string> = new Set(['prime-barber-ai', 'prime-barber-web', 'prime-barber-app', 'prime-barber-blog']);

/** True when the switch is on and this slug (already slugified) is one of the product's own project names. */
export const isDeniedOwnProject = (slug: string): boolean => denyOwnProjectsOn() && OWN_PROJECT_NAMES.has(slug);
