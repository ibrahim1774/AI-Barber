// Booking page switches from the 2026-12-01 review. Each is OFF unless set to exactly '1'; with all of them off the
// booking API answers exactly as before.
type Env = Record<string, string | undefined>;

/** H152: a customer back from Stripe Checkout may book the same start again; their own unpaid card hold is released. */
export const retryOwnHoldOn = (env: Env = process.env): boolean => env.BOOK_RETRY_OWN_HOLD === '1';

/** H155: the manage page can send a customer back to their unpaid hold's open Checkout (canPay + action 'pay'). */
export const finishPaymentOn = (env: Env = process.env): boolean => env.BOOK_FINISH_PAYMENT === '1';
