// H76: the read-only legacy owner report (lib/legacyOwnerReport.ts, scripts/legacy-owner-report.mjs).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildLegacyOwnerReport, claimOrigins, reportSummaryLines, type LegacyOwnerReportInput } from '../lib/legacyOwnerReport.js';
import { authorizeDeploy } from '../lib/deployAuth.js';
import { ADMIN_EMAIL } from '../lib/admin/auth.js';
import type { BackfillSession } from '../lib/siteOwnersBackfill.js';

const A = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';
const B = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const C = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const GONE = '00000000-0000-4000-8000-000000000000';
const url = (s: string) => `https://${s}.vercel.app`;

const session = (siteId: string, email: string, over: Partial<BackfillSession> = {}): BackfillSession => ({
  id: `cs_live_${siteId}`, mode: 'subscription', status: 'complete', paymentStatus: 'paid', app: 'aibarber', siteId, email, created: 1_700_000_000, ...over,
});

function input(over: Partial<LegacyOwnerReportInput> = {}): LegacyOwnerReportInput {
  return {
    sites: [],
    accounts: new Map([
      [A, { email: 'a@example.com', emailConfirmed: true }],
      [B, { email: 'B@Example.com', emailConfirmed: true }],
      [C, { email: 'c@example.com', emailConfirmed: false }],
    ]),
    owners: [],
    appSlugs: new Set(),
    webAppSlugs: new Set(),
    stamps: new Map(),
    generatedAt: '2026-12-02T00:00:00.000Z',
    ...over,
  };
}

