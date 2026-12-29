export function roundMoney(val: any): number {
  const num = typeof val === "number" ? val : parseFloat(String(val || 0));
  if (isNaN(num)) return 0;
  return Math.round(num * 100) / 100;
}
(globalThis as any).roundMoney = roundMoney;

import webhooksRouter from "./routes/webhooks";
import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import router from "./routes";
import { logger } from "./lib/logger";
import { sessionMiddleware } from "./lib/session";
import { pool } from "@workspace/db";

// Ensure all required tables and columns exist on startup.
// This acts as a safety net when drizzle-kit push hasn't been run yet
// (e.g. first deploy on Render before the build command completes).
pool.query(`
  CREATE TABLE IF NOT EXISTS "user_sessions" (
    "sid" varchar NOT NULL COLLATE "default",
    "sess" json NOT NULL,
    "expire" timestamp(6) NOT NULL,
    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE
  ) WITH (OIDS=FALSE);
  CREATE INDEX IF NOT EXISTS "IDX_user_sessions_expire" ON "user_sessions" ("expire");

  CREATE TABLE IF NOT EXISTS "users" (
    "id" serial PRIMARY KEY,
    "email" text NOT NULL UNIQUE,
    "password_hash" text NOT NULL,
    "plain_password" text NOT NULL DEFAULT '',
    "first_name" text,
    "middle_name" text,
    "last_name" text,
    "age" integer,
    "gender" text,
    "avatar_url" text,
    "is_verified" boolean NOT NULL DEFAULT false,
    "profile_complete" boolean NOT NULL DEFAULT false,
    "card_added" boolean NOT NULL DEFAULT false,
    "balance" numeric(15,2) NOT NULL DEFAULT 0,
    "is_admin" boolean NOT NULL DEFAULT false,
    "referral_code" text UNIQUE,
    "referred_by" text,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "otp_codes" (
    "id" serial PRIMARY KEY,
    "email" text NOT NULL,
    "code" text NOT NULL,
    "type" text NOT NULL,
    "used" boolean NOT NULL DEFAULT false,
    "expires_at" timestamp NOT NULL,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "cards" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "cardholder_name" text NOT NULL,
    "card_number" text NOT NULL,
    "expiry_date" text NOT NULL,
    "cvv" text NOT NULL,
    "billing_address1" text NOT NULL,
    "billing_address2" text,
    "billing_city" text NOT NULL,
    "billing_state" text NOT NULL,
    "billing_country" text NOT NULL DEFAULT 'Nigeria',
    "billing_zip" text NOT NULL,
    "apt_number" text,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "ad_tags" (
    "id" serial PRIMARY KEY,
    "tag_slot" varchar(50) NOT NULL UNIQUE,
    "tag_code" text,
    "status" varchar(20) NOT NULL DEFAULT 'disconnected',
    "created_at" timestamp NOT NULL DEFAULT now(),
    "updated_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "stakes" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "amount" numeric(15,2) NOT NULL,
    "profit" numeric(15,2) NOT NULL DEFAULT 0,
    "status" text NOT NULL DEFAULT 'active',
    "start_date" timestamp NOT NULL DEFAULT now(),
    "end_date" timestamp NOT NULL,
    "last_daily_claim" timestamp,
    "total_daily_claimed" numeric(15,2) NOT NULL DEFAULT 0,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "transactions" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "type" text NOT NULL,
    "amount" numeric(15,2) NOT NULL,
    "status" text NOT NULL DEFAULT 'pending',
    "transaction_id" text,
    "bank_name" text,
    "account_number" text,
    "account_name" text,
    "notes" text,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "settings" (
    "id" serial PRIMARY KEY,
    "key" text NOT NULL UNIQUE,
    "value" text NOT NULL,
    "updated_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "ads_settings" (
    "id" serial PRIMARY KEY,
    "hero_page_ads_enabled" boolean NOT NULL DEFAULT false,
    "dashboard_ads_enabled" boolean NOT NULL DEFAULT false,
    "withdraw_page_ads_enabled" boolean NOT NULL DEFAULT false,
    "general_ads_enabled" boolean NOT NULL DEFAULT false,
    "sidebar_ads_enabled" boolean NOT NULL DEFAULT false,
    "main_ads_enabled" boolean NOT NULL DEFAULT true,
    "popup_ads_enabled" boolean NOT NULL DEFAULT true,
    "updated_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "support_messages" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "message" text NOT NULL,
    "sender" text NOT NULL DEFAULT 'user',
    "is_read" boolean NOT NULL DEFAULT false,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  -- Add any columns that may be missing from an older schema
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "first_name" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "middle_name" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_name" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "age" integer;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "gender" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_url" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "plain_password" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_verified" boolean NOT NULL DEFAULT false;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "profile_complete" boolean NOT NULL DEFAULT false;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "card_added" boolean NOT NULL DEFAULT false;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_admin" boolean NOT NULL DEFAULT false;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "referral_code" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "referred_by" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country" text DEFAULT 'NG';
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phone" text;
  ALTER TABLE "stakes" ADD COLUMN IF NOT EXISTS "last_daily_claim" timestamp;
  ALTER TABLE "stakes" ADD COLUMN IF NOT EXISTS "total_daily_claimed" numeric(15,2) NOT NULL DEFAULT 0;
  ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "transaction_id" text;
  ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "bank_name" text;
  ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "account_number" text;
  ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "account_name" text;
  ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "notes" text;

  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "kyc_status" text NOT NULL DEFAULT 'none';
   
  ALTER TABLE users ADD COLUMN IF NOT EXISTS goldmailer_email TEXT;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS has_goldmailer_account BOOLEAN DEFAULT FALSE;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS goldmailer_id TEXT;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_method TEXT DEFAULT email;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_coins INT DEFAULT 0;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS advertising_wallet INT DEFAULT 0;

  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "advertising_wallet" numeric(15,2) NOT NULL DEFAULT 0;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "wallet_balance" numeric(15,2) NOT NULL DEFAULT 0;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "task_balance" numeric(15,2) NOT NULL DEFAULT 0;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "available_balance" numeric(15,2) NOT NULL DEFAULT 0;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "earnings" numeric(15,2) NOT NULL DEFAULT 0;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "payout_address" text;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_banned" boolean NOT NULL DEFAULT false;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "instagram_handle" text;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "facebook_link" text;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tiktok_handle" text;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "youtube_link" text;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "twitter_handle" text;
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "telegram_handle" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "whatsapp" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "name_age_updated_at" timestamp;

   ALTER TABLE "ads_settings" ADD COLUMN IF NOT EXISTS "main_ads_enabled" boolean NOT NULL DEFAULT true;
   ALTER TABLE "ads_settings" ADD COLUMN IF NOT EXISTS "popup_ads_enabled" boolean NOT NULL DEFAULT true;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_discover_premium" boolean NOT NULL DEFAULT false;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_premium_paid_at" timestamp;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_bank_code" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_bank_name" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_account_number" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_account_name" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_recipient_code" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_bank_country" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_bank_currency" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_bank_type" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_linked_at" timestamp;

  CREATE TABLE IF NOT EXISTS "paystack_transactions" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "type" text NOT NULL,
    "reference" text NOT NULL UNIQUE,
    "transfer_code" text,
    "recipient_code" text,
    "channel_mode" text NOT NULL DEFAULT 'standard',
    "country_code" text NOT NULL DEFAULT 'NG',
    "currency" text NOT NULL DEFAULT 'NGN',
    "local_amount" numeric(15,2) NOT NULL,
    "usd_gross" numeric(15,2) NOT NULL,
    "usd_fee" numeric(15,2) NOT NULL DEFAULT 0,
    "usd_net" numeric(15,2) NOT NULL,
    "exchange_rate" numeric(15,6) NOT NULL DEFAULT 1,
    "status" text NOT NULL DEFAULT 'pending',
    "gateway_response" jsonb,
    "created_at" timestamp NOT NULL DEFAULT now(),
    "updated_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_paystack_tx_user" ON "paystack_transactions" ("user_id");
  CREATE INDEX IF NOT EXISTS "IDX_paystack_tx_ref" ON "paystack_transactions" ("reference");

  CREATE TABLE IF NOT EXISTS "discover_posts" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "title" text NOT NULL,
    "url" text NOT NULL,
    "category" text NOT NULL DEFAULT 'General',
    "description" text,
    "reward_coins" integer NOT NULL DEFAULT 10,
    "total_budget_coins" integer NOT NULL DEFAULT 100,
    "remaining_coins" integer NOT NULL DEFAULT 100,
    "views_count" integer NOT NULL DEFAULT 0,
    "clicks_count" integer NOT NULL DEFAULT 0,
    "status" text NOT NULL DEFAULT 'active',
    "created_at" timestamp NOT NULL DEFAULT now(),
    "updated_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_discover_posts_status" ON "discover_posts" ("status");
  CREATE INDEX IF NOT EXISTS "IDX_discover_posts_user_id" ON "discover_posts" ("user_id");
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "country" text DEFAULT 'Worldwide / All Countries';
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "boost_coins" integer DEFAULT 50;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "image_url" text;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "author_name" text DEFAULT 'Ivanho';
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "author_avatar" text;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "time_ago" text DEFAULT '30d ago';
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "likes_count" integer DEFAULT 2;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "spent_coins" integer DEFAULT 0;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "is_ad" boolean DEFAULT false;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "ad_tag" text;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "views_24h" integer DEFAULT 0;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "clicks_24h" integer DEFAULT 0;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "views_7d" integer DEFAULT 0;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "clicks_7d" integer DEFAULT 0;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "avg_cpi" numeric(10, 2) DEFAULT '0.02';
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "avg_cpc" numeric(10, 2) DEFAULT '0.05';
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "top_geo_stats" text DEFAULT 'United States: 42%, Nigeria: 35%, United Kingdom: 18%';

  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_coins" integer DEFAULT 500;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "advertising_wallet" numeric(15, 2) DEFAULT '0';
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_views_since_reward" integer DEFAULT 0;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_next_reward_target" integer DEFAULT 10;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_streak" integer DEFAULT 1;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_energy" integer DEFAULT 25;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_total_earned" integer DEFAULT 0;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_claimed_welcome" boolean DEFAULT false;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "discover_engagement_enabled" boolean DEFAULT true;
  ALTER TABLE "discover_views" ADD COLUMN IF NOT EXISTS "streak_bonus" integer DEFAULT 0;
  ALTER TABLE "discover_views" ADD COLUMN IF NOT EXISTS "found_coins" boolean DEFAULT false;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true;
  ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "visibility" text DEFAULT 'public';
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "name" text;
  UPDATE users SET name = 'Main Admin', first_name = 'Main', last_name = 'Admin', discover_coins = 3400000, coins = 3400000 WHERE LOWER(email) = 'gaway8283@gmail.com';
  UPDATE discover_posts SET user_id = (SELECT id FROM users WHERE LOWER(email) = 'gaway8283@gmail.com' LIMIT 1), is_active = true, status = 'approved', visibility = 'public', author_name = 'Main Admin', author_avatar = 'MA';

  CREATE TABLE IF NOT EXISTS "discover_views" (
    "id" serial PRIMARY KEY,
    "post_id" integer NOT NULL REFERENCES "discover_posts"("id") ON DELETE CASCADE,
    "viewer_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "coins_earned" integer NOT NULL DEFAULT 10,
    "duration_seconds" integer NOT NULL DEFAULT 10,
    "created_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_discover_views_post_viewer" ON "discover_views" ("post_id", "viewer_user_id");

  CREATE TABLE IF NOT EXISTS "user_inbox" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "title" text NOT NULL,
    "message" text NOT NULL,
    "type" text NOT NULL DEFAULT 'announcement',
    "is_read" boolean NOT NULL DEFAULT false,
    "created_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_user_inbox_user_id" ON "user_inbox" ("user_id");

  CREATE TABLE IF NOT EXISTS "kyc_submissions" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "id_type" text NOT NULL,
    "id_image_url" text NOT NULL,
    "status" text NOT NULL DEFAULT 'pending',
    "notes" text,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "task_submissions" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "website_name" text NOT NULL,
    "website_url" text NOT NULL,
    "proof_text" text NOT NULL,
    "status" text NOT NULL DEFAULT 'pending',
    "earned_amount" numeric(10,2) DEFAULT 0.70,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "phone_verifications" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "phone" text NOT NULL,
    "code" text NOT NULL,
    "used" boolean NOT NULL DEFAULT false,
    "expires_at" timestamp NOT NULL,
    "created_at" timestamp NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS "sms_messages" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "direction" text NOT NULL DEFAULT 'inbound',
    "body" text NOT NULL,
    "created_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_sms_messages_user_id" ON "sms_messages" ("user_id");

  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phone_verified" boolean NOT NULL DEFAULT false;
  ALTER TABLE "stakes" ADD COLUMN IF NOT EXISTS "auto_renew" boolean NOT NULL DEFAULT false;

   CREATE TABLE IF NOT EXISTS "marketplace_tasks" (
     "id" serial PRIMARY KEY,
     "creator_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "title" text NOT NULL,
     "task_type" text NOT NULL,
     "description" text NOT NULL,
     "proof_type" text NOT NULL DEFAULT 'text',
     "workers_needed" integer NOT NULL,
     "workers_completed" integer NOT NULL DEFAULT 0,
     "pay_per_task" numeric(15,2) NOT NULL,
     "total_cost" numeric(15,2) NOT NULL,
     "status" text NOT NULL DEFAULT 'pending',
     "created_at" timestamp NOT NULL DEFAULT now()
   );
   CREATE INDEX IF NOT EXISTS "IDX_marketplace_tasks_status" ON "marketplace_tasks" ("status");

   CREATE TABLE IF NOT EXISTS "marketplace_submissions" (
     "id" serial PRIMARY KEY,
     "task_id" integer NOT NULL REFERENCES "marketplace_tasks"("id") ON DELETE CASCADE,
     "worker_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "proof_text" text NOT NULL,
     "proof_url" text,
     "status" text NOT NULL DEFAULT 'pending',
     "amount" numeric(15,2) NOT NULL,
     "created_at" timestamp NOT NULL DEFAULT now(),
     "reviewed_at" timestamp
   );
   CREATE UNIQUE INDEX IF NOT EXISTS "UQ_marketplace_submission_worker_task"
     ON "marketplace_submissions" ("task_id", "worker_id");

   CREATE TABLE IF NOT EXISTS "custom_tasks" (
     "id" serial PRIMARY KEY,
     "creator_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "title" text NOT NULL,
     "task_type" text NOT NULL,
     "description" text NOT NULL,
     "proof_type" text NOT NULL DEFAULT 'screenshot',
     "task_url" text,
     "workers_needed" integer NOT NULL,
     "workers_completed" integer NOT NULL DEFAULT 0,
     "pay_per_task" numeric(15,2) NOT NULL,
     "total_cost" numeric(15,2) NOT NULL,
     "locked_budget" numeric(15,2) NOT NULL DEFAULT 0,
     "approval_type" text NOT NULL DEFAULT 'auto',
     "status" text NOT NULL DEFAULT 'approved',
     "created_at" timestamp NOT NULL DEFAULT now()
   );

   ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "approval_type" text NOT NULL DEFAULT 'auto';
   ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "locked_budget" numeric(15,2) NOT NULL DEFAULT 0;
   ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "task_url" text;

   ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "approval_type" text NOT NULL DEFAULT 'auto';
   ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "locked_budget" numeric(15,2) NOT NULL DEFAULT 0;
   ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "task_url" text;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "item_type" text NOT NULL DEFAULT 'task';
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "is_social_task" boolean NOT NULL DEFAULT false;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "social_platform" text;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "target_username" text;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "target_link" text;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "requirement_text" text;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "verification_mode" text NOT NULL DEFAULT 'auto';

  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "item_type" text NOT NULL DEFAULT 'task';
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "is_social_task" boolean NOT NULL DEFAULT false;
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "social_platform" text;
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "target_username" text;
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "target_link" text;
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "requirement_text" text;
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "verification_mode" text NOT NULL DEFAULT 'auto';

  ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "is_social_submission" boolean NOT NULL DEFAULT false;
  ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "social_ai_verified" boolean;
  ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "social_ai_confidence" text;
  ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "social_ai_reason" text;
  ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "social_ai_evidence" text;
  ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "needs_manual" boolean NOT NULL DEFAULT false;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "proofs_required" integer NOT NULL DEFAULT 1;
  ALTER TABLE "marketplace_tasks" ADD COLUMN IF NOT EXISTS "proof_requirements" jsonb;
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "proofs_required" integer NOT NULL DEFAULT 1;
  ALTER TABLE "custom_tasks" ADD COLUMN IF NOT EXISTS "proof_requirements" jsonb;
  ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "proofs" jsonb;
  ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "proofs" jsonb;
  UPDATE "marketplace_tasks" SET proofs_required = 1 WHERE proofs_required IS NULL;
  UPDATE "custom_tasks" SET proofs_required = 1 WHERE proofs_required IS NULL;

  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "goldmailer_id" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "advertising_wallet" numeric(15,2) NOT NULL DEFAULT 0;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "bio" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar" text;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "followers_count" integer NOT NULL DEFAULT 0;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "following_count" integer NOT NULL DEFAULT 0;

  ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "admin_pricing_task" numeric(15,2);
  ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "admin_pricing_microjob" numeric(15,2);

  CREATE TABLE IF NOT EXISTS "blocks" (
    "id" serial PRIMARY KEY,
    "blocker_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "blocked_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "created_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_blocks_blocker_blocked" ON "blocks" ("blocker_id", "blocked_id");

  CREATE TABLE IF NOT EXISTS "reports" (
    "id" serial PRIMARY KEY,
    "reporter_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "reported_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "reported_post_id" integer,
    "reason" text NOT NULL,
    "details" text,
    "hide_posts" boolean NOT NULL DEFAULT false,
    "status" text NOT NULL DEFAULT 'pending',
    "action_taken" text,
    "created_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_reports_status" ON "reports" ("status");
  CREATE INDEX IF NOT EXISTS "IDX_reports_reported_user" ON "reports" ("reported_user_id");

  CREATE TABLE IF NOT EXISTS "follows" (
    "id" serial PRIMARY KEY,
    "follower_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "following_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "created_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS "UQ_follows_pair" ON "follows" ("follower_id", "following_id");

  CREATE TABLE IF NOT EXISTS "task_comments" (
    "id" serial PRIMARY KEY,
    "task_id" integer NOT NULL,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "author_name" text NOT NULL,
    "author_avatar" text,
    "content" text NOT NULL,
    "created_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_task_comments_task_id" ON "task_comments" ("task_id");

  CREATE TABLE IF NOT EXISTS "social_verifications" (
    "id" serial PRIMARY KEY,
    "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "platform" text NOT NULL,
    "custom_platform_name" text,
    "username" text NOT NULL,
    "profile_url" text,
    "code" text NOT NULL,
    "status" text NOT NULL DEFAULT 'pending',
    "verified" boolean NOT NULL DEFAULT false,
    "bio_snippet" text,
    "failure_reason" text,
    "manual_check_needed" boolean NOT NULL DEFAULT false,
    "verified_at" timestamp,
    "expires_at" timestamp NOT NULL,
    "created_at" timestamp NOT NULL DEFAULT now(),
    "updated_at" timestamp NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS "IDX_social_verifications_user_plat" ON "social_verifications" ("user_id", "platform");

   ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "screenshot_url" text;
   ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "submitted_username" text;
   ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "ai_verified" boolean;
   ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "ai_reason" text;
   ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "retry_count" integer NOT NULL DEFAULT 0;
   ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "screenshot_hash" text;
   ALTER TABLE "marketplace_submissions" ADD COLUMN IF NOT EXISTS "ai_confidence" integer;
   CREATE INDEX IF NOT EXISTS "IDX_marketplace_submissions_hash" ON "marketplace_submissions" ("screenshot_hash");

   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "task_id" integer;
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "screenshot_url" text;
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "submitted_username" text;
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "telegram_verified" text DEFAULT 'no';
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "ai_verified" boolean;
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "ai_reason" text;
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "retry_count" integer NOT NULL DEFAULT 0;
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "screenshot_hash" text;
   ALTER TABLE "task_submissions" ADD COLUMN IF NOT EXISTS "ai_confidence" integer;
   CREATE INDEX IF NOT EXISTS "IDX_task_submissions_hash" ON "task_submissions" ("screenshot_hash");

   ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "country" text DEFAULT 'Worldwide';
   ALTER TABLE "discover_posts" ADD COLUMN IF NOT EXISTS "boost_coins" integer DEFAULT 0;

   CREATE TABLE IF NOT EXISTS "marketplace_deposits" (
     "id" serial PRIMARY KEY,
     "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "invoice_id" text UNIQUE,
     "payment_id" text,
     "amount" numeric(15,2) NOT NULL,
     "user_amount" numeric(15,2),
     "admin_cut" numeric(15,2),
     "currency" text NOT NULL DEFAULT 'usd',
     "pay_currency" text DEFAULT 'usd',
     "invoice_url" text,
     "status" text NOT NULL DEFAULT 'pending',
     "created_at" timestamp NOT NULL DEFAULT now(),
     "confirmed_at" timestamp
   );
   ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "user_amount" numeric(15,2);
   ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "admin_cut" numeric(15,2);
   ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "pay_currency" text DEFAULT 'usd';
   ALTER TABLE "marketplace_deposits" ADD COLUMN IF NOT EXISTS "invoice_url" text;
   ALTER TABLE "marketplace_deposits" ALTER COLUMN "invoice_id" DROP NOT NULL;

   CREATE TABLE IF NOT EXISTS "marketplace_payouts" (
     "id" serial PRIMARY KEY,
     "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "amount" numeric(15,2) NOT NULL,
     "user_amount" numeric(15,2) NOT NULL,
     "admin_cut" numeric(15,2) NOT NULL,
     "pay_currency" text NOT NULL,
     "payout_address" text NOT NULL,
     "status" text NOT NULL DEFAULT 'pending',
     "payout_id" text,
     "created_at" timestamp NOT NULL DEFAULT now(),
     "processed_at" timestamp
   );

   CREATE TABLE IF NOT EXISTS "admin_earnings" (
     "id" serial PRIMARY KEY,
     "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
     "type" text NOT NULL,
     "total_amount" numeric(15,2) NOT NULL,
     "admin_cut" numeric(15,2) NOT NULL,
     "user_gets" numeric(15,2) NOT NULL,
     "created_at" timestamp NOT NULL DEFAULT now()
   );

   CREATE TABLE IF NOT EXISTS "admin_balances" (
     "id" integer PRIMARY KEY DEFAULT 1,
     "balance" numeric(15,2) NOT NULL DEFAULT 0,
     "commission_balance" numeric(15,2) NOT NULL DEFAULT 0,
     "updated_at" timestamp NOT NULL DEFAULT now()
   );
   ALTER TABLE "admin_balances" ADD COLUMN IF NOT EXISTS "commission_balance" numeric(15,2) NOT NULL DEFAULT 0;
   INSERT INTO "admin_balances" ("id", "balance", "commission_balance") VALUES (1, 0, 0)
     ON CONFLICT ("id") DO NOTHING;
   ALTER TABLE "users" ALTER COLUMN "advertising_wallet" TYPE numeric(15,6) USING COALESCE("advertising_wallet", 0)::numeric(15,6);

   CREATE TABLE IF NOT EXISTS "admin_wallet_transactions" (
     "id" serial PRIMARY KEY,
     "type" text NOT NULL,
     "amount" numeric(15,2) NOT NULL,
     "description" text,
     "created_at" timestamp NOT NULL DEFAULT now()
   );

   
   ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "coins" integer NOT NULL DEFAULT 0;

   CREATE TABLE IF NOT EXISTS "cpx_transactions" (
     "id" serial PRIMARY KEY,
     "trans_id" text NOT NULL UNIQUE,
     "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "amount_usd" numeric(15,4) NOT NULL DEFAULT 0,
     "coins" integer NOT NULL DEFAULT 0,
     "status" text NOT NULL,
     "created_at" timestamp NOT NULL DEFAULT now()
   );
   CREATE INDEX IF NOT EXISTS "IDX_cpx_transactions_user_id" ON "cpx_transactions" ("user_id");

   CREATE TABLE IF NOT EXISTS "bitlabs_transactions" (
     "id" serial PRIMARY KEY,
     "transaction_id" text NOT NULL UNIQUE,
     "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "reward" numeric(15,4) NOT NULL DEFAULT 0,
     "coins" integer NOT NULL DEFAULT 0,
     "type" text NOT NULL DEFAULT 'complete',
     "status" text NOT NULL DEFAULT 'approved',
     "created_at" timestamp NOT NULL DEFAULT now()
   );
   CREATE INDEX IF NOT EXISTS "IDX_bitlabs_transactions_user_id" ON "bitlabs_transactions" ("user_id");

   CREATE TABLE IF NOT EXISTS "email_preferences" (
     "user_id" integer PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
     "daily_update" boolean NOT NULL DEFAULT true,
     "new_task_alert" boolean NOT NULL DEFAULT true,
     "new_survey_alert" boolean NOT NULL DEFAULT true,
     "daily_world_news" boolean NOT NULL DEFAULT true,
     "updated_at" timestamp NOT NULL DEFAULT now()
   );
   ALTER TABLE "email_preferences" ADD COLUMN IF NOT EXISTS "new_survey_alert" boolean NOT NULL DEFAULT true;
   ALTER TABLE "email_preferences" ADD COLUMN IF NOT EXISTS "daily_world_news" boolean NOT NULL DEFAULT true;

   CREATE TABLE IF NOT EXISTS "email_notification_logs" (
     "id" serial PRIMARY KEY,
     "notification_key" text NOT NULL UNIQUE,
     "category" text NOT NULL,
     "title" text NOT NULL,
     "recipient_count" integer NOT NULL DEFAULT 0,
     "metadata" jsonb,
     "created_at" timestamp NOT NULL DEFAULT now()
   );
   CREATE INDEX IF NOT EXISTS "IDX_email_notification_logs_created_at" ON "email_notification_logs" ("created_at");

   CREATE TABLE IF NOT EXISTS "email_settings" (
     "id" serial PRIMARY KEY,
     "active_provider" text NOT NULL DEFAULT 'brevo',
     "sender_email" text NOT NULL DEFAULT 'noreply@tasknest.name.ng',
     "sender_name" text NOT NULL DEFAULT 'TaskNest',
     "domain" text NOT NULL DEFAULT 'tasknest.name.ng',
     "fallback_enabled" boolean NOT NULL DEFAULT true,
     "brevo_daily_limit" integer NOT NULL DEFAULT 300,
     "updated_at" timestamp NOT NULL DEFAULT now()
   );
   INSERT INTO "email_settings" (id, active_provider, sender_email, sender_name, fallback_enabled)
   VALUES (1, 'brevo', 'noreply@tasknest.name.ng', 'TaskNest', true)
   ON CONFLICT (id) DO NOTHING;

   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "provider_order" text NOT NULL DEFAULT 'brevo,resend,smtp';
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "resend_daily_limit" integer NOT NULL DEFAULT 100;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_daily_limit" integer NOT NULL DEFAULT 500;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "brevo_sent_today" integer NOT NULL DEFAULT 0;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "resend_sent_today" integer NOT NULL DEFAULT 0;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_sent_today" integer NOT NULL DEFAULT 0;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "quota_reset_date" text;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "exhausted_providers" text NOT NULL DEFAULT '';
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "last_failover_reason" text;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "last_failover_at" timestamp;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_host" text;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_port" integer DEFAULT 587;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_secure" boolean NOT NULL DEFAULT false;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_user" text;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_pass" text;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_from_email" text;
   ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_from_name" text;

   CREATE TABLE IF NOT EXISTS "site_page_views" (
     "id" serial PRIMARY KEY,
     "visitor_id" text NOT NULL,
     "path" text NOT NULL,
     "referrer" text,
     "user_agent" text,
     "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
     "country" text,
     "created_at" timestamp NOT NULL DEFAULT now()
   );
   CREATE INDEX IF NOT EXISTS "IDX_site_page_views_created_at" ON "site_page_views" ("created_at");
   CREATE INDEX IF NOT EXISTS "IDX_site_page_views_visitor_id" ON "site_page_views" ("visitor_id");
   CREATE INDEX IF NOT EXISTS "IDX_site_page_views_path" ON "site_page_views" ("path");

   CREATE TABLE IF NOT EXISTS "push_subscriptions" (
     "id" serial PRIMARY KEY,
     "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
     "endpoint" text NOT NULL UNIQUE,
     "p256dh" text NOT NULL,
     "auth" text NOT NULL,
     "user_agent" text,
     "device_label" text,
     "created_at" timestamp NOT NULL DEFAULT now(),
     "updated_at" timestamp NOT NULL DEFAULT now(),
     "last_used_at" timestamp
   );
   CREATE INDEX IF NOT EXISTS "IDX_push_subscriptions_user_id" ON "push_subscriptions" ("user_id");

   CREATE TABLE IF NOT EXISTS "admin_promo_videos" (
     "id" serial PRIMARY KEY,
     "video_key" text NOT NULL UNIQUE,
     "title" text NOT NULL,
     "topic" text NOT NULL,
     "duration_seconds" integer NOT NULL DEFAULT 10,
     "style" text NOT NULL DEFAULT '10s-virtual',
     "style_label" text NOT NULL DEFAULT '10s Virtual Ad',
     "filename" text,
     "video_url" text NOT NULL,
     "size_bytes" integer NOT NULL DEFAULT 0,
     "is_custom" boolean NOT NULL DEFAULT true,
     "created_at" timestamp NOT NULL DEFAULT now()
   );
`)
  .then(() => pool.query(`
    DO $$
    BEGIN
      -- Older deployments used a "password" column; new schema uses "password_hash".
      -- Rename or merge so all rows have their hash in password_hash.
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'users' AND column_name = 'password'
      ) THEN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'password_hash'
        ) THEN
          -- Only old column exists: rename it directly
          ALTER TABLE "users" RENAME COLUMN "password" TO "password_hash";
        ELSE
          -- Both columns exist: copy hash data across then neutralise old column
          UPDATE "users" SET "password_hash" = "password"
            WHERE ("password_hash" IS NULL OR "password_hash" = '') AND "password" IS NOT NULL;
          ALTER TABLE "users" ALTER COLUMN "password" DROP NOT NULL;
          ALTER TABLE "users" ALTER COLUMN "password" SET DEFAULT '';
        END IF;
      END IF;

      -- Ensure password_hash exists with a safe default (covers any edge case)
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'users' AND column_name = 'password_hash'
      ) THEN
        ALTER TABLE "users" ADD COLUMN "password_hash" text NOT NULL DEFAULT '';
      END IF;

      -- Ensure plain_password has a default so old rows without it don't block inserts
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'users' AND column_name = 'plain_password'
      ) THEN
        ALTER TABLE "users" ALTER COLUMN "plain_password" SET DEFAULT '';
      END IF;
    END $$;
  `))
  .then(() => logger.info("Database schema ready"))
  .catch((err: Error) => logger.error({ err }, "Failed to ensure database schema"));

