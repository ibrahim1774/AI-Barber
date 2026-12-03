-- H178 (2026-12-01 review): a signed-in user may write any Stripe customer id (and subscription_status, email) into
-- their own users_profile row: policy "Users can update own profile" (001) has no column limit and the Supabase
-- default grants give anon and authenticated UPDATE on the whole table. The admin Customers list then showed that
-- Stripe customer's legacy plan under the wrong account (lib/admin/customers.ts; ADMIN_DROP_PROFILE_LINK=1 also
-- stops reading the link there).
--
-- NOT APPLIED by this change. The owner applies it (no ordering with any switch or deploy).
--
-- Safe on live data: privileges only, no rows touched. No code updates users_profile from a client: the old
-- aibarber.org dashboard only reads it (services/supabaseDataService.ts fetchUserProfile), the app never touches it,
-- and the server reads it with the service role, which is unaffected. The signup trigger (handle_new_user, security
-- definer) still inserts each new row. full_name, avatar_url and phone stay updatable by the row's own user, as the
-- policy allows today.
--
-- A column-level REVOKE does nothing while the role holds UPDATE on the whole table, so the table-level privilege is
-- revoked and only the three columns are granted back. Idempotent: running it twice gives the same privileges.
revoke update on public.users_profile from anon, authenticated;
grant update (full_name, avatar_url, phone) on public.users_profile to authenticated;
