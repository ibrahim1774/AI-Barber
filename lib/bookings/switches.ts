// Booking page switches from the 2026-12-01 review. Each is OFF unless set to exactly '1'; with all of them off the
// booking API answers exactly as before.
type Env = Record<string, string | undefined>;

/**
 * H152: a customer back from Stripe Checkout may book the same start again; their own unpaid card hold is released, only
 * once the new booking can go ahead and never in its first HOLD_RETRY_GRACE_MS (publicFlow). A card retry of the same
 * booking gets the hold's own Checkout back while Stripe has it open, and nothing is released (review round 3).
 */
export const retryOwnHoldOn = (env: Env = process.env): boolean => env.BOOK_RETRY_OWN_HOLD === '1';

/** H155: the manage page can send a customer back to their unpaid hold's open Checkout (canPay + action 'pay'). */
export const finishPaymentOn = (env: Env = process.env): boolean => env.BOOK_FINISH_PAYMENT === '1';

/** H153: at most CUSTOMER_BOOKING_LIMIT online bookings an hour per phone number and per email address, across shops. */
export const customerLimitsOn = (env: Env = process.env): boolean => env.BOOK_CUSTOMER_LIMITS === '1';

/**
 * H158: an unpaid card hold is not a confirmed booking: its cancel sends nothing (only once Stripe says its Checkout is
 * closed), its reschedule does not tell the shop, it cannot be marked done.
 * Turn on only after an iPhone app build that hides Done / No-show on a live unpaid card hold, or maps the 409
 * not-markable reason 'awaiting-payment' to its own words: the app at 3d8f518 shows "This booking changed. Pull down to
 * refresh." for every such tap.
 */
export const holdQuietOn = (env: Env = process.env): boolean => env.BOOK_HOLD_QUIET === '1';

/** H154: /api/book/days and /api/book/slots with a manage token do not let that booking hide the times around it. */
export const rescheduleOwnSlotOn = (env: Env = process.env): boolean => env.BOOK_RESCHEDULE_OWN_SLOT === '1';

/**
 * H46: the reschedule screen's days and times (asked with the manage token) use the reschedule's own rule: the booking's
 * service while active, bookable or not (a removed one lets any active barber take it), at the booking's length. The
 * manage page stops offering Reschedule when the booking's barber can no longer take it (rescheduleUnavailable).
 */
export const rescheduleOwnServiceOn = (env: Env = process.env): boolean => env.BOOK_RESCHEDULE_OWN_SERVICE === '1';

/**
 * H156: a cancel refund that failed and is still owed is said: the cancel email ("Your refund of $X is being processed."),
 * refundPendingCents on the manage page, refundPending / refundStuck in the owner answers, and an operator alert when the
 * retry sweep gives up after 23 hours.
 */
export const refundOwedOn = (env: Env = process.env): boolean => env.BOOK_REFUND_OWED === '1';

/**
 * H55: an owner can record a deposit sent by Cash App, Venmo, Zelle or PayPal (POST .../mark { action: 'deposit' }):
 * payment_status 'deposit' with amount_paid_cents = amountCents as the app sends it (what the owner received), or,
 * without it, the deposit as the service and card settings are now (which can differ from what the booking page asked
 * for if those settings changed since the booking), instead of Mark paid's full price.
 */
export const markDepositOn = (env: Env = process.env): boolean => env.BOOK_MARK_DEPOSIT === '1';

/**
 * H53: the cancel answer carries refundedCents (what that cancel refunded) and GET /api/book/manage carries
 * cancelAnswer: true, so the manage page announces the refund the cancel made (not its earlier read) and reads the booking
 * again when the cancel step opens. Off: the answers and the page as at b2692669.
 * Turn on together with BOOK_REFUND_OWED=1, or after it. Alone, a cancel whose card refund failed (the sweep still owes it)
 * shows only "Booking cancelled." with no word about the money, where the page used to say it will be refunded.
 */
export const cancelAnswerOn = (env: Env = process.env): boolean => env.BOOK_CANCEL_ANSWER === '1';

/**
 * H50 (store): a resubmit with the same clientKey whose pay choice, pickup or shipping, items or total differ from the
 * customer's earlier unpaid card hold no longer answers from that hold (the page showed "Order placed" for an invisible
 * hold the sweep later cancelled). The hold's Checkout is closed, the hold is cancelled, and the answer is 409
 * checkout-expired, so the shop page makes a new clientKey and sends the order again once. A Checkout Stripe reports as
 * paid is never cancelled: the answer is the hold, as before.
 */
export const storeResubmitChangedOn = (env: Env = process.env): boolean => env.STORE_RESUBMIT_CHANGED === '1';

/**
 * H52 (store): GET /api/store/shop reports shipping.enabled false while the shop has pickup on and no way to pay for a
 * shipped order (no card payments, no Cash App / Venmo / Zelle / PayPal handle; pay in the shop is pickup only), so the
 * shop page offers only pickup instead of a shipping choice with no way to pay. With pickup off too, shipping stays shown
 * and the page says the shop can't take orders online. The owner warning belongs to the app (Store settings).
 */
export const storeShipNeedsPayOn = (env: Env = process.env): boolean => env.STORE_SHIP_NEEDS_PAY === '1';

/**
 * H104 (store): POST /api/store/orders answers 409 shop-changed { field } instead of 400 invalid when the order no longer
 * fits the shop because the owner changed it while the page was open: a product removed or no longer for sale (items),
 * pickup or shipping turned off (fulfilment), a way to pay removed (pay, method). The shop page then reads the shop
 * again, drops what is gone from the cart and says what changed. Off: 400 invalid as before, and the page never sees it.
 */
export const storeShopChangedOn = (env: Env = process.env): boolean => env.STORE_SHOP_CHANGED === '1';

/**
 * H157 (part): the Stripe Connect webhook (/api/stripe/connect-webhook, bookings and store) ignores an event whose
 * livemode differs from the mode of STRIPE_CONNECT_SECRET_KEY: answered 200 { outcome: 'ignored:other-mode' }, nothing
 * written, not recorded. So a test-mode event (from trying the staging deployment) never changes the rows production
 * shows, e.g. disconnects a shop's live Stripe or turns its card payments off. Unknown key mode or an event without a
 * boolean livemode: handled as before.
 */
export const connectLivemodeCheckOn = (env: Env = process.env): boolean => env.CONNECT_LIVEMODE_CHECK === '1';

/**
 * H80: a wall time in the repeated hour on the night clocks go back (US: 1:00-2:00 AM) is always its first occurrence
 * (daylight time), whatever the date the server runs on. Off: luxon picks the offset from the current real time, so the
 * same shop and day gave daylight-time slots while the server's clock was in daylight time and standard-time slots
 * (an hour later) once it was in standard time. Times outside that hour are the same either way.
 */
export const fallbackFirstOn = (env: Env = process.env): boolean => env.BOOK_FALLBACK_FIRST === '1';
