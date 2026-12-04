// POST /api/ios/signup { name, email, phone, password } (pay-then-sign-up, owner ruling Q4: NO email
// verification). The paying customer is mid-flow with a purchase in hand, so the account is created
// already confirmed through the Supabase admin API (service role, server only), then the app signs in
// with email + password. Nothing in the dashboard auth settings is touched: the project is shared with
// the web app, whose own sign-up still sends its confirmation mail.
// - H27: the account is also marked app_metadata.email_proven = false (api/ios/signup.ts, lib/emailProof.ts). With
//   EMAIL_PROOF_FOR_CLAIM=1 it cannot claim anything by email (a legacy site waiting for that checkout email, the
//   admin's set-web-owner and grant-free) until the address is proven. The Apple purchase link is by account id and
//   never reads the mark.
//
// - name / phone go to user_metadata ({ full_name, name, phone }), the same keys the web sign-up
//   writes, so api/sync-auth-phone.ts and the admin dashboard read them unchanged.
// - rate limited per IP and per email (handler); weak passwords (< 8) and bad phones rejected here.
// - an existing email answers 409 { error: 'email-exists' }; nothing else about existing accounts leaks.
// - H3 (pay-then-sign-up review): the body must carry the purchase's transactionId. It is verified
//   with Apple and must be active and not revoked (a purchase linked to another account is fine: it moves via /api/ios/transfer), and each
//   originalTransactionId can create at most MAX_SIGNUPS_PER_PURCHASE accounts. The limiters fail
//   CLOSED (503) so nobody gets an unproven confirmed account when the limit store is down.
// - responses never carry a token, id, password, key or any user_metadata.

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 72; // bcrypt truncates past 72 bytes; refuse rather than silently weaken
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

import { VerifyFailure, isActive, type VerifiedTx } from './appleVerify.js';
import type { PurchaseRow } from './purchases.js';

export const MAX_SIGNUPS_PER_PURCHASE = 3;
/** H32: email lookups before the cap, per purchase per 24 hours (SignupDeps.allowEmailLookup). Past it, today's order (no lookup). */
export const MAX_EMAIL_LOOKUPS_PER_PURCHASE = 10;
/** H32: the email lookup is capped; past it, it counts as failed (today's order). */
export const EMAIL_LOOKUP_TIMEOUT_MS = 3_000;

/**
 * H32 SIGNUP_LIMIT_CODE=1 (read as === '1', default off): the per-purchase cap (MAX_SIGNUPS_PER_PURCHASE per 24 hours) answers
 * 429 { error: 'signup-limit' }, the code every app build maps to its "Too many accounts have been created with this purchase" text, instead of
 * the IP / email limiter's 429 rate-limited ("wait a minute"). And an email that already has an account answers 409 email-exists BEFORE the cap
 * is counted (SignupDeps.emailExists), so only tries that can create an account use the cap up. Each lookup is counted against the purchase
 * first (SignupDeps.allowEmailLookup, MAX_EMAIL_LOOKUPS_PER_PURCHASE per 24 hours); once those are used up, or the counter fails, there is no
 * lookup and the order is today's (cap, then createUser). So one active purchase can learn whether an email has an account at most
 * MAX_EMAIL_LOOKUPS_PER_PURCHASE + MAX_SIGNUPS_PER_PURCHASE times a day (before: MAX_SIGNUPS_PER_PURCHASE), and past the lookups the answer does
 * not depend on the email. A failed or slow lookup (EMAIL_LOOKUP_TIMEOUT_MS) counts as unknown: the cap is counted first, as before.
 * Off: 429 rate-limited for both, no lookup and no lookup count, as before.
 */
export const signupLimitCodeOn = (env: Record<string, string | undefined> = process.env): boolean => env.SIGNUP_LIMIT_CODE === '1';

export interface SignupInput { transactionId?: unknown; name?: unknown; email?: unknown; phone?: unknown; password?: unknown }

