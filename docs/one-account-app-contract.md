# One account: what the app must do (contract for the 1.2 app builders)

Written from the server handlers on branch `1acct/wave-c`. Every status and error code below was checked against the handler that sends it. Plain English, no prices, no links to the web app inside the app for a web payer.

## 1. Who the app is talking to

Send these on every request to the endpoints below:

- `Authorization: Bearer <Supabase access token>`.
- `X-PB-Build: <build number>` (any non-empty text). This is how the server knows the caller is the native app. A browser never sends it. Builds 55 and 1.1 do not send it and keep working exactly as before. Without the header the server treats you as a browser, so do not leave it out in 1.2.

## 2. Site mode: what the app does in each

Ask `GET /api/shop/plan` (bearer). With the plan answer switched on the response has `capabilities.siteMode`, one of:

| siteMode | Who | What the app does |
|---|---|---|
| `account` | A web account the rollout covers, AND the draft engine is really usable on the server (`WEB_APP_RELIABILITY`, `WEB_APP_CHECKOUT` and `WEB_APP_ENTITLEMENTS` all on); otherwise the same account is `web-only` | Uses the draft store and the drafted publish (sections 3 and 4). The draft is the only copy that is edited. No old iOS publish, no old Restore. |
| `web-only` | A web account the rollout does not cover yet, including while the switch is fully off | No editing, no autosave, no paywall, no publish. Show the "your website is managed on the web" text. Every draft, publish and kept-copy call answers 403 `not-account-mode`. |
| `device` | Apple accounts, two-site accounts, and accounts with nothing yet | Today's behaviour exactly: the phone copy, `/api/ios/publish`, `/api/ios/site`, the Apple paywall. |

Rules:

- `siteMode: "unknown"`: the server switch is on but it could not read this account just now. The answer still has the old fields and no `kind` and no `site`. Treat it exactly like a failed plan answer: "Checking your plan. Try again." No paywall, no editor. Never read it as `device`, and never read a missing `siteMode` as `device` for an account that earlier said `account` or `web-only`. (A missing `siteMode` means the server switch is off, which is the old world.)
- If the plan answer fails and nothing is stored for this account: show "Checking your plan. Try again." with a Try again button. No paywall, no editor, no autosave. If an earlier answer is stored, use it until a fresh one arrives.
- `device` without a server answer is only for a signed-out phone.
- A web account is never `device`. If the answer says `web-only` the app must not fall back to the Apple flow.

## 2b. Sign-in outages answer 503, not 401 (when the switch is on)

With `AUTH_OUTAGE_503=1` the web-app endpoints (draft, publish, publish-status, kept-copy, take-offline, delete-account, me, checkout, portal, price-group, contact-phone, session, upload-proxy, domain, service-copy) tell two cases apart:

- The sign-in service says the token is not valid (401 or 403 from it): the endpoint answers 401 `unauthorized`. The user is signed out.
- The sign-in service could not be asked or did not answer properly (network error, 5xx, 429): the endpoint answers 503 `temporarily-unavailable`. The user is still signed in. Show a retry, never the sign-in screen, and do not clear the stored session.

With the switch off (today) both cases are 401, so the app cannot tell them apart.

## 3. Drafts (account mode only)

`GET /api/web-app/draft` returns `{ draft }` (null when there is none). `PUT /api/web-app/draft` with `{ id, site_data, expectedRevision }` returns `{ draft, seoProblems }`.

| Status and code | Meaning | What the app does |
|---|---|---|
| 200 | Saved, or an identical save | Keep the returned `revision`. |
| 400 `invalid_draft` | Bad shape, or data URL images | Fix the data; images must be uploaded and sent by URL. |
| 401 `unauthorized` | No or bad token | Sign in again. |
| 403 `not-account-mode` | The account is not in account mode | Stop using drafts, go by `siteMode`. |
| 404 `not_found` | The draft engine is off on this server | Treat as unavailable, do not retry in a loop. |
| 409 `draft_changed` (body has the current `draft`) | Another device or tab saved first | Ask which list to keep, then save again with the new revision. |
| 413 `draft_too_large` (`maxBytes`) | Over 1 MB | Nothing to retry; reduce the data. |
| 429 `rate_limited` | Too many saves (about 120 a minute) | Wait the `Retry-After` seconds. |
| 503 `temporarily-unavailable` or `save_unavailable` | The server could not decide or save | Try again later; never fall back to the old route. |

## 4. Drafted publish (account mode only)

`POST /api/web-app/publish` with this body and nothing else that matters:

```
{ draftId, revision, baseVersion?, republish?, bookingChoice, ownBookingUrl }
```

