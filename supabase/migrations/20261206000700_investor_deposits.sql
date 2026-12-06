-- =============================================================================
-- 0700 · Investor deposits (B6, spec 1.3 / 3.1 / 3.2)
--
--   reveal_deposit_wallets  (authenticated)  risk-terms gate: records an
--       acceptance (or reuses one from the last 24 h on the current terms
--       version) and only then returns the deposit wallets for that tier.
--   submit_deposit          (service_role)   called by the server action after
--       it has verified the session and, for BTC/ETH, fetched the USD rate
--       itself. Never granted to clients, so a browser cannot choose its own
--       rate, user or proof path.
-- =============================================================================

-- Errors raised here carry a stable code in the message prefix ("AX###: ...")
-- so the app can map them to friendly copy without parsing prose.

-- -----------------------------------------------------------------------------
-- Shared eligibility check: can this user fund this package right now?
-- Returns the package row or raises.
-- -----------------------------------------------------------------------------
create or replace function public.assert_package_fundable(p_user_id uuid, p_package_id uuid)
returns public.packages
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pkg public.packages;
  kyc public.kyc_status;
begin
  select * into pkg from public.packages where id = p_package_id;
  if not found then
    raise exception 'AX404: tier not found';
  end if;

  if pkg.visibility = 'SOLD_OUT' then
    raise exception 'AX409: this tier is full and closed to new deposits';
  end if;

  if pkg.visibility = 'HIDDEN_INVITE' and not exists (
    select 1 from public.user_package_access a
    where a.user_id = p_user_id and a.package_id = pkg.id
  ) then
    raise exception 'AX404: tier not found';
  end if;

  if pkg.is_vip then
    select kyc_status into kyc from public.profiles where id = p_user_id;
    if kyc is distinct from 'APPROVED' then
      raise exception 'AX403: identity verification is required for VIP tiers';
    end if;
  end if;

  if exists (
    select 1 from public.investments i
    where i.user_id = p_user_id and i.status = 'EXIT_PENDING'
  ) then
    raise exception 'AX423: deposits are closed while a capital exit is pending';
  end if;

  return pkg;
end;
$$;

revoke execute on function public.assert_package_fundable(uuid, uuid) from public;

