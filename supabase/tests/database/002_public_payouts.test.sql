-- Landing page public data: the payout feed shows only real PAID withdrawals,
-- masks names, hides admin-hidden rows, and respects the global toggle.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555',
        'authenticated', 'authenticated', 'martina@test.dev', 'x', '{}', '{"full_name":"Martina Okafor"}', now(), now());

insert into public.payout_networks (coin_symbol, network, flat_fee_usd, explorer_tx_url)
values ('USDT', 'T-NET', 1, 'https://explorer.test/tx/{txid}');

insert into public.withdrawals (id, user_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
                                payout_coin, payout_network, destination_wallet, status, outgoing_txid, paid_at,
                                show_on_homepage)
values
  ('eeeeeeee-0000-0000-0000-000000000001', '55555555-5555-5555-5555-555555555555', 'CYCLE_PROFIT', 451, 1, 450,
   'USDT', 'T-NET', 'TWALLETWALLETWALLETWALLET01', 'PAID', 'PAIDTX000000000001', now(), true),
  ('eeeeeeee-0000-0000-0000-000000000002', '55555555-5555-5555-5555-555555555555', 'CYCLE_PROFIT', 101, 1, 100,
   'USDT', 'T-NET', 'TWALLETWALLETWALLETWALLET01', 'PAID', 'PAIDTX000000000002', now() - interval '1 day', false);

insert into public.withdrawals (id, user_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
                                payout_coin, payout_network, destination_wallet, status)
values ('eeeeeeee-0000-0000-0000-000000000003', '55555555-5555-5555-5555-555555555555', 'CYCLE_PROFIT', 51, 1, 50,
        'USDT', 'T-NET', 'TWALLETWALLETWALLETWALLET01', 'PENDING');

select is(public.mask_display_name('Martina Okafor'), 'M***a', 'names are masked like the spec example');
select is(public.mask_display_name(null), 'Investor', 'a missing name is shown generically');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is((select count(*)::int from public.public_recent_payouts(10)
           where id::text like 'eeeeeeee%'), 1,
          'only PAID, homepage-visible withdrawals appear (pending and hidden are excluded)');
select is((select display_name from public.public_recent_payouts(10)
           where id = 'eeeeeeee-0000-0000-0000-000000000001'), 'M***a', 'the feed never exposes the real name');
select is((select explorer_url from public.public_recent_payouts(10)
           where id = 'eeeeeeee-0000-0000-0000-000000000001'),
          'https://explorer.test/tx/PAIDTX000000000001', 'the explorer link is built from the network template');
select throws_ok($$select destination_wallet from public.withdrawals$$, '42501', null,
                 'anonymous visitors cannot read withdrawals directly');
select lives_ok($$select id from public.testimonials$$,
                'anonymous visitors can read published testimonials');
select lives_ok($$select support_email, legal_entity_name, jurisdiction from public.system_settings$$,
                'footer identity fields are public');

reset role;
update public.system_settings set homepage_feed_enabled = false;
set local role anon;
select is((select count(*)::int from public.public_recent_payouts(10)), 0,
          'turning the feed off hides every payout');

select * from finish();
rollback;
