-- =============================================================================
-- 1000 · Investor settings: KYC submission and payout wallet (B7, B3 subset)
--   submit_kyc(...)            in-house KYC into the private kyc-docs bucket
--   change_payout_wallet(...)  whitelisted USDT/USDC wallet, 24 h lockout,
--                              security email + in-app notice (spec 3.5, 3.8)
-- Both run as the signed-in investor (auth.uid()). Errors: "AX###: message".
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Address shape per network family. Mirrored in src/features/settings/schemas.ts
-- for instant form feedback; this function is the authority.
-- -----------------------------------------------------------------------------
create or replace function public.payout_address_valid(p_network text, p_address text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when upper(p_network) in ('TRC20', 'TRON')
      then p_address ~ '^T[1-9A-HJ-NP-Za-km-z]{33}$'
    when upper(p_network) in ('ERC20', 'BEP20', 'POLYGON', 'ARBITRUM', 'OPTIMISM', 'BASE', 'AVAXC')
      then p_address ~ '^0x[0-9a-fA-F]{40}$'
    when upper(p_network) in ('SOL', 'SPL', 'SOLANA')
      then p_address ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'
    else p_address ~ '^[A-Za-z0-9]{20,128}$'
  end;
$$;

revoke execute on function public.payout_address_valid(text, text) from public;

-- -----------------------------------------------------------------------------
-- KYC. Files are uploaded first through server-issued signed URLs to
-- kyc-docs/{user_id}/...; this checks every path is the caller's own and was
-- actually uploaded, then queues the submission for admin review.
-- -----------------------------------------------------------------------------
create or replace function public.submit_kyc(
  p_legal_name text,
  p_dob date,
  p_country text,
  p_id_type public.kyc_id_type,
  p_front_path text,
  p_back_path text,
  p_selfie_path text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  prof public.profiles;
  name text := btrim(regexp_replace(coalesce(p_legal_name, ''), '\s+', ' ', 'g'));
  back text := nullif(btrim(coalesce(p_back_path, '')), '');
  paths text[];
  p text;
  new_id uuid;
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kyc:' || uid::text, 0));
  select * into prof from public.profiles where id = uid for update;

  if prof.kyc_status = 'APPROVED' then
    raise exception 'AX409: your identity is already verified';
  end if;
  if prof.kyc_status = 'PENDING' then
    raise exception 'AX409: your documents are already being reviewed';
  end if;

  if char_length(name) not between 2 and 120 then
    raise exception 'AX422: enter your full legal name as it appears on your ID';
  end if;
  if p_dob is null or p_dob <= date '1900-01-01' or p_dob > current_date then
    raise exception 'AX422: enter a valid date of birth';
  end if;
  if p_dob > (current_date - interval '18 years')::date then
    raise exception 'AX422: you must be 18 or older to invest';
  end if;
  if p_country is null or p_country !~ '^[A-Z]{2}$' then
    raise exception 'AX422: choose your country of residence';
  end if;
  if p_id_type is null then
    raise exception 'AX422: choose an ID document type';
  end if;
  if p_id_type <> 'PASSPORT' and back is null then
    raise exception 'AX422: upload the back of your ID';
  end if;

  paths := array_remove(array[p_front_path, back, p_selfie_path], null);
  if (select count(distinct x) from unnest(paths) x) <> cardinality(paths) then
    raise exception 'AX422: upload a separate image for each document';
  end if;
  foreach p in array paths loop
    if p is null or p not like uid::text || '/%' or not exists (
      select 1 from storage.objects o where o.bucket_id = 'kyc-docs' and o.name = p
    ) then
      raise exception 'AX422: one of your documents did not upload, attach it again';
    end if;
  end loop;

  insert into public.kyc_submissions (
    user_id, legal_full_name, dob, country, id_type, front_doc_path, back_doc_path, selfie_doc_path
  ) values (
    uid, name, p_dob, p_country, p_id_type, p_front_path,
    case when p_id_type = 'PASSPORT' then null else back end, p_selfie_path
  )
  returning id into new_id;

  update public.profiles
  set kyc_status = 'PENDING', kyc_rejection_reason = null
  where id = uid;

  return new_id;
exception
  when unique_violation then
    raise exception 'AX409: your documents are already being reviewed';
end;
$$;

-- -----------------------------------------------------------------------------
-- Payout wallet. Every set or change starts a 24 h withdrawal lockout, is
-- blocked while any payout is pending, and cannot reuse the wallet of the
-- investor's referrer or of anyone they referred (self-referral guard).
-- Shares the withdrawal advisory lock so it cannot race request_withdrawal.
-- -----------------------------------------------------------------------------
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
  first_set boolean;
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

  first_set := prof.payout_wallet_address is null;

  update public.profiles
  set payout_coin = p_coin, payout_network = p_network, payout_wallet_address = addr,
      wallet_unlocked_at = unlocks
  where id = uid;

  insert into public.notifications (user_id, type, title, body, link)
  values (
    uid, 'PAYOUT_WALLET_CHANGED',
    case when first_set then 'Payout wallet added' else 'Payout wallet changed' end,
    format('%s on %s ending %s. Withdrawals unlock in 24 hours. If this was not you, contact support now.',
           p_coin, p_network, right(addr, 6)),
    '/dashboard/settings#wallet'
  );

  -- Security email, sent by the outbox worker (B5). Never blocks this change.
  insert into public.email_outbox (user_id, to_email, template, payload)
  values (
    uid, prof.email, 'payout_wallet_changed',
    jsonb_build_object(
      'coin', p_coin, 'network', p_network, 'address_tail', right(addr, 6),
      'first_set', first_set, 'unlocks_at', unlocks
    )
  );

  return unlocks;
end;
$$;

revoke execute on function public.submit_kyc(text, date, text, public.kyc_id_type, text, text, text) from public;
revoke execute on function public.change_payout_wallet(text, text, text) from public;
grant execute on function public.submit_kyc(text, date, text, public.kyc_id_type, text, text, text) to authenticated;
grant execute on function public.change_payout_wallet(text, text, text) to authenticated;
