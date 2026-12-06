-- =============================================================================
-- 1500 · Admin users directory (B9, spec 2.4 / 3.8)
--
--   admin_user_flags(user_ids)      self-referral / multi-account signals:
--       the same registration IP or the same payout wallet as the referrer, a
--       referee, or any other account. Signals for review, never auto-blocks
--       (identical referrer/referee wallets are already refused when saved).
--   admin_list_users(query, filter, limit, offset)   searchable directory
--   admin_set_package_access(user, package, grant)   HIDDEN_INVITE tiers
-- =============================================================================

create or replace function public.admin_user_flags(p_user_ids uuid[])
returns table (user_id uuid, flag text, relation text, other_user_id uuid, other_email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return query
  with me as (
    select p.id, p.referred_by, p.registration_ip as ip,
           lower(p.payout_wallet_address) as wallet
    from public.profiles p
    where p.id = any (p_user_ids)
  )
  select me.id, 'SAME_IP'::text,
         case when o.id = me.referred_by then 'REFERRER'
              when o.referred_by = me.id then 'REFEREE'
              else 'OTHER' end,
         o.id, o.email
  from me
  join public.profiles o on o.registration_ip = me.ip and o.id <> me.id
  where me.ip is not null
  union all
  select me.id, 'SAME_WALLET'::text,
         case when o.id = me.referred_by then 'REFERRER'
              when o.referred_by = me.id then 'REFEREE'
              else 'OTHER' end,
         o.id, o.email
  from me
  join public.profiles o on lower(o.payout_wallet_address) = me.wallet and o.id <> me.id
  where me.wallet is not null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Directory. p_filter: ALL | INVESTING | NO_INVESTMENT | KYC_PENDING | FLAGGED | ADMINS
-- Search matches email, name or referral code (case-insensitive).
-- -----------------------------------------------------------------------------
create or replace function public.admin_list_users(
  p_query text default null,
  p_filter text default 'ALL',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  email text,
  full_name text,
  role public.app_role,
  kyc_status public.kyc_status,
  created_at timestamptz,
  investment_status public.investment_status,
  package_name text,
  principal_usd numeric,
  withdrawable_usd numeric,
  referrer_email text,
  referral_count bigint,
  flags text[],
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := nullif(btrim(coalesce(p_query, '')), '');
  pattern text;
begin
  perform public.assert_admin();
  if q is not null then
    -- Treat the search text literally (escape LIKE wildcards).
    pattern := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with base as (
    select p.*,
           i.status as inv_status, i.principal_usd as inv_principal,
           i.withdrawable_balance_usd as inv_withdrawable, k.name as pkg_name,
           r.email as ref_email,
           (select count(*) from public.profiles c where c.referred_by = p.id) as refs,
           coalesce((
             select array_agg(distinct f.flag || ':' || f.relation order by f.flag || ':' || f.relation)
             from public.admin_user_flags(array[p.id]) f
           ), array[]::text[]) as user_flags
    from public.profiles p
    left join public.investments i on i.user_id = p.id
    left join public.packages k on k.id = i.package_id
    left join public.profiles r on r.id = p.referred_by
    where pattern is null
       or p.email ilike pattern
       or p.full_name ilike pattern
       or p.referral_code ilike pattern
  ),
  filtered as (
    select * from base b
    where case upper(coalesce(p_filter, 'ALL'))
      when 'INVESTING' then b.inv_status in ('ACTIVE', 'EXIT_PENDING')
      when 'NO_INVESTMENT' then b.inv_status is null or b.inv_status = 'CLOSED'
      when 'KYC_PENDING' then b.kyc_status = 'PENDING'
      when 'FLAGGED' then cardinality(b.user_flags) > 0
      when 'ADMINS' then b.role = 'ADMIN'
      else true
    end
  )
  select f.id, f.email, f.full_name, f.role, f.kyc_status, f.created_at,
         f.inv_status, f.pkg_name, f.inv_principal, f.inv_withdrawable,
         f.ref_email, f.refs, f.user_flags,
         count(*) over ()
  from filtered f
  order by f.created_at desc, f.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- -----------------------------------------------------------------------------
create or replace function public.admin_set_package_access(
  p_user_id uuid, p_package_id uuid, p_grant boolean
)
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
  select * into pkg from public.packages where id = p_package_id;
  if not found then
    raise exception 'AX404: tier not found';
  end if;
  if pkg.visibility <> 'HIDDEN_INVITE' then
    raise exception 'AX422: only invite-only tiers need access granted';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'AX404: investor not found';
  end if;

  if p_grant then
    insert into public.user_package_access (user_id, package_id, granted_by)
    values (p_user_id, pkg.id, admin)
    on conflict do nothing;
    if not found then
      return;
    end if;
  else
    delete from public.user_package_access where user_id = p_user_id and package_id = pkg.id;
    if not found then
      return;
    end if;
  end if;

  perform public.log_admin_action(admin,
    case when p_grant then 'PACKAGE_ACCESS_GRANTED' else 'PACKAGE_ACCESS_REVOKED' end,
    'user_package_access', p_user_id::text, jsonb_build_object('package', pkg.name, 'package_id', pkg.id));
end;
$$;

revoke execute on function public.admin_user_flags(uuid[]) from public;
revoke execute on function public.admin_list_users(text, text, integer, integer) from public;
revoke execute on function public.admin_set_package_access(uuid, uuid, boolean) from public;
grant execute on function public.admin_user_flags(uuid[]) to authenticated;
grant execute on function public.admin_list_users(text, text, integer, integer) to authenticated;
grant execute on function public.admin_set_package_access(uuid, uuid, boolean) to authenticated;

-- Package access now changes only through the audited function.
revoke insert, delete on public.user_package_access from authenticated;
drop policy if exists upa_insert_admin on public.user_package_access;
drop policy if exists upa_delete_admin on public.user_package_access;
