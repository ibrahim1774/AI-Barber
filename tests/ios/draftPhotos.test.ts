// H25: account delete left the uploaded photos public: every photo of an account that never published (ios-drafts/<draftId>/), and the
// team and service photos of every account (<draftId>/, the app's bookings upload folder). With DELETE_DRAFT_PHOTOS=1 the delete also
// removes the account's own draft folders. A draft id is not proof of ownership (client chosen, public in a live site's photo URLs), so a
// folder another account's row names, or another shop shows, is never touched, and neither is a file another site's stored copy uses.
// The live wiring runs against a fake database (the PostgREST filters it sends are evaluated) and a fake bucket.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const A = '11111111-1111-4111-8111-111111111111'; // the account being deleted
const B = '22222222-2222-4222-8222-222222222222'; // another account
const A_DRAFT = 'aaaaaaaa-0000-4000-8000-00000000000a';
const A_OLD = 'aaaaaaaa-0000-4000-8000-00000000000b'; // an earlier draft id, only in the version history
const B_DRAFT = 'bbbbbbbb-0000-4000-8000-00000000000b';
const B_TEAM = 'bbbbbbbb-0000-4000-8000-00000000000c'; // B's shop folder: only B's shop and team photos name it

const g = vi.hoisted(() => ({ tables: {} as Record<string, any[]>, objects: [] as string[], copies: {} as Record<string, any>, deleted: [] as string[], reads: [] as string[], failOn: '' }));

