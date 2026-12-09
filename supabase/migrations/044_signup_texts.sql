-- 044: do not apply until the owner says so.
-- Sign-up texts (up to two SMS per unpaid web sign-up, sent through the separate Montivaro service that owns Twilio).
-- Additive only: four nullable columns on web_app_signup_nudges, which is already the per-user ledger of the reminder mails.
--   text1_sent_at / text2_sent_at : set once the service answered "sent" (or "duplicate") for that text; never sent again.
--   text_claimed_at               : claim stamp taken before the POST so overlapping cron runs cannot double send (stale after 15 min).
--   text_stop_reason              : why this person gets no more texts (paid, deleted, live, late, replied, opted_out, invalid_number, ...).
-- Where the columns are missing the texts step reports no_columns and does nothing (mails and sheet are unaffected).
begin;
set local lock_timeout = '3s';

alter table public.web_app_signup_nudges add column if not exists text1_sent_at timestamptz;
alter table public.web_app_signup_nudges add column if not exists text2_sent_at timestamptz;
alter table public.web_app_signup_nudges add column if not exists text_claimed_at timestamptz;
alter table public.web_app_signup_nudges add column if not exists text_stop_reason text;

commit;
