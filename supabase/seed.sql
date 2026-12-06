-- =============================================================================
-- DEVELOPMENT SEED ONLY — loaded by `supabase db reset` locally.
-- Never run against production. Addresses below are obvious placeholders.
-- =============================================================================

insert into public.packages
  (name, badge, description, min_deposit, max_deposit, cycle_days, target_return_pct,
   exit_notice_days, allowed_coins, is_vip, vip_chat_enabled, perks, visibility, sort_order)
values
  ('Starter', null, 'Entry tier for new investors.',
   100, 999.99, 30, 8.000, 7, array['USDT', 'USDC'], false, false,
   '["Daily accrual dashboard", "Cycle-end profit unlock"]', 'PUBLIC', 10),
  ('Growth', 'Popular', 'Higher target for larger principal.',
   1000, 9999.99, 30, 12.000, 10, array['USDT', 'USDC'], false, false,
   '["Everything in Starter", "Priority support queue"]', 'PUBLIC', 20),
  ('Private Client', 'VIP', 'VIP tier with BTC/ETH funding and direct chat.',
   10000, null, 30, 15.000, 14, array['USDT', 'USDC', 'BTC', 'ETH'], true, true,
   '["BTC / ETH deposits", "Urgent VIP chat", "Dedicated review"]', 'PUBLIC', 30),
  ('Founders Pool', 'Invite only', 'Invite-only allocation.',
   5000, 50000, 60, 20.000, 14, array['USDT', 'USDC'], false, true,
   '["Invite-only allocation"]', 'HIDDEN_INVITE', 40),
  ('Legacy Pool', 'Closed', 'Capacity reached.',
   500, 5000, 30, 10.000, 7, array['USDT'], false, false,
   '["Waitlist only"]', 'SOLD_OUT', 50);

insert into public.deposit_wallets (coin_symbol, network, wallet_address, instructions, tier_scope)
values
  ('USDT', 'TRC20', 'DEV-TRC20-PLACEHOLDER-DO-NOT-SEND-000000', 'Send USDT on TRON (TRC-20) only.', 'STANDARD_AND_VIP'),
  ('USDC', 'ERC20', '0xDEV0000000000000000000000000000PLACEHOLDER', 'Send USDC on Ethereum (ERC-20) only.', 'STANDARD_AND_VIP'),
  ('BTC',  'BTC',   'bc1-dev-placeholder-do-not-send-0000000000', 'Native Bitcoin network only.', 'VIP_ONLY'),
  ('ETH',  'ERC20', '0xDEV1111111111111111111111111111PLACEHOLDER', 'Native ETH on Ethereum mainnet only.', 'VIP_ONLY');

insert into public.payout_networks (coin_symbol, network, flat_fee_usd, explorer_tx_url)
values
  ('USDT', 'TRC20', 1.00, 'https://tronscan.org/#/transaction/{txid}'),
  ('USDC', 'ERC20', 5.00, 'https://etherscan.io/tx/{txid}');
