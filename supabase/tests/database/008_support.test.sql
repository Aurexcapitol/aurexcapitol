-- Support (B8): ticket creation, ownership, attachments, status flow, staff
-- replies with notifications, and VIP chat eligibility.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-aaaa-0000-0000-00000000000a',
   'authenticated', 'authenticated', 'help-a@test.dev', 'x', '{}', '{"full_name":"Sam Support"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-aaaa-0000-0000-00000000000b',
   'authenticated', 'authenticated', 'help-b@test.dev', 'x', '{}', '{"full_name":"Olu Other"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-aaaa-0000-0000-00000000000c',
   'authenticated', 'authenticated', 'help-admin@test.dev', 'x', '{}', '{"full_name":"Ada Admin"}', now(), now());
update public.profiles set role = 'ADMIN' where id = 'cccccccc-aaaa-0000-0000-00000000000c';

insert into public.withdrawals (id, user_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount,
                                payout_coin, payout_network, destination_wallet)
values
  ('cccccccc-bbbb-0000-0000-000000000001', 'cccccccc-aaaa-0000-0000-00000000000a', 'CYCLE_PROFIT',
   50, 1, 49, 'USDT', 'TRC20', 'TSupportWa11etAddressXXXXXXXXXXXXX'),
  ('cccccccc-bbbb-0000-0000-000000000002', 'cccccccc-aaaa-0000-0000-00000000000b', 'CYCLE_PROFIT',
   50, 1, 49, 'USDT', 'TRC20', 'TOtherWa11etAddressXXXXXXXXXXXXXXX');

insert into storage.objects (bucket_id, name) values
  ('ticket-attachments', 'cccccccc-aaaa-0000-0000-00000000000a/shot.png'),
  ('ticket-attachments', 'cccccccc-aaaa-0000-0000-00000000000b/theirs.png');

delete from public.admin_alerts;

-- ---- investor A -------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-aaaa-0000-0000-00000000000a","role":"authenticated","aal":"aal1"}', true);

select throws_ok($$insert into public.tickets (category, subject) values ('OTHER', 'Direct insert')$$,
  '42501', null, 'tickets cannot be inserted directly');
select throws_like($$select public.create_ticket('WITHDRAWAL', 'Hi', 'My payout has not arrived yet.')$$,
  '%AX422%short subject%', 'the subject needs 3+ characters');
select throws_like($$select public.create_ticket('WITHDRAWAL', 'Payout late', 'short')$$,
  '%AX422%at least 10 characters%', 'the description needs 10+ characters');
select throws_like($$select public.create_ticket('WITHDRAWAL', 'Payout late', 'My payout has not arrived yet.',
                     null, 'cccccccc-bbbb-0000-0000-000000000002')$$,
  '%AX422%not on your account%', 'another investor''s withdrawal cannot be linked');
select throws_like($$select public.create_ticket('WITHDRAWAL', 'Payout late', 'My payout has not arrived yet.',
                     null, null, 'cccccccc-aaaa-0000-0000-00000000000b/theirs.png')$$,
  '%AX422%attachment did not upload%', 'another investor''s file cannot be attached');

select isnt(public.create_ticket('WITHDRAWAL', '  Payout   late ', 'My payout has not arrived yet.',
            null, 'cccccccc-bbbb-0000-0000-000000000001', 'cccccccc-aaaa-0000-0000-00000000000a/shot.png'),
  null, 'a valid ticket is created');

select results_eq(
  $$select t.subject, t.status::text, t.related_withdrawal_id, m.body, m.attachment_path
    from public.tickets t join public.ticket_messages m on m.ticket_id = t.id$$,
  $$values ('Payout late'::text, 'OPEN'::text, 'cccccccc-bbbb-0000-0000-000000000001'::uuid,
            'My payout has not arrived yet.'::text, 'cccccccc-aaaa-0000-0000-00000000000a/shot.png'::text)$$,
  'the ticket and its first message are stored together');

-- ---- investor B cannot see or post ---------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-aaaa-0000-0000-00000000000b","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.tickets), 0, 'B cannot see A''s ticket');
select throws_like(
  $$select public.post_ticket_message('00000000-0000-0000-0000-000000000000'::uuid, 'hello')$$,
  '%AX404%', 'posting to an unknown ticket fails');