/** Evaluates the PostgREST filters this module sends: eq, neq, is.null, like (with * wildcards), not.in, in. */
function matches(row: any, key: string, op: string): boolean {
  const v = row[key];
  if (op.startsWith('eq.')) return String(v) === decodeURIComponent(op.slice(3));
  if (op.startsWith('neq.')) return v !== null && v !== undefined && String(v) !== decodeURIComponent(op.slice(4));
  if (op === 'is.null') return v === null || v === undefined;
  if (op.startsWith('like.')) { const pat = decodeURIComponent(op.slice(5)).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'); return typeof v === 'string' && new RegExp(`^${pat}$`).test(v); }
  if (op.startsWith('not.in.(')) return !op.slice(8, -1).split(',').map(decodeURIComponent).includes(String(v));
  if (op.startsWith('in.(')) return op.slice(4, -1).split(',').map(decodeURIComponent).includes(String(v));
  throw new Error(`unknown filter ${key}=${op}`);
}
vi.mock('../../lib/webApp/webAppServer.js', () => ({
  sbRest: vi.fn(async (path: string, init: any = {}) => {
    if (init.method) throw new Error(`unexpected write ${path}`);
    g.reads.push(path);
    if (g.failOn && path.startsWith(g.failOn)) throw Object.assign(new Error('supabase 500'), { status: 500 });
    const [table, qs] = path.split('?');
    let rows = [...(g.tables[table] ?? [])];
    let cols: string[] | null = null; let limit = Infinity;
    for (const part of qs.split('&')) {
      const i = part.indexOf('='); const k = part.slice(0, i); const op = part.slice(i + 1);
      if (k === 'select') cols = op.split(','); else if (k === 'limit') limit = Number(op); else rows = rows.filter((r) => matches(r, k, op));
    }
    return rows.slice(0, limit).map((r) => (cols ? Object.fromEntries(cols.map((c) => [c, r[c]])) : r));
  }),
}));
vi.mock('../../lib/publishSite.js', () => ({
  bucket: () => ({
    name: 'bkt',
    getFiles: async ({ prefix }: { prefix: string }) => {
      if (g.failOn === 'storage') throw new Error('storage down');
      if (prefix === 'pending-sites/') return [Object.keys(g.copies).map((name) => ({ name, download: async () => [Buffer.from(JSON.stringify(g.copies[name]))] }))];
      return [g.objects.filter((o) => o.startsWith(prefix)).map((name) => ({ name }))];
    },
    file: (name: string) => ({ delete: async () => { g.deleted.push(name); } }),
  }),
}));
vi.mock('../../lib/ios/removeSiteLive.js', async (orig) => {
  const real = await orig<typeof import('../../lib/ios/removeSiteLive.js')>();
  return { ourObjectPath: real.ourObjectPath, pathsReferencedByOthers: real.pathsReferencedByOthers, siteRowIdsForSlug: real.siteRowIdsForSlug, liveRemoveDeps: () => ({}) };
});

import { deleteAccountDraftPhotos, liveDeleteAccountDraftPhotos, ownedDraftIds } from '../../lib/ios/draftPhotos.js';
import { deleteAccount, type DeleteAccountDeps } from '../../lib/ios/deleteAccount.js';

const url = (p: string) => `https://storage.googleapis.com/bkt/${p}`;

beforeEach(() => {
  g.tables = {
    web_app_drafts: [{ user_id: A, draft_id: A_DRAFT }, { user_id: B, draft_id: B_DRAFT }],
    web_app_draft_versions: [{ user_id: A, draft_id: A_OLD }, { user_id: A, draft_id: A_DRAFT }],
    sites: [],
    ab_shops: [{ id: 'shop-a', owner_id: A, site_id: A_DRAFT }, { id: 'shop-b', owner_id: B, site_id: B_TEAM }],
    ab_members: [{ shop_id: 'shop-a', photo_url: url(`${A_DRAFT}/barber.jpg`) }, { shop_id: 'shop-b', photo_url: url(`${B_TEAM}/barber.jpg`) }],
    ab_services: [],
  };
  g.objects = [
    `ios-drafts/${A_DRAFT}/hero.jpg`, `ios-drafts/${A_DRAFT}/logo/l.png`, `${A_DRAFT}/barber.jpg`, `${A_DRAFT}/fade.jpg`,
    `ios-drafts/${A_OLD}/old.jpg`,
    `ios-drafts/${B_DRAFT}/hero.jpg`, `${B_TEAM}/barber.jpg`, `ios-drafts/${B_TEAM}/x.jpg`,
    'fresh-cuts/hero.jpg', 'team/t.jpg',
  ];
  g.copies = {};
  g.deleted = []; g.reads = []; g.failOn = '';
});
afterEach(() => vi.unstubAllEnvs());

describe('H25: the live draft photo cleanup', () => {
  it('deletes every photo in the account\'s own draft folders (drafts, history, shop), including team photos and the logo', async () => {
    const done = await liveDeleteAccountDraftPhotos(A);
    expect(done.sort()).toEqual([`${A_DRAFT}/barber.jpg`, `${A_DRAFT}/fade.jpg`, `ios-drafts/${A_DRAFT}/hero.jpg`, `ios-drafts/${A_DRAFT}/logo/l.png`, `ios-drafts/${A_OLD}/old.jpg`].sort());
    expect(g.deleted.sort()).toEqual(done.sort());
  });

  it('cross-account: A naming B\'s draft id in its own rows deletes none of B\'s photos', async () => {
    g.tables.web_app_drafts.push({ user_id: A, draft_id: B_DRAFT });
    g.tables.sites.push({ id: B_TEAM, user_id: A });
    await liveDeleteAccountDraftPhotos(A);
    expect(g.deleted.filter((k) => k.includes(B_DRAFT) || k.includes(B_TEAM))).toEqual([]);
    expect(g.deleted).toContain(`ios-drafts/${A_DRAFT}/hero.jpg`); // A's own still go
  });

  it('cross-account: a folder no other row names but another shop shows as a team or service photo is kept', async () => {
    g.tables.ab_shops = g.tables.ab_shops.map((s) => (s.id === 'shop-b' ? { ...s, site_id: null } : s));
    g.tables.ab_services.push({ shop_id: 'shop-b', photo_url: url(`${B_TEAM}/fade.jpg`) });
    g.tables.sites.push({ id: B_TEAM, user_id: A }); // A claims it
    await liveDeleteAccountDraftPhotos(A);
    expect(g.deleted.filter((k) => k.includes(B_TEAM))).toEqual([]);
  });

  it('a row with no owner naming the id counts as another account\'s', async () => {
    g.tables.sites.push({ id: A_OLD, user_id: null });
    await liveDeleteAccountDraftPhotos(A);
    expect(g.deleted.filter((k) => k.includes(A_OLD))).toEqual([]);
  });

  it('one file of a folder used by a stored copy keeps the WHOLE folder (both of its prefixes); other folders still go', async () => {
    g.copies['pending-sites/other.json'] = { data: { imageUrlMap: { hero: url(`ios-drafts/${A_DRAFT}/hero.jpg`) } } };
    await liveDeleteAccountDraftPhotos(A);
    expect(g.deleted.filter((k) => k.includes(A_DRAFT))).toEqual([]);
    expect(g.deleted).toEqual([`ios-drafts/${A_OLD}/old.jpg`]);
  });

  it('cross-account: a signed-out Apple site (no row anywhere names its draft id) whose copy uses one file keeps every file, newer ones too', async () => {
    const V = 'cccccccc-0000-4000-8000-00000000000c';
    g.objects.push(`ios-drafts/${V}/published.jpg`, `ios-drafts/${V}/added-later.jpg`);
    g.copies['pending-sites/victim.json'] = { data: { imageUrlMap: { hero: url(`ios-drafts/${V}/published.jpg`) } } };
    g.tables.web_app_drafts.push({ user_id: A, draft_id: V }); // A saves a draft with the public id, then deletes
    await liveDeleteAccountDraftPhotos(A);
    expect(g.deleted.filter((k) => k.includes(V))).toEqual([]);
  });

  it('a sites row counts only with no live address or the address of a site this delete purged (an old site left live never gives its id)', async () => {
    const L1 = 'dddddddd-0000-4000-8000-00000000000d'; const L2 = 'dddddddd-0000-4000-8000-00000000000e'; const L3 = 'dddddddd-0000-4000-8000-00000000000f';
    g.objects.push(`${L1}/a.jpg`, `${L2}/a.jpg`, `${L3}/a.jpg`);
    g.tables.sites.push({ id: L1, user_id: A, deployed_url: 'https://legacy-cuts.vercel.app' }, { id: L2, user_id: A, deployed_url: 'https://fresh-cuts.vercel.app' }, { id: L3, user_id: A, deployed_url: null });
    await liveDeleteAccountDraftPhotos(A, ['fresh-cuts']);
    expect(g.deleted).not.toContain(`${L1}/a.jpg`);
    expect(g.deleted).toContain(`${L2}/a.jpg`);
    expect(g.deleted).toContain(`${L3}/a.jpg`);
  });

  it('never a slug, a shared folder or the team fallback, whatever the rows say', async () => {
    g.tables.web_app_drafts.push({ user_id: A, draft_id: 'fresh-cuts' }, { user_id: A, draft_id: 'team' }, { user_id: A, draft_id: 'ios-drafts' }, { user_id: A, draft_id: A_DRAFT.toUpperCase() });
    await liveDeleteAccountDraftPhotos(A);
    expect(g.deleted.filter((k) => k.startsWith('fresh-cuts/') || k.startsWith('team/'))).toEqual([]);
    expect(g.reads.some((p) => p.includes('fresh-cuts') || p.includes('=eq.team'))).toBe(false);
  });

  it('an account with no draft ids reads no bucket and deletes nothing', async () => {
    expect(await liveDeleteAccountDraftPhotos('33333333-3333-4333-8333-333333333333')).toEqual([]);
    expect(g.deleted).toEqual([]);
  });

  it('a failed read (database or storage) throws before anything is deleted', async () => {
    for (const fail of ['ab_members', 'web_app_drafts', 'storage']) {
      g.deleted = []; g.failOn = fail;
      await expect(liveDeleteAccountDraftPhotos(A), fail).rejects.toThrow();
      expect(g.deleted, fail).toEqual([]);
    }
  });
});

describe('H25: the pure rules', () => {
  const base = { idsOf: async () => [A_DRAFT], namedByOthers: async () => false, shownByOtherShops: async () => false };
  it('ownedDraftIds keeps only lowercase UUIDs no other account names or shows', async () => {
    expect(await ownedDraftIds(A, { ...base, idsOf: async () => [A_DRAFT, A_DRAFT, 'x', '', A_OLD.toUpperCase(), null as any] })).toEqual([A_DRAFT]);
    expect(await ownedDraftIds(A, { ...base, namedByOthers: async () => true })).toEqual([]);
    expect(await ownedDraftIds(A, { ...base, shownByOtherShops: async () => true })).toEqual([]);
  });
  it('keys outside the folder or with traversal are never deleted', async () => {
    const removed: string[] = [];
    await deleteAccountDraftPhotos(A, {
      ...base,
      list: async (p) => [`${p}ok.jpg`, `${p}../x.jpg`, p, `other/${p}`, `${p}a//b.jpg`],
      referencedByCopies: async () => new Set(['ios-drafts/other-folder/x.jpg']),
      remove: async (k) => { removed.push(k); },
    });
    expect(removed).toEqual([`ios-drafts/${A_DRAFT}/ok.jpg`, `${A_DRAFT}/ok.jpg`]);
  });
});

describe('H25: wiring in deleteAccount', () => {
  const mk = (over: Partial<DeleteAccountDeps> = {}) => {
    const calls: string[] = [];
    const deps: DeleteAccountDeps = {
      getUser: async () => ({ id: A }), listSites: async () => [],
      takeDown: async () => { calls.push('takeDown'); }, purge: async () => { calls.push('purge'); },
      deleteSites: async () => { calls.push('deleteSites'); }, deleteUser: async () => { calls.push('deleteUser'); },
      ...over,
    };
    return { deps, calls };
  };

  it('runs after the purge and before the rows and the user go, also for an account that never published', async () => {
    const { deps, calls } = mk({ deleteDraftPhotos: async (_u, slugs) => { calls.push(`photos:${slugs.join(',')}`); } });
    expect((await deleteAccount('Bearer t', deps)).status).toBe(200);
    expect(calls).toEqual(['photos:', 'deleteSites', 'deleteUser']);
    const two = mk({ listSites: async () => [{ original_transaction_id: 't', site_slug: 's', environment: 'Production', published_at: 'x' }, { original_transaction_id: 'u', site_slug: null, environment: 'Production', published_at: null }] });
    two.deps.deleteDraftPhotos = async (_u, slugs) => { two.calls.push(`photos:${slugs.join(',')}`); };
    await deleteAccount('Bearer t', two.deps);
    expect(two.calls).toEqual(['takeDown', 'takeDown', 'purge', 'purge', 'photos:s', 'deleteSites', 'deleteUser']);
  });

  it('a failure answers 500 delete-failed and keeps the account (a retry finishes it)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { deps, calls } = mk({ deleteDraftPhotos: async () => { throw new Error('storage down'); } });
    expect(await deleteAccount('Bearer t', deps)).toEqual({ status: 500, body: { error: 'delete-failed' } });
    expect(calls).not.toContain('deleteUser');
    expect(calls).not.toContain('deleteSites');
  });

  it('liveDeleteDeps carries it only with DELETE_DRAFT_PHOTOS exactly 1', async () => {
    vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:9'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k');
    const { liveDeleteDeps } = await import('../../lib/ios/deleteAccount.js');
    for (const v of ['', '0', 'true']) { vi.stubEnv('DELETE_DRAFT_PHOTOS', v); expect('deleteDraftPhotos' in liveDeleteDeps(), v).toBe(false); }
    vi.stubEnv('DELETE_DRAFT_PHOTOS', '1');
    expect(typeof liveDeleteDeps().deleteDraftPhotos).toBe('function');
  });
});