export type SignupResult =
  | { status: 200; body: { ok: true; email: string } }
  | { status: 400; body: { error: 'bad-request'; field: 'name' | 'email' | 'phone' | 'password' } }
  | { status: 400; body: { error: 'weak-password'; minLength: number } }
  | { status: 400 | 402 | 404 | 409 | 503; body: { error: string; reason?: string } }
  | { status: 409; body: { error: 'email-exists' } }
  | { status: 429; body: { error: 'rate-limited' | 'signup-limit' } }
  | { status: 503; body: { error: 'temporarily-unavailable' } };

export interface SignupDeps {
  /** Supabase admin createUser with email_confirm:true. Resolves { exists:true } for a taken email. */
  createUser(u: { email: string; password: string; metadata: { full_name: string; name: string; phone: string } }): Promise<{ exists: boolean; userId?: string }>;
  /** Both limits must pass: the caller's IP and the email. Throws -> fail CLOSED (503). */
  allow(ip: string, emailKey: string): Promise<boolean>;
  /** Apple verification of the purchase the account is being created for. */
  verify(transactionId: string): Promise<VerifiedTx>;
  /** The stored purchase row (null when claim-start never recorded it). Throws -> 503. */
  getPurchase(originalTransactionId: string): Promise<PurchaseRow | null>;
  /** Count one account creation against this purchase; false once MAX_SIGNUPS_PER_PURCHASE is used. Throws -> fail CLOSED (503). */
  allowForPurchase(originalTransactionId: string): Promise<boolean>;
  /**
   * H32 (SIGNUP_LIMIT_CODE=1 only; never called with it off): does an account with this (lowercased) email already exist? true answers 409
   * email-exists without counting the per-purchase cap. Absent, or a throw (logged): unknown, so the cap is counted first as before.
   */
  emailExists?(email: string): Promise<boolean>;
  /**
   * H32 (SIGNUP_LIMIT_CODE=1 only, asked before each emailExists): count one email lookup against this purchase; false once
   * MAX_EMAIL_LOOKUPS_PER_PURCHASE are used in 24 hours. false or a throw (logged): no lookup, today's order. Absent: not counted.
   */
  allowEmailLookup?(originalTransactionId: string): Promise<boolean>;
  now(): number;
  /**
   * Optional, fire-and-forget: called once after a NEW account was created (never for 409). The response does not wait
   * for it and a throw or rejection here is logged and ignored. Used for the welcome email (lib/ios/emailFlows.ts).
   */
  accountCreated?(info: { userId: string; email: string; name: string; originalTransactionId: string; environment: 'Production' | 'Sandbox' }): void | Promise<void>;
}

/** Digits with an optional leading +, 7 to 15 digits (E.164 max). Spaces, dashes, dots, parentheses are stripped. */
export function normalizePhone(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 40) return null;
  const t = v.trim();
  if (/[^\d\s\-().+]/.test(t)) return null;
  const plus = t.startsWith('+');
  if (t.slice(1).includes('+')) return null;
  const digits = t.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  if (plus && digits.startsWith('0')) return null; // E.164 country codes never start with 0
  return (plus ? '+' : '') + digits;
}

