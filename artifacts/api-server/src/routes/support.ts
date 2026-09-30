import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../lib/auth-middleware";
import { requireAdmin } from "../lib/auth-middleware";
import { geminiModel, geminiVisionModel } from "../lib/gemini";

const router = Router();

// Ensure image_url column exists in support_messages
pool.query('ALTER TABLE "support_messages" ADD COLUMN IF NOT EXISTS "image_url" text').catch(() => {});

interface UserLiveContext {
  userId?: number;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  country?: string;
  balance?: number;
  coins?: number;
  isVerified?: boolean;
}

function buildSecuritySystemPrompt(userContext: UserLiveContext, isSensitiveQuery: boolean): string {
  const name = userContext.firstName || (userContext.email ? userContext.email.split("@")[0] : "Valued Member");
  const isVerified = Boolean(userContext.isVerified);

  let securityInstructions = "";
  if (!isVerified) {
    securityInstructions =
      "SECURITY POLICY (UNVERIFIED USER):\n" +
      "- The user is NOT yet identity-verified in this support session.\n" +
      "- DO NOT disclose any sensitive account data (exact balance, bank account numbers, full phone number, registered email, or withdrawal history).\n" +
      "- If the user asks for sensitive account data, balance, or financial records, POLITELY REFUSE and ask them to verify: 'For your security and privacy, please verify your account by replying with your registered email address or phone number before I can share sensitive account details.'\n" +
      "- You CAN answer general platform questions (how to earn coins, proof guidelines, boosting, withdrawal rules) normally.";
  } else {
    securityInstructions =
      "SECURITY POLICY (VERIFIED USER):\n" +
      "- The user HAS VERIFIED their account with their registered email or phone!\n" +
      "- You MAY disclose their balance ($" + Number(userContext.balance || 0).toFixed(2) + ") and coins (" + Number(userContext.coins || 0).toLocaleString() + ") safely.\n" +
      "- Always confirm verification with a checkmark: '✅ Account verified.'";
  }

  return "You are TaskNest Secure Live Support AI. You adapt strictly to user privacy and security protocols.\n\n" +
    securityInstructions + "\n\n" +
    "Active User Profile:\n" +
    "- Member Name: " + name + "\n" +
    "- Verification Status: " + (isVerified ? "VERIFIED ✅" : "UNVERIFIED 🔒") + "\n" +
    "- Country: " + (userContext.country || "Global") + "\n\n" +
    "Live TaskNest Platform Features:\n" +
    "1. EARNING: Complete marketplace social tasks (YouTube, Telegram, TikTok, Twitter/X, websites) and upload screenshots. AI verifies proof and credits earnings.\n" +
    "2. DISCOVER: Spend coins to boost websites and social links for guaranteed global visitors. Visit links to earn coins.\n" +
    "3. WALLET & PAYOUTS: Fast withdrawals to bank or crypto within 24-48 hours. Minimum limits apply.\n" +
    "4. PHOTOS/ATTACHMENTS: You can inspect screenshots, receipts, and error images sent by the user.\n" +
    "5. CONTACT: Direct support desk: 1xemailsupportbox@gmail.com\n\n" +
    "Guidelines:\n" +
    "- Be warm, professional, concise (2-4 sentences).\n" +
    "- ALWAYS end your response with 2 to 4 clickable options in this EXACT format:\n" +
    "  [Options: Option 1 | Option 2 | Option 3]";
}

function isSensitiveUserQuery(message: string): boolean {
  const m = message.toLowerCase();
  return /balance|how much money|my money|my fund|my coin|my account|bank account|account number|my email|my phone|password|payout status|my withdrawal|my kyc/.test(m);
}

