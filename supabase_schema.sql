-- ====================================================================
-- TASKNEST (tasknest.name.ng) - SUPABASE / POSTGRESQL PRODUCTION SCHEMA
-- Admin Account: gaway8283@gmail.com
-- ====================================================================

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    country VARCHAR(10) DEFAULT 'NG',
    balance NUMERIC(14, 2) DEFAULT 0.00 CHECK (balance >= 0),
    coins INTEGER DEFAULT 0 CHECK (coins >= 0),
    status VARCHAR(30) DEFAULT 'active', -- 'active', 'hold_review', 'banned'
    is_admin BOOLEAN DEFAULT FALSE,
    is_verified BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for fast user lookups
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_country ON users(country);

-- 2. Manual Payment Settings (Phase 2: Bank details dynamic from DB)
CREATE TABLE IF NOT EXISTS manual_payment_settings (
    id SERIAL PRIMARY KEY,
    bank_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_name TEXT NOT NULL,
    instructions TEXT DEFAULT 'Transfer exact amount and upload transaction reference for instant review.',
    is_active BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Seed default manual bank account (Nigeria Moniepoint)
INSERT INTO manual_payment_settings (id, bank_name, account_number, account_name, updated_at)
VALUES (1, 'Moniepoint MFB', '6512348901', 'TaskNest Global NG', NOW())
ON CONFLICT (id) DO UPDATE 
SET bank_name = EXCLUDED.bank_name,
    account_number = EXCLUDED.account_number,
    account_name = EXCLUDED.account_name,
    updated_at = NOW();

-- 3. Survey Webhook Transactions (Phase 3: Prevent Replay Attacks)
CREATE TABLE IF NOT EXISTS survey_transactions (
    trans_id TEXT UNIQUE PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL, -- 'cpx', 'bitlabs', 'theoremreach'
    amount NUMERIC(10, 2) NOT NULL,
    raw_payload JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_survey_trans_user ON survey_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_survey_trans_created ON survey_transactions(created_at);

-- 4. Traffic Exchange Sessions (Phase 4: Timer Protection & Anti-Multi-Tab)
CREATE TABLE IF NOT EXISTS traffic_exchange_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    link_id INTEGER NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(30) DEFAULT 'active' -- 'active', 'completed', 'cancelled'
);

-- Partial Unique Index: Only ONE active session permitted per user at any time!
CREATE UNIQUE INDEX IF NOT EXISTS idx_single_active_traffic_session 
ON traffic_exchange_sessions(user_id) 
WHERE status = 'active';

-- 5. User Device Fingerprints (Phase 5: Multi-Account Detection)
CREATE TABLE IF NOT EXISTS user_fingerprints (
    fingerprint_hash TEXT UNIQUE PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_fingerprints_user ON user_fingerprints(user_id);

-- 6. Financial Ledger (Phase 5: Rapid Balance Velocity & Fraud Auditing)
CREATE TABLE IF NOT EXISTS ledger (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'deposit', 'withdrawal', 'survey', 'traffic_exchange', 'task_reward'
    amount NUMERIC(12, 2) NOT NULL,
    description TEXT,
    reference_id TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_user_created ON ledger(user_id, created_at);

-- 7. Deposits Table (NOWPayments & Manual Bank Transfer)
CREATE TABLE IF NOT EXISTS deposits (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    method VARCHAR(50) NOT NULL, -- 'nowpayments_crypto', 'manual_bank_ng'
    amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'USD',
    status VARCHAR(30) DEFAULT 'pending', -- 'pending', 'approved', 'declined'
    payment_id TEXT, -- NOWPayments payment ID or bank transfer proof reference
    pay_address TEXT,
    pay_currency TEXT,
    tx_hash TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 8. Withdrawals Table (Strict ACID Isolation)
CREATE TABLE IF NOT EXISTS withdrawals (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    method VARCHAR(50) NOT NULL, -- 'nowpayments_crypto', 'bank_transfer_ng'
    amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'USD',
    destination_address TEXT NOT NULL, -- Crypto wallet or Nigerian bank account
    bank_name TEXT,
    status VARCHAR(30) DEFAULT 'pending', -- 'pending', 'processing', 'completed', 'declined'
    tx_hash TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 9. Custom Tasks Table (XSS Cleaned)
CREATE TABLE IF NOT EXISTS custom_tasks (
    id SERIAL PRIMARY KEY,
    creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    task_type VARCHAR(50) DEFAULT 'visit',
    description TEXT NOT NULL,
    task_url TEXT NOT NULL,
    pay_per_task NUMERIC(10, 2) NOT NULL,
    workers_needed INTEGER DEFAULT 10,
    workers_completed INTEGER DEFAULT 0,
    status VARCHAR(30) DEFAULT 'approved',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Seed Default Admin Account: gaway8283@gmail.com
INSERT INTO users (email, password_hash, first_name, last_name, country, balance, coins, status, is_admin, is_verified)
VALUES (
    'gaway8283@gmail.com',
    'admin_password_hash_placeholder',
    'TaskNest',
    'Administrator',
    'NG',
    100.00,
    5000,
    'active',
    TRUE,
    TRUE
)
ON CONFLICT (email) DO UPDATE 
SET is_admin = TRUE, 
    status = 'active';
