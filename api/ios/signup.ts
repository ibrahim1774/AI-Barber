import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { waitUntil } from '@vercel/functions';
import { liveIosEmailDeps, onAccountCreated } from '../../lib/ios/emailFlows.js';
import { clientIp, makeRateLimiter, supabaseRateStore, SIGNUP_EMAIL_LIMIT, SIGNUP_IP_LIMIT } from '../../lib/bookings/rateLimit.js';
import { serviceClient } from '../../lib/bookings/repo.js';
import { lazyDefaultVerifier } from '../../lib/ios/appleVerify.js';
import { supabasePurchases } from '../../lib/ios/purchases.js';
import { MAX_EMAIL_LOOKUPS_PER_PURCHASE, MAX_SIGNUPS_PER_PURCHASE, runSignup, type SignupDeps } from '../../lib/ios/signup.js';
import { UNPROVEN_EMAIL_APP_METADATA } from '../../lib/emailProof.js';
import { findUserByEmail } from '../../lib/siteOwners.js';

// POST { transactionId, name, email, phone, password } -> 200 { ok, email } (then the app signs in with email +
// password) | 400 bad-request{field} / weak-password | 409 email-exists  (a purchase that already has a site no longer blocks signup: ownership is decided at publish) | 402 subscription-inactive | 404 not-found | 429 | 503.
// transactionId must verify with Apple, be active and unlinked; max 3 accounts per originalTransactionId per 24h (429 rate-limited, or 429 signup-limit with SIGNUP_LIMIT_CODE=1, H32;
// with that switch an email that already has an account answers 409 before the cap is counted, at most 10 lookups per purchase per 24h, then as before).
// The limiters use the STRICT shared store: when it errors the signup is refused (503), never allowed.
// Creates the Supabase user already confirmed (admin API, service role), marked app_metadata.email_proven=false (H27). See lib/ios/signup.ts.
const strictStore = supabaseRateStore(() => serviceClient()); // throws on error (no in-memory fallback): fail closed
const strictIpLimiter = makeRateLimiter(strictStore, Date.now, strictStore, { read: SIGNUP_IP_LIMIT, write: SIGNUP_IP_LIMIT }, 'signup');
const strictEmailLimiter = makeRateLimiter(strictStore, Date.now, strictStore, { read: SIGNUP_EMAIL_LIMIT, write: SIGNUP_EMAIL_LIMIT }, 'signupEmail');
const PURCHASE_WINDOW_MS = 86_400_000;

export function liveSignupDeps(): SignupDeps {
  const repo = supabasePurchases();
  const verify = lazyDefaultVerifier();
  return {
    verify,
    // Welcome email (IOS_EMAIL_WELCOME / IOS_EMAIL_NOT_LIVE state). Runs after the response under waitUntil; onAccountCreated never throws and returns at once while both switches are off.
    accountCreated: (info) => {
      const p = onAccountCreated(liveIosEmailDeps(), info).catch((e: any) => console.error('[ios/signup] email step failed:', e?.message || e));
      try { waitUntil(p); } catch { /* not on Vercel: it just runs */ }
    },
    getPurchase: (otid) => repo.get(otid),
    // H32 (SIGNUP_LIMIT_CODE=1 only): auth users by email, paging admin listUsers (lib/siteOwners.ts). A throw keeps today's order.
    emailExists: async (email) => !!(await findUserByEmail(serviceClient(), email)),
    // H32: each lookup counted against the purchase (strict store; a throw means no lookup, today's order).
    allowEmailLookup: (otid) =>
      Promise.resolve(strictStore.hit(`signupLookup:${createHash('sha256').update(otid).digest('hex')}`, MAX_EMAIL_LOOKUPS_PER_PURCHASE, PURCHASE_WINDOW_MS, Date.now())),
    now: Date.now,
    allowForPurchase: (otid) =>
      Promise.resolve(strictStore.hit(`signupTx:${createHash('sha256').update(otid).digest('hex')}`, MAX_SIGNUPS_PER_PURCHASE, PURCHASE_WINDOW_MS, Date.now())),
    allow: async (ip, email) => {
      const key = createHash('sha256').update(email).digest('hex');
      const [a, b] = await Promise.all([strictIpLimiter.allow(ip, 'write'), strictEmailLimiter.allow(key, 'write')]);
      return a && b;
    },
    createUser: async ({ email, password, metadata }) => {
      const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
      const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      // H27: confirmed without proof of the address, so marked (lib/emailProof.ts); with EMAIL_PROOF_FOR_CLAIM=1 it cannot claim by email until proven.
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: metadata, app_metadata: { ...UNPROVEN_EMAIL_APP_METADATA } });
      if (!error) return { exists: false, userId: data?.user?.id };
      const code = (error as any).code;
      const status = (error as any).status;
      if (code === 'email_exists' || code === 'user_already_exists' || /already (been )?registered|already exists/i.test(error.message || '')) {
        return { exists: true };
      }
      if (code === 'weak_password') throw new Error('supabase rejected the password policy');
      throw new Error(`createUser failed (${status ?? '?'}): ${error.message}`);
    },
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });
  try {
    let body: any;
    try {
      body = req.body;
    } catch {
      return res.status(400).json({ error: 'bad-request' });
    }
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'bad-request' }); }
    }
    const r = await runSignup(body, clientIp(req.headers as any), liveSignupDeps());
    if (r.status === 429) res.setHeader('Retry-After', '60');
    return res.status(r.status).json(r.body);
  } catch (e: any) {
    console.error('[ios/signup] handler error:', e?.message || e);
    return res.status(503).json({ error: 'temporarily-unavailable' });
  }
}
