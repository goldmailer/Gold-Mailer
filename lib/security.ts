/**
 * Core Security & Anti-Fraud Engine for TaskNest (tasknest.name.ng)
 * Implements Phases 3, 4, 5, 6
 */

import crypto from "crypto";
import sanitizeHtml from "sanitize-html";
import { query, getClient } from "./db";

// Official Whitelist for Survey Postbacks (Phase 3)
export const OFFICIAL_SURVEY_IPS = [
  // CPX Research Server IPs
  "188.40.3.73",
  "136.243.149.206",
  "178.63.85.176",
  "195.201.206.184",
  // BitLabs Server IPs
  "52.28.188.13",
  "18.197.189.155",
  "3.125.183.140",
  // Localhost & internal docker/reverse proxy loopbacks for testing
  "127.0.0.1",
  "::1",
  "::ffff:127.0.0.1",
];

// Survey Secrets from Environment
export const CPX_SECRET = process.env.CPX_HASH_SECRET || process.env.CPX_SECRET || "cpx_tasknest_secret_2026";
export const BITLABS_SECRET = process.env.BITLABS_SECRET || process.env.BITLABS_TOKEN || "bitlabs_tasknest_secret_2026";

// ====================================================================
// PHASE 3: SURVEY WEBHOOK SECURITY
// ====================================================================

/**
 * 1. Verify SHA-256 Secret Key Hash Signature
 * Hash must match: crypto.createHash('sha256').update(user_id + SECRET).digest('hex')
 */
export function verifySurveyHash(userId: string | number, secret: string, providedHash?: string): boolean {
  if (!providedHash) return false;
  const expectedHash = crypto
    .createHash("sha256")
    .update(String(userId) + secret)
    .digest("hex");

  return expectedHash.toLowerCase() === String(providedHash).toLowerCase();
}

/**
 * 2. Prevent Replay Attack by querying survey_transactions table with prepared statement
 */
export async function isSurveyReplay(transId: string): Promise<boolean> {
  const cleanId = String(transId).trim();
  if (!cleanId) return true;

  const res = await query(
    `SELECT trans_id FROM survey_transactions WHERE trans_id = $1 LIMIT 1`,
    [cleanId]
  );
  return res.rows.length > 0;
}

/**
 * Insert new transaction into survey_transactions table
 */
export async function recordSurveyTransaction(
  transId: string,
  userId: number,
  provider: string,
  amount: number
): Promise<void> {
  await query(
    `INSERT INTO survey_transactions (trans_id, user_id, provider, amount) 
     VALUES ($1, $2, $3, $4)`,
    [String(transId).trim(), userId, provider, amount]
  );
}

/**
 * 3. Verify Client IP against official CPX/BitLabs Whitelist
 */
export function isSurveyIpWhitelisted(clientIp?: string): boolean {
  if (!clientIp) return false;
  const cleanIp = clientIp.split(",")[0].trim().replace(/^::ffff:/, "");

  // If running in development with wildcard allowed
  if (process.env.ALLOW_DEV_POSTBACK_IPS === "true") return true;

  return OFFICIAL_SURVEY_IPS.some((allowed) => allowed.replace(/^::ffff:/, "") === cleanIp);
}

// ====================================================================
// PHASE 4: TRAFFIC EXCHANGE TIMER & ANTI-MULTI-TAB PROTECTION
// ====================================================================

export const MIN_SURF_TIME_SECONDS = 10; // Server-authoritative timer requirement

/**
 * 1. Start traffic session — Blocks multi-tab exploit (50 tabs)
 */
export async function startTrafficSession(
  userId: number,
  linkId: number
): Promise<{ success: boolean; error?: string; session?: any }> {
  // Check if an active session already exists for this user
  const activeRes = await query(
    `SELECT id, link_id, started_at FROM traffic_exchange_sessions WHERE user_id = $1 AND status = 'active' LIMIT 1`,
    [userId]
  );

  if (activeRes.rows.length > 0) {
    return {
      success: false,
      error: "Finish current site first. Multi-tab browsing is not permitted.",
    };
  }

  // Insert session with NOW()
  const insertRes = await query(
    `INSERT INTO traffic_exchange_sessions (user_id, link_id, started_at, status) 
     VALUES ($1, $2, NOW(), 'active') 
     RETURNING id, user_id, link_id, started_at, status`,
    [userId, linkId]
  );

  return { success: true, session: insertRes.rows[0] };
}

