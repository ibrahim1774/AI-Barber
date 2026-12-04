// ios_domains (migration 012): one row per custom-domain subscription, the app's (Apple
// originalTransactionId) or the website's (`stripe:<subscription id>`). The row IS the state
// machine (lib/ios/domainFlow.ts); every state change is a conditional UPDATE on the current
// state, so two runners can never both move it. Service role only.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { IosEnv } from './appleVerify.js';

export const DOMAIN_STATES = [
  'reserved', 'buying', 'ordered', 'bought', 'attached', 'live', 'detaching', 'unlinking', 'detached', 'failed', 'transferred',
  // migration 030: a Stripe-paid domain Ibrahim buys and attaches by hand (machine-inert)
  'awaiting_setup', 'manual_live',
] as const;
export type DomainState = (typeof DOMAIN_STATES)[number];
export type DomainSource = 'apple' | 'stripe';

/** States in which a site's domain slot is taken (one per site; partial unique index in 012). */
export const SITE_HOLDING_STATES: readonly DomainState[] = ['reserved', 'buying', 'ordered', 'bought', 'attached', 'live', 'detaching', 'unlinking', 'awaiting_setup', 'manual_live'];
/** States the sweep resumes (a step is still due). */
export const RESUMABLE_STATES: readonly DomainState[] = ['reserved', 'buying', 'ordered', 'bought', 'attached', 'detaching', 'unlinking'];
/** The registration may be ours (until it runs out): auto-renew is managed for these. */
export const OWNED_STATES: readonly DomainState[] = ['bought', 'attached', 'live', 'detaching', 'unlinking', 'detached'];
/** Attached to the site and paid for: a subscription that ended moves these to detaching. */
export const ATTACHED_STATES: readonly DomainState[] = ['bought', 'attached', 'live'];
/**
 * Marker (in the free-text failure_reason, which no detached row uses and nothing else rewrites)
 * for a row detached because the OWNER removed the site or deleted the account. The domain sweep
 * never re-attaches it; only an explicit claim (the owner, paying and signed in) does.
 */
export const OWNER_REMOVED = 'owner-removed';

/**
 * DOMAIN_KEEP_ON_OFFLINE=1 (exactly '1', default off): a website domain that was connected when its owner took the site offline
 * stays the owner's: it is reported 'disconnected' (not 'expired'), its renewal can be turned off, the plan end acts on it, and the
 * owner's next web publish puts it back at no charge. Off: every path behaves exactly as before.
 */
export const domainKeepOnOfflineOn = (): boolean => process.env.DOMAIN_KEEP_ON_OFFLINE === '1';
/**
 * Marker (failure_reason, written only with DOMAIN_KEEP_ON_OFFLINE=1 by liftOwnerRemoved): the owner published the site again after a
 * take offline, so this kept website domain is being put back. A lapse-detached row never carries it (its failure_reason is null).
 */
export const OWNER_REPUBLISHED = 'owner-republished';

type KeptFields = Pick<DomainRow, 'source' | 'state' | 'refunded_at' | 'failure_reason' | 'vercel_bought_at' | 'linked_at'>;
/**
 * A website (Stripe) domain that was CONNECTED when its owner took the site offline and is kept: detached, owner-removed (or lifted
 * by a publish since), not refunded, and either bought by the domain machine (vercel_bought_at) or set up by hand and marked live
 * (linked_at). An order still waiting to be set up (neither) is not kept: it is refunded. Only meaningful with DOMAIN_KEEP_ON_OFFLINE=1.
 */
export function isKeptStripeRow(r: KeptFields): boolean {
  return r.source === 'stripe' && r.state === 'detached' && !r.refunded_at
    && (r.failure_reason === OWNER_REMOVED || r.failure_reason === OWNER_REPUBLISHED)
    && (!!r.vercel_bought_at || !!r.linked_at);
}
/**
 * A website domain the domain machine never bought (the web app's hand-set-up orders: awaiting_setup / manual_live, then detached by an
 * owner removal). Its registration is managed by hand, possibly at another registrar: with DOMAIN_KEEP_ON_OFFLINE=1 the machine never
 * writes Vercel auto-renew for it and never judges it by the Vercel registration.
 */
