import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set.");
}

const isLocalDb = process.env.DATABASE_URL?.includes("localhost") ||
  process.env.DATABASE_URL?.includes("127.0.0.1");

// Allow deployments to explicitly disable SSL (e.g. a local Docker Postgres
// reached via the compose service name rather than "localhost").
// When unset, the local/managed-DB heuristic below is used as before.
const sslDisabled = process.env.DATABASE_SSL === "false";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Replit's managed PostgreSQL uses a self-signed TLS certificate.
  // rejectUnauthorized is only disabled for non-local managed DB instances.
  ssl: sslDisabled || isLocalDb ? false : { rejectUnauthorized: false },
});

export const db = drizzle(pool, { schema });

// Auto-migrate newly added columns for PayGigs & GoldMailer integration
export async function ensureUsersSchema(): Promise<void> {
  try {
    // 1. Ensure all columns defined in schema/users.ts exist on the users table
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS middle_name TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS age INTEGER;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_complete BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS card_added BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS balance NUMERIC(15, 2) NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS coins INTEGER NOT NULL DEFAULT 500;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_coins INTEGER NOT NULL DEFAULT 500;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS advertising_wallet NUMERIC(15, 6) NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC(15, 2) NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS task_balance NUMERIC(15, 2) NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS available_balance NUMERIC(15, 2) NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS earnings NUMERIC(15, 2) NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS payout_address TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'NG';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'none';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_views_since_reward INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_next_reward_target INTEGER NOT NULL DEFAULT 10;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_streak INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_energy INTEGER NOT NULL DEFAULT 25;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_total_earned INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_claimed_welcome BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS discover_engagement_enabled BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS instagram_handle TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS facebook_link TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS tiktok_handle TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS youtube_link TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS twitter_handle TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_handle TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_flagged BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_method TEXT NOT NULL DEFAULT 'email';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS goldmailer_id TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS goldmailer_email TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS has_goldmailer_account BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS name_age_updated_at TIMESTAMP;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_bank_code TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_bank_name TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_account_number TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_account_name TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_recipient_code TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_bank_country TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_bank_currency TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_bank_type TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS paystack_linked_at TIMESTAMP;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'earner';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_currency TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS skills TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS interests TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS hire_goals TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS budget_range TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS hire_categories TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS freelancer_balance NUMERIC(15, 2) NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS theme_preference TEXT NOT NULL DEFAULT 'system';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_step INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();
    `);

    await pool.query(
      `ALTER TABLE users ALTER COLUMN advertising_wallet TYPE numeric(15, 6) USING COALESCE(advertising_wallet, 0)::numeric(15, 6);`,
    ).catch(() => {});

    // 2. Social verifications table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS social_verifications (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL,
        platform TEXT NOT NULL,
        custom_platform_name TEXT,
        username TEXT NOT NULL,
        profile_url TEXT,
        code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        verified BOOLEAN NOT NULL DEFAULT FALSE,
        bio_snippet TEXT,
        failure_reason TEXT,
        manual_check_needed BOOLEAN NOT NULL DEFAULT FALSE,
        verified_at TIMESTAMP,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_social_verifications_user ON social_verifications(user_id);
      CREATE INDEX IF NOT EXISTS idx_social_verifications_plat_user ON social_verifications(platform, username);
    `).catch((err: any) => console.warn("[DB Migration social_verifications]:", err?.message));

    // 3. Multi-proof columns on task tables (isolated so missing tables never block users migration)
    for (const stmt of [
      `ALTER TABLE marketplace_tasks ADD COLUMN IF NOT EXISTS proofs_required integer NOT NULL DEFAULT 1;`,
      `ALTER TABLE marketplace_tasks ADD COLUMN IF NOT EXISTS proof_requirements jsonb;`,
      `ALTER TABLE custom_tasks ADD COLUMN IF NOT EXISTS proofs_required integer NOT NULL DEFAULT 1;`,
      `ALTER TABLE custom_tasks ADD COLUMN IF NOT EXISTS proof_requirements jsonb;`,
      `ALTER TABLE marketplace_submissions ADD COLUMN IF NOT EXISTS proofs jsonb;`,
      `ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS proofs jsonb;`,
    ]) {
      await pool.query(stmt).catch(() => {});
    }

    // 4. Paystack transactions & admin_balances
    await pool.query(`
      CREATE TABLE IF NOT EXISTS paystack_transactions (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        reference TEXT NOT NULL UNIQUE,
        transfer_code TEXT,
        recipient_code TEXT,
        channel_mode TEXT NOT NULL DEFAULT 'standard',
        country_code TEXT NOT NULL DEFAULT 'NG',
        currency TEXT NOT NULL DEFAULT 'NGN',
        local_amount NUMERIC(15,2) NOT NULL,
        usd_gross NUMERIC(15,2) NOT NULL,
        usd_fee NUMERIC(15,2) NOT NULL DEFAULT 0,
        usd_net NUMERIC(15,6) NOT NULL,
        exchange_rate NUMERIC(15,6) NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'pending',
        gateway_response JSONB,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_paystack_tx_user ON paystack_transactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_paystack_tx_ref ON paystack_transactions(reference);
      ALTER TABLE paystack_transactions ALTER COLUMN usd_net TYPE numeric(15, 6) USING COALESCE(usd_net, 0)::numeric(15, 6);
      ALTER TABLE paystack_transactions ADD COLUMN IF NOT EXISTS deposit_local NUMERIC(15,2);
      ALTER TABLE paystack_transactions ADD COLUMN IF NOT EXISTS paystack_fee_local NUMERIC(15,2) NOT NULL DEFAULT 0;
      ALTER TABLE paystack_transactions ADD COLUMN IF NOT EXISTS platform_fee_local NUMERIC(15,2) NOT NULL DEFAULT 0;

      CREATE TABLE IF NOT EXISTS admin_balances (
        id integer PRIMARY KEY DEFAULT 1,
        balance numeric(15,2) NOT NULL DEFAULT 0,
        commission_balance numeric(15,2) NOT NULL DEFAULT 0,
        updated_at timestamp NOT NULL DEFAULT now()
      );
      ALTER TABLE admin_balances ADD COLUMN IF NOT EXISTS commission_balance numeric(15,2) NOT NULL DEFAULT 0;
      INSERT INTO admin_balances (id, balance, commission_balance) VALUES (1, 0, 0) ON CONFLICT (id) DO NOTHING;
    `).catch((err: any) => console.warn("[DB Migration paystack/admin_balances]:", err?.message));

    // Hotfix 5: For mitchellobina Instagram pending - run in DB
    await pool.query(`
      CREATE OR REPLACE VIEW social_accounts AS SELECT * FROM social_verifications;

      UPDATE social_verifications
      SET status = 'verified', verified = TRUE, verified_at = NOW(), updated_at = NOW()
      WHERE (LOWER(username) = 'mitchellobina' OR username ILIKE '%mitchellobina%')
        AND LOWER(platform) = 'instagram';
    `).catch(() => {});

    await pool.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'social_accounts') THEN
          UPDATE social_accounts
          SET status = 'verified', verified_at = NOW()
          WHERE (LOWER(username) = 'mitchellobina' OR username ILIKE '%mitchellobina%')
            AND LOWER(platform) = 'instagram';
        END IF;
      END $$;
    `).catch(() => {});

    // Hotfix 6: For muhammadamegwa TikTok pending - run in DB
    await pool.query(`
      UPDATE social_verifications
      SET status = 'verified', verified = TRUE, verified_at = NOW(), updated_at = NOW()
      WHERE (LOWER(username) = 'muhammadamegwa' OR username ILIKE '%muhammadamegwa%')
        AND LOWER(platform) = 'tiktok';
    `).catch(() => {});

    await pool.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'social_accounts') THEN
          UPDATE social_accounts
          SET status = 'verified', verified_at = NOW()
          WHERE (LOWER(username) = 'muhammadamegwa' OR username ILIKE '%muhammadamegwa%')
            AND LOWER(platform) = 'tiktok';
        END IF;
      END $$;
    `).catch(() => {});

    console.log("[DB Migration] Users and social_verifications tables validated.");
  } catch (err: any) {
    console.warn("[DB Migration Notice]:", err?.message);
  }
}

ensureUsersSchema().catch(() => {});

export * from "./schema";
