-- =============================================================================
-- 0600 · Public data for the marketing landing page (spec 2.2, 3.10)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Footer identity, editable from Admin Settings without code changes.
-- -----------------------------------------------------------------------------
alter table public.system_settings
  add column legal_entity_name text check (legal_entity_name is null or char_length(legal_entity_name) <= 160),
  add column jurisdiction      text check (jurisdiction is null or char_length(jurisdiction) <= 160),
  add column support_email     text not null default 'support@aurexcapital.com'
    check (support_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

grant select (legal_entity_name, jurisdiction, support_email)
  on public.system_settings to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Masks a display name for public display: "Martina Okafor" -> "M***a".
-- -----------------------------------------------------------------------------
create or replace function public.mask_display_name(name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when name is null or btrim(name) = '' then 'Investor'
    when char_length(split_part(btrim(name), ' ', 1)) <= 2
      then left(split_part(btrim(name), ' ', 1), 1) || '***'
    else left(split_part(btrim(name), ' ', 1), 1) || '***' || right(split_part(btrim(name), ' ', 1), 1)
  end;
$$;

revoke execute on function public.mask_display_name(text) from public;

-- -----------------------------------------------------------------------------
-- Recent payouts feed: only REAL withdrawals that were actually PAID, not
-- hidden by the admin, and only while the global feed toggle is on.
-- No fabricated or "curated launch" entries exist anywhere in the schema.
-- Exposes no user id, email or destination wallet.
-- -----------------------------------------------------------------------------
create or replace function public.public_recent_payouts(max_rows integer default 10)
returns table (
  id               uuid,
  display_name     text,
  amount_usd       numeric,
  payout_coin      text,
  payout_network   text,
  paid_at          timestamptz,
  outgoing_txid    text,
  explorer_url     text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    w.id,
    public.mask_display_name(p.full_name),
    w.net_usd_amount,
    w.payout_coin,
    w.payout_network,
    w.paid_at,
    w.outgoing_txid,
    case when pn.explorer_tx_url is not null
      then replace(pn.explorer_tx_url, '{txid}', w.outgoing_txid)
    end
  from public.withdrawals w
  join public.profiles p on p.id = w.user_id
  left join public.payout_networks pn
    on pn.coin_symbol = w.payout_coin and pn.network = w.payout_network
  where w.status = 'PAID'
    and w.show_on_homepage
    and (select s.homepage_feed_enabled from public.system_settings s where s.id)
  order by w.paid_at desc
  limit least(greatest(coalesce(max_rows, 10), 1), 20);
$$;

revoke execute on function public.public_recent_payouts(integer) from public;
grant execute on function public.public_recent_payouts(integer) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Fix: anon cannot execute is_admin(), so a policy that calls it for anon
-- made every anonymous testimonials read fail. Split public and admin reads.
-- -----------------------------------------------------------------------------
drop policy testimonials_select_published on public.testimonials;

create policy testimonials_select_published on public.testimonials
  for select to anon, authenticated
  using (is_published);

create policy testimonials_select_admin on public.testimonials
  for select to authenticated
  using ((select public.is_admin()));