export const handSetUp = (r: Pick<DomainRow, 'source' | 'vercel_bought_at'>): boolean => r.source === 'stripe' && !r.vercel_bought_at;
/** alerts_sent markers of the reconnect of a hand-set-up domain (lib/webApp/domainManual.ts): cleared when a removal re-marks the row. */
export const RECONNECT_SEEN = 'seen:reconnect';
export const RECONNECT_TRY = 'reconnect-try';
export const RECONNECT_STUCK = 'reconnect-stuck';
/**
 * Set (under the row's lease) right before a reconnect attempt adds the name to the Vercel project; cleared once the name is off the
 * project again, or when the reconnect finishes (manual_live). While it is set the name may be on the project although the row is detached.
 */
export const RECONNECT_ON_PROJECT = 'reconnect-on-project';
export const RECONNECT_MARKERS: readonly string[] = [RECONNECT_SEEN, RECONNECT_TRY, RECONNECT_STUCK, RECONNECT_ON_PROJECT];
/**
 * alerts_sent marker of the support alert "the site has another domain" (the reconnect found another row holding the site: a second domain
 * sold while this one was not paid). Not one of RECONNECT_MARKERS: a new take offline does not clear it, so support is told once per row.
 */
export const RECONNECT_CONFLICT = 'reconnect-conflict';
/**
 * alerts_sent marker (DOMAIN_KEEP_ON_OFFLINE=1): the subscription of a KEPT hand-set-up website domain has really ended (cancelled; not a
 * card still being retried, and not 'unpaid', which may still be paid). Stamped by the domain sweep's refresh pass before it may retire
 * the row; the web pass then sends the orders inbox the kept "Domain period ended" mail once (do not renew the registration), whether the
 * row is still detached or already failed. Cleared with ENDED_MAIL_SENT when the subscription reads paid again (an earlier read taken
 * for an end), so a later end is told again.
 */
export const KEPT_ENDED = 'kept-ended';
/** alerts_sent marker of the orders inbox's "Domain period ended" mail (lib/webApp/domainManual.ts, event 'ended'). */
export const ENDED_MAIL_SENT = 'ended';
/**
 * alerts_sent marker prefix (DOMAIN_KEEP_ON_OFFLINE=1): support was told that a KEPT hand-set-up domain is still 'unpaid' 45 days after its
 * paid period ended while the Vercel team does not hold the name, so the server keeps it for good (lib/ios/domainFlow.ts, settleGone). The
 * key is `kept-unpaid:<paid_until>`: once per paid period, so a later period that goes unpaid is told again.
 */
export const KEPT_UNPAID_ALERT = 'kept-unpaid';
/**
 * alerts_sent marker (DOMAIN_KEEP_ON_OFFLINE=1): a KEPT hand-set-up domain was let go (failed, registration-expired) while its subscription
 * was 'unpaid', because its name's registration on the Vercel team had been expired for over 45 days (lib/ios/domainFlow.ts, settleGone).
 * The open invoice can still be paid after that: the domain sweep's money pass then tells support once per paid period (alerts_sent
 * `kept-released-paid:<paid_until>`), since the subscription is active again with no domain and nothing puts the name back.
 */
export const KEPT_UNPAID_RELEASED = 'kept-unpaid-released';
export const KEPT_RELEASED_PAID_ALERT = 'kept-released-paid';
/** The row's own record says the period is paid: not refunded, not revoked, paid_until in the future (display and cheap filters only). */
export function rowStillPaid(r: Pick<DomainRow, 'refunded_at' | 'revoked_at' | 'paid_until'>, now: number): boolean {
  return !r.refunded_at && !r.revoked_at && Date.parse(r.paid_until || '') > now;
}

export interface DomainRow {
  /** Apple originalTransactionId, or `stripe:<subscription id>` for a website purchase. */
  original_transaction_id: string;
  source: DomainSource;
  environment: IosEnv;
  /** Bound at the first claim and never changed: one domain subscription, one site. */
  site_slug: string;
  domain: string;
  state: DomainState;
  /** Sandbox / Stripe test mode: the whole lifecycle is simulated, Vercel is never called. */
  simulated: boolean;
  failure_reason: string | null;
  last_error: string | null;
  order_id: string | null;
  expected_price: number | null;
  buy_started_at: string | null;
  vercel_bought_at: string | null;
  /** Last expiry READ from Vercel (display only: decisions always read Vercel live). */
  registration_expires_at: string | null;
  /** Desired Vercel auto-renew: the payer's CURRENT renewal status (Apple / Stripe), never a stale event. */
  auto_renew: boolean;
  /** False when auto_renew changed and Vercel may not have it yet (a hint; the sweep also re-checks). */
  auto_renew_synced: boolean;
  /** End of the period paid for; never moves backwards. */
  paid_until: string | null;
  revoked_at: string | null;
  last_notification: string | null;
  /** When the payer (Apple / Stripe) was last asked; rotation for the sweep. */
  payer_checked_at: string | null;
  linked_at: string | null;
  /** Re-published once Vercel reported the domain verified and DNS correct. */
  dns_ready_at: string | null;
  detached_at: string | null;
  transferred_at: string | null;
  transferred_by: string | null;
  /** Website: a paid subscription refused before anything was bought was cancelled and refunded. */
  refunded_at: string | null;
  /** Support emails already sent for this row: { eventKey: ISO time } (each sent once). */
  alerts_sent: Record<string, string> | null;
  lease_until: string | null;
  created_at: string;
  updated_at: string;
}

