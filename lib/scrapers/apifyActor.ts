// Runs one official Apify actor and returns its dataset rows. Ported from PrimeHub (lib/scrapers/util.ts runApifyActor).
//
// COST: every call is ONE paid Apify run. The caller must have passed its limits first (lib/instagramImport.ts).
// Two clocks: Apify's own `timeout` stops the billed run, the abort here stops our waiting. An abort alone would leave
// the run going (and billed) on Apify's side.
export type ApifyFailure = 'timeout' | 'network' | 'status' | 'bad_json';

export class ApifyActorError extends Error {
  constructor(readonly reason: ApifyFailure, detail = '') {
    super(`Apify actor failed: ${reason}${detail ? ` ${detail}` : ''}`);
    this.name = 'ApifyActorError';
  }
}

/** Drop raw control characters (all but tab, LF, CR): the Instagram actor sometimes emits them and JSON.parse refuses them. */
export function stripControlChars(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
}

export interface ApifyActorRun {
  /** "apify~instagram-profile-scraper" */
  actorId: string;
  input: Record<string, unknown>;
  token: string;
  /** Hard limit on our side, start to last byte. Apify is told to stop the run 5 s earlier. */
  timeoutMs: number;
}

/** Dataset rows ([] when the run worked and found nothing). Throws ApifyActorError for anything else. */
export async function runApifyActor({ actorId, input, token, timeoutMs }: ApifyActorRun): Promise<any[]> {
  const runSec = Math.max(1, Math.floor(timeoutMs / 1000) - 5);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let status: number;
    let raw: string;
    try {
      const resp = await fetch(`https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items?clean=1&timeout=${runSec}`, {
        method: 'POST',
        // The token rides in a header so it can never end up in a logged address.
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      status = resp.status;
      raw = await resp.text();
    } catch {
      throw new ApifyActorError(controller.signal.aborted ? 'timeout' : 'network');
    }
    if (status < 200 || status >= 300) throw new ApifyActorError('status', String(status));
    let rows: unknown;
    try { rows = JSON.parse(stripControlChars(raw)); } catch { throw new ApifyActorError('bad_json'); }
    if (!Array.isArray(rows)) throw new ApifyActorError('bad_json');
    return rows;
  } finally {
    clearTimeout(timer);
  }
}
