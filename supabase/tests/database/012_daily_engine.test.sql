-- B4 daily engine simulation: accrual, pause, multiplier, cycle sweeps,
-- referral commission, referrer exiting, exit maturity, failure + retry,
-- idempotency, and a full ledger reconciliation.
-- Rates (3-day cycle, 3% target = 1%/day): A 2000 -> 20/day, B 1000 -> 10/day,
-- C 500 -> 5/day. B and C were referred by A (5% commission).
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;
create or replace function pg_temp.inv(uid text) returns public.investments
language sql as $$ select * from public.investments where user_id = uid::uuid $$;
create or replace function pg_temp.d(n int) returns date
language sql as $$ select (now() at time zone 'utc')::date - n $$;

-- Isolate from any real runs.
delete from public.daily_profit_runs where run_date > pg_temp.d(30);
update public.system_settings
set profits_paused = false, daily_rate_multiplier = 1, referral_commission_pct = 5 where id;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-0000000000a1',
        'authenticated', 'authenticated', 'sim-a@test.dev', 'x', '{}', '{"full_name":"Sim A"}', now(), now()),
       ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-0000000000ad',
        'authenticated', 'authenticated', 'sim-admin@test.dev', 'x', '{}', '{}', now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', x.id, 'authenticated', 'authenticated', x.email, 'x', '{}',
       jsonb_build_object('referral_code', p.referral_code), now(), now()
from public.profiles p,
     (values ('cccccccc-0000-0000-0000-0000000000b2'::uuid, 'sim-b@test.dev'),
             ('cccccccc-0000-0000-0000-0000000000c3'::uuid, 'sim-c@test.dev')) x(id, email)
where p.id = 'cccccccc-0000-0000-0000-0000000000a1';
update public.profiles set role = 'ADMIN' where id = 'cccccccc-0000-0000-0000-0000000000ad';
update public.profiles set payout_coin = 'USDT', payout_network = 'TRC20',
  payout_wallet_address = 'TSimBWa11etXXXXXXXXXXXXXXXXXXXXXXX'
where id = 'cccccccc-0000-0000-0000-0000000000b2';

insert into public.packages (id, name, min_deposit, cycle_days, target_return_pct, exit_notice_days)
values ('cccccccc-1111-0000-0000-000000000001', 'T-Sim', 100, 3, 3, 2);
insert into public.investments (user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days, activated_at)
select u::uuid, 'cccccccc-1111-0000-0000-000000000001', amt, 3, 3, 2, now() - interval '40 days'
from (values ('cccccccc-0000-0000-0000-0000000000a1', 2000),
             ('cccccccc-0000-0000-0000-0000000000b2', 1000),
             ('cccccccc-0000-0000-0000-0000000000c3', 500)) v(u, amt);
insert into public.ledger_transactions (user_id, investment_id, bucket, direction, amount_usd,
                                        balance_after_usd, event_type)
select user_id, id, 'PRINCIPAL', 'CREDIT', principal_usd, principal_usd, 'DEPOSIT_APPROVED'
from public.investments where user_id::text like 'cccccccc-%';

-- ---- D15: first day ------------------------------------------------------------------
select is(public.run_daily_profits(pg_temp.d(15))->>'status', 'SUCCESS', 'day 1 runs');
select results_eq(
  $$select (pg_temp.inv(u)).accrued_cycle_profit_usd, (pg_temp.inv(u)).active_days_completed
    from unnest(array['cccccccc-0000-0000-0000-0000000000a1','cccccccc-0000-0000-0000-0000000000b2',
                      'cccccccc-0000-0000-0000-0000000000c3']) u$$,
  $$values (20.00::numeric(18,2), 1), (10.00, 1), (5.00, 1)$$,
  'each investor earns principal x 1% and completes a day');
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000a1')).pending_referral_usd, 0.75::numeric(18,2),
  'the referrer gets 5% of both referees'' profit');
select is((select count(*)::int from public.ledger_transactions
           where user_id = 'cccccccc-0000-0000-0000-0000000000a1' and event_type = 'REFERRAL_COMMISSION'
             and reference_id = 'cccccccc-0000-0000-0000-0000000000b2'), 1,
  'commission rows reference the referee');

select is((public.run_daily_profits(pg_temp.d(15))->>'already_done')::boolean, true,
  'running the same date again is refused');
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000a1')).accrued_cycle_profit_usd, 20.00::numeric(18,2),
  'and changes nothing');

-- ---- D14: paused -----------------------------------------------------------------------
update public.system_settings set profits_paused = true where id;
select is(public.run_daily_profits(pg_temp.d(14))->>'status', 'SKIPPED_PAUSED', 'a paused day is skipped');
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000b2')).active_days_completed, 1,
  'cycle timers stay frozen while paused');
