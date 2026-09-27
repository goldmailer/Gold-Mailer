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
    const { Firestore } = await import("@google-cloud/firestore");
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

export default router;