describe('buildLegacyOwnerReport: categories', () => {
  it('single claimant, multi-claimant and unmatched; the slug is confirmed by a shop name and an address that agree', () => {
    const r = buildLegacyOwnerReport(input({
      sites: [
        { user_id: A, deployed_url: url('solo-cuts'), company_name: 'Solo Cuts' },
        { user_id: A, deployed_url: `${url('shared-fades')}/`, company_name: 'Shared Fades' },
        { user_id: B, deployed_url: url('shared-fades'), company_name: 'Shared Fades' },
      ],
      stamps: new Map([['nobody-edits', url('nobody-edits')]]),
    }));
    const by = Object.fromEntries(r.slugs.map((s) => [s.slug, s]));
    expect(by['solo-cuts']).toMatchObject({
      category: 'single-claimant', foundBy: ['shop-name', 'address'], slugConfirmed: true, stamp: null, seeAlso: [],
      next: 'check-then-set-web-owner', command: 'node scripts/admin-sites.mjs set-web-owner solo-cuts a@example.com',
    });
    expect(by['solo-cuts'].claimants).toEqual([{ userId: A, email: 'a@example.com', emailConfirmed: true, accountExists: true, by: ['address', 'shop-name'], companyNames: ['Solo Cuts'] }]);
    expect(by['shared-fades']).toMatchObject({ category: 'multi-claimant', slugConfirmed: true, next: 'decide-by-hand' });
    expect(by['shared-fades'].command).toBeUndefined();
    expect(by['shared-fades'].claimants.map((c) => c.userId)).toEqual([A, B].sort());
    expect(by['shared-fades'].claimants.find((c) => c.userId === B)!.email).toBe('b@example.com');
    expect(by['nobody-edits']).toMatchObject({ category: 'unmatched', foundBy: ['stamp'], slugConfirmed: true, stamp: url('nobody-edits'), claimants: [], next: 'decide-by-hand' });
    expect(r.summary).toMatchObject({ legacySlugs: 3, singleClaimant: 1, multiClaimant: 1, unmatched: 1, unconfirmedSlugs: 0 });
    expect(r.readOnly).toBe(true);
    expect(r.withStripe).toBe(false);
  });

  it('an unstamped alias address: the shop-name slug (what the old editor deploys to) is listed, both unconfirmed, no command', async () => {
    // The old editor sends siteId = the shop name, so the gate deploys to slugify('Ada') = 'ada',
    // while the row's address is the team alias. Neither slug gets a set-web-owner command.
    const r = buildLegacyOwnerReport(input({ sites: [{ user_id: A, deployed_url: 'https://ada-pearl-phi.vercel.app', company_name: 'Ada' }] }));
    const by = Object.fromEntries(r.slugs.map((s) => [s.slug, s]));
    expect(Object.keys(by).sort()).toEqual(['ada', 'ada-pearl-phi']);
    expect(by.ada).toMatchObject({ foundBy: ['shop-name'], slugConfirmed: false, seeAlso: ['ada-pearl-phi'], category: 'single-claimant', next: 'check-slug-first' });
    expect(by.ada.claimants).toEqual([expect.objectContaining({ userId: A, by: ['shop-name'] })]);
    expect(by['ada-pearl-phi']).toMatchObject({ foundBy: ['address'], slugConfirmed: false, seeAlso: ['ada'], next: 'check-slug-first' });
    expect(by['ada-pearl-phi'].claimants).toEqual([expect.objectContaining({ userId: A, by: ['address'] })]);
    expect(by.ada.command).toBeUndefined();
    expect(by['ada-pearl-phi'].command).toBeUndefined();
    expect(r.summary.unconfirmedSlugs).toBe(2);
    // The slug the gate really reads for this editor.
    const gate = await authorizeDeploy({ siteId: 'Ada', authorization: 'Bearer admin' }, {
      userOf: async () => ({ id: 'admin-id', email: ADMIN_EMAIL }), findBySlug: async () => null, checkoutSession: async () => null,
      webClaimants: async () => [], storedStamp: async () => null, projectExists: async () => true, now: () => 0,
    });
    expect(gate.target).toBe('ada');
  });

  it('app-made rows give no shop-name slug (their slug is the App Store purchase\'s)', () => {
    const r = buildLegacyOwnerReport(input({
      sites: [{ user_id: A, deployed_url: url('fade-lab-x7k2'), company_name: 'Fade Lab', source: 'ios' }],
      appSlugs: new Set(['fade-lab-x7k2']),
    }));
    expect(r.slugs).toEqual([]);
    expect(r.excluded).toEqual([{ slug: 'fade-lab-x7k2', reason: 'app-site' }]);
  });

  it('a row on the stamped alias claims the stamped slug; the alias label is not listed', () => {
    const alias = 'https://ada-client-sites-f087a1f8.vercel.app';
    const r = buildLegacyOwnerReport(input({ sites: [{ user_id: A, deployed_url: `${alias}/`, company_name: 'Ada' }], stamps: new Map([['ada', alias]]) }));
    expect(r.slugs.map((s) => s.slug)).toEqual(['ada']);
    expect(r.slugs[0]).toMatchObject({ category: 'single-claimant', foundBy: ['stamp', 'shop-name'], slugConfirmed: true, stamp: alias, next: 'check-then-set-web-owner' });
    expect(r.slugs[0].claimants).toEqual([expect.objectContaining({ userId: A, by: ['address', 'shop-name'] })]);
    expect(claimOrigins('ada', alias)).toEqual([url('ada'), alias]);
    expect(claimOrigins('ada', 'not a url')).toEqual([url('ada')]);
  });

  it('a long slug: a row on another slug\'s truncated address does not claim it (full URL + stamp only)', () => {
    const A_SLUG = 'masterkutz-upscale-barbershop-lounge-1504-palm-bay';
    const L = 'masterkutz-upscale-barbershop-loung';
    const stampA = 'https://masterkutz-upscale-barbershop-lounge-1504-client-sites-f087a1f8.vercel.app';
    const r = buildLegacyOwnerReport(input({ sites: [{ user_id: B, deployed_url: url(L) }, { user_id: A, deployed_url: stampA }], stamps: new Map([[A_SLUG, stampA]]) }));
    const by = Object.fromEntries(r.slugs.map((s) => [s.slug, s]));
    expect(by[A_SLUG].claimants.map((c) => c.userId)).toEqual([A]);
    expect(by[L]).toMatchObject({ foundBy: ['address'], slugConfirmed: false, next: 'check-slug-first', claimants: [expect.objectContaining({ userId: B })] });
  });

  it('a claimant whose account is gone is listed but does not count; an unconfirmed one gets no set-web-owner command', () => {
    const r = buildLegacyOwnerReport(input({ sites: [{ user_id: GONE, deployed_url: url('old-one'), company_name: 'Old One' }, { user_id: C, deployed_url: url('unconfirmed'), company_name: 'Unconfirmed' }] }));
    const by = Object.fromEntries(r.slugs.map((s) => [s.slug, s]));
    expect(by['old-one']).toMatchObject({ category: 'unmatched', slugConfirmed: true, next: 'decide-by-hand', claimants: [{ userId: GONE, email: null, emailConfirmed: false, accountExists: false, by: ['address', 'shop-name'], companyNames: ['Old One'] }] });
    expect(by.unconfirmed).toMatchObject({ category: 'single-claimant', slugConfirmed: true, next: 'decide-by-hand' });
    expect(by.unconfirmed.command).toBeUndefined();
  });

  it('owned, app and web-app slugs are left out; addresses that are not https *.vercel.app are counted apart', () => {
    const r = buildLegacyOwnerReport(input({
      sites: [
        { user_id: A, deployed_url: url('owned-shop') }, { user_id: A, deployed_url: url('app-shop') }, { user_id: A, deployed_url: url('web-shop') },
        { user_id: A, deployed_url: 'https://www.mybarber.com' }, { user_id: A, deployed_url: 'not a url' }, { user_id: A, deployed_url: 'http://plain.vercel.app' },
      ],
      owners: [{ slug: 'owned-shop', user_id: A, claim_email: null, source: 'checkout' }],
      appSlugs: new Set(['app-shop']), webAppSlugs: new Set(['web-shop']),
    }));
    expect(r.slugs).toEqual([]);
    expect(r.excluded).toEqual([{ slug: 'app-shop', reason: 'app-site' }, { slug: 'owned-shop', reason: 'owner-row' }, { slug: 'web-shop', reason: 'web-app-site' }]);
    expect(r.summary).toMatchObject({ legacySlugs: 0, alreadyOwned: 1, appSlugs: 1, webAppSlugs: 1, unmappedAddresses: 3 });
    expect(r.unmappedAddresses).toEqual(['http://plain.vercel.app', 'https://www.mybarber.com', 'not a url']);
  });
});

