-- Admin users directory (B9): search, filters, self-referral flags and
-- invite-only tier access.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'ffffffff-0000-0000-0000-0000000000a1',
   'authenticated', 'authenticated', 'dir-referrer@test.dev', 'x', '{}', '{"full_name":"Rita Referrer"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'ffffffff-0000-0000-0000-0000000000ad',
   'authenticated', 'authenticated', 'dir-admin@test.dev', 'x', '{}', '{"full_name":"Dee Admin"}', now(), now());

-- The referee signs up with the referrer's code.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', 'ffffffff-0000-0000-0000-0000000000a2',
       'authenticated', 'authenticated', 'dir-referee@test.dev', 'x', '{}',
       jsonb_build_object('full_name', 'Sam 100%_Sock', 'referral_code', referral_code), now(), now()
from public.profiles where id = 'ffffffff-0000-0000-0000-0000000000a1';

update public.profiles set role = 'ADMIN' where id = 'ffffffff-0000-0000-0000-0000000000ad';
update public.profiles set registration_ip = '203.0.113.7'
where id in ('ffffffff-0000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-0000000000a2');
update public.profiles set kyc_status = 'PENDING' where id = 'ffffffff-0000-0000-0000-0000000000a2';

insert into public.packages (id, name, min_deposit, cycle_days, target_return_pct, exit_notice_days, visibility)
values ('ffffffff-1111-0000-0000-000000000001', 'T-Hidden', 100, 30, 10, 7, 'HIDDEN_INVITE'),
       ('ffffffff-1111-0000-0000-000000000002', 'T-Open', 100, 30, 10, 7, 'PUBLIC');

set local role authenticated;

select pg_temp.act_as('ffffffff-0000-0000-0000-0000000000a1', 'aal2');
select throws_like($$select * from public.admin_list_users()$$, '%AX403%', 'investors cannot list users');

select pg_temp.act_as('ffffffff-0000-0000-0000-0000000000ad', 'aal2');

select results_eq(
  $$select email, referrer_email, kyc_status::text from public.admin_list_users('dir-referee')$$,
  $$values ('dir-referee@test.dev'::text, 'dir-referrer@test.dev'::text, 'PENDING'::text)$$,
  'search finds an investor by email with their referrer');
select is((select count(*)::int from public.admin_list_users('RITA REF')), 1, 'search is case-insensitive on names');
select is((select count(*)::int from public.admin_list_users('100%_')), 1,
  'search treats % and _ literally');
select is((select count(*)::int from public.admin_list_users('dir-%test')), 0,
  'a % in the search is not a wildcard (dir-%test would match every dir- email)');
select is((select referral_count from public.admin_list_users('dir-referrer')), 1::bigint,
  'the referrer shows one referral');

select is((select flags from public.admin_list_users('dir-referee')), array['SAME_IP:REFERRER'],
  'the referee is flagged for sharing the referrer''s IP');
select is((select flags from public.admin_list_users('dir-referrer')), array['SAME_IP:REFEREE'],
  'and the referrer is flagged from the other side');

reset role;
update public.profiles set payout_coin = 'USDT', payout_network = 'TRC20',
  payout_wallet_address = 'TSharedDirWa11etXXXXXXXXXXXXXXXXXX'
where id in ('ffffffff-0000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-0000000000a2');
set local role authenticated;
select pg_temp.act_as('ffffffff-0000-0000-0000-0000000000ad', 'aal2');

select results_eq(
  $$select flag, relation, other_email from public.admin_user_flags(array['ffffffff-0000-0000-0000-0000000000a2'::uuid])
    order by flag$$,
  $$values ('SAME_IP'::text, 'REFERRER'::text, 'dir-referrer@test.dev'::text),
           ('SAME_WALLET'::text, 'REFERRER'::text, 'dir-referrer@test.dev'::text)$$,
  'flag details name the matching account');
select ok((select count(*) from public.admin_list_users(null, 'FLAGGED') where email like 'dir-%') = 2,
  'the flagged filter lists both accounts');
select ok(exists (select 1 from public.admin_list_users(null, 'KYC_PENDING') where email = 'dir-referee@test.dev'),
  'the KYC filter finds pending reviews');
select is((select count(*)::int from public.admin_list_users(null, 'ADMINS') where email = 'dir-admin@test.dev'), 1,
  'the admins filter finds staff');

-- ---- invite-only access ------------------------------------------------------------
select throws_like($$select public.admin_set_package_access('ffffffff-0000-0000-0000-0000000000a2',
                     'ffffffff-1111-0000-0000-000000000002', true)$$,
  '%AX422%invite-only%', 'public tiers need no access grant');
select lives_ok($$select public.admin_set_package_access('ffffffff-0000-0000-0000-0000000000a2',
                  'ffffffff-1111-0000-0000-000000000001', true)$$, 'access to a hidden tier is granted');
select throws_ok($$insert into public.user_package_access (user_id, package_id)
                   values ('ffffffff-0000-0000-0000-0000000000a1', 'ffffffff-1111-0000-0000-000000000001')$$,
  '42501', null, 'access is only granted through the audited function');

select pg_temp.act_as('ffffffff-0000-0000-0000-0000000000a2', 'aal1');
select is((select count(*)::int from public.packages where id = 'ffffffff-1111-0000-0000-000000000001'), 1,
  'the investor now sees the hidden tier');

select * from finish();
rollback;
