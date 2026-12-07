-- The server (service_role / sb_secret_ key) needs full access to the app's
-- tables, sequences and functions: it runs the daily engine, the email and
-- alert outbox, deposit submission and admin bootstrap. Local stacks grant this
-- by default; newer hosted Supabase projects do not, so grant it explicitly.
-- service_role bypasses RLS and is never exposed to browsers.

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;
