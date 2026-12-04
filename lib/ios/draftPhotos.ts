// H25, DELETE_DRAFT_PHOTOS=1 (exactly `1`, default off): account delete also deletes the account's DRAFT photo folders. Site removal
// (removeSiteLive.ts) only deletes `<slug>/` and draft photos a published copy names, so an account that never published kept every
// uploaded photo public, and every account kept its team and service photos (`<draftId>/`, the app's bookings and team upload folder).
//
// A draft id is NOT proof of ownership: draft ids are chosen by the client (api/web-app/draft.ts), `sites` rows are user-writable, and a
// published site's photo URLs show its draft id to anyone. So a folder is deleted only when ALL of these hold:
//   1. the id is UUID-shaped (the app's randomUUID draft ids; never a slug, a shared top-level folder or the 'team' fallback folder);
//   2. this account's own rows name it (web_app_drafts / web_app_draft_versions draft_id, sites id, ab_shops site_id);
//   3. no OTHER account's row in those tables names it (a row with no owner counts as another's);
//   4. no other account's shop shows a team or service photo from it (ab_members / ab_services photo_url);
//   5. no stored copy (pending-sites) uses ANY file in the folder: a signed-out Apple site has no row in those tables, its draft id is public,
//      and photos it added since its last publish are not in its copy, so one used file keeps the whole folder.
// A `sites` row counts for rule 2 only when it has no live address or its address is a site this delete purged (an old aibarber.org site
// the delete leaves live never gives its id). Any failed read THROWS before anything is deleted, so the
// delete answers 500 and a retry (the account and its rows still exist) finishes the job. Runs after the sites are purged (so the
// account's own stored copies are gone) and before the sites rows and the user are deleted (so the ids can still be read).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const deleteDraftPhotosOn = (): boolean => process.env.DELETE_DRAFT_PHOTOS === '1';

export interface DraftPhotoDeps {
  /** Every draft id this account's own rows name (any shape; filtered here); `purgedSlugs`: the sites this delete purged. Throws on a failed read. */
  idsOf(userId: string, purgedSlugs: readonly string[]): Promise<string[]>;
  /** Does a row of ANOTHER account (or a row with no owner) in those tables name this id? Throws on a failed read. */
  namedByOthers(id: string, userId: string): Promise<boolean>;
  /** Does a team or service photo of a shop that is not this account's point into this id's folder? Throws on a failed read. */
  shownByOtherShops(id: string, userId: string): Promise<boolean>;
  /** Object keys under a prefix. Throws on a failed listing. */
  list(prefix: string): Promise<string[]>;
  /** Object paths every stored copy (pending-sites) uses. Throws when a copy cannot be read. */
  referencedByCopies(): Promise<Set<string>>;
  remove(key: string): Promise<void>;
}

/** True when `key` is a plain object under `prefix` (no traversal, no empty name). */
const safeUnder = (key: string, prefix: string): boolean =>
  key.startsWith(prefix) && key.length > prefix.length && !key.includes('..') && !key.includes('//') && !key.startsWith('/');

/** The draft folders this account may have deleted (rules 1-4 above). */
export async function ownedDraftIds(userId: string, deps: Pick<DraftPhotoDeps, 'idsOf' | 'namedByOthers' | 'shownByOtherShops'>, purgedSlugs: readonly string[] = []): Promise<string[]> {
  const ids = [...new Set((await deps.idsOf(userId, purgedSlugs)).filter((id): id is string => typeof id === 'string' && UUID.test(id)))];
  const out: string[] = [];
  for (const id of ids) {
    if (await deps.namedByOthers(id, userId)) continue;
    if (await deps.shownByOtherShops(id, userId)) continue;
    out.push(id);
  }
  return out;
}

