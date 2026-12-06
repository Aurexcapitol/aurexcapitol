-- Notifications (B5): source-table triggers write in-app notices, queue
-- emails and Telegram alerts; the delivery queue claims, retries and gives up.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- The suite runs against the live local database; start from empty queues
-- (rolled back at the end).
delete from public.email_outbox;
delete from public.admin_alerts;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-00000000000a',
   'authenticated', 'authenticated', 'notify-a@test.dev', 'x', '{}', '{"full_name":"Nia Notify"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-00000000000b',
   'authenticated', 'authenticated', 'notify-b@test.dev', 'x', '{}', '{"full_name":"Ben Other"}', now(), now());

create temp table ids as
select (select id from public.packages where name = 'Growth') as growth;
grant select on ids to authenticated, service_role;

insert into public.risk_acceptances (id, user_id, package_id, terms_version)
values ('bbbbbbbb-1111-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000a',
        (select growth from ids), (select risk_terms_version from public.system_settings));

-- ---- deposit received -> approved ------------------------------------------
insert into public.deposits (id, user_id, package_id, deposit_type, risk_acceptance_id, coin_symbol, network,
                             claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid)
values ('bbbbbbbb-2222-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000a', (select growth from ids),
        'INITIAL', 'bbbbbbbb-1111-0000-0000-000000000001', 'USDT', 'TRC20', 1500, 1500, 1, 'STABLE_PEG',
        'NOTIFY-TXID-000000001');

select results_eq(
  $$select type, title from public.notifications where user_id = 'bbbbbbbb-0000-0000-0000-00000000000a'$$,
  $$values ('DEPOSIT_RECEIVED'::text, 'Deposit received'::text)$$,
  'a submitted deposit creates an in-app notice');
select results_eq(
  $$select template, to_email, (payload ->> 'usd')::numeric, payload ? 'link'
    from public.email_outbox where user_id = 'bbbbbbbb-0000-0000-0000-00000000000a'$$,
  $$values ('deposit_received'::text, 'notify-a@test.dev'::text, 1500::numeric, true)$$,
  'and queues the deposit-received email with its data and link');
select results_eq(
  $$select kind, payload ->> 'user_email', payload ->> 'txid' from public.admin_alerts$$,
  $$values ('NEW_DEPOSIT'::text, 'notify-a@test.dev'::text, 'NOTIFY-TXID-000000001'::text)$$,
  'and alerts the operators');

update public.deposits set status = 'APPROVED', reviewed_at = now(), confirmed_usd_amount = 1498.50
where id = 'bbbbbbbb-2222-0000-0000-000000000001';
select is((select body from public.notifications where type = 'DEPOSIT_APPROVED'
                                          and user_id = 'bbbbbbbb-0000-0000-0000-00000000000a'),
  '$1,498.50 is now in your principal on Growth. Profit accrues from the next 00:00 UTC run.',
  'approval notice uses the confirmed amount');
select is((select count(*)::int from public.email_outbox where template = 'deposit_approved'), 1,
  'approval queues one email');

-- ---- capital exit requested -> cancelled -------------------------------------
insert into public.investments (user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days, withdrawable_balance_usd)
values ('bbbbbbbb-0000-0000-0000-00000000000a', (select growth from ids), 1498.50, 12, 30, 10, 300);

update public.investments
set status = 'EXIT_PENDING', exit_requested_at = now(), exit_unlocks_at = now() + interval '10 days'
where user_id = 'bbbbbbbb-0000-0000-0000-00000000000a';
select ok(exists (select 1 from public.notifications where type = 'EXIT_REQUESTED'
                                          and user_id = 'bbbbbbbb-0000-0000-0000-00000000000a')
          and exists (select 1 from public.admin_alerts where kind = 'CAPITAL_EXIT_REQUESTED'),
  'an exit request notifies the investor and the operators');

update public.investments set status = 'ACTIVE', exit_requested_at = null, exit_unlocks_at = null
where user_id = 'bbbbbbbb-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.email_outbox where template = 'exit_cancelled'), 1,
  'cancelling the exit queues the cancellation email');

update public.investments set accrued_cycle_profit_usd = 5
where user_id = 'bbbbbbbb-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.notifications where user_id = 'bbbbbbbb-0000-0000-0000-00000000000a'), 4,
  'balance-only updates do not notify');

-- ---- withdrawal requested -> paid ----------------------------------------------
insert into public.withdrawals (id, user_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
                                payout_coin, payout_network, destination_wallet)
values ('bbbbbbbb-3333-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000a', 'CYCLE_PROFIT',
        100, 1, 99, 'USDT', 'TRC20', 'TNotifyWa11etAddressXXXXXXXXXabc123');
select ok(exists (select 1 from public.email_outbox where template = 'withdrawal_requested')
          and exists (select 1 from public.admin_alerts where kind = 'NEW_WITHDRAWAL'
                      and payload ->> 'wallet' = 'TNotifyWa11etAddressXXXXXXXXXabc123'),
  'a withdrawal request emails the investor and alerts the operators with the wallet');
