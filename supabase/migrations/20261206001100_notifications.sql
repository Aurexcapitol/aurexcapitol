-- =============================================================================
-- 1100 · Notifications (B5, spec 2.12 / 3.14)
--
-- Every investor-facing event writes an in-app notification and, where the
-- spec calls for one, queues an email in email_outbox, IN THE SAME
-- TRANSACTION as the change that caused it. Operator events queue a Telegram
-- alert in admin_alerts. Triggers on the source tables do this, so investor
-- RPCs, admin RPCs (B9) and the daily engine (B4) all notify the same way.
--
-- Delivery happens outside the transaction: the app claims due rows with
-- claim_email_outbox() / claim_admin_alerts(), sends them, and records the
-- result with finish_email_outbox() / finish_admin_alert(). Failures are
-- retried 3 times with exponential backoff (2, 4, 8 minutes), then FAILED.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Telegram admin alert queue. Service role only (RLS on, no policies).
-- -----------------------------------------------------------------------------
create table public.admin_alerts (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind ~ '^[A-Z_]{3,40}$'),
  payload          jsonb not null default '{}'::jsonb,
  status           public.email_status not null default 'PENDING',
  attempts         integer not null default 0 check (attempts between 0 and 10),
  last_error       text,
  next_attempt_at  timestamptz not null default now(),
  sent_at          timestamptz,
  created_at       timestamptz not null default now()
);

create index admin_alerts_due_idx on public.admin_alerts (next_attempt_at)
  where status in ('PENDING', 'SENDING');
create index email_outbox_sending_idx on public.email_outbox (next_attempt_at)
  where status = 'SENDING';

