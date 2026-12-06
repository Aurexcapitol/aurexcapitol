-- =============================================================================
-- 0100 · Foundation: secure defaults, extensions, enum types
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Secure-by-default privileges.
-- Supabase grants anon/authenticated full access to every new table and
-- function in `public`. For a money platform we invert that: nothing is
-- reachable from the API unless a later migration grants it explicitly.
-- -----------------------------------------------------------------------------
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Enum types
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('INVESTOR', 'ADMIN');

create type public.kyc_status as enum ('NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED');

create type public.review_status as enum ('PENDING', 'APPROVED', 'REJECTED');

create type public.package_visibility as enum ('PUBLIC', 'SOLD_OUT', 'HIDDEN_INVITE');

create type public.investment_status as enum ('ACTIVE', 'EXIT_PENDING', 'CLOSED');

create type public.deposit_type as enum ('INITIAL', 'UPGRADE_TOPUP');

create type public.withdrawal_type as enum ('CYCLE_PROFIT', 'CAPITAL_EXIT');

create type public.withdrawal_status as enum ('PENDING', 'PAID', 'REJECTED');

create type public.tier_scope as enum ('STANDARD_AND_VIP', 'VIP_ONLY');

create type public.rate_source as enum ('STABLE_PEG', 'COINGECKO', 'BINANCE');

create type public.kyc_id_type as enum ('PASSPORT', 'NATIONAL_ID', 'DRIVERS_LICENSE');

-- The four isolated balance buckets held on an investment (spec 3.1).
create type public.ledger_bucket as enum ('PRINCIPAL', 'ACCRUED_PROFIT', 'WITHDRAWABLE', 'PENDING_REFERRAL');

create type public.ledger_direction as enum ('CREDIT', 'DEBIT');

create type public.ledger_event as enum (
  'DEPOSIT_APPROVED',          -- initial principal in
  'TOPUP_APPROVED',            -- principal added by upgrade / top-up
  'UPGRADE_PROFIT_UNLOCK',     -- interrupted-cycle profit -> withdrawable (spec 2.1)
  'DAILY_PROFIT',              -- 00:00 UTC accrual
  'REFERRAL_COMMISSION',       -- referrer's pending bucket credit
  'CYCLE_SWEEP_PROFIT',        -- accrued -> withdrawable at cycle end
  'CYCLE_SWEEP_REFERRAL',      -- pending referral -> withdrawable at cycle end
  'WITHDRAWAL_REQUESTED',      -- withdrawable reserved for a payout
  'WITHDRAWAL_REJECTED_REFUND',-- reserved amount returned
  'CAPITAL_EXIT_RELEASE',      -- principal + prior profit released at exit maturity
  'ADMIN_ADJUSTMENT'           -- reason-required manual edit (spec 3.12)
);

create type public.ticket_status as enum ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

create type public.ticket_category as enum (
  'DEPOSIT', 'WITHDRAWAL', 'CAPITAL_EXIT', 'KYC', 'ACCOUNT', 'REFERRAL', 'OTHER'
);

create type public.run_status as enum ('RUNNING', 'SUCCESS', 'SKIPPED_PAUSED', 'FAILED');

create type public.run_trigger as enum ('TIMER', 'CATCHUP', 'MANUAL');

create type public.email_status as enum ('PENDING', 'SENDING', 'SENT', 'FAILED');

-- -----------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
