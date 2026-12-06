-- Investor settings (B7): KYC submission rules and payout wallet changes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- K is the investor under test. R referred K; K referred Q.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-00000000000b',
   'authenticated', 'authenticated', 'kyc-k@test.dev', 'x', '{}', '{"full_name":"Kay Tester"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-00000000000c',
   'authenticated', 'authenticated', 'kyc-r@test.dev', 'x', '{}', '{"full_name":"Ray Referrer"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-00000000000d',
   'authenticated', 'authenticated', 'kyc-q@test.dev', 'x', '{}', '{"full_name":"Quinn Referee"}', now(), now());

update public.profiles set referred_by = 'aaaaaaaa-0000-0000-0000-00000000000c'
where id = 'aaaaaaaa-0000-0000-0000-00000000000b';
update public.profiles set referred_by = 'aaaaaaaa-0000-0000-0000-00000000000b'
where id = 'aaaaaaaa-0000-0000-0000-00000000000d';
update public.profiles
set payout_coin = 'USDT', payout_network = 'TRC20', payout_wallet_address = 'TRefererWa11etAddressXXXXXXXXXXXXX'
where id = 'aaaaaaaa-0000-0000-0000-00000000000c';
update public.profiles
set payout_coin = 'USDC', payout_network = 'ERC20', payout_wallet_address = '0x1111111111111111111111111111111111111111'
where id = 'aaaaaaaa-0000-0000-0000-00000000000d';

insert into storage.objects (bucket_id, name) values
  ('kyc-docs', 'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg'),
  ('kyc-docs', 'aaaaaaaa-0000-0000-0000-00000000000b/back.jpg'),
  ('kyc-docs', 'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg'),
  ('kyc-docs', 'aaaaaaaa-0000-0000-0000-00000000000c/front.jpg');

-- ---- address shapes ---------------------------------------------------------
select ok(public.payout_address_valid('TRC20', 'TRefererWa11etAddressXXXXXXXXXXXXX'), 'a TRON address passes');
select ok(not public.payout_address_valid('TRC20', '0x1111111111111111111111111111111111111111'),
  'an EVM address is not a TRON address');
select ok(public.payout_address_valid('ERC20', '0xAbCdEf1111111111111111111111111111111111'), 'an EVM address passes');
select ok(not public.payout_address_valid('ERC20', '0x123'), 'a short EVM address fails');

-- ---- KYC --------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select throws_like($$select public.submit_kyc('Kay Tester', (current_date - interval '17 years')::date, 'NG',
  'PASSPORT', 'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg', null, 'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg')$$,
  '%AX422%18 or older%', 'applicants must be adults');

select throws_like($$select public.submit_kyc('Kay Tester', '1990-05-01', 'NG', 'NATIONAL_ID',
  'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg', null, 'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg')$$,
  '%AX422%back of your ID%', 'non-passport IDs need the back');

select throws_like($$select public.submit_kyc('Kay Tester', '1990-05-01', 'NG', 'PASSPORT',
  'aaaaaaaa-0000-0000-0000-00000000000c/front.jpg', null, 'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg')$$,
  '%AX422%did not upload%', 'another user''s file cannot be submitted');

select throws_like($$select public.submit_kyc('Kay Tester', '1990-05-01', 'NG', 'PASSPORT',
  'aaaaaaaa-0000-0000-0000-00000000000b/missing.jpg', null, 'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg')$$,
  '%AX422%did not upload%', 'a path that was never uploaded is rejected');

select throws_like($$select public.submit_kyc('Kay Tester', '1990-05-01', 'NG', 'PASSPORT',
  'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg', null, 'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg')$$,
  '%AX422%separate image%', 'the same file cannot be used twice');

select isnt(public.submit_kyc('  Kay   Tester ', '1990-05-01', 'NG', 'PASSPORT',
  'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg', 'aaaaaaaa-0000-0000-0000-00000000000b/back.jpg',
  'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg'), null, 'a valid passport submission is accepted');

select results_eq($$select legal_full_name, back_doc_path is null, status::text from public.kyc_submissions
                    where user_id = 'aaaaaaaa-0000-0000-0000-00000000000b'$$,
  $$values ('Kay Tester'::text, true, 'PENDING'::text)$$,
  'the name is normalised and a passport stores no back image');
