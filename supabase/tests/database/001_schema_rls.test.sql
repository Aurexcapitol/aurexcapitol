-- =============================================================================
-- B1 acceptance tests: signup trigger, RLS isolation, admin TOTP gate,
-- append-only ledger and money constraints.  Run: npx supabase test db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres)
-- ---------------------------------------------------------------------------
create or replace function pg_temp.mk_user(uid uuid, mail text, meta jsonb) returns void
language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
          'x', '{}'::jsonb, meta, now(), now());
$$;

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

select pg_temp.mk_user('11111111-1111-1111-1111-111111111111', 'alice@test.dev', '{"full_name":"Alice"}');

select pg_temp.mk_user('22222222-2222-2222-2222-222222222222', 'bob@test.dev',
  jsonb_build_object('full_name', 'Bob',
    'referral_code', (select lower(referral_code) from public.profiles
                      where id = '11111111-1111-1111-1111-111111111111')));

select pg_temp.mk_user('33333333-3333-3333-3333-333333333333', 'admin@test.dev',
  '{"full_name":"Admin","role":"ADMIN"}');

select pg_temp.mk_user('44444444-4444-4444-4444-444444444444', 'carol@test.dev',
  '{"referral_code":"NOPE0000"}');

-- ---------------------------------------------------------------------------
-- Signup trigger
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.profiles
           where id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',
                        '33333333-3333-3333-3333-333333333333','44444444-4444-4444-4444-444444444444')),
          4, 'a profile is created for every new auth user');

select matches((select referral_code from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
               '^[A-Z2-9]{8}$', 'referral code is 8 unambiguous characters');

select is((select referred_by from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
          '11111111-1111-1111-1111-111111111111'::uuid,
          'referral code in signup metadata links the referrer (case-insensitive)');

select is((select referred_by from public.profiles where id = '44444444-4444-4444-4444-444444444444'),
          null, 'an unknown referral code is ignored');

select is((select role from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
          'INVESTOR'::public.app_role, 'role in signup metadata is never trusted');

-- Promote the admin the only legitimate way: trusted server/SQL.
update public.profiles set role = 'ADMIN' where id = '33333333-3333-3333-3333-333333333333';

-- Test catalogue + financial rows
insert into public.packages (id, name, min_deposit, cycle_days, target_return_pct, exit_notice_days, visibility)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'T-Public', 100, 30, 10, 7, 'PUBLIC'),
       ('aaaaaaaa-0000-0000-0000-000000000002', 'T-SoldOut', 100, 30, 10, 7, 'SOLD_OUT'),
       ('aaaaaaaa-0000-0000-0000-000000000003', 'T-Hidden', 100, 30, 10, 7, 'HIDDEN_INVITE');

insert into public.investments (user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days)
values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 1000, 10, 30, 7),
       ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001', 5000, 10, 30, 7);

insert into public.risk_acceptances (id, user_id, package_id, terms_version)
values ('bbbbbbbb-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'v1'),
       ('bbbbbbbb-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001', 'v1');

insert into public.deposits (id, user_id, package_id, deposit_type, risk_acceptance_id, coin_symbol, network,
                             claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid)
values ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'aaaaaaaa-0000-0000-0000-000000000001', 'INITIAL', 'bbbbbbbb-0000-0000-0000-000000000001',
        'USDT', 'TRC20', 1000, 1000, 1, 'STABLE_PEG', 'ALICE-TX-0000000001'),
       ('cccccccc-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222',
        'aaaaaaaa-0000-0000-0000-000000000001', 'INITIAL', 'bbbbbbbb-0000-0000-0000-000000000002',
        'USDT', 'TRC20', 5000, 5000, 1, 'STABLE_PEG', 'BOB-TX-00000000001');

insert into public.ledger_transactions (id, user_id, bucket, direction, amount_usd, event_type)
values ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'PRINCIPAL', 'CREDIT', 1000, 'DEPOSIT_APPROVED'),
       ('dddddddd-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'PRINCIPAL', 'CREDIT', 5000, 'DEPOSIT_APPROVED');

insert into public.email_outbox (to_email, template) values ('alice@test.dev', 'welcome');

-- ---------------------------------------------------------------------------
-- Investor (Alice) isolation
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'aal1');

select is((select count(*)::int from public.profiles), 1, 'investor sees only their own profile');
select is((select count(*)::int from public.investments), 1, 'investor sees only their own investment');
select is((select count(*)::int from public.deposits
           where user_id = '22222222-2222-2222-2222-222222222222'), 0, 'investor cannot see another investor''s deposits');
select is((select count(*)::int from public.ledger_transactions), 1, 'investor sees only their own ledger rows');

select throws_ok($$update public.investments set principal_usd = 1000000$$, '42501', null,
                 'investor cannot write investments');
select throws_ok($$insert into public.ledger_transactions (user_id, bucket, direction, amount_usd, event_type)
                   values ('11111111-1111-1111-1111-111111111111', 'WITHDRAWABLE', 'CREDIT', 999, 'DAILY_PROFIT')$$,
                 '42501', null, 'investor cannot write the ledger');
select throws_ok($$update public.deposits set status = 'APPROVED'$$, '42501', null,
                 'investor cannot approve deposits');
