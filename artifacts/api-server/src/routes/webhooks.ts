import { Router, Request, Response } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";
import {
  TASKNEST_DOMAIN,
  TASKNEST_WEBHOOK_URL,
  formatWhatsAppPhone,
  sendWhatsAppMessage,
} from "../lib/whisper360";

const router = Router();

const WHISPER360_SECRET =
  process.env.WHISPER360_WEBHOOK_SECRET ||
  "OGextx1knU1ZRW_iHG2YODRhcf4YSk_hATDogyn1XDw";

/**
 * Verifies HMAC SHA256 signature against WHISPER360_WEBHOOK_SECRET
 */
function verifySignature(req: Request): boolean {
  const secret = process.env.WHISPER360_WEBHOOK_SECRET || WHISPER360_SECRET;
  if (!secret) return true;

  const signatureHeader =
    (req.headers["x-whisper360-signature"] as string) ||
    (req.headers["x-hub-signature-256"] as string) ||
    (req.headers["x-signature"] as string) ||
    (req.headers["signature"] as string) ||
    (req.headers["x-webhook-signature"] as string);

  if (!signatureHeader) {
    console.log("[Whisper360 Webhook] Info: No signature header sent in request, proceeding with payload.");
    return true;
  }

  try {
    const cleanSig = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
    const rawBody = (req as any).rawBody || JSON.stringify(req.body);
    const hmac = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    const match = cleanSig === hmac;
    if (!match) {
      console.warn(`[Whisper360 Webhook] HMAC SHA256 signature verification failed. Calculated: ${hmac}, Received: ${cleanSig}`);
    } else {
      console.log("[Whisper360 Webhook] HMAC SHA256 signature verified successfully.");
    }
    return match;
  } catch (err) {
    console.error("[Whisper360 Webhook] Error calculating HMAC signature:", err);
    return false;
  }
}

/**
 * Extracts sender phone and message text from various Whisper360 / WhatsApp formats
 */
function extractInboundData(body: any): { phone: string; message: string; messageId?: string } {
  if (!body) return { phone: "", message: "" };

  let phone =
    body.from ||
    body.phone ||
    body.sender ||
    body.senderPhone ||
    body.recipient ||
    body.wa_id ||
    "";

  let message =
    body.message ||
    body.text ||
    body.body ||
    body.content ||
    "";

  let messageId = body.messageId || body.id || body.msgId || undefined;

  // Support Meta / Cloud WhatsApp nested format
  if (!phone && Array.isArray(body.entry)) {
    try {
      const firstEntry = body.entry[0];
      const change = firstEntry?.changes?.[0];
      const val = change?.value;
      const firstMsg = val?.messages?.[0];
      if (firstMsg) {
        phone = firstMsg.from || "";
        message = firstMsg.text?.body || firstMsg.caption || "";
        messageId = firstMsg.id || messageId;
      }
    } catch {}
  }

  if (typeof message === "object" && message !== null) {
    message = message.text || message.body || JSON.stringify(message);
  }

  return {
    phone: String(phone || "").trim(),
    message: String(message || "").trim(),
    messageId,
  };
}

/**
 * Attempts to save incoming message to Firestore collection 'whatsapp_logs'
 */
async function saveToFirestore(data: any): Promise<void> {
  try {
    // Dynamic import so it does not fail if Firestore credentials are unset
    const { Firestore } = await ((import("@google-cloud/firestore" as any) as any) as any);
    const db = new Firestore();
    await db.collection("whatsapp_logs").add({
      ...data,
      savedAt: new Date().toISOString(),
    });
    console.log("[Whisper360 Firestore] Log successfully recorded to 'whatsapp_logs' collection.");
  } catch (err: any) {
    // Graceful fallback note
    console.log(`[Whisper360 Firestore Note] Firestore recording notice: ${err?.message || "No Google Cloud credentials in environment"}`);
  }
}

/**
 * GET /webhooks/whisper360
 * Webhook verification handshake for Whisper360 / WhatsApp Business API
 */
