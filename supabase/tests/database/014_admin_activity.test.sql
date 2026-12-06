-- Admin activity (B9): alert feed visibility and the console's review counts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'abababab-0000-0000-0000-0000000000a1',
   'authenticated', 'authenticated', 'act-investor@test.dev', 'x', '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'abababab-0000-0000-0000-0000000000ad',
   'authenticated', 'authenticated', 'act-admin@test.dev', 'x', '{}', '{}', now(), now());
update public.profiles set role = 'ADMIN' where id = 'abababab-0000-0000-0000-0000000000ad';

insert into public.admin_alerts (id, kind, payload)
values ('abababab-0000-0000-0000-00000000a1e1', 'CRON_FAILED', '{"run_date":"2026-01-01","error":"boom"}');

set local role authenticated;

select pg_temp.act_as('abababab-0000-0000-0000-0000000000a1', 'aal1');
select is((select count(*)::int from public.admin_alerts), 0, 'investors see no alerts');
select throws_ok($$select public.admin_queue_counts()$$, 'P0001', null, 'investors cannot read the queue counts');

select pg_temp.act_as('abababab-0000-0000-0000-0000000000ad', 'aal1');
select is((select count(*)::int from public.admin_alerts), 0, 'an admin without two-factor sees no alerts');
select throws_ok($$select public.admin_queue_counts()$$, 'P0001', null, 'an aal1 admin cannot read the queue counts');

select pg_temp.act_as('abababab-0000-0000-0000-0000000000ad', 'aal2');
select is((select kind from public.admin_alerts where id = 'abababab-0000-0000-0000-00000000a1e1'),
  'CRON_FAILED', 'a verified admin reads the alert feed');
select ok(public.admin_queue_counts() ?& array['deposits', 'withdrawals', 'kyc', 'tickets', 'failed_runs'],
  'the counts cover every queue');
select throws_ok($$delete from public.admin_alerts where id = 'abababab-0000-0000-0000-00000000a1e1'$$,
  '42501', null, 'alerts cannot be deleted from the API');

select * from finish();
rollback;
