// Booking page switches from the 2026-12-01 review. Each is OFF unless set to exactly '1'; with all of them off the
// booking API answers exactly as before.
type Env = Record<string, string | undefined>;

/**
 * H152: a customer back from Stripe Checkout may book the same start again; their own unpaid card hold is released, only
 * once the new booking can go ahead and never in its first HOLD_RETRY_GRACE_MS (publicFlow). A card retry of the same
 * booking that sends the hold's own manage token (holdToken) gets the hold's own Checkout back while Stripe has it open,
 * and nothing is released (review rounds 3 and 4). Without that token it never gets the hold's manage link or Checkout.
 */
export const retryOwnHoldOn = (env: Env = process.env): boolean => env.BOOK_RETRY_OWN_HOLD === '1';

/** H155: the manage page can send a customer back to their unpaid hold's open Checkout (canPay + action 'pay'). */
export const finishPaymentOn = (env: Env = process.env): boolean => env.BOOK_FINISH_PAYMENT === '1';

/**
 * H153: the hourly limits of POST /api/book/appointments (publicFlow createAppointment, shopHasRoom).
 * Switch off: the shop counter alone decides, as at b2692669 (no customer cap, no count read, no overflow hit).
 * Switch on, in this order:
 * - Customer cap (FlowLimits.customerBooking), asked only for a try a free barber can take with its way to pay (`fits`),
 *   after the H152 hold checks (a refusal there, or a hold's own Checkout handed back, counts no limit): one hit on
 *   'book-phone:' + sha256(normalized phone) and one on 'book-email:' + sha256(lowercased email),
 *   CUSTOMER_BOOKING_LIMIT (6) each a clock hour, across shops. These count tries, not bookings.
 *   Either over: 429 {error:'rate-limited', message:'Too many booking tries in the last hour. Please try again later.'},
 *   Retry-After 3600, and the shop counter is not hit.
 * - Shop counter (FlowLimits.shopBooking, 'shop-book:' + shop id, SHOP_BOOKING_LIMIT (40) a clock hour), hit by every
 *   try with a free barber, as before. Under: the try goes ahead and nothing else is read.
 * - Counter over: repo acceptedOnlineBookingsSince(shop, now - 1 hour) counts the shop's online bookings created in the
 *   last hour (a sliding hour) that pass repo countsTowardShopCap: every booking made, cancelled or not (the booker's own
 *   cancel on the manage page too), except a cancelled row whose cancelled_by is not 'customer' (the owner's cancel) and
 *   a card hold let go with nothing paid (cancelled_by 'customer', card, payment_status 'none', amount_paid_cents 0).
 *   A count of 40 or more, a failed read, or wiring without that read or without the overflow counter: the shop 429.
 * - Count under 40: a try no free barber can take with its way to pay takes no hit and gets its 400 further down. Any
 *   other try takes one hit on the overflow counter (FlowLimits.shopBookingOverflow, 'shop-book-over:' + shop id,
 *   SHOP_OVERFLOW_LIMIT (40) a clock hour). Over: the shop 429, even with the count under 40. Tries that fit yet make no
 *   booking use a hit too, and so does a flood that starts again after the owner cancels the first one.
 * - Shop 429: {error:'rate-limited', message:'This shop is getting a lot of bookings right now. Please try again in a few
 *   minutes.'}, Retry-After 300, nothing made or sent.
 * So at most SHOP_BOOKING_LIMIT + SHOP_OVERFLOW_LIMIT (80) tries a shop reach the insert in a clock hour. The shop gate
 * refuses a try only when the shop counter says over, the case the counter alone (switch off) refuses too; the customer
 * cap is the one new refusal.
 * The counters are ab_rate_hit rows in fixed hours from the epoch (clock hours). If Supabase fails they fall back to a
 * count in that instance's memory (an hour from its first hit), so the bounds then hold per instance only.
 */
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