-- -----------------------------------------------------------------------------
-- Risk-terms gate + wallet reveal.
--   p_accept = true  : record a new acceptance (explicit checkbox in the UI)
--   p_accept = false : reuse a valid acceptance if one exists, else raise AX428
-- Wallets: active, coin allowed by the tier, VIP_ONLY wallets for VIP tiers only.
-- -----------------------------------------------------------------------------
create or replace function public.reveal_deposit_wallets(
  p_package_id uuid,
  p_accept boolean default false,
  p_user_agent text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  pkg public.packages;
  terms text;
  acc public.risk_acceptances;
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  pkg := public.assert_package_fundable(uid, p_package_id);
  select risk_terms_version into terms from public.system_settings limit 1;

  if p_accept then
    -- The IP is attached by the server action (it sees the real client IP).
    insert into public.risk_acceptances (user_id, package_id, terms_version, user_agent)
    values (uid, pkg.id, terms, left(p_user_agent, 400))
    returning * into acc;
  else
    select * into acc
    from public.risk_acceptances r
    where r.user_id = uid
      and r.package_id = pkg.id
      and r.terms_version = terms
      and r.accepted_at > now() - interval '24 hours'
    order by r.accepted_at desc
    limit 1;
    if not found then
      raise exception 'AX428: accept the risk terms to see deposit wallets';
    end if;
  end if;

  return jsonb_build_object(
    'acceptance_id', acc.id,
    'accepted_at', acc.accepted_at,
    'terms_version', acc.terms_version,
    'wallets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id,
        'coin', w.coin_symbol,
        'network', w.network,
        'address', w.wallet_address,
        'instructions', w.instructions
      ) order by array_position(array['USDT', 'USDC', 'BTC', 'ETH'], w.coin_symbol), w.network)
      from public.deposit_wallets w
      where w.is_active
        and w.coin_symbol = any (pkg.allowed_coins)
        and (w.tier_scope = 'STANDARD_AND_VIP' or pkg.is_vip)
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.reveal_deposit_wallets(uuid, boolean, text) from public;
grant execute on function public.reveal_deposit_wallets(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Deposit submission (service role only).
-- Initial deposit: amount must sit inside the tier's range.
-- Top-up / upgrade: current principal + amount must sit inside the target
-- tier's range (same tier = top-up, another tier = upgrade).
-- -----------------------------------------------------------------------------
create or replace function public.submit_deposit(
  p_user_id uuid,
  p_acceptance_id uuid,
  p_wallet_id uuid,
  p_coin_amount numeric,
  p_txid text,
  p_usd_rate numeric,
  p_rate_source public.rate_source,
  p_proof_path text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  acc public.risk_acceptances;
  pkg public.packages;
  wal public.deposit_wallets;
  inv public.investments;
  terms text;
  usd numeric(18, 2);
  total numeric(18, 2);
  dtype public.deposit_type := 'INITIAL'::public.deposit_type;
  clean_txid text := btrim(p_txid);
  new_id uuid;
begin
  -- Serialise submissions per user (double-click, two tabs).
  perform pg_advisory_xact_lock(hashtextextended('deposit:' || p_user_id::text, 0));

  select * into acc from public.risk_acceptances where id = p_acceptance_id and user_id = p_user_id;
  select risk_terms_version into terms from public.system_settings limit 1;
  if acc.id is null or acc.terms_version <> terms
     or acc.accepted_at < now() - interval '24 hours' then
    raise exception 'AX428: your risk-terms acceptance has expired, accept the terms again';
  end if;

  pkg := public.assert_package_fundable(p_user_id, acc.package_id);

  select * into wal from public.deposit_wallets where id = p_wallet_id and is_active;
  if not found
     or not (wal.coin_symbol = any (pkg.allowed_coins))
     or (wal.tier_scope = 'VIP_ONLY' and not pkg.is_vip) then
    raise exception 'AX422: that deposit wallet is not available for this tier';
  end if;

  if p_coin_amount is null or p_coin_amount <= 0 then
    raise exception 'AX422: enter the amount you sent';
  end if;

  if wal.coin_symbol in ('USDT', 'USDC') then
    if p_rate_source <> 'STABLE_PEG' or p_usd_rate <> 1 then
      raise exception 'AX422: stablecoins are valued at 1 USD';
    end if;
  elsif p_rate_source = 'STABLE_PEG' or p_usd_rate is null or p_usd_rate <= 0 then
    raise exception 'AX503: a live USD rate is required for % deposits', wal.coin_symbol;
  end if;

  usd := round(p_coin_amount * p_usd_rate, 2);

  if char_length(clean_txid) not between 10 and 128 or clean_txid !~ '^[A-Za-z0-9:_-]+$' then
    raise exception 'AX422: that transaction hash does not look valid';
  end if;

  if exists (select 1 from public.deposits d where lower(btrim(d.txid)) = lower(clean_txid)) then
    raise exception 'AX409: this transaction hash has already been submitted';
  end if;

  if exists (select 1 from public.deposits d where d.user_id = p_user_id and d.status = 'PENDING') then
    raise exception 'AX409: you already have a deposit under review';
  end if;

  if p_proof_path is not null and (
    split_part(p_proof_path, '/', 1) <> p_user_id::text
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'deposit-proofs' and o.name = p_proof_path
    )
  ) then
    raise exception 'AX422: the payment screenshot could not be found, upload it again';
  end if;

  select * into inv from public.investments where user_id = p_user_id and status = 'ACTIVE';
  if found then
    dtype := 'UPGRADE_TOPUP'::public.deposit_type;
    total := inv.principal_usd + usd;
  else
    total := usd;
  end if;

  if total < pkg.min_deposit or (pkg.max_deposit is not null and total > pkg.max_deposit) then
    raise exception 'AX422: % needs a total between % and % (this deposit makes %)',
      pkg.name,
      chr(36) || to_char(pkg.min_deposit, 'FM999,999,999,990.00'),
      coalesce(chr(36) || to_char(pkg.max_deposit, 'FM999,999,999,990.00'), 'no limit'),
      chr(36) || to_char(total, 'FM999,999,999,990.00');
  end if;

  insert into public.deposits (
    user_id, package_id, deposit_type, deposit_wallet_id, risk_acceptance_id,
    coin_symbol, network, claimed_coin_amount, claimed_usd_amount,
    locked_usd_rate, rate_source, rate_locked_at, txid, proof_storage_path
  ) values (
    p_user_id, pkg.id, dtype, wal.id, acc.id,
    wal.coin_symbol, wal.network, p_coin_amount, usd,
    p_usd_rate, p_rate_source, now(), clean_txid, p_proof_path
  )
  returning id into new_id;

  return new_id;
exception
  when unique_violation then
    -- Race with the unique indexes (global TXID, one pending per user).
    raise exception 'AX409: this deposit was already submitted';
end;
$$;

revoke execute on function public.submit_deposit(uuid, uuid, uuid, numeric, text, numeric, public.rate_source, text) from public;
grant execute on function public.submit_deposit(uuid, uuid, uuid, numeric, text, numeric, public.rate_source, text) to service_role;
