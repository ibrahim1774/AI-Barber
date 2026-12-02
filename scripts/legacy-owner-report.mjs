#!/usr/bin/env node
/*
 * H76: READ-ONLY report of who may own each legacy aibarber.org site, for the owner to review
 * before LEGACY_DEPLOY_OWNER_ROWS goes on (lib/legacyDeployOwner.ts). Rules: lib/legacyOwnerReport.ts.
 *
 * It never writes to Supabase, Stripe, Vercel or storage. It only reads, and writes ONE local
 * report file (JSON). That file holds customer emails and account ids: the path must be outside
 * this repo, the file is never overwritten, and it should be deleted when done. The terminal
 * output has slugs and counts only.
 *
 *   node scripts/legacy-owner-report.mjs --out /outside/the/repo/legacy-owners.json [--env .env.local] [--with-stripe] [--since 2025-01-01]
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY, GCP_SERVICE_ACCOUNT_JSON
 * (or GCS_CREDENTIALS), GCS_BUCKET_NAME; with --with-stripe also STRIPE_SECRET_KEY (the web
 * checkout account). Values of secrets are never printed.
 *
 * Acting on the report is a separate step that needs the owner's yes: scripts/backfill-site-owners.mjs
 * (its dry run first, then its write run) and scripts/admin-sites.mjs set-web-owner <slug> <email>.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { register } from 'tsx/esm/api';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };

const outArg = opt('--out');
if (!outArg) {
  console.error('Usage: node scripts/legacy-owner-report.mjs --out /outside/the/repo/legacy-owners.json [--env .env.local] [--with-stripe] [--since 2025-01-01]');
  process.exit(2);
}
const out = resolve(outArg);
if (out === root || out.startsWith(root + sep)) {
  console.error('Write the report outside this repo: it holds customer emails.');
  process.exit(2);
}
if (existsSync(out)) {
  console.error(`${out} already exists; pick a new file name (the report never overwrites a file).`);
  process.exit(2);
}

const envFile = opt('--env');
for (const f of envFile ? [resolve(envFile)] : [resolve(root, '.env.local'), resolve(root, '.env')]) {
  if (existsSync(f)) dotenv.config({ path: f, quiet: true });
}
const withStripe = argv.includes('--with-stripe');
const since = opt('--since') ? Math.floor(Date.parse(opt('--since')) / 1000) : null;

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const need = [
  ['SUPABASE_URL', url],
  ['SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY],
  ['GCP_SERVICE_ACCOUNT_JSON', process.env.GCP_SERVICE_ACCOUNT_JSON || process.env.GCS_CREDENTIALS],
  ['GCS_BUCKET_NAME', process.env.GCS_BUCKET_NAME],
  ...(withStripe ? [['STRIPE_SECRET_KEY', process.env.STRIPE_SECRET_KEY]] : []),
];
const missing = need.filter(([, v]) => !v).map(([k]) => k);
if (missing.length) {
  console.error(`Missing env: ${missing.join(', ')} (vercel env pull --environment=production .env.local).`);
  process.exit(2);
}

register();
const { buildLegacyOwnerReport, reportSummaryLines } = await import('../lib/legacyOwnerReport.ts');
const { toBackfillSession } = await import('../lib/siteOwnersBackfill.ts');
const { bucket } = await import('../lib/publishSite.ts');
const { createClient } = await import('@supabase/supabase-js');

const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

/** Every row of a select, 1000 at a time. Reads only. */
async function selectAll(table, columns, filter = (q) => q) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filter(db.from(table).select(columns)).range(from, from + 999);
    if (error) { console.error(`${table} read failed: ${error.message}`); process.exit(1); }
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

// 1. Supabase: `sites` addresses, the owner list, app slugs, web-app slugs (reads only).
const sites = await selectAll('sites', 'user_id, deployed_url, company_name, source:site_data->>source', (q) => q.not('deployed_url', 'is', null));
const owners = await selectAll('site_owners', 'slug, user_id, claim_email, source');
const appSlugs = new Set((await selectAll('ios_purchases', 'site_slug', (q) => q.not('site_slug', 'is', null))).map((r) => r.site_slug));
const webAppSlugs = new Set((await selectAll('web_app_sites', 'slug')).map((r) => r.slug));

// 2. Accounts (auth.users), by id.
const accounts = new Map();
for (let page = 1; page <= 100; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) { console.error(`listUsers failed: ${error.message}`); process.exit(1); }
  for (const u of data.users) accounts.set(u.id, { email: u.email ? u.email.toLowerCase() : null, emailConfirmed: !!u.email_confirmed_at });
  if (data.users.length < 1000) break;
}

// 3. Server stamps: the deployedUrl on each pending-sites/{slug}.json (reads only).
const stamps = new Map();
{
  const [files] = await bucket().getFiles({ prefix: 'pending-sites/' });
  const named = files.map((f) => [f, /^pending-sites\/([a-z0-9-]+)\.json$/.exec(f.name)]).filter(([, m]) => !!m);
  for (let i = 0; i < named.length; i += 8) {
    await Promise.all(named.slice(i, i + 8).map(async ([file, m]) => {
      try {
        const [buf] = await file.download();
        const stamp = (JSON.parse(buf.toString('utf-8')) || {}).data?.deployedUrl;
        if (typeof stamp === 'string' && stamp) stamps.set(m[1], stamp);
      } catch (e) {
        console.warn(`pending-sites/${m[1]}.json could not be read (${e?.message || e}); treated as not stamped`);
      }
    }));
  }
}

// 4. Stripe checkouts (only with --with-stripe; GET only).
let sessions;
if (withStripe) {
  sessions = [];
  let after = null;
  for (let page = 0; page < 500; page++) {
    const qs = new URLSearchParams({ limit: '100', status: 'complete' });
    if (after) qs.set('starting_after', after);
    if (since) qs.set('created[gte]', String(since));
    const r = await fetch(`https://api.stripe.com/v1/checkout/sessions?${qs}`, { headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } });
    if (!r.ok) { console.error(`Stripe list failed: ${r.status}`); process.exit(1); }
    const body = await r.json();
    for (const s of body.data || []) sessions.push(toBackfillSession(s));
    if (!body.has_more || !body.data?.length) break;
    after = body.data[body.data.length - 1].id;
  }
}

// 5. The report: one local file (never overwritten), and a summary with no emails.
const report = buildLegacyOwnerReport({ sites, accounts, owners, appSlugs, webAppSlugs, stamps, sessions, generatedAt: new Date().toISOString() });
writeFileSync(out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
for (const line of reportSummaryLines(report)) console.log(line);
console.log(`\nReport (with emails): ${out}. Delete it when done.`);