select is((select body from public.notifications where type = 'WITHDRAWAL_REQUESTED'
                                          and user_id = 'bbbbbbbb-0000-0000-0000-00000000000a'),
  '$99.00 (after a $1.00 network fee) to your USDT TRC20 wallet ending abc123. Paid within 24–48 hours.',
  'the notice shows the net amount, fee and wallet tail');

update public.withdrawals set status = 'PAID', paid_at = now(), outgoing_txid = 'OUTGOING-TX-000001'
where id = 'bbbbbbbb-3333-0000-0000-000000000001';
select is((select payload ->> 'explorer_url' from public.email_outbox where template = 'withdrawal_paid'),
  'https://tronscan.org/#/transaction/OUTGOING-TX-000001', 'the paid email links the block explorer');

-- ---- capital exit matured (engine inserts the payout) ----------------------------
insert into public.withdrawals (user_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
                                payout_coin, payout_network, destination_wallet)
values ('bbbbbbbb-0000-0000-0000-00000000000a', 'CAPITAL_EXIT', 1500, 0, 1500, 'USDT', 'TRC20',
        'TNotifyWa11etAddressXXXXXXXXXabc123');
select ok(exists (select 1 from public.email_outbox where template = 'exit_matured')
          and exists (select 1 from public.admin_alerts where kind = 'EXIT_PAYOUT_DUE'),
  'a matured exit payout notifies both sides');

-- ---- KYC --------------------------------------------------------------------------
insert into public.kyc_submissions (id, user_id, legal_full_name, dob, country, id_type, front_doc_path, selfie_doc_path)
values ('bbbbbbbb-4444-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000a',
        'Nia Notify', '1990-01-01', 'NG', 'PASSPORT', 'x/front.jpg', 'x/selfie.jpg');
select ok(exists (select 1 from public.notifications where type = 'KYC_SUBMITTED'
                                          and user_id = 'bbbbbbbb-0000-0000-0000-00000000000a')
          and not exists (select 1 from public.email_outbox where template like 'kyc%'),
  'a KYC submission is acknowledged in-app only');
select is((select count(*)::int from public.admin_alerts where kind = 'KYC_SUBMITTED'), 1,
  'and alerts the operators');

update public.kyc_submissions set status = 'REJECTED', reviewed_at = now(), rejection_reason = 'Photo is blurry'
where id = 'bbbbbbbb-4444-0000-0000-000000000001';
select is((select payload ->> 'reason' from public.email_outbox where template = 'kyc_rejected'), 'Photo is blurry',
  'a KYC rejection emails the reason');

-- ---- payout wallet ------------------------------------------------------------------
update public.profiles set full_name = 'Nia N.' where id = 'bbbbbbbb-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.email_outbox where template = 'payout_wallet_changed'), 0,
  'unrelated profile edits send nothing');

-- ---- daily engine ---------------------------------------------------------------------
insert into public.daily_profit_runs (run_date, status, triggered_by, error)
values ('2026-01-01', 'FAILED', 'TIMER', 'boom');
select is((select payload ->> 'error' from public.admin_alerts where kind = 'CRON_FAILED'), 'boom',
  'a failed run pages the operators');

-- ---- reading and marking ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.notifications), 0, 'investors cannot see others'' notifications');
select is(public.mark_notifications_read(), 0, 'and cannot mark them read');

select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is(public.mark_notifications_read(array[(select id from public.notifications where type = 'DEPOSIT_RECEIVED')]),
  1, 'marking one notification read');
select is((select count(*)::int from public.notifications where read_at is null), 8,
  'leaves the rest unread');
select is(public.mark_notifications_read(), 8, 'marking all read');
select is((select count(*)::int from public.admin_alerts), 0, 'investors cannot see admin alerts');
select throws_ok($$select public.claim_email_outbox(5)$$, '42501', null, 'investors cannot claim the queue');

-- ---- delivery queue -----------------------------------------------------------------------
reset role;
set local role service_role;
select is((select count(*)::int from public.claim_email_outbox(100)), 8, 'the worker claims every due email');
select is((select count(*)::int from public.claim_email_outbox(100)), 0, 'claimed rows are not handed out twice');

select public.finish_email_outbox(id, 'SMTP timeout') from public.email_outbox where template = 'deposit_received';
select ok((select status = 'PENDING' and attempts = 1 and last_error = 'SMTP timeout'
                  and next_attempt_at between now() + interval '1 minute' and now() + interval '3 minutes'
           from public.email_outbox where template = 'deposit_received'),
  'a failure is retried later with backoff');

reset role;
update public.email_outbox set status = 'SENDING', attempts = 4 where template = 'deposit_approved';
set local role service_role;
select public.finish_email_outbox(id, 'mailbox full') from public.email_outbox where template = 'deposit_approved';
select is((select status::text from public.email_outbox where template = 'deposit_approved'), 'FAILED',
  'after 3 retries the email is marked failed');

select public.finish_email_outbox(id) from public.email_outbox where template = 'withdrawal_paid';
select ok((select status = 'SENT' and sent_at is not null from public.email_outbox where template = 'withdrawal_paid'),
  'a delivered email is marked sent');

select * from finish();
rollback;