reset role;
create temp table t as select id from public.tickets where user_id = 'cccccccc-aaaa-0000-0000-00000000000a';
grant select on t to authenticated;
set local role authenticated;

select throws_like($$select public.post_ticket_message((select id from t), 'Let me in')$$,
  '%AX404%', 'B cannot post in A''s ticket');

-- ---- admin replies ---------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-aaaa-0000-0000-00000000000c","role":"authenticated","aal":"aal1"}', true);
select throws_like($$select public.post_ticket_message((select id from t), 'Staff reply')$$,
  '%AX404%', 'an admin without a TOTP session is treated as an outsider');

select set_config('request.jwt.claims',
  '{"sub":"cccccccc-aaaa-0000-0000-00000000000c","role":"authenticated","aal":"aal2"}', true);
select lives_ok($$select public.post_ticket_message((select id from t),
                  'We have re-sent it, please check again.')$$, 'an admin can reply');

reset role;
select is((select status::text from public.tickets where id = (select id from t)), 'IN_PROGRESS',
  'a staff reply moves the ticket in progress');
select results_eq(
  $$select n.type, n.link, e.template from public.notifications n
    join public.email_outbox e on e.user_id = n.user_id and e.template = 'ticket_reply'
    where n.user_id = 'cccccccc-aaaa-0000-0000-00000000000a' and n.type = 'TICKET_REPLY'$$,
  $$values ('TICKET_REPLY'::text, '/dashboard/support/' || (select id from t)::text, 'ticket_reply'::text)$$,
  'the investor gets an in-app notice and an email');
select results_eq($$select kind from public.admin_alerts order by created_at$$,
  $$values ('NEW_TICKET'::text)$$, 'only the new ticket alerted the operators so far');

-- ---- investor follows up after resolution --------------------------------------------
update public.tickets set status = 'RESOLVED' where id = (select id from t);
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"cccccccc-aaaa-0000-0000-00000000000a","role":"authenticated","aal":"aal1"}', true);
select lives_ok($$select public.post_ticket_message((select id from t), 'Still nothing on my side.')$$,
  'the owner can follow up');
reset role;
select is((select status::text from public.tickets where id = (select id from t)), 'OPEN',
  'a follow-up reopens a resolved ticket');
select is((select count(*)::int from public.admin_alerts where kind = 'TICKET_MESSAGE'), 1,
  'and alerts the operators');

update public.tickets set status = 'CLOSED' where id = (select id from t);
set local role authenticated;
select throws_like($$select public.post_ticket_message((select id from t), 'Hello?')$$,
  '%AX409%closed%', 'a closed ticket takes no new messages');

-- ---- open-ticket limit ---------------------------------------------------------------
select lives_ok($$select public.create_ticket('OTHER', 'Question ' || g, 'A question about my account.')
                  from generate_series(1, 5) g$$, 'up to five requests can be open');
select throws_like($$select public.create_ticket('OTHER', 'Sixth', 'A question about my account.')$$,
  '%AX429%5 open requests%', 'a sixth open request is refused');

-- ---- VIP chat ---------------------------------------------------------------------------
reset role;
update public.system_settings set vip_chat_whatsapp_url = 'https://wa.me/10000000000';
insert into public.investments (user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days)
values ('cccccccc-aaaa-0000-0000-00000000000a', (select id from public.packages where name = 'Growth'),
        2000, 12, 30, 10);
set local role authenticated;
select is((select count(*)::int from public.my_vip_chat()), 0, 'standard tiers get no VIP chat');

reset role;
update public.investments set package_id = (select id from public.packages where name = 'Private Client')
where user_id = 'cccccccc-aaaa-0000-0000-00000000000a';
set local role authenticated;
select results_eq($$select whatsapp_url, telegram_url from public.my_vip_chat()$$,
  $$values ('https://wa.me/10000000000'::text, null::text)$$, 'a VIP-chat tier sees the links');

select set_config('request.jwt.claims',
  '{"sub":"cccccccc-aaaa-0000-0000-00000000000b","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.my_vip_chat()), 0, 'investors without a position see nothing');

select * from finish();
rollback;
