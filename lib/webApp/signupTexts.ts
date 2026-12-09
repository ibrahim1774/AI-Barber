// Sign-up texts: up to two SMS per unpaid web sign-up, sent through a separate service (Montivaro) that owns Twilio.
// Runs inside the 10-minute /api/web-app/nudges cron after the mail and sheet sweeps; the ledger is the same row of
// web_app_signup_nudges (text1_sent_at / text2_sent_at / text_claimed_at / text_stop_reason, migration 044). Rules enforced here:
//  - nothing is read unless PRIMEBARBER_SMS_URL (https), PRIMEBARBER_SMS_SECRET and SIGNUP_TEXTS_SINCE (ISO) are set, and only in
//    live mode; only sign-ups at or after SIGNUP_TEXTS_SINCE are ever texted (the backlog never is);
//  - text 1 only after the step-1 mail went out (+5 min), 11:00-19:00 Eastern, never for a sign-up older than 20 h ('late');
//  - text 2 only 24 h .. 72 h after text 1, 18:00-20:30 Eastern, only if the person is still unpaid and has not replied;
//  - exactly-once: an atomic claim, every paid / live / deleted check again, then the POST; 5xx / 429 / network = release, retry;
//  - never texted: internal test accounts, paid / live / deleted / free / iOS accounts, non-US or invalid numbers;
//  - phone numbers, message bodies and the secret are never logged (user id + which text only).
import { normalizePhoneE164 } from '../phone/e164.js';
import { isInternalTestEmail, liveSignupNudgeDeps, type DraftInfo, type SignupNudgeDeps } from './signupNudges.js';
import { bestPhone, liveSignupSheetDeps, type SheetDetails } from './signupSheet.js';
import { sbRest } from './webAppServer.js';
import type { AppStoreState } from './appStoreGuard.js';

type Mode = 'live' | 'test';
const enc = encodeURIComponent;
const T = 'web_app_signup_nudges';

/** Montivaro waits up to 20 s on Twilio, so the request gets 28 s. */
export const TEXT_TIMEOUT_MS = 28_000;
/** A new person is only started when this much of the run's deadline is left (one full request plus a margin). */
export const TEXT_REQUEST_ROOM_MS = TEXT_TIMEOUT_MS + 2_000;
export const TEXT_STALE_CLAIM_MS = 15 * 60_000;
export const TEXT_MAX_PER_RUN = 25;
export const TEXT_PACE_MS = 700;
export const TEXT_MAX_CONSECUTIVE_FAILS = 5;
const MIN = 60_000, HOUR = 3600_000;
export const TEXT1_AFTER_EMAIL_MS = 5 * MIN;
export const TEXT1_MAX_SIGNUP_AGE_MS = 20 * HOUR;
export const TEXT2_MIN_AFTER_TEXT1_MS = 24 * HOUR;
export const TEXT2_MAX_AFTER_TEXT1_MS = 72 * HOUR;
/** Minutes after midnight, America/New_York, half-open [from, to). */
export const TEXT1_WINDOW: [number, number] = [11 * 60, 19 * 60];
export const TEXT2_WINDOW: [number, number] = [18 * 60, 20 * 60 + 30];
export const SMS_MAX_LEN = 160;
/** The page every text points at: APP_ORIGIN() + /app (same entry the reminder mails' continue link lands on, /app/). */
export const TEXT_LINK = 'www.primebarber.org/app';

export type TextStep = 1 | 2;
export type TextStopReason = string;
export interface TextRow {
  user_id: string; email: string | null; signup_at: string;
  step1_sent_at: string | null; text1_sent_at: string | null; text2_sent_at: string | null;
  text_claimed_at: string | null; text_stop_reason: string | null;
  stopped_at: string | null; stop_reason: string | null;
}
export interface SendResult { status: number; body: any }
export interface SignupTextPayload { to: string; body: string; kind: 'pb_signup_1' | 'pb_signup_2'; userId: string; shopName?: string; noReplySince?: string }