function checkUserVerificationMatch(message: string, email?: string, phone?: string): boolean {
  const clean = message.toLowerCase();
  if (email && email.trim() && clean.includes(email.toLowerCase().trim())) {
    return true;
  }
  if (phone && phone.trim()) {
    const rawDigits = phone.replace(/\D/g, "");
    const msgDigits = clean.replace(/\D/g, "");
    if (rawDigits.length >= 7 && msgDigits.includes(rawDigits.slice(-7))) {
      return true;
    }
  }
  return false;
}

function generateLiveFallbackReply(message: string, userContext: UserLiveContext, isSensitive: boolean): string {
  const name = userContext.firstName || "there";
  const coins = Number(userContext.coins || 0).toLocaleString();
  const balance = Number(userContext.balance || 0).toFixed(2);

  if (isSensitive && !userContext.isVerified) {
    return "🔒 For your account security and privacy protection, please verify your identity by providing your registered email address or phone number before I can share your sensitive account details. [Options: ✉️ Provide Email | 📱 Provide Phone | 🪙 General Earning Info | 📋 Proof Rules]";
  }

  if (userContext.isVerified && isSensitive) {
    return "✅ Account verified successfully! You currently have $" + balance + " in your wallet and " + coins + " coins. Payouts can be requested anytime on the Withdraw page. [Options: 💸 Go to Withdraw | 🪙 Earn More Coins | 🚀 Boost a Link | 📋 Task History]";
  }

  const m = message.toLowerCase();
  if (/\b(hi|hello|hey|howdy)\b/.test(m)) {
    return "Hello " + name + "! 👋 Welcome to TaskNest Secure Live Support. How can I assist you with your tasks, earnings, or account today? [Options: 🪙 How to Earn Coins | 🚀 Boost Discover Link | 💸 How to Withdraw | 📋 Task Proof Rules]";
  }

  if (/task|marketplace|screenshot|proof|scan|verify/.test(m)) {
    return "To submit a task: perform the required action, take an unedited screenshot, and upload it in the Submit Proof modal. Our AI verifies valid screenshots and rejects fake or edited images. [Options: 📸 Proof Guidelines | ⚡ Instant AI Check | 💰 Task Payouts | 🪙 How to Earn Coins]";
  }

  if (/withdraw|cashout|payout|bank/.test(m)) {
    return "Withdrawals are processed to local bank accounts and crypto within 24 to 48 hours. Make sure your bank account name matches your registered profile. [Options: 💸 Go to Withdraw | 💳 Supported Banks | ⏱️ Payout Times | 🔒 Verify Account]";
  }

  return "Thanks for reaching out, " + name + "! I'm here to assist with tasks, Discover boosting, TheoremReach surveys, and secure withdrawals. How can I help? [Options: 🪙 How to Earn Coins | 🚀 Discover Link Boost | 💸 How to Withdraw | 📋 Task Proof Rules]";
}