/**
 * 2. Claim traffic reward — NEVER trusts frontend timer!
 * Calculates seconds = (NOW - started_at) / 1000. If seconds < 10 => returns 400.
 */
export async function claimTrafficSession(
  userId: number
): Promise<{ success: boolean; error?: string; elapsedSeconds?: number; coinsAwarded?: number }> {
  const activeRes = await query(
    `SELECT id, link_id, started_at FROM traffic_exchange_sessions WHERE user_id = $1 AND status = 'active' LIMIT 1`,
    [userId]
  );

  if (activeRes.rows.length === 0) {
    return {
      success: false,
      error: "No active surf session found. Please click a site to start.",
    };
  }

  const session = activeRes.rows[0];
  const startTime = new Date(session.started_at).getTime();
  const nowTime = Date.now();
  const elapsedSeconds = (nowTime - startTime) / 1000;

  // Strict backend timer enforcement
  if (elapsedSeconds < MIN_SURF_TIME_SECONDS) {
    const remaining = (MIN_SURF_TIME_SECONDS - elapsedSeconds).toFixed(1);
    return {
      success: false,
      error: `Timer not finished. You must view the site for at least 10 seconds (${remaining}s remaining).`,
      elapsedSeconds,
    };
  }

  // Award coins (e.g. 5 coins per verified visit)
  const coinsToAward = 5;

  await query(`UPDATE traffic_exchange_sessions SET status = 'completed', completed_at = NOW() WHERE id = $1`, [session.id]);
  await query(`UPDATE users SET coins = coins + $1 WHERE id = $2`, [coinsToAward, userId]);
  await query(
    `INSERT INTO ledger (user_id, type, amount, description) VALUES ($1, 'traffic_exchange', $2, $3)`,
    [userId, coinsToAward, `Traffic exchange reward: viewed link #${session.link_id}`]
  );

  return {
    success: true,
    elapsedSeconds,
    coinsAwarded: coinsToAward,
  };
}

// ====================================================================
// PHASE 5: ANTI-FRAUD & MULTI-ACCOUNT DETECTION
// ====================================================================

/**
 * 1. VPN / Proxy Blocker via proxycheck.io
 */
