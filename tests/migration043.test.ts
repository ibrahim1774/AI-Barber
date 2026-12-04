import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// H178: users_profile kept a table-wide UPDATE grant, so a user could set any Stripe customer id on their own row.
const s = fs.readFileSync(path.join(__dirname, '../supabase/migrations/043_users_profile_update_columns.sql'), 'utf8');
const code = s.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').replace(/\s+/g, ' ').trim();

describe('043_users_profile_update_columns.sql', () => {
  it('revokes the table-level UPDATE (a column revoke would leave it in place) from anon and authenticated', () => {
    expect(code).toMatch(/revoke update on public\.users_profile from anon, authenticated;/i);
  });
  it('gives back UPDATE on full_name, avatar_url and phone only, to authenticated only', () => {
    const grants = code.match(/grant [^;]+;/gi) ?? [];
    expect(grants).toEqual(['grant update (full_name, avatar_url, phone) on public.users_profile to authenticated;']);
    expect(code).not.toMatch(/stripe_customer_id|subscription_status|\bemail\b/i);
  });
  it('touches privileges only: no rows, no policies, no tables', () => {
    expect(code).not.toMatch(/\b(insert|delete|truncate|drop|alter|create|update public|policy)\b/i);
  });
});
