-- =============================================================================
-- 1400 · Admin operations (B3 admin side + B9 command center, spec 2.4/3.2)
--
-- Every function here:
--   * runs as the signed-in admin (auth.uid()) and requires is_admin(), which
--     means role ADMIN *and* a TOTP-verified (aal2) session;
--   * locks the rows it changes, so two admins clicking at once cannot both
--     approve or pay the same item;
--   * writes the ledger rows and an admin_actions audit row in the same
--     transaction. Notifications/emails follow from the 1100 triggers.
--
--   admin_approve_deposit(id, confirmed_usd)   INITIAL or UPGRADE_TOPUP
--   admin_reject_deposit(id, reason)
--   admin_mark_withdrawal_paid(id, txid)       profit payouts and capital exits
--   admin_reject_withdrawal(id, reason)        refunds the reserved amount
--   admin_review_kyc(id, approve, reason)
--   admin_set_ticket_status(id, status)
--   admin_set_profits_paused(paused)
--   admin_set_multiplier(value)
--   admin_adjust_balance(user, bucket, direction, amount, reason)
--   admin_overview()                           KPIs + queue counts (jsonb)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function public.assert_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'AX403: admin access with two-factor sign-in is required';
  end if;
  return auth.uid();
end;
$$;

revoke execute on function public.assert_admin() from public;

create or replace function public.log_admin_action(
  p_admin uuid, p_action text, p_table text, p_target text, p_details jsonb default '{}'::jsonb
)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.admin_actions (admin_id, action, target_table, target_id, details)
  values (p_admin, p_action, p_table, p_target, coalesce(p_details, '{}'::jsonb));
$$;

revoke execute on function public.log_admin_action(uuid, text, text, text, jsonb) from public;

-- Reasons shown to investors: trimmed, 5–500 characters.
create or replace function public.clean_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  r text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
begin
  if char_length(r) < 5 then
    raise exception 'AX422: write a reason of at least 5 characters';
  end if;
  if char_length(r) > 500 then
    raise exception 'AX422: keep the reason under 500 characters';
  end if;
  return r;
end;
$$;

revoke execute on function public.clean_reason(text) from public;

-- -----------------------------------------------------------------------------
-- Deposit approval (spec 3.1 confirmed amount, 3.2 upgrade RPC, 2.1, 3.7).
--   INITIAL        principal = confirmed; the investor's single investment row
--                  is created, or a CLOSED one is reopened on the new tier.
--   UPGRADE_TOPUP  interrupted-cycle profit -> withdrawable, principal +=
--                  confirmed, tier terms switch, cycle restarts at day 0.
-- First profit always lands on the next 00:00 UTC run (activated_at = now()).
-- Pending referral commission is left where it is: it sweeps at the end of the
-- investor's next completed cycle (spec 2.7).
-- -----------------------------------------------------------------------------
create or replace function public.admin_approve_deposit(p_deposit_id uuid, p_confirmed_usd numeric)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  dep public.deposits;
  pkg public.packages;
  inv public.investments;
  amount numeric(18, 2) := round(p_confirmed_usd, 2);
  carried numeric(18, 2);
  new_principal numeric(18, 2);
  new_withdrawable numeric(18, 2);
