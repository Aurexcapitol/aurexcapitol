-- Admin settings (B9): limits, payout rails, deposit wallets, feed, testimonials.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;
create or replace function pg_temp.settings(extra jsonb default '{}') returns jsonb
language sql as $$
  select jsonb_build_object('referral_commission_pct', 7.5, 'min_withdrawal_usd', 25,
    'homepage_feed_enabled', true, 'vip_chat_whatsapp_url', 'https://wa.me/123456',
    'vip_chat_telegram_url', '', 'legal_entity_name', ' Aurex Test Ltd ', 'jurisdiction', '',
    'support_email', 'Help@Aurex.test') || extra;
$$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-0000000000a1',
   'authenticated', 'authenticated', 'set-investor@test.dev', 'x', '{}', '{"full_name":"Set Investor"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-0000000000a2',
   'authenticated', 'authenticated', 'set-lurker@test.dev', 'x', '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-0000-0000-0000000000ad',
   'authenticated', 'authenticated', 'set-admin@test.dev', 'x', '{}', '{}', now(), now());
update public.profiles set role = 'ADMIN' where id = '99999999-0000-0000-0000-0000000000ad';
with pkg as (select id from public.packages where visibility = 'PUBLIC' order by sort_order limit 1),
ra as (
  insert into public.risk_acceptances (user_id, package_id, terms_version)
  select '99999999-0000-0000-0000-0000000000a1', id, 'test' from pkg returning id, package_id
)
insert into public.deposits (user_id, package_id, deposit_type, risk_acceptance_id, coin_symbol, network,
                             claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid,
                             status, confirmed_usd_amount, reviewed_at)
select '99999999-0000-0000-0000-0000000000a1', ra.package_id, 'INITIAL', ra.id, 'USDT', 'TRC20', 500, 500, 1,
       'STABLE_PEG', 'set-test-txid-0000000001', 'APPROVED', 500, now()
from ra;

set local role authenticated;

select pg_temp.act_as('99999999-0000-0000-0000-0000000000a1', 'aal2');
select throws_like($$select public.admin_update_settings(pg_temp.settings())$$, '%AX403%', 'investors cannot change settings');
select throws_like($$select public.admin_get_settings()$$, '%AX403%', 'nor read the admin-only ones');

select pg_temp.act_as('99999999-0000-0000-0000-0000000000ad', 'aal2');
select lives_ok($$select public.admin_update_settings(pg_temp.settings())$$, 'an admin saves settings');
select results_eq(
  $$select s->>'referral_commission_pct', s->>'min_withdrawal_usd', s->>'vip_chat_whatsapp_url',
           s->>'vip_chat_telegram_url', s->>'legal_entity_name', s->>'support_email'
    from public.admin_get_settings() s$$,
  $$values ('7.50'::text, '25.00'::text, 'https://wa.me/123456'::text, null::text,
            'Aurex Test Ltd'::text, 'help@aurex.test'::text)$$,
  'values are cleaned: blanks become empty, emails lower-cased');
select is((select details->'referral_commission_pct'->>1 from public.admin_actions
           where action = 'SETTINGS_UPDATED' order by created_at desc limit 1), '7.50',
  'the audit log records what changed');
select throws_like($$select public.admin_update_settings(pg_temp.settings('{"referral_commission_pct": 80}'))$$,
  '%AX422%referral%', 'commission over 50% is refused');
select throws_like($$select public.admin_update_settings(pg_temp.settings('{"vip_chat_telegram_url": "javascript:alert(1)"}'))$$,
  '%AX422%https%', 'only https links are accepted');
select throws_ok($$update public.system_settings set min_withdrawal_usd = 1 where id$$, '42501', null,
  'settings cannot be written directly');

-- Payout networks
select lives_ok($$select set_config('t.net', public.admin_save_payout_network(null,
  '{"coin_symbol":"usdt","network":"bep20","flat_fee_usd":0.5,"explorer_tx_url":"https://bscscan.com/tx/{txid}","is_active":true}')::text, true)$$,
  'an admin adds a payout network');
select is((select coin_symbol || ' ' || network from public.payout_networks where id = current_setting('t.net')::uuid),
  'USDT BEP20', 'coin and network are normalised');
select throws_like($$select public.admin_save_payout_network(null,
  '{"coin_symbol":"USDT","network":"BEP20","flat_fee_usd":1,"is_active":true}')$$, '%AX409%', 'duplicates are refused');
select throws_like($$select public.admin_save_payout_network(null,
  '{"coin_symbol":"BTC","network":"BTC","flat_fee_usd":1,"is_active":true}')$$, '%AX422%USDT or USDC%', 'payouts are stablecoins only');
select throws_like($$select public.admin_save_payout_network(null,
  '{"coin_symbol":"USDC","network":"SOL","flat_fee_usd":1,"explorer_tx_url":"https://solscan.io/tx/","is_active":true}')$$,
  '%{txid}%', 'explorer links need a {txid} slot');
select lives_ok($$select public.admin_save_payout_network(current_setting('t.net')::uuid,
  '{"coin_symbol":"USDT","network":"BEP20","flat_fee_usd":0.75,"is_active":false}')$$, 'an admin edits and pauses a network');
select throws_ok($$delete from public.payout_networks where network = 'BEP20'$$, '42501', null,
  'networks cannot be written directly');

-- Deposit wallets
select throws_like($$select public.admin_save_deposit_wallet(null,
  '{"coin_symbol":"BTC","network":"BTC","wallet_address":"bc1qtestaddressxxxxxxxxxxxxxxxxxxx","tier_scope":"STANDARD_AND_VIP"}')$$,
  '%AX422%VIP%', 'BTC wallets must be VIP-only');
select lives_ok($$select public.admin_save_deposit_wallet(null,
  '{"coin_symbol":"USDC","network":"base","wallet_address":"0xTestBaseWallet00000000000000000000000001","instructions":"Send on Base only","tier_scope":"STANDARD_AND_VIP","is_active":true}')$$,
  'an admin adds a deposit wallet');
select throws_like($$select public.admin_save_deposit_wallet(null,
  '{"coin_symbol":"USDC","network":"BASE","wallet_address":"bad address!","tier_scope":"STANDARD_AND_VIP"}')$$,
  '%AX422%address%', 'malformed addresses are refused');
select is((select count(*)::int from public.deposit_wallets where network = 'BASE'), 1, 'admins can still read wallets');

-- Testimonials
select throws_like($$select public.admin_save_testimonial(null,
  '{"investor_email":"set-lurker@test.dev","author_display_name":"Lurker","body":"Great platform overall.","consent_date":"2026-12-01"}')$$,
  '%AX422%approved deposit%', 'only investors with an approved deposit can be quoted');
select throws_like($$select public.admin_save_testimonial(null,
  '{"investor_email":"set-investor@test.dev","author_display_name":"Set I.","body":"Great platform overall.","consent_date":"2999-01-01"}')$$,
  '%AX422%consent%', 'consent must be dated, and not in the future');
select lives_ok($$select set_config('t.tm', public.admin_save_testimonial(null,
  '{"investor_email":"SET-INVESTOR@test.dev","author_display_name":"Set I.","author_location":"Lagos","body":"Payouts arrived when promised.","rating":5,"consent_date":"2026-12-01","is_published":true}')::text, true)$$,
  'a real investor''s testimonial is saved');
select lives_ok($$select public.admin_delete_testimonial(current_setting('t.tm')::uuid)$$, 'and can be deleted');
select is((select count(*)::int from public.admin_actions where action like 'TESTIMONIAL_%'
           and target_id = current_setting('t.tm')), 2, 'both are audited');

select * from finish();
rollback;