router.get("/webhooks/whisper360", (req: Request, res: Response) => {
  const challenge =
    req.query["hub.challenge"] ||
    req.query.challenge ||
    req.query["verification_challenge"] ||
    req.query.token ||
    req.query["hub.verify_token"];

  if (challenge) {
    console.log(`[Whisper360 Webhook] Verification handshake accepted for challenge: ${challenge}`);
    res.status(200).send(String(challenge));
    return;
  }

  res.status(200).json({
    status: "active",
    service: "Whisper360 WhatsApp Webhook Handler",
    domain: TASKNEST_DOMAIN,
    endpoint: TASKNEST_WEBHOOK_URL,
    configuredApiKey: Boolean(process.env.WHISPER360_API_KEY),
    configuredApiUrl: process.env.WHISPER360_API_URL || "https://api.whisper360.io",
    configuredSecret: Boolean(process.env.WHISPER360_WEBHOOK_SECRET),
    timestamp: new Date().toISOString(),
  });
});

/**
 * POST /webhooks/whisper360
 * Inbound WhatsApp webhook handler from Whisper360
 */
router.post("/webhooks/whisper360", async (req: Request, res: Response) => {
  try {
    const rawPayload = req.body;

    // 1. Logs full payload to console with console.log
    console.log("=== [Whisper360 Webhook Full Inbound Payload] ===");
    console.log("Headers:", JSON.stringify(req.headers, null, 2));
    console.log("Body:", JSON.stringify(rawPayload, null, 2));
    console.log(rawPayload);

    // 2. Verifies signature using WHISPER360_WEBHOOK_SECRET (HMAC SHA256)
    const validSignature = verifySignature(req);

    // 3. Returns 200 OK immediately
    res.status(200).json({
      success: true,
      status: "acknowledged",
      validSignature,
      domain: TASKNEST_DOMAIN,
      timestamp: new Date().toISOString(),
    });

    // 4. Save incoming message to Firestore collection 'whatsapp_logs'
    saveToFirestore({
      payload: rawPayload,
      headers: req.headers,
      validSignature,
    }).catch(() => {});

    // 5. Store in local PostgreSQL database (whatsapp_logs table & sms_messages)
    const { phone: rawPhone, message: text, messageId } = extractInboundData(rawPayload);
    const cleanedPhone = formatWhatsAppPhone(rawPhone);

    try {
      await pool.query(
        `INSERT INTO whatsapp_logs (phone, message, raw_payload, signature)
         VALUES ($1, $2, $3, $4)`,
        [
          cleanedPhone || "unknown",
          text || "",
          JSON.stringify(rawPayload),
          (req.headers["x-whisper360-signature"] as string) || null,
        ]
      );
    } catch (pgErr) {
      console.error("[Whisper360] PostgreSQL whatsapp_logs insert error:", pgErr);
    }

    if (!cleanedPhone || !text) {
      return;
    }

    // Process user match and smart auto-replies
    const last10 = cleanedPhone.slice(-10);
    const userRes = await pool.query(
      `SELECT id, first_name, email, phone, advertising_wallet, balance, country
        FROM users
        WHERE phone LIKE $1 OR phone = $2 OR phone LIKE $3
        LIMIT 1`,
      [`%${last10}`, cleanedPhone, `+${cleanedPhone}`]
    );

    const user = userRes.rows[0];
    if (user) {
      // Record in sms_messages for user and admin conversation feed
      try {
        await pool.query(
          `INSERT INTO sms_messages (user_id, direction, body) VALUES ($1, 'inbound', $2)`,
          [user.id, `[WhatsApp] ${text}`]
        );
      } catch {}

      // Record in user_inbox
      try {
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
          [
            user.id,
            "WhatsApp Message Received",
            `We received your WhatsApp message: "${text.slice(0, 100)}"`,
            "whatsapp_inbound",
          ]
        );
      } catch {}

      // Smart Keyword Auto-Responder
      const upperText = text.trim().toUpperCase();
      if (
        upperText === "BALANCE" ||
        upperText === "WALLET" ||
        upperText === "BUDGET" ||
        upperText === "BOGET"
      ) {
        const adBal = Number(user.advertising_wallet || 0).toFixed(2);
        const mainBal = Number(user.balance || 0).toFixed(2);
        const reply = [
          `📊 *TaskNest Wallet Status*`,
          ``,
          `Hello ${user.first_name || "there"}, here is your live wallet breakdown:`,
          `📢 *Advertising Wallet:* $${adBal} USD (for posting tasks)`,
          `💼 *Earning Balance:* $${mainBal} USD`,
          ``,
          `Manage your account: https://${TASKNEST_DOMAIN}/dashboard`,
          `Post a task: https://${TASKNEST_DOMAIN}/post-task`,
          ``,
          `— TaskNest WhatsApp Assistant`,
        ].join("\n");

        sendWhatsAppMessage(cleanedPhone, reply, user.country || "NG").catch(() => {});
      } else if (upperText === "HELP" || upperText === "SUPPORT") {
        const reply = [
          `👋 *TaskNest Support Desk*`,
          ``,
          `Need assistance? Our support team is here to help!`,
          `🌐 In-App Support: https://${TASKNEST_DOMAIN}/support`,
          `📋 Post Tasks & Budget: https://${TASKNEST_DOMAIN}/post-task`,
          `💳 Deposit to Advertising Wallet: https://${TASKNEST_DOMAIN}/deposit`,
          ``,
          `You can also reply directly with your question and an agent will follow up.`,
          `— Team TaskNest`,
        ].join("\n");

        sendWhatsAppMessage(cleanedPhone, reply, user.country || "NG").catch(() => {});
      }
    }
  } catch (error: any) {
    console.error("[Whisper360 Webhook] Processing error:", error);
    if (!res.headersSent) {
      res.status(200).json({ success: true, note: "Handled with warning" });
    }
  }
});

