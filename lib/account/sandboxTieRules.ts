// H3 SANDBOX_TIE_RULES=1 (read as === '1', default off): Apple Sandbox and Production purchases are kept apart at the tie points.
//  (a) On a deployment whose Stripe key is LIVE, a Sandbox purchase (TestFlight, App Review) is ALSO judged against the account's Production web
//      facts (live web_app_sites, live card plan, the Production address row; lib/account/mayTake.ts). Today it is judged only against Stripe
//      test-mode rows, so on production it is tied to a paying web account and its booking shop. A Production web or mixed account now refuses it
//      ('web-account' / 'mixed', environment Sandbox: never emailed, never a plan signal). A failed read of those facts keeps today's answer.
//      A test-key deployment, an unknown key, and every Production purchase are unchanged.
//  (b) The one-site check of /api/ios/publish and /api/ios/transfer (liveSitesOfUser) no longer lets a Sandbox site refuse a Production purchase:
//      for a Production purchase the account's Sandbox sites are left out. A Sandbox purchase still counts every site, as today.
// Off: nothing new is read and every answer is as before.
export const sandboxTieRulesOn = (env: Record<string, string | undefined> = process.env): boolean => env.SANDBOX_TIE_RULES === '1';

/**
 * (b): the account's sites that count against a purchase in the one-site check. Switch off, a Sandbox (or unknown) purchase: all of them, as
 * today. Switch on and a Production purchase: every site but the Sandbox ones (a site of unknown environment still counts).
 */
export function sitesCountedFor<T extends { environment?: string | null }>(rows: T[], purchaseEnv: string | null | undefined, on: boolean = sandboxTieRulesOn()): T[] {
  if (!on || purchaseEnv !== 'Production') return rows;
  return rows.filter((r) => r.environment !== 'Sandbox');
}

/**
 * H85 SANDBOX_IGNORE_TEST_WEB=1 (read as === '1', default off): on a deployment whose Stripe key is LIVE, a Sandbox purchase's own (Sandbox) reading
 * no longer sees the account's Stripe TEST-mode web facts (test web_app_sites, test card plans) nor a Sandbox address row held by the web. Those rows
 * come from the staging web app; the production plan answer never shows them, so they must not refuse a purchase there. A Sandbox address row held
 * by an Apple purchase still counts (a second Apple ID). A test-key deployment and every Production purchase are unchanged. With SANDBOX_TIE_RULES
 * also on, a Sandbox purchase on production is judged by the production web facts only. The address step of /api/ios/publish (lib/ios/publishFlow.ts
 * tryTake) still refuses at ONE_SITE_GUARD=1 when the staging web app holds the account's Sandbox address and it is published, or unpublished while a
 * staging web publish is in progress (webInflight; the table is shared with staging). So at that tie point (mayTake addressStepAt /
 * addressStepFollows) such a row keeps the switch-off decision: when the staging rows refuse, at ONE_SITE_GUARD=1 refused before the purchase is
 * linked, with planLive, as with the switch off. Other tie points (shop/plan, Move) ignore it; a purchase linked there is refused at its first publish
 * by the address step at ONE_SITE_GUARD=1 (409 account-has-site, web-account, no planLive).
 */
export const sandboxIgnoreTestWebOn = (env: Record<string, string | undefined> = process.env): boolean => env.SANDBOX_IGNORE_TEST_WEB === '1';
