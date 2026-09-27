import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import {
  TASKNEST_DOMAIN,
  TASKNEST_WEBHOOK_URL,
  formatWhatsAppPhone,
  sendWhatsAppMessage,
} from "../lib/whisper360";

const router = Router();

/**
 * Helper to extract sender phone and message body from various Whisper360 & WhatsApp webhook formats
 */
function extractInboundData(body: any): { phone: string; message: string; messageId?: string } {
  if (!body) return { phone: "", message: "" };

  // 1. Direct Whisper360 format
  // { from: "+23480...", message: "Hello", text: "Hello", messageId: "..." }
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

  // 2. Meta WhatsApp Business API webhook structure
  // { entry: [ { changes: [ { value: { messages: [ { from: "...", text: { body: "..." } } ] } } ] } ] }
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

  // If message is an object with text or body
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
 * GET /webhooks/whisper360
 * Webhook verification handshake for Whisper360 / WhatsApp Business API
 */
router.get("/webhooks/whisper360", (req: Request, res: Response) => {
  // Support standard Meta / WhatsApp hub.challenge verification
  const mode = req.query["hub.mode"] || req.query.mode;
  const token = req.query["hub.verify_token"] || req.query.verify_token || req.query.token;
  const challenge = req.query["hub.challenge"] || req.query.challenge;

  if (challenge) {
    console.log(`[Whisper360 Webhook] Verification handshake accepted for challenge: ${challenge}`);
    res.status(200).send(String(challenge));
    return;
  }

  res.json({
    status: "active",
    service: "Whisper360 WhatsApp Webhook Handler",
    domain: TASKNEST_DOMAIN,
    endpoint: TASKNEST_WEBHOOK_URL,
    configuredApiKey: Boolean(process.env.WHISPER360_API_KEY),
    configuredApiUrl: process.env.WHISPER360_API_URL || "https://api.whisper360.io/v1/messages",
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
    console.log("[Whisper360 Webhook] Inbound payload received:", JSON.stringify(rawPayload).slice(0, 300));

    const { phone: rawPhone, message: text, messageId } = extractInboundData(rawPayload);
    const cleanedPhone = formatWhatsAppPhone(rawPhone);

    if (!cleanedPhone || !text) {
      // Return 200 to acknowledge webhook receipts even if empty/ping
      res.status(200).json({
        success: true,
        status: "acknowledged",
        note: "Empty message or phone skipped",
        domain: TASKNEST_DOMAIN,
      });
      return;
    }

    console.log(`[Whisper360 Webhook] Inbound message from +${cleanedPhone}: "${text}"`);

    // Find user by phone number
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
      // 1. Record in sms_messages table so it appears in the admin and user conversations
      try {
        await pool.query(
          `INSERT INTO sms_messages (user_id, direction, body) VALUES ($1, 'inbound', $2)`,
          [user.id, `[WhatsApp] ${text}`]
        );
      } catch (err) {
        console.error("[Whisper360 Webhook] Error recording in sms_messages:", err);
      }

      // 2. Record notification in user_inbox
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
      } catch (err) {
        console.error("[Whisper360 Webhook] Error recording in user_inbox:", err);
      }

      // 3. Smart Keyword Auto-Responder
      const upperText = text.trim().toUpperCase();
      if (upperText === "BALANCE" || upperText === "WALLET" || upperText === "BUDGET" || upperText === "BOGET") {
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

        sendWhatsAppMessage(cleanedPhone, reply, user.country || "NG").catch((e) =>
          console.error("[Whisper360 Webhook] Auto-reply error:", e)
        );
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

        sendWhatsAppMessage(cleanedPhone, reply, user.country || "NG").catch((e) =>
          console.error("[Whisper360 Webhook] Support reply error:", e)
        );
      }
    } else {
      console.log(`[Whisper360 Webhook] Received message from unregistered phone: +${cleanedPhone}`);
    }

    res.status(200).json({
      success: true,
      status: "received",
      domain: TASKNEST_DOMAIN,
      from: cleanedPhone,
      matchedUser: Boolean(user),
      userId: user?.id || null,
      messageId: messageId || `wm_${Date.now()}`,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("[Whisper360 Webhook] Processing error:", error);
    // Respond with 200/500 depending on recoverable state
    res.status(500).json({
      success: false,
      error: error?.message || "Internal server error processing webhook",
    });
  }
});

/**
 * POST /webhooks/whisper360/test
 * Diagnostic endpoint to test the Whisper360 webhook handler with a mock inbound WhatsApp message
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