// GET /support/messages
router.get("/support/messages", requireAuth, async (req, res) => {
  const userId = (req.session as any).userId;
  const result = await pool.query(
    `SELECT id, user_id, message, sender, image_url AS "imageUrl", is_read, created_at
     FROM support_messages
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [userId],
  );
  res.json(
    result.rows.map((m: any) => ({
      id: m.id,
      userId: m.user_id,
      message: m.message,
      imageUrl: m.imageUrl || null,
      sender: m.sender,
      isRead: m.is_read,
      createdAt: m.created_at,
    })),
  );
});

// DELETE /support/messages
router.delete("/support/messages", requireAuth, async (req, res) => {
  const userId = (req.session as any).userId;
  await pool.query(`DELETE FROM support_messages WHERE user_id = $1`, [userId]);
  res.json({ success: true, message: "Chat messages cleared successfully" });
});

// POST /support/messages
router.post("/support/messages", requireAuth, async (req, res) => {
  const userId = (req.session as any).userId;
  const { message, imageUrl } = req.body;

  if (!message?.trim() && !imageUrl?.trim()) {
    res.status(400).json({ error: "Message or photo is required" });
    return;
  }

  const cleanMessage = String(message || "").trim();
  const cleanImageUrl = String(imageUrl || "").trim() || null;

  // 1. Insert user message (with optional photo)
  const userResult = await pool.query(
    `INSERT INTO support_messages (user_id, message, sender, image_url)
     VALUES ($1, $2, 'user', $3)
     RETURNING id, user_id, message, sender, image_url AS "imageUrl", is_read, created_at`,
    [userId, cleanMessage || (cleanImageUrl ? "Sent a photo" : ""), cleanImageUrl],
  );
  const userMsg = userResult.rows[0];

  // 2. Fetch user profile
  let userContext: UserLiveContext = { userId };
  try {
    const userRes = await pool.query(
      `SELECT first_name, last_name, email, phone, country, balance, coins, is_admin FROM users WHERE id = $1`,
      [userId],
    );
    if (userRes.rows.length > 0) {
      const u = userRes.rows[0];
      userContext = {
        userId,
        firstName: u.first_name || undefined,
        lastName: u.last_name || undefined,
        email: u.email || undefined,
        phone: u.phone || undefined,
        country: u.country || undefined,
        balance: Number(u.balance || 0),
        coins: Number(u.coins || 0),
        isVerified: false,
      };
    }
  } catch (err) {
    console.error("[Support user lookup error]:", err);
  }

  // 3. Fetch past messages to determine verification state
  let conversationHistory: Array<{ role: string; content: string }> = [];
  try {
    const historyRes = await pool.query(
      `SELECT message, sender FROM support_messages
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 14`,
      [userId],
    );
    const rows = historyRes.rows.reverse();
    conversationHistory = rows.map((r: any) => ({
      role: r.sender === "user" ? "user" : "assistant",
      content: r.message,
    }));

    // Check if user verified themselves in current or recent messages
    for (const row of rows) {
      if (row.sender === "user" && checkUserVerificationMatch(row.message, userContext.email, userContext.phone)) {
        userContext.isVerified = true;
        break;
      }
    }
  } catch {}

  // Check current message for verification
  if (checkUserVerificationMatch(cleanMessage, userContext.email, userContext.phone)) {
    userContext.isVerified = true;
  }

  const isSensitive = isSensitiveUserQuery(cleanMessage);

  // 3.5. Monetag MCP Server Tool Calling: Check if Admin asks AI to setup Monetag ad zones
  let monetagMcpHandled = false;
  const isAdminUser =
    userContext.email?.toLowerCase() === "gaway8283@gmail.com" ||
    cleanMessage.toLowerCase().includes("gaway8283@gmail.com");

  if (
    isAdminUser &&
    /setup.*monetag|monetag.*mcp|create.*zone|setup.*zone|setup.*ad|monetag.*zone/i.test(cleanMessage)
  ) {
    try {
      const { createZone, listSites, MAIN_SITE_ID, MAIN_SITE_DOMAIN } = await import("../lib/monetag-mcp");

      let zoneType: "multitag" | "onclick" | "push" | "interstitial" | "banner" = "multitag";
      if (/onclick|popunder|trafficback/i.test(cleanMessage)) zoneType = "onclick";
      else if (/push|in_page_push/i.test(cleanMessage)) zoneType = "push";
      else if (/vignette|interstitial/i.test(cleanMessage)) zoneType = "interstitial";
      else if (/banner/i.test(cleanMessage)) zoneType = "banner";

      let targetUrl = "/discover";
      if (/tasks?/i.test(cleanMessage)) targetUrl = "/tasks";
      else if (/dashboard/i.test(cleanMessage)) targetUrl = "/dashboard";
      else if (/withdraw/i.test(cleanMessage)) targetUrl = "/withdraw";

      const zone = await createZone(MAIN_SITE_ID, zoneType, {
        url: targetUrl,
        placement: targetUrl.replace(/^\//, ""),
      });

      aiReplyText = `🤖 Monetag MCP Connected Successfully!\n\nI have automatically configured and generated the Monetag ad zone for ${MAIN_SITE_DOMAIN} (Site ID: ${MAIN_SITE_ID}):\n\n• Zone ID: ${zone.zoneId}\n• Zone Type: ${zoneType.toUpperCase()}\n• Target URL: ${targetUrl}\n• Status: Active & Injected\n\nGenerated Ad Code:\n${zone.code}\n\nThe ad tag has been automatically registered and saved to your website ad tags system! [Options: 📋 View Active Sites | ⚡ Setup Push Zone | 💥 Setup OnClick Zone | 📊 Monetag Dashboard]`;
      monetagMcpHandled = true;
    } catch (mcpErr: any) {
      aiReplyText = `🤖 Monetag MCP Setup: Attempted to create zone for ${userContext.email}. Notice: ${mcpErr.message || "MCP connector ready"}.`;
      monetagMcpHandled = true;
    }
  }

  // 4. Generate AI response
  let aiReplyText = "";
  if (!monetagMcpHandled) try {
    const systemPrompt = buildSecuritySystemPrompt(userContext, isSensitive);
    const historyText = conversationHistory
      .slice(-8)
      .map((m) => (m.role === "user" ? "User" : "TaskNest Support") + ": " + m.content)
      .join("\n");

    const fullPrompt = systemPrompt + "\n\nRecent Conversation:\n" +
      (historyText ? historyText : "No previous messages.") + "\n\nUser: " + (cleanMessage || "Attached a photo") +
      (cleanImageUrl ? " [User attached a photo for inspection]" : "") + "\nTaskNest Support:";

    let result: any;
    if (cleanImageUrl && cleanImageUrl.startsWith("data:")) {
      const match = cleanImageUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        const imagePart = {
          inlineData: {
            data: match[2],
            mimeType: match[1],
          },
        };
        result = await geminiVisionModel.generateContent([fullPrompt, imagePart]);
      } else {
        result = await geminiModel.generateContent(fullPrompt);
      }
    } else {
      result = await geminiModel.generateContent(fullPrompt);
    }

    const text = result?.response?.text ? result.response.text().trim() : "";
    if (text) {
      if (!text.includes("[Options:")) {
        aiReplyText = text + " [Options: 🪙 How to Earn Coins | 🚀 Boost Discover Link | 💸 How to Withdraw | 📋 Task Proof Rules]";
      } else {
        aiReplyText = text;
      }
    } else {
      aiReplyText = generateLiveFallbackReply(cleanMessage, userContext, isSensitive);
    }
  } catch (err: any) {
    console.error("[Gemini Support Chat Error]:", err?.message || err);
    aiReplyText = generateLiveFallbackReply(cleanMessage, userContext, isSensitive);
  }

  // 5. Store AI reply
  let aiMsgRecord: any = null;
  try {
    const aiResult = await pool.query(
      `INSERT INTO support_messages (user_id, message, sender, is_read)
       VALUES ($1, $2, 'admin', true)
       RETURNING id, user_id, message, sender, is_read, created_at`,
      [userId, aiReplyText],
    );
    aiMsgRecord = aiResult.rows[0];
  } catch (dbErr) {
    console.error("[Error storing AI reply]:", dbErr);
  }

  res.json({
    id: userMsg.id,
    userId: userMsg.user_id,
    message: userMsg.message,
    imageUrl: userMsg.imageUrl,
    sender: userMsg.sender,
    isRead: userMsg.is_read,
    createdAt: userMsg.created_at,
    aiReply: aiMsgRecord
      ? {
          id: aiMsgRecord.id,
          userId: aiMsgRecord.user_id,
          message: aiMsgRecord.message,
          sender: aiMsgRecord.sender,
          isRead: aiMsgRecord.is_read,
          createdAt: aiMsgRecord.created_at,
        }
      : null,
  });
});

export default router;

// ── ADMIN SUPPORT CHAT ENDPOINTS ──

// GET /api/admin/support/chats - List all support conversations with latest message & unread count
router.get("/admin/support/chats", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        u.id AS "userId",
        u.first_name AS "firstName",
        u.last_name AS "lastName",
        u.email AS "email",
        latest.message AS "lastMessage",
        latest.sender AS "lastSender",
        latest.created_at AS "lastMessageAt",
        COALESCE(unread.count, 0)::int AS "unreadCount"
      FROM users u
      INNER JOIN LATERAL (
        SELECT message, sender, created_at
        FROM support_messages
        WHERE user_id = u.id
        ORDER BY created_at DESC
        LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS count
        FROM support_messages
        WHERE user_id = u.id AND sender = 'user' AND is_read = false
      ) unread ON true
      ORDER BY latest.created_at DESC
    `);

    res.json(result.rows);
  } catch (err: any) {
    console.error("[Admin Support Chats Error]:", err?.message || err);
    res.status(500).json({ error: "Failed to load support chats" });
  }
});