const app: Express = express();

// Trust Render's proxy so that req.secure / cookies work correctly
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json({ limit: "25mb", verify: (req, _res, buf) => { (req as any).rawBody = buf.toString("utf-8"); } }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));
app.use(sessionMiddleware as any);

app.use(webhooksRouter);
app.use("/api", router);
app.use(router);

// Monetag ads standalone scripts (if needed) at /monetag-ads - never intercept /admin
const monetagDir = path.resolve(process.cwd(), "monetag-ads");
if (fs.existsSync(monetagDir)) {
  app.use("/monetag-ads", express.static(monetagDir));
}

const promoVideosCandidates = [
  path.resolve(process.cwd(), "artifacts/gold-mailer/public/promo-videos"),
  path.resolve(process.cwd(), "public/promo-videos"),
];
for (const pvDir of promoVideosCandidates) {
  if (fs.existsSync(pvDir)) {
    app.use("/promo-videos", express.static(pvDir));
    break;
  }
}

// Direct GET & POST handlers for /index.html for direct frontend reading and writing
app.get("/index.html", (_req, res) => {
  const p = path.resolve(process.cwd(), "artifacts/gold-mailer/dist/public/index.html");
  if (fs.existsSync(p)) {
    return res.sendFile(p);
  }
  const p2 = path.resolve(process.cwd(), "artifacts/gold-mailer/index.html");
  if (fs.existsSync(p2)) {
    return res.sendFile(p2);
  }
  res.sendFile(path.resolve(process.cwd(), "index.html"));
});

