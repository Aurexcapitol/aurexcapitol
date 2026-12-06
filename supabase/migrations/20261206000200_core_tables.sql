-- =============================================================================
-- 0200 · Core tables (spec 3.1) + gap tables from docs/BUILD_PLAN.md
-- Money is NUMERIC(18,2) USD. Coin quantities are NUMERIC(28,10).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- profiles: identity, single-level referral link, KYC status, payout wallet
-- -----------------------------------------------------------------------------
create table public.profiles (
  id                     uuid primary key references auth.users (id) on delete cascade,
  email                  text not null,
  full_name              text check (full_name is null or char_length(full_name) between 1 and 120),
  role                   public.app_role not null default 'INVESTOR',
  referral_code          text not null unique check (referral_code ~ '^[A-Z0-9]{6,12}$'),
  referred_by            uuid references public.profiles (id) on delete set null,
  kyc_status             public.kyc_status not null default 'NOT_SUBMITTED',
  kyc_rejection_reason   text,
  payout_coin            text check (payout_coin in ('USDT', 'USDC')),
  payout_network         text,
  payout_wallet_address  text check (payout_wallet_address is null or char_length(payout_wallet_address) between 20 and 128),
  -- Withdrawals are blocked until this time after a wallet change (spec 3.5).
  wallet_unlocked_at     timestamptz,
  totp_enabled           boolean not null default false,
  registration_ip        inet,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint profiles_no_self_referral check (referred_by is null or referred_by <> id),
  constraint profiles_payout_wallet_complete check (
    (payout_wallet_address is null and payout_network is null and payout_coin is null)
    or (payout_wallet_address is not null and payout_network is not null and payout_coin is not null)
  )
);

create index profiles_referred_by_idx on public.profiles (referred_by);
create index profiles_registration_ip_idx on public.profiles (registration_ip);
create index profiles_payout_wallet_idx on public.profiles (lower(payout_wallet_address));

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

comment on column public.profiles.wallet_unlocked_at is
  'Withdrawals are allowed only after this time; set to now()+24h on every payout wallet change.';

-- -----------------------------------------------------------------------------
-- packages: configurable tier catalogue (spec 2.8, 1.11)
-- Edits affect new deposits only; active cycles keep their locked_* copies.
-- -----------------------------------------------------------------------------
create table public.packages (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (char_length(name) between 2 and 60),
  badge              text check (badge is null or char_length(badge) <= 30),
  description        text,
  min_deposit        numeric(18, 2) not null check (min_deposit > 0),
  max_deposit        numeric(18, 2),          -- null = no upper limit ("$50,000+")
  cycle_days         integer not null check (cycle_days between 1 and 365),
  target_return_pct  numeric(7, 3) not null check (target_return_pct > 0 and target_return_pct <= 100),
  exit_notice_days   integer not null check (exit_notice_days between 0 and 90),
  allowed_coins      text[] not null default array['USDT', 'USDC'],
  is_vip             boolean not null default false,
  vip_chat_enabled   boolean not null default false,
  perks              jsonb not null default '[]'::jsonb check (jsonb_typeof(perks) = 'array'),
  visibility         public.package_visibility not null default 'PUBLIC',
  sort_order         integer not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint packages_deposit_range check (max_deposit is null or max_deposit >= min_deposit),
  constraint packages_coins_valid check (
    cardinality(allowed_coins) > 0
    and allowed_coins <@ array['USDT', 'USDC', 'BTC', 'ETH']
  ),
  -- BTC/ETH are VIP-only (spec 1.7).
  constraint packages_volatile_coins_vip_only check (is_vip or not (allowed_coins && array['BTC', 'ETH']))
);

create trigger packages_updated_at before update on public.packages
  for each row execute function public.set_updated_at();

comment on column public.packages.target_return_pct is
  'Target (not guaranteed) return for one full cycle, in percent. Daily target = pct / cycle_days.';

