-- Investor deposits (B6): the risk-terms gate reveals wallets only after an
-- acceptance, tiers enforce visibility/KYC, and submit_deposit validates
-- amount ranges, TXIDs, rates and the one-pending-deposit rule.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '77777777-0000-0000-0000-000000000001',
   'authenticated', 'authenticated', 'dep1@test.dev', 'x', '{}', '{"full_name":"Dep One"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '77777777-0000-0000-0000-000000000002',
   'authenticated', 'authenticated', 'dep2@test.dev', 'x', '{}', '{"full_name":"Dep Two"}', now(), now());

create temp table ids as
select
  (select id from public.packages where name = 'Growth') as growth,
  (select id from public.packages where name = 'Private Client') as vip,
  (select id from public.packages where name = 'Legacy Pool') as sold_out,
  (select id from public.packages where name = 'Founders Pool') as hidden,
  (select id from public.deposit_wallets where coin_symbol = 'USDT' limit 1) as usdt_wallet,
  (select id from public.deposit_wallets where coin_symbol = 'BTC' limit 1) as btc_wallet;
grant select on ids to authenticated;

-- ---- as investor 1 -----------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"77777777-0000-0000-0000-000000000001","role":"authenticated"}', true);

select throws_like($$select public.reveal_deposit_wallets((select growth from ids), false)$$,
  '%AX428%', 'wallets stay hidden until the risk terms are accepted');

select is(jsonb_array_length(public.reveal_deposit_wallets((select growth from ids), true) -> 'wallets'), 2,
  'accepting reveals only the stablecoin wallets for a standard tier');

select is((select count(*)::int from public.risk_acceptances
           where user_id = '77777777-0000-0000-0000-000000000001'), 1,
  'the acceptance is recorded with a timestamp');

select lives_ok($$select public.reveal_deposit_wallets((select growth from ids), false)$$,
  'a recent acceptance reveals the wallets again without re-accepting');

select throws_like($$select public.reveal_deposit_wallets((select vip from ids), true)$$,
  '%AX403%', 'VIP tiers require approved identity verification');

select throws_like($$select public.reveal_deposit_wallets((select sold_out from ids), true)$$,
  '%AX409%', 'sold-out tiers accept no deposits');

select throws_like($$select public.reveal_deposit_wallets((select hidden from ids), true)$$,
  '%AX404%', 'invite-only tiers are invisible without a grant');

select throws_ok($$select public.submit_deposit('77777777-0000-0000-0000-000000000001', gen_random_uuid(),
                   gen_random_uuid(), 1, 'x', 1, 'STABLE_PEG', null)$$,
  '42501', null, 'clients cannot call submit_deposit directly');

reset role;

-- ---- server-side submission ---------------------------------------------------
create temp table acc as
select id from public.risk_acceptances where user_id = '77777777-0000-0000-0000-000000000001';

select throws_like($$select public.submit_deposit('77777777-0000-0000-0000-000000000001', (select id from acc),
                   (select usdt_wallet from ids), 50, 'TXID-AAAAAAAAAA-0001', 1, 'STABLE_PEG')$$,
  '%AX422%Growth needs a total between $1,000.00%', 'the amount must sit inside the tier range');

select throws_like($$select public.submit_deposit('77777777-0000-0000-0000-000000000001', (select id from acc),
                   (select usdt_wallet from ids), 2000, 'TXID-AAAAAAAAAA-0001', 1.2, 'COINGECKO')$$,
  '%AX422%1 USD%', 'stablecoins cannot carry a market rate');

select throws_like($$select public.submit_deposit('77777777-0000-0000-0000-000000000001', (select id from acc),
                   (select btc_wallet from ids), 0.1, 'TXID-AAAAAAAAAA-0001', 90000, 'COINGECKO')$$,
  '%AX422%wallet%', 'VIP-only wallets cannot fund a standard tier');

select isnt(public.submit_deposit('77777777-0000-0000-0000-000000000001', (select id from acc),
            (select usdt_wallet from ids), 2000, '  TXID-AAAAAAAAAA-0001 ', 1, 'STABLE_PEG'), null,
  'a valid stablecoin deposit is accepted');

select results_eq($$select status::text, deposit_type::text, claimed_usd_amount, txid
                    from public.deposits where user_id = '77777777-0000-0000-0000-000000000001'$$,
  $$values ('PENDING', 'INITIAL', 2000.00::numeric(18,2), 'TXID-AAAAAAAAAA-0001')$$,
  'it is stored as a pending initial deposit with a trimmed TXID');

select throws_like($$select public.submit_deposit('77777777-0000-0000-0000-000000000001', (select id from acc),
                   (select usdt_wallet from ids), 2000, 'TXID-BBBBBBBBBB-0002', 1, 'STABLE_PEG')$$,
  '%AX409%under review%', 'only one deposit can be under review at a time');

-- investor 2 reuses investor 1's TXID
insert into public.risk_acceptances (user_id, package_id, terms_version)
values ('77777777-0000-0000-0000-000000000002', (select growth from ids),
        (select risk_terms_version from public.system_settings));

select throws_like($$select public.submit_deposit('77777777-0000-0000-0000-000000000002',
                   (select id from public.risk_acceptances where user_id = '77777777-0000-0000-0000-000000000002'),
                   (select usdt_wallet from ids), 2000, 'txid-aaaaaaaaaa-0001', 1, 'STABLE_PEG')$$,
  '%AX409%already been submitted%', 'a TXID can be used once across all users, case-insensitively');

select throws_like($$select public.submit_deposit('77777777-0000-0000-0000-000000000002',
                   (select id from acc), (select usdt_wallet from ids), 2000, 'TXID-CCCCCCCCCC-0003', 1, 'STABLE_PEG')$$,
  '%AX428%', 'one investor cannot submit against another investor''s acceptance');

select * from finish();
rollback;
