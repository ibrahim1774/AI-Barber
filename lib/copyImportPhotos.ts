// Copies photos to our own storage while an import is running, for sources whose photo addresses expire (Instagram).
// Same fetch guard, upload and bucket as the publish-time re-hosting (lib/rehostImages.ts realRehostDeps); the one
// difference is what happens when a photo fails: there the original address is kept, here the photo is DROPPED, because
// an address that stops working in a few days is worse than no photo.
import { MAX_IMAGE_BYTES, isPublicImageUrl } from './scrapers/safeFetch.js';
import { rehostFilename, type RehostDeps } from './rehostImages.js';

/** Top-level bucket folder for photos copied during an import. Reserved in uploadTarget.ts and ios/reservedSlugs.ts. */
export const IMPORT_PHOTO_FOLDER = 'ig-imports';
export const COPY_PHOTO_TIMEOUT_MS = 8_000;
export const COPY_BUDGET_MS = 20_000;
export const COPY_MAX_PHOTOS = 13;
const CONCURRENCY = 5;

/** Whether the storage variables the upload needs are set (the same ones lib/deploySite.ts uploadToGCS reads). */
export const photoStorageConfigured = (env: Record<string, string | undefined> = process.env): boolean =>
  !!env.GCS_BUCKET_NAME && !!(env.GCP_SERVICE_ACCOUNT_JSON || env.GCS_CREDENTIALS);

/**
 * Source address -> our copy, in the order of `sources`; a photo that could not be copied in time is left out. Never
 * throws. `onBytes` gets the bytes of every photo that could be downloaded, one that already had a copy included.
 */
export async function copyImportPhotos(
  folder: string, sources: string[], deps: RehostDeps, budgetMs = COPY_BUDGET_MS, onBytes?: (source: string, bytes: Buffer) => void,
): Promise<Map<string, string>> {
  const list = [...new Set(sources)].filter(isPublicImageUrl).slice(0, COPY_MAX_PHOTOS);
  const copied: (string | null)[] = list.map(() => null);
  const controller = new AbortController();
  let end: () => void = () => {};
  const over = new Promise<void>((r) => { end = r; });
  const timer = setTimeout(() => { controller.abort(); end(); }, budgetMs);
  const download = (i: number) => deps.fetchImage(list[i], { signal: controller.signal, timeoutMs: COPY_PHOTO_TIMEOUT_MS, maxBytes: MAX_IMAGE_BYTES });
  const one = async (i: number) => {
    // Instagram signs the query again on every read; the path names the picture, so a repeat import finds its copy.
    const name = rehostFilename(new URL(list[i]).pathname);
    if (await deps.exists(folder, name).catch(() => false)) {
      copied[i] = deps.urlOf(folder, name);
      // The copy stands whatever happens here: this read is only to look at the picture.
      if (onBytes && !controller.signal.aborted) await download(i).then((img) => onBytes(list[i], img.buffer), () => {});
      return;
    }
    if (controller.signal.aborted) return;
    const img = await download(i);
    if (controller.signal.aborted || img.buffer.byteLength > MAX_IMAGE_BYTES || !/^image\//.test(img.contentType)) return;
    onBytes?.(list[i], img.buffer);
    copied[i] = await deps.upload(folder, name, img.buffer, img.contentType);
  };
  let next = 0;
  const workers = Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, async () => {
    while (next < list.length && !controller.signal.aborted) {
      const i = next++;
      // Only the kind of error, never its text: a message could carry the signed link to someone's photo.
      try { await one(i); } catch (e) { console.warn(`[import-photos] ${folder}: photo ${i + 1} dropped (${(e as any)?.code || (e as Error)?.name || 'error'})`); }
    }
  }));
  // The upload cannot be aborted, so the budget ends the wait, not the work.
  await Promise.race([workers, over]);
  clearTimeout(timer);
  controller.abort();
  return new Map(list.flatMap((src, i): [string, string][] => (copied[i] ? [[src, copied[i]!]] : [])));
}
