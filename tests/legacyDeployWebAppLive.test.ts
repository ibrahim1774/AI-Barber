// H19 / H73 / H77: the live web_app_sites reader that LEGACY_DEPLOY_REFUSE_WEB_APP rests on
// (lib/deployAuth.ts liveDeployAuthDeps().webAppSite). Only Supabase is faked: the query must be
// web_app_sites by slug alone (its primary key), with no environment or state filter, so a taken-down,
// removed or test-mode web-app site is still recognised.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { calls, answer } = vi.hoisted(() => ({
  calls: [] as unknown[][],
  answer: { data: null as unknown, error: null as unknown },
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      calls.push(['from', table]);
      const q: any = {
        select: (cols: string) => { calls.push(['select', cols]); return q; },
        eq: (col: string, v: unknown) => { calls.push(['eq', col, v]); return q; },
        // Any other filter would be recorded here and fail the exact-calls assertion.
        is: (...a: unknown[]) => { calls.push(['is', ...a]); return q; },
        not: (...a: unknown[]) => { calls.push(['not', ...a]); return q; },
        maybeSingle: async () => { calls.push(['maybeSingle']); return answer; },
      };
      return q;
    },
  }),
}));

import { liveDeployAuthDeps } from '../lib/deployAuth.js';

beforeEach(() => { calls.length = 0; answer.data = null; answer.error = null; });

describe('liveDeployAuthDeps().webAppSite', () => {
  it('a row → true; the query is web_app_sites by slug only', async () => {
    answer.data = { slug: 'fade-lab' };
    expect(await liveDeployAuthDeps().webAppSite!('fade-lab')).toBe(true);
    expect(calls).toEqual([['from', 'web_app_sites'], ['select', 'slug'], ['eq', 'slug', 'fade-lab'], ['maybeSingle']]);
  });

  it('no row → false', async () => {
    expect(await liveDeployAuthDeps().webAppSite!('old-shop')).toBe(false);
  });

  it('a Supabase error throws (authorizeDeploy answers 503)', async () => {
    answer.error = { message: 'connection refused' };
    await expect(liveDeployAuthDeps().webAppSite!('fade-lab')).rejects.toThrow('web_app_sites lookup failed: connection refused');
  });
});
