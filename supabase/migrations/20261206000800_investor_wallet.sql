-- =============================================================================
-- 0800 · Investor wallet: withdrawals and capital exit (B3 subset, spec 3.4/3.5)
--
-- All three run as the signed-in investor (auth.uid()), lock the investment
-- row, and write the matching ledger rows in the same transaction.
--   request_withdrawal(amount)  withdrawable -> pending payout (flat fee)
--   request_capital_exit()      full exit only; accrual freezes; notice starts
--   cancel_capital_exit()       only within 24 h of the request
-- Errors use the "AX###: message" convention from 0700.
-- =============================================================================

create or replace function public.request_withdrawal(p_amount numeric)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  prof public.profiles;
  inv public.investments;
  net_row public.payout_networks;
  min_usd numeric(18, 2);
  gross numeric(18, 2) := round(p_amount, 2);
  new_balance numeric(18, 2);
  wid uuid;
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('withdraw:' || uid::text, 0));

  select * into inv from public.investments where user_id = uid for update;
  if not found then
    raise exception 'AX422: you have no withdrawable balance yet';
  end if;

  select * into prof from public.profiles where id = uid;
  select min_withdrawal_usd into min_usd from public.system_settings limit 1;

  if prof.kyc_status <> 'APPROVED' then
    raise exception 'AX403: verify your identity before your first withdrawal';
  end if;

  if prof.payout_wallet_address is null then
    raise exception 'AX422: add a payout wallet in Settings first';
  end if;

  if prof.wallet_unlocked_at is not null and prof.wallet_unlocked_at > now() then
    raise exception 'AX423: withdrawals unlock 24 hours after a payout wallet change';
  end if;

  if exists (select 1 from public.withdrawals w where w.user_id = uid and w.status = 'PENDING') then
    raise exception 'AX409: you already have a withdrawal being processed';
  end if;

  if gross is null or gross < min_usd then
    raise exception 'AX422: the minimum withdrawal is %', chr(36) || to_char(min_usd, 'FM999,999,990.00');
  end if;

  if gross > inv.withdrawable_balance_usd then
    raise exception 'AX422: that is more than your withdrawable balance';
  end if;

  select * into net_row from public.payout_networks
  where coin_symbol = prof.payout_coin and network = prof.payout_network and is_active;
  if not found then
    raise exception 'AX503: payouts on % % are paused, choose another network in Settings',
      prof.payout_coin, prof.payout_network;
  end if;

  if gross - net_row.flat_fee_usd <= 0 then
    raise exception 'AX422: the amount must be larger than the network fee';
  end if;

  new_balance := inv.withdrawable_balance_usd - gross;
  update public.investments set withdrawable_balance_usd = new_balance where id = inv.id;

  insert into public.withdrawals (
    user_id, investment_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
    payout_coin, payout_network, destination_wallet
  ) values (
    uid, inv.id, 'CYCLE_PROFIT', gross, net_row.flat_fee_usd, gross - net_row.flat_fee_usd,
    prof.payout_coin, prof.payout_network, prof.payout_wallet_address
  )
  returning id into wid;

  insert into public.ledger_transactions (
    user_id, investment_id, bucket, direction, amount_usd, balance_after_usd, event_type, reference_id
  ) values (
    uid, inv.id, 'WITHDRAWABLE', 'DEBIT', gross, new_balance, 'WITHDRAWAL_REQUESTED', wid
  );

  return wid;
exception
  when unique_violation then
    raise exception 'AX409: you already have a withdrawal being processed';
end;
$$;

-- -----------------------------------------------------------------------------
create or replace function public.request_capital_exit()
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  inv public.investments;
  unlocks timestamptz;
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  select * into inv from public.investments where user_id = uid for update;
  if not found or inv.status = 'CLOSED' then
    raise exception 'AX422: you have no active investment to exit';
  end if;
  if inv.status = 'EXIT_PENDING' then
    raise exception 'AX409: a capital exit is already in progress';
  end if;

  if exists (select 1 from public.deposits d where d.user_id = uid and d.status = 'PENDING') then
    raise exception 'AX409: wait until your deposit under review is approved or rejected';
  end if;

  unlocks := now() + make_interval(days => inv.locked_exit_notice_days);

  update public.investments
  set status = 'EXIT_PENDING', exit_requested_at = now(), exit_unlocks_at = unlocks
  where id = inv.id;

  return unlocks;
end;
$$;

-- -----------------------------------------------------------------------------
create or replace function public.cancel_capital_exit()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  inv public.investments;
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  select * into inv from public.investments where user_id = uid for update;
  if not found or inv.status <> 'EXIT_PENDING' then
    raise exception 'AX422: there is no capital exit to cancel';
  end if;
  if inv.exit_requested_at < now() - interval '24 hours' then
    raise exception 'AX423: the 24-hour cancellation window has closed';
  end if;

  update public.investments
  set status = 'ACTIVE', exit_requested_at = null, exit_unlocks_at = null
  where id = inv.id;
end;
$$;

revoke execute on function public.request_withdrawal(numeric) from public;
revoke execute on function public.request_capital_exit() from public;
revoke execute on function public.cancel_capital_exit() from public;
grant execute on function public.request_withdrawal(numeric) to authenticated;
grant execute on function public.request_capital_exit() to authenticated;
grant execute on function public.cancel_capital_exit() to authenticated;
