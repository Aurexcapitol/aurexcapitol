-- Admin operations (B9): approvals, payouts, KYC review, global controls,
-- manual adjustments and the overview, all gated on ADMIN + aal2.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-00000000000a',
   'authenticated', 'authenticated', 'adm-a@test.dev', 'x', '{}', '{"full_name":"Ana Active"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-00000000000b',
   'authenticated', 'authenticated', 'adm-b@test.dev', 'x', '{}', '{"full_name":"Ben New"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-0000000000ad',
   'authenticated', 'authenticated', 'adm-admin@test.dev', 'x', '{}', '{"full_name":"Ada Admin"}', now(), now());
update public.profiles set role = 'ADMIN' where id = 'eeeeeeee-0000-0000-0000-0000000000ad';
update public.profiles set kyc_status = 'PENDING' where id = 'eeeeeeee-0000-0000-0000-00000000000b';

insert into public.packages (id, name, min_deposit, max_deposit, cycle_days, target_return_pct, exit_notice_days)
values ('eeeeeeee-1111-0000-0000-000000000001', 'T-Starter', 100, 5000, 30, 10, 7),
       ('eeeeeeee-1111-0000-0000-000000000002', 'T-Growth', 1000, 50000, 30, 12, 10);

insert into public.investments (id, user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days, active_days_completed,
                                current_cycle_number, accrued_cycle_profit_usd, withdrawable_balance_usd)
values ('eeeeeeee-2222-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-00000000000a',
        'eeeeeeee-1111-0000-0000-000000000001', 1000, 10, 30, 7, 26, 1, 40, 10);

insert into public.risk_acceptances (id, user_id, package_id, terms_version) values
  ('eeeeeeee-3333-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-1111-0000-0000-000000000002', 'v'),
  ('eeeeeeee-3333-0000-0000-00000000000b', 'eeeeeeee-0000-0000-0000-00000000000b', 'eeeeeeee-1111-0000-0000-000000000001', 'v');

insert into public.deposits (id, user_id, package_id, deposit_type, risk_acceptance_id, coin_symbol, network,
                             claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid)
values
  ('eeeeeeee-4444-0000-0000-00000000000a', 'eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-1111-0000-0000-000000000002',
   'UPGRADE_TOPUP', 'eeeeeeee-3333-0000-0000-00000000000a', 'USDT', 'TRC20', 500, 500, 1, 'STABLE_PEG', 'adm-topup-tx-000001'),
  ('eeeeeeee-4444-0000-0000-00000000000b', 'eeeeeeee-0000-0000-0000-00000000000b', 'eeeeeeee-1111-0000-0000-000000000001',
   'INITIAL', 'eeeeeeee-3333-0000-0000-00000000000b', 'USDT', 'TRC20', 1000, 1000, 1, 'STABLE_PEG', 'adm-initial-tx-00001');

insert into public.withdrawals (id, user_id, investment_id, withdrawal_type, gross_usd_amount, network_fee_usd,
                                net_usd_amount, payout_coin, payout_network, destination_wallet)
values
  ('eeeeeeee-5555-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-2222-0000-0000-00000000000a',
   'CYCLE_PROFIT', 25, 1, 24, 'USDT', 'TRC20', 'TAdminTestWa11etAddressXXXXXXXXXXX');

insert into public.kyc_submissions (id, user_id, legal_full_name, dob, country, id_type, front_doc_path, selfie_doc_path)
values ('eeeeeeee-6666-0000-0000-00000000000b', 'eeeeeeee-0000-0000-0000-00000000000b', 'Ben New', '1990-01-01',
        'NG', 'PASSPORT', 'eeeeeeee-0000-0000-0000-00000000000b/front.png', 'eeeeeeee-0000-0000-0000-00000000000b/selfie.png');

insert into public.tickets (id, user_id, category, subject)
values ('eeeeeeee-7777-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-00000000000a', 'OTHER', 'Admin test ticket');

set local role authenticated;