select is((select status::text from public.daily_profit_runs where run_date = pg_temp.d(14)), 'SKIPPED_PAUSED',
  'the skip is recorded');

-- ---- D13: multiplier 2x ---------------------------------------------------------------
update public.system_settings set profits_paused = false, daily_rate_multiplier = 2 where id;
select public.run_daily_profits(pg_temp.d(13));
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000b2')).accrued_cycle_profit_usd, 30.00::numeric(18,2),
  'a 2x multiplier doubles the day''s profit');
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000a1')).pending_referral_usd, 2.25::numeric(18,2),
  'and the commission on it');
select is((select multiplier_used from public.daily_profit_runs where run_date = pg_temp.d(13)), 2.00::numeric(4,2),
  'the run records the multiplier it used');

-- ---- D12: third day ends the cycle -----------------------------------------------------
update public.system_settings set daily_rate_multiplier = 1 where id;
select is((public.run_daily_profits(pg_temp.d(12))->>'cycles_completed')::int >= 3, true, 'three cycles complete');
select results_eq(
  $$select i.accrued_cycle_profit_usd, i.pending_referral_usd, i.withdrawable_balance_usd,
           i.active_days_completed, i.current_cycle_number, i.principal_usd
    from public.investments i where user_id::text like 'cccccccc-%' order by user_id$$,
  $$values (0.00::numeric(18,2), 0.00::numeric(18,2), 83.00::numeric(18,2), 0, 2, 2000.00::numeric(18,2)),
           (0.00, 0.00, 40.00, 0, 2, 1000.00),
           (0.00, 0.00, 20.00, 0, 2, 500.00)$$,
  'cycle end sweeps profit and referral into withdrawable and rolls the principal over');
select is((select count(*)::int from public.ledger_transactions
           where user_id = 'cccccccc-0000-0000-0000-0000000000a1'
             and event_type = 'CYCLE_SWEEP_REFERRAL'), 2,
  'the referral sweep is a pending debit plus a withdrawable credit');
select ok(exists (select 1 from public.notifications
                  where user_id = 'cccccccc-0000-0000-0000-0000000000b2' and type = 'CYCLE_COMPLETED'),
  'the investor is told their cycle completed');
select ok(exists (select 1 from public.email_outbox
                  where user_id = 'cccccccc-0000-0000-0000-0000000000b2' and template = 'cycle_completed'),
  'with an email');
select is((select count(*)::int from public.notifications
           where user_id = 'cccccccc-0000-0000-0000-0000000000c3' and type <> 'CYCLE_COMPLETED'), 0,
  'daily profit itself is quiet (only the cycle end notifies)');

-- ---- D11: one more day, then A and B request exits ----------------------------------
select public.run_daily_profits(pg_temp.d(11));
update public.investments set status = 'EXIT_PENDING', exit_requested_at = now(),
  exit_unlocks_at = now() + interval '30 days'
where user_id = 'cccccccc-0000-0000-0000-0000000000a1';
update public.investments set status = 'EXIT_PENDING', exit_requested_at = now() - interval '3 days',
  exit_unlocks_at = pg_temp.d(11)::timestamp at time zone 'utc'
where user_id = 'cccccccc-0000-0000-0000-0000000000b2';

-- ---- D10: exiting referrer earns nothing; B matures -----------------------------------
select public.run_daily_profits(pg_temp.d(10));
select results_eq(
  $$select accrued_cycle_profit_usd, active_days_completed, pending_referral_usd
    from public.investments where user_id = 'cccccccc-0000-0000-0000-0000000000a1'$$,
  $$values (20.00::numeric(18,2), 1, 0.75::numeric(18,2))$$,
  'an exiting investor earns nothing and gets no new commission');
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000c3')).accrued_cycle_profit_usd, 10.00::numeric(18,2),
  'C keeps earning');
select results_eq(
  $$select withdrawal_type::text, status::text, gross_usd_amount, network_fee_usd, net_usd_amount
    from public.withdrawals where user_id = 'cccccccc-0000-0000-0000-0000000000b2'$$,
  $$values ('CAPITAL_EXIT', 'PENDING', 1010.00::numeric(18,2), 1.00::numeric(18,2), 1009.00::numeric(18,2))$$,
  'the matured exit pays principal plus this cycle''s profit, less the network fee');
select results_eq(
  $$select status::text, principal_usd, accrued_cycle_profit_usd, withdrawable_balance_usd
    from public.investments where user_id = 'cccccccc-0000-0000-0000-0000000000b2'$$,
  $$values ('CLOSED', 0.00::numeric(18,2), 0.00::numeric(18,2), 40.00::numeric(18,2))$$,
  'the investment closes; withdrawable profit stays available');
