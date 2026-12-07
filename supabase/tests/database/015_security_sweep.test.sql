-- B11 security sweep: database-wide invariants. A new table, grant, function
-- or bucket that loosens access fails here and has to be reviewed on purpose.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- ---- Tables ---------------------------------------------------------------
select is_empty(
  $$select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'every public table has row level security enabled');

select set_eq(
  $$select table_name::text || ':' || privilege_type::text from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'$$,
  array['packages:SELECT', 'testimonials:SELECT'],
  'signed-out visitors can only read packages and testimonials');

select is_empty(
  $$select table_name::text || ':' || privilege_type::text from information_schema.role_table_grants
    where grantee = 'authenticated' and table_schema = 'public'
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')$$,
  'signed-in users cannot write any table directly (all changes go through audited functions)');

select is_empty(
  $$select table_name::text from information_schema.views where table_schema = 'public'$$,
  'no public views (views bypass row level security by default)');

select ok(not has_table_privilege('authenticated', 'auth.users', 'select')
          and not has_table_privilege('anon', 'auth.users', 'select'),
  'auth.users is not readable through the API');

select is_empty(
  $$select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not (has_table_privilege('service_role', c.oid, 'select')
               and has_table_privilege('service_role', c.oid, 'insert')
               and has_table_privilege('service_role', c.oid, 'update')
               and has_table_privilege('service_role', c.oid, 'delete'))$$,
  'the server role can read and write every table (hosted projects do not grant this by default)');

-- ---- Functions ------------------------------------------------------------
select is_empty(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')$$,
  'every SECURITY DEFINER function pins its search_path');

select is_empty(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.proname like 'admin\_%'
      and pg_get_functiondef(p.oid) !~ 'assert_admin\(\)'$$,
  'every admin_* function checks assert_admin()');

select set_eq(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')$$,
  array['public_recent_payouts'],
  'signed-out visitors can call only the public payout feed');

select set_eq(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.proname not like 'admin\_%'
      and has_function_privilege('authenticated', p.oid, 'execute')$$,
  array['cancel_capital_exit', 'change_payout_wallet', 'create_ticket', 'is_admin',
        'mark_notifications_read', 'my_referral_earnings', 'my_referrals', 'my_vip_chat',
        'post_ticket_message', 'public_recent_payouts', 'request_capital_exit',
        'request_withdrawal', 'reveal_deposit_wallets', 'submit_kyc'],
  'investor-callable functions are exactly the reviewed list');

select is_empty(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('run_daily_profits', 'profit_runs_due', 'claim_email_outbox', 'claim_admin_alerts',
                        'finish_email_outbox', 'finish_admin_alert', 'alert_admins', 'notify',
                        'log_admin_action', 'assert_admin', 'submit_deposit',
                        'mfa_email_otp_issue', 'mfa_email_otp_verify')
      and (has_function_privilege('authenticated', p.oid, 'execute')
           or has_function_privilege('anon', p.oid, 'execute'))$$,
  'engine, outbox, alert and audit internals are service-role only');

select ok(
  (select bool_and(has_function_privilege('service_role', p.oid, 'execute'))
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('run_daily_profits', 'claim_email_outbox', 'claim_admin_alerts')),
  'the server worker can still run the engine and the outbox');

-- ---- Storage --------------------------------------------------------------
select set_eq($$select id from storage.buckets$$,
  array['deposit-proofs', 'kyc-docs', 'ticket-attachments'], 'exactly the three expected buckets exist');

select is_empty($$select id from storage.buckets where public$$,
  'no bucket is public (files are only reachable through short-lived signed URLs)');

select is_empty($$select policyname::text from pg_policies where schemaname = 'storage'$$,
  'no storage policies: browsers can neither list nor upload objects directly');

-- ---- Behaviour, as the API roles ------------------------------------------
insert into storage.objects (bucket_id, name) values ('kyc-docs', 'sweep/passport.jpg');

set local role anon;
select is((select count(*)::int from storage.objects), 0, 'a signed-out visitor sees no stored files');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000beef","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from storage.objects), 0, 'a signed-in user sees no stored files');

select * from finish();
rollback;
