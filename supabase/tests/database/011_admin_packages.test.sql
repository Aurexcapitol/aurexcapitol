-- Admin package builder (B9): audited create/edit/delete and grandfathering stats.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create or replace function pg_temp.act_as(uid uuid, aal text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

create or replace function pg_temp.tier(name text, extra jsonb default '{}') returns jsonb
language sql as $$
  select jsonb_build_object(
    'name', name, 'badge', 'New', 'description', 'A test tier', 'min_deposit', 100,
    'max_deposit', 900, 'cycle_days', 30, 'target_return_pct', 9, 'exit_notice_days', 7,
    'allowed_coins', jsonb_build_array('usdc', 'USDT'), 'is_vip', false, 'vip_chat_enabled', false,
    'perks', jsonb_build_array('  Daily   view ', '', 'Support'), 'visibility', 'PUBLIC', 'sort_order', 99
  ) || extra;
$$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-0000000000a1',
   'authenticated', 'authenticated', 'pkg-investor@test.dev', 'x', '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-0000-0000-0000000000ad',
   'authenticated', 'authenticated', 'pkg-admin@test.dev', 'x', '{}', '{}', now(), now());
update public.profiles set role = 'ADMIN' where id = 'eeeeeeee-0000-0000-0000-0000000000ad';

set local role authenticated;

select pg_temp.act_as('eeeeeeee-0000-0000-0000-0000000000a1', 'aal2');
select throws_like($$select public.admin_save_package(null, pg_temp.tier('T-Nope'))$$, '%AX403%',
  'investors cannot create tiers');
select throws_ok($$update public.packages set target_return_pct = 99 where name = 'Starter'$$, '42501', null,
  'direct edits are refused');

select pg_temp.act_as('eeeeeeee-0000-0000-0000-0000000000ad', 'aal2');
select throws_ok($$update public.packages set target_return_pct = 99 where name = 'Starter'$$, '42501', null,
  'even admins edit only through the audited function');

select lives_ok($$select set_config('t.pkg', public.admin_save_package(null, pg_temp.tier('T-Tier'))::text, true)$$,
  'an admin creates a tier');
select results_eq(
  $$select allowed_coins, perks from public.packages where id = current_setting('t.pkg')::uuid$$,
  $$values (array['USDT', 'USDC'], '["Daily view", "Support"]'::jsonb)$$,
  'coins are normalised and blank perks dropped');

select throws_like($$select public.admin_save_package(null, pg_temp.tier('t-tier'))$$, '%AX409%',
  'names are unique, ignoring case');
select throws_like($$select public.admin_save_package(null, pg_temp.tier('T-Max', '{"max_deposit": 50}'))$$,
  '%AX422%maximum%', 'max must not be below min');
select throws_like($$select public.admin_save_package(null, pg_temp.tier('T-Btc', '{"allowed_coins": ["BTC"]}'))$$,
  '%AX422%VIP%', 'BTC needs a VIP tier');
select lives_ok($$select public.admin_save_package(null,
  pg_temp.tier('T-Vip', '{"allowed_coins": ["BTC","USDT"], "is_vip": true, "max_deposit": null}'))$$,
  'a VIP tier may take BTC and has no maximum');
select throws_like($$select public.admin_save_package(null, pg_temp.tier('T-Pct', '{"target_return_pct": 0}'))$$,
  '%AX422%target%', 'the target return must be positive');
select throws_like($$select public.admin_save_package(null, pg_temp.tier('T-Vis', '{"visibility": "SECRET"}'))$$,
  '%AX422%', 'unknown visibility is refused');

-- An investor on the tier keeps their locked terms when it is edited.
reset role;
insert into public.investments (user_id, package_id, principal_usd, locked_target_return_pct,
                                locked_cycle_days, locked_exit_notice_days)
values ('eeeeeeee-0000-0000-0000-0000000000a1', current_setting('t.pkg')::uuid, 500, 9, 30, 7);
set local role authenticated;
select pg_temp.act_as('eeeeeeee-0000-0000-0000-0000000000ad', 'aal2');

select lives_ok($$select public.admin_save_package(current_setting('t.pkg')::uuid,
  pg_temp.tier('T-Tier', '{"target_return_pct": 11.5}'))$$, 'an admin edits the tier');
select is((select target_return_pct from public.packages where id = current_setting('t.pkg')::uuid), 11.500,
  'the tier has the new target');
select is((select locked_target_return_pct from public.investments
           where user_id = 'eeeeeeee-0000-0000-0000-0000000000a1'), 9.000,
  'the active investment keeps its locked target');
select results_eq(
  $$select investors, principal_usd, grandfathered, has_history from public.admin_package_stats()
    where package_id = current_setting('t.pkg')::uuid$$,
  $$values (1::bigint, 500::numeric, 1::bigint, true)$$,
  'stats show one grandfathered investor');
select is((select details->'changes'->'target_return_pct' from public.admin_actions
           where action = 'PACKAGE_UPDATED' and target_id = current_setting('t.pkg')),
  '[9.000, 11.500]'::jsonb, 'the audit log records the change');

select throws_like($$select public.admin_delete_package(current_setting('t.pkg')::uuid)$$, '%AX409%',
  'a used tier cannot be deleted');

select * from finish();
rollback;
