// H163: api/ios/sweep.ts gives the sweep its takedown-letter step only with TAKEDOWN_EMAIL=1, and maps Apple's answer into onIosTakedown.
import { afterEach, describe, expect, it, vi } from 'vitest';

const { sweepIos, onIosTakedown } = vi.hoisted(() => ({
  sweepIos: vi.fn(async (_deps: any) => ({ checked: 0 })),
  onIosTakedown: vi.fn(async () => 'sent'),
}));
vi.mock('../../lib/ios/sweep.js', async (orig) => ({ ...(await orig<object>()), sweepIos }));
vi.mock('../../lib/ios/emailFlows.js', async (orig) => ({ ...(await orig<object>()), onIosTakedown, liveIosEmailDeps: () => ({ fake: true }) }));
vi.mock('../../lib/ios/purchases.js', () => ({ supabasePurchases: () => ({}) }));

import handler from '../../api/ios/sweep.js';

const res = () => { const r: any = { status: vi.fn().mockReturnThis(), json: vi.fn() }; return r; };
const cron = { headers: { 'user-agent': 'vercel-cron/1.0' } };
afterEach(() => { vi.unstubAllEnvs(); sweepIos.mockClear(); onIosTakedown.mockClear(); });

describe('api/ios/sweep and TAKEDOWN_EMAIL', () => {
  it('off (unset, blank, "true"): no onTakenDown in the sweep deps', async () => {
    for (const v of ['', 'true', '0']) {
      vi.stubEnv('TAKEDOWN_EMAIL', v);
      await handler(cron, res());
      expect('onTakenDown' in sweepIos.mock.calls.at(-1)![0], v).toBe(false);
    }
  });
  it('on: onTakenDown passes the purchase and Apple\'s answer to onIosTakedown', async () => {
    vi.stubEnv('TAKEDOWN_EMAIL', '1');
    await handler(cron, res());
    const deps = sweepIos.mock.calls.at(-1)![0];
    await deps.onTakenDown({ original_transaction_id: 'o1' }, { environment: 'Production', status: 3, revoked: false, expiresAt: 123, productId: 'p' });
    expect(onIosTakedown).toHaveBeenCalledWith({ fake: true }, { otid: 'o1', environment: 'Production', status: 3, revoked: false, expiresAt: 123 });
  });
});