-- -----------------------------------------------------------------------------
-- user_package_access: unlocks HIDDEN_INVITE tiers for specific investors
-- -----------------------------------------------------------------------------
create table public.user_package_access (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  package_id  uuid not null references public.packages (id) on delete cascade,
  granted_at  timestamptz not null default now(),
  granted_by  uuid references public.profiles (id) on delete set null,
  primary key (user_id, package_id)
);

-- -----------------------------------------------------------------------------
-- investments: one row per investor (UNIQUE user_id), reused across lifetimes.
-- Holds the grandfathered cycle parameters and the isolated balance buckets.
-- -----------------------------------------------------------------------------
create table public.investments (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null unique references public.profiles (id) on delete restrict,
  package_id                 uuid not null references public.packages (id) on delete restrict,
  status                     public.investment_status not null default 'ACTIVE',
  principal_usd              numeric(18, 2) not null default 0 check (principal_usd >= 0),
  locked_target_return_pct   numeric(7, 3) not null check (locked_target_return_pct > 0),
  locked_cycle_days          integer not null check (locked_cycle_days > 0),
  locked_exit_notice_days    integer not null check (locked_exit_notice_days >= 0),
  active_days_completed      integer not null default 0 check (active_days_completed >= 0),
  current_cycle_number       integer not null default 1 check (current_cycle_number >= 1),
  accrued_cycle_profit_usd   numeric(18, 2) not null default 0 check (accrued_cycle_profit_usd >= 0),
  withdrawable_balance_usd   numeric(18, 2) not null default 0 check (withdrawable_balance_usd >= 0),
  pending_referral_usd       numeric(18, 2) not null default 0 check (pending_referral_usd >= 0),
  -- First profit is credited on the first batch AFTER this date (next-day start, spec 2.3).
  activated_at               timestamptz not null default now(),
  exit_requested_at          timestamptz,
  exit_unlocks_at            timestamptz,
  closed_at                  timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint investments_exit_fields check (
    (status = 'EXIT_PENDING' and exit_requested_at is not null and exit_unlocks_at is not null)
    or status <> 'EXIT_PENDING'
  )
);

create index investments_status_idx on public.investments (status);
create index investments_exit_unlocks_idx on public.investments (exit_unlocks_at) where status = 'EXIT_PENDING';

create trigger investments_updated_at before update on public.investments
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- deposit_wallets: admin-configured receiving addresses (revealed only after
-- the risk terms are accepted, through an RPC — never by direct select).
-- -----------------------------------------------------------------------------
create table public.deposit_wallets (
  id              uuid primary key default gen_random_uuid(),
  coin_symbol     text not null check (coin_symbol in ('USDT', 'USDC', 'BTC', 'ETH')),
  network         text not null check (char_length(network) between 2 and 30),
  wallet_address  text not null check (char_length(wallet_address) between 20 and 128),
  instructions    text,
  tier_scope      public.tier_scope not null default 'STANDARD_AND_VIP',
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (coin_symbol, network, wallet_address),
  constraint deposit_wallets_volatile_vip_only check (
    coin_symbol in ('USDT', 'USDC') or tier_scope = 'VIP_ONLY'
  )
);

create trigger deposit_wallets_updated_at before update on public.deposit_wallets
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- payout_networks: admin-enabled stablecoin payout rails + flat fee (spec 2.10)
-- -----------------------------------------------------------------------------
create table public.payout_networks (
  id                   uuid primary key default gen_random_uuid(),
  coin_symbol          text not null check (coin_symbol in ('USDT', 'USDC')),
  network              text not null check (char_length(network) between 2 and 30),
  flat_fee_usd         numeric(18, 2) not null default 0 check (flat_fee_usd >= 0),
  -- e.g. 'https://tronscan.org/#/transaction/{txid}'
  explorer_tx_url      text check (explorer_tx_url is null or explorer_tx_url like '%{txid}%'),
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (coin_symbol, network)
);

create trigger payout_networks_updated_at before update on public.payout_networks
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- risk_acceptances: proof that the Variable Return & Risk Terms were accepted
-- before deposit wallets were revealed (spec 1.3, gap fix).
-- -----------------------------------------------------------------------------
create table public.risk_acceptances (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  package_id     uuid not null references public.packages (id) on delete restrict,
  terms_version  text not null,
  accepted_at    timestamptz not null default now(),
  ip             inet,
  user_agent     text
);