/**
 * Diagnostic test endpoint
 */
router.post("/webhooks/whisper360/test", async (req: Request, res: Response) => {
  const { phone = "+2348012345678", message = "BALANCE" } = req.body || {};
  const cleanedPhone = formatWhatsAppPhone(phone);
  const last10 = cleanedPhone.slice(-10);

  const userRes = await pool.query(
    `SELECT id, first_name, email, phone, advertising_wallet, balance, country
      FROM users
      WHERE phone LIKE $1 OR phone = $2 LIMIT 1`,
    [`%${last10}`, cleanedPhone]
  );
  const user = userRes.rows[0];

  res.json({
    testSuccess: true,
    webhookEndpoint: TASKNEST_WEBHOOK_URL,
    domain: TASKNEST_DOMAIN,
    simulatedFrom: cleanedPhone,
    simulatedMessage: message,
    matchedUser: user
      ? {
          id: user.id,
          name: user.first_name,
          email: user.email,
          advertisingWallet: Number(user.advertising_wallet || 0),
          balance: Number(user.balance || 0),
        }
      : null,
    status: "Webhook handler operational",
  });
});


/**
 * Helper to log and credit survey completions in Firestore collection 'survey_logs' and PostgreSQL
 */
async function recordSurveyCompletion(params: {
  provider: string;
  userId: string | number;
  reward: number;
  transactionId?: string;
  payload: any;
  verified: boolean;
}): Promise<void> {
  const { provider, userId, reward, transactionId, payload, verified } = params;

  // 1. Credit PostgreSQL user balance & insert survey_logs
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS survey_logs (
        id SERIAL PRIMARY KEY,
        provider VARCHAR(64) NOT NULL,
        user_id VARCHAR(128) NOT NULL,
        reward NUMERIC(10, 4) NOT NULL DEFAULT 0,
        transaction_id VARCHAR(255),
        raw_payload JSONB,
        status VARCHAR(64) DEFAULT 'credited',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);

    if (reward > 0) {
      const numUserId = parseInt(String(userId), 10);
      if (!isNaN(numUserId) && numUserId > 0) {
        await pool.query(
          `UPDATE users SET balance = COALESCE(balance, 0) +  WHERE id = `,
          [reward, numUserId]
        );
      } else {
        await pool.query(
          `UPDATE users SET balance = COALESCE(balance, 0) +  WHERE email = `,
          [reward, String(userId)]
        );
      }
    }

    await pool.query(
      `INSERT INTO survey_logs (provider, user_id, reward, transaction_id, raw_payload, status)
       VALUES (, , , , , )`,
      [provider, String(userId), reward, transactionId || null, JSON.stringify(payload), "credited"]
    );
    console.log(`[Survey Webhook] Credited $${reward} from ${provider} to user ${userId}`);
  } catch (err: any) {
    console.error(`[Survey Webhook Error] Database credit failed:`, err?.message || err);
  }

  // 2. Save to Firestore collection 'survey_logs'
  try {
    const { Firestore } = await ((import("@google-cloud/firestore" as any) as any) as any);
    const firestore = new Firestore();
    await firestore.collection("survey_logs").add({
      provider,
      userId: String(userId),
      reward: Number(reward),
      transactionId: transactionId || null,
      verified,
      payload,
      createdAt: new Date().toISOString(),
    });
    console.log(`[Survey Webhook] Logged to Firestore collection 'survey_logs'`);
  } catch (fsErr: any) {
    console.log(`[Survey Webhook Firestore Notice]: ${fsErr?.message || "Firestore not configured"}`);
  }
}