- `draftId` and `revision`: the saved draft revision to publish. Required. Never send `siteData`; the server ignores the phone's own copy and uses the saved draft.
- `baseVersion`: the server version the app last saw, as today.
- `republish: true`: only when the barber deliberately republishes a site that was taken offline.
- `bookingChoice`: always send it. One of `own`, `aibarber`, `call` (the same names as the app's `BookingChoice`). Anything else is a 400.
- `ownBookingUrl`: the barber's own booking link as an absolute `https` address, or an empty string when they have none. An unusable link (not http or https, has a user name or password, has spaces, is over 2048 characters, or points at one of our own sites) is dropped as if it was empty. It does not fail the publish.

The server decides the Book and Shop buttons from the plan, the shop and the store switch, and refreshes the team cards from the live team (drops removed or inactive members, never adds). `aibarber` with bookings off or no open shop falls back to `ownBookingUrl` when one was sent, else no Book button.

| Status and code | Meaning | What the app does |
|---|---|---|
| 200 `{ siteId, deployedUrl, republished, version, editedBy, editedAt }` | Live | Store the version. |
| 400 `invalid_booking_fields` | `bookingChoice` is not one of the three | App bug; fix the value. |
| 400 `invalid_draft`, 400 with `reason: logo-folder` | The saved draft cannot be rendered | Ask the barber to fix it. |
| 401 `unauthorized` | Sign in again | |
| 402 `subscription-inactive` | No paid or free web plan | Show the plan text; no paywall link for a web payer. |
| 403 `not-account-mode` | Not in account mode | Go by `siteMode`. |
| 403 `phone-required` | A free account needs its phone number saved first | Ask for the number. |
| 409 `use-drafted-publish` | Sent without `draftId` and `revision` | App bug. |
| 409 `publish_in_progress_or_draft_changed` | The named revision is not the saved one, or a publish is running | Reload the draft, then publish again. |
| 409 `site-updated` (with `site`) | The server copy changed since `baseVersion` | Show the server copy to review, as on the web. |
| 409 `slug-owned` (may carry `reason: account-has-site`) | The address cannot be given to this account | Show a "contact support" style message; do not retry. |
| 429 `rate-limited` | Too many requests | Wait `Retry-After`. |
| 503 `publish_retry_required` (`intentId`) | The publish is queued and will finish on the server | Show "Publishing. Check again shortly." and refresh later. Do not publish again at once. |
| 503 `temporarily-unavailable` | Lookup failed, or the draft engine is off | Try again later. Never send the phone's copy another way. |
| 404 `not_found` | Web plans are off on this server | Unavailable. |

## 5. Kept copies

`POST /api/account/kept-copy` with `{ kind, siteData, slug?, sourceVersion? }`. `kind` is `phone-draft` or `account-copy-before-replace`. Use it to set aside a whole-site copy instead of overwriting something. Same content again is a success. The server keeps 50 copies per account for 90 days.

| Status and code | Meaning |
|---|---|
| 200 `{ ok: true, stored }` | Stored, or already there (`stored: false`). Either way it is safe. |
| 400 `invalid_kept_copy` | Bad kind or body. |
| 401 `unauthorized` | Sign in again. |
| 403 `not-account-mode` | Only account mode may store copies. |
| 404 `not_found` | Feature is off here. |
| 413 `kept_copy_too_large` (`maxBytes`) | Over 1 MB. |
| 429 `rate_limited` | About 30 a minute. |
| 503 `kept_copy_unavailable` | Could not store now. Do not discard the copy on the phone until a call succeeds. |

## 6. Old iOS routes with the header

`POST /api/ios/publish` and `POST /api/ios/site` (Restore), sent WITH `X-PB-Build`:

- 409 `use-account-publish`: the account is a web account (mode `account` or `web-only`). Never use these routes for it. Re-read the mode (`GET /api/shop/plan`) and go by `siteMode`; do not retry the old route. This answer only exists while `ACCOUNT_PLAN_V2=1`. With it off these routes answer exactly as for a call without the header, whatever the app sends, so the app and the server always agree on whether modes exist.
- 503 `temporarily-unavailable`: the mode could not be read (with `ACCOUNT_PLAN_V2=1`). Try again later. A missing or unknown Stripe key never causes this for an Apple account: the server treats the caller as `device` on these old routes.
- Otherwise the route answers as before.

**Delete and take offline: ONE route each, for every account (6a).** With `ACCOUNT_PLAN_V2=1` AND `X-PB-Build` the app calls only `POST /api/ios/delete-account` and `POST /api/ios/take-offline`. There is no route hopping and no `use-account-delete` or `use-account-take-offline` answer any more. The server picks the right action for the account and reports what it did. Without the header, or with `ACCOUNT_PLAN_V2` off, both routes answer exactly as before, with none of the new fields below.

`POST /api/ios/delete-account` (bearer; optional body `{ transactionId?: string }`). Deletes the account whatever its kind. Any live card plan (web, two-site, or an Apple account that also has one) is cancelled first, whatever `APP_DELETE_CANCELS_WEB` and `WEB_APP_ENTITLEMENTS` say. All the account's sites go down and are purged (web sites, and Apple sites tied to its purchases). Send `transactionId` (the Apple transaction the phone has) if you have one: when Apple confirms it and the purchase was published signed out (no account on it), that site is taken down and purged too. A transaction that does not verify, or one that belongs to this account anyway, changes nothing; if Apple cannot be reached the call is 503 and nothing is done.

What happens, in this order, and what a failure leaves behind:
1. Reads (503 `temporarily-unavailable`, nothing done): the account's Apple purchases, its kind and Stripe history, and the optional transaction.
2. Stripe is asked what to cancel (read only). It is skipped, with no owner alert, only when the account has no Stripe history (no customer, no web plan), is an Apple account or has no site, AND Stripe says the user has no Checkout session (a payer whose webhook has not landed has no local row yet). If Stripe cannot be asked for the sessions, the normal path decides. A refusal here is 500 `delete-failed`, nothing done.
3. A publish in progress: 409 `{ error: 'publish-in-progress' }`, nothing done. Wait for the publish to settle and try again.
4. The shop is closed: upcoming bookings are cancelled and customers emailed, refunds started. If a later step fails, this may already have happened.
5. The card plan and the domain subscription are cancelled. If a Stripe call fails here: 500 `{ error: 'delete-failed', retryable: true, cardCancelFailed: true }`. The account and its sites are still there and a retry is safe, but bookings may already be cancelled and some subscriptions may already be cancelled.
6. Every site goes down, then is purged, then the account is deleted. A failure here is 500 `delete-failed` (no `cardCancelFailed`). If a card plan or domain subscription was already cancelled, the body also carries `cardPlanCanceled: true`: tell the owner the card plan is already cancelled and to try again. Some sites may already be offline; a retry finishes the job.
- 200 `{ deleted: true, ..., outcome: { cardPlanCanceled: boolean, appleSubscriptionActive: boolean } }`. `cardPlanCanceled` is true when any Stripe subscription was cancelled, the site plan or the domain subscription (it does not say which). `appleSubscriptionActive` is true when the account has any linked Apple purchase, in any environment, that is not known to be refunded or expired (it stays true after a site was taken offline, because Apple keeps billing), or when the body `transactionId` verified, or when the one-site guard recorded a purchase of this user that it refused to tie to the account. An expired purchase whose site the server still watches (no takedown recorded yet) also counts, because Apple may be retrying billing or in a grace period. Once the site was taken down the server cannot see a billing retry, so a purchase that Apple is still retrying after that may not be reported: the reminder text should say "if you still have a subscription". It only drives a reminder: if true, tell the user to cancel the Apple subscription in iPhone Settings, then Subscriptions; deleting the account does not cancel it.
- Every refusal at the closeShop stage (planning refusals, the shop could not be closed) is 500 `{ error: 'delete-failed', retryable: true }`; `cardCancelFailed: true` is added when it was a failed Stripe call. A publish in progress is the exception: 409 `publish-in-progress`, no `retryable`. Failures after the shop was closed (step 6) carry no `retryable`.
- `cardCancelFailed` is true only for a failed Stripe call on an account that has something to cancel. App text: "We couldn't delete your account right now. Try again later." Any other 500 `delete-failed` (a database error, a subscription this server cannot reach): show a plain "Try again later." Do not use `retryable` to tell the cases apart: some old failures also send it.
- 401 as today (no bearer, or a bearer that is not valid). 409 `move-in-progress` as today. Delete never answers 429: it is not rate limited.

`POST /api/ios/take-offline` (bearer; body `{ transactionId?: string, expect?: 'keep' | 'purge' }`). `transactionId` is the Apple transaction the phone has, if any. Send `expect` always: `keep` means the user was told nothing is deleted, `purge` means the user confirmed content will be deleted.
- Web account (kind `web`): the web site(s) go offline, the saved copy, photos and phone number are kept, the live address is forgotten (draft engine on or off). No transaction is needed. If the app sends one and Apple confirms it is bound to a site this caller may remove (its own, or one published signed out), that Apple site is taken offline instead, as in the next line; a transaction that does not verify, has no site or belongs to another account is ignored.
- Apple or no-site account with a valid transaction: today's behaviour for the Apple site: content is purged unless the server keeps it (`SAFE_TAKE_OFFLINE=1`).
- Two-site account (kind `mixed`): with a transaction, the Apple site as above; without one, the web site, kept.
- If you sent `expect: 'keep'` but this call would purge: 409 `{ error: 'confirm-purge' }`, nothing done. This holds for any build that sends `X-PB-Build`, even when `ACCOUNT_PLAN_V2` is off, so a phone holding a stale mode is never purged after "Nothing is deleted". Ask the user to confirm, then call again with `expect: 'purge'`. `expect: 'purge'` when content will be kept simply proceeds. No `expect`: treated as `purge` for an Apple site (today), proceeds for the web site.
- 200 `{ ..., outcome: { site: 'web' | 'apple', contentKept: boolean, otherSiteLive: boolean, domainDetached: boolean, domainReattachesOnPublish: boolean } }`. (`outcome.site` is unrelated to the `site` field of the plan answer.)
- Custom domain: `domainDetached` is true when the site had a custom domain, which this call detached from the website. `domainReattachesOnPublish` is true when a later publish lifts the owner's removal, so the server may put the domain back by itself: always for an Apple site; for a web site only when the server keeps content on take offline for it (`SAFE_TAKE_OFFLINE=1`). Apple site (`outcome.site` is `apple`): the domain stays paid and stays the owner's, and publishing again brings it back; word the message from these two fields. Web site (`outcome.site` is `web`): the two fields are not enough for a promise, so read the two custom domain rows of the 6b table and the wording rules under it before wording. In short: a connected domain is disconnected and its $39 a year subscription keeps billing; a domain order that was still waiting to be set up is closed and refunded (`domainDetached` is true for it too); when `domainReattachesOnPublish` is false there is no free way to add the name again and no way to do it in the app (the app's domain route, `POST /api/ios/domain/claim`, needs an App Store site purchase and an App Store domain purchase, which a web site does not have; the web only sells the name again, as a new subscription); when it is true the domain still does not come back if it was a waiting order, or a name not bought through the server's Vercel team. Never tell the owner of a web site to connect the domain again in Settings, that adding it again is free, or that publishing again is sure to bring it back. "Its custom domain is disconnected" is true in every case.
- Publishing again after a web take offline is accepted: the site comes back at the same address with the saved copy ("Publish again to bring it back"). A second web take offline on a site already offline answers 200 again, not 404; 404 `no-site` only when the account has no web site at all. Say what happened from `outcome`: "Nothing is deleted" only when `contentKept` is true. If `otherSiteLive` is true say the account's other website is still live (a two-site account takes down only the site you asked for).
- Exact answers the app's test double must reproduce: a bearer that is no longer valid, on a purchase linked to an account, is 403 `not-owner` (no bearer at all is 403 `sign-in-required`). A web account that names a transaction while Apple cannot be reached is 503 `{ error: 'apple-unavailable' }`; if the purchase database cannot be read it is 503 `{ error: 'temporarily-unavailable' }`. Nothing is done in either case.
- The Apple site's own checks come first, before `confirm-purge`: a missing transaction is 400 `bad-request`, a transaction with no site is 404 `no-site`, someone else's purchase is 403, so nobody is asked to confirm a purge that would then be refused.
- Rate limit: every caller is limited before the body is read: 429 `rate-limited` (Retry-After 60), or 503 `temporarily-unavailable` when the limiter store is down. A bearer that is no longer valid is treated as signed out: a purchase with no account can still be removed, a purchase linked to an account is 403 `not-owner` (no bearer at all: 403 `sign-in-required`).
- 404 `no-site` (nothing to take down), 409 `publish-in-progress` (nothing touched; wait for the publish to settle, try again), 400 `bad-request` for an invalid `expect` or, for an Apple account, a missing transaction, 503 `temporarily-unavailable` (a read failed, nothing done), 500 `remove-failed`.
- After a web take offline the same address is reused by the next normal publish. A custom domain that was detached is not something the barber can connect again in the app: see the custom domain bullet above and the 6b table.

`POST /api/ios/site` still answers a web account 409 `use-account-publish` (publish and sync only). Do not call it before take offline when the mode is web.

`POST /api/ios/publish` can answer **409 `account-has-site`** with `{ slug, reason }`:

- `reason: "web-account"`: this account already has (or is publishing) a website on the web. `slug` is that address, or an empty string when it has none yet. Do not say the account has a live website when `slug` is empty.
- `reason: "other-apple-id"`: the account's website belongs to a subscription bought with a different Apple ID. `slug` is that website's address.
- `reason: "mixed"`: the account would hold two websites. `slug` may be empty.
- The body also carries `planLive` for `web-account` and `mixed` (false = the account's web plan has ended; absent on address-conflict answers and `other-apple-id`, treat as true) and `accountEmail`: the signed-in caller's OWN email (never anyone else's), when it can be read. Use it to say which account already has the plan. It is only present for Production purchases. Show the same two texts as for `blockedPurchase` in section 7 (one for `web-account` and `mixed`, one for `other-apple-id`).
- In all cases the new subscription was not used and nothing changed on the website. Builds that only know `account-has-site` keep working: they read `slug`, and anything but `reason: "shop"` counts as "site".

## 6b. The web routes for the same two actions

`POST /api/web-app/take-offline` and `POST /api/web-app/delete-account` still accept a native caller with a web account (a `device` caller gets 403 `not-account-mode`), but the app no longer uses them: use the single routes in 6a. The table below still matters to the app: its last column says what `POST /api/ios/take-offline` (6a) does to a web site, and 6a's custom domain bullet points here. The web's own take offline and delete are unchanged, apart from the fields below: two about take offline, and `outcome` on the delete answer (see the end of this section). All are only added; a client that does not know them ignores them.

**Does a take offline keep the content? Two fields, no switch of their own:**

- `GET /api/web-app/me` carries a top-level boolean `takeOfflineKeepsContent` on every 200. It is true only when the server runs with `SAFE_TAKE_OFFLINE=1` (exactly `1`), else false. It is the same for every account and costs no extra read. Read it BEFORE the confirm, to word it. It describes the BROWSER's take offline (the route below, called without `X-PB-Build`). Field missing (an older server) means false.
- `POST /api/web-app/take-offline` answers 200 `{ ok: true, contentKept: boolean }`. `contentKept` is true when the published copy and photos were kept, false when they were deleted. Browser (no `X-PB-Build`, or `X-PB-Build` while `ACCOUNT_PLAN_V2` is off): the `SAFE_TAKE_OFFLINE` value. Native web account (`X-PB-Build` and `ACCOUNT_PLAN_V2=1`): always true. No other answer carries it: 401 `unauthorized`, 403 `not-account-mode`, 404 `no-site`, 404 `not_found`, 405 `method-not-allowed`, 409 `publish-in-progress` (native only), 500 `remove-failed` and 503 are as before. Field missing on a 200 (an older server) means false.
- `contentKept` and `takeOfflineKeepsContent` speak only about the published copy and photos. They say nothing about the mobile number or the custom domain (see the table).
- The app in native account mode does not use this route or word from `/me`: it calls `POST /api/ios/take-offline` (6a), where a web site's content is always kept and the answer's `outcome` says so. Never show a native web account the "photos are deleted" text because `/me` says false.

What a web take offline does (read in the code, `lib/webApp/deleteAccount.ts` `removeWebSitesOf`, `lib/ios/removeSite.ts`, `lib/ios/removeSiteLive.ts`):

| | Browser, `SAFE_TAKE_OFFLINE` off (`contentKept: false`) | Browser, `SAFE_TAKE_OFFLINE=1` (`contentKept: true`) | Native web account (`contentKept: true`) |
|---|---|---|---|
| The live website | Replaced by the offline page (when it was ever published). The site is marked removed and taken down, so Bookings and Store close for it and no sweep brings it back. | Same. | Same. |
| Published copy (the stored copy the live site was built from, and its history) | DELETED. | Kept. | Kept. |
| Uploaded photos | DELETED: everything in the site's own folder (`<slug>/`), and every draft photo and logo (`ios-drafts/<id>/...`) that the published copy or its history uses, unless another site's published copy uses the same file. A photo in `ios-drafts/` that only the unpublished draft uses is not touched. | Kept. | Kept. |
| Store product photos (`ab-products/<shop id>/`) | DELETED, all of them, when the account has a shop. The products themselves and the shop are not touched by this call. | Kept. | Kept. |
| Custom domain that is already connected (set up and live on the website) | Detached from the website. Its $39 a year domain subscription is NOT cancelled and NOT refunded: it keeps billing until the owner cancels it. Publishing again does NOT bring the domain back, and the web has no free way to reconnect it: `POST /api/web-app/domain` only sells the same name again (`buy` or `checkout`), which is a NEW $39 a year subscription and a new order that waits to be set up by hand. Nothing in that flow cancels the first subscription, so both then bill. Never tell the owner the domain can be added again for free. Even buying it again works only for a name bought through the server's Vercel team. A name not bought through the server's Vercel team (the order was set up with the name bought at another registrar, which the order mail allows) cannot be bought again: `buy` and `checkout` answer 409 `Domain is not available`. For such a name there is no way back on the web at all while its subscription keeps billing: no route reconnects it, so it takes support to fix it by hand. | Detached the same way, and the subscription keeps billing. Publishing again lifts the owner-removed mark; the domain sweep (every 10 minutes) then puts the domain back on the website by itself, but only for a name bought through the server's Vercel team (the sweep checks that registration first). Such a name is back some minutes after the publish, not at once, with nothing to buy. A name bought anywhere else (another registrar, which the order mail allows) is NOT put back: the sweep finds no registration of it on the Vercel team, the row goes to `failed` (`registration-expired`), nothing is attached, the subscription is not cancelled or refunded and keeps billing, and the owner gets no email. The name cannot be bought again on the web either (409, as in column 1): no route reconnects it, so it takes support to fix it by hand. | Detached the same way, and the subscription keeps billing. What a later publish does follows the server's switch, not the caller: as column 2 with `SAFE_TAKE_OFFLINE=1`, as column 1 without, each with its limit for a name not bought through the server's Vercel team. `outcome.domainReattachesOnPublish` (6a) says which switch value applies; it does not say whether the name will really come back. |
| Custom domain order that is paid but not set up yet (the owner was told "we're setting it up") | The order is CLOSED by the take offline, whatever the switch says. Nothing was connected yet, so nothing changes on the website. The next domain sweep (every 10 minutes) cancels the domain subscription and refunds the $39 in full, once. Publishing again does NOT bring the order back: the owner has to order the domain again. The server sends the owner no email about the refund (only the orders inbox is told not to buy the name). | CLOSED the same way: the next sweep cancels the subscription and makes the full refund, and a publish after that does not bring the order back. Known fault, only with the switch on: a publish that lands BEFORE that sweep has run lifts the mark the refund depends on, so no refund is made and the subscription stays active (the row then goes to `failed`, or the sweep attaches the domain by itself if the name was already bought for the order). Reported for a fix. Do not promise a refund, or a time for it, in the wording. | CLOSED the same way, with the refund by the next sweep; the known fault of column 2 applies when the server runs with `SAFE_TAKE_OFFLINE=1`. `outcome.domainDetached` (6a) is true for such an order too, although nothing was connected and it does not stay paid. |
| Saved contact phone (mobile number) | NOT removed. The account's saved number (`customer_contacts`, then the sign-in phone) is never written by a take offline, so `/me` still answers `phone` and `needsPhone` as before and publishing again does not ask for it. Only the copy on the site row (`web_app_sites.contact_phone`, read only by the admin customer list and the sign-up sheet) is cleared, best effort. | Same: the account's number is kept, the site row's copy is cleared. The switch does not change this. | The account's number is kept, and so is the site row's copy. |
| Draft (the editor's text, settings and photo links) | Kept. Photo links that pointed at deleted files are now broken, so those photos must be added again. | Kept, photos intact. | Kept, photos intact. |
| Plan (card subscription) and account | Not touched. The plan keeps billing until the owner cancels it. | Same. | Same. |
| Publish again | Accepted, same address (6a). The mobile number does not have to be given again. | Same. | Same. |

So "This can't be undone" is not true in either case: the site can always be published again. With the switch off the true cost is the photos (site photos and Store product photos) and a connected custom domain: it stays off the website while its subscription keeps billing, and the only way back on the web is to buy the name again (not even that for a name bought at another registrar). With the switch on the photos are kept, and a connected domain comes back by itself some minutes after the next publish when its name was bought through the server's Vercel team; any other name does not come back and keeps billing. In every column a domain order that was still waiting to be set up is closed and refunded, not kept. Do not tell the owner that the mobile number is removed or must be added again: it is not.

Custom domain wording, from the two domain rows (pinned on the real code in `tests/webApp/takeOfflineDomainFacts.test.ts`):
- This table overrides 6a for a web site where the two differ; 6a's custom domain bullet gives the short form and points here. For a web site a detached domain does not simply "stay paid and stay the owner's", and adding the same name again is never free: a waiting order is refunded, and when a publish does not bring a connected name back, the only way is to buy it again on the web at $39 a year, and only when the name was bought through the server's Vercel team (the app's own domain route, `POST /api/ios/domain/claim`, needs an App Store site purchase and an App Store domain purchase, which a web site does not have).
- Neither `/me` nor a take-offline answer says whether the domain was connected or still waiting to be set up (only the domain `status` action of `POST /api/web-app/domain` does), and no answer at all says whether the name was bought through the server's Vercel team. A confirm text that does not ask must be true for all of these: "Its custom domain is disconnected" is. "The domain stays yours", "the domain keeps billing" and "add it again" are not.
- Never tell the owner the domain can be added again for free, or that it can be connected again in Settings. Never promise a refund. Never promise that publishing again brings the domain back. When the server said it keeps content (`takeOfflineKeepsContent` true in the browser, `outcome.domainReattachesOnPublish` true in the app) the domain comes back only if it was connected AND its name was bought through the server's Vercel team; both fields are just as true for an order that was still waiting and for a name bought at another registrar, which do not come back. So "It reconnects after you publish again" and "connect it again in Settings" are both wrong for a web site. If the text says anything about a later publish, it must not be certain (it may reconnect) and must not send the owner to a place where nothing can be done. When the server did not say it keeps content, say nothing about the domain coming back.

The order inside the call: every site is taken offline first, then the domain is detached, then (switch off) the content is deleted. A failure after the first step answers 500 `remove-failed` with the site already offline; calling again finishes the job (every step can be repeated).

**What a web delete did: `outcome` on the 200, no switch of its own**

`POST /api/web-app/delete-account` (bearer; no body is read) answers 200 `{ deleted: true, ..., outcome: { cardPlanCanceled: boolean, appleSubscriptionActive?: boolean } }`. It is the `outcome` of `POST /api/ios/delete-account` (6a), with one difference: here `appleSubscriptionActive` can be missing.

- `cardPlanCanceled` is on every 200. It is true when this call cancelled at least one Stripe subscription, the site plan or the domain subscription (it does not say which). It is built from the same list as in 6a, so a subscription the call set out to cancel and Stripe reported as already ended counts too. It is false for Free, for an account with no plan, and for a plan the server already knew had ended. Say "your plan is canceled" only when it is true.
- `appleSubscriptionActive` means what it means in 6a: the account has a linked Apple purchase, in any environment, that may still bill, or a purchase the one-site guard refused to tie to it. (This route reads no `transactionId`.) It only drives the reminder to cancel in iPhone Settings, then Subscriptions; deleting the account does not cancel an Apple subscription. The reminder text should say "if you still have a subscription", as in 6a.
- When `appleSubscriptionActive` is missing, the server could not tell: a read failed or the reads took longer than 3 seconds. The account is deleted all the same. Missing is not the same as false.
- There are two reads: the linked Apple purchases, then (only when none of them answered true) the list of purchases the one-site guard refused. `false` means both were read: no linked purchase may still bill, and the list has no purchase of this account. If the list could not be read (a database error, or the list does not exist on that server) the field is missing, never `false`. A linked purchase that answers true is `true` whatever happens to the list. On `POST /api/ios/delete-account` (6a) a failed read of that list alone still counts as no refused purchase and answers `false`: that route did not change.
- The server reads the Apple state once the shop is closed and the card plan cancelled, before any site goes down. A delete that is refused before that reads nothing new.
- `outcome` missing on a 200 means an older server. The client must then not claim a cancel it cannot know about.
- No other answer carries `outcome`, and none of them changed: 401 `unauthorized`, 403 `not-account-mode` (a native `device` caller), 404 `not_found`, 405 `method-not-allowed`, 409 `move-in-progress`, 500 `delete-failed` (with `retryable: true` when it failed at the shop-closing stage, which on this route includes asking Stripe what to cancel and the cancel itself) and 503 `temporarily-unavailable`. Unlike 6a, a failed web delete never carries `cardPlanCanceled` or `cardCancelFailed`, and a publish in progress is 500 `delete-failed` with `retryable: true` here, not 409.
- Sign-in outage (2b): with `AUTH_OUTAGE_503=1` this route answers 503 `temporarily-unavailable` when the sign-in service could not be asked, for a browser as well as a native caller, and nothing is done to the account. A token that is not valid is still 401 `unauthorized`. With the switch off both are 401, as today. `POST /api/ios/delete-account` does not read this switch: its answers in an outage are the same with the switch on and off.

## 6c. Get paid (Stripe onboarding) return page

`POST /api/shop/stripe/onboard` takes an optional JSON body `{ "client": "ios" | "web" }`. `ios` returns to the iOS return page, `web` to the web app. Leave it out and today's rule applies unchanged. Any other value (including a URL) is 400 `bad-request`. The app should always send its own value. Other answers are as before: 200 `{ url }`, 401, 404 `no-shop`, 409 `stripe-account-unavailable`, 502 `stripe-error`.

## 6d. Which switch makes each header-based gate active

| Route and gate | Active when | Notes |
|---|---|---|
| `/api/ios/publish`, `/api/ios/site` (409 `use-account-publish`) | `ACCOUNT_PLAN_V2=1` | Off: identical to a header-less call, no reads. The only gate on a route that device mode uses. |
| `/api/web-app/draft`, `/api/web-app/publish` (403 `not-account-mode`, 409 `use-drafted-publish`) | Header present (routes need `WEB_APP_CHECKOUT`, `WEB_APP_RELIABILITY`) | The app calls these only in `account` mode, so a device-mode app never reaches them. |
| `/api/account/kept-copy` (403 `not-account-mode`) | Header-independent: always requires account mode | Account mode only. |
| `/api/ios/delete-account`, `/api/ios/take-offline` (single routes, new fields) | `ACCOUNT_PLAN_V2=1` and `X-PB-Build` | Otherwise exactly today's answers. |
| `/api/web-app/take-offline`, `/api/web-app/delete-account` (403 `not-account-mode` for `device`) | Header AND `ACCOUNT_PLAN_V2=1` | Left working; the app does not use them. With `ACCOUNT_PLAN_V2` off a call that carries the header behaves exactly as a browser call. |
| Bookings and Store gates for a shop tied to an Apple purchase (`ab_shops.ios_otid` set): public booking and shop pages, owner booking writes, the team member limit | `GATE_BEST_SOURCE=1` (needs `WEB_APP_ENTITLEMENTS=1`) | Header-independent. When the tied Apple purchase is live and the owner's live web plan (a card plan, or Free, which counts as Bookings) is a higher tier (Website < Bookings < Store), the gates use the web plan. A tie, a web plan that is not live, or a failed web read keeps the Apple purchase. A tied Store purchase is never compared (nothing is read). Off: the Apple purchase only, exactly as before. `GET /api/shop/plan` does not change: for a tied shop it still reports the Apple purchase's tier and entitlements. |

A 1.2 app in device mode, with every switch off, gets exactly today's answers from every route it uses.

## 6e. Web view-only for Apple accounts

Switch `WEB_APPLE_VIEW_ONLY` (read as `=== '1'`, default off). Off: every web route answers exactly as before and reads nothing extra. On, only for an account of kind `apple` (`lib/account/kind.ts`; `mixed`, `web` and `neither` are never view-only; on Production a Sandbox Apple row is not counted, on a Sandbox deployment it is). It affects the web routes only, never the phone's routes. With the switch on, `/me` reads `site_owners` through the plan's legacy lookup; that never affects the view-only result.

`GET /api/web-app/me` gains `viewOnly` (the key is left out entirely with the switch off):

```
viewOnly?: { reason: 'apple'; site: { slug: string; url: string } | null; planActive: boolean;
             tier: 'website' | 'bookings' | 'store' | null; cardPlan: boolean; oldDraft: boolean } | null
```

`null` = not an Apple account. `planActive` is false when the purchase holding the Apple address has ended. `cardPlan` is true when the Apple account also pays a card plan. `oldDraft` is true when a `web_app_drafts` row exists for the account in this Stripe mode. If the lookup fails the field is left out (logged) and the web behaves as today.

Three refusals, all 403 `{ "error": "app-store-account" }`:
- `PUT /api/web-app/draft` from a browser (no `X-PB-Build`), nothing written. `GET` is unchanged, and a native caller keeps `nativeModeGate`.
- Web publish (`runWebPublish`, so the endpoint and the publish job), before the entitlement check, even when the account is entitled (Apple plus a card plan).
- Also `POST /api/web-app/domain` `buy` and `checkout` (the site-owner check passes for an Apple site's owner).

Fail-open rule: if the kind cannot be read, the draft PUT and the domain actions go ahead as today (a database blip must not lock web payers out); `/me` leaves `viewOnly` out; web publish answers its existing 503.

## 7. Plan check and shop setup

- `POST /api/shop/plan` `{ transactionId }`: 200 with the current plan when this Apple purchase may not be used by the signed-in account (nothing is linked; the answer is the plan as it was). When `ONE_SITE_GUARD=1` the 200 also has `blockedPurchase: { reason, accountEmail?, planLive? }` (`reason` is `web-account`, `other-apple-id` or `mixed`; `accountEmail` is the caller's own email). `GET /api/shop/plan` carries the same `blockedPurchase` (with the guard at `1`), plus `originalTransactionId`, for as long as the account has a refused Production purchase that is still live at Apple and not tied to the account. Key "shown once" by `originalTransactionId`. `blockedPurchaseChecked: true` appears whenever the server actually looked and got an answer (the guard at `1`): on the GET whether or not it found a refused purchase, and on a POST refusal. It is absent when the lookup failed or the guard is not `1`. Clear the Settings row ONLY on `blockedPurchaseChecked: true` with no `blockedPurchase`; if the field is absent keep what you showed. It is independent of `ACCOUNT_PLAN_V2`. It is gone once that purchase expires, is refunded, or is used by any account or shop. `planLive` always comes from one rule (a live card plan or Free), whether `ACCOUNT_PLAN_V2` is on or not; if it cannot be read it is `true`. The POST answer carries `originalTransactionId` too. Only Production purchases ever produce it. It is absent when the purchase was tied, when the guard is not `1`, and for old builds' answers, so it is the clear signal that this Apple purchase was not used. Only Production purchases carry this field and the email (a Sandbox purchase never does). Show by `reason`:

- `web-account` and `mixed`: "This account ({email}) already has a Prime Barber plan. This Apple subscription was not used. So that you are not charged twice, cancel it in iPhone Settings, then Subscriptions." Leave out "({email})" when `accountEmail` is missing.
- `other-apple-id`: "Your website belongs to a subscription bought with a different Apple ID. This subscription was not used. So that you are not charged twice, cancel it in iPhone Settings, then Subscriptions. Then resubscribe with the original Apple ID, or contact support." Do not say this account has a plan.
- `web-account` or `mixed` with `planLive: false`: the web plan on the account has ended. Show: "This account ({email}) has a website from a Prime Barber plan on the web that has ended. This Apple subscription was not used. So that you are not charged for it, cancel it in iPhone Settings, then Subscriptions." Do not say the account has a plan, and do not name any web address. `planLive` is `true` or absent otherwise; treat absent as true.

Emails: with `ONE_SITE_GUARD=1` and a Production purchase the server also emails the account once per purchase and account for `web-account` (the "already has a plan" letter, or the "plan has ended, renew it" letter when `planLive` is false) and for `other-apple-id`. It sends no email for `mixed` (the owner is alerted only).

Paying twice (server only, no route or field changes; switch `OVERLAP_EMAIL_V2`, read as `=== '1'`, default off). The overlap sweep (`lib/webApp/lapse.ts` `sweepIosOverlap`) looks at each live card plan once (claim `ios_overlap_notified_at`). Off: exactly today's mails. On, two cases change, each only with a letter whose every word is true for the account, with the account's App Store purchases read with the kind's decision reading (on Production only Production App Store rows count). The shop's tie (`ab_shops.ios_otid`) is read the way the shop's gates read it, whatever the tied purchase's environment, so on Production a shop tied to a Sandbox purchase counts as tied. In (a), and in (b) with `GATE_ANY_SOURCE=1`, that can only hold a letter back (no customer mail, owner alert only), never send the old letter or a wrong one. With `GATE_ANY_SOURCE` off the tie picks between today's two letters exactly as with the switch off (a tied shop gets today's old letter):
- (a) An Apple account that also pays a card plan (today: owner alert only). Needs `STRIPE_REFUND_ALERTS=1` (the Apple-address check) and `WEB_APPLE_VIEW_ONLY=1` (the web's "Manage card plan" row, 6e, and a web build that has it). The customer gets "You are paying for Prime Barber twice" (cancel the web plan in Settings, then Manage card plan; the website stays live) when: the kind is `apple` with a card plan (`viewOnly.cardPlan`, so no web site), the card plan is `active` and not set to cancel at the end of its period (`web_app_entitlements.cancel_at_period_end` false: the customer has not already cancelled it), exactly one live App Store purchase and its website is online (published, not taken offline or removed), every shop of the account is tied to that purchase (or there is no shop), and the card plan is not a higher tier. Otherwise the owner alert only, as today. The alert after a sent letter says the customer was emailed (an account with no email address gets today's alert).
- (b) A web account (no Apple address) whose shop is tied to a live App Store purchase (`ab_shops.ios_otid`). Needs `STRIPE_REFUND_ALERTS=1` and `GATE_ANY_SOURCE=1` (so the shop falls back to the web plan when the App Store plan ends). The old "cancel your web plan" letter is never sent here (it would take the web site offline). The customer gets "You now pay for Prime Barber twice" (cancel the App Store subscription on the iPhone; keep the web plan) when: the card plan is `active` and not set to cancel at the end of its period (`cancel_at_period_end` false; a customer who already cancelled it would end both plans by doing what the letter says), the account's web site is online (published, not taken down or removed), its one live App Store purchase is the one the shop is tied to and holds no address (no App Store site, online or not), and that App Store plan is not a higher tier than the card plan. Otherwise NO customer mail; the owner alert says so (even when the blocked-purchase ledger already alerted), and as it is then the only mail, a failed alert is retried on the next run. `GATE_ANY_SOURCE` off: today's old letter. The shop's tie and the letter's facts are read before the claim, as in (a), so a failed read sends nothing (never the old letter), takes no claim and is retried on the next run (nothing has to be released, so an outage that also fails a release cannot leave the card plan claimed and never looked at again).
- The cancelled-card rule (both cases): a card plan set to cancel at the end of its period (`cancel_at_period_end` true, or not read) gets no letter. In (a) the owner alert is today's; in (b) it is the no-letter alert above. The column is read by the sweep only with `OVERLAP_EMAIL_V2=1`. A plan scheduled to end on a set date through Stripe's `cancel_at` is not stored, so it is not seen here.
- The higher-tier rule (both cases): each letter says one plan "adds nothing". It is never sent when that plan is a higher tier (Website < Bookings < Store) than the plan it says to keep, whatever `GATE_BEST_SOURCE` says; an unknown tier counts as not true. Then the owner alert is the only mail.
- Plain letters (From "Ibrahim from Prime Barber", no link, no unsubscribe header). A failed read sends nothing and is retried on the next run. A failed customer mail is retried; after a sent letter it is never sent again.

503 `temporarily-unavailable` when the server could not decide: show a retry, never "no plan".
- `POST /api/shop/setup`: 503 `temporarily-unavailable` is answered before anything is created, so a retry is safe. When the purchase may not be tied, the shop is still set up and `shop.purchaseLinked` is `false`.
- `GET /api/shop/plan` also returns `kind` (`web`, `apple`, `mixed`, `neither`), `site`, and `capabilities.siteMode` when the plan answer is on.
- Free and the kind: with `FREE_IS_WEB=1`, a Free account (price group `free`) with no site is a `web` account (so `siteMode` is `account` or `web-only`, and the app shows no Apple paywall). An Apple address still wins. Revoking Free (admin `revoke-free`) puts a never-published account back to `neither`; an account that already published a web site stays `web` (the existing published-address rule). With the switch unset Free is not read for the kind.

## 8. Switches and the order they go on

All default to off. With every switch off the server behaves exactly as before.

1. Migrations 038, 039, 040 and 041 applied (nobody applies them without the owner's go).
2. Backfill (`scripts/one-account-backfill.ts`, dry run first, then `--apply --yes-production`) and the re-count script. The backfill skips rows of deleted accounts (a kept `web_app_sites` row has no foreign key) and lists them as `user-gone` (with a `userGone` count); they are never inserted and never hold a slug.
3. `WEB_APP_ENTITLEMENTS`, `WEB_APP_CHECKOUT` and `WEB_APP_RELIABILITY` on (the account routes, the draft, publish and kept-copy endpoints need them). **These must be on BEFORE `ACCOUNT_PLAN_V2`**, so that the app is never told a web account's mode while the account routes do not exist. If the order is wrong the server stays safe: the plan answer says `web-only` (never `account`) until they are on, and delete and take offline do not depend on them (6a).
3a. `APP_DELETE_CANCELS_WEB=1`, BEFORE `ACCOUNT_PLAN_V2` (and keep it on through any rollback, step 9): an older phone that deletes a web account through the Apple route then cancels its card plan.
4. `ACCOUNT_PLAN_V2=1`: the plan answer gains `kind`, `site`, `capabilities.siteMode`, and the single delete and take-offline routes (6a) switch on, with `/api/ios/publish` and `/api/ios/site` refusing web accounts (409 `use-account-publish`).
5. Re-run the backfill immediately before `ONE_SITE_GUARD=alert`: dry run, review `wouldRemoveStale` (each row is printed with user, environment and slug), apply (with `--yes-production`), then dry-run again and require `wouldInsert` 0, ZERO `slug-held` and ZERO `differs`. `user-gone` rows are expected (deleted accounts) and are not a blocker. A Sandbox `slug-held` for an account whose same slug is already held in Production (a tester's account) is also expected and not a blocker. A purchase moved to another account while the guard was off leaves a stale Apple address row on the old account; the backfill now removes such a row (the purchase no longer belongs to that account) and inserts the new owner's. Then `ONE_SITE_GUARD=alert` for about a week, then `1`. Alert records and alerts only; `1` refuses.
6. `ACCOUNT_DRAFTS_IOS=allowlist` with `ACCOUNT_DRAFTS_IOS_USERS`, then `all`. Must be deployed before any 1.2 phone exists. Until it covers an account that account is `web-only`.
7. `DRAFT_PUT_KEEPS_LIVE_URL=1`: a save no longer writes an old live address back. Turn it on before account mode goes wide.
7a. `FREE_IS_WEB=1` (after `ACCOUNT_DRAFTS_IOS` and `DRAFT_PUT_KEEPS_LIVE_URL`, before step 10): a Free account with no published site counts as a web account for the app, so it sees no Apple paywall. Legacy comped customers get there through the admin action `grant-free` (email; refuses an account that holds an Apple address); `revoke-free` (only for an account whose group is exactly `free`) undoes it. It never takes a published site offline, and the lapse sweep skips Free sites (`lib/webApp/lapse.ts`), so after revoking a published comp an admin must take the site offline by hand; a republish then gets 402. `grant-free` also refuses (409) a price-test group (`has-price-group`), a card-plan payer (`has-paid-plan`), and a live Apple purchase or shop link (`apple-account`). Free alone never refuses an Apple purchase tie: an older phone (1.1, ignores `siteMode`) can still buy and tie an Apple purchase on a Free account with no site, which then becomes an Apple account by the existing rule; a published address or card plan still refuses as today. One extra price-group read per kind answer only while the switch is on; a failed read fails closed (plan answer `siteMode: "unknown"`, native gates 503).
8. `GATE_ANY_SOURCE=1`: Move and checkout follow the account kind.
8a. `WEB_APPLE_VIEW_ONLY=1`: only after step 4 (`ACCOUNT_PLAN_V2`), step 5 (`ONE_SITE_GUARD=1`) and step 8 (`GATE_ANY_SOURCE=1`, which closes checkout for lapsed holders), with a re-count first, and only after the web build that understands `viewOnly` is live (6e). It does not depend on step 10: Apple accounts edit in any app build.
8b. `GATE_BEST_SOURCE=1` (after step 8; it does not depend on any other switch except `WEB_APP_ENTITLEMENTS`): for a shop tied to a live Apple purchase, the Bookings and Store gates use the owner's live web plan when it is a higher tier (6d). Server only. It adds one web plan read per gate check for a tied shop whose Apple plan is Website or Bookings; a failed read keeps today's answer. The plan answer does not change, so the phone still shows the Apple plan's tier for a tied shop.
8c. `OVERLAP_EMAIL_V2=1` (server only, any time after the deploy; it acts only with `STRIPE_REFUND_ALERTS=1`, letter (a) also needs `WEB_APPLE_VIEW_ONLY=1` and the web build with "Manage card plan", letter (b) needs `GATE_ANY_SOURCE=1`): the right letter, or none, when someone pays twice (section 7, "Paying twice").
9. Delete and take offline from the app (6a) work in ANY switch order: each is one route that does the right thing for the account, so there is no window where an account has no working delete. They need only `ACCOUNT_PLAN_V2=1` (and the header) for the new fields. **Keep `APP_DELETE_CANCELS_WEB=1` on through any `ACCOUNT_PLAN_V2` rollback**: after a rollback a web payer on 1.2 sees the 1.1 Apple wording until the plan answer carries a mode again, and that is harmless while `APP_DELETE_CANCELS_WEB` is on: a web account deleted through the Apple route still has its card plan cancelled.
10. **1.2 is live in the App Store.** The steps below depend on it: the app's single routes, its `expect` field and its wording from `outcome` exist only in 1.2. (Older phones keep working with every step above: without the header, answers are as before.)
11. `SAFE_TAKE_OFFLINE=1`, after 10 and after `ACCOUNT_PLAN_V2`: "take my website offline" keeps the stored copy and photos instead of deleting them. For the app this means an Apple take offline no longer needs `confirm-purge` (nothing would be purged, `contentKept` is true), a web site's `domainReattachesOnPublish` becomes true, the web's `/me` `takeOfflineKeepsContent` and the web take-offline `contentKept` become true for browsers (6b), and `lib/publishSite.ts` stops sweeps and old checkout paths from re-publishing a removed site (only the owner's own publish brings it back). Turn it on only when the app words its messages from `outcome`. Before it goes on, read the known fault in the 6b table (a publish before the next domain sweep loses the refund of a domain order that was still waiting).
12. `AUTH_OUTAGE_503=1`: sign-in outages answer 503 instead of 401 (section 2b). Turn it on together with the 1.2 app, which handles the 503 correctly; older builds treat a 503 as a plain failure.
