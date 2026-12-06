-- =============================================================================
-- B9 Admin: package builder (spec 2.8, 1.11).
--
--   admin_package_stats()               per-tier investors, principal, grandfathered count
--   admin_save_package(id, data jsonb)  create (id null) or edit one tier; logged with a diff
--   admin_delete_package(id)            only tiers nobody has ever used
--
-- Edits reach new deposits only: active investments keep their locked_* copies,
-- and a pending deposit locks the terms in force when it is approved.
-- Direct INSERT/UPDATE/DELETE on packages is revoked so every change is audited.
-- =============================================================================

create or replace function public.admin_package_stats()
returns table (
  package_id uuid,
  investors bigint,
  principal_usd numeric,
  grandfathered bigint,
  pending_deposits bigint,
  invited bigint,
  has_history boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return query
  select p.id,
         (select count(*) from public.investments i
           where i.package_id = p.id and i.status in ('ACTIVE', 'EXIT_PENDING')),
         (select coalesce(sum(i.principal_usd), 0) from public.investments i
           where i.package_id = p.id and i.status in ('ACTIVE', 'EXIT_PENDING')),
         (select count(*) from public.investments i
           where i.package_id = p.id and i.status in ('ACTIVE', 'EXIT_PENDING')
             and (i.locked_target_return_pct <> p.target_return_pct
                  or i.locked_cycle_days <> p.cycle_days
                  or i.locked_exit_notice_days <> p.exit_notice_days)),
         (select count(*) from public.deposits d
           where d.package_id = p.id and d.status = 'PENDING'),
         (select count(*) from public.user_package_access a where a.package_id = p.id),
         exists (select 1 from public.investments i where i.package_id = p.id)
           or exists (select 1 from public.deposits d where d.package_id = p.id)
           or exists (select 1 from public.risk_acceptances r where r.package_id = p.id)
  from public.packages p;
end;
$$;

-- -----------------------------------------------------------------------------
-- p_data keys: name, badge, description, min_deposit, max_deposit, cycle_days,
-- target_return_pct, exit_notice_days, allowed_coins[], is_vip, vip_chat_enabled,
-- perks[], visibility, sort_order. Every key is required (the form sends them all).
-- -----------------------------------------------------------------------------
create or replace function public.admin_save_package(p_id uuid, p_data jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  old_row public.packages;
  new_row public.packages;
  v_name text := btrim(regexp_replace(coalesce(p_data->>'name', ''), '\s+', ' ', 'g'));
  v_badge text := nullif(btrim(coalesce(p_data->>'badge', '')), '');
  v_desc text := nullif(btrim(coalesce(p_data->>'description', '')), '');
  v_min numeric;
  v_max numeric;
  v_cycle int;
  v_pct numeric;
  v_notice int;
  v_coins text[];
  v_vip boolean := coalesce((p_data->>'is_vip')::boolean, false);
  v_chat boolean := coalesce((p_data->>'vip_chat_enabled')::boolean, false);
  v_perks jsonb;
  v_vis public.package_visibility;
  v_sort int := coalesce((p_data->>'sort_order')::int, 0);
  diff jsonb := '{}'::jsonb;
  k text;
begin
  begin
    v_min := round((p_data->>'min_deposit')::numeric, 2);
    v_max := round(nullif(p_data->>'max_deposit', '')::numeric, 2);
    v_cycle := (p_data->>'cycle_days')::int;
    v_pct := round((p_data->>'target_return_pct')::numeric, 3);
    v_notice := (p_data->>'exit_notice_days')::int;
    v_vis := (p_data->>'visibility')::public.package_visibility;
  exception when others then
    raise exception 'AX422: one of the numbers or the visibility is not valid';
  end;

  if char_length(v_name) not between 2 and 60 then
    raise exception 'AX422: the name needs 2 to 60 characters';
  end if;
  if exists (select 1 from public.packages where lower(name) = lower(v_name) and id is distinct from p_id) then
    raise exception 'AX409: another tier is already called %', v_name;
  end if;
  if v_badge is not null and char_length(v_badge) > 30 then
    raise exception 'AX422: keep the badge under 30 characters';
  end if;
  if v_desc is not null and char_length(v_desc) > 400 then
    raise exception 'AX422: keep the description under 400 characters';
  end if;
  if v_min is null or v_min <= 0 then
    raise exception 'AX422: the minimum deposit must be above zero';
  end if;
  if v_max is not null and v_max < v_min then
    raise exception 'AX422: the maximum deposit cannot be below the minimum';
  end if;
  if v_cycle is null or v_cycle not between 1 and 365 then
    raise exception 'AX422: a cycle is 1 to 365 days';
  end if;
  if v_pct is null or v_pct <= 0 or v_pct > 100 then
    raise exception 'AX422: the target return must be above 0%% and at most 100%%';
  end if;
  if v_notice is null or v_notice not between 0 and 90 then
    raise exception 'AX422: the exit notice is 0 to 90 days';
  end if;

  select coalesce(array_agg(distinct upper(c)), '{}') into v_coins
  from jsonb_array_elements_text(coalesce(p_data->'allowed_coins', '[]'::jsonb)) c;
  if cardinality(v_coins) = 0 then
    raise exception 'AX422: allow at least one coin';
  end if;
  if not v_coins <@ array['USDT', 'USDC', 'BTC', 'ETH'] then
    raise exception 'AX422: coins must be USDT, USDC, BTC or ETH';
  end if;
  if not v_vip and v_coins && array['BTC', 'ETH'] then
    raise exception 'AX422: BTC and ETH deposits are for VIP tiers only';
  end if;
  -- Stable order for display.
  select array_agg(c order by array_position(array['USDT', 'USDC', 'BTC', 'ETH'], c))
    into v_coins from unnest(v_coins) c;

  select coalesce(jsonb_agg(to_jsonb(t) order by n), '[]'::jsonb) into v_perks
  from (
    select btrim(regexp_replace(e, '\s+', ' ', 'g')) as t, n
    from jsonb_array_elements_text(coalesce(p_data->'perks', '[]'::jsonb)) with ordinality as x(e, n)
  ) s
  where t <> '';
  if jsonb_array_length(v_perks) > 8 then
    raise exception 'AX422: list at most 8 perks';
  end if;
  if exists (select 1 from jsonb_array_elements_text(v_perks) e where char_length(e) > 80) then
    raise exception 'AX422: keep each perk under 80 characters';
  end if;

  if p_id is null then
    insert into public.packages (
      name, badge, description, min_deposit, max_deposit, cycle_days, target_return_pct,
      exit_notice_days, allowed_coins, is_vip, vip_chat_enabled, perks, visibility, sort_order
    ) values (
      v_name, v_badge, v_desc, v_min, v_max, v_cycle, v_pct,
      v_notice, v_coins, v_vip, v_chat, v_perks, v_vis, v_sort
    )
    returning * into new_row;
    perform public.log_admin_action(admin, 'PACKAGE_CREATED', 'packages', new_row.id::text,
      to_jsonb(new_row) - 'created_at' - 'updated_at');
    return new_row.id;
  end if;

  select * into old_row from public.packages where id = p_id for update;
  if not found then
    raise exception 'AX404: tier not found';
  end if;

  update public.packages set
    name = v_name, badge = v_badge, description = v_desc,
    min_deposit = v_min, max_deposit = v_max, cycle_days = v_cycle,
    target_return_pct = v_pct, exit_notice_days = v_notice, allowed_coins = v_coins,
    is_vip = v_vip, vip_chat_enabled = v_chat, perks = v_perks,
    visibility = v_vis, sort_order = v_sort
  where id = p_id
  returning * into new_row;

  for k in select jsonb_object_keys(to_jsonb(new_row)) loop
    if k not in ('updated_at', 'created_at')
       and to_jsonb(new_row)->k is distinct from to_jsonb(old_row)->k then
      diff := diff || jsonb_build_object(k, jsonb_build_array(to_jsonb(old_row)->k, to_jsonb(new_row)->k));
    end if;
  end loop;

  if diff <> '{}'::jsonb then
    perform public.log_admin_action(admin, 'PACKAGE_UPDATED', 'packages', p_id::text,
      jsonb_build_object('name', new_row.name, 'changes', diff));
  end if;
  return p_id;
end;
$$;

create or replace function public.admin_delete_package(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  pkg public.packages;
begin
  select * into pkg from public.packages where id = p_id for update;
  if not found then
    raise exception 'AX404: tier not found';
  end if;
  if exists (select 1 from public.investments where package_id = p_id)
     or exists (select 1 from public.deposits where package_id = p_id)
     or exists (select 1 from public.risk_acceptances where package_id = p_id) then
    raise exception 'AX409: investors have used this tier, so it stays on record. Set it to Sold out or Invite only to stop new deposits';
  end if;
  delete from public.packages where id = p_id;
  perform public.log_admin_action(admin, 'PACKAGE_DELETED', 'packages', p_id::text,
    to_jsonb(pkg) - 'created_at' - 'updated_at');
end;
$$;

revoke execute on function public.admin_package_stats() from public, anon;
revoke execute on function public.admin_save_package(uuid, jsonb) from public, anon;
revoke execute on function public.admin_delete_package(uuid) from public, anon;
grant execute on function public.admin_package_stats() to authenticated;
grant execute on function public.admin_save_package(uuid, jsonb) to authenticated;
grant execute on function public.admin_delete_package(uuid) to authenticated;

-- Every change goes through the audited functions above.
revoke insert, update, delete on public.packages from authenticated;
drop policy if exists packages_insert_admin on public.packages;
drop policy if exists packages_update_admin on public.packages;
drop policy if exists packages_delete_admin on public.packages;
