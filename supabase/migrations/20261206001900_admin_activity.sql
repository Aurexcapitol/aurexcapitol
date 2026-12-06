-- =============================================================================
-- B9 Admin: activity (audit trail + system alerts) and the console's review count.
--
--   admin_alerts      admins may now read the alert feed (delivery stays service-role)
--   admin_queue_counts()  small per-request count for the admin top bar
-- =============================================================================

grant select on public.admin_alerts to authenticated;

drop policy if exists admin_alerts_select_admin on public.admin_alerts;
create policy admin_alerts_select_admin on public.admin_alerts
  for select to authenticated using ((select public.is_admin()));

create index if not exists admin_alerts_created_idx on public.admin_alerts (created_at desc);
create index if not exists admin_actions_admin_idx on public.admin_actions (admin_id, created_at desc);

create or replace function public.admin_queue_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'deposits', (select count(*) from public.deposits where status = 'PENDING'),
    'withdrawals', (select count(*) from public.withdrawals where status = 'PENDING'),
    'kyc', (select count(*) from public.kyc_submissions where status = 'PENDING'),
    'tickets', (select count(*) from public.tickets where status in ('OPEN', 'IN_PROGRESS')),
    'failed_runs', (select count(*) from public.daily_profit_runs where status = 'FAILED')
  );
end;
$$;

revoke execute on function public.admin_queue_counts() from public, anon;
grant execute on function public.admin_queue_counts() to authenticated;