alter table public.admin_alerts enable row level security;
revoke all on public.admin_alerts from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Helpers (internal: no client role can call them)
-- -----------------------------------------------------------------------------
create or replace function public.fmt_usd(n numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select chr(36) || to_char(coalesce(n, 0), 'FM999,999,999,990.00');
$$;

create or replace function public.notify(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_link text,
  p_email_template text default null,
  p_email_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user_id, p_type, p_title, p_body, p_link);

  if p_email_template is not null then
    select email into v_email from public.profiles where id = p_user_id;
    if v_email is not null then
      insert into public.email_outbox (user_id, to_email, template, payload)
      values (
        p_user_id, v_email, p_email_template,
        coalesce(p_email_payload, '{}'::jsonb)
          || jsonb_build_object('title', p_title, 'body', p_body, 'link', p_link)
      );
    end if;
  end if;
end;
$$;

create or replace function public.alert_admins(p_kind text, p_user_id uuid, p_payload jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  who jsonb := '{}'::jsonb;
begin
  if p_user_id is not null then
    select jsonb_build_object('user_email', p.email, 'user_name', p.full_name)
    into who from public.profiles p where p.id = p_user_id;
  end if;
  insert into public.admin_alerts (kind, payload)
  values (p_kind, coalesce(who, '{}'::jsonb) || coalesce(p_payload, '{}'::jsonb));
end;
$$;

revoke execute on function public.fmt_usd(numeric) from public;
revoke execute on function public.notify(uuid, text, text, text, text, text, jsonb) from public;
revoke execute on function public.alert_admins(text, uuid, jsonb) from public;

-- -----------------------------------------------------------------------------
-- Deposits: received / approved / rejected
-- -----------------------------------------------------------------------------
create or replace function public.on_deposit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  top_up boolean := new.deposit_type = 'UPGRADE_TOPUP';
  pkg text;
begin
  select name into pkg from public.packages where id = new.package_id;

  if tg_op = 'INSERT' then
    perform public.notify(
      new.user_id, 'DEPOSIT_RECEIVED',
      case when top_up then 'Top-up received' else 'Deposit received' end,
      format('%s in %s on %s for %s is being verified on-chain, usually within 24 hours.',
             public.fmt_usd(new.claimed_usd_amount), new.coin_symbol, new.network, pkg),
      '/dashboard/packages', 'deposit_received',
      jsonb_build_object('usd', new.claimed_usd_amount, 'coin', new.coin_symbol,
                         'network', new.network, 'package', pkg, 'txid', new.txid, 'top_up', top_up)
    );
    perform public.alert_admins('NEW_DEPOSIT', new.user_id, jsonb_build_object(
      'deposit_id', new.id, 'usd', new.claimed_usd_amount, 'coin', new.coin_symbol,
      'coin_amount', new.claimed_coin_amount, 'network', new.network, 'package', pkg,
      'txid', new.txid, 'top_up', top_up, 'rate_source', new.rate_source));

  elsif new.status is distinct from old.status and new.status = 'APPROVED' then
    perform public.notify(
      new.user_id, 'DEPOSIT_APPROVED',
      case when top_up then 'Top-up approved' else 'Deposit approved' end,
      format('%s is now in your principal on %s. Profit accrues from the next 00:00 UTC run.',
             public.fmt_usd(new.confirmed_usd_amount), pkg),
      '/dashboard', 'deposit_approved',
      jsonb_build_object('usd', new.confirmed_usd_amount, 'claimed_usd', new.claimed_usd_amount,
                         'package', pkg, 'top_up', top_up)
    );

  elsif new.status is distinct from old.status and new.status = 'REJECTED' then
    perform public.notify(
      new.user_id, 'DEPOSIT_REJECTED',
      case when top_up then 'Top-up not approved' else 'Deposit not approved' end,
      format('Your %s deposit was not approved. Reason: %s',
             public.fmt_usd(new.claimed_usd_amount), new.rejection_reason),
      '/dashboard/support', 'deposit_rejected',
      jsonb_build_object('usd', new.claimed_usd_amount, 'txid', new.txid,
                         'reason', new.rejection_reason, 'top_up', top_up)
    );
  end if;
  return null;
end;
$$;

create trigger deposits_notify
  after insert or update of status on public.deposits
  for each row execute function public.on_deposit_event();

-- -----------------------------------------------------------------------------
-- Withdrawals: profit payout requested / capital exit matured / paid / rejected
-- -----------------------------------------------------------------------------
create or replace function public.on_withdrawal_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_exit boolean := new.withdrawal_type = 'CAPITAL_EXIT';
  tail text := right(new.destination_wallet, 6);
  explorer text;
begin
  if tg_op = 'INSERT' then
    if is_exit then
      perform public.notify(
        new.user_id, 'EXIT_MATURED', 'Capital exit ready for payout',
        format('Your notice period has ended. %s is being sent to your %s %s wallet ending %s.',
               public.fmt_usd(new.net_usd_amount), new.payout_coin, new.payout_network, tail),
        '/dashboard/withdrawals', 'exit_matured',
        jsonb_build_object('usd', new.net_usd_amount, 'coin', new.payout_coin,
                           'network', new.payout_network, 'wallet_tail', tail)
      );
      perform public.alert_admins('EXIT_PAYOUT_DUE', new.user_id, jsonb_build_object(
        'withdrawal_id', new.id, 'usd', new.net_usd_amount, 'coin', new.payout_coin,
        'network', new.payout_network, 'wallet', new.destination_wallet));
    else
      perform public.notify(
        new.user_id, 'WITHDRAWAL_REQUESTED', 'Withdrawal requested',
        format('%s (after a %s network fee) to your %s %s wallet ending %s. Paid within 24–48 hours.',
               public.fmt_usd(new.net_usd_amount), public.fmt_usd(new.network_fee_usd),
               new.payout_coin, new.payout_network, tail),
        '/dashboard/withdrawals', 'withdrawal_requested',
        jsonb_build_object('usd', new.gross_usd_amount, 'fee', new.network_fee_usd,
                           'net', new.net_usd_amount, 'coin', new.payout_coin,
                           'network', new.payout_network, 'wallet_tail', tail)
      );
      perform public.alert_admins('NEW_WITHDRAWAL', new.user_id, jsonb_build_object(
        'withdrawal_id', new.id, 'usd', new.gross_usd_amount, 'net', new.net_usd_amount,
        'coin', new.payout_coin, 'network', new.payout_network, 'wallet', new.destination_wallet));
    end if;

  elsif new.status is distinct from old.status and new.status = 'PAID' then
    select replace(n.explorer_tx_url, '{txid}', new.outgoing_txid) into explorer
    from public.payout_networks n
    where n.coin_symbol = new.payout_coin and n.network = new.payout_network;

    perform public.notify(
      new.user_id, 'WITHDRAWAL_PAID',
      case when is_exit then 'Capital exit paid' else 'Withdrawal paid' end,
      format('%s was sent to your %s %s wallet ending %s.',
             public.fmt_usd(new.net_usd_amount), new.payout_coin, new.payout_network, tail),
      '/dashboard/withdrawals', 'withdrawal_paid',
      jsonb_build_object('net', new.net_usd_amount, 'coin', new.payout_coin,
                         'network', new.payout_network, 'wallet_tail', tail,
                         'txid', new.outgoing_txid, 'explorer_url', explorer, 'is_exit', is_exit)
    );

  elsif new.status is distinct from old.status and new.status = 'REJECTED' then
    perform public.notify(
      new.user_id, 'WITHDRAWAL_REJECTED',
      case when is_exit then 'Capital exit payout on hold' else 'Withdrawal not processed' end,
      case when is_exit
        then format('Reason: %s. Our team will contact you to complete your exit.', new.rejection_reason)
        else format('%s was returned to your withdrawable balance. Reason: %s',
                    public.fmt_usd(new.gross_usd_amount), new.rejection_reason)
      end,
      case when is_exit then '/dashboard/support' else '/dashboard/withdrawals' end,
      'withdrawal_rejected',
      jsonb_build_object('usd', new.gross_usd_amount, 'reason', new.rejection_reason, 'is_exit', is_exit)
    );
  end if;
  return null;
end;
$$;

create trigger withdrawals_notify
  after insert or update of status on public.withdrawals
  for each row execute function public.on_withdrawal_event();

-- -----------------------------------------------------------------------------
-- Capital exit requested / cancelled
-- -----------------------------------------------------------------------------
create or replace function public.on_investment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pkg text;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;
  select name into pkg from public.packages where id = new.package_id;

  if old.status = 'ACTIVE' and new.status = 'EXIT_PENDING' then
    perform public.notify(
      new.user_id, 'EXIT_REQUESTED', 'Capital exit requested',
      format('Profit accrual has stopped. Your %s principal unlocks on %s UTC. You can cancel until %s UTC.',
             public.fmt_usd(new.principal_usd),
             to_char(new.exit_unlocks_at at time zone 'UTC', 'DD Mon YYYY'),
             to_char((new.exit_requested_at + interval '24 hours') at time zone 'UTC', 'DD Mon HH24:MI')),
      '/dashboard/withdrawals', 'exit_requested',
      jsonb_build_object('principal', new.principal_usd, 'unlocks_at', new.exit_unlocks_at,
                         'cancel_until', new.exit_requested_at + interval '24 hours', 'package', pkg)
    );
    perform public.alert_admins('CAPITAL_EXIT_REQUESTED', new.user_id, jsonb_build_object(
      'principal', new.principal_usd, 'withdrawable', new.withdrawable_balance_usd,
      'unlocks_at', new.exit_unlocks_at, 'package', pkg));

  elsif old.status = 'EXIT_PENDING' and new.status = 'ACTIVE' then
    perform public.notify(
      new.user_id, 'EXIT_CANCELLED', 'Capital exit cancelled',
      format('Your %s investment is active again. Profit accrues from the next 00:00 UTC run.', pkg),
      '/dashboard', 'exit_cancelled',
      jsonb_build_object('principal', new.principal_usd, 'package', pkg)
    );
    perform public.alert_admins('CAPITAL_EXIT_CANCELLED', new.user_id, jsonb_build_object(
      'principal', new.principal_usd, 'package', pkg));
  end if;
  return null;
end;
$$;

create trigger investments_notify
  after update of status on public.investments
  for each row execute function public.on_investment_status();

-- -----------------------------------------------------------------------------
-- KYC submitted / approved / rejected
-- -----------------------------------------------------------------------------
create or replace function public.on_kyc_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify(
      new.user_id, 'KYC_SUBMITTED', 'Documents received',
      'We are reviewing your identity documents and will email you the result.',
      '/dashboard/settings#kyc'
    );
    perform public.alert_admins('KYC_SUBMITTED', new.user_id, jsonb_build_object(
      'submission_id', new.id, 'country', new.country, 'id_type', new.id_type));

  elsif new.status is distinct from old.status and new.status = 'APPROVED' then
    perform public.notify(
      new.user_id, 'KYC_APPROVED', 'Identity verified',
      'Your identity is verified. Withdrawals and VIP tiers are now open to you.',
      '/dashboard/settings#kyc', 'kyc_approved', '{}'::jsonb
    );

  elsif new.status is distinct from old.status and new.status = 'REJECTED' then
    perform public.notify(
      new.user_id, 'KYC_REJECTED', 'Identity verification not approved',
      format('Reason: %s. You can correct this and submit again in Settings.', new.rejection_reason),
      '/dashboard/settings#kyc', 'kyc_rejected',
      jsonb_build_object('reason', new.rejection_reason)
    );
  end if;
  return null;
end;
$$;

create trigger kyc_submissions_notify
  after insert or update of status on public.kyc_submissions
  for each row execute function public.on_kyc_event();

-- -----------------------------------------------------------------------------
-- Payout wallet set or changed (security notice, spec 3.5). Replaces the
-- inserts that change_payout_wallet() made directly in migration 1000.
-- -----------------------------------------------------------------------------
create or replace function public.on_payout_wallet_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_set boolean := old.payout_wallet_address is null;
  tail text := right(new.payout_wallet_address, 6);
begin
  if new.payout_wallet_address is null
     or (new.payout_wallet_address is not distinct from old.payout_wallet_address
         and new.payout_coin is not distinct from old.payout_coin
         and new.payout_network is not distinct from old.payout_network) then
    return null;
  end if;

  perform public.notify(
    new.id, 'PAYOUT_WALLET_CHANGED',
    case when first_set then 'Payout wallet added' else 'Payout wallet changed' end,
    format('%s on %s ending %s. Withdrawals unlock in 24 hours. If this was not you, contact support now.',
           new.payout_coin, new.payout_network, tail),
    '/dashboard/settings#wallet', 'payout_wallet_changed',
    jsonb_build_object('coin', new.payout_coin, 'network', new.payout_network,
                       'address_tail', tail, 'first_set', first_set,
                       'unlocks_at', new.wallet_unlocked_at)
  );
  return null;
end;
$$;

create trigger profiles_payout_wallet_notify
  after update of payout_wallet_address, payout_coin, payout_network on public.profiles
  for each row execute function public.on_payout_wallet_change();

-- Same rules as migration 1000, minus the notification inserts (now the trigger's job).
create or replace function public.change_payout_wallet(
  p_coin text,
  p_network text,
  p_address text
)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  prof public.profiles;
  addr text := btrim(coalesce(p_address, ''));
  unlocks timestamptz := now() + interval '24 hours';
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('withdraw:' || uid::text, 0));
  select * into prof from public.profiles where id = uid for update;

  if exists (select 1 from public.withdrawals w where w.user_id = uid and w.status = 'PENDING') then
    raise exception 'AX409: you can change your payout wallet once your payout in progress is completed';
  end if;

  if not exists (
    select 1 from public.payout_networks n
    where n.coin_symbol = p_coin and n.network = p_network and n.is_active
  ) then
    raise exception 'AX422: choose one of the available payout networks';
  end if;

  if not public.payout_address_valid(p_network, addr) then
    raise exception 'AX422: that is not a valid % address', p_network;
  end if;

  if prof.payout_wallet_address is not null
     and lower(prof.payout_wallet_address) = lower(addr)
     and prof.payout_coin = p_coin and prof.payout_network = p_network then
    raise exception 'AX409: that is already your payout wallet';
  end if;

  if exists (
    select 1 from public.profiles o
    where lower(o.payout_wallet_address) = lower(addr)
      and o.id <> uid
      and (o.id = prof.referred_by or o.referred_by = uid)
  ) then
    raise exception 'AX409: this wallet belongs to an account linked to yours by referral, use a wallet only you control';
  end if;

  update public.profiles
  set payout_coin = p_coin, payout_network = p_network, payout_wallet_address = addr,
      wallet_unlocked_at = unlocks
  where id = uid;

  return unlocks;
end;
$$;

-- -----------------------------------------------------------------------------
-- Support: new ticket (admin alert), replies (investor notice or admin alert)
-- -----------------------------------------------------------------------------
create or replace function public.on_ticket_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.alert_admins('NEW_TICKET', new.user_id, jsonb_build_object(
    'ticket_id', new.id, 'category', new.category, 'subject', new.subject));
  return null;
end;
$$;

create trigger tickets_notify
  after insert on public.tickets
  for each row execute function public.on_ticket_created();

create or replace function public.on_ticket_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tickets;
  excerpt text := left(regexp_replace(new.body, '\s+', ' ', 'g'), 160);
begin
  select * into t from public.tickets where id = new.ticket_id;

  if new.sender_id <> t.user_id then
    perform public.notify(
      t.user_id, 'TICKET_REPLY', 'Support replied',
      format('Re: %s. %s', t.subject, excerpt),
      '/dashboard/support/' || t.id, 'ticket_reply',
      jsonb_build_object('ticket_id', t.id, 'subject', t.subject, 'excerpt', excerpt)
    );
  elsif exists (
    select 1 from public.ticket_messages m where m.ticket_id = new.ticket_id and m.id <> new.id
  ) then
    -- A follow-up from the investor (the first message comes with NEW_TICKET).
    perform public.alert_admins('TICKET_MESSAGE', t.user_id, jsonb_build_object(
      'ticket_id', t.id, 'subject', t.subject, 'excerpt', excerpt));
  end if;
  return null;
end;
$$;

create trigger ticket_messages_notify
  after insert on public.ticket_messages
  for each row execute function public.on_ticket_message();

-- -----------------------------------------------------------------------------
-- Daily engine: failed or skipped runs page the operators (spec 2.13)
-- -----------------------------------------------------------------------------
create or replace function public.on_profit_run_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('FAILED', 'SKIPPED_PAUSED')
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    perform public.alert_admins(
      case when new.status = 'FAILED' then 'CRON_FAILED' else 'CRON_SKIPPED' end, null,
      jsonb_build_object('run_date', new.run_date, 'error', new.error, 'triggered_by', new.triggered_by));
  end if;
  return null;
end;
$$;

create trigger daily_profit_runs_notify
  after insert or update of status on public.daily_profit_runs
  for each row execute function public.on_profit_run_status();

revoke execute on function public.on_deposit_event() from public;
revoke execute on function public.on_withdrawal_event() from public;
revoke execute on function public.on_investment_status() from public;
revoke execute on function public.on_kyc_event() from public;
revoke execute on function public.on_payout_wallet_change() from public;
revoke execute on function public.on_ticket_created() from public;
revoke execute on function public.on_ticket_message() from public;
revoke execute on function public.on_profit_run_status() from public;

-- -----------------------------------------------------------------------------
-- Delivery: claim due rows (skip-locked, so concurrent workers never double
-- send), then record the outcome. A row left SENDING by a crash is reclaimed
-- after 10 minutes. Service role only.
-- -----------------------------------------------------------------------------
create or replace function public.claim_email_outbox(p_limit integer default 20)
returns setof public.email_outbox
language sql
volatile
security definer
set search_path = ''
as $$
  update public.email_outbox o
  set status = 'SENDING', attempts = o.attempts + 1, next_attempt_at = now() + interval '10 minutes'
  where o.id in (
    select e.id from public.email_outbox e
    where e.status in ('PENDING', 'SENDING') and e.next_attempt_at <= now() and e.attempts < 10
    order by e.next_attempt_at
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    for update skip locked
  )
  returning o.*;
$$;

create or replace function public.finish_email_outbox(p_id uuid, p_error text default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.email_outbox
  set status = case when p_error is null then 'SENT'::public.email_status
                    when attempts >= 4 then 'FAILED'::public.email_status
                    else 'PENDING'::public.email_status end,
      sent_at = case when p_error is null then now() end,
      last_error = left(p_error, 1000),
      next_attempt_at = case when p_error is null or attempts >= 4 then next_attempt_at
                             else now() + make_interval(mins => power(2, attempts)::int) end
  where id = p_id and status = 'SENDING';
$$;

create or replace function public.claim_admin_alerts(p_limit integer default 20)
returns setof public.admin_alerts
language sql
volatile
security definer
set search_path = ''
as $$
  update public.admin_alerts a
  set status = 'SENDING', attempts = a.attempts + 1, next_attempt_at = now() + interval '10 minutes'
  where a.id in (
    select x.id from public.admin_alerts x
    where x.status in ('PENDING', 'SENDING') and x.next_attempt_at <= now() and x.attempts < 10
    order by x.next_attempt_at
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    for update skip locked
  )
  returning a.*;
$$;

create or replace function public.finish_admin_alert(p_id uuid, p_error text default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.admin_alerts
  set status = case when p_error is null then 'SENT'::public.email_status
                    when attempts >= 4 then 'FAILED'::public.email_status
                    else 'PENDING'::public.email_status end,
      sent_at = case when p_error is null then now() end,
      last_error = left(p_error, 1000),
      next_attempt_at = case when p_error is null or attempts >= 4 then next_attempt_at
                             else now() + make_interval(mins => power(2, attempts)::int) end
  where id = p_id and status = 'SENDING';
$$;

revoke execute on function public.claim_email_outbox(integer) from public;
revoke execute on function public.finish_email_outbox(uuid, text) from public;
revoke execute on function public.claim_admin_alerts(integer) from public;
revoke execute on function public.finish_admin_alert(uuid, text) from public;
grant execute on function public.claim_email_outbox(integer) to service_role;
grant execute on function public.finish_email_outbox(uuid, text) to service_role;
grant execute on function public.claim_admin_alerts(integer) to service_role;
grant execute on function public.finish_admin_alert(uuid, text) to service_role;

-- -----------------------------------------------------------------------------
-- Investors may mark all their notifications read in one call.
-- -----------------------------------------------------------------------------
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with done as (
    update public.notifications
    set read_at = now()
    where user_id = (select auth.uid())
      and read_at is null
      and (p_ids is null or id = any (p_ids))
    returning 1
  )
  select count(*)::int from done;
$$;

revoke execute on function public.mark_notifications_read(uuid[]) from public;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- -----------------------------------------------------------------------------
-- Realtime: the bell and support threads update live. RLS still applies.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.tickets, public.ticket_messages;
  end if;
end;
$$;