export interface SignupTextDeps {
  /** Rows (live mode) with signup_at >= sinceIso that still need text 1 (newest first) or text 2 (oldest first), each list capped at `limit`, with no stop reason and no fresh claim, so old rows cannot starve new ones. Throws {status:400|404} when the columns are missing. */
  pending(sinceIso: string, limit: number): Promise<TextRow[]>;
  /** Atomic: the freshly claimed row for the one caller that got the claim, else null. Only while textN_sent_at and text_stop_reason are null. */
  claim(userId: string, step: TextStep, nowIso: string, staleBeforeIso: string): Promise<TextRow | null>;
  release(userId: string, claimedAtIso: string): Promise<void>;
  markSent(userId: string, step: TextStep, nowIso: string): Promise<void>;
  /** Sets text_stop_reason (only while textN_sent_at is still null) and clears the claim. */
  stop(userId: string, step: TextStep, reason: TextStopReason, nowIso: string): Promise<void>;
  /** The same lookup the sign-up sheet uses (shop name + best phone). null = the account is gone. */
  details(userId: string): Promise<SheetDetails | null>;
  /** Texts-only phone: numbers the barber typed themselves (contact phone, auth phone, metadata, stamped site phone, and the draft phone only for a draft not imported from a booking page / Google / website). '' when none. */
  typedPhone(userId: string): Promise<string>;
  draftInfo(userId: string): Promise<DraftInfo | null>;
  isEntitled(userId: string): Promise<boolean>;
  stripePaid(email: string, userId: string): Promise<boolean>;
  appStoreState(userId: string): Promise<AppStoreState>;
  hasIosPurchase(userId: string): Promise<boolean>;
  hasLegacySite(userId: string): Promise<boolean>;
  isFree(userId: string): Promise<boolean>;
  isPublished(userId: string): Promise<boolean>;
  hasWebSignal(userId: string): Promise<boolean>;
  /** The service's HTTP status + parsed JSON body (null when unreadable); throws on a network error or timeout. */
  send(url: string, secret: string, payload: SignupTextPayload): Promise<SendResult>;
  now(): number;
  sleep(ms: number): Promise<void>;
}

export interface SignupTextSummary {
  sent: number; stopped: number; skipped: number; failed: number;
  skippedReason?: 'off' | 'bad_url' | 'no_secret' | 'no_since' | 'not_live' | 'no_columns';
  aborted?: 'config' | 'failures';
}

// ---------- pure helpers ----------

/** GSM 03.38 basic set (no extension table: ^ { } \ [ ] ~ | and the euro sign cost two characters, so they are not allowed). */
const GSM7 = new Set(("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà").split(''));
export const isGsm7 = (s: string): boolean => [...s].every((c) => GSM7.has(c));

/** Collapse whitespace, curly quotes to straight, drop accents, then keep only plain GSM-7 characters. */
export function sanitizeShopName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const s = raw
    .replace(/[‘’ʼ`´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .,'&\-!?:;()/+@#%*"]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return s;
}

/** The message for this text. `shop` is the raw shop name; an unusable or too long one falls back to the generic copy. */
export function buildText(step: TextStep, shop: string | null | undefined, noDraft: boolean): { body: string; shopName: string | null } {
  const name = noDraft ? '' : sanitizeShopName(shop ?? '');
  const t1 = (s: string) => `Hey, it's Ibrahim from Prime Barber. Saw you started your ${s} site, it's saved. Finish it here: ${TEXT_LINK}`;
  const t2 = (s: string) => `Hey, Ibrahim from Prime Barber again. Your ${s} site is still saved and ready to go live. Finish it here: ${TEXT_LINK}`;
  if (noDraft) {
    return { shopName: null, body: step === 1
      ? `Hey, it's Ibrahim from Prime Barber. Saw you signed up. Your website takes about a minute to set up: ${TEXT_LINK}`
      : `Hey, Ibrahim from Prime Barber again. Your website is still waiting and takes about a minute: ${TEXT_LINK}` };
  }
  const f = step === 1 ? t1 : t2;
  if (name) {
    const filled = f(name);
    if (filled.length <= SMS_MAX_LEN && isGsm7(filled)) return { body: filled, shopName: name };
  }
  return { body: step === 1
    ? `Hey, it's Ibrahim from Prime Barber. Saw you started your website, it's saved. Finish it here: ${TEXT_LINK}`
    : `Hey, Ibrahim from Prime Barber again. Your website is still saved and ready to go live. Finish it here: ${TEXT_LINK}`, shopName: null };
}