/** Deletes the account's own draft photo folders; returns the deleted keys. Idempotent. */
export async function deleteAccountDraftPhotos(userId: string, deps: DraftPhotoDeps, purgedSlugs: readonly string[] = []): Promise<string[]> {
  const ids = await ownedDraftIds(userId, deps, purgedSlugs);
  const folders: Array<{ prefixes: string[]; keys: string[] }> = [];
  for (const id of ids) {
    const prefixes = [`ios-drafts/${id}/`, `${id}/`];
    const keys: string[] = [];
    for (const prefix of prefixes) for (const k of await deps.list(prefix)) if (safeUnder(k, prefix)) keys.push(k);
    if (keys.length) folders.push({ prefixes, keys });
  }
  if (!folders.length) return [];
  const used = [...(await deps.referencedByCopies())];
  const done: string[] = [];
  for (const f of folders) {
    if (used.some((p) => f.prefixes.some((prefix) => p.startsWith(prefix)))) continue; // rule 5: the whole folder stays
    for (const k of f.keys) { await deps.remove(k); done.push(k); }
  }
  return done;
}

/** Live wiring (Supabase REST and the bucket), loaded only when the switch is on. */
export async function liveDeleteAccountDraftPhotos(userId: string, purgedSlugs: readonly string[] = []): Promise<string[]> {
  const { sbRest } = await import('../webApp/webAppServer.js');
  const { bucket } = await import('../publishSite.js');
  const { pathsReferencedByOthers, siteRowIdsForSlug } = await import('./removeSiteLive.js');
  const enc = encodeURIComponent;
  const rows = async (path: string): Promise<any[]> => { const r = await sbRest(path); return Array.isArray(r) ? r : []; };
  const b = bucket();
  const NAMING: Array<[table: string, col: string, owner: string]> = [
    ['web_app_drafts', 'draft_id', 'user_id'], ['web_app_draft_versions', 'draft_id', 'user_id'], ['sites', 'id', 'user_id'], ['ab_shops', 'site_id', 'owner_id'],
  ];
  return deleteAccountDraftPhotos(userId, {
    async idsOf(uid, purged) {
      const out: string[] = [];
      for (const [t, col, owner] of NAMING) {
        if (t === 'sites') {
          // Only a row with no live address, or one whose address is a site this delete purged (siteRowIdsForSlug, the take-offline matcher).
          const own = await rows(`sites?user_id=eq.${enc(uid)}&select=id,deployed_url&limit=1000`);
          const purgedIds = new Set(purged.flatMap((slug) => siteRowIdsForSlug(own, slug)));
          for (const r of own) if (!r.deployed_url || purgedIds.has(r.id)) out.push(r.id);
          continue;
        }
        for (const r of await rows(`${t}?${owner}=eq.${enc(uid)}&select=${col}&limit=1000`)) out.push(r[col]);
      }
      return out;
    },
    async namedByOthers(id, uid) {
      for (const [t, col, owner] of NAMING) {
        if ((await rows(`${t}?${col}=eq.${enc(id)}&${owner}=neq.${enc(uid)}&select=${col}&limit=1`)).length) return true;
        if ((await rows(`${t}?${col}=eq.${enc(id)}&${owner}=is.null&select=${col}&limit=1`)).length) return true;
      }
      return false;
    },
    async shownByOtherShops(id, uid) {
      const own = (await rows(`ab_shops?owner_id=eq.${enc(uid)}&select=id`)).map((r) => String(r.id));
      const notOwn = own.length ? `&shop_id=not.in.(${own.map(enc).join(',')})` : '';
      for (const t of ['ab_members', 'ab_services']) if ((await rows(`${t}?photo_url=like.*${enc(id)}*${notOwn}&select=shop_id&limit=1`)).length) return true;
      return false;
    },
    async list(prefix) { const [files] = await b.getFiles({ prefix }); return files.map((f: any) => String(f.name)); },
    // Every stored copy (the account's own were deleted by the purge before this runs; '' excludes none).
    referencedByCopies: () => pathsReferencedByOthers(b, ''),
    async remove(key) { await b.file(key).delete({ ignoreNotFound: true }); },
  }, purgedSlugs);
}