begin
  select * into dep from public.deposits where id = p_deposit_id for update;
  if not found then
    raise exception 'AX404: deposit not found';
  end if;
  if dep.status <> 'PENDING' then
    raise exception 'AX409: this deposit was already %', lower(dep.status::text);
  end if;
  if amount is null or amount <= 0 then
    raise exception 'AX422: enter the USD amount actually received';
  end if;
  -- Guard against a slipped digit: received must be within 50%–150% of claimed.
  if amount < dep.claimed_usd_amount * 0.5 or amount > dep.claimed_usd_amount * 1.5 then
    raise exception 'AX422: the confirmed amount is far from the % claimed, reject and ask the investor to resubmit',
      chr(36) || to_char(dep.claimed_usd_amount, 'FM999,999,999,990.00');
  end if;

  select * into pkg from public.packages where id = dep.package_id;
  select * into inv from public.investments where user_id = dep.user_id for update;

  if dep.deposit_type = 'INITIAL' then
    if found and inv.status <> 'CLOSED' then
      raise exception 'AX409: the investor already has an % investment, this deposit cannot start a new one',
        lower(inv.status::text);
    end if;

    if inv.id is null then
      insert into public.investments (
        user_id, package_id, status, principal_usd,
        locked_target_return_pct, locked_cycle_days, locked_exit_notice_days, activated_at
      ) values (
        dep.user_id, pkg.id, 'ACTIVE', amount,
        pkg.target_return_pct, pkg.cycle_days, pkg.exit_notice_days, now()
      )
      returning * into inv;
    else
      update public.investments
      set package_id = pkg.id,
          status = 'ACTIVE',
          principal_usd = amount,
          locked_target_return_pct = pkg.target_return_pct,
          locked_cycle_days = pkg.cycle_days,
          locked_exit_notice_days = pkg.exit_notice_days,
          active_days_completed = 0,
          current_cycle_number = 1,
          accrued_cycle_profit_usd = 0,
          activated_at = now(),
          exit_requested_at = null,
          exit_unlocks_at = null,
          closed_at = null
      where id = inv.id
      returning * into inv;
    end if;

    insert into public.ledger_transactions (
      user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
      event_type, reference_id, created_by
    ) values (
      dep.user_id, inv.id, 'PRINCIPAL', 'CREDIT', amount, amount, 'DEPOSIT_APPROVED', dep.id, admin
    );

  else
    if not found or inv.status <> 'ACTIVE' then
      raise exception 'AX409: a top-up needs an active investment (it is %)',
        coalesce(lower(inv.status::text), 'missing');
    end if;

    carried := inv.accrued_cycle_profit_usd;
    new_principal := inv.principal_usd + amount;
    new_withdrawable := inv.withdrawable_balance_usd + carried;

    if carried > 0 then
      insert into public.ledger_transactions (
        user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
        event_type, reference_id, created_by
      ) values
        (dep.user_id, inv.id, 'ACCRUED_PROFIT', 'DEBIT', carried, 0,
         'UPGRADE_PROFIT_UNLOCK', dep.id, admin),
        (dep.user_id, inv.id, 'WITHDRAWABLE', 'CREDIT', carried, new_withdrawable,
         'UPGRADE_PROFIT_UNLOCK', dep.id, admin);
    end if;

    insert into public.ledger_transactions (
      user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
      event_type, reference_id, created_by
    ) values (
      dep.user_id, inv.id, 'PRINCIPAL', 'CREDIT', amount, new_principal, 'TOPUP_APPROVED', dep.id, admin
    );

    update public.investments
    set package_id = pkg.id,
        principal_usd = new_principal,
        accrued_cycle_profit_usd = 0,
        withdrawable_balance_usd = new_withdrawable,
        locked_target_return_pct = pkg.target_return_pct,
        locked_cycle_days = pkg.cycle_days,
        locked_exit_notice_days = pkg.exit_notice_days,
        active_days_completed = 0,
        current_cycle_number = inv.current_cycle_number + 1,
        activated_at = now()
    where id = inv.id;
  end if;

  update public.deposits
  set status = 'APPROVED', confirmed_usd_amount = amount, reviewed_at = now(), reviewed_by = admin
  where id = dep.id;

  perform public.log_admin_action(admin, 'DEPOSIT_APPROVED', 'deposits', dep.id::text,
    jsonb_build_object('type', dep.deposit_type, 'claimed_usd', dep.claimed_usd_amount,
                       'confirmed_usd', amount, 'package', pkg.name, 'investment_id', inv.id));
  return inv.id;
end;
$$;

