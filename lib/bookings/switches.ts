// Booking page switches from the 2026-12-01 review. Each is OFF unless set to exactly '1'; with all of them off the
// booking API answers exactly as before.
type Env = Record<string, string | undefined>;

/** H152: a customer back from Stripe Checkout may book the same start again; their own unpaid card hold is released. */
export const retryOwnHoldOn = (env: Env = process.env): boolean => env.BOOK_RETRY_OWN_HOLD === '1';

/** H155: the manage page can send a customer back to their unpaid hold's open Checkout (canPay + action 'pay'). */
export const finishPaymentOn = (env: Env = process.env): boolean => env.BOOK_FINISH_PAYMENT === '1';

/** H153: at most CUSTOMER_BOOKING_LIMIT online bookings an hour per phone number and per email address, across shops. */
export const customerLimitsOn = (env: Env = process.env): boolean => env.BOOK_CUSTOMER_LIMITS === '1';

/** H158: an unpaid card hold is not a confirmed booking: its cancel sends nothing, its reschedule does not tell the shop, it cannot be marked done. */
export const holdQuietOn = (env: Env = process.env): boolean => env.BOOK_HOLD_QUIET === '1';

/** H154: /api/book/days and /api/book/slots with a manage token do not let that booking hide the times around it. */
export const rescheduleOwnSlotOn = (env: Env = process.env): boolean => env.BOOK_RESCHEDULE_OWN_SLOT === '1';
