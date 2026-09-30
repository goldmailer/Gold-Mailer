/**
 * CPX Research Survey Postback Webhook
 * Next.js 14 App Router: /app/api/postback/cpx/route.ts
 * Implements Phase 3 Security:
 * 1. Secret Key Hashing verification
 * 2. Replay prevention via survey_transactions table
 * 3. Official CPX IP Whitelisting
 */

import {
  verifySurveyHash,
  isSurveyReplay,
  recordSurveyTransaction,
  isSurveyIpWhitelisted,
  flagRapidBalanceSpike,
  CPX_SECRET,
} from "../../../../lib/security";
import { query } from "../../../../lib/db";

export async function GET(request: Request) {
  return handlePostback(request);
}

export async function POST(request: Request) {
  return handlePostback(request);
}

async function handlePostback(request: Request) {
  const url = new URL(request.url);
  const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "";

  // 1. IP Whitelist Check (Phase 3.3)
  if (!isSurveyIpWhitelisted(clientIp)) {
    console.warn(`[CPX Postback Rejected]: Unauthorized IP address: ${clientIp}`);
    return new Response(JSON.stringify({ error: "Forbidden: IP not whitelisted" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Parse parameters from query or body
  let userId = url.searchParams.get("user_id") || url.searchParams.get("sub_id") || "";
  let transId = url.searchParams.get("trans_id") || url.searchParams.get("transaction_id") || "";
  let amount = Number(url.searchParams.get("amount_usd") || url.searchParams.get("amount") || 0);
  let hash = url.searchParams.get("hash") || url.searchParams.get("signature") || "";

  if (request.method === "POST") {
    try {
      const body = await request.json();
      userId = body.user_id || body.sub_id || userId;
      transId = body.trans_id || body.transaction_id || transId;
      amount = Number(body.amount_usd || body.amount || amount);
      hash = body.hash || body.signature || hash;
    } catch {}
  }

  if (!userId || !transId) {
    return new Response(JSON.stringify({ error: "Missing required parameters (user_id, trans_id)" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 2. Secret Key Hash Verification (Phase 3.1)
  // sha256(user_id + SECRET)
  const isHashValid = verifySurveyHash(userId, CPX_SECRET, hash);
  if (!isHashValid) {
    console.warn(`[CPX Postback Rejected]: Invalid hash signature for user ${userId}`);
    return new Response(JSON.stringify({ error: "Forbidden: Invalid secret key hash" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 3. Prevent Replay Attack (Phase 3.2)
  const isReplay = await isSurveyReplay(transId);
  if (isReplay) {
    console.warn(`[CPX Postback Rejected]: Replay attack detected for trans_id: ${transId}`);
    return new Response(JSON.stringify({ error: "Conflict: Transaction already processed (replay blocked)" }), {
      status: 409,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 4. Record new transaction in survey_transactions
  const parsedUserId = parseInt(String(userId), 10);
  await recordSurveyTransaction(transId, parsedUserId, "cpx", amount);

  // Credit user balance with prepared statement
  await query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, parsedUserId]);
  await query(
    `INSERT INTO ledger (user_id, type, amount, description) VALUES ($1, 'survey', $2, $3)`,
    [parsedUserId, amount, `CPX Research Survey Reward (Trans: ${transId})`]
  );

  // 5. Check Rapid Balance Spike Velocity (Phase 5.3)
  const spikeCheck = await flagRapidBalanceSpike(parsedUserId);
  if (spikeCheck.flagged) {
    console.warn(`[Security Alert]: User ${parsedUserId} placed on hold_review due to rapid earnings spike ($${spikeCheck.recentSum}/hr)`);
  }

  return new Response(JSON.stringify({ success: true, message: "CPX postback processed successfully", transId }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