-- ---- access -------------------------------------------------------------------
select pg_temp.act_as('eeeeeeee-0000-0000-0000-00000000000a', 'aal2');
select throws_like($$select public.admin_approve_deposit('eeeeeeee-4444-0000-0000-00000000000b', 1000)$$,
  '%AX403%', 'an investor cannot approve deposits');
select throws_like($$select public.admin_overview()$$, '%AX403%', 'an investor cannot read the overview');

select pg_temp.act_as('eeeeeeee-0000-0000-0000-0000000000ad', 'aal1');
select throws_like($$select public.admin_approve_deposit('eeeeeeee-4444-0000-0000-00000000000b', 1000)$$,
  '%AX403%two-factor%', 'an admin without a TOTP session cannot approve');

select pg_temp.act_as('eeeeeeee-0000-0000-0000-0000000000ad', 'aal2');

-- ---- initial deposit ------------------------------------------------------------
select throws_like($$select public.admin_approve_deposit('eeeeeeee-4444-0000-0000-00000000000b', 100)$$,
  '%AX422%far from%', 'a confirmed amount far from the claim is refused');

select isnt(public.admin_approve_deposit('eeeeeeee-4444-0000-0000-00000000000b', 998.5), null,
  'an initial deposit is approved');
select results_eq(
  $$select status::text, principal_usd, locked_target_return_pct, locked_cycle_days, locked_exit_notice_days,
           active_days_completed, current_cycle_number
    from public.investments where user_id = 'eeeeeeee-0000-0000-0000-00000000000b'$$,
  $$values ('ACTIVE'::text, 998.50::numeric(18,2), 10.000::numeric(7,3), 30, 7, 0, 1)$$,
  'the investment starts on the tier terms with the confirmed principal');
select results_eq(
  $$select status::text, confirmed_usd_amount, reviewed_by from public.deposits
    where id = 'eeeeeeee-4444-0000-0000-00000000000b'$$,
  $$values ('APPROVED'::text, 998.50::numeric(18,2), 'eeeeeeee-0000-0000-0000-0000000000ad'::uuid)$$,
  'the deposit records the confirmed amount and reviewer');
select results_eq(
  $$select bucket::text, direction::text, amount_usd, balance_after_usd, event_type::text from public.ledger_transactions
    where reference_id = 'eeeeeeee-4444-0000-0000-00000000000b'$$,
  $$values ('PRINCIPAL'::text, 'CREDIT'::text, 998.50::numeric(18,2), 998.50::numeric(18,2), 'DEPOSIT_APPROVED'::text)$$,
  'one principal credit is written to the ledger');
select throws_like($$select public.admin_approve_deposit('eeeeeeee-4444-0000-0000-00000000000b', 1000)$$,
  '%AX409%already approved%', 'a deposit cannot be approved twice');

-- ---- upgrade / top-up -----------------------------------------------------------
select isnt(public.admin_approve_deposit('eeeeeeee-4444-0000-0000-00000000000a', 500), null,
  'a top-up is approved');
select results_eq(
  $$select package_id, principal_usd, accrued_cycle_profit_usd, withdrawable_balance_usd,
           locked_target_return_pct, active_days_completed, current_cycle_number
    from public.investments where id = 'eeeeeeee-2222-0000-0000-00000000000a'$$,
  $$values ('eeeeeeee-1111-0000-0000-000000000002'::uuid, 1500.00::numeric(18,2), 0.00::numeric(18,2),
            50.00::numeric(18,2), 12.000::numeric(7,3), 0, 2)$$,
  'the top-up unlocks accrued profit, adds principal, switches tier and restarts the cycle');
select results_eq(
  $$select bucket::text, direction::text, amount_usd, event_type::text from public.ledger_transactions
    where reference_id = 'eeeeeeee-4444-0000-0000-00000000000a' order by seq$$,
  $$values ('ACCRUED_PROFIT'::text, 'DEBIT'::text, 40.00::numeric(18,2), 'UPGRADE_PROFIT_UNLOCK'::text),
           ('WITHDRAWABLE'::text, 'CREDIT'::text, 40.00::numeric(18,2), 'UPGRADE_PROFIT_UNLOCK'::text),
           ('PRINCIPAL'::text, 'CREDIT'::text, 500.00::numeric(18,2), 'TOPUP_APPROVED'::text)$$,
  'the upgrade writes the unlock and the principal credit');