describe('buildLegacyOwnerReport with Stripe checkouts (planBackfill, unchanged)', () => {
  it('shows the checkout emails and what the backfill rules would do, counting every candidate as a claimant', () => {
    const alias = 'https://stamped-client-sites-aa11.vercel.app';
    const r = buildLegacyOwnerReport(input({
      sites: [
        { user_id: A, deployed_url: url('paid-solo') },
        { user_id: B, deployed_url: alias }, // the stamped alias: B claims 'stamped'
        { user_id: B, deployed_url: url('renamed-alias-x'), company_name: 'Name Match' }, // B edits 'name-match' by shop name
      ],
      stamps: new Map([['stamped', alias]]),
      sessions: [
        session('paid-solo', 'A@example.com'),
        session('stamped', 'a@example.com'),
        session('name-match', 'a@example.com'),
        session('never-edited', 'new@example.com'),
        session('two-payers', 'x@example.com'), session('two-payers', 'y@example.com'),
        session('domain-buy', 'a@example.com', { mode: 'payment', app: null }),
        session('before-the-tag', 'a@example.com', { app: null }),
      ],
    }));
    const by = Object.fromEntries(r.slugs.map((s) => [s.slug, s]));
    expect(r.withStripe).toBe(true);
    expect(by['paid-solo']).toMatchObject({ category: 'single-claimant', foundBy: ['checkout', 'address'], slugConfirmed: true, next: 'backfill', checkout: { emails: ['a@example.com'], backfill: 'writes-owner' } });
    // B claims the stamped alias, the checkout email is A's: the backfill rule skips it (a first-label match would miss B).
    expect(by.stamped).toMatchObject({ category: 'single-claimant', next: 'check-then-set-web-owner', checkout: { backfill: 'skipped', reason: 'claimant-differs' } });
    // B edits 'name-match' through its shop name: also a claimant for the backfill rule.
    expect(by['name-match']).toMatchObject({ foundBy: ['checkout', 'shop-name'], checkout: { backfill: 'skipped', reason: 'claimant-differs' } });
    expect(by['never-edited']).toMatchObject({ category: 'unmatched', foundBy: ['checkout'], next: 'backfill', checkout: { emails: ['new@example.com'], backfill: 'writes-email-to-claim' } });
    expect(by['two-payers']).toMatchObject({ category: 'unmatched', next: 'decide-by-hand', checkout: { backfill: 'skipped', reason: 'several-emails' } });
    expect(by['domain-buy']).toBeUndefined();
    expect(by['before-the-tag']).toBeUndefined();
  });

  it('a slug with no site checkout has checkout null', () => {
    const r = buildLegacyOwnerReport(input({ sites: [{ user_id: A, deployed_url: url('solo'), company_name: 'Solo' }], sessions: [] }));
    expect(r.slugs[0]).toMatchObject({ slug: 'solo', checkout: null, next: 'check-then-set-web-owner' });
  });
});

