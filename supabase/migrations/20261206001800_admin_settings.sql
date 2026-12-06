-- =============================================================================
-- B9 Admin: settings (spec 2.4, 2.10, 3.10).
--
--   admin_get_settings()                        every setting, incl. admin-only ones
--   admin_update_settings(jsonb)                limits, referral %, feed, VIP chat, footer
--   admin_save_payout_network(id|null, jsonb)   payout rails + flat fee
--   admin_save_deposit_wallet(id|null, jsonb)   receiving addresses
--   admin_set_payout_on_feed(withdrawal, bool)  hide one payout from the homepage
--   admin_save_testimonial(id|null, jsonb)      real investors only, consent recorded
--   admin_delete_testimonial(id)
--
-- Each change is validated, logged to admin_actions with a before/after diff,
-- and direct table writes are revoked so nothing bypasses the log.
-- =============================================================================

-- Fields whose value changed between two rows, as {field: [old, new]}.
create or replace function public.jsonb_diff(p_old jsonb, p_new jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_array(p_old->k, p_new->k)), '{}'::jsonb)
  from jsonb_object_keys(p_new) k
  where k not in ('created_at', 'updated_at', 'updated_by')
    and p_old->k is distinct from p_new->k;
$$;

revoke execute on function public.jsonb_diff(jsonb, jsonb) from public;

create or replace function public.clean_url(p_url text, p_label text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  u text := nullif(btrim(coalesce(p_url, '')), '');
begin
  if u is null then
    return null;
  end if;
  if u !~* '^https://[^\s/$.?#][^\s]*$' or char_length(u) > 300 then
    raise exception 'AX422: % must be a full https:// link', p_label;
  end if;
  return u;
end;
$$;

revoke execute on function public.clean_url(text, text) from public;

-- ---- system settings -----------------------------------------------------------------

create or replace function public.admin_get_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return (
    select to_jsonb(s) || jsonb_build_object(
      'updated_by_name', (select coalesce(p.full_name, p.email) from public.profiles p where p.id = s.updated_by))
    from public.system_settings s where s.id
  );
end;
$$;

create or replace function public.admin_update_settings(p_data jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  old_row public.system_settings;
  new_row public.system_settings;
  v_pct numeric;
  v_min numeric;
  v_feed boolean;
  v_email text := lower(btrim(coalesce(p_data->>'support_email', '')));
  diff jsonb;
begin
  begin
    v_pct := round((p_data->>'referral_commission_pct')::numeric, 2);
    v_min := round((p_data->>'min_withdrawal_usd')::numeric, 2);
    v_feed := (p_data->>'homepage_feed_enabled')::boolean;
  exception when others then
    raise exception 'AX422: one of the numbers is not valid';
  end;
  if v_pct is null or v_pct < 0 or v_pct > 50 then
    raise exception 'AX422: the referral commission is 0%% to 50%% of the referee''s daily profit';
  end if;
  if v_min is null or v_min < 1 or v_min > 100000 then
    raise exception 'AX422: the minimum withdrawal must be between $1 and $100,000';
  end if;
  if v_feed is null then
    raise exception 'AX422: say whether the homepage feed is on';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'AX422: enter a valid support email';
  end if;
  if char_length(coalesce(p_data->>'legal_entity_name', '')) > 160
     or char_length(coalesce(p_data->>'jurisdiction', '')) > 160 then
    raise exception 'AX422: keep the legal name and jurisdiction under 160 characters';
  end if;

  select * into old_row from public.system_settings where id for update;
  update public.system_settings set
    referral_commission_pct = v_pct,
    min_withdrawal_usd = v_min,
    homepage_feed_enabled = v_feed,
    vip_chat_whatsapp_url = public.clean_url(p_data->>'vip_chat_whatsapp_url', 'The WhatsApp link'),
    vip_chat_telegram_url = public.clean_url(p_data->>'vip_chat_telegram_url', 'The Telegram link'),
    legal_entity_name = nullif(btrim(coalesce(p_data->>'legal_entity_name', '')), ''),
    jurisdiction = nullif(btrim(coalesce(p_data->>'jurisdiction', '')), ''),
    support_email = v_email,
    updated_by = admin
  where id
  returning * into new_row;

  diff := public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row));
  if diff <> '{}'::jsonb then
    perform public.log_admin_action(admin, 'SETTINGS_UPDATED', 'system_settings', 'true', diff);
  end if;
