import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sitesQueries: string[][] = [];
let sitesRows: Array<{ user_id: string; deployed_url?: string }> = [];
let shopRow: { owner_id: string } | null = null;
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (t: string) => t === 'ab_shops'
      ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: shopRow, error: null }) }) }) }
      : { select: () => ({ in: async (_c: string, forms: string[]) => { sitesQueries.push(forms); return { data: sitesRows.filter((r) => !r.deployed_url || forms.includes(r.deployed_url)), error: null }; } }) },
  }),
}));

import { bindingOwnerNoSitesOn, liveBindingOwner } from '../../lib/ios/ownership.js';

beforeEach(() => {
  sitesQueries.length = 0;
  sitesRows = [];
  shopRow = null;
  process.env.SUPABASE_URL = 'http://x';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
});

const row = (site_slug: string) => ({ original_transaction_id: 'o1', site_slug });

describe('liveBindingOwner looks up the full slug URL only', () => {
  it('a long slug never queries the truncated address (another customer may hold it)', async () => {
    const A = 'masterkutz-upscale-barbershop-lounge-1504-palm-bay';
    sitesRows = [{ user_id: 'V-owner', deployed_url: 'https://masterkutz-upscale-barbershop-loung.vercel.app' }]; // another customer holds the truncated alias
    expect(await liveBindingOwner(row(A))).toBeNull();
    expect(sitesQueries[0]).toEqual([`https://${A}.vercel.app`, `https://${A}.vercel.app/`]);
    expect(sitesQueries[0].some((u) => u.includes('loung.vercel.app'))).toBe(false);
  });
  it('short slug: same two forms as before', async () => {
    sitesRows = [{ user_id: 'u1' }];
    expect(await liveBindingOwner(row('fresh-cuts'))).toBe('u1');
    expect(sitesQueries[0]).toEqual(['https://fresh-cuts.vercel.app', 'https://fresh-cuts.vercel.app/']);
  });
});

// H115: BINDING_OWNER_NO_SITES. A `sites` row is user-writable (any account may insert one with any
// deployed_url), so a stranger's row made them the owner of an unlinked purchase's site (or 'ambiguous'),
// and the real buyer was refused on publish, Restore, the plan check, shop set-up and Move.
describe('BINDING_OWNER_NO_SITES', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  const forged = [{ user_id: 'stranger', deployed_url: 'https://fresh-cuts.vercel.app' }];

  it.each([[undefined, false], ['', false], ['0', false], ['true', false], [' 1', false], ['1', true]])('read as exactly "1": %j -> %s', (v, want) => {
    if (v === undefined) vi.stubEnv('BINDING_OWNER_NO_SITES', undefined as unknown as string);
    else vi.stubEnv('BINDING_OWNER_NO_SITES', v);
    expect(bindingOwnerNoSitesOn()).toBe(want);
  });

  it('off: a forged sites row is the owner, two rows are ambiguous (as before)', async () => {
    sitesRows = forged;
    expect(await liveBindingOwner(row('fresh-cuts'))).toBe('stranger');
    sitesRows = [...forged, { user_id: 'buyer', deployed_url: 'https://fresh-cuts.vercel.app/' }];
    expect(await liveBindingOwner(row('fresh-cuts'))).toBe('ambiguous');
    expect(sitesQueries).toHaveLength(2);
  });

  it('on, signed in: sites rows are never read, so nobody is provable (null) and the first signed-in claim decides', async () => {
    vi.stubEnv('BINDING_OWNER_NO_SITES', '1');
    sitesRows = forged;
    expect(await liveBindingOwner(row('fresh-cuts'))).toBeNull();
    sitesRows = [...forged, { user_id: 'buyer', deployed_url: 'https://fresh-cuts.vercel.app/' }];
    expect(await liveBindingOwner(row('fresh-cuts'))).toBeNull();
    expect(await liveBindingOwner(row('fresh-cuts'), {})).toBeNull();
    expect(sitesQueries).toHaveLength(0);
  });

  it('on: the shop tied to the purchase (ab_shops.ios_otid, server-written) still decides', async () => {
    vi.stubEnv('BINDING_OWNER_NO_SITES', '1');
    shopRow = { owner_id: 'shop-owner' };
    sitesRows = forged;
    expect(await liveBindingOwner(row('fresh-cuts'))).toBe('shop-owner');
    expect(sitesQueries).toHaveLength(0);
  });

  it('on, signed out (the compat publish): sites rows still count, as before', async () => {
    vi.stubEnv('BINDING_OWNER_NO_SITES', '1');
    sitesRows = forged;
    expect(await liveBindingOwner(row('fresh-cuts'), { signedOut: true })).toBe('stranger');
    expect(sitesQueries).toHaveLength(1);
  });
});