create index risk_acceptances_user_idx on public.risk_acceptances (user_id, accepted_at desc);

-- -----------------------------------------------------------------------------
-- deposits
-- -----------------------------------------------------------------------------
create table public.deposits (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles (id) on delete restrict,
  package_id            uuid not null references public.packages (id) on delete restrict,
  deposit_type          public.deposit_type not null,
  deposit_wallet_id     uuid references public.deposit_wallets (id) on delete set null,
  risk_acceptance_id    uuid not null references public.risk_acceptances (id) on delete restrict,
  coin_symbol           text not null check (coin_symbol in ('USDT', 'USDC', 'BTC', 'ETH')),
  network               text not null,
  claimed_coin_amount   numeric(28, 10) not null check (claimed_coin_amount > 0),
  claimed_usd_amount    numeric(18, 2) not null check (claimed_usd_amount > 0),
  locked_usd_rate       numeric(20, 8) not null check (locked_usd_rate > 0),
  rate_source           public.rate_source not null,
  rate_locked_at        timestamptz not null default now(),
  -- Admin enters the exact USD actually received (spec 3.1 edge case).
  confirmed_usd_amount  numeric(18, 2) check (confirmed_usd_amount is null or confirmed_usd_amount > 0),
  txid                  text not null check (char_length(btrim(txid)) between 10 and 128),
  proof_storage_path    text,
  status                public.review_status not null default 'PENDING',
  rejection_reason      text,
  reviewed_at           timestamptz,
  reviewed_by           uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  constraint deposits_review_fields check (
    (status = 'PENDING' and reviewed_at is null)
    or (status = 'APPROVED' and reviewed_at is not null and confirmed_usd_amount is not null)
    or (status = 'REJECTED' and reviewed_at is not null and rejection_reason is not null)
  ),
  constraint deposits_stable_rate check (
    coin_symbol not in ('USDT', 'USDC') or (rate_source = 'STABLE_PEG')
  )
);

-- Global TXID uniqueness, case/space-insensitive (spec 3.2).
create unique index deposits_txid_key on public.deposits (lower(btrim(txid)));
-- At most one open deposit request per investor (spec 3.2).
create unique index deposits_one_pending_per_user on public.deposits (user_id) where status = 'PENDING';
create index deposits_status_idx on public.deposits (status, created_at);
create index deposits_user_idx on public.deposits (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- withdrawals: cycle-profit payouts and capital-exit payouts
-- -----------------------------------------------------------------------------
create table public.withdrawals (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete restrict,
  investment_id       uuid references public.investments (id) on delete restrict,
  withdrawal_type     public.withdrawal_type not null,
  gross_usd_amount    numeric(18, 2) not null check (gross_usd_amount > 0),
  network_fee_usd     numeric(18, 2) not null default 0 check (network_fee_usd >= 0),
  net_usd_amount      numeric(18, 2) not null check (net_usd_amount > 0),
  payout_coin         text not null check (payout_coin in ('USDT', 'USDC')),
  payout_network      text not null,
  destination_wallet  text not null,
  outgoing_txid       text,
  status              public.withdrawal_status not null default 'PENDING',
  rejection_reason    text,
  show_on_homepage    boolean not null default true,
  requested_at        timestamptz not null default now(),
  reviewed_by         uuid references public.profiles (id) on delete set null,
  paid_at             timestamptz,
  rejected_at         timestamptz,
  constraint withdrawals_net check (net_usd_amount = gross_usd_amount - network_fee_usd),
  constraint withdrawals_paid_fields check (
    (status = 'PAID' and paid_at is not null and outgoing_txid is not null)
    or (status = 'REJECTED' and rejected_at is not null and rejection_reason is not null)
    or (status = 'PENDING' and paid_at is null and rejected_at is null)
  )
);

create unique index withdrawals_outgoing_txid_key on public.withdrawals (lower(btrim(outgoing_txid)))
  where outgoing_txid is not null;
-- One open profit payout per investor.
create unique index withdrawals_one_pending_profit on public.withdrawals (user_id)
  where status = 'PENDING' and withdrawal_type = 'CYCLE_PROFIT';
create index withdrawals_status_idx on public.withdrawals (status, requested_at);
create index withdrawals_user_idx on public.withdrawals (user_id, requested_at desc);
create index withdrawals_public_feed_idx on public.withdrawals (paid_at desc)
  where status = 'PAID' and show_on_homepage;

-- -----------------------------------------------------------------------------
-- kyc_submissions: files live in the private `kyc-docs` bucket
-- -----------------------------------------------------------------------------
create table public.kyc_submissions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  legal_full_name   text not null check (char_length(legal_full_name) between 2 and 120),
  -- 18+ is enforced by the submit RPC (B7); CHECKs must stay immutable.
  dob               date not null check (dob > date '1900-01-01'),
  country           text not null check (country ~ '^[A-Z]{2}$'),
  id_type           public.kyc_id_type not null,
  front_doc_path    text not null,
  back_doc_path     text,
  selfie_doc_path   text not null,
  status            public.review_status not null default 'PENDING',
  rejection_reason  text,
  submitted_at      timestamptz not null default now(),
  reviewed_at       timestamptz,
  reviewed_by       uuid references public.profiles (id) on delete set null,
  constraint kyc_back_required check (id_type = 'PASSPORT' or back_doc_path is not null),
  constraint kyc_review_fields check (
    (status = 'PENDING' and reviewed_at is null)
    or (status = 'APPROVED' and reviewed_at is not null)
    or (status = 'REJECTED' and reviewed_at is not null and rejection_reason is not null)
  )
);

