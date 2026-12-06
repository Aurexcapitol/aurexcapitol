-- =============================================================================
-- B4 · Daily profit & cycle sweep engine (spec 2.3, 2.4, 2.5, 2.13, 3.4, 3.9)
--
--   run_daily_profits(date, trigger)  one batch for one UTC date; idempotent
--   profit_runs_due()                 dates the catch-up should run, in order
--   admin_run_profits(date)           manual run / retry from the console
--
-- A batch for run date D is the 00:00 UTC run that opens day D:
--   1. Paused -> SKIPPED_PAUSED. Nothing is credited and cycle timers do not move.
--   2. Accrual: every ACTIVE investment activated before D 00:00 UTC earns
--        round(principal * locked_pct / locked_cycle_days * multiplier / 100, 2)
--      into ACCRUED_PROFIT and completes one active day. EXIT_PENDING earns nothing.
--      Its referrer, if their own investment is ACTIVE (not exiting), gets
--      referral_commission_pct of that profit on PENDING_REFERRAL
--      (reference_id = the referee's profile id, contract from 0900).
--   3. Cycle end: when active days reach the locked cycle length, accrued profit
--      and pending referral move to WITHDRAWABLE, the day count resets and the
--      principal rolls into the next cycle.
--   4. Exit maturity: EXIT_PENDING whose notice ended by D 00:00 UTC releases
--      principal + this cycle's accrued profit as a PENDING CAPITAL_EXIT payout
--      (less the payout network's flat fee); pending referral moves to
--      WITHDRAWABLE; the investment closes.
-- Every balance move writes a ledger row. All of it is one transaction: a
-- failure rolls the batch back and records FAILED (which pages the operators).
-- =============================================================================

create or replace function public.run_daily_profits(
  p_run_date date,
  p_trigger public.run_trigger default 'TIMER'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'utc')::date;
  cutoff timestamptz := p_run_date::timestamp at time zone 'utc';
  existing public.daily_profit_runs;
  s public.system_settings;
  inv record;
  profit numeric(18, 2);
  commission numeric(18, 2);
  bal numeric(18, 2);
  ref_inv uuid;
  acc numeric(18, 2);
  refbal numeric(18, 2);
  w numeric(18, 2);
  fee numeric(18, 2);
  gross numeric(18, 2);
  wid uuid;
  prof public.profiles;
  note text := 'Run ' || to_char(p_run_date, 'YYYY-MM-DD');
  n_users integer := 0;
  n_cycles integer := 0;
  n_exits integer := 0;
  n_blocked integer := 0;
  t_profit numeric(18, 2) := 0;
  t_ref numeric(18, 2) := 0;
  err text;
begin
  if p_run_date is null or p_run_date > today then
    raise exception 'AX422: a run date cannot be in the future';
  end if;

  -- One batch at a time, whoever triggers it (timer, catch-up, cron, admin).
  perform pg_advisory_xact_lock(hashtextextended('daily-profit-run', 0));

  select * into existing from public.daily_profit_runs where run_date = p_run_date for update;
  if found and existing.status <> 'FAILED' then
    return jsonb_build_object('run_date', p_run_date, 'status', existing.status, 'already_done', true);
  end if;

  select * into s from public.system_settings where id;

  if s.profits_paused then
    insert into public.daily_profit_runs (run_date, status, triggered_by, multiplier_used, finished_at)
    values (p_run_date, 'SKIPPED_PAUSED', p_trigger, s.daily_rate_multiplier, now())
    on conflict (run_date) do update
      set status = 'SKIPPED_PAUSED', triggered_by = excluded.triggered_by,
          multiplier_used = excluded.multiplier_used, error = null,
          started_at = now(), finished_at = now();
    return jsonb_build_object('run_date', p_run_date, 'status', 'SKIPPED_PAUSED');
  end if;

  insert into public.daily_profit_runs (run_date, status, triggered_by, multiplier_used)
  values (p_run_date, 'RUNNING', p_trigger, s.daily_rate_multiplier)
  on conflict (run_date) do update
    set status = 'RUNNING', triggered_by = excluded.triggered_by,
        multiplier_used = excluded.multiplier_used, error = null,
        users_credited = 0, total_profit_usd = 0, total_referral_usd = 0,
        cycles_completed = 0, exits_matured = 0, started_at = now(), finished_at = null;

  begin
    -- 2. Accrual ---------------------------------------------------------------
    for inv in
      select i.*, p.referred_by
      from public.investments i
      join public.profiles p on p.id = i.user_id
      where i.status = 'ACTIVE' and i.activated_at < cutoff and i.principal_usd > 0
      order by i.id
      for update of i
    loop
      profit := round(inv.principal_usd * inv.locked_target_return_pct / inv.locked_cycle_days
                      * s.daily_rate_multiplier / 100, 2);

      update public.investments
      set accrued_cycle_profit_usd = accrued_cycle_profit_usd + profit,
          active_days_completed = active_days_completed + 1
      where id = inv.id
      returning accrued_cycle_profit_usd into bal;

      if profit > 0 then
        insert into public.ledger_transactions (
          user_id, investment_id, bucket, direction, amount_usd, balance_after_usd, event_type, note
        ) values (inv.user_id, inv.id, 'ACCRUED_PROFIT', 'CREDIT', profit, bal, 'DAILY_PROFIT', note);
        n_users := n_users + 1;
        t_profit := t_profit + profit;

        commission := round(profit * s.referral_commission_pct / 100, 2);
        if inv.referred_by is not null and commission > 0 then
          update public.investments
          set pending_referral_usd = pending_referral_usd + commission
          where user_id = inv.referred_by and status = 'ACTIVE'
          returning id, pending_referral_usd into ref_inv, refbal;
          if found then
            insert into public.ledger_transactions (
              user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
              event_type, reference_id, note
            ) values (
              inv.referred_by, ref_inv, 'PENDING_REFERRAL', 'CREDIT', commission, refbal,
              'REFERRAL_COMMISSION', inv.user_id, note
            );
            t_ref := t_ref + commission;
          end if;
        end if;
      end if;
    end loop;

    -- 3. Cycle end ---------------------------------------------------------------
    for inv in
      select * from public.investments
      where status = 'ACTIVE' and active_days_completed >= locked_cycle_days
      order by id
      for update
    loop
      acc := inv.accrued_cycle_profit_usd;
      refbal := inv.pending_referral_usd;
      w := inv.withdrawable_balance_usd;

      if acc > 0 then
        w := w + acc;
        insert into public.ledger_transactions (
          user_id, investment_id, bucket, direction, amount_usd, balance_after_usd, event_type, note
        ) values
          (inv.user_id, inv.id, 'ACCRUED_PROFIT', 'DEBIT', acc, 0, 'CYCLE_SWEEP_PROFIT', note),
          (inv.user_id, inv.id, 'WITHDRAWABLE', 'CREDIT', acc, w, 'CYCLE_SWEEP_PROFIT', note);
      end if;
      if refbal > 0 then
        w := w + refbal;
        insert into public.ledger_transactions (
          user_id, investment_id, bucket, direction, amount_usd, balance_after_usd, event_type, note
        ) values
          (inv.user_id, inv.id, 'PENDING_REFERRAL', 'DEBIT', refbal, 0, 'CYCLE_SWEEP_REFERRAL', note),
          (inv.user_id, inv.id, 'WITHDRAWABLE', 'CREDIT', refbal, w, 'CYCLE_SWEEP_REFERRAL', note);
      end if;

      update public.investments
      set accrued_cycle_profit_usd = 0, pending_referral_usd = 0, withdrawable_balance_usd = w,
          active_days_completed = 0, current_cycle_number = current_cycle_number + 1
      where id = inv.id;

      perform public.notify(
        inv.user_id, 'CYCLE_COMPLETED',
        format('Cycle %s complete', inv.current_cycle_number),
        format('%s moved to your withdrawable balance%s. Your principal of %s rolls into cycle %s.',
               public.fmt_usd(acc + refbal),
               case when refbal > 0 then format(' (including %s referral commission)', public.fmt_usd(refbal)) else '' end,
               public.fmt_usd(inv.principal_usd), inv.current_cycle_number + 1),
        '/dashboard/withdrawals', 'cycle_completed',
        jsonb_build_object('cycle', inv.current_cycle_number, 'profit', acc, 'referral', refbal,
                           'withdrawable', w, 'principal', inv.principal_usd));
      n_cycles := n_cycles + 1;
    end loop;

    -- 4. Exit maturity -------------------------------------------------------------
    for inv in
      select * from public.investments
      where status = 'EXIT_PENDING' and exit_unlocks_at <= cutoff
      order by id
      for update
    loop
      select * into prof from public.profiles where id = inv.user_id;
      if prof.payout_wallet_address is null or prof.payout_coin is null or prof.payout_network is null then
        -- Nowhere to send it: stays EXIT_PENDING and the operators are told every run.
        perform public.alert_admins('EXIT_BLOCKED_NO_WALLET', inv.user_id, jsonb_build_object(
          'principal', inv.principal_usd, 'unlocked_at', inv.exit_unlocks_at, 'run_date', p_run_date));
        n_blocked := n_blocked + 1;
        continue;
      end if;

      gross := inv.principal_usd + inv.accrued_cycle_profit_usd;
      if gross <= 0 then
        update public.investments set status = 'CLOSED', closed_at = now() where id = inv.id;
        continue;
      end if;
      select coalesce(max(flat_fee_usd), 0) into fee from public.payout_networks
      where coin_symbol = prof.payout_coin and network = prof.payout_network;
      if fee >= gross then
        fee := 0;
      end if;

      insert into public.withdrawals (
        user_id, investment_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
        payout_coin, payout_network, destination_wallet
      ) values (
        inv.user_id, inv.id, 'CAPITAL_EXIT', gross, fee, gross - fee,
        prof.payout_coin, prof.payout_network, prof.payout_wallet_address
      )
      returning id into wid;

      if inv.principal_usd > 0 then
        insert into public.ledger_transactions (
          user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
          event_type, reference_id, note
        ) values (inv.user_id, inv.id, 'PRINCIPAL', 'DEBIT', inv.principal_usd, 0,
                  'CAPITAL_EXIT_RELEASE', wid, note);
      end if;
      if inv.accrued_cycle_profit_usd > 0 then
        insert into public.ledger_transactions (
          user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
          event_type, reference_id, note
        ) values (inv.user_id, inv.id, 'ACCRUED_PROFIT', 'DEBIT', inv.accrued_cycle_profit_usd, 0,
                  'CAPITAL_EXIT_RELEASE', wid, note);
      end if;

      w := inv.withdrawable_balance_usd;
      if inv.pending_referral_usd > 0 then
        w := w + inv.pending_referral_usd;
        insert into public.ledger_transactions (
          user_id, investment_id, bucket, direction, amount_usd, balance_after_usd, event_type, note
        ) values
          (inv.user_id, inv.id, 'PENDING_REFERRAL', 'DEBIT', inv.pending_referral_usd, 0, 'CYCLE_SWEEP_REFERRAL', note),
          (inv.user_id, inv.id, 'WITHDRAWABLE', 'CREDIT', inv.pending_referral_usd, w, 'CYCLE_SWEEP_REFERRAL', note);
      end if;

      update public.investments
      set principal_usd = 0, accrued_cycle_profit_usd = 0, pending_referral_usd = 0,
          withdrawable_balance_usd = w, active_days_completed = 0,
          status = 'CLOSED', closed_at = now()
      where id = inv.id;
      n_exits := n_exits + 1;
    end loop;

    update public.daily_profit_runs
    set status = 'SUCCESS', users_credited = n_users, total_profit_usd = t_profit,
        total_referral_usd = t_ref, cycles_completed = n_cycles, exits_matured = n_exits,
        finished_at = now()
    where run_date = p_run_date;
  exception when others then
    -- Everything in this block is rolled back; only the FAILED record remains.
    get stacked diagnostics err = message_text;
    update public.daily_profit_runs
    set status = 'FAILED', error = left(err, 500), finished_at = now()
    where run_date = p_run_date;
    return jsonb_build_object('run_date', p_run_date, 'status', 'FAILED', 'error', err);
  end;

  return jsonb_build_object(
    'run_date', p_run_date, 'status', 'SUCCESS', 'users_credited', n_users,
    'total_profit_usd', t_profit, 'total_referral_usd', t_ref, 'cycles_completed', n_cycles,
    'exits_matured', n_exits, 'exits_blocked', n_blocked);
end;
$$;

-- -----------------------------------------------------------------------------
-- Dates the catch-up should run, oldest first: every date after the last
-- completed run (SUCCESS or SKIPPED_PAUSED) up to today that is missing or
-- FAILED. With no history, just today. Capped at 62 days so a long outage
-- cannot start an unbounded batch; older gaps need a manual run.
-- Automatic runs stop at the first FAILED date (failed = true) so days are
-- never applied out of order; an admin retries it from the console.
-- -----------------------------------------------------------------------------
create or replace function public.profit_runs_due()
returns table (run_date date, failed boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select (now() at time zone 'utc')::date as today,
           (select max(r.run_date) from public.daily_profit_runs r
             where r.status in ('SUCCESS', 'SKIPPED_PAUSED')) as last_done
  )
  select d::date, coalesce(r.status = 'FAILED', false)
  from bounds
  cross join generate_series(
         greatest(coalesce(bounds.last_done + 1, bounds.today), bounds.today - 62),
         bounds.today, interval '1 day') d
  left join public.daily_profit_runs r on r.run_date = d::date
  where r.status is null or r.status = 'FAILED'
  order by 1;
$$;

-- -----------------------------------------------------------------------------
-- Console: run a missing date or retry a FAILED one. Completed dates are
-- refused so a click can never pay a day twice.
-- -----------------------------------------------------------------------------
create or replace function public.admin_run_profits(p_run_date date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  prior public.run_status;
  result jsonb;
begin
  select status into prior from public.daily_profit_runs where run_date = p_run_date;
  if prior in ('SUCCESS', 'SKIPPED_PAUSED') then
    raise exception 'AX409: the run for % has already completed', p_run_date;
  end if;
  result := public.run_daily_profits(p_run_date, 'MANUAL');
  perform public.log_admin_action(admin, 'PROFIT_RUN_MANUAL', 'daily_profit_runs', p_run_date::text,
    jsonb_build_object('previous_status', prior) || result);
  return result;
end;
$$;

revoke execute on function public.run_daily_profits(date, public.run_trigger) from public, anon, authenticated;
revoke execute on function public.profit_runs_due() from public, anon, authenticated;
grant execute on function public.run_daily_profits(date, public.run_trigger) to service_role;
grant execute on function public.profit_runs_due() to service_role;
revoke execute on function public.admin_run_profits(date) from public, anon;
grant execute on function public.admin_run_profits(date) to authenticated;