export async function runSignup(input: SignupInput | null, ip: string, deps: SignupDeps): Promise<SignupResult> {
  const b = (input && typeof input === 'object' ? input : {}) as SignupInput;
  const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 100) return { status: 400, body: { error: 'bad-request', field: 'name' } };
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return { status: 400, body: { error: 'bad-request', field: 'email' } };
  const phone = normalizePhone(b.phone);
  if (!phone) return { status: 400, body: { error: 'bad-request', field: 'phone' } };
  const password = typeof b.password === 'string' ? b.password : '';
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    return { status: 400, body: { error: 'weak-password', minLength: MIN_PASSWORD } };
  }

  // Validation first (free), then the IP/email limiter, then proof of payment, then the per-purchase cap.
  const transactionId = typeof b.transactionId === 'string' ? b.transactionId.trim() : '';
  if (!transactionId || transactionId.length > 64) return { status: 400, body: { error: 'bad-request' } };

  // Per-IP / per-email limit before Apple is asked. A limiter error refuses (fail closed).
  try {
    if (!(await deps.allow(ip, email))) return { status: 429, body: { error: 'rate-limited' } };
  } catch (e: any) {
    console.error('[ios/signup] rate limiter failed, refusing (fail closed):', e?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }

  let otid: string;
  let txEnv: 'Production' | 'Sandbox' = 'Production';
  try {
    const tx = await deps.verify(transactionId);
    if (tx.revoked) return { status: 402, body: { error: 'subscription-inactive', reason: 'revoked' } };
    if (!isActive(tx, deps.now())) return { status: 402, body: { error: 'subscription-inactive' } };
    otid = tx.originalTransactionId;
    txEnv = tx.environment;
  } catch (e: any) {
    if (e instanceof VerifyFailure) {
      const status = ({ 'not-found': 404, 'bad-bundle': 400, 'bad-product': 400, 'apple-unavailable': 503 } as const)[e.code];
      return { status, body: { error: e.code } };
    }
    console.error('[ios/signup] verify threw unexpectedly:', e?.message || e);
    return { status: 503, body: { error: 'apple-unavailable' } };
  }
  try {
    const row = await deps.getPurchase(otid);
    if (row?.revoked_at) return { status: 402, body: { error: 'subscription-inactive', reason: 'revoked' } };
    // Nothing about the purchase row blocks a new account (2026-10-26). The subscription follows the Apple ID; a
    // purchase linked to another account moves via /api/ios/transfer, and an UNLINKED purchase that still has a
    // site (its account was deleted, or a legacy accountless site) is no different: the Apple-verified active
    // holder may sign up. Signing up creates only an auth user, so nothing of the old site is touched here. The
    // next publish decides ownership: it links the purchase to the caller unless a live shop/site still
    // belongs to another account (409 purchase-other-account), so no one can take over someone's site this way.
  } catch (e: any) {
    console.error(`[ios/signup] ${otid}: purchase read failed:`, e?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }

  // H32: an email that already has an account never uses the per-purchase cap up (switch on only). The lookups are counted per purchase; once
  // they are used up, or the count or the lookup fails or is slow, today's order is kept.
  const limitCode = signupLimitCodeOn();
  if (limitCode && deps.emailExists && (await emailLookupAllowed(otid, deps))) {
    let exists = false;
    try { exists = await withinMs(deps.emailExists(email), EMAIL_LOOKUP_TIMEOUT_MS); }
    catch (e: any) { console.error('[ios/signup] SIGNUP_LIMIT_CODE: email lookup failed, the cap is counted first as before:', e?.message || e); }
    if (exists) return { status: 409, body: { error: 'email-exists' } };
  }

  try {
    if (!(await deps.allowForPurchase(otid))) return { status: 429, body: { error: limitCode ? 'signup-limit' : 'rate-limited' } };
  } catch (e: any) {
    console.error('[ios/signup] purchase cap check failed, refusing (fail closed):', e?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }

  try {
    const r = await deps.createUser({ email, password, metadata: { full_name: name, name, phone } });
    if (r.exists) return { status: 409, body: { error: 'email-exists' } };
    if (deps.accountCreated && r.userId) {
      try {
        Promise.resolve(deps.accountCreated({ userId: r.userId, email, name, originalTransactionId: otid, environment: txEnv }))
          .catch((e: any) => console.error('[ios/signup] accountCreated hook failed:', e?.message || e));
      } catch (e: any) { console.error('[ios/signup] accountCreated hook threw:', e?.message || e); }
    }
    return { status: 200, body: { ok: true, email } };
  } catch (e: any) {
    console.error('[ios/signup] createUser failed:', e?.message || e);
    return { status: 503, body: { error: 'temporarily-unavailable' } };
  }
}

/** H32: one lookup counted against the purchase. Absent: allowed. false or a throw (logged): no lookup. */
async function emailLookupAllowed(otid: string, deps: SignupDeps): Promise<boolean> {
  if (!deps.allowEmailLookup) return true;
  try { return await deps.allowEmailLookup(otid); }
  catch (e: any) {
    console.error('[ios/signup] SIGNUP_LIMIT_CODE: email lookup count failed, no lookup (the cap is counted first as before):', e?.message || e);
    return false;
  }
}

function withinMs<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms); })])
    .finally(() => { if (timer) clearTimeout(timer); });
}