end;
$$;

-- ---- payout networks -----------------------------------------------------------------

create or replace function public.admin_save_payout_network(p_id uuid, p_data jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  old_row public.payout_networks;
  new_row public.payout_networks;
  v_coin text := upper(btrim(coalesce(p_data->>'coin_symbol', '')));
  v_net text := upper(btrim(coalesce(p_data->>'network', '')));
  v_fee numeric;
  v_url text := nullif(btrim(coalesce(p_data->>'explorer_tx_url', '')), '');
  v_active boolean := coalesce((p_data->>'is_active')::boolean, true);
begin
  begin
    v_fee := round((p_data->>'flat_fee_usd')::numeric, 2);
  exception when others then
    raise exception 'AX422: the fee is not a valid amount';
  end;
  if v_coin not in ('USDT', 'USDC') then
    raise exception 'AX422: payouts are in USDT or USDC only';
  end if;
  if v_net !~ '^[A-Z0-9-]{2,30}$' then
    raise exception 'AX422: name the network, e.g. TRC20 or ERC20';
  end if;
  if v_fee is null or v_fee < 0 or v_fee > 1000 then
    raise exception 'AX422: the flat fee is $0 to $1,000';
  end if;
  if v_url is not null then
    v_url := public.clean_url(v_url, 'The explorer link');
    if position('{txid}' in v_url) = 0 then
      raise exception 'AX422: the explorer link must contain {txid} where the hash goes';
    end if;
  end if;

  if p_id is null then
    insert into public.payout_networks (coin_symbol, network, flat_fee_usd, explorer_tx_url, is_active)
    values (v_coin, v_net, v_fee, v_url, v_active)
    returning * into new_row;
    perform public.log_admin_action(admin, 'PAYOUT_NETWORK_CREATED', 'payout_networks', new_row.id::text,
      to_jsonb(new_row) - 'created_at' - 'updated_at');
    return new_row.id;
  end if;

  select * into old_row from public.payout_networks where id = p_id for update;
  if not found then
    raise exception 'AX404: payout network not found';
  end if;
  update public.payout_networks
  set coin_symbol = v_coin, network = v_net, flat_fee_usd = v_fee,
      explorer_tx_url = v_url, is_active = v_active
  where id = p_id
  returning * into new_row;
  if public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row)) <> '{}'::jsonb then
    perform public.log_admin_action(admin, 'PAYOUT_NETWORK_UPDATED', 'payout_networks', p_id::text,
      jsonb_build_object('network', v_coin || ' ' || v_net,
                         'changes', public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row))));
  end if;
  return p_id;
exception
  when unique_violation then
    raise exception 'AX409: % on % already exists', v_coin, v_net;
end;
$$;

-- ---- deposit wallets -----------------------------------------------------------------

