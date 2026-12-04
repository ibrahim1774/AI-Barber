// H155 review round 3: after "Finish payment" sends the page to Stripe Checkout, the button must not stay disabled on
// "Opening payment…". A browser that restores the manage page with its Back button (back/forward cache) keeps the page's
// state, so busy has to be cleared once the page is sent on, as submit() on the booking page already does. A second tap
// only reads the same Checkout again (action 'pay' writes nothing).
import { describe, expect, it, vi } from 'vitest';
import { finishPaymentTap } from '../../src/book/logic';

function io(pay: () => Promise<{ checkoutUrl: string }>) {
  const busy: boolean[] = [];
  const go = vi.fn((_url: string) => {});
  const failed = vi.fn((_e: unknown) => {});
  return { busy, go, failed, run: () => finishPaymentTap({ pay, go, setBusy: (b) => { busy.push(b); }, failed }) };
}

describe('finishPaymentTap', () => {
  it('sends the page to the Checkout and then clears busy, so a page restored with Back can be tapped again', async () => {
    const t = io(async () => ({ checkoutUrl: 'https://checkout.stripe.test/open' }));
    await t.run();
    expect(t.go).toHaveBeenCalledWith('https://checkout.stripe.test/open');
    expect(t.failed).not.toHaveBeenCalled();
    expect(t.busy).toEqual([true, false]);
    await t.run(); // the restored page: a second tap goes to the same Checkout again
    expect(t.go).toHaveBeenCalledTimes(2);
    expect(t.busy).toEqual([true, false, true, false]);
  });

  it('a refused tap reports the error and clears busy', async () => {
    const e = new Error('checkout-expired');
    const t = io(async () => { throw e; });
    await t.run();
    expect(t.failed).toHaveBeenCalledWith(e);
    expect(t.go).not.toHaveBeenCalled();
    expect(t.busy).toEqual([true, false]);
  });
});
