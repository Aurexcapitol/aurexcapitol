-- =============================================================================
-- 0900 · Investor referrals page (B8, spec 1.8 / 1.9 / 3.9)
--
-- Investors cannot read other profiles (RLS), so their direct referrals and
-- the names on their commission rows come through these two read-only
-- functions. Both are scoped to auth.uid() and expose no user id, email,
-- wallet or IP: only a masked name, the join date and investment status.
--
-- Ledger convention the daily engine (B4) must follow:
--   REFERRAL_COMMISSION rows are written on the referrer's PENDING_REFERRAL
--   bucket with reference_id = the referee's profile id.
-- =============================================================================

-- Ledger order. Rows written in one transaction (a daily run credits many
-- commissions and may sweep in the same run) share created_at = now(), so
-- created_at alone cannot order them. seq is the exact insertion order.
alter table public.ledger_transactions
  add column seq bigint generated always as identity;

create unique index ledger_user_seq_idx on public.ledger_transactions (user_id, seq desc);

-- "Martina Okafor" -> "M***a"; with no name, the email's local part is masked.
create or replace function public.mask_referee(p public.profiles)
returns text
language sql
immutable
set search_path = ''
as $$
  select public.mask_display_name(
    coalesce(nullif(btrim(p.full_name), ''), split_part(p.email, '@', 1))
  );
$$;

revoke execute on function public.mask_referee(public.profiles) from public;

-- -----------------------------------------------------------------------------
-- Direct referrals of the signed-in investor, newest first.
--   investment_status: ACTIVE | EXIT_PENDING | CLOSED | NONE
--   earned_usd: lifetime commission credited to the caller from this referee
-- -----------------------------------------------------------------------------
create or replace function public.my_referrals()
returns table (
  ref_key            text,
  display_name       text,
  joined_at          timestamptz,
  investment_status  text,
  earned_usd         numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    left(md5(p.id::text), 12),
    public.mask_referee(p),
    p.created_at,
    coalesce(i.status::text, 'NONE'),
    coalesce((
      select sum(l.amount_usd)
      from public.ledger_transactions l
      where l.user_id = (select auth.uid())
        and l.event_type = 'REFERRAL_COMMISSION'
        and l.reference_id = p.id
    ), 0)::numeric(18, 2)
  from public.profiles p
  left join public.investments i on i.user_id = p.id
  where (select auth.uid()) is not null
    and p.referred_by = (select auth.uid())
  order by p.created_at desc, p.id
  limit 500;
$$;

-- -----------------------------------------------------------------------------
-- The caller's PENDING_REFERRAL bucket movements, newest first: commission
-- credits (with the masked referee), sweeps to withdrawable, adjustments.
-- -----------------------------------------------------------------------------
create or replace function public.my_referral_earnings(max_rows integer default 30)
returns table (
  id                 uuid,
  created_at         timestamptz,
  event_type         text,
  direction          text,
  amount_usd         numeric,
  balance_after_usd  numeric,
  referee_name       text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    l.created_at,
    l.event_type::text,
    l.direction::text,
    l.amount_usd,
    l.balance_after_usd,
    case when p.id is not null then public.mask_referee(p) end
  from public.ledger_transactions l
  -- Only ever name the caller's own referees.
  left join public.profiles p
    on l.event_type = 'REFERRAL_COMMISSION'
   and p.id = l.reference_id
   and p.referred_by = l.user_id
  where (select auth.uid()) is not null
    and l.user_id = (select auth.uid())
    and l.bucket = 'PENDING_REFERRAL'
  order by l.seq desc
  limit least(greatest(coalesce(max_rows, 30), 1), 100);
$$;

revoke execute on function public.my_referrals() from public;
revoke execute on function public.my_referral_earnings(integer) from public;
grant execute on function public.my_referrals() to authenticated;
grant execute on function public.my_referral_earnings(integer) to authenticated;