create or replace function public.admin_save_deposit_wallet(p_id uuid, p_data jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  old_row public.deposit_wallets;
  new_row public.deposit_wallets;
  v_coin text := upper(btrim(coalesce(p_data->>'coin_symbol', '')));
  v_net text := upper(btrim(coalesce(p_data->>'network', '')));
  v_addr text := btrim(coalesce(p_data->>'wallet_address', ''));
  v_instr text := nullif(btrim(coalesce(p_data->>'instructions', '')), '');
  v_scope public.tier_scope;
  v_active boolean := coalesce((p_data->>'is_active')::boolean, true);
begin
  begin
    v_scope := coalesce(p_data->>'tier_scope', 'STANDARD_AND_VIP')::public.tier_scope;
  exception when others then
    raise exception 'AX422: choose who the wallet is for';
  end;
  if v_coin not in ('USDT', 'USDC', 'BTC', 'ETH') then
    raise exception 'AX422: coins are USDT, USDC, BTC or ETH';
  end if;
  if v_net !~ '^[A-Z0-9-]{2,30}$' then
    raise exception 'AX422: name the network, e.g. TRC20, ERC20 or BTC';
  end if;
  if v_addr !~ '^[A-Za-z0-9:_-]{20,128}$' then
    raise exception 'AX422: paste the full wallet address (letters and digits only)';
  end if;
  if v_instr is not null and char_length(v_instr) > 500 then
    raise exception 'AX422: keep the instructions under 500 characters';
  end if;
  if v_coin in ('BTC', 'ETH') and v_scope <> 'VIP_ONLY' then
    raise exception 'AX422: BTC and ETH wallets are for VIP tiers only';
  end if;

  if p_id is null then
    insert into public.deposit_wallets (coin_symbol, network, wallet_address, instructions, tier_scope, is_active)
    values (v_coin, v_net, v_addr, v_instr, v_scope, v_active)
    returning * into new_row;
    perform public.log_admin_action(admin, 'DEPOSIT_WALLET_CREATED', 'deposit_wallets', new_row.id::text,
      to_jsonb(new_row) - 'created_at' - 'updated_at');
    return new_row.id;
  end if;

  select * into old_row from public.deposit_wallets where id = p_id for update;
  if not found then
    raise exception 'AX404: wallet not found';
  end if;
  update public.deposit_wallets
  set coin_symbol = v_coin, network = v_net, wallet_address = v_addr, instructions = v_instr,
      tier_scope = v_scope, is_active = v_active
  where id = p_id
  returning * into new_row;
  if public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row)) <> '{}'::jsonb then
    perform public.log_admin_action(admin, 'DEPOSIT_WALLET_UPDATED', 'deposit_wallets', p_id::text,
      jsonb_build_object('wallet', v_coin || ' ' || v_net,
                         'changes', public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row))));
  end if;
  return p_id;
exception
  when unique_violation then
    raise exception 'AX409: that % % address is already listed', v_coin, v_net;
end;
$$;

-- ---- homepage feed -------------------------------------------------------------------

create or replace function public.admin_set_payout_on_feed(p_withdrawal_id uuid, p_show boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
begin
  update public.withdrawals set show_on_homepage = p_show
  where id = p_withdrawal_id and show_on_homepage is distinct from p_show;
  if not found and not exists (select 1 from public.withdrawals where id = p_withdrawal_id) then
    raise exception 'AX404: payout not found';
  end if;
  perform public.log_admin_action(admin, case when p_show then 'FEED_PAYOUT_SHOWN' else 'FEED_PAYOUT_HIDDEN' end,
    'withdrawals', p_withdrawal_id::text, '{}'::jsonb);
end;
$$;

-- ---- testimonials --------------------------------------------------------------------
-- Real investors only: the quote must be linked to an account with at least
-- one approved deposit, and the date consent was given is required.

create or replace function public.admin_save_testimonial(p_id uuid, p_data jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  old_row public.testimonials;
  new_row public.testimonials;
  v_email text := lower(btrim(coalesce(p_data->>'investor_email', '')));
  v_user uuid;
  v_name text := btrim(regexp_replace(coalesce(p_data->>'author_display_name', ''), '\s+', ' ', 'g'));
  v_loc text := nullif(btrim(coalesce(p_data->>'author_location', '')), '');
  v_body text := btrim(coalesce(p_data->>'body', ''));
  v_rating smallint;
  v_consent date;
  v_pub boolean := coalesce((p_data->>'is_published')::boolean, false);
  v_sort int;
begin
  begin
    v_rating := nullif(p_data->>'rating', '')::smallint;
    v_consent := (p_data->>'consent_date')::date;
    v_sort := coalesce(nullif(p_data->>'sort_order', '')::int, 0);
  exception when others then
    raise exception 'AX422: check the rating, consent date and position';
  end;

  select id into v_user from public.profiles where lower(email) = v_email;
  if v_user is null then
    raise exception 'AX404: no investor account uses that email';
  end if;
  if not exists (select 1 from public.deposits d where d.user_id = v_user and d.status = 'APPROVED') then
    raise exception 'AX422: testimonials must come from investors with an approved deposit';
  end if;
  if char_length(v_name) not between 2 and 60 then
    raise exception 'AX422: the display name needs 2 to 60 characters';
  end if;
  if v_loc is not null and char_length(v_loc) > 60 then
    raise exception 'AX422: keep the location under 60 characters';
  end if;
  if char_length(v_body) not between 10 and 600 then
    raise exception 'AX422: the quote needs 10 to 600 characters';
  end if;
  if v_rating is not null and v_rating not between 1 and 5 then
    raise exception 'AX422: the rating is 1 to 5';
  end if;
  if v_consent is null or v_consent > (now() at time zone 'utc')::date then
    raise exception 'AX422: record the date the investor gave consent (not in the future)';
  end if;

  if p_id is null then
    insert into public.testimonials (user_id, author_display_name, author_location, body, rating,
                                     consent_recorded_at, is_published, sort_order)
    values (v_user, v_name, v_loc, v_body, v_rating, v_consent::timestamp at time zone 'utc', v_pub, v_sort)
    returning * into new_row;
    perform public.log_admin_action(admin, 'TESTIMONIAL_CREATED', 'testimonials', new_row.id::text,
      to_jsonb(new_row) - 'created_at');
    return new_row.id;
  end if;

  select * into old_row from public.testimonials where id = p_id for update;
  if not found then
    raise exception 'AX404: testimonial not found';
  end if;
  update public.testimonials
  set user_id = v_user, author_display_name = v_name, author_location = v_loc, body = v_body,
      rating = v_rating, consent_recorded_at = v_consent::timestamp at time zone 'utc',
      is_published = v_pub, sort_order = v_sort
  where id = p_id
  returning * into new_row;
  if public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row)) <> '{}'::jsonb then
    perform public.log_admin_action(admin, 'TESTIMONIAL_UPDATED', 'testimonials', p_id::text,
      public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row)));
  end if;
  return p_id;