-- ---- deposit rejection ----------------------------------------------------------
reset role;
insert into public.deposits (id, user_id, package_id, deposit_type, risk_acceptance_id, coin_symbol, network,
                             claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid)
values ('eeeeeeee-4444-0000-0000-0000000000a2', 'eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-1111-0000-0000-000000000002',
        'UPGRADE_TOPUP', 'eeeeeeee-3333-0000-0000-00000000000a', 'USDT', 'TRC20', 200, 200, 1, 'STABLE_PEG', 'adm-topup-tx-000002');
set local role authenticated;
select pg_temp.act_as('eeeeeeee-0000-0000-0000-0000000000ad', 'aal2');

select throws_like($$select public.admin_reject_deposit('eeeeeeee-4444-0000-0000-0000000000a2', 'no')$$,
  '%AX422%reason%', 'a rejection needs a reason');
select lives_ok($$select public.admin_reject_deposit('eeeeeeee-4444-0000-0000-0000000000a2', '  Not   found on-chain ')$$,
  'a deposit is rejected with a reason');
select is((select rejection_reason from public.deposits where id = 'eeeeeeee-4444-0000-0000-0000000000a2'),
  'Not found on-chain', 'the reason is stored tidied');
select is((select count(*)::int from public.ledger_transactions where reference_id = 'eeeeeeee-4444-0000-0000-0000000000a2'),
  0, 'a rejected deposit writes nothing to the ledger');

-- ---- payouts ----------------------------------------------------------------------
select throws_like($$select public.admin_mark_withdrawal_paid('eeeeeeee-5555-0000-0000-000000000001', 'short')$$,
  '%AX422%transaction hash%', 'a paid payout needs a real transaction hash');
select lives_ok($$select public.admin_mark_withdrawal_paid('eeeeeeee-5555-0000-0000-000000000001', ' 0xabc123def4567890 ')$$,
  'a payout is marked paid');
select results_eq(
  $$select status::text, outgoing_txid, reviewed_by from public.withdrawals where id = 'eeeeeeee-5555-0000-0000-000000000001'$$,
  $$values ('PAID'::text, '0xabc123def4567890'::text, 'eeeeeeee-0000-0000-0000-0000000000ad'::uuid)$$,
  'the payout records the hash and the admin');
select throws_like($$select public.admin_mark_withdrawal_paid('eeeeeeee-5555-0000-0000-000000000001', '0xabc123def4567890')$$,
  '%AX409%already paid%', 'a payout cannot be paid twice');

reset role;
insert into public.withdrawals (id, user_id, investment_id, withdrawal_type, gross_usd_amount, network_fee_usd,
                                net_usd_amount, payout_coin, payout_network, destination_wallet)
values
  ('eeeeeeee-5555-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-00000000000a', 'eeeeeeee-2222-0000-0000-00000000000a',
   'CYCLE_PROFIT', 30, 1, 29, 'USDT', 'TRC20', 'TAdminTestWa11etAddressXXXXXXXXXXX'),
  ('eeeeeeee-5555-0000-0000-000000000003', 'eeeeeeee-0000-0000-0000-00000000000b', null,
   'CAPITAL_EXIT', 40, 1, 39, 'USDT', 'TRC20', 'TOtherAdminWa11etAddressXXXXXXXXXX');
set local role authenticated;
select pg_temp.act_as('eeeeeeee-0000-0000-0000-0000000000ad', 'aal2');

select throws_like($$select public.admin_mark_withdrawal_paid('eeeeeeee-5555-0000-0000-000000000002', '0xABC123DEF4567890')$$,
  '%AX409%already recorded%', 'a transaction hash cannot be reused (case-insensitive)');
select lives_ok($$select public.admin_reject_withdrawal('eeeeeeee-5555-0000-0000-000000000002', 'Wallet flagged by the exchange')$$,
  'a profit payout is rejected');
select is((select withdrawable_balance_usd from public.investments where id = 'eeeeeeee-2222-0000-0000-00000000000a'),
  80.00::numeric(18,2), 'the rejected gross returns to withdrawable');