select ok(exists (select 1 from public.notifications
                  where user_id = 'cccccccc-0000-0000-0000-0000000000b2' and type = 'EXIT_MATURED'),
  'the investor is told the exit matured');

-- ---- D9: C matures with no payout wallet ----------------------------------------------
update public.investments set status = 'EXIT_PENDING', exit_requested_at = now() - interval '3 days',
  exit_unlocks_at = pg_temp.d(10)::timestamp at time zone 'utc'
where user_id = 'cccccccc-0000-0000-0000-0000000000c3';
select is((public.run_daily_profits(pg_temp.d(9))->>'exits_blocked')::int, 1,
  'an exit with no payout wallet is held');
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000c3')).status::text, 'EXIT_PENDING', 'and stays pending');
select ok(exists (select 1 from public.admin_alerts where kind = 'EXIT_BLOCKED_NO_WALLET'
                  and payload->>'user_email' = 'sim-c@test.dev'), 'operators are alerted');

-- ---- D8: a failing batch rolls back and is retried --------------------------------------
create function public.sim_boom() returns trigger language plpgsql as $$
begin raise exception 'simulated failure'; end $$;
create trigger sim_boom before insert on public.ledger_transactions
  for each row when (new.note = 'Run ' || to_char((now() at time zone 'utc')::date - 8, 'YYYY-MM-DD'))
  execute function public.sim_boom();
update public.investments set status = 'ACTIVE', exit_requested_at = null, exit_unlocks_at = null
where user_id = 'cccccccc-0000-0000-0000-0000000000c3';

select is(public.run_daily_profits(pg_temp.d(8))->>'status', 'FAILED', 'a failing batch reports FAILED');
select results_eq(
  $$select status::text, error from public.daily_profit_runs where run_date = pg_temp.d(8)$$,
  $$values ('FAILED', 'simulated failure')$$, 'the failure and its error are recorded');
select is((pg_temp.inv('cccccccc-0000-0000-0000-0000000000c3')).accrued_cycle_profit_usd, 10.00::numeric(18,2),
  'nothing from the failed batch is kept');
select ok(exists (select 1 from public.admin_alerts where kind = 'CRON_FAILED'
                  and payload->>'run_date' = pg_temp.d(8)::text), 'operators are paged');

drop trigger sim_boom on public.ledger_transactions;

set local role authenticated;
select pg_temp.act_as('cccccccc-0000-0000-0000-0000000000a1', 'aal2');
select throws_ok($$select public.run_daily_profits(current_date)$$, '42501', null,
  'investors cannot run the engine');
select throws_like($$select public.admin_run_profits(current_date)$$, '%AX403%',
  'nor the console retry');
select pg_temp.act_as('cccccccc-0000-0000-0000-0000000000ad', 'aal2');
select is(public.admin_run_profits(pg_temp.d(8))->>'status', 'SUCCESS', 'an admin retries the failed date');
select results_eq(
  $$select accrued_cycle_profit_usd, withdrawable_balance_usd, current_cycle_number
    from public.investments where user_id = 'cccccccc-0000-0000-0000-0000000000c3'$$,
  $$values (0.00::numeric(18,2), 35.00::numeric(18,2), 3)$$,
  'the day is credited once, completing C''s second cycle (20 + 15 withdrawable)');
select throws_like($$select public.admin_run_profits(pg_temp.d(8))$$, '%AX409%',
  'a completed date cannot be run again');
select throws_like($$select public.admin_run_profits(pg_temp.d(-1))$$, '%AX422%future%',
  'future dates are refused');
reset role;

-- ---- catch-up and reconciliation ------------------------------------------------------
select is((select array_agg(run_date) from public.profit_runs_due()),
          (select array_agg(g::date order by g) from generate_series(pg_temp.d(7), pg_temp.d(0), interval '1 day') g),
  'catch-up lists every date after the last completed run, oldest first');

select is((
  select count(*)::int from public.investments i,
    lateral (values ('PRINCIPAL'::public.ledger_bucket, i.principal_usd),
                    ('ACCRUED_PROFIT', i.accrued_cycle_profit_usd),
                    ('WITHDRAWABLE', i.withdrawable_balance_usd),
                    ('PENDING_REFERRAL', i.pending_referral_usd)) b(bucket, held)
  where i.user_id::text like 'cccccccc-%'
    and b.held <> coalesce((select sum(case when l.direction = 'CREDIT' then l.amount_usd else -l.amount_usd end)
                            from public.ledger_transactions l
                            where l.user_id = i.user_id and l.bucket = b.bucket), 0)
), 0, 'every balance equals the sum of its ledger rows');

select is((select array_agg(run_date) filter (where failed) from public.profit_runs_due()), null,
  'no due date is marked failed');

select * from finish();
rollback;
