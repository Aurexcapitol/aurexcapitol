
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admin_actions": {
                  Row: {
                    "action": string,"admin_id": string | null,"created_at": string,"details": NonNullable<Json>,"id": string,"target_id": string | null,"target_table": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"target_id"?: string | null,"target_table"?: string | null
                  }
                  Update: {
                    "action"?: string,"admin_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: string,"target_id"?: string | null,"target_table"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_actions_admin_id_fkey"
      columns: ["admin_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_alerts": {
                  Row: {
                    "attempts": number,"created_at": string,"id": string,"kind": string,"last_error": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"sent_at": string | null,"status": Database["public"]['Enums']["email_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"kind": string,"last_error"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["email_status"]
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"kind"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["email_status"]
                  }
                  Relationships: [
                    
                  ]
                },"admin_email_otps": {
                  Row: {
                    "attempts": number,"code_hash": string,"consumed_at": string | null,"created_at": string,"expires_at": string,"id": string,"sent_to": string,"session_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"code_hash": string,"consumed_at"?: string | null,"created_at"?: string,"expires_at": string,"id"?: string,"sent_to": string,"session_id": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"code_hash"?: string,"consumed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"sent_to"?: string,"session_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_email_otps_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_mfa_sessions": {
                  Row: {
                    "expires_at": string,"method": string,"session_id": string,"user_id": string,"verified_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires_at": string,"method": string,"session_id": string,"user_id": string,"verified_at"?: string
                  }
                  Update: {
                    "expires_at"?: string,"method"?: string,"session_id"?: string,"user_id"?: string,"verified_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_mfa_sessions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_profit_runs": {
                  Row: {
                    "cycles_completed": number,"error": string | null,"exits_matured": number,"finished_at": string | null,"multiplier_used": number | null,"run_date": string,"started_at": string,"status": Database["public"]['Enums']["run_status"],"total_profit_usd": number,"total_referral_usd": number,"triggered_by": Database["public"]['Enums']["run_trigger"],"users_credited": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cycles_completed"?: number,"error"?: string | null,"exits_matured"?: number,"finished_at"?: string | null,"multiplier_used"?: number | null,"run_date": string,"started_at"?: string,"status"?: Database["public"]['Enums']["run_status"],"total_profit_usd"?: number,"total_referral_usd"?: number,"triggered_by": Database["public"]['Enums']["run_trigger"],"users_credited"?: number
                  }
                  Update: {
                    "cycles_completed"?: number,"error"?: string | null,"exits_matured"?: number,"finished_at"?: string | null,"multiplier_used"?: number | null,"run_date"?: string,"started_at"?: string,"status"?: Database["public"]['Enums']["run_status"],"total_profit_usd"?: number,"total_referral_usd"?: number,"triggered_by"?: Database["public"]['Enums']["run_trigger"],"users_credited"?: number
                  }
                  Relationships: [
                    
                  ]
                },"deposit_wallets": {
                  Row: {
                    "coin_symbol": string,"created_at": string,"id": string,"instructions": string | null,"is_active": boolean,"network": string,"tier_scope": Database["public"]['Enums']["tier_scope"],"updated_at": string,"wallet_address": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coin_symbol": string,"created_at"?: string,"id"?: string,"instructions"?: string | null,"is_active"?: boolean,"network": string,"tier_scope"?: Database["public"]['Enums']["tier_scope"],"updated_at"?: string,"wallet_address": string
                  }
                  Update: {
                    "coin_symbol"?: string,"created_at"?: string,"id"?: string,"instructions"?: string | null,"is_active"?: boolean,"network"?: string,"tier_scope"?: Database["public"]['Enums']["tier_scope"],"updated_at"?: string,"wallet_address"?: string
                  }
                  Relationships: [
                    
                  ]
                },"deposits": {
                  Row: {
                    "claimed_coin_amount": number,"claimed_usd_amount": number,"coin_symbol": string,"confirmed_usd_amount": number | null,"created_at": string,"deposit_type": Database["public"]['Enums']["deposit_type"],"deposit_wallet_id": string | null,"id": string,"locked_usd_rate": number,"network": string,"package_id": string,"proof_storage_path": string | null,"rate_locked_at": string,"rate_source": Database["public"]['Enums']["rate_source"],"rejection_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"risk_acceptance_id": string,"status": Database["public"]['Enums']["review_status"],"txid": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_coin_amount": number,"claimed_usd_amount": number,"coin_symbol": string,"confirmed_usd_amount"?: number | null,"created_at"?: string,"deposit_type": Database["public"]['Enums']["deposit_type"],"deposit_wallet_id"?: string | null,"id"?: string,"locked_usd_rate": number,"network": string,"package_id": string,"proof_storage_path"?: string | null,"rate_locked_at"?: string,"rate_source": Database["public"]['Enums']["rate_source"],"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"risk_acceptance_id": string,"status"?: Database["public"]['Enums']["review_status"],"txid": string,"user_id": string
                  }
                  Update: {
                    "claimed_coin_amount"?: number,"claimed_usd_amount"?: number,"coin_symbol"?: string,"confirmed_usd_amount"?: number | null,"created_at"?: string,"deposit_type"?: Database["public"]['Enums']["deposit_type"],"deposit_wallet_id"?: string | null,"id"?: string,"locked_usd_rate"?: number,"network"?: string,"package_id"?: string,"proof_storage_path"?: string | null,"rate_locked_at"?: string,"rate_source"?: Database["public"]['Enums']["rate_source"],"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"risk_acceptance_id"?: string,"status"?: Database["public"]['Enums']["review_status"],"txid"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deposits_deposit_wallet_id_fkey"
      columns: ["deposit_wallet_id"]
isOneToOne: false
      referencedRelation: "deposit_wallets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deposits_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deposits_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deposits_risk_acceptance_id_fkey"
      columns: ["risk_acceptance_id"]
isOneToOne: false
      referencedRelation: "risk_acceptances"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deposits_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"email_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"id": string,"last_error": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"sent_at": string | null,"status": Database["public"]['Enums']["email_status"],"template": string,"to_email": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["email_status"],"template": string,"to_email": string,"user_id"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["email_status"],"template"?: string,"to_email"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_outbox_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"investments": {
                  Row: {
                    "accrued_cycle_profit_usd": number,"activated_at": string,"active_days_completed": number,"closed_at": string | null,"created_at": string,"current_cycle_number": number,"exit_requested_at": string | null,"exit_unlocks_at": string | null,"id": string,"locked_cycle_days": number,"locked_exit_notice_days": number,"locked_target_return_pct": number,"package_id": string,"pending_referral_usd": number,"principal_usd": number,"status": Database["public"]['Enums']["investment_status"],"updated_at": string,"user_id": string,"withdrawable_balance_usd": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accrued_cycle_profit_usd"?: number,"activated_at"?: string,"active_days_completed"?: number,"closed_at"?: string | null,"created_at"?: string,"current_cycle_number"?: number,"exit_requested_at"?: string | null,"exit_unlocks_at"?: string | null,"id"?: string,"locked_cycle_days": number,"locked_exit_notice_days": number,"locked_target_return_pct": number,"package_id": string,"pending_referral_usd"?: number,"principal_usd"?: number,"status"?: Database["public"]['Enums']["investment_status"],"updated_at"?: string,"user_id": string,"withdrawable_balance_usd"?: number
                  }
                  Update: {
                    "accrued_cycle_profit_usd"?: number,"activated_at"?: string,"active_days_completed"?: number,"closed_at"?: string | null,"created_at"?: string,"current_cycle_number"?: number,"exit_requested_at"?: string | null,"exit_unlocks_at"?: string | null,"id"?: string,"locked_cycle_days"?: number,"locked_exit_notice_days"?: number,"locked_target_return_pct"?: number,"package_id"?: string,"pending_referral_usd"?: number,"principal_usd"?: number,"status"?: Database["public"]['Enums']["investment_status"],"updated_at"?: string,"user_id"?: string,"withdrawable_balance_usd"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "investments_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "investments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"kyc_submissions": {
                  Row: {
                    "back_doc_path": string | null,"country": string,"dob": string,"front_doc_path": string,"id": string,"id_type": Database["public"]['Enums']["kyc_id_type"],"legal_full_name": string,"rejection_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"selfie_doc_path": string,"status": Database["public"]['Enums']["review_status"],"submitted_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "back_doc_path"?: string | null,"country": string,"dob": string,"front_doc_path": string,"id"?: string,"id_type": Database["public"]['Enums']["kyc_id_type"],"legal_full_name": string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_doc_path": string,"status"?: Database["public"]['Enums']["review_status"],"submitted_at"?: string,"user_id": string
                  }
                  Update: {
                    "back_doc_path"?: string | null,"country"?: string,"dob"?: string,"front_doc_path"?: string,"id"?: string,"id_type"?: Database["public"]['Enums']["kyc_id_type"],"legal_full_name"?: string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_doc_path"?: string,"status"?: Database["public"]['Enums']["review_status"],"submitted_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kyc_submissions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kyc_submissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ledger_transactions": {
                  Row: {
                    "amount_usd": number,"balance_after_usd": number | null,"bucket": Database["public"]['Enums']["ledger_bucket"],"created_at": string,"created_by": string | null,"direction": Database["public"]['Enums']["ledger_direction"],"event_type": Database["public"]['Enums']["ledger_event"],"id": string,"investment_id": string | null,"note": string | null,"reference_id": string | null,"seq": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_usd": number,"balance_after_usd"?: number | null,"bucket": Database["public"]['Enums']["ledger_bucket"],"created_at"?: string,"created_by"?: string | null,"direction": Database["public"]['Enums']["ledger_direction"],"event_type": Database["public"]['Enums']["ledger_event"],"id"?: string,"investment_id"?: string | null,"note"?: string | null,"reference_id"?: string | null,"seq"?: never,"user_id": string
                  }
                  Update: {
                    "amount_usd"?: number,"balance_after_usd"?: number | null,"bucket"?: Database["public"]['Enums']["ledger_bucket"],"created_at"?: string,"created_by"?: string | null,"direction"?: Database["public"]['Enums']["ledger_direction"],"event_type"?: Database["public"]['Enums']["ledger_event"],"id"?: string,"investment_id"?: string | null,"note"?: string | null,"reference_id"?: string | null,"seq"?: never,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_transactions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_transactions_investment_id_fkey"
      columns: ["investment_id"]
isOneToOne: false
      referencedRelation: "investments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_transactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"link": string | null,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"packages": {
                  Row: {
                    "allowed_coins": (string)[],"badge": string | null,"created_at": string,"cycle_days": number,"description": string | null,"exit_notice_days": number,"id": string,"is_vip": boolean,"max_deposit": number | null,"min_deposit": number,"name": string,"perks": NonNullable<Json>,"sort_order": number,"target_return_pct": number,"updated_at": string,"vip_chat_enabled": boolean,"visibility": Database["public"]['Enums']["package_visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed_coins"?: (string)[],"badge"?: string | null,"created_at"?: string,"cycle_days": number,"description"?: string | null,"exit_notice_days": number,"id"?: string,"is_vip"?: boolean,"max_deposit"?: number | null,"min_deposit": number,"name": string,"perks"?: NonNullable<Json>,"sort_order"?: number,"target_return_pct": number,"updated_at"?: string,"vip_chat_enabled"?: boolean,"visibility"?: Database["public"]['Enums']["package_visibility"]
                  }
                  Update: {
                    "allowed_coins"?: (string)[],"badge"?: string | null,"created_at"?: string,"cycle_days"?: number,"description"?: string | null,"exit_notice_days"?: number,"id"?: string,"is_vip"?: boolean,"max_deposit"?: number | null,"min_deposit"?: number,"name"?: string,"perks"?: NonNullable<Json>,"sort_order"?: number,"target_return_pct"?: number,"updated_at"?: string,"vip_chat_enabled"?: boolean,"visibility"?: Database["public"]['Enums']["package_visibility"]
                  }
                  Relationships: [
                    
                  ]
                },"payout_networks": {
                  Row: {
                    "coin_symbol": string,"created_at": string,"explorer_tx_url": string | null,"flat_fee_usd": number,"id": string,"is_active": boolean,"network": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coin_symbol": string,"created_at"?: string,"explorer_tx_url"?: string | null,"flat_fee_usd"?: number,"id"?: string,"is_active"?: boolean,"network": string,"updated_at"?: string
                  }
                  Update: {
                    "coin_symbol"?: string,"created_at"?: string,"explorer_tx_url"?: string | null,"flat_fee_usd"?: number,"id"?: string,"is_active"?: boolean,"network"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string | null,"id": string,"kyc_rejection_reason": string | null,"kyc_status": Database["public"]['Enums']["kyc_status"],"payout_coin": string | null,"payout_network": string | null,"payout_wallet_address": string | null,"referral_code": string,"referred_by": string | null,"registration_ip": unknown,"role": Database["public"]['Enums']["app_role"],"totp_enabled": boolean,"updated_at": string,"wallet_unlocked_at": string | null,"mask_referee": string | null
                  }
                  ComputedFields: "mask_referee"
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string | null,"id": string,"kyc_rejection_reason"?: string | null,"kyc_status"?: Database["public"]['Enums']["kyc_status"],"payout_coin"?: string | null,"payout_network"?: string | null,"payout_wallet_address"?: string | null,"referral_code": string,"referred_by"?: string | null,"registration_ip"?: unknown,"role"?: Database["public"]['Enums']["app_role"],"totp_enabled"?: boolean,"updated_at"?: string,"wallet_unlocked_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string | null,"id"?: string,"kyc_rejection_reason"?: string | null,"kyc_status"?: Database["public"]['Enums']["kyc_status"],"payout_coin"?: string | null,"payout_network"?: string | null,"payout_wallet_address"?: string | null,"referral_code"?: string,"referred_by"?: string | null,"registration_ip"?: unknown,"role"?: Database["public"]['Enums']["app_role"],"totp_enabled"?: boolean,"updated_at"?: string,"wallet_unlocked_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_referred_by_fkey"
      columns: ["referred_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"risk_acceptances": {
                  Row: {
                    "accepted_at": string,"id": string,"ip": unknown,"package_id": string,"terms_version": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"id"?: string,"ip"?: unknown,"package_id": string,"terms_version": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "accepted_at"?: string,"id"?: string,"ip"?: unknown,"package_id"?: string,"terms_version"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "risk_acceptances_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "risk_acceptances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"system_settings": {
                  Row: {
                    "daily_rate_multiplier": number,"homepage_feed_enabled": boolean,"id": boolean,"jurisdiction": string | null,"legal_entity_name": string | null,"min_withdrawal_usd": number,"profits_paused": boolean,"referral_commission_pct": number,"risk_terms_version": string,"support_email": string,"support_telegram_url": string | null,"support_whatsapp_url": string | null,"updated_at": string,"updated_by": string | null,"vip_chat_telegram_url": string | null,"vip_chat_whatsapp_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "daily_rate_multiplier"?: number,"homepage_feed_enabled"?: boolean,"id"?: boolean,"jurisdiction"?: string | null,"legal_entity_name"?: string | null,"min_withdrawal_usd"?: number,"profits_paused"?: boolean,"referral_commission_pct"?: number,"risk_terms_version"?: string,"support_email"?: string,"support_telegram_url"?: string | null,"support_whatsapp_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vip_chat_telegram_url"?: string | null,"vip_chat_whatsapp_url"?: string | null
                  }
                  Update: {
                    "daily_rate_multiplier"?: number,"homepage_feed_enabled"?: boolean,"id"?: boolean,"jurisdiction"?: string | null,"legal_entity_name"?: string | null,"min_withdrawal_usd"?: number,"profits_paused"?: boolean,"referral_commission_pct"?: number,"risk_terms_version"?: string,"support_email"?: string,"support_telegram_url"?: string | null,"support_whatsapp_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vip_chat_telegram_url"?: string | null,"vip_chat_whatsapp_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "system_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"testimonials": {
                  Row: {
                    "author_display_name": string,"author_location": string | null,"body": string,"consent_recorded_at": string,"created_at": string,"id": string,"is_published": boolean,"rating": number | null,"sort_order": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_display_name": string,"author_location"?: string | null,"body": string,"consent_recorded_at": string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"rating"?: number | null,"sort_order"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "author_display_name"?: string,"author_location"?: string | null,"body"?: string,"consent_recorded_at"?: string,"created_at"?: string,"id"?: string,"is_published"?: boolean,"rating"?: number | null,"sort_order"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "testimonials_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_messages": {
                  Row: {
                    "attachment_path": string | null,"body": string,"created_at": string,"id": string,"sender_id": string,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_path"?: string | null,"body": string,"created_at"?: string,"id"?: string,"sender_id"?: string,"ticket_id": string
                  }
                  Update: {
                    "attachment_path"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"sender_id"?: string,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"tickets": {
                  Row: {
                    "category": Database["public"]['Enums']["ticket_category"],"created_at": string,"id": string,"last_message_at": string,"related_deposit_id": string | null,"related_withdrawal_id": string | null,"status": Database["public"]['Enums']["ticket_status"],"subject": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": Database["public"]['Enums']["ticket_category"],"created_at"?: string,"id"?: string,"last_message_at"?: string,"related_deposit_id"?: string | null,"related_withdrawal_id"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"subject": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["ticket_category"],"created_at"?: string,"id"?: string,"last_message_at"?: string,"related_deposit_id"?: string | null,"related_withdrawal_id"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"subject"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_related_deposit_id_fkey"
      columns: ["related_deposit_id"]
isOneToOne: false
      referencedRelation: "deposits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_related_withdrawal_id_fkey"
      columns: ["related_withdrawal_id"]
isOneToOne: false
      referencedRelation: "withdrawals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_package_access": {
                  Row: {
                    "granted_at": string,"granted_by": string | null,"package_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"granted_by"?: string | null,"package_id": string,"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"granted_by"?: string | null,"package_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_package_access_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_package_access_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_package_access_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"withdrawals": {
                  Row: {
                    "destination_wallet": string,"gross_usd_amount": number,"id": string,"investment_id": string | null,"net_usd_amount": number,"network_fee_usd": number,"outgoing_txid": string | null,"paid_at": string | null,"payout_coin": string,"payout_network": string,"rejected_at": string | null,"rejection_reason": string | null,"requested_at": string,"reviewed_by": string | null,"show_on_homepage": boolean,"status": Database["public"]['Enums']["withdrawal_status"],"user_id": string,"withdrawal_type": Database["public"]['Enums']["withdrawal_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "destination_wallet": string,"gross_usd_amount": number,"id"?: string,"investment_id"?: string | null,"net_usd_amount": number,"network_fee_usd"?: number,"outgoing_txid"?: string | null,"paid_at"?: string | null,"payout_coin": string,"payout_network": string,"rejected_at"?: string | null,"rejection_reason"?: string | null,"requested_at"?: string,"reviewed_by"?: string | null,"show_on_homepage"?: boolean,"status"?: Database["public"]['Enums']["withdrawal_status"],"user_id": string,"withdrawal_type": Database["public"]['Enums']["withdrawal_type"]
                  }
                  Update: {
                    "destination_wallet"?: string,"gross_usd_amount"?: number,"id"?: string,"investment_id"?: string | null,"net_usd_amount"?: number,"network_fee_usd"?: number,"outgoing_txid"?: string | null,"paid_at"?: string | null,"payout_coin"?: string,"payout_network"?: string,"rejected_at"?: string | null,"rejection_reason"?: string | null,"requested_at"?: string,"reviewed_by"?: string | null,"show_on_homepage"?: boolean,"status"?: Database["public"]['Enums']["withdrawal_status"],"user_id"?: string,"withdrawal_type"?: Database["public"]['Enums']["withdrawal_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "withdrawals_investment_id_fkey"
      columns: ["investment_id"]
isOneToOne: false
      referencedRelation: "investments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "withdrawals_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "withdrawals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_adjust_balance":
{ Args: { "p_amount": number,"p_bucket": Database["public"]['Enums']["ledger_bucket"],"p_direction": Database["public"]['Enums']["ledger_direction"],"p_reason": string,"p_user_id": string }; Returns: number
                           },
"admin_approve_deposit":
{ Args: { "p_confirmed_usd": number,"p_deposit_id": string }; Returns: string
                           },
"admin_delete_package":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_delete_testimonial":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_get_settings":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_list_users":
{ Args: { "p_filter"?: string,"p_limit"?: number,"p_offset"?: number,"p_query"?: string }; Returns: {
              "created_at": string,"email": string,"flags": (string)[],"full_name": string,"id": string,"investment_status": Database["public"]['Enums']["investment_status"],"kyc_status": Database["public"]['Enums']["kyc_status"],"package_name": string,"principal_usd": number,"referral_count": number,"referrer_email": string,"role": Database["public"]['Enums']["app_role"],"total_count": number,"withdrawable_usd": number
            }[]
                           },
"admin_mark_withdrawal_paid":
{ Args: { "p_txid": string,"p_withdrawal_id": string }; Returns: undefined
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_package_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "grandfathered": number,"has_history": boolean,"investors": number,"invited": number,"package_id": string,"pending_deposits": number,"principal_usd": number
            }[]
                           },
"admin_queue_counts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_reject_deposit":
{ Args: { "p_deposit_id": string,"p_reason": string }; Returns: undefined
                           },
"admin_reject_withdrawal":
{ Args: { "p_reason": string,"p_withdrawal_id": string }; Returns: undefined
                           },
"admin_review_kyc":
{ Args: { "p_approve": boolean,"p_reason"?: string,"p_submission_id": string }; Returns: undefined
                           },
"admin_run_profits":
{ Args: { "p_run_date": string }; Returns: Json
                           },
"admin_save_deposit_wallet":
{ Args: { "p_data": Json,"p_id": string }; Returns: string
                           },
"admin_save_package":
{ Args: { "p_data": Json,"p_id": string }; Returns: string
                           },
"admin_save_payout_network":
{ Args: { "p_data": Json,"p_id": string }; Returns: string
                           },
"admin_save_testimonial":
{ Args: { "p_data": Json,"p_id": string }; Returns: string
                           },
"admin_set_multiplier":
{ Args: { "p_value": number }; Returns: undefined
                           },
"admin_set_package_access":
{ Args: { "p_grant": boolean,"p_package_id": string,"p_user_id": string }; Returns: undefined
                           },
"admin_set_payout_on_feed":
{ Args: { "p_show": boolean,"p_withdrawal_id": string }; Returns: undefined
                           },
"admin_set_profits_paused":
{ Args: { "p_paused": boolean }; Returns: undefined
                           },
"admin_set_ticket_status":
{ Args: { "p_status": Database["public"]['Enums']["ticket_status"],"p_ticket_id": string }; Returns: undefined
                           },
"admin_update_settings":
{ Args: { "p_data": Json }; Returns: undefined
                           },
"admin_user_flags":
{ Args: { "p_user_ids": (string)[] }; Returns: {
              "flag": string,"other_email": string,"other_user_id": string,"relation": string,"user_id": string
            }[]
                           },
"alert_admins":
{ Args: { "p_kind": string,"p_payload": Json,"p_user_id": string }; Returns: undefined
                           },
"assert_admin":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"assert_package_fundable":
{ Args: { "p_package_id": string,"p_user_id": string }; Returns: {
              "allowed_coins": (string)[],
"badge": string | null,
"created_at": string,
"cycle_days": number,
"description": string | null,
"exit_notice_days": number,
"id": string,
"is_vip": boolean,
"max_deposit": number | null,
"min_deposit": number,
"name": string,
"perks": NonNullable<Json>,
"sort_order": number,
"target_return_pct": number,
"updated_at": string,
"vip_chat_enabled": boolean,
"visibility": Database["public"]['Enums']["package_visibility"]
            }
                          SetofOptions: {
        from: "*"
        to: "packages"
        isOneToOne: true
        isSetofReturn: false
      } },
"assert_ticket_attachment":
{ Args: { "p_owner": string,"p_path": string }; Returns: string
                           },
"cancel_capital_exit":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"change_payout_wallet":
{ Args: { "p_address": string,"p_coin": string,"p_network": string }; Returns: string
                           },
"claim_admin_alerts":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,
"created_at": string,
"id": string,
"kind": string,
"last_error": string | null,
"next_attempt_at": string,
"payload": NonNullable<Json>,
"sent_at": string | null,
"status": Database["public"]['Enums']["email_status"]
            }[]
                          SetofOptions: {
        from: "*"
        to: "admin_alerts"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_email_outbox":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,
"created_at": string,
"id": string,
"last_error": string | null,
"next_attempt_at": string,
"payload": NonNullable<Json>,
"sent_at": string | null,
"status": Database["public"]['Enums']["email_status"],
"template": string,
"to_email": string,
"user_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "email_outbox"
        isOneToOne: false
        isSetofReturn: true
      } },
"clean_reason":
{ Args: { "p_reason": string }; Returns: string
                           },
"clean_telegram":
{ Args: { "p_value": string }; Returns: string
                           },
"clean_url":
{ Args: { "p_label": string,"p_url": string }; Returns: string
                           },
"clean_whatsapp":
{ Args: { "p_value": string }; Returns: string
                           },
"create_ticket":
{ Args: { "p_attachment_path"?: string,"p_body": string,"p_category": Database["public"]['Enums']["ticket_category"],"p_deposit_id"?: string,"p_subject": string,"p_withdrawal_id"?: string }; Returns: string
                           },
"finish_admin_alert":
{ Args: { "p_error"?: string,"p_id": string }; Returns: undefined
                           },
"finish_email_outbox":
{ Args: { "p_error"?: string,"p_id": string }; Returns: undefined
                           },
"fmt_usd":
{ Args: { "n": number }; Returns: string
                           },
"generate_referral_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"jsonb_diff":
{ Args: { "p_new": Json,"p_old": Json }; Returns: Json
                           },
"log_admin_action":
{ Args: { "p_action": string,"p_admin": string,"p_details"?: Json,"p_table": string,"p_target": string }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: number
                           },
"mask_display_name":
{ Args: { "name": string }; Returns: string
                           },
"mask_referee":
{ Args: { "p": Omit<Database["public"]['Tables']["profiles"]['Row'], Database["public"]['Tables']["profiles"]['ComputedFields']> }; Returns: string
                           },
"mfa_email_otp_issue":
{ Args: { "p_code": string,"p_sent_to": string,"p_session_id": string,"p_user_id": string }; Returns: string
                           },
"mfa_email_otp_verify":
{ Args: { "p_code": string,"p_session_id": string,"p_user_id": string }; Returns: boolean
                           },
"my_referral_earnings":
{ Args: { "max_rows"?: number }; Returns: {
              "amount_usd": number,"balance_after_usd": number,"created_at": string,"direction": string,"event_type": string,"id": string,"referee_name": string
            }[]
                           },
"my_referrals":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"earned_usd": number,"investment_status": string,"joined_at": string,"ref_key": string
            }[]
                           },
"my_vip_chat":
{ Args: Record<PropertyKey, never>; Returns: {
              "telegram_url": string,"whatsapp_url": string
            }[]
                           },
"notify":
{ Args: { "p_body": string,"p_email_payload"?: Json,"p_email_template"?: string,"p_link": string,"p_title": string,"p_type": string,"p_user_id": string }; Returns: undefined
                           },
"payout_address_valid":
{ Args: { "p_address": string,"p_network": string }; Returns: boolean
                           },
"post_ticket_message":
{ Args: { "p_attachment_path"?: string,"p_body": string,"p_ticket_id": string }; Returns: string
                           },
"profit_runs_due":
{ Args: Record<PropertyKey, never>; Returns: {
              "failed": boolean,"run_date": string
            }[]
                           },
"public_recent_payouts":
{ Args: { "max_rows"?: number }; Returns: {
              "amount_usd": number,"display_name": string,"explorer_url": string,"id": string,"outgoing_txid": string,"paid_at": string,"payout_coin": string,"payout_network": string
            }[]
                           },
"request_capital_exit":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"request_withdrawal":
{ Args: { "p_amount": number }; Returns: string
                           },
"reveal_deposit_wallets":
{ Args: { "p_accept"?: boolean,"p_package_id": string,"p_user_agent"?: string }; Returns: Json
                           },
"run_daily_profits":
{ Args: { "p_run_date": string,"p_trigger"?: Database["public"]['Enums']["run_trigger"] }; Returns: Json
                           },
"submit_deposit":
{ Args: { "p_acceptance_id": string,"p_coin_amount": number,"p_proof_path"?: string,"p_rate_source": Database["public"]['Enums']["rate_source"],"p_txid": string,"p_usd_rate": number,"p_user_id": string,"p_wallet_id": string }; Returns: string
                           },
"submit_kyc":
{ Args: { "p_back_path": string,"p_country": string,"p_dob": string,"p_front_path": string,"p_id_type": Database["public"]['Enums']["kyc_id_type"],"p_legal_name": string,"p_selfie_path": string }; Returns: string
                           }
          }
          Enums: {
            "app_role": "INVESTOR"|"ADMIN","deposit_type": "INITIAL"|"UPGRADE_TOPUP","email_status": "PENDING"|"SENDING"|"SENT"|"FAILED","investment_status": "ACTIVE"|"EXIT_PENDING"|"CLOSED","kyc_id_type": "PASSPORT"|"NATIONAL_ID"|"DRIVERS_LICENSE","kyc_status": "NOT_SUBMITTED"|"PENDING"|"APPROVED"|"REJECTED","ledger_bucket": "PRINCIPAL"|"ACCRUED_PROFIT"|"WITHDRAWABLE"|"PENDING_REFERRAL","ledger_direction": "CREDIT"|"DEBIT","ledger_event": "DEPOSIT_APPROVED"|"TOPUP_APPROVED"|"UPGRADE_PROFIT_UNLOCK"|"DAILY_PROFIT"|"REFERRAL_COMMISSION"|"CYCLE_SWEEP_PROFIT"|"CYCLE_SWEEP_REFERRAL"|"WITHDRAWAL_REQUESTED"|"WITHDRAWAL_REJECTED_REFUND"|"CAPITAL_EXIT_RELEASE"|"ADMIN_ADJUSTMENT","package_visibility": "PUBLIC"|"SOLD_OUT"|"HIDDEN_INVITE","rate_source": "STABLE_PEG"|"COINGECKO"|"BINANCE","review_status": "PENDING"|"APPROVED"|"REJECTED","run_status": "RUNNING"|"SUCCESS"|"SKIPPED_PAUSED"|"FAILED","run_trigger": "TIMER"|"CATCHUP"|"MANUAL","ticket_category": "DEPOSIT"|"WITHDRAWAL"|"CAPITAL_EXIT"|"KYC"|"ACCOUNT"|"REFERRAL"|"OTHER","ticket_status": "OPEN"|"IN_PROGRESS"|"RESOLVED"|"CLOSED","tier_scope": "STANDARD_AND_VIP"|"VIP_ONLY","withdrawal_status": "PENDING"|"PAID"|"REJECTED","withdrawal_type": "CYCLE_PROFIT"|"CAPITAL_EXIT"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["INVESTOR", "ADMIN"],"deposit_type": ["INITIAL", "UPGRADE_TOPUP"],"email_status": ["PENDING", "SENDING", "SENT", "FAILED"],"investment_status": ["ACTIVE", "EXIT_PENDING", "CLOSED"],"kyc_id_type": ["PASSPORT", "NATIONAL_ID", "DRIVERS_LICENSE"],"kyc_status": ["NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED"],"ledger_bucket": ["PRINCIPAL", "ACCRUED_PROFIT", "WITHDRAWABLE", "PENDING_REFERRAL"],"ledger_direction": ["CREDIT", "DEBIT"],"ledger_event": ["DEPOSIT_APPROVED", "TOPUP_APPROVED", "UPGRADE_PROFIT_UNLOCK", "DAILY_PROFIT", "REFERRAL_COMMISSION", "CYCLE_SWEEP_PROFIT", "CYCLE_SWEEP_REFERRAL", "WITHDRAWAL_REQUESTED", "WITHDRAWAL_REJECTED_REFUND", "CAPITAL_EXIT_RELEASE", "ADMIN_ADJUSTMENT"],"package_visibility": ["PUBLIC", "SOLD_OUT", "HIDDEN_INVITE"],"rate_source": ["STABLE_PEG", "COINGECKO", "BINANCE"],"review_status": ["PENDING", "APPROVED", "REJECTED"],"run_status": ["RUNNING", "SUCCESS", "SKIPPED_PAUSED", "FAILED"],"run_trigger": ["TIMER", "CATCHUP", "MANUAL"],"ticket_category": ["DEPOSIT", "WITHDRAWAL", "CAPITAL_EXIT", "KYC", "ACCOUNT", "REFERRAL", "OTHER"],"ticket_status": ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],"tier_scope": ["STANDARD_AND_VIP", "VIP_ONLY"],"withdrawal_status": ["PENDING", "PAID", "REJECTED"],"withdrawal_type": ["CYCLE_PROFIT", "CAPITAL_EXIT"]
          }
        }
} as const
