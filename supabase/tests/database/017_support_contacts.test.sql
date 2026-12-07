-- Public support contacts (floating chat button): WhatsApp + Telegram.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;
create or replace function pg_temp.settings(extra jsonb default '{}') returns jsonb
language sql as $$
  select jsonb_build_object('referral_commission_pct', 5, 'min_withdrawal_usd', 25,
    'homepage_feed_enabled', true, 'support_email', 'help@aurex.test') || extra;
$$;

-- Normalisation (pure functions)
select is(public.clean_whatsapp(' +234 (801) 234-5678 '), 'https://wa.me/2348012345678',
  'a WhatsApp number becomes a wa.me link');
select is(public.clean_whatsapp('https://wa.me/447700900123'), 'https://wa.me/447700900123',
  'a wa.me link is kept');
select is(public.clean_whatsapp('http://chat.whatsapp.com/AbCdEf'), 'https://chat.whatsapp.com/AbCdEf',
  'http is upgraded to https');
select is(public.clean_whatsapp('   '), null, 'blank clears the contact');
select throws_like($$select public.clean_whatsapp('https://evil.example/wa.me')$$, '%AX422%',
  'other sites are refused for WhatsApp');
select throws_like($$select public.clean_whatsapp('call us')$$, '%AX422%country code%',
  'text that is not a number is refused');
select is(public.clean_telegram('@aurex_support'), 'https://t.me/aurex_support',
  'a @username becomes a t.me link');
select is(public.clean_telegram('+44 7700 900123'), 'https://t.me/+447700900123',
  'a Telegram phone number becomes a t.me link');
select throws_like($$select public.clean_telegram('javascript:alert(1)')$$, '%AX422%',
  'scripts are refused for Telegram');

-- Saved through admin_update_settings, readable by anyone
insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-0000000017a1',
   'authenticated', 'authenticated', 'sc-investor@test.dev', 'x', '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-0000000017ad',
   'authenticated', 'authenticated', 'sc-admin@test.dev', 'x', '{}', '{}', now(), now());
update public.profiles set role = 'ADMIN' where id = '99999999-0000-0000-0000-0000000017ad';

set local role authenticated;
select pg_temp.act_as('99999999-0000-0000-0000-0000000017a1', 'aal2');
select throws_like($$select public.admin_update_settings(pg_temp.settings(
  '{"support_whatsapp_url": "+2348012345678"}'))$$, '%AX403%', 'investors cannot set the contacts');

select pg_temp.act_as('99999999-0000-0000-0000-0000000017ad', 'aal2');
select lives_ok($$select public.admin_update_settings(pg_temp.settings(
  '{"support_whatsapp_url": "+234 801 234 5678", "support_telegram_url": "@aurex_support"}'))$$,
  'an admin saves both contacts');
select is((select details->'support_telegram_url'->>1 from public.admin_actions
           where action = 'SETTINGS_UPDATED' order by created_at desc limit 1),
  'https://t.me/aurex_support', 'the change is audited');

set local role anon;
select results_eq(
  $$select support_whatsapp_url, support_telegram_url from public.system_settings$$,
  $$values ('https://wa.me/2348012345678'::text, 'https://t.me/aurex_support'::text)$$,
  'visitors can read the public contacts');
select throws_ok($$select vip_chat_whatsapp_url from public.system_settings$$, '42501', null,
  'but not the VIP chat links');

select * from finish();
rollback;