select throws_ok($$update public.profiles set role = 'ADMIN'
                   where id = '11111111-1111-1111-1111-111111111111'$$, '42501', null,
                 'investor cannot promote themselves');
select throws_ok($$update public.profiles set kyc_status = 'APPROVED'
                   where id = '11111111-1111-1111-1111-111111111111'$$, '42501', null,
                 'investor cannot self-approve KYC');
select throws_ok($$update public.profiles set payout_wallet_address = 'TXXXXXXXXXXXXXXXXXXXXXXXXXXXX'
                   where id = '11111111-1111-1111-1111-111111111111'$$, '42501', null,
                 'payout wallet changes must go through the cooldown RPC');
select lives_ok($$update public.profiles set full_name = 'Alice A.'
                  where id = '11111111-1111-1111-1111-111111111111'$$,
                'investor can update their display name');

select is((select count(*)::int from public.deposit_wallets), 0,
          'deposit wallet addresses are not listable before risk acceptance');
select throws_ok($$select * from public.email_outbox$$, '42501', null, 'email outbox is not reachable from the API');

select is((select count(*)::int from public.packages where name like 'T-%'), 2,
          'investor sees PUBLIC and SOLD_OUT tiers, not HIDDEN_INVITE');

select lives_ok($$select profits_paused, min_withdrawal_usd from public.system_settings$$,
                'public settings columns are readable');
select throws_ok($$select vip_chat_whatsapp_url from public.system_settings$$, '42501', null,
                 'VIP chat links are not readable directly');

select lives_ok($$select public.create_ticket('DEPOSIT', 'Where is my deposit?',
                    'My deposit has not shown up yet.', 'cccccccc-0000-0000-0000-000000000001')$$,
                'investor can open a ticket about their own deposit');
select throws_like($$select public.create_ticket('DEPOSIT', 'Snooping', 'Looking at another deposit',
                     'cccccccc-0000-0000-0000-000000000002')$$,
                   '%AX422%not on your account%', 'investor cannot link a ticket to someone else''s deposit');
select lives_ok($$select public.post_ticket_message(id, 'Here is more detail') from public.tickets limit 1$$,
                'investor can post in their own ticket');

-- Hidden tier becomes visible once granted
reset role;
insert into public.user_package_access (user_id, package_id)
values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'aal1');
select is((select count(*)::int from public.packages where name like 'T-%'), 3,
          'an invited investor also sees the HIDDEN_INVITE tier');

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.packages where name like 'T-%'), 2,
          'anonymous visitors see PUBLIC and SOLD_OUT tiers');
select throws_ok($$select * from public.profiles$$, '42501', null, 'anonymous visitors cannot read profiles');

-- ---------------------------------------------------------------------------
-- Admin requires a TOTP (aal2) session
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333', 'aal1');
select is((select count(*)::int from public.profiles), 1, 'admin without TOTP has investor-level access only');
select is((select count(*)::int from public.deposit_wallets), 0, 'admin without TOTP cannot see deposit wallets');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333', 'aal2');
select ok((select count(*) from public.profiles) >= 4, 'admin with TOTP sees all profiles');
select ok((select count(*) from public.deposits) >= 2, 'admin with TOTP sees all deposits');
select throws_ok($$update public.investments set principal_usd = 0$$, '42501', null,
                 'even admins cannot edit balances directly (RPC only)');

-- ---------------------------------------------------------------------------
-- Append-only ledger + money constraints (as postgres / service role)
-- ---------------------------------------------------------------------------
reset role;
select throws_ok($$update public.ledger_transactions set amount_usd = 1
                   where id = 'dddddddd-0000-0000-0000-000000000001'$$, '42501', null,
                 'ledger rows cannot be edited, even by the service role');
select throws_ok($$delete from public.ledger_transactions
                   where id = 'dddddddd-0000-0000-0000-000000000001'$$, '42501', null,
                 'ledger rows cannot be deleted');

select throws_ok($$insert into public.deposits (user_id, package_id, deposit_type, risk_acceptance_id, coin_symbol,
                     network, claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid)
                   values ('44444444-4444-4444-4444-444444444444', 'aaaaaaaa-0000-0000-0000-000000000001', 'INITIAL',
                     'bbbbbbbb-0000-0000-0000-000000000001', 'USDT', 'TRC20', 100, 100, 1, 'STABLE_PEG',
                     '  alice-tx-0000000001 ')$$,
                 '23505', null, 'a reused TXID is rejected globally (case and whitespace insensitive)');

select throws_ok($$insert into public.deposits (user_id, package_id, deposit_type, risk_acceptance_id, coin_symbol,
                     network, claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid)
                   values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'UPGRADE_TOPUP',
                     'bbbbbbbb-0000-0000-0000-000000000001', 'USDT', 'TRC20', 100, 100, 1, 'STABLE_PEG',
                     'ALICE-TX-0000000002')$$,
                 '23505', null, 'an investor can have only one pending deposit');

select throws_ok($$insert into public.packages (name, min_deposit, cycle_days, target_return_pct, exit_notice_days,
                     allowed_coins, is_vip)
                   values ('T-Bad', 100, 30, 10, 7, array['USDT','BTC'], false)$$,
                 '23514', null, 'BTC/ETH are only allowed on VIP tiers');

select * from finish();
rollback;