export type NewDomainRow = Pick<DomainRow, 'original_transaction_id' | 'source' | 'environment' | 'site_slug' | 'domain' | 'simulated' | 'auto_renew'> &
  Partial<Pick<DomainRow, 'paid_until' | 'alerts_sent'>>;

export interface DomainsRepo {
  get(otid: string): Promise<DomainRow | null>;
  /** The row holding this site's slot (SITE_HOLDING_STATES), if any. */
  holdingSite(slug: string): Promise<DomainRow | null>;
  /** Every non-failed, non-transferred row of this site (any state), for owner removal. */
  forSite(slug: string): Promise<DomainRow[]>;
  /** The real (non-simulated), non-failed row holding this domain name, if any. */
  byDomain(domain: string): Promise<DomainRow | null>;
  /** Insert a reserved row. 'conflict' when the otid, the domain or the site slot is already taken. */
  insertReserved(row: NewDomainRow): Promise<'ok' | 'conflict'>;
  /** Insert a paid row parked for manual setup (state awaiting_setup, never bought by the machine). Same conflicts as insertReserved. */
  insertAwaitingSetup(row: NewDomainRow): Promise<'ok' | 'conflict'>;
  /**
   * Record a PAID slot that was refused before anything was bought (website: the name was taken
   * between checkout and payment, or the site already has a domain), so it is visible to the
   * admin and support. Failed rows are outside both partial unique indexes. 'conflict' when the
   * otid already has a row.
   */
  insertFailed(row: NewDomainRow, reason: string): Promise<'ok' | 'conflict'>;
  /**
   * UPDATE … WHERE otid AND state IN `from` (any state when null) [AND auto_renew = where.auto_renew].
   * Returns the new row, or null when the row did not match. A 23505 throws DomainConflict.
   */
  update(otid: string, from: readonly DomainState[] | null, patch: Partial<DomainRow>, where?: { auto_renew?: boolean }): Promise<DomainRow | null>;
  /**
   * Set one alerts_sent marker WITHOUT losing another writer's keys (optimistic: re-read, merge, write only if
   * updated_at is unchanged, retry). Keeps an existing value. True when the marker is stored. Optional: callers fall back to read-merge-write.
   */
  mergeAlert?(otid: string, key: string, value: string): Promise<boolean>;
  /** paid_until = max(paid_until, at), in SQL. */
  extendPaidUntil(otid: string, at: number): Promise<void>;
  /** Take the row's lease until now + ms when it is free. Returns the lease token (its lease_until), or null. */
  acquireLease(otid: string, now: number, ms: number): Promise<string | null>;
  /** Release only the lease this token took (a runner whose lease expired never clears another's). */
  releaseLease(otid: string, token: string): Promise<void>;
  /** RESUMABLE_STATES, lease free, least recently updated first. */
  resumable(limit: number, now: number): Promise<DomainRow[]>;
  /** ATTACHED rows whose paid period may have ended: revoked, or paid_until ≤ cutoff. Oldest-checked first. */
  lapseCandidates(limit: number, cutoff: number): Promise<DomainRow[]>;
  /** Detached rows paid again (paid_until > now, not revoked): re-attach candidates. */
  reattachCandidates(limit: number, now: number): Promise<DomainRow[]>;
  /**
   * The owner republished a removed site: lift the owner-removed mark on this slug's detached rows
   * (state 'detached' AND failure_reason 'owner-removed' only), so the sweep may re-attach them.
   */
  clearOwnerRemoved(slug: string): Promise<void>;
  /**
   * DOMAIN_KEEP_ON_OFFLINE=1 only (the web publish): the owner published a site again after a take offline. Marks this slug's KEPT
   * website rows (isKeptStripeRow with the owner-removed mark: bought by the machine, or set up by hand and marked live) OWNER_REPUBLISHED,
   * so the domain is put back. Never a refunded row, never an order that was still waiting to be set up (it is refunded), never an App
   * Store row (the app's publish lifts those, clearOwnerRemoved).
   */
  liftOwnerRemoved?(slug: string): Promise<void>;
  /** OWNED rows whose payer was last asked before `before` (or never). Oldest first. */
  payerStale(limit: number, before: number): Promise<DomainRow[]>;
  /** auto_renew_synced = false and OWNED. */
  autoRenewUnsynced(limit: number): Promise<DomainRow[]>;
  /** Live, real rows not yet re-published after DNS became correct. */
  awaitingDns(limit: number): Promise<DomainRow[]>;
  /** Every row (admin; small table). */
  all(): Promise<DomainRow[]>;
}