end;
$$;

create or replace function public.admin_delete_testimonial(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  old_row public.testimonials;
begin
  delete from public.testimonials where id = p_id returning * into old_row;
  if not found then
    raise exception 'AX404: testimonial not found';
  end if;
  perform public.log_admin_action(admin, 'TESTIMONIAL_DELETED', 'testimonials', p_id::text,
    to_jsonb(old_row) - 'created_at');
end;
$$;

-- ---- grants ---------------------------------------------------------------------------

revoke execute on function public.admin_get_settings() from public, anon;
revoke execute on function public.admin_update_settings(jsonb) from public, anon;
revoke execute on function public.admin_save_payout_network(uuid, jsonb) from public, anon;
revoke execute on function public.admin_save_deposit_wallet(uuid, jsonb) from public, anon;
revoke execute on function public.admin_set_payout_on_feed(uuid, boolean) from public, anon;
revoke execute on function public.admin_save_testimonial(uuid, jsonb) from public, anon;
revoke execute on function public.admin_delete_testimonial(uuid) from public, anon;
grant execute on function public.admin_get_settings() to authenticated;
grant execute on function public.admin_update_settings(jsonb) to authenticated;
grant execute on function public.admin_save_payout_network(uuid, jsonb) to authenticated;
grant execute on function public.admin_save_deposit_wallet(uuid, jsonb) to authenticated;
grant execute on function public.admin_set_payout_on_feed(uuid, boolean) to authenticated;
grant execute on function public.admin_save_testimonial(uuid, jsonb) to authenticated;
grant execute on function public.admin_delete_testimonial(uuid) to authenticated;

-- Every change goes through the audited functions above; admins keep read access.
revoke insert, update, delete on public.deposit_wallets from authenticated;
drop policy if exists deposit_wallets_admin_all on public.deposit_wallets;
create policy deposit_wallets_select_admin on public.deposit_wallets
  for select to authenticated using ((select public.is_admin()));

revoke insert, update, delete on public.payout_networks from authenticated;
drop policy if exists payout_networks_insert_admin on public.payout_networks;
drop policy if exists payout_networks_update_admin on public.payout_networks;
drop policy if exists payout_networks_delete_admin on public.payout_networks;

revoke insert, update, delete on public.testimonials from authenticated;
drop policy if exists testimonials_insert_admin on public.testimonials;
drop policy if exists testimonials_update_admin on public.testimonials;
drop policy if exists testimonials_delete_admin on public.testimonials;
