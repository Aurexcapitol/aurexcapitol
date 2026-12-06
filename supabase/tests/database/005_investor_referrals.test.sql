-- Investor referrals (B8): a referrer sees only their own direct referrals,
-- masked, with per-referee earnings; the earnings log names only own referees.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- A refers B (named, invested) and C (no name, not invested). E refers D.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-00000000000a',
   'authenticated', 'authenticated', 'ref-a@test.dev', 'x', '{}', '{"full_name":"Ada Referrer"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-00000000000b',
   'authenticated', 'authenticated', 'ref-b@test.dev', 'x', '{}', '{"full_name":"Bola Adeyemi"}', now() - interval '2 days', now()),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-00000000000c',
   'authenticated', 'authenticated', 'chidi@test.dev', 'x', '{}', '{}', now() - interval '1 day', now()),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-00000000000d',
   'authenticated', 'authenticated', 'ref-d@test.dev', 'x', '{}', '{"full_name":"Dara Other"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-00000000000e',
   'authenticated', 'authenticated', 'ref-e@test.dev', 'x', '{}', '{"full_name":"Eve Else"}', now(), now());

update public.profiles set referred_by = '99999999-0000-0000-0000-00000000000a'
where id in ('99999999-0000-0000-0000-00000000000b', '99999999-0000-0000-0000-00000000000c');
update public.profiles set referred_by = '99999999-0000-0000-0000-00000000000e'
where id = '99999999-0000-0000-0000-00000000000d';
update public.profiles set created_at = now() - interval '2 days' where id = '99999999-0000-0000-0000-00000000000b';
update public.profiles set created_at = now() - interval '1 day'  where id = '99999999-0000-0000-0000-00000000000c';

insert into public.investments (user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days)
values ('99999999-0000-0000-0000-00000000000b', (select id from public.packages where name = 'Growth'),
        2000, 12, 30, 10);

-- Two commissions from B, one sweep, one unrelated withdrawable row, and a
-- commission whose reference points at someone else's referee (D).
insert into public.ledger_transactions (user_id, bucket, direction, amount_usd, balance_after_usd,
                                        event_type, reference_id, created_at)
values
  ('99999999-0000-0000-0000-00000000000a', 'PENDING_REFERRAL', 'CREDIT', 0.40, 0.40,
   'REFERRAL_COMMISSION', '99999999-0000-0000-0000-00000000000b', now() - interval '3 hours'),
  ('99999999-0000-0000-0000-00000000000a', 'PENDING_REFERRAL', 'CREDIT', 0.40, 0.80,
   'REFERRAL_COMMISSION', '99999999-0000-0000-0000-00000000000b', now() - interval '2 hours'),
  ('99999999-0000-0000-0000-00000000000a', 'PENDING_REFERRAL', 'DEBIT', 0.80, 0.00,
   'CYCLE_SWEEP_REFERRAL', null, now() - interval '1 hour'),
  ('99999999-0000-0000-0000-00000000000a', 'WITHDRAWABLE', 'CREDIT', 0.80, 0.80,
   'CYCLE_SWEEP_REFERRAL', null, now() - interval '1 hour'),
  ('99999999-0000-0000-0000-00000000000a', 'PENDING_REFERRAL', 'CREDIT', 0.10, 0.10,
   'REFERRAL_COMMISSION', '99999999-0000-0000-0000-00000000000d', now());

-- ---- as A -----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"99999999-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select results_eq(
  $$select display_name, investment_status, earned_usd from public.my_referrals()$$,
  $$values ('c***i'::text, 'NONE'::text, 0.00::numeric), ('B***a', 'ACTIVE', 0.80)$$,
  'A sees both direct referrals, newest first, masked, with status and earnings');

select is((select count(*)::int from public.my_referrals() where display_name = 'D***a'), 0,
  'A does not see another referrer''s referee');

select ok((select bool_and(char_length(ref_key) = 12) from public.my_referrals()),
  'rows carry an opaque key, not a user id');

select results_eq(
  $$select event_type, direction, amount_usd, referee_name from public.my_referral_earnings()$$,
  $$values ('REFERRAL_COMMISSION'::text, 'CREDIT'::text, 0.10::numeric, null::text),
           ('CYCLE_SWEEP_REFERRAL', 'DEBIT', 0.80, null),
           ('REFERRAL_COMMISSION', 'CREDIT', 0.40, 'B***a'),
           ('REFERRAL_COMMISSION', 'CREDIT', 0.40, 'B***a')$$,
  'the log shows only the pending-referral bucket and names only own referees');

select is((select count(*)::int from public.my_referral_earnings(2)), 2, 'max_rows is honoured');
select is((select count(*)::int from public.my_referral_earnings(0)), 1, 'max_rows has a floor of 1');

select throws_ok($$select public.mask_referee(p) from public.profiles p$$, '42501', null,
  'the masking helper is not callable directly');

-- Rows written in one run share created_at; the log must keep insertion order.
reset role;
insert into public.ledger_transactions (user_id, bucket, direction, amount_usd, balance_after_usd,
                                        event_type, reference_id, created_at)
values
  ('99999999-0000-0000-0000-00000000000a', 'PENDING_REFERRAL', 'CREDIT', 0.20, 0.30,
   'REFERRAL_COMMISSION', '99999999-0000-0000-0000-00000000000b', now() + interval '1 hour'),
  ('99999999-0000-0000-0000-00000000000a', 'PENDING_REFERRAL', 'DEBIT', 0.30, 0.00,
   'CYCLE_SWEEP_REFERRAL', null, now() + interval '1 hour');
set local role authenticated;

select results_eq(
  $$select event_type, balance_after_usd from public.my_referral_earnings(2)$$,
  $$values ('CYCLE_SWEEP_REFERRAL'::text, 0.00::numeric), ('REFERRAL_COMMISSION', 0.30)$$,
  'same-timestamp rows are listed newest-inserted first');

-- ---- as B (a referee with no referrals of their own) ----------------------
select set_config('request.jwt.claims',
  '{"sub":"99999999-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is((select count(*)::int from public.my_referrals()), 0, 'B has no referrals');
select is((select count(*)::int from public.my_referral_earnings()), 0, 'B sees none of A''s earnings');

-- ---- as E -----------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"99999999-0000-0000-0000-00000000000e","role":"authenticated"}', true);

select results_eq($$select display_name from public.my_referrals()$$, $$values ('D***a'::text)$$,
  'E sees only their own referee');

-- ---- anonymous ------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok($$select * from public.my_referrals()$$, '42501', null,
  'anonymous users cannot list referrals');
select throws_ok($$select * from public.my_referral_earnings()$$, '42501', null,
  'anonymous users cannot read referral earnings');

reset role;
select is((select count(*)::int from public.profiles where referred_by = '99999999-0000-0000-0000-00000000000a'), 2,
  'fixture sanity: A has two referees');

select * from finish();
rollback;