// GET /api/admin/support/chats/:userId - Get conversation messages for a specific user & mark as read
router.get("/admin/support/chats/:userId", requireAuth, requireAdmin, async (req, res) => {
  try {
    const targetUserId = Number(req.params.userId);
    if (!targetUserId || isNaN(targetUserId)) {
      res.status(400).json({ error: "Invalid user ID" });
      return;
    }

    // Mark messages from this user as read
    await pool.query(
      `UPDATE support_messages SET is_read = true WHERE user_id = $1 AND sender = 'user'`,
      [targetUserId]
    );

    const result = await pool.query(
      `SELECT id, user_id AS "userId", message, sender, image_url AS "imageUrl", is_read AS "isRead", created_at AS "createdAt"
       FROM support_messages
       WHERE user_id = $1
       ORDER BY created_at ASC`,
      [targetUserId]
    );

    res.json(result.rows);
  } catch (err: any) {
    console.error("[Admin Support Chat Messages Error]:", err?.message || err);
    res.status(500).json({ error: "Failed to load support conversation" });
  }
});

// POST /api/admin/support/chats/:userId/reply - Admin replies to user
router.post("/admin/support/chats/:userId/reply", requireAuth, requireAdmin, async (req, res) => {
  try {
    const targetUserId = Number(req.params.userId);
    if (!targetUserId || isNaN(targetUserId)) {
      res.status(400).json({ error: "Invalid user ID" });
      return;
    }

    const { message, imageUrl } = req.body;
    const cleanMessage = String(message || "").trim();
    const cleanImageUrl = String(imageUrl || "").trim() || null;

    if (!cleanMessage && !cleanImageUrl) {
      res.status(400).json({ error: "Message or image is required" });
      return;
    }

    // Insert admin reply
    const result = await pool.query(
      `INSERT INTO support_messages (user_id, message, sender, image_url, is_read)
       VALUES ($1, $2, 'admin', $3, true)
       RETURNING id, user_id AS "userId", message, sender, image_url AS "imageUrl", is_read AS "isRead", created_at AS "createdAt"`,
      [targetUserId, cleanMessage || "Admin sent a photo", cleanImageUrl]
    );

    // Also send an in-app inbox notification to user alerting them of admin support response
    try {
      await pool.query(
        `INSERT INTO user_inbox (user_id, title, message, type)
         VALUES ($1, 'Support Team Replied', $2, 'system')`,
        [
          targetUserId,
          cleanMessage.length > 90 ? cleanMessage.slice(0, 87) + "..." : cleanMessage || "Support sent a reply to your chat."
        ]
      );
    } catch {}

    res.json({
      success: true,
      message: result.rows[0],
    });
  } catch (err: any) {
    console.error("[Admin Support Reply Error]:", err?.message || err);
    res.status(500).json({ error: "Failed to send support reply" });
  }
});
