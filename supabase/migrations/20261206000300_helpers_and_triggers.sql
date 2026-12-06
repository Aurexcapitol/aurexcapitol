-- =============================================================================
-- 0300 · Auth helpers, signup trigger, immutability guards
-- =============================================================================

-- -----------------------------------------------------------------------------
-- is_admin(): ADMIN role AND a TOTP-verified session (aal2).
-- Admin TOTP is mandatory (spec 1.14), so it is enforced in the database too,
-- not only in the UI. Service-role code bypasses RLS and does not use this.
-- -----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (auth.jwt() ->> 'aal') = 'aal2'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'ADMIN'
    ),
    false
  );
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- -----------------------------------------------------------------------------
-- Referral code generator: 8 chars, no look-alike characters (0/O, 1/I/L).
-- -----------------------------------------------------------------------------
create or replace function public.generate_referral_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where referral_code = code);
  end loop;
  return code;
end;
$$;

revoke execute on function public.generate_referral_code() from public;

-- -----------------------------------------------------------------------------
-- New auth user -> profile.
-- Role is ALWAYS 'INVESTOR' here; metadata from the client is never trusted
-- for role, KYC or IP. registration_ip is written server-side in B2.
-- A referral code in metadata is accepted only if it resolves to a profile.
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ref_code text := upper(btrim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')));
  referrer uuid;
  name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
begin
  if ref_code <> '' then
    select id into referrer from public.profiles where referral_code = ref_code;
  end if;

  insert into public.profiles (id, email, full_name, referral_code, referred_by)
  values (
    new.id,
    new.email,
    left(name, 120),
    public.generate_referral_code(),
    referrer
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in sync when a user confirms an email change.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

revoke execute on function public.handle_user_email_change() from public;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- Append-only tables: the ledger and the admin audit log can never be edited
-- or deleted, by anyone, including the service role.
-- -----------------------------------------------------------------------------
create or replace function public.reject_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only: % is not allowed', tg_table_name, tg_op
    using errcode = 'insufficient_privilege';
end;
$$;

revoke execute on function public.reject_mutation() from public;

create trigger ledger_transactions_immutable
  before update or delete on public.ledger_transactions
  for each row execute function public.reject_mutation();

create trigger ledger_transactions_no_truncate
  before truncate on public.ledger_transactions
  for each statement execute function public.reject_mutation();

create trigger admin_actions_immutable
  before update or delete on public.admin_actions
  for each row execute function public.reject_mutation();

create trigger admin_actions_no_truncate
  before truncate on public.admin_actions
  for each statement execute function public.reject_mutation();