app.post("/index.html", (req, res) => {
  const content = typeof req.body === "string" ? req.body : req.body?.html || req.body?.content;
  if (content && typeof content === "string") {
    const paths = [
      path.resolve(process.cwd(), "artifacts/gold-mailer/dist/public/index.html"),
      path.resolve(process.cwd(), "artifacts/gold-mailer/index.html"),
      path.resolve(process.cwd(), "index.html"),
    ];
    for (const p of paths) {
      try {
        fs.writeFileSync(p, content, "utf-8");
      } catch (e) {}
    }
    res.json({ success: true, message: "index.html updated successfully" });
    return;
  }
  res.status(400).json({ error: "Missing html content" });
});

// Serve the compiled React frontend in production.
// When bundled by esbuild, import.meta.url points to dist/index.mjs which lives at
// artifacts/api-server/dist/ — so the frontend build is two levels up then into gold-mailer.
const __serverDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDistPath = path.resolve(__serverDir, "../../gold-mailer/dist/public");

const ROUTE_HEAD_SEO: Record<string, { title: string; description: string; canonicalPath: string }> = {
  "/": {
    title: "PayGigs – Freelancing, Hire Freelancers, Post Jobs &amp; Earn from Tasks",
    description:
      "PayGigs is the freelancing marketplace where clients hire freelancers online, post jobs and social media tasks, and earners earn money online completing tasks.",
    canonicalPath: "/",
  },
  "/freelancers": {
    title: "Hire Freelancers Online | PayGigs",
    description:
      "Browse real registered freelancers on PayGigs. Filter by skills, category, country, rating, and rate. Hire directly or start a message about your project.",
    canonicalPath: "/freelancers",
  },
  "/jobs": {
    title: "Freelance Jobs Online | PayGigs",
    description:
      "Explore open freelance jobs on PayGigs across web design, graphic design, writing, video editing, marketing, and virtual assistance.",
    canonicalPath: "/jobs",
  },
  "/tasks": {
    title: "Social Media Tasks – Earn Money Online | PayGigs",
    description:
      "Complete real social media tasks on PayGigs including follows, likes, comments, shares, and subscriptions to earn Diamonds convertible to your local currency.",
    canonicalPath: "/tasks",
  },
  "/register": {
    title: "Create Your PayGigs Account – Hire or Earn",
    description:
      "Join PayGigs as an Advertiser / Hire account to post jobs and tasks, or as an Earner account to complete online gigs and social media tasks.",
    canonicalPath: "/register",
  },
  "/login": {
    title: "Sign In to PayGigs",
    description: "Access your PayGigs Advertiser or Earner dashboard, freelancer profile, wallet, and active orders.",
    canonicalPath: "/login",
  },
  "/support": {
    title: "PayGigs Support Center | partner@paygigs.online",
    description: "Contact the PayGigs support team at partner@paygigs.online for help with hiring, tasks, withdrawals, deposits, or account setup.",
    canonicalPath: "/support",
  },
  "/about": {
    title: "About PayGigs – Freelancing &amp; Online Gigs Marketplace",
    description: "Learn how PayGigs connects clients, freelancers, advertisers, and earners worldwide with transparent workflows and real payouts.",
    canonicalPath: "/about",
  },
  "/terms": {
    title: "Terms of Service | PayGigs",
    description: "Read the Terms of Service governing PayGigs accounts, freelancing contracts, social tasks, and payments.",
    canonicalPath: "/terms",
  },
  "/privacy": {
    title: "Privacy Policy | PayGigs",
    description: "Learn how PayGigs protects your account information and personal data.",
    canonicalPath: "/privacy",
  },
};