export class DomainConflict extends Error {
  constructor() {
    super('domain-conflict');
    this.name = 'DomainConflict';
  }
}

const TABLE = 'ios_domains';
const iso = (ms: number) => new Date(ms).toISOString();

function fail(op: string, error: { message?: string } | null): never {
  throw new Error(`ios_domains ${op} failed: ${error?.message ?? 'unknown'}`);
}

const num = (r: any): DomainRow => (r && r.expected_price != null ? { ...r, expected_price: Number(r.expected_price) } : r);
const rows = (data: unknown) => ((data as DomainRow[]) ?? []).map(num);

export function supabaseDomains(client?: SupabaseClient): DomainsRepo {
  let sb = client;
  const db = () => (sb ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }));

  return {
    async get(otid) {
      const { data, error } = await db().from(TABLE).select('*').eq('original_transaction_id', otid).maybeSingle();
      if (error) fail('get', error);
      return data ? num(data) : null;
    },

    async holdingSite(slug) {
      const { data, error } = await db().from(TABLE).select('*').eq('site_slug', slug).in('state', SITE_HOLDING_STATES as string[]).limit(1);
      if (error) fail('holdingSite', error);
      return Array.isArray(data) && data[0] ? num(data[0]) : null;
    },

    async forSite(slug) {
      const { data, error } = await db().from(TABLE).select('*').eq('site_slug', slug).not('state', 'in', '(failed,transferred)');
      if (error) fail('forSite', error);
      return rows(data);
    },

    async byDomain(domain) {
      const { data, error } = await db().from(TABLE).select('*').eq('domain', domain).neq('state', 'failed').eq('simulated', false).limit(1);
      if (error) fail('byDomain', error);
      return Array.isArray(data) && data[0] ? num(data[0]) : null;
    },

    async insertReserved(row) {
      const { error } = await db().from(TABLE).insert({ ...row, state: 'reserved' });
      if (error) {
        if ((error as { code?: string }).code === '23505') return 'conflict';
        fail('insertReserved', error);
      }
      return 'ok';
    },

    async insertAwaitingSetup(row) {
      const { error } = await db().from(TABLE).insert({ ...row, state: 'awaiting_setup' });
      if (error) {
        if ((error as { code?: string }).code === '23505') return 'conflict';
        fail('insertAwaitingSetup', error);
      }
      return 'ok';
    },

    async insertFailed(row, reason) {
      const { error } = await db().from(TABLE).insert({ ...row, state: 'failed', failure_reason: reason, auto_renew: false });
      if (error) {
        if ((error as { code?: string }).code === '23505') return 'conflict';
        fail('insertFailed', error);
      }
      return 'ok';
    },

    async update(otid, from, patch, where) {
      let q = db().from(TABLE).update({ ...patch, updated_at: new Date().toISOString() }).eq('original_transaction_id', otid);
      if (from) q = q.in('state', from as string[]);
      if (where?.auto_renew !== undefined) q = q.eq('auto_renew', where.auto_renew);
      const { data, error } = await q.select();
      if (error) {
        if ((error as { code?: string }).code === '23505') throw new DomainConflict();
        fail('update', error);
      }
      return Array.isArray(data) && data[0] ? num(data[0]) : null;
    },

    async mergeAlert(otid, key, value) {
      for (let i = 0; i < 5; i++) {
        const { data: cur, error } = await db().from(TABLE).select('alerts_sent,updated_at').eq('original_transaction_id', otid).maybeSingle();
        if (error) fail('mergeAlert', error);
        if (!cur) return false;
        const sent = (cur.alerts_sent ?? {}) as Record<string, string>;
        if (sent[key]) return true;
        const stamp = new Date().toISOString();
        let q = db().from(TABLE).update({ alerts_sent: { ...sent, [key]: value }, updated_at: stamp }).eq('original_transaction_id', otid);
        q = cur.updated_at ? q.eq('updated_at', cur.updated_at) : q.is('updated_at', null);
        const { data, error: e2 } = await q.select('original_transaction_id');
        if (e2) fail('mergeAlert', e2);
        if (Array.isArray(data) && data.length > 0) return true;
      }
      return false;
    },

    async extendPaidUntil(otid, at) {
      const t = iso(at);
      const { error } = await db().from(TABLE).update({ paid_until: t, updated_at: new Date().toISOString() })
        .eq('original_transaction_id', otid).or(`paid_until.is.null,paid_until.lt."${t}"`);
      if (error) fail('extendPaidUntil', error);
    },

    async acquireLease(otid, now, ms) {
      const token = iso(now + ms);
      const { data, error } = await db().from(TABLE).update({ lease_until: token })
        .eq('original_transaction_id', otid).or(`lease_until.is.null,lease_until.lt."${iso(now)}"`).select('original_transaction_id');
      if (error) fail('acquireLease', error);
      return Array.isArray(data) && data.length > 0 ? token : null;
    },

    async releaseLease(otid, token) {
      const { error } = await db().from(TABLE).update({ lease_until: null }).eq('original_transaction_id', otid).eq('lease_until', token);
      if (error) fail('releaseLease', error);
    },

    async resumable(limit, now) {
      const { data, error } = await db().from(TABLE).select('*').in('state', RESUMABLE_STATES as string[])
        .or(`lease_until.is.null,lease_until.lt."${iso(now)}"`).order('updated_at', { ascending: true }).limit(limit);
      if (error) fail('resumable', error);
      return rows(data);
    },

    async lapseCandidates(limit, cutoff) {
      const { data, error } = await db().from(TABLE).select('*').in('state', ATTACHED_STATES as string[])
        .or(`revoked_at.not.is.null,paid_until.lte."${iso(cutoff)}"`)
        .order('payer_checked_at', { ascending: true, nullsFirst: true }).limit(limit);
      if (error) fail('lapseCandidates', error);
      return rows(data);
    },

    async reattachCandidates(limit, now) {
      const { data, error } = await db().from(TABLE).select('*').eq('state', 'detached').is('revoked_at', null)
        .or(`failure_reason.is.null,failure_reason.neq.${OWNER_REMOVED}`).gt('paid_until', iso(now)).order('updated_at', { ascending: true }).limit(limit);
      if (error) fail('reattachCandidates', error);
      return rows(data);
    },

    async clearOwnerRemoved(slug) {
      const { error } = await db().from(TABLE).update({ failure_reason: null, updated_at: new Date().toISOString() })
        .eq('site_slug', slug).eq('state', 'detached').eq('failure_reason', OWNER_REMOVED);
      if (error) fail('clearOwnerRemoved', error);
    },

    async liftOwnerRemoved(slug) {
      const { error } = await db().from(TABLE).update({ failure_reason: OWNER_REPUBLISHED, updated_at: new Date().toISOString() })
        .eq('site_slug', slug).eq('state', 'detached').eq('failure_reason', OWNER_REMOVED).eq('source', 'stripe')
        .is('refunded_at', null).or('vercel_bought_at.not.is.null,linked_at.not.is.null');
      if (error) fail('liftOwnerRemoved', error);
    },

    async payerStale(limit, before) {
      const { data, error } = await db().from(TABLE).select('*').in('state', OWNED_STATES as string[])
        .or(`payer_checked_at.is.null,payer_checked_at.lt."${iso(before)}"`)
        .order('payer_checked_at', { ascending: true, nullsFirst: true }).limit(limit);
      if (error) fail('payerStale', error);
      return rows(data);
    },

    async autoRenewUnsynced(limit) {
      const { data, error } = await db().from(TABLE).select('*').eq('auto_renew_synced', false)
        .in('state', OWNED_STATES as string[]).order('updated_at', { ascending: true }).limit(limit);
      if (error) fail('autoRenewUnsynced', error);
      return rows(data);
    },

    async awaitingDns(limit) {
      const { data, error } = await db().from(TABLE).select('*').eq('state', 'live').eq('simulated', false)
        .is('dns_ready_at', null).order('updated_at', { ascending: true }).limit(limit);
      if (error) fail('awaitingDns', error);
      return rows(data);
    },

    async all() {
      const { data, error } = await db().from(TABLE).select('*').order('created_at', { ascending: true });
      if (error) fail('all', error);
      return rows(data);
    },
  };
}