select results_eq(
  $$select bucket::text, direction::text, amount_usd, balance_after_usd, event_type::text from public.ledger_transactions
    where reference_id = 'eeeeeeee-5555-0000-0000-000000000002'$$,
  $$values ('WITHDRAWABLE'::text, 'CREDIT'::text, 30.00::numeric(18,2), 80.00::numeric(18,2), 'WITHDRAWAL_REJECTED_REFUND'::text)$$,
  'the refund is on the ledger');
select lives_ok($$select public.admin_reject_withdrawal('eeeeeeee-5555-0000-0000-000000000003', 'Destination needs re-verifying')$$,
  'a capital exit payout without a linked investment id still refunds to the investor''s investment');

-- ---- KYC --------------------------------------------------------------------------
select throws_like($$select public.admin_review_kyc('eeeeeeee-6666-0000-0000-00000000000b', false, null)$$,
  '%AX422%reason%', 'a KYC rejection needs a reason');
select lives_ok($$select public.admin_review_kyc('eeeeeeee-6666-0000-0000-00000000000b', true)$$, 'KYC is approved');
select results_eq(
  $$select kyc_status::text, kyc_rejection_reason from public.profiles where id = 'eeeeeeee-0000-0000-0000-00000000000b'$$,
  $$values ('APPROVED'::text, null::text)$$, 'the profile is verified');
select throws_like($$select public.admin_review_kyc('eeeeeeee-6666-0000-0000-00000000000b', false, 'Blurry photo')$$,
  '%AX409%already approved%', 'a reviewed submission cannot be reviewed again');

-- ---- tickets ------------------------------------------------------------------------
select lives_ok($$select public.admin_set_ticket_status('eeeeeeee-7777-0000-0000-000000000001', 'RESOLVED')$$,
  'an admin resolves a ticket');
select throws_ok($$update public.tickets set status = 'CLOSED' where id = 'eeeeeeee-7777-0000-0000-000000000001'$$,
  '42501', null, 'ticket status is only changed through the audited function');

-- ---- global controls ------------------------------------------------------------------
select throws_like($$select public.admin_set_multiplier(2.5)$$, '%AX422%between%', 'the multiplier is capped at 2.00x');
select lives_ok($$select public.admin_set_multiplier(1.25)$$, 'the multiplier is set');
select lives_ok($$select public.admin_set_profits_paused(true)$$, 'profits are paused');
select results_eq($$select profits_paused, daily_rate_multiplier from public.system_settings$$,
  $$values (true, 1.25::numeric(4,2))$$, 'both controls are saved');

-- ---- manual adjustment ------------------------------------------------------------------
select throws_like($$select public.admin_adjust_balance('eeeeeeee-0000-0000-0000-00000000000a', 'WITHDRAWABLE', 'DEBIT', 1000, 'Correct a duplicate credit')$$,
  '%AX422%more than%', 'a debit cannot take a bucket below zero');
select is(public.admin_adjust_balance('eeeeeeee-0000-0000-0000-00000000000a', 'WITHDRAWABLE', 'CREDIT', 5, 'Goodwill credit for delay'),
  85.00::numeric, 'a credit returns the new balance');
select results_eq(
  $$select event_type::text, note, created_by from public.ledger_transactions
    where user_id = 'eeeeeeee-0000-0000-0000-00000000000a' and event_type = 'ADMIN_ADJUSTMENT'$$,
  $$values ('ADMIN_ADJUSTMENT'::text, 'Goodwill credit for delay'::text, 'eeeeeeee-0000-0000-0000-0000000000ad'::uuid)$$,
  'the adjustment is on the ledger with its reason and author');

-- ---- audit + overview -----------------------------------------------------------------
select is((select count(*)::int from public.admin_actions where admin_id = 'eeeeeeee-0000-0000-0000-0000000000ad'),
  11, 'every admin change is in the audit log');
select ok((public.admin_overview() ->> 'active_principal')::numeric >= 2498.50,
  'the overview sums active principal');

select * from finish();
rollback;
