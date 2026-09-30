/**
 * BitLabs Survey Postback Webhook
 * Next.js 14 App Router: /app/api/postback/bitlabs/route.ts
 * Implements Phase 3 Security:
 * 1. Secret Key Hashing verification
 * 2. Replay prevention via survey_transactions table
 * 3. Official BitLabs IP Whitelisting
 */

import {
  verifySurveyHash,
  isSurveyReplay,
  recordSurveyTransaction,
  isSurveyIpWhitelisted,
  flagRapidBalanceSpike,
  BITLABS_SECRET,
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
    console.warn(`[BitLabs Postback Rejected]: Unauthorized IP address: ${clientIp}`);
    return new Response(JSON.stringify({ error: "Forbidden: IP not whitelisted" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  let userId = url.searchParams.get("uid") || url.searchParams.get("user_id") || "";
  let transId = url.searchParams.get("tx") || url.searchParams.get("trans_id") || "";
  let amount = Number(url.searchParams.get("val") || url.searchParams.get("amount") || 0);
  let hash = url.searchParams.get("hash") || url.searchParams.get("signature") || "";

  if (request.method === "POST") {
    try {
      const body = await request.json();
      userId = body.uid || body.user_id || userId;
      transId = body.tx || body.trans_id || transId;
      amount = Number(body.val || body.amount || amount);
      hash = body.hash || body.signature || hash;
    } catch {}
  }

  if (!userId || !transId) {
    return new Response(JSON.stringify({ error: "Missing required parameters (uid, tx)" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 2. Secret Key Hash Verification (Phase 3.1)
  const isHashValid = verifySurveyHash(userId, BITLABS_SECRET, hash);
  if (!isHashValid) {
    console.warn(`[BitLabs Postback Rejected]: Invalid hash signature for user ${userId}`);
    return new Response(JSON.stringify({ error: "Forbidden: Invalid secret key hash" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 3. Prevent Replay Attack (Phase 3.2)
  const isReplay = await isSurveyReplay(transId);
  if (isReplay) {
    console.warn(`[BitLabs Postback Rejected]: Replay attack detected for tx: ${transId}`);
    return new Response(JSON.stringify({ error: "Conflict: Transaction already processed (replay blocked)" }), {
      status: 409,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 4. Record new transaction in survey_transactions
  const parsedUserId = parseInt(String(userId), 10);
  await recordSurveyTransaction(transId, parsedUserId, "bitlabs", amount);

  // Credit user balance with prepared statement
  await query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, parsedUserId]);
  await query(
    `INSERT INTO ledger (user_id, type, amount, description) VALUES ($1, 'survey', $2, $3)`,
    [parsedUserId, amount, `BitLabs Survey Reward (Tx: ${transId})`]
  );

  // 5. Check Rapid Balance Spike Velocity (Phase 5.3)
  const spikeCheck = await flagRapidBalanceSpike(parsedUserId);
  if (spikeCheck.flagged) {
    console.warn(`[Security Alert]: User ${parsedUserId} placed on hold_review due to rapid earnings spike ($${spikeCheck.recentSum}/hr)`);
  }

  return new Response(JSON.stringify({ success: true, message: "BitLabs postback processed successfully", transId }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