describe('reportSummaryLines', () => {
  it('lists slugs by category with no emails or account ids, and says the switch stays off', () => {
    const r = buildLegacyOwnerReport(input({
      sites: [
        { user_id: A, deployed_url: url('solo'), company_name: 'Solo' }, { user_id: A, deployed_url: url('both'), company_name: 'Both' },
        { user_id: B, deployed_url: url('both'), company_name: 'Both' }, { user_id: A, deployed_url: 'https://ada-pearl-phi.vercel.app', company_name: 'Ada' },
      ],
      stamps: new Map([['lonely', url('lonely')]]),
    }));
    const text = reportSummaryLines(r).join('\n');
    expect(text).toContain('5 legacy slug(s) with no owner row: 3 single claimant, 1 multi-claimant, 1 unmatched.');
    expect(text).toContain('2 of them were found only by an address or only by a shop name');
    expect(text).toContain('  solo [shop-name, address] -> check-then-set-web-owner');
    expect(text).toContain('  both [shop-name, address] -> decide-by-hand');
    expect(text).toContain('  ada [shop-name] see also ada-pearl-phi -> check-slug-first');
    expect(text).toContain('  lonely [stamp] -> decide-by-hand');
    expect(text).toContain('before 2026-06-20');
    expect(text).toContain('LEGACY_DEPLOY_OWNER_ROWS must stay off');
    expect(text).not.toMatch(/@|3f2b8c1e|9a8b7c6d/);
    expect(text).not.toMatch(/—|–/);
  });
});

describe('the report script can only read', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'legacy-owner-report.mjs'), 'utf8');
  const lib = fs.readFileSync(path.join(__dirname, '..', 'lib', 'legacyOwnerReport.ts'), 'utf8');

  it.each([
    '.insert(', '.upsert(', '.update(', '.delete(', '.rpc(', '.save(', '.remove(', 'createWriteStream', 'setMetadata', 'makePublic',
    "method: 'POST'", "method: 'PATCH'", "method: 'DELETE'", 'method:', '--yes', 'insertIfAbsent', 'setWebOwner', 'supabaseSiteOwners',
    'createUser', 'updateUserById', 'deleteUser', 'writePendingSite', 'casPending', 'deployRenderedSite', 'appendFileSync', 'unlink',
  ])('the script has no %s', (needle) => {
    expect(script.includes(needle)).toBe(false);
  });

  it('its one local write is the report file: new only (wx), owner-readable, outside the repo', () => {
    expect(script.match(/writeFileSync\(/g)).toHaveLength(1);
    expect(script).toContain("writeFileSync(out, JSON.stringify(report, null, 2) + '\\n', { flag: 'wx', mode: 0o600 })");
    expect(script).toMatch(/if \(out === root \|\| out\.startsWith\(root \+ sep\)\)/);
    expect(script).toMatch(/if \(!outArg\) \{[\s\S]*process\.exit\(2\)/);
  });

  it('the rules module does no I/O at all', () => {
    expect(lib).not.toMatch(/from 'node:|from '@supabase|from '@google-cloud|fetch\(|writeFile|process\.env/);
  });
});