create unique index kyc_one_pending_per_user on public.kyc_submissions (user_id) where status = 'PENDING';
create index kyc_status_idx on public.kyc_submissions (status, submitted_at);

-- -----------------------------------------------------------------------------
-- tickets & ticket_messages
-- -----------------------------------------------------------------------------
create table public.tickets (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category               public.ticket_category not null,
  related_deposit_id     uuid references public.deposits (id) on delete set null,
  related_withdrawal_id  uuid references public.withdrawals (id) on delete set null,
  subject                text not null check (char_length(subject) between 3 and 140),
  status                 public.ticket_status not null default 'OPEN',
  last_message_at        timestamptz not null default now(),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint tickets_single_related_tx check (
    related_deposit_id is null or related_withdrawal_id is null
  )
);

create index tickets_user_idx on public.tickets (user_id, last_message_at desc);
create index tickets_status_idx on public.tickets (status, last_message_at desc);

create trigger tickets_updated_at before update on public.tickets
  for each row execute function public.set_updated_at();

create table public.ticket_messages (
  id               uuid primary key default gen_random_uuid(),
  ticket_id        uuid not null references public.tickets (id) on delete cascade,
  sender_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body             text not null check (char_length(body) between 1 and 5000),
  attachment_path  text,
  created_at       timestamptz not null default now()
);

create index ticket_messages_ticket_idx on public.ticket_messages (ticket_id, created_at);

-- -----------------------------------------------------------------------------
-- system_settings: exactly one row (id = true)
-- -----------------------------------------------------------------------------
create table public.system_settings (
  id                       boolean primary key default true check (id),
  profits_paused           boolean not null default false,
  daily_rate_multiplier    numeric(4, 2) not null default 1.00 check (daily_rate_multiplier between 0 and 2),
  referral_commission_pct  numeric(5, 2) not null default 5.00 check (referral_commission_pct between 0 and 100),
  min_withdrawal_usd       numeric(18, 2) not null default 20.00 check (min_withdrawal_usd > 0),
  homepage_feed_enabled    boolean not null default true,
  risk_terms_version       text not null default '2026-12-v1',
  vip_chat_whatsapp_url    text,
  vip_chat_telegram_url    text,
  updated_at               timestamptz not null default now(),
  updated_by               uuid references public.profiles (id) on delete set null
);