select is((select kyc_status::text from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000b'),
  'PENDING', 'the profile shows KYC pending');

select throws_like($$select public.submit_kyc('Kay Tester', '1990-05-01', 'NG', 'PASSPORT',
  'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg', null, 'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg')$$,
  '%AX409%being reviewed%', 'only one submission can be pending');

-- Admin rejects (B9 will do this through its own RPC).
reset role;
update public.kyc_submissions set status = 'REJECTED', reviewed_at = now(), rejection_reason = 'Blurry photo'
where user_id = 'aaaaaaaa-0000-0000-0000-00000000000b';
update public.profiles set kyc_status = 'REJECTED', kyc_rejection_reason = 'Blurry photo'
where id = 'aaaaaaaa-0000-0000-0000-00000000000b';
set local role authenticated;

select lives_ok($$select public.submit_kyc('Kay Tester', '1990-05-01', 'NG', 'NATIONAL_ID',
  'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg', 'aaaaaaaa-0000-0000-0000-00000000000b/back.jpg',
  'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg')$$, 'a rejected applicant can resubmit');
select results_eq($$select kyc_status::text, kyc_rejection_reason from public.profiles
                    where id = 'aaaaaaaa-0000-0000-0000-00000000000b'$$,
  $$values ('PENDING'::text, null::text)$$, 'resubmitting clears the rejection reason');

reset role;
update public.profiles set kyc_status = 'APPROVED' where id = 'aaaaaaaa-0000-0000-0000-00000000000b';
set local role authenticated;
select throws_like($$select public.submit_kyc('Kay Tester', '1990-05-01', 'NG', 'PASSPORT',
  'aaaaaaaa-0000-0000-0000-00000000000b/front.jpg', null, 'aaaaaaaa-0000-0000-0000-00000000000b/selfie.jpg')$$,
  '%AX409%already verified%', 'a verified investor cannot submit again');

-- ---- payout wallet ------------------------------------------------------------
select throws_like($$select public.change_payout_wallet('USDT', 'BEP20', '0x2222222222222222222222222222222222222222')$$,
  '%AX422%available payout networks%', 'only enabled networks can be used');
select throws_like($$select public.change_payout_wallet('USDT', 'TRC20', '0x2222222222222222222222222222222222222222')$$,
  '%AX422%not a valid TRC20 address%', 'the address must match the network');
select throws_like($$select public.change_payout_wallet('USDT', 'TRC20', 'TRefererWa11etAddressXXXXXXXXXXXXX')$$,
  '%AX409%linked to yours by referral%', 'the referrer''s wallet is blocked');
select throws_like($$select public.change_payout_wallet('USDC', 'ERC20', '0x1111111111111111111111111111111111111111')$$,
  '%AX409%linked to yours by referral%', 'a referee''s wallet is blocked, case-insensitively');

select ok((select u between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
           from (select public.change_payout_wallet('USDT', 'TRC20', ' TKayWa11etAddressForTestsXXXXXXXXX ') as u offset 0) x),
  'a valid wallet is saved with a 24 h withdrawal lockout');
select results_eq($$select payout_coin, payout_network, payout_wallet_address from public.profiles
                    where id = 'aaaaaaaa-0000-0000-0000-00000000000b'$$,
  $$values ('USDT'::text, 'TRC20'::text, 'TKayWa11etAddressForTestsXXXXXXXXX'::text)$$,
  'the trimmed address is stored');

reset role;
select results_eq($$select n.type, e.template, e.to_email from public.notifications n
                    join public.email_outbox e on e.user_id = n.user_id
                    where n.user_id = 'aaaaaaaa-0000-0000-0000-00000000000b'
                      and n.type = 'PAYOUT_WALLET_CHANGED' and e.template = 'payout_wallet_changed'$$,
  $$values ('PAYOUT_WALLET_CHANGED'::text, 'payout_wallet_changed'::text, 'kyc-k@test.dev'::text)$$,
  'an in-app notice and a security email are queued');
set local role authenticated;

select throws_like($$select public.change_payout_wallet('USDT', 'TRC20', 'TKayWa11etAddressForTestsXXXXXXXXX')$$,
  '%AX409%already your payout wallet%', 'saving the same wallet again is refused');

reset role;
insert into public.withdrawals (user_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
                                payout_coin, payout_network, destination_wallet)
values ('aaaaaaaa-0000-0000-0000-00000000000b', 'CYCLE_PROFIT', 50, 1, 49, 'USDT', 'TRC20',
        'TKayWa11etAddressForTestsXXXXXXXXX');
set local role authenticated;
select throws_like($$select public.change_payout_wallet('USDC', 'ERC20', '0x3333333333333333333333333333333333333333')$$,
  '%AX409%payout in progress%', 'the wallet is locked while a payout is pending');

reset role;
set local role anon;
select throws_ok($$select public.change_payout_wallet('USDC', 'ERC20', '0x3333333333333333333333333333333333333333')$$,
  '42501', null, 'anonymous users cannot change wallets');

select * from finish();
rollback;