export async function checkVpnOrProxy(ip: string): Promise<{ isVpn: boolean; provider?: string }> {
  const cleanIp = ip.split(",")[0].trim().replace(/^::ffff:/, "");

  // Allow localhost
  if (cleanIp === "127.0.0.1" || cleanIp === "::1" || cleanIp === "localhost") {
    return { isVpn: false };
  }

  const apiKey = process.env.PROXYCHECK_API_KEY || "";
  try {
    const url = `https://proxycheck.io/v2/${cleanIp}?key=${apiKey}&vpn=1&asn=1&risk=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      const ipData = data[cleanIp];
      if (ipData && (ipData.proxy === "yes" || ipData.type === "VPN" || ipData.risk >= 66)) {
        return { isVpn: true, provider: ipData.operator?.name || ipData.type || "Proxy/VPN" };
      }
    }
  } catch (err) {
    // If proxycheck times out or errors, gracefully fail safe
  }

  return { isVpn: false };
}

/**
 * 2. Device Fingerprint Collision Detector
 * Blocks multiple accounts created on the same hardware/browser
 */
export async function verifyDeviceFingerprint(
  userId: number,
  fingerprintHash?: string,
  ipAddress?: string
): Promise<{ allowed: boolean; error?: string }> {
  if (!fingerprintHash || fingerprintHash.trim().length < 8) {
    // Fingerprint missing or too short
    return { allowed: true };
  }

  const cleanHash = fingerprintHash.trim();

  // Check if this fingerprint is already bound to a DIFFERENT user
  const existing = await query(
    `SELECT user_id FROM user_fingerprints WHERE fingerprint_hash = $1 LIMIT 1`,
    [cleanHash]
  );

  if (existing.rows.length > 0 && existing.rows[0].user_id !== userId) {
    return {
      allowed: false,
      error: "Multiple accounts detected on this device. Only one account per person is allowed.",
    };
  }

  // Register fingerprint for this user if new
  if (existing.rows.length === 0) {
    await query(
      `INSERT INTO user_fingerprints (fingerprint_hash, user_id, ip_address) 
       VALUES ($1, $2, $3)`,
      [cleanHash, userId, ipAddress || ""]
    );
  }

  return { allowed: true };
}

/**
 * 3. Flag Rapid Balance Spike Velocity
 * After every credit, checks SUM(amount) from ledger in last 1 hour.
 * If sum > $10.00 => updates users SET status = 'hold_review'
 */
export async function flagRapidBalanceSpike(userId: number): Promise<{ flagged: boolean; recentSum: number }> {
  const sumRes = await query(
    `SELECT COALESCE(SUM(amount), 0) AS total_recent 
     FROM ledger 
     WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
    [userId]
  );

  const totalRecent = Number(sumRes.rows[0]?.total_recent || 0);

  if (totalRecent > 10.0) {
    await query(
      `UPDATE users SET status = 'hold_review' WHERE id = $1`,
      [userId]
    );
    return { flagged: true, recentSum: totalRecent };
  }

  return { flagged: false, recentSum: totalRecent };
}

// ====================================================================
// PHASE 6: DATABASE & API PROTECTION
// ====================================================================

/**
 * 1. XSS HTML Stripper for custom task and user content uploads
 * Enforces zero HTML tags and zero attributes
 */
export function sanitizeTaskInput(text: string): string {
  if (!text) return "";
  return sanitizeHtml(text, {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
}

/**
 * 2. Atomic Withdrawal Transaction with Strict ACID Rollback
 * Uses BEGIN; UPDATE users SET balance = balance - $1 WHERE id = $2 AND balance >= $1;
 * INSERT INTO withdrawals; COMMIT; (ROLLBACK on error)
 */
export async function executeAtomicWithdrawal(
  userId: number,
  amount: number,
  method: string,
  destinationAddress: string,
  bankName?: string
): Promise<{ success: boolean; newBalance?: number; error?: string; withdrawalId?: number }> {
  if (amount <= 0) {
    return { success: false, error: "Withdrawal amount must be greater than zero." };
  }

  const client = await getClient();

  try {
    await client.query("BEGIN");

    // Atomic balance check and deduction with prepared statement
    const updateRes = await client.query(
      `UPDATE users 
       SET balance = balance - $1 
       WHERE id = $2 AND balance >= $1 
       RETURNING balance`,
      [amount, userId]
    );

    if (updateRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { success: false, error: "Insufficient balance for withdrawal." };
    }

    const newBalance = Number(updateRes.rows[0].balance);

    // Insert withdrawal record
    const wRes = await client.query(
      `INSERT INTO withdrawals (user_id, method, amount, destination_address, bank_name, status) 
       VALUES ($1, $2, $3, $4, $5, 'pending') 
       RETURNING id`,
      [userId, method, amount, destinationAddress, bankName || null]
    );

    // Record in ledger
    await client.query(
      `INSERT INTO ledger (user_id, type, amount, description) 
       VALUES ($1, 'withdrawal', $2, $3)`,
      [userId, -amount, `Withdrawal request via ${method}: $${amount}`]
    );

    await client.query("COMMIT");

    return {
      success: true,
      newBalance,
      withdrawalId: wRes.rows[0]?.id,
    };
  } catch (err: any) {
    await client.query("ROLLBACK");
    console.error("[Atomic Withdrawal Transaction Failed]:", err);
    return {
      success: false,
      error: err.message || "Withdrawal transaction failed. Balance was not charged.",
    };
  } finally {
    client.release();
  }
}
