import crypto from "crypto";
import { Router } from "express";
import { pool } from "@workspace/db";

const router = Router();

const DEFAULT_WORKSPACE_ID =
  process.env.CHATTERCOM_WORKSPACE_ID ||
  process.env.VITE_CHATTERCOM_WORKSPACE_ID ||
  "ws_XdQreM4ln3WToSEWX60GmQNR";

// Ensure chattercom_events table exists safely at startup
pool
  .query(
    `CREATE TABLE IF NOT EXISTS chattercom_events (
      id SERIAL PRIMARY KEY,
      event TEXT NOT NULL,
      workspace_id TEXT,
      conversation_id TEXT,
      visitor_email TEXT,
      payload JSONB,
      created_at TIMESTAMP DEFAULT NOW()
    )`,
  )
  .catch((err) => {
    console.error("[ChatterCom] Failed to ensure chattercom_events table:", err);
  });

function verifyChattercomSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
): boolean {
  if (!secret) return true;
  if (!signatureHeader) return false;

  const providedHex = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  if (!providedHex || !/^[a-f0-9]+$/i.test(providedHex)) return false;

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex")
    .toLowerCase();

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const providedBuf = Buffer.from(providedHex, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function extractVisitorEmail(data: any): string | null {
  const candidates = [
    data?.visitorEmail,
    data?.visitor?.email,
    data?.customer?.email,
    data?.customerEmail,
    data?.email,
    data?.metadata?.email,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.includes("@")) {
      return c.trim().toLowerCase();
    }
  }
  return null;
}

function extractUserId(data: any): number | null {
  const candidates = [
    data?.userId,
    data?.metadata?.userId,
    data?.visitor?.externalId,
    data?.visitor?.userId,
    data?.externalId,
  ];
  for (const c of candidates) {
    const parsed = Number(c);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

function extractMessageText(data: any): string {
  const candidates = [
    data?.message?.text,
    data?.message?.content,
    data?.message?.body,
    typeof data?.message === "string" ? data.message : null,
    data?.text,
    data?.content,
    data?.body,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) {
      return c.trim();
    }
  }
  return "";
}

async function handleChattercomWebhook(req: any, res: any) {
  try {
    const secret = (process.env.CHATTERCOM_WEBHOOK_SECRET || "").trim();
    const signatureHeader = String(req.headers["x-chattercom-signature"] || "").trim();
    const eventHeader = String(req.headers["x-chattercom-event"] || "").trim();

    const rawBody =
      typeof req.rawBody === "string"
        ? req.rawBody
        : JSON.stringify(req.body ?? {});

    if (secret && !verifyChattercomSignature(rawBody, signatureHeader, secret)) {
      res.status(401).json({ error: "Invalid ChatterCom webhook signature" });
      return;
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const event = String(body.event || eventHeader || "ping").trim();
    const workspaceId = String(body.workspaceId || DEFAULT_WORKSPACE_ID).trim();
    const data = body.data && typeof body.data === "object" ? body.data : {};
    const conversationId = data.conversationId ? String(data.conversationId) : null;
    const visitorEmail = extractVisitorEmail(data);

    // Log webhook event
    await pool.query(
      `INSERT INTO chattercom_events (event, workspace_id, conversation_id, visitor_email, payload)
       VALUES ($1, $2, $3, $4, $5)`,
      [event, workspaceId, conversationId, visitorEmail, JSON.stringify(body)],
    );

    // Sync incoming visitor & agent messages / conversation updates to the user's in-app Inbox & Support messages
    if (
      event === "message.visitor" ||
      event === "message.agent" ||
      event === "conversation.closed"
    ) {
      let targetUserId = extractUserId(data);
      if (!targetUserId && visitorEmail) {
        const userRow = await pool.query(
          `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
          [visitorEmail],
        );
        if (userRow.rows.length > 0) {
          targetUserId = Number(userRow.rows[0].id);
        }
      }

      if (targetUserId) {
        const msgText = extractMessageText(data);
        if (event === "message.visitor" && msgText) {
          await pool.query(
            `INSERT INTO support_messages (user_id, message, sender, is_read)
             VALUES ($1, $2, 'user', true)`,
            [targetUserId, msgText],
          );
        } else if (event === "message.agent" && msgText) {
          const agentName =
            data?.agent?.name ||
            data?.agentName ||
            data?.senderName ||
            "TaskNest Support";

          await pool.query(
            `INSERT INTO support_messages (user_id, message, sender, is_read)
             VALUES ($1, $2, 'admin', false)`,
            [targetUserId, msgText],
          );

          await pool.query(
            `INSERT INTO user_inbox (user_id, title, message, type)
             VALUES ($1, $2, $3, 'support')`,
            [
              targetUserId,
              `${agentName} replied in Support`,
              msgText.length > 240 ? `${msgText.slice(0, 237)}...` : msgText,
            ],
          );
        } else if (event === "conversation.closed") {
          await pool.query(
            `INSERT INTO user_inbox (user_id, title, message, type)
             VALUES ($1, $2, $3, 'support')`,
            [
              targetUserId,
              "Support Conversation Closed",
              "Your support conversation has been marked as resolved. Open the Support Center tab anytime to start a new chat.",
            ],
          );
        }
      }
    }

    res.status(200).json({
      received: true,
      event,
      workspaceId,
    });
  } catch (err: any) {
    console.error("[ChatterCom Webhook Error]:", err?.message || err);
    res.status(500).json({ error: "Failed to process ChatterCom webhook" });
  }
}

router.post("/chattercom/webhook", handleChattercomWebhook);
router.post("/webhooks/chattercom", handleChattercomWebhook);
router.post("/chattercom", handleChattercomWebhook);

// Public config endpoint for the Support Center tab
router.get("/chattercom/config", (_req, res) => {
  res.json({
    workspaceId: DEFAULT_WORKSPACE_ID,
    embedUrl: `https://chattercomltd.vercel.app/?embed=1&workspaceId=${encodeURIComponent(DEFAULT_WORKSPACE_ID)}&open=1`,
    scriptUrl: `https://chattercomltd.vercel.app/widget.js?workspaceId=${encodeURIComponent(DEFAULT_WORKSPACE_ID)}`,
    webhookConfigured: Boolean((process.env.CHATTERCOM_WEBHOOK_SECRET || "").trim()),
  });
});

export default router;
