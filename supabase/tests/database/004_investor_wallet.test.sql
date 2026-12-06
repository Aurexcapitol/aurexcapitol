-- Investor wallet (B7): withdrawal eligibility, fee/net maths, ledger rows,
-- one pending payout, and capital exit with its 24 h cancellation window.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '88888888-0000-0000-0000-000000000001',
        'authenticated', 'authenticated', 'wal@test.dev', 'x', '{}', '{"full_name":"Wal Let"}', now(), now());

insert into public.investments (user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days, withdrawable_balance_usd)
values ('88888888-0000-0000-0000-000000000001', (select id from public.packages where name = 'Growth'),
        5000, 12, 30, 10, 600);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"88888888-0000-0000-0000-000000000001","role":"authenticated"}', true);

select throws_like($$select public.request_withdrawal(100)$$, '%AX403%identity%',
  'withdrawals need approved identity verification');

reset role;
update public.profiles set kyc_status = 'APPROVED' where id = '88888888-0000-0000-0000-000000000001';
set local role authenticated;

select throws_like($$select public.request_withdrawal(100)$$, '%AX422%payout wallet%',
  'withdrawals need a payout wallet');

reset role;
update public.profiles
set payout_coin = 'USDT', payout_network = 'TRC20',
    payout_wallet_address = 'TWalletAddressForTests000000001', wallet_unlocked_at = now() + interval '3 hours'
where id = '88888888-0000-0000-0000-000000000001';
set local role authenticated;

select throws_like($$select public.request_withdrawal(100)$$, '%AX423%24 hours%',
  'a recent wallet change blocks withdrawals for 24 h');

reset role;
update public.profiles set wallet_unlocked_at = now() - interval '1 hour'
where id = '88888888-0000-0000-0000-000000000001';
set local role authenticated;

select throws_like($$select public.request_withdrawal(19.99)$$, '%AX422%minimum withdrawal is $20.00%',
  'the minimum withdrawal applies');
select throws_like($$select public.request_withdrawal(600.01)$$, '%AX422%more than your withdrawable%',
  'cannot withdraw more than the withdrawable balance');

select isnt(public.request_withdrawal(250), null, 'an eligible withdrawal is accepted');

select results_eq($$select gross_usd_amount, network_fee_usd, net_usd_amount, status::text, destination_wallet
                    from public.withdrawals where user_id = '88888888-0000-0000-0000-000000000001'$$,
  $$values (250.00::numeric(18,2), 1.00::numeric(18,2), 249.00::numeric(18,2), 'PENDING', 'TWalletAddressForTests000000001')$$,
  'the flat network fee is deducted and the whitelisted wallet is used');

select is((select withdrawable_balance_usd from public.investments
           where user_id = '88888888-0000-0000-0000-000000000001'), 350.00::numeric(18,2),
  'the amount leaves the withdrawable balance');

select results_eq($$select bucket::text, direction::text, amount_usd, balance_after_usd, event_type::text
                    from public.ledger_transactions where user_id = '88888888-0000-0000-0000-000000000001'$$,
  $$values ('WITHDRAWABLE', 'DEBIT', 250.00::numeric(18,2), 350.00::numeric(18,2), 'WITHDRAWAL_REQUESTED')$$,
  'a matching ledger debit is written');

select throws_like($$select public.request_withdrawal(50)$$, '%AX409%',
  'only one withdrawal can be pending at a time');

-- ---- capital exit ------------------------------------------------------------
select ok((select u between now() + interval '9 days 23 hours' and now() + interval '10 days 1 hour'
           from (select public.request_capital_exit() as u offset 0) x),
  'the exit unlocks after the locked notice period');
select is((select status::text from public.investments where user_id = '88888888-0000-0000-0000-000000000001'),
  'EXIT_PENDING', 'the investment moves to exit pending');
select throws_like($$select public.request_capital_exit()$$, '%AX409%already%',
  'an exit cannot be requested twice');
select lives_ok($$select public.cancel_capital_exit()$$, 'the exit can be cancelled within 24 h');
select results_eq($$select status::text, exit_requested_at is null, exit_unlocks_at is null
                    from public.investments where user_id = '88888888-0000-0000-0000-000000000001'$$,
  $$values ('ACTIVE', true, true)$$, 'cancelling restores the active investment');

select public.request_capital_exit();
reset role;
update public.investments set exit_requested_at = now() - interval '25 hours'
where user_id = '88888888-0000-0000-0000-000000000001';
set local role authenticated;
select throws_like($$select public.cancel_capital_exit()$$, '%AX423%window has closed%',
  'after 24 h the exit can no longer be cancelled');

select throws_ok($$update public.investments set status = 'ACTIVE'$$, '42501', null,
  'investors cannot change their investment directly');

select * from finish();
rollback;
