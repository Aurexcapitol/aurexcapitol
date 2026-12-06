-- =============================================================================
-- 0400 · Row-Level Security + explicit grants
--
-- Model:
--  * Investors READ only their own rows.
--  * Investors WRITE directly only to non-financial data: their display name,
--    support tickets/messages and notification read-state.
--  * Every money movement goes through SECURITY DEFINER functions (B3/B4) or
--    trusted server code using the service role.
--  * Admin access requires role ADMIN + TOTP session (public.is_admin()).
-- =============================================================================

-- Enable RLS on every table.
alter table public.profiles              enable row level security;
alter table public.packages              enable row level security;
alter table public.user_package_access   enable row level security;
alter table public.investments           enable row level security;
alter table public.deposit_wallets       enable row level security;
alter table public.payout_networks       enable row level security;
alter table public.risk_acceptances      enable row level security;
alter table public.deposits              enable row level security;
alter table public.withdrawals           enable row level security;
alter table public.kyc_submissions       enable row level security;
alter table public.tickets               enable row level security;
alter table public.ticket_messages       enable row level security;
alter table public.system_settings       enable row level security;
alter table public.daily_profit_runs     enable row level security;
alter table public.ledger_transactions   enable row level security;
alter table public.admin_actions         enable row level security;
alter table public.notifications         enable row level security;
alter table public.email_outbox          enable row level security;
alter table public.testimonials          enable row level security;

-- Start from zero, then grant precisely.
revoke all on all tables in schema public from anon, authenticated;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy profiles_update_own_name on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- packages: PUBLIC + SOLD_OUT for everyone; HIDDEN_INVITE only when granted
-- -----------------------------------------------------------------------------
grant select on public.packages to anon, authenticated;
grant insert, update, delete on public.packages to authenticated;

create policy packages_select_public on public.packages
  for select to anon, authenticated
  using (visibility in ('PUBLIC', 'SOLD_OUT'));

create policy packages_select_invited on public.packages
  for select to authenticated
  using (
    visibility = 'HIDDEN_INVITE'
    and exists (
      select 1 from public.user_package_access a
      where a.package_id = packages.id and a.user_id = (select auth.uid())
    )
  );

create policy packages_select_admin on public.packages
  for select to authenticated using ((select public.is_admin()));
create policy packages_insert_admin on public.packages
  for insert to authenticated with check ((select public.is_admin()));
create policy packages_update_admin on public.packages
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy packages_delete_admin on public.packages
  for delete to authenticated using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- user_package_access
-- -----------------------------------------------------------------------------
grant select, insert, delete on public.user_package_access to authenticated;

create policy upa_select_own_or_admin on public.user_package_access
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy upa_insert_admin on public.user_package_access
  for insert to authenticated with check ((select public.is_admin()));
create policy upa_delete_admin on public.user_package_access
  for delete to authenticated using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- investments (read-only from the API)
-- -----------------------------------------------------------------------------
grant select on public.investments to authenticated;

create policy investments_select_own_or_admin on public.investments
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- -----------------------------------------------------------------------------
-- deposit_wallets: admin only. Investors receive addresses solely through the
-- risk-acceptance RPC (B6), never by listing this table.
-- -----------------------------------------------------------------------------
grant select, insert, update, delete on public.deposit_wallets to authenticated;

create policy deposit_wallets_admin_all on public.deposit_wallets
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- payout_networks: active rails visible to investors; admin manages
-- -----------------------------------------------------------------------------
grant select, insert, update, delete on public.payout_networks to authenticated;

create policy payout_networks_select_active on public.payout_networks
  for select to authenticated
  using (is_active or (select public.is_admin()));
create policy payout_networks_insert_admin on public.payout_networks
  for insert to authenticated with check ((select public.is_admin()));
create policy payout_networks_update_admin on public.payout_networks
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy payout_networks_delete_admin on public.payout_networks
  for delete to authenticated using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- Financial records: read own / admin reads all. No direct writes.
-- -----------------------------------------------------------------------------
grant select on public.risk_acceptances    to authenticated;
grant select on public.deposits            to authenticated;
grant select on public.withdrawals         to authenticated;
grant select on public.kyc_submissions     to authenticated;
grant select on public.ledger_transactions to authenticated;

create policy risk_acceptances_select on public.risk_acceptances
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy deposits_select on public.deposits
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy withdrawals_select on public.withdrawals
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy kyc_submissions_select on public.kyc_submissions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy ledger_select on public.ledger_transactions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- -----------------------------------------------------------------------------
-- tickets: investors open their own; only admins change status
-- -----------------------------------------------------------------------------
grant select on public.tickets to authenticated;
grant insert (category, related_deposit_id, related_withdrawal_id, subject) on public.tickets to authenticated;
grant update (status) on public.tickets to authenticated;

create policy tickets_select on public.tickets
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy tickets_insert_own on public.tickets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      related_deposit_id is null
      or exists (select 1 from public.deposits d
                 where d.id = related_deposit_id and d.user_id = (select auth.uid()))
    )
    and (
      related_withdrawal_id is null
      or exists (select 1 from public.withdrawals w
                 where w.id = related_withdrawal_id and w.user_id = (select auth.uid()))
    )
  );

create policy tickets_update_admin on public.tickets
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- ticket_messages
-- -----------------------------------------------------------------------------
grant select on public.ticket_messages to authenticated;
grant insert (ticket_id, body, attachment_path) on public.ticket_messages to authenticated;

create policy ticket_messages_select on public.ticket_messages
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.tickets t
               where t.id = ticket_id and t.user_id = (select auth.uid()))
  );

create policy ticket_messages_insert on public.ticket_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (
      (select public.is_admin())
      or exists (select 1 from public.tickets t
                 where t.id = ticket_id
                   and t.user_id = (select auth.uid())
                   and t.status <> 'CLOSED')
    )
  );

-- -----------------------------------------------------------------------------
-- system_settings: non-sensitive columns are readable by everyone (banner,
-- minimum withdrawal). Changes go through an audited admin RPC (B9).
-- -----------------------------------------------------------------------------
grant select (id, profits_paused, daily_rate_multiplier, referral_commission_pct,
              min_withdrawal_usd, homepage_feed_enabled, risk_terms_version, updated_at)
  on public.system_settings to anon, authenticated;

create policy system_settings_select_all on public.system_settings
  for select to anon, authenticated using (true);

-- -----------------------------------------------------------------------------
-- Operational tables: admin read-only from the API
-- -----------------------------------------------------------------------------
grant select on public.daily_profit_runs to authenticated;
grant select on public.admin_actions     to authenticated;

create policy daily_profit_runs_admin on public.daily_profit_runs
  for select to authenticated using ((select public.is_admin()));

create policy admin_actions_admin on public.admin_actions
  for select to authenticated using ((select public.is_admin()));

-- email_outbox: no API access at all (service role only). RLS on, no policies.

-- -----------------------------------------------------------------------------
-- notifications: own rows; may only mark as read
-- -----------------------------------------------------------------------------
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- testimonials: published ones are public; admin manages
-- -----------------------------------------------------------------------------
grant select on public.testimonials to anon, authenticated;
grant insert, update, delete on public.testimonials to authenticated;

create policy testimonials_select_published on public.testimonials
  for select to anon, authenticated
  using (is_published or (select public.is_admin()));
create policy testimonials_insert_admin on public.testimonials
  for insert to authenticated with check ((select public.is_admin()));
create policy testimonials_update_admin on public.testimonials
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy testimonials_delete_admin on public.testimonials
  for delete to authenticated using ((select public.is_admin()));