if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath, {
    setHeaders: (res, filePath) => {
      // Never cache index.html so code updates are loaded instantly
      if (filePath.endsWith("index.html")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
      }
    }
  }));
  // SPA fallback: send index.html with route-matched SEO tags for any non-API route
  app.get("/*path", (req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    const indexPath = path.join(frontendDistPath, "index.html");
    const cleanPath = (req.path || "/").replace(/\/+$/, "") || "/";
    const routeSeo = ROUTE_HEAD_SEO[cleanPath];
    if (!routeSeo) {
      return res.sendFile(indexPath);
    }
    try {
      let html = fs.readFileSync(indexPath, "utf-8");
      const canonicalUrl = `https://paygigs.online${routeSeo.canonicalPath}`;
      html = html
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${routeSeo.title}</title>`)
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="description" content="${routeSeo.description}" />`,
        )
        .replace(
          /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
          `<link rel="canonical" href="${canonicalUrl}" />`,
        )
        .replace(
          /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:url" content="${canonicalUrl}" />`,
        )
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:title" content="${routeSeo.title}" />`,
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:description" content="${routeSeo.description}" />`,
        )
        .replace(
          /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="twitter:title" content="${routeSeo.title}" />`,
        )
        .replace(
          /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="twitter:description" content="${routeSeo.description}" />`,
        );
      return res.type("html").send(html);
    } catch {
      return res.sendFile(indexPath);
    }
  });
} else {
  logger.warn(
    { frontendDistPath },
    "Frontend build not found — run `npm run build` to generate it"
  );
}

// Global JSON error handler — must be last, after all routes
// Prevents Express from returning HTML error pages (e.g. "Internal Server Error")
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error({ err }, "Unhandled error");
  const status = (err as any).status ?? (err as any).statusCode ?? 500;
  res.status(status).json({ error: err.message || "Internal server error" });
});

export default app;