create trigger system_settings_updated_at before update on public.system_settings
  for each row execute function public.set_updated_at();

insert into public.system_settings (id) values (true);

-- -----------------------------------------------------------------------------
-- daily_profit_runs: idempotency lock, one row per UTC date (spec 2.13)
-- -----------------------------------------------------------------------------
create table public.daily_profit_runs (
  run_date            date primary key,
  status              public.run_status not null default 'RUNNING',
  triggered_by        public.run_trigger not null,
  multiplier_used     numeric(4, 2),
  users_credited      integer not null default 0,
  total_profit_usd    numeric(18, 2) not null default 0,
  total_referral_usd  numeric(18, 2) not null default 0,
  cycles_completed    integer not null default 0,
  exits_matured       integer not null default 0,
  error               text,
  started_at          timestamptz not null default now(),
  finished_at         timestamptz
);

-- -----------------------------------------------------------------------------
-- ledger_transactions: immutable audit trail of every balance movement
-- -----------------------------------------------------------------------------
create table public.ledger_transactions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete restrict,
  investment_id      uuid references public.investments (id) on delete restrict,
  bucket             public.ledger_bucket not null,
  direction          public.ledger_direction not null,
  amount_usd         numeric(18, 2) not null check (amount_usd > 0),
  balance_after_usd  numeric(18, 2),
  event_type         public.ledger_event not null,
  reference_id       uuid,
  note               text,
  -- restrict (not set null): an UPDATE would violate the append-only guard.
  created_by         uuid references public.profiles (id) on delete restrict,
  created_at         timestamptz not null default now(),
  -- Manual adjustments must carry a reason (spec 3.12).
  constraint ledger_adjustment_reason check (
    event_type <> 'ADMIN_ADJUSTMENT' or (note is not null and char_length(btrim(note)) >= 5 and created_by is not null)
  )
);

create index ledger_user_idx on public.ledger_transactions (user_id, created_at desc);
create index ledger_event_idx on public.ledger_transactions (event_type, created_at desc);
create index ledger_reference_idx on public.ledger_transactions (reference_id);

-- -----------------------------------------------------------------------------
-- admin_actions: audit of non-ledger admin changes (pause, multiplier, package
-- edits, approvals). Immutable like the ledger.
-- -----------------------------------------------------------------------------
create table public.admin_actions (
  id            uuid primary key default gen_random_uuid(),
  admin_id      uuid references public.profiles (id) on delete restrict,
  action        text not null,
  target_table  text,
  target_id     text,
  details       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index admin_actions_created_idx on public.admin_actions (created_at desc);

-- -----------------------------------------------------------------------------
-- notifications: in-app bell (spec 2.12, gap fix)
-- -----------------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  link        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- -----------------------------------------------------------------------------
-- email_outbox: non-blocking email queue with retries (spec 3.14, gap fix)
-- -----------------------------------------------------------------------------
create table public.email_outbox (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references public.profiles (id) on delete set null,
  to_email         text not null,
  template         text not null,
  payload          jsonb not null default '{}'::jsonb,
  status           public.email_status not null default 'PENDING',
  attempts         integer not null default 0 check (attempts between 0 and 10),
  last_error       text,
  next_attempt_at  timestamptz not null default now(),
  sent_at          timestamptz,
  created_at       timestamptz not null default now()
);

create index email_outbox_due_idx on public.email_outbox (next_attempt_at) where status = 'PENDING';

-- -----------------------------------------------------------------------------
-- testimonials: real investors only, with recorded consent (gap fix)
-- -----------------------------------------------------------------------------
create table public.testimonials (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid references public.profiles (id) on delete set null,
  author_display_name  text not null check (char_length(author_display_name) between 2 and 60),
  author_location      text,
  body                 text not null check (char_length(body) between 10 and 600),
  rating               smallint check (rating between 1 and 5),
  consent_recorded_at  timestamptz not null,
  is_published         boolean not null default false,
  sort_order           integer not null default 0,
  created_at           timestamptz not null default now()
);
