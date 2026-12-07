-- =============================================================================
-- Public support contacts: one WhatsApp and one Telegram contact, shown to
-- everyone by the floating chat button (landing page and investor portal).
-- Separate from vip_chat_*_url, which stay VIP-only.
--
-- Admins may type a phone number, a @username or a full link; the value is
-- always stored as an https:// link, so the app only ever links out.
-- =============================================================================

alter table public.system_settings
  add column support_whatsapp_url text
    check (support_whatsapp_url is null or support_whatsapp_url ~ '^https://'),
  add column support_telegram_url text
    check (support_telegram_url is null or support_telegram_url ~ '^https://');

grant select (support_whatsapp_url, support_telegram_url)
  on public.system_settings to anon, authenticated;

-- "+234 801 234 5678", "2348012345678" or a wa.me / whatsapp.com link.
create or replace function public.clean_whatsapp(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := nullif(btrim(coalesce(p_value, '')), '');
  digits text;
begin
  if v is null then
    return null;
  end if;
  if v ~* '^https?://' then
    v := regexp_replace(v, '^http://', 'https://', 'i');
    if v !~* '^https://(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|(www\.)?whatsapp\.com)/[^\s]*$'
       or char_length(v) > 300 then
      raise exception 'AX422: the WhatsApp contact must be a phone number or a wa.me / whatsapp.com link';
    end if;
    return v;
  end if;
  digits := regexp_replace(v, '[\s().-]', '', 'g');
  if digits !~ '^\+?[1-9][0-9]{6,14}$' then
    raise exception 'AX422: enter the WhatsApp number with its country code, e.g. +234 801 234 5678';
  end if;
  return 'https://wa.me/' || ltrim(digits, '+');
end;
$$;

-- "@aurexsupport", "aurexsupport", "+2348012345678" or a t.me link.
create or replace function public.clean_telegram(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := nullif(btrim(coalesce(p_value, '')), '');
  digits text;
begin
  if v is null then
    return null;
  end if;
  if v ~* '^https?://' then
    v := regexp_replace(v, '^http://', 'https://', 'i');
    if v !~* '^https://(t\.me|telegram\.me)/[^\s]+$' or char_length(v) > 300 then
      raise exception 'AX422: the Telegram contact must be a @username, a phone number or a t.me link';
    end if;
    return v;
  end if;
  if v ~ '^@?[A-Za-z][A-Za-z0-9_]{4,31}$' then
    return 'https://t.me/' || ltrim(v, '@');
  end if;
  digits := regexp_replace(v, '[\s().-]', '', 'g');
  if digits ~ '^\+?[1-9][0-9]{6,14}$' then
    return 'https://t.me/+' || ltrim(digits, '+');
  end if;
  raise exception 'AX422: the Telegram contact must be a @username, a phone number or a t.me link';
end;
$$;

revoke execute on function public.clean_whatsapp(text) from public;
revoke execute on function public.clean_telegram(text) from public;

-- Same as 20261206001800, plus the two support contacts.
create or replace function public.admin_update_settings(p_data jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  admin uuid := public.assert_admin();
  old_row public.system_settings;
  new_row public.system_settings;
  v_pct numeric;
  v_min numeric;
  v_feed boolean;
  v_email text := lower(btrim(coalesce(p_data->>'support_email', '')));
  diff jsonb;
begin
  begin
    v_pct := round((p_data->>'referral_commission_pct')::numeric, 2);
    v_min := round((p_data->>'min_withdrawal_usd')::numeric, 2);
    v_feed := (p_data->>'homepage_feed_enabled')::boolean;
  exception when others then
    raise exception 'AX422: one of the numbers is not valid';
  end;
  if v_pct is null or v_pct < 0 or v_pct > 50 then
    raise exception 'AX422: the referral commission is 0%% to 50%% of the referee''s daily profit';
  end if;
  if v_min is null or v_min < 1 or v_min > 100000 then
    raise exception 'AX422: the minimum withdrawal must be between $1 and $100,000';
  end if;
  if v_feed is null then
    raise exception 'AX422: say whether the homepage feed is on';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'AX422: enter a valid support email';
  end if;
  if char_length(coalesce(p_data->>'legal_entity_name', '')) > 160
     or char_length(coalesce(p_data->>'jurisdiction', '')) > 160 then
    raise exception 'AX422: keep the legal name and jurisdiction under 160 characters';
  end if;

  select * into old_row from public.system_settings where id for update;
  update public.system_settings set
    referral_commission_pct = v_pct,
    min_withdrawal_usd = v_min,
    homepage_feed_enabled = v_feed,
    vip_chat_whatsapp_url = public.clean_url(p_data->>'vip_chat_whatsapp_url', 'The WhatsApp link'),
    vip_chat_telegram_url = public.clean_url(p_data->>'vip_chat_telegram_url', 'The Telegram link'),
    support_whatsapp_url = public.clean_whatsapp(p_data->>'support_whatsapp_url'),
    support_telegram_url = public.clean_telegram(p_data->>'support_telegram_url'),
    legal_entity_name = nullif(btrim(coalesce(p_data->>'legal_entity_name', '')), ''),
    jurisdiction = nullif(btrim(coalesce(p_data->>'jurisdiction', '')), ''),
    support_email = v_email,
    updated_by = admin
  where id
  returning * into new_row;

  diff := public.jsonb_diff(to_jsonb(old_row), to_jsonb(new_row));
  if diff <> '{}'::jsonb then
    perform public.log_admin_action(admin, 'SETTINGS_UPDATED', 'system_settings', 'true', diff);
  end if;
end;
$$;
