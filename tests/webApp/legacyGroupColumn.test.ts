// The 'legacy' price group needs no migration: web_app_entitlements.price_group (migration 034) is plain text, and web_app_price_groups, whose check
// constraint does not allow 'legacy', is never sent it (assignGroup stores only 'base' and 'free').
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'fs';
import { expect, it } from 'vitest';

it('migration 034: an entitlement row can hold every paid group; the assignment table refuses legacy', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create table public.web_app_entitlements(stripe_subscription_id text primary key);');
    await db.exec(readFileSync(new URL('../../supabase/migrations/034_web_app_price_groups.sql', import.meta.url), 'utf8'));
    for (const g of ['base', 'legacy', 'g10', 'g20']) await db.query('insert into web_app_entitlements values($1, $2)', [`sub_${g}`, g]);
    expect((await db.query('select 1 from web_app_entitlements')).rows).toHaveLength(4);
    await expect(db.query("insert into web_app_price_groups(user_id, price_group) values(gen_random_uuid(), 'legacy')")).rejects.toThrow(/check constraint/);
  } finally { await db.close(); }
}, 30_000);