/** +1XXXXXXXXXX only: a US/Canada number in E.164 with a valid NANP area code. */
export function usE164(raw: unknown): string | null {
  const n = normalizePhoneE164(raw);
  if (!n.ok) return null;
  return /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(n.e164) ? n.e164 : null;
}

/** Minutes after midnight in America/New_York (handles EST / EDT). */
export function easternMinutes(ms: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return (get('hour') % 24) * 60 + get('minute');
}
export const inWindow = (ms: number, w: [number, number]) => { const m = easternMinutes(ms); return m >= w[0] && m < w[1]; };

/** Email-row stop reasons that do NOT stop texts (the mail sweep simply finished its own schedule). */
const MAIL_STOP_OK = new Set(['done', 'expired']);

// ---------- sweep ----------
export async function sweepSignupTexts(
  deps: SignupTextDeps,
  opts: { env?: Record<string, string | undefined>; deadlineMs?: number; maxSends?: number; mode?: Mode } = {},
): Promise<SignupTextSummary> {
  const env = opts.env ?? process.env;
  const out: SignupTextSummary = { sent: 0, stopped: 0, skipped: 0, failed: 0 };
  const skip = (r: NonNullable<SignupTextSummary['skippedReason']>) => ({ ...out, skippedReason: r });
  if ((opts.mode ?? 'live') !== 'live') return skip('not_live');
  const url = (env.PRIMEBARBER_SMS_URL ?? '').trim();
  if (!url) return skip('off');
  if (!/^https:\/\//i.test(url)) { console.error('[web-app texts] PRIMEBARBER_SMS_URL is not https'); return skip('bad_url'); }
  const secret = (env.PRIMEBARBER_SMS_SECRET ?? '').trim();
  if (!secret) { console.error('[web-app texts] PRIMEBARBER_SMS_SECRET missing'); return skip('no_secret'); }
  const since = Date.parse(env.SIGNUP_TEXTS_SINCE ?? '');
  if (!Number.isFinite(since)) return skip('no_since');

  const start = deps.now();
  const deadline = opts.deadlineMs ?? 60_000; // the loop starts a person only while one more 28 s request still fits
  const maxSends = opts.maxSends ?? TEXT_MAX_PER_RUN;
  const iso = (ms: number) => new Date(ms).toISOString();
  let rows: TextRow[];
  try { rows = await deps.pending(iso(Math.max(since, deps.now() - 6 * 24 * HOUR)), 100); }
  catch (e: any) {
    if (e?.status === 400 || e?.status === 404) { console.error('[web-app texts] columns missing (migration 044 not applied)'); return skip('no_columns'); }
    throw e;
  }
  let streak = 0;
  let lastSendAt = 0;
  for (const row of rows) {
    if (out.sent >= maxSends || deps.now() - start + TEXT_REQUEST_ROOM_MS > deadline || out.aborted) break;
    if (streak >= TEXT_MAX_CONSECUTIVE_FAILS) { out.aborted = 'failures'; break; }
    const uid = row.user_id;
    let claimedAt: string | null = null;
    const visit = async (r: TextRow) => {
      const now = deps.now();
      const step: TextStep = r.text1_sent_at ? 2 : 1;
      if (r.text2_sent_at || r.text_stop_reason) { out.skipped++; return; }
      if (isInternalTestEmail(r.email)) { out.skipped++; return; }
      const stopNow = async (reason: string) => { await deps.stop(uid, step, reason, iso(deps.now())); out.stopped++; claimedAt = null; };
      if (r.stop_reason && !MAIL_STOP_OK.has(r.stop_reason)) return stopNow(r.stop_reason);
      const signupAt = Date.parse(r.signup_at);
      if (!Number.isFinite(signupAt) || signupAt < since) { out.skipped++; return; }
      if (step === 1) {
        if (now - signupAt > TEXT1_MAX_SIGNUP_AGE_MS) return stopNow('late');
        const mailAt = r.step1_sent_at ? Date.parse(r.step1_sent_at) : NaN;
        if (!Number.isFinite(mailAt) || now - mailAt < TEXT1_AFTER_EMAIL_MS) { out.skipped++; return; }
        if (!inWindow(now, TEXT1_WINDOW)) { out.skipped++; return; }
      } else {
        const t1 = Date.parse(r.text1_sent_at as string);
        if (!Number.isFinite(t1)) { out.skipped++; return; }
        if (now - t1 > TEXT2_MAX_AFTER_TEXT1_MS) return stopNow('late');
        if (now - t1 < TEXT2_MIN_AFTER_TEXT1_MS || !inWindow(now, TEXT2_WINDOW)) { out.skipped++; return; }
      }
      if (out.sent > 0 && now - lastSendAt < TEXT_PACE_MS) await deps.sleep(TEXT_PACE_MS - (now - lastSendAt));

      // Claim first: two overlapping sweeps can never both send this text.
      const at = iso(deps.now());
      const got = await deps.claim(uid, step, at, iso(deps.now() - TEXT_STALE_CLAIM_MS));
      if (!got) { out.skipped++; return; }
      claimedAt = at;
      const back = async () => { await deps.release(uid, at); claimedAt = null; out.skipped++; };
      // The pre-claim list may be stale: redo the "already done" checks on the row the claim returned.
      if (got.text_stop_reason || (step === 1 ? got.text1_sent_at : got.text2_sent_at) || (step === 2 && !got.text1_sent_at)) return back();
      if (got.stop_reason && !MAIL_STOP_OK.has(got.stop_reason)) return stopNow(got.stop_reason);

      // Everything is checked again now, after the claim and before the send. A thrown error lands in the caller's catch:
      // the claim is released and nothing is sent.
      const d = await deps.details(uid);
      if (!d) return stopNow('deleted');
      const email = (d.email ?? r.email ?? '').trim();
      if (isInternalTestEmail(email) || isInternalTestEmail(r.email)) return stopNow('internal');
      const draft = await deps.draftInfo(uid);
      if (!draft && !(await deps.hasWebSignal(uid))) return stopNow('not_web');
      if (await deps.isFree(uid)) return stopNow('free');
      if (draft?.deployedUrl || (await deps.isPublished(uid))) return stopNow('live');
      if ((await deps.appStoreState(uid)) || (await deps.hasIosPurchase(uid)) || (await deps.hasLegacySite(uid))) return stopNow('not_web');
      if (await deps.isEntitled(uid)) return stopNow('paid');
      if (email && (await deps.stripePaid(email, uid))) return stopNow('paid'); // last check, immediately before the send
      const phone = await deps.typedPhone(uid);
      const raw = normalizePhoneE164(phone);
      if (!raw.ok) return back(); // no phone (yet): looked at again next run, until the 'late' cut-off
      const to = usE164(phone);
      if (!to) return stopNow('non_us');

      const { body, shopName } = buildText(step, draft?.shopName || d.companyName, !draft);
      const payload: SignupTextPayload = {
        to, body, kind: step === 1 ? 'pb_signup_1' : 'pb_signup_2', userId: uid,
        ...(shopName ? { shopName } : {}),
        ...(step === 2 ? { noReplySince: got.text1_sent_at as string } : {}),
      };
      let res: SendResult;
      try { res = await deps.send(url, secret, payload); }
      catch (e: any) { await deps.release(uid, at).catch(() => {}); claimedAt = null; out.failed++; streak++; console.error('[web-app texts] send failed', uid, step, e?.name ?? 'error'); return; }
      lastSendAt = deps.now();
      const status = res.status;
      if (status === 400) { // bad input for THIS person: never retried, the run goes on
        streak = 0;
        return stopNow(res.body?.error === 'invalid_to' ? 'invalid_number' : 'bad_request');
      }
      if (status === 401 || status === 503) {
        await deps.release(uid, at).catch(() => {}); claimedAt = null; out.failed++; out.aborted = 'config';
        console.error('[web-app texts] service refused the request (config)', status);
        return;
      }
      if (status === 200 && res.body?.status === 'sent') {
        streak = 0; out.sent++; claimedAt = null; // the text is out: a failure to record it must NOT release the claim (the service also dedupes)
        await deps.markSent(uid, step, iso(deps.now()));
        console.info('[web-app texts] sent', { userId: uid, text: step });
        return;
      }
      if (status === 200 && res.body?.status === 'skipped') {
        const reason = res.body?.reason;
        if (reason === 'duplicate') {
          // `prior` = the status of the earlier reservation. Only "sent" / "unknown" (or a service that sends none) means a text went out.
          const prior = res.body?.prior;
          if (prior === undefined || prior === null || prior === 'sent' || prior === 'unknown') { streak = 0; claimedAt = null; await deps.markSent(uid, step, iso(deps.now())); out.skipped++; console.info('[web-app texts] duplicate', { userId: uid, text: step }); return; }
          const why = prior === 'skipped_replied' ? 'replied' : prior === 'skipped_opted_out' ? 'opted_out' : prior === 'skipped_invalid' ? 'invalid_number' : prior === 'failed' ? 'send_failed' : null;
          if (why) { streak = 0; return stopNow(why); }
        }
        if (reason === 'replied' || reason === 'opted_out' || reason === 'invalid_number') { streak = 0; return stopNow(reason); }
      }
      // 429, 5xx, an unknown 4xx or an unreadable answer: nothing is recorded, retried next run.
      await deps.release(uid, at).catch(() => {}); claimedAt = null; out.failed++; streak++;
      console.error('[web-app texts] service answered', status, uid, step);
    };
    try {
      await visit(row);
    } catch (e: any) {
      out.failed++; streak++;
      console.error('[web-app texts] failed', uid, e?.status ?? e?.name ?? 'error');
      if (claimedAt) await deps.release(uid, claimedAt).catch(() => {});
    }

  }
  return out;
}

// ---------- live deps ----------
export function liveSignupTextDeps(mode: Mode, rest: typeof sbRest = sbRest, fetchImpl: typeof fetch = fetch): SignupTextDeps {
  const nudge: SignupNudgeDeps = liveSignupNudgeDeps(mode, rest);
  const sheet = liveSignupSheetDeps(mode, rest, fetchImpl);
  const row = (uid: string) => `${T}?user_id=eq.${enc(uid)}&environment=eq.${mode}`;
  const COLS = 'user_id,email,signup_at,step1_sent_at,text1_sent_at,text2_sent_at,text_claimed_at,text_stop_reason,stopped_at,stop_reason';
  return {
    async pending(sinceIso, limit) {
      const stale = new Date(Date.now() - TEXT_STALE_CLAIM_MS).toISOString();
      const base = `${T}?environment=eq.${mode}&signup_at=gte.${enc(sinceIso)}&text2_sent_at=is.null&text_stop_reason=is.null&stopped_at=is.null&and=(or(email.is.null,email.not.ilike.ibrahim3709%2B*),or(text_claimed_at.is.null,text_claimed_at.lt.${enc(stale)}))&select=${COLS}`;
      // Mail rows stopped by a reason other than done / expired never reach here; done / expired ones are still wanted for text 2, so
      // the stopped_at filter is dropped for the text-2 list.
      const base2 = base.replace('&stopped_at=is.null', '');
      const [one, two] = await Promise.all([
        rest(`${base}&text1_sent_at=is.null&step1_sent_at=not.is.null&order=signup_at.desc&limit=${limit}`),
        rest(`${base2}&text1_sent_at=not.is.null&order=text1_sent_at.asc&limit=${limit}`),
      ]);
      return [...(two ?? []), ...(one ?? [])];
    },
    async claim(uid, step, nowIso, staleBeforeIso) {
      const got = await rest(`${row(uid)}&text${step}_sent_at=is.null&text_stop_reason=is.null&or=(text_claimed_at.is.null,text_claimed_at.lt.${enc(staleBeforeIso)})&select=${COLS}`, { method: 'PATCH', prefer: 'return=representation', body: { text_claimed_at: nowIso } });
      return Array.isArray(got) && got.length > 0 ? (got[0] as TextRow) : null;
    },
    async release(uid, claimedAtIso) { await rest(`${row(uid)}&text_claimed_at=eq.${enc(claimedAtIso)}`, { method: 'PATCH', prefer: 'return=minimal', body: { text_claimed_at: null } }); },
    async markSent(uid, step, nowIso) { await rest(row(uid), { method: 'PATCH', prefer: 'return=minimal', body: { [`text${step}_sent_at`]: nowIso, text_claimed_at: null } }); },
    async stop(uid, step, reason, nowIso) {
      void nowIso;
      await rest(`${row(uid)}&text${step}_sent_at=is.null&text_stop_reason=is.null`, { method: 'PATCH', prefer: 'return=minimal', body: { text_stop_reason: reason, text_claimed_at: null } });
    },
    details: (uid) => sheet.details(uid),
    async typedPhone(uid) {
      const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) throw new Error('supabase not configured');
      const r = await fetchImpl(`${url}/auth/v1/admin/users/${enc(uid)}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw Object.assign(new Error(`admin lookup ${r.status}`), { status: r.status });
      const u: any = await r.json().catch(() => null);
      if (!u || typeof u !== 'object') throw new Error('admin lookup unreadable');
      const meta = u.user_metadata ?? {};
      const [contact, sites, draft] = await Promise.all([
        rest(`customer_contacts?user_id=eq.${enc(uid)}&select=phone_e164&limit=1`),
        rest(`web_app_sites?user_id=eq.${enc(uid)}&environment=eq.${mode}&removed_at=is.null&select=contact_phone&order=created_at.desc&limit=5`),
        rest(`web_app_drafts?user_id=eq.${enc(uid)}&environment=eq.${mode}&select=phone:site_data->>phone,imported:site_data->>importedFrom&limit=1`),
      ]);
      const d: any = Array.isArray(draft) ? draft[0] : null;
      // contact_phone is stamped only from the barber's own contact-phone form. The draft phone counts only when the draft was NOT
      // imported (site_data.importedFrom 'booking' | 'gbp' | 'website' marks an import; absent = typed on the form).
      const draftPhone = d && !d.imported ? d.phone : null;
      return bestPhone([Array.isArray(contact) ? contact[0]?.phone_e164 : null, u.phone, meta.phone, meta.phone_number, (Array.isArray(sites) ? sites : []).find((x: any) => x?.contact_phone)?.contact_phone, draftPhone]);
    },
    draftInfo: (uid) => nudge.draftInfo(uid),
    isEntitled: (uid) => nudge.isEntitled(uid),
    stripePaid: (email, uid) => nudge.stripePaid(email, uid),
    appStoreState: (uid) => nudge.appStoreState(uid),
    hasIosPurchase: (uid) => nudge.hasIosPurchase(uid),
    hasLegacySite: (uid) => nudge.hasLegacySite(uid),
    isFree: (uid) => nudge.isFree(uid),
    isPublished: (uid) => nudge.isPublished(uid),
    hasWebSignal: (uid) => nudge.hasWebSignal(uid),
    async send(url, secret, payload) {
      const r = await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-primebarber-secret': secret }, body: JSON.stringify(payload), signal: AbortSignal.timeout(TEXT_TIMEOUT_MS) });
      const body = await r.json().catch(() => null);
      return { status: r.status, body };
    },
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}
