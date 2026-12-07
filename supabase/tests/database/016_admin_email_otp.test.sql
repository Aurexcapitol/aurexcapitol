-- Admin email one-time code: issue, verify, limits, and what it unlocks.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

create or replace function pg_temp.act_as(uid uuid, aal text, sid uuid) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal, 'session_id', sid)::text, true);
$$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-0000000000ad',
   'authenticated', 'authenticated', 'otp-admin@test.dev', 'x', '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-0000-0000-0000000000a1',
   'authenticated', 'authenticated', 'otp-investor@test.dev', 'x', '{}', '{}', now(), now());
update public.profiles set role = 'ADMIN' where id = 'dddddddd-0000-0000-0000-0000000000ad';

-- ---- issue ------------------------------------------------------------------
select throws_like(
  $$select public.mfa_email_otp_issue('dddddddd-0000-0000-0000-0000000000a1',
    'dddddddd-0000-0000-0000-00000000005a', '123456', 'ops@test.dev')$$,
  'AX403%', 'investors cannot get an admin email code');

select ok(public.mfa_email_otp_issue('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005a', '123456', 'Ops@Test.dev') > now(),
  'an admin gets a code that expires in the future');

select is((select code_hash <> '123456' and code_hash like '$2%' from public.admin_email_otps
           where user_id = 'dddddddd-0000-0000-0000-0000000000ad'), true,
  'the code is stored as a bcrypt hash, never in clear');
select is((select sent_to from public.admin_email_otps where user_id = 'dddddddd-0000-0000-0000-0000000000ad'),
  'ops@test.dev', 'the recipient is recorded');

select throws_like(
  $$select public.mfa_email_otp_issue('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005a', '654321', 'ops@test.dev')$$,
  'AX429%30 seconds%', 'a second code within 30 seconds is refused');

-- ---- before verification ------------------------------------------------------
select pg_temp.act_as('dddddddd-0000-0000-0000-0000000000ad', 'aal1', 'dddddddd-0000-0000-0000-00000000005a');
select is(public.is_admin(), false, 'an aal1 admin session is not an admin yet');

-- ---- verify ------------------------------------------------------------------
reset role;
select is(public.mfa_email_otp_verify('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005a', '000000'), false, 'a wrong code returns false');
select is((select attempts from public.admin_email_otps where user_id = 'dddddddd-0000-0000-0000-0000000000ad'),
  1, 'wrong guesses are counted');
select throws_like(
  $$select public.mfa_email_otp_verify('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005b', '123456')$$,
  'AX410%', 'a code only works for the session that asked for it');
select is(public.mfa_email_otp_verify('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005a', '123456'), true, 'the right code verifies');
select throws_like(
  $$select public.mfa_email_otp_verify('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005a', '123456')$$,
  'AX410%', 'a code works only once');
select is((select count(*)::int from public.admin_actions
           where admin_id = 'dddddddd-0000-0000-0000-0000000000ad' and action = 'ADMIN_SIGNIN_EMAIL_CODE'),
  1, 'the sign-in is in the audit trail');

-- ---- what it unlocks ------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('dddddddd-0000-0000-0000-0000000000ad', 'aal1', 'dddddddd-0000-0000-0000-00000000005a');
select is(public.is_admin(), true, 'the verified session is an admin session');
select lives_ok($$select public.admin_queue_counts()$$, 'admin functions accept it');
select pg_temp.act_as('dddddddd-0000-0000-0000-0000000000ad', 'aal1', 'dddddddd-0000-0000-0000-00000000005c');
select is(public.is_admin(), false, 'another session of the same admin is not unlocked');
select pg_temp.act_as('dddddddd-0000-0000-0000-0000000000a1', 'aal1', 'dddddddd-0000-0000-0000-00000000005a');
select is(public.is_admin(), false, 'a different user presenting that session id is not an admin');

-- ---- browsers can't touch any of it -------------------------------------------
select throws_ok($$select * from public.admin_email_otps$$, '42501', null, 'codes are not readable from the API');
select throws_ok($$select * from public.admin_mfa_sessions$$, '42501', null, 'verified sessions are not readable');
select throws_ok($$select public.mfa_email_otp_issue('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005c', '111111', 'x@test.dev')$$, '42501', null,
  'browsers cannot issue codes');

-- ---- expiry and guess limit -------------------------------------------------------
reset role;
update public.admin_mfa_sessions set expires_at = now() - interval '1 second'
where session_id = 'dddddddd-0000-0000-0000-00000000005a';
set local role authenticated;
select pg_temp.act_as('dddddddd-0000-0000-0000-0000000000ad', 'aal1', 'dddddddd-0000-0000-0000-00000000005a');
select is(public.is_admin(), false, 'a verified session stops counting after it expires');

reset role;
update public.admin_email_otps set created_at = now() - interval '1 hour' where user_id = 'dddddddd-0000-0000-0000-0000000000ad';
select public.mfa_email_otp_issue('dddddddd-0000-0000-0000-0000000000ad',
  'dddddddd-0000-0000-0000-00000000005d', '222222', 'ops@test.dev');
select public.mfa_email_otp_verify('dddddddd-0000-0000-0000-0000000000ad', 'dddddddd-0000-0000-0000-00000000005d', '000000')
from generate_series(1, 5);
select throws_like(
  $$select public.mfa_email_otp_verify('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005d', '222222')$$,
  'AX429%', 'after 5 wrong guesses even the right code is refused');

update public.admin_email_otps set created_at = now() - interval '1 minute' where user_id = 'dddddddd-0000-0000-0000-0000000000ad';
insert into public.admin_email_otps (user_id, session_id, code_hash, sent_to, expires_at, created_at)
select 'dddddddd-0000-0000-0000-0000000000ad', gen_random_uuid(), 'x', 'ops@test.dev', now(), now() - interval '2 minutes'
from generate_series(1, 4);
select throws_like(
  $$select public.mfa_email_otp_issue('dddddddd-0000-0000-0000-0000000000ad',
    'dddddddd-0000-0000-0000-00000000005e', '333333', 'ops@test.dev')$$,
  'AX429%15 minutes%', 'no more than 5 codes per 15 minutes');

select * from finish();
rollback;
