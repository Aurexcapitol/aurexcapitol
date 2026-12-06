-- =============================================================================
-- 1200 · Support tickets and VIP chat (B8, spec 1.12 / 2.3)
--
-- Tickets and messages are written only through these functions, so a ticket
-- and its first message are created together, linked transactions and
-- attachments are proven to be the caller's own, and status moves with the
-- conversation:
--   investor message on RESOLVED  -> OPEN (reopened)
--   staff message on OPEN         -> IN_PROGRESS
-- Attachments live in the private ticket-attachments bucket under
-- {ticket owner id}/..., uploaded through server-issued signed URLs.
-- =============================================================================

-- Direct inserts from migration 0400 are replaced by the functions below.
revoke insert (category, related_deposit_id, related_withdrawal_id, subject)
  on public.tickets from authenticated;
revoke insert (ticket_id, body, attachment_path) on public.ticket_messages from authenticated;
drop policy tickets_insert_own on public.tickets;
drop policy ticket_messages_insert on public.ticket_messages;

-- -----------------------------------------------------------------------------
create or replace function public.assert_ticket_attachment(p_owner uuid, p_path text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  path text := nullif(btrim(coalesce(p_path, '')), '');
begin
  if path is null then
    return null;
  end if;
  if path not like p_owner::text || '/%' or not exists (
    select 1 from storage.objects o where o.bucket_id = 'ticket-attachments' and o.name = path
  ) then
    raise exception 'AX422: the attachment did not upload, attach it again';
  end if;
  return path;
end;
$$;

revoke execute on function public.assert_ticket_attachment(uuid, text) from public;

-- -----------------------------------------------------------------------------
create or replace function public.create_ticket(
  p_category public.ticket_category,
  p_subject text,
  p_body text,
  p_deposit_id uuid default null,
  p_withdrawal_id uuid default null,
  p_attachment_path text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  subject text := btrim(regexp_replace(coalesce(p_subject, ''), '\s+', ' ', 'g'));
  body text := btrim(coalesce(p_body, ''));
  attachment text;
  tid uuid;
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ticket:' || uid::text, 0));

  if p_category is null then
    raise exception 'AX422: choose what your request is about';
  end if;
  if char_length(subject) not between 3 and 140 then
    raise exception 'AX422: write a short subject (3 to 140 characters)';
  end if;
  if char_length(body) not between 10 and 5000 then
    raise exception 'AX422: describe the issue in at least 10 characters';
  end if;
  if p_deposit_id is not null and p_withdrawal_id is not null then
    raise exception 'AX422: link one transaction at most';
  end if;
  if p_deposit_id is not null
     and not exists (select 1 from public.deposits d where d.id = p_deposit_id and d.user_id = uid) then
    raise exception 'AX422: that deposit is not on your account';
  end if;
  if p_withdrawal_id is not null
     and not exists (select 1 from public.withdrawals w where w.id = p_withdrawal_id and w.user_id = uid) then
    raise exception 'AX422: that withdrawal is not on your account';
  end if;

  if (select count(*) from public.tickets t
      where t.user_id = uid and t.status in ('OPEN', 'IN_PROGRESS')) >= 5 then
    raise exception 'AX429: you have 5 open requests, reply in one of them or wait for an answer';
  end if;

  attachment := public.assert_ticket_attachment(uid, p_attachment_path);

  insert into public.tickets (user_id, category, related_deposit_id, related_withdrawal_id, subject)
  values (uid, p_category, p_deposit_id, p_withdrawal_id, subject)
  returning id into tid;

  insert into public.ticket_messages (ticket_id, sender_id, body, attachment_path)
  values (tid, uid, body, attachment);

  return tid;
end;
$$;

-- -----------------------------------------------------------------------------
create or replace function public.post_ticket_message(
  p_ticket_id uuid,
  p_body text,
  p_attachment_path text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  staff boolean := (select public.is_admin());
  t public.tickets;
  body text := btrim(coalesce(p_body, ''));
  attachment text;
  mid uuid;
begin
  if uid is null then
    raise exception 'AX401: sign in required';
  end if;

  select * into t from public.tickets where id = p_ticket_id for update;
  if not found or (t.user_id <> uid and not staff) then
    raise exception 'AX404: request not found';
  end if;
  if t.status = 'CLOSED' then
    raise exception 'AX409: this request is closed, open a new one if you still need help';
  end if;
  if char_length(body) not between 1 and 5000 then
    raise exception 'AX422: write a message (up to 5000 characters)';
  end if;

  -- Files always live under the ticket owner's folder.
  attachment := public.assert_ticket_attachment(t.user_id, p_attachment_path);

  insert into public.ticket_messages (ticket_id, sender_id, body, attachment_path)
  values (t.id, uid, body, attachment)
  returning id into mid;

  update public.tickets
  set last_message_at = now(),
      status = case
        when uid = t.user_id and t.status = 'RESOLVED' then 'OPEN'::public.ticket_status
        when uid <> t.user_id and t.status = 'OPEN' then 'IN_PROGRESS'::public.ticket_status
        else t.status
      end
  where id = t.id;

  return mid;
end;
$$;

-- -----------------------------------------------------------------------------
-- VIP chat links, only for investors holding an active (or exiting) position
-- in a tier with VIP chat enabled. The links stay unreadable otherwise.
-- -----------------------------------------------------------------------------
create or replace function public.my_vip_chat()
returns table (whatsapp_url text, telegram_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.vip_chat_whatsapp_url, s.vip_chat_telegram_url
  from public.system_settings s
  where (select auth.uid()) is not null
    and exists (
      select 1
      from public.investments i
      join public.packages p on p.id = i.package_id
      where i.user_id = (select auth.uid())
        and i.status in ('ACTIVE', 'EXIT_PENDING')
        and p.vip_chat_enabled
    )
    and (s.vip_chat_whatsapp_url is not null or s.vip_chat_telegram_url is not null);
$$;

revoke execute on function public.create_ticket(public.ticket_category, text, text, uuid, uuid, text) from public;
revoke execute on function public.post_ticket_message(uuid, text, text) from public;
revoke execute on function public.my_vip_chat() from public;
grant execute on function public.create_ticket(public.ticket_category, text, text, uuid, uuid, text) to authenticated;
grant execute on function public.post_ticket_message(uuid, text, text) to authenticated;
grant execute on function public.my_vip_chat() to authenticated;
