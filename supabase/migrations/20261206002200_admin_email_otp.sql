-- =============================================================================
-- Admin sign-in: email one-time code as an alternative second factor.
--
-- Supabase MFA has no email factor, so this is an app-level factor bound to
-- the Supabase session (JWT claim session_id). A session that passed it is
-- treated like aal2 by public.is_admin(), so RLS and every admin_* function
-- accept it. Codes always go to one fixed operator inbox (ADMIN_OTP_EMAIL on
-- the server), never to the admin account's own address.
--
-- Codes are bcrypt-hashed, expire after 10 minutes, die after 5 wrong tries,
-- and at most 5 can be requested per admin per 15 minutes (30 s apart).
-- A verified session counts for 12 hours. Both tables and both functions are
-- server-only (service_role); browsers can neither read nor call them.
-- =============================================================================

create table public.admin_email_otps (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  session_id   uuid not null,
  code_hash    text not null,
  sent_to      text not null,
  attempts     integer not null default 0 check (attempts between 0 and 10),
  expires_at   timestamptz not null,
  consumed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index admin_email_otps_user_idx on public.admin_email_otps (user_id, created_at desc);

create table public.admin_mfa_sessions (
  session_id   uuid primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  method       text not null check (method in ('EMAIL_OTP')),
  verified_at  timestamptz not null default now(),
  expires_at   timestamptz not null
);
create index admin_mfa_sessions_user_idx on public.admin_mfa_sessions (user_id);

alter table public.admin_email_otps enable row level security;
alter table public.admin_mfa_sessions enable row level security;
revoke all on public.admin_email_otps from anon, authenticated;
revoke all on public.admin_mfa_sessions from anon, authenticated;
grant select, insert, update, delete on public.admin_email_otps, public.admin_mfa_sessions to service_role;

-- -----------------------------------------------------------------------------
-- is_admin(): ADMIN role and a second factor (authenticator aal2, or an email
-- code verified for this very session).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ADMIN')
    and (
      (auth.jwt() ->> 'aal') = 'aal2'
      or exists (
        select 1 from public.admin_mfa_sessions s
        where s.session_id::text = (auth.jwt() ->> 'session_id')
          and s.user_id = auth.uid()
          and s.expires_at > now()
      )
    ),
    false
  );
$$;

-- -----------------------------------------------------------------------------
create or replace function public.mfa_email_otp_issue(
  p_user_id uuid, p_session_id uuid, p_code text, p_sent_to text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  expires timestamptz := now() + interval '10 minutes';
begin
  if not exists (select 1 from public.profiles where id = p_user_id and role = 'ADMIN') then
    raise exception 'AX403: email codes are only for admin sign-in';
  end if;
  if p_code !~ '^\d{6}$' then
    raise exception 'AX400: invalid code format';
  end if;

  if exists (select 1 from public.admin_email_otps
             where user_id = p_user_id and created_at > now() - interval '30 seconds') then
    raise exception 'AX429: A code was just sent. Wait 30 seconds before asking for another.';
  end if;
  if (select count(*) from public.admin_email_otps
      where user_id = p_user_id and created_at > now() - interval '15 minutes') >= 5 then
    raise exception 'AX429: Too many codes requested. Try again in 15 minutes.';
  end if;

  -- Only the newest code for a session is valid.
  update public.admin_email_otps
  set expires_at = least(expires_at, now())
  where user_id = p_user_id and session_id = p_session_id and consumed_at is null;

  insert into public.admin_email_otps (user_id, session_id, code_hash, sent_to, expires_at)
  values (p_user_id, p_session_id, extensions.crypt(p_code, extensions.gen_salt('bf', 8)),
          lower(p_sent_to), expires);
  return expires;
end;
$$;

-- -----------------------------------------------------------------------------
-- Returns true on success (and marks the session verified), false on a wrong
-- code; raises when there is no live code or it has been guessed at too often.
create or replace function public.mfa_email_otp_verify(
  p_user_id uuid, p_session_id uuid, p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  otp public.admin_email_otps%rowtype;
begin
  select * into otp from public.admin_email_otps
  where user_id = p_user_id and session_id = p_session_id
    and consumed_at is null and expires_at > now()
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'AX410: That code has expired. Send a new one.';
  end if;
  if otp.attempts >= 5 then
    update public.admin_email_otps set expires_at = now() where id = otp.id;
    raise exception 'AX429: Too many wrong codes. Send a new one.';
  end if;

  if p_code !~ '^\d{6}$' or extensions.crypt(p_code, otp.code_hash) <> otp.code_hash then
    update public.admin_email_otps set attempts = attempts + 1 where id = otp.id;
    return false;
  end if;

  update public.admin_email_otps set consumed_at = now() where id = otp.id;
  insert into public.admin_mfa_sessions (session_id, user_id, method, verified_at, expires_at)
  values (p_session_id, p_user_id, 'EMAIL_OTP', now(), now() + interval '12 hours')
  on conflict (session_id) do update
    set verified_at = excluded.verified_at, expires_at = excluded.expires_at
    where public.admin_mfa_sessions.user_id = excluded.user_id;

  perform public.log_admin_action(p_user_id, 'ADMIN_SIGNIN_EMAIL_CODE', 'auth.sessions',
    p_session_id::text, jsonb_build_object('sent_to', otp.sent_to));
  return true;
end;
$$;

revoke execute on function public.mfa_email_otp_issue(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.mfa_email_otp_verify(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.mfa_email_otp_issue(uuid, uuid, text, text) to service_role;
grant execute on function public.mfa_email_otp_verify(uuid, uuid, text) to service_role;