/**
 * Prime Insights (TheoremReach) Webhook
 * Route: /api/webhooks/surveys/prime
 */
router.all(["/webhooks/surveys/prime", "/api/webhooks/surveys/prime"], async (req: Request, res: Response) => {
  try {
    const data = { ...req.query, ...req.body };
    console.log("=== [Prime Insights Survey Webhook Received] ===", JSON.stringify(data));

    const userId = data.user_id || data.userId || data.ext_user_id || "1";
    const reward = parseFloat(String(data.reward || data.amount || data.reward_amount || "0")) || 0;
    const txId = String(data.transaction_id || data.tx_id || `pi_${Date.now()}`);
    const sig = String(data.signature || data.hash || "");

    const primeSecret = process.env.PRIME_API_KEY || process.env.THEOREMREACH_API_KEY || "38a6ecff26e5a40b9db8d48ce4f5";
    let verified = true;
    if (sig && primeSecret) {
      const raw = `${userId}-${txId}-${primeSecret}`;
      const expected = crypto.createHash("md5").update(raw).digest("hex");
      verified = (sig.toLowerCase() === expected.toLowerCase());
    }

    await recordSurveyCompletion({
      provider: "Prime Insights",
      userId,
      reward,
      transactionId: txId,
      payload: data,
      verified,
    });

    return res.status(200).send("1");
  } catch (err: any) {
    console.error("[Prime Webhook Error]:", err);
    return res.status(200).json({ error: err?.message, handled: true });
  }
});

/**
 * Inbrain.ai Survey Webhook
 * Route: /api/webhooks/surveys/inbrain
 */
router.all(["/webhooks/surveys/inbrain", "/api/webhooks/surveys/inbrain"], async (req: Request, res: Response) => {
  try {
    const data = { ...req.query, ...req.body };
    console.log("=== [Inbrain Survey Webhook Received] ===", JSON.stringify(data));

    const userId = data.userId || data.user_id || "1";
    const reward = parseFloat(String(data.revenue || data.reward || data.amount || "0")) || 0;
    const txId = String(data.rewardId || data.transactionId || data.id || `inb_${Date.now()}`);
    const sig = (req.headers["x-signature"] as string) || String(data.sig || "");

    const inbrainSecret = process.env.INBRAIN_API_KEY || "inbrain_live_secret_key";
    let verified = true;
    if (sig && inbrainSecret) {
      const rawBody = (req as any).rawBody || JSON.stringify(req.body);
      const expected = crypto.createHmac("sha256", inbrainSecret).update(rawBody).digest("hex");
      verified = sig.toLowerCase().replace(/^sha256=/i, "") === expected.toLowerCase();
    }

    await recordSurveyCompletion({
      provider: "Inbrain",
      userId,
      reward,
      transactionId: txId,
      payload: data,
      verified,
    });

    return res.status(200).json({ status: "success", credited: true });
  } catch (err: any) {
    console.error("[Inbrain Webhook Error]:", err);
    return res.status(200).json({ status: "error", message: err?.message });
  }
});

/**
 * Pollfish Survey Webhook
 * Route: /api/webhooks/surveys/pollfish
 */
router.all(["/webhooks/surveys/pollfish", "/api/webhooks/surveys/pollfish"], async (req: Request, res: Response) => {
  try {
    const data = { ...req.query, ...req.body };
    console.log("=== [Pollfish Survey Webhook Received] ===", JSON.stringify(data));

    const userId = data.device_id || data.userId || data.user_id || "1";
    const reward = parseFloat(String(data.cpa || data.reward_value || data.reward || "0")) || 0;
    const txId = String(data.tx_id || data.request_uuid || `pf_${Date.now()}`);
    const sig = String(data.signature || "");

    const pollfishSecret = process.env.POLLFISH_API_KEY || "pollfish_live_partner_key";
    let verified = true;
    if (sig && pollfishSecret) {
      const raw = `${data.cpa || ""}${userId}${pollfishSecret}`;
      const expected = crypto.createHash("md5").update(raw).digest("hex");
      verified = sig.toLowerCase() === expected.toLowerCase();
    }

    await recordSurveyCompletion({
      provider: "Pollfish",
      userId,
      reward,
      transactionId: txId,
      payload: data,
      verified,
    });

    return res.status(200).send("OK");
  } catch (err: any) {
    console.error("[Pollfish Webhook Error]:", err);
    return res.status(200).send("OK");
  }
});

export default router;