-- -----------------------------------------------------------------------------
create or replace function public.admin_reject_deposit(p_deposit_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  dep public.deposits;
  reason text := public.clean_reason(p_reason);
begin
  select * into dep from public.deposits where id = p_deposit_id for update;
  if not found then
    raise exception 'AX404: deposit not found';
  end if;
  if dep.status <> 'PENDING' then
    raise exception 'AX409: this deposit was already %', lower(dep.status::text);
  end if;

  update public.deposits
  set status = 'REJECTED', rejection_reason = reason, reviewed_at = now(), reviewed_by = admin
  where id = dep.id;

  perform public.log_admin_action(admin, 'DEPOSIT_REJECTED', 'deposits', dep.id::text,
    jsonb_build_object('reason', reason, 'claimed_usd', dep.claimed_usd_amount));
end;
$$;

-- -----------------------------------------------------------------------------
-- Payouts. The money already left the investor's buckets when the payout was
-- requested (profit) or released (capital exit), so paying writes no ledger
-- row; rejecting returns the reserved gross amount to withdrawable.
-- -----------------------------------------------------------------------------
create or replace function public.admin_mark_withdrawal_paid(p_withdrawal_id uuid, p_txid text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  w public.withdrawals;
  txid text := btrim(coalesce(p_txid, ''));
begin
  if char_length(txid) not between 10 and 128 or txid !~ '^[A-Za-z0-9:_-]+$' then
    raise exception 'AX422: paste the outgoing transaction hash';
  end if;

  select * into w from public.withdrawals where id = p_withdrawal_id for update;
  if not found then
    raise exception 'AX404: payout not found';
  end if;
  if w.status <> 'PENDING' then
    raise exception 'AX409: this payout was already %', lower(w.status::text);
  end if;

  update public.withdrawals
  set status = 'PAID', outgoing_txid = txid, paid_at = now(), reviewed_by = admin
  where id = w.id;

  perform public.log_admin_action(admin, 'WITHDRAWAL_PAID', 'withdrawals', w.id::text,
    jsonb_build_object('type', w.withdrawal_type, 'net_usd', w.net_usd_amount, 'txid', txid));
exception
  when unique_violation then
    raise exception 'AX409: that transaction hash is already recorded on another payout';
end;
$$;

-- -----------------------------------------------------------------------------
create or replace function public.admin_reject_withdrawal(p_withdrawal_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  w public.withdrawals;
  inv public.investments;
  reason text := public.clean_reason(p_reason);
  new_balance numeric(18, 2);
begin
  select * into w from public.withdrawals where id = p_withdrawal_id for update;
  if not found then
    raise exception 'AX404: payout not found';
  end if;
  if w.status <> 'PENDING' then
    raise exception 'AX409: this payout was already %', lower(w.status::text);
  end if;

  -- Same lock the investor's withdrawal request takes.
  perform pg_advisory_xact_lock(hashtextextended('withdraw:' || w.user_id::text, 0));

  select * into inv from public.investments
  where id = coalesce(w.investment_id, (select i.id from public.investments i where i.user_id = w.user_id))
  for update;
  if not found then
    raise exception 'AX409: the investor has no investment to return the funds to';
  end if;

  new_balance := inv.withdrawable_balance_usd + w.gross_usd_amount;
  update public.investments set withdrawable_balance_usd = new_balance where id = inv.id;

  insert into public.ledger_transactions (
    user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
    event_type, reference_id, note, created_by
  ) values (
    w.user_id, inv.id, 'WITHDRAWABLE', 'CREDIT', w.gross_usd_amount, new_balance,
    'WITHDRAWAL_REJECTED_REFUND', w.id, reason, admin
  );

  update public.withdrawals
  set status = 'REJECTED', rejection_reason = reason, rejected_at = now(), reviewed_by = admin
  where id = w.id;

  perform public.log_admin_action(admin, 'WITHDRAWAL_REJECTED', 'withdrawals', w.id::text,
    jsonb_build_object('type', w.withdrawal_type, 'gross_usd', w.gross_usd_amount, 'reason', reason));
end;
$$;

-- -----------------------------------------------------------------------------
-- KYC review (spec 2.11). The profile status follows the submission.
-- -----------------------------------------------------------------------------
create or replace function public.admin_review_kyc(
  p_submission_id uuid, p_approve boolean, p_reason text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  k public.kyc_submissions;
  reason text;
begin
  if p_approve is null then
    raise exception 'AX422: choose approve or reject';
  end if;
  if not p_approve then
    reason := public.clean_reason(p_reason);
  end if;

  select * into k from public.kyc_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'AX404: submission not found';
  end if;
  if k.status <> 'PENDING' then
    raise exception 'AX409: this submission was already %', lower(k.status::text);
  end if;

  update public.kyc_submissions
  set status = case when p_approve then 'APPROVED' else 'REJECTED' end::public.review_status,
      rejection_reason = reason, reviewed_at = now(), reviewed_by = admin
  where id = k.id;

  update public.profiles
  set kyc_status = case when p_approve then 'APPROVED' else 'REJECTED' end::public.kyc_status,
      kyc_rejection_reason = reason
  where id = k.user_id;

  perform public.log_admin_action(admin, case when p_approve then 'KYC_APPROVED' else 'KYC_REJECTED' end,
    'kyc_submissions', k.id::text, jsonb_build_object('user_id', k.user_id, 'reason', reason));
end;
$$;

-- -----------------------------------------------------------------------------
create or replace function public.admin_set_ticket_status(p_ticket_id uuid, p_status public.ticket_status)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  t public.tickets;
begin
  select * into t from public.tickets where id = p_ticket_id for update;
  if not found then
    raise exception 'AX404: ticket not found';
  end if;
  if t.status = p_status then
    return;
  end if;

  update public.tickets set status = p_status where id = t.id;
  perform public.log_admin_action(admin, 'TICKET_STATUS', 'tickets', t.id::text,
    jsonb_build_object('from', t.status, 'to', p_status));
end;
$$;

-- -----------------------------------------------------------------------------
-- Global controls (spec 2.4/2.5): both apply from the next 00:00 UTC run.
-- "where id" matters: API sessions load pg-safeupdate, which rejects an
-- UPDATE without a WHERE clause even on this single-row table.
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_profits_paused(p_paused boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  was boolean;
begin
  if p_paused is null then
    raise exception 'AX422: choose paused or running';
  end if;
  select profits_paused into was from public.system_settings where id for update;
  if was = p_paused then
    return;
  end if;
  update public.system_settings set profits_paused = p_paused, updated_by = admin where id;
  perform public.log_admin_action(admin, case when p_paused then 'PROFITS_PAUSED' else 'PROFITS_RESUMED' end,
    'system_settings', 'true', '{}'::jsonb);
end;
$$;

create or replace function public.admin_set_multiplier(p_value numeric)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  was numeric(4, 2);
  val numeric(4, 2) := round(p_value, 2);
begin
  if val is null or val < 0 or val > 2 then
    raise exception 'AX422: the multiplier must be between 0.00x and 2.00x';
  end if;
  select daily_rate_multiplier into was from public.system_settings where id for update;
  if was = val then
    return;
  end if;
  update public.system_settings set daily_rate_multiplier = val, updated_by = admin where id;
  perform public.log_admin_action(admin, 'MULTIPLIER_CHANGED', 'system_settings', 'true',
    jsonb_build_object('from', was, 'to', val));
end;
$$;

-- -----------------------------------------------------------------------------
-- Manual balance adjustment (spec 3.12): explicit CREDIT/DEBIT ledger row
-- with a mandatory note. A debit can never take a bucket below zero.
-- -----------------------------------------------------------------------------
create or replace function public.admin_adjust_balance(
  p_user_id uuid,
  p_bucket public.ledger_bucket,
  p_direction public.ledger_direction,
  p_amount numeric,
  p_reason text
)
returns numeric
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  inv public.investments;
  amount numeric(18, 2) := round(p_amount, 2);
  reason text := public.clean_reason(p_reason);
  current numeric(18, 2);
  next_balance numeric(18, 2);
begin
  if amount is null or amount <= 0 then
    raise exception 'AX422: enter an amount above zero';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('withdraw:' || p_user_id::text, 0));
  select * into inv from public.investments where user_id = p_user_id for update;
  if not found then
    raise exception 'AX409: this investor has no investment record to adjust';
  end if;

  current := case p_bucket
    when 'PRINCIPAL' then inv.principal_usd
    when 'ACCRUED_PROFIT' then inv.accrued_cycle_profit_usd
    when 'WITHDRAWABLE' then inv.withdrawable_balance_usd
    when 'PENDING_REFERRAL' then inv.pending_referral_usd
  end;
  next_balance := case when p_direction = 'CREDIT' then current + amount else current - amount end;
  if next_balance < 0 then
    raise exception 'AX422: that debit is more than the % balance of %',
      lower(replace(p_bucket::text, '_', ' ')), chr(36) || to_char(current, 'FM999,999,999,990.00');
  end if;

  update public.investments
  set principal_usd = case when p_bucket = 'PRINCIPAL' then next_balance else principal_usd end,
      accrued_cycle_profit_usd = case when p_bucket = 'ACCRUED_PROFIT' then next_balance else accrued_cycle_profit_usd end,
      withdrawable_balance_usd = case when p_bucket = 'WITHDRAWABLE' then next_balance else withdrawable_balance_usd end,
      pending_referral_usd = case when p_bucket = 'PENDING_REFERRAL' then next_balance else pending_referral_usd end
  where id = inv.id;

  insert into public.ledger_transactions (
    user_id, investment_id, bucket, direction, amount_usd, balance_after_usd,
    event_type, note, created_by
  ) values (
    p_user_id, inv.id, p_bucket, p_direction, amount, next_balance, 'ADMIN_ADJUSTMENT', reason, admin
  );

  perform public.log_admin_action(admin, 'BALANCE_ADJUSTED', 'investments', inv.id::text,
    jsonb_build_object('user_id', p_user_id, 'bucket', p_bucket, 'direction', p_direction,
                       'amount', amount, 'balance_after', next_balance, 'reason', reason));
  return next_balance;
end;
$$;

-- -----------------------------------------------------------------------------
-- Command overview KPIs (spec 2.4/2.14).
--   active_principal   ACTIVE + EXIT_PENDING principal under management
--   owed_now           withdrawable balances + payouts waiting to be sent
--   forecast_7d        cycles finishing in the next 7 active days (profit to
--                      date + projected remaining days at today's multiplier,
--                      plus pending referral) and capital exits unlocking in
--                      the next 7 days (principal + accrued profit)
--   today_run / last_run, controls, queue counts
-- -----------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.system_settings;
  today date := (now() at time zone 'utc')::date;
  result jsonb;
begin
  perform public.assert_admin();
  select * into s from public.system_settings limit 1;

  with inv as (
    select i.*,
           greatest(i.locked_cycle_days - i.active_days_completed, 0) as days_left,
           round(i.principal_usd * (i.locked_target_return_pct / i.locked_cycle_days)
                 * s.daily_rate_multiplier / 100, 2) as daily_profit
    from public.investments i
  )
  select jsonb_build_object(
    'active_principal', coalesce((select sum(principal_usd) from inv where status in ('ACTIVE', 'EXIT_PENDING')), 0),
    'active_investors', (select count(*) from inv where status in ('ACTIVE', 'EXIT_PENDING')),
    'withdrawable_total', coalesce((select sum(withdrawable_balance_usd) from inv), 0),
    'pending_payouts_total', coalesce((select sum(gross_usd_amount) from public.withdrawals where status = 'PENDING'), 0),
    'pending_referral_total', coalesce((select sum(pending_referral_usd) from inv), 0),
    'cycle_unlocks_7d', jsonb_build_object(
      'count', (select count(*) from inv where status = 'ACTIVE' and days_left <= 7),
      'usd', coalesce((select sum(accrued_cycle_profit_usd + pending_referral_usd + daily_profit * days_left)
                       from inv where status = 'ACTIVE' and days_left <= 7), 0)),
    'exit_unlocks_7d', jsonb_build_object(
      'count', (select count(*) from inv where status = 'EXIT_PENDING' and exit_unlocks_at <= now() + interval '7 days'),
      'usd', coalesce((select sum(principal_usd + accrued_cycle_profit_usd)
                       from inv where status = 'EXIT_PENDING' and exit_unlocks_at <= now() + interval '7 days'), 0)),
    'today', today,
    'today_run', (select to_jsonb(r) from public.daily_profit_runs r where r.run_date = today),
    'last_run', (select to_jsonb(r) from public.daily_profit_runs r order by r.run_date desc limit 1),
    'profits_paused', s.profits_paused,
    'multiplier', s.daily_rate_multiplier,
    'settings_updated_at', s.updated_at,
    'settings_updated_by', (select coalesce(p.full_name, p.email) from public.profiles p where p.id = s.updated_by),
    'queues', jsonb_build_object(
      'deposits', (select count(*) from public.deposits where status = 'PENDING'),
      'withdrawals', (select count(*) from public.withdrawals where status = 'PENDING' and withdrawal_type = 'CYCLE_PROFIT'),
      'exits', (select count(*) from public.withdrawals where status = 'PENDING' and withdrawal_type = 'CAPITAL_EXIT'),
      'exits_noticed', (select count(*) from inv where status = 'EXIT_PENDING'),
      'kyc', (select count(*) from public.kyc_submissions where status = 'PENDING'),
      'tickets', (select count(*) from public.tickets where status in ('OPEN', 'IN_PROGRESS')))
  ) into result;

  return result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Grants: callable by signed-in users; each function checks is_admin() itself.
-- -----------------------------------------------------------------------------
revoke execute on function public.admin_approve_deposit(uuid, numeric) from public;
revoke execute on function public.admin_reject_deposit(uuid, text) from public;
revoke execute on function public.admin_mark_withdrawal_paid(uuid, text) from public;
revoke execute on function public.admin_reject_withdrawal(uuid, text) from public;
revoke execute on function public.admin_review_kyc(uuid, boolean, text) from public;
revoke execute on function public.admin_set_ticket_status(uuid, public.ticket_status) from public;
revoke execute on function public.admin_set_profits_paused(boolean) from public;
revoke execute on function public.admin_set_multiplier(numeric) from public;
revoke execute on function public.admin_adjust_balance(uuid, public.ledger_bucket, public.ledger_direction, numeric, text) from public;
revoke execute on function public.admin_overview() from public;

grant execute on function public.admin_approve_deposit(uuid, numeric) to authenticated;
grant execute on function public.admin_reject_deposit(uuid, text) to authenticated;
grant execute on function public.admin_mark_withdrawal_paid(uuid, text) to authenticated;
grant execute on function public.admin_reject_withdrawal(uuid, text) to authenticated;
grant execute on function public.admin_review_kyc(uuid, boolean, text) to authenticated;
grant execute on function public.admin_set_ticket_status(uuid, public.ticket_status) to authenticated;
grant execute on function public.admin_set_profits_paused(boolean) to authenticated;
grant execute on function public.admin_set_multiplier(numeric) to authenticated;
grant execute on function public.admin_adjust_balance(uuid, public.ledger_bucket, public.ledger_direction, numeric, text) to authenticated;
grant execute on function public.admin_overview() to authenticated;

-- Admins change ticket status through admin_set_ticket_status (audited).
revoke update on public.tickets from authenticated;
drop policy if exists tickets_update_admin on public.tickets;
