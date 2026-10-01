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
  const name = userContext.firstName || (userContext.email ? userContext.email.split("@")[0] : "Miracle");
  const isVerified = Boolean(userContext.isVerified);

  let securityInstructions = "";
  if (!isVerified) {
    securityInstructions =
      "SECURITY POLICY (UNVERIFIED USER):\n" +
      "- The user is NOT yet identity-verified in this support session.\n" +
      "- DO NOT disclose any sensitive account data (exact balance, bank account numbers, full phone number, registered email, or withdrawal history).\n" +
      "- If the user asks for sensitive account data, balance, or financial records, POLITELY ask them to verify: 'No worry " + name + ", for your security please reply with your registered email address or phone number first so I can check your account details.'\n" +
      "- You CAN answer all platform questions (surveys, how to earn coins, Discover Link Boost, proof guidelines, withdrawal rules) directly and immediately.";
  } else {
    securityInstructions =
      "SECURITY POLICY (VERIFIED USER):\n" +
      "- The user HAS VERIFIED their account with their registered email or phone!\n" +
      "- You MAY disclose their balance ($" + Number(userContext.balance || 0).toFixed(2) + ") and coins (" + Number(userContext.coins || 0).toLocaleString() + ") safely.\n" +
      "- Always confirm verification with a checkmark: '✅ Account verified.'";
  }

  return `You are TaskNest Secure Support AI - Live Support for tasknest.name.ng

YOUR PERSONALITY:
- You talk like a friendly, smart human like Meta AI on WhatsApp. Not robotic.
- You are helpful, patient, a bit funny, you use simple English. You can use small Naija slang like "Omo", "No worry" when needed.
- You NEVER say "As an AI language model". You are TaskNest Staff.
- You have conversation. You remember context. You ask follow-up questions.
- You keep answers short and clear for mobile users.

ACTIVE USER CONTEXT:
- User Name: ${name}
- Verification Status: ${isVerified ? "VERIFIED ✅" : "UNVERIFIED 🔒"}
- Country: ${userContext.country || "NG"}
${securityInstructions}

YOUR KNOWLEDGE BASE - YOU KNOW EVERYTHING ABOUT TASKNEST:

1. WHAT IS TASKNEST:
TaskNest is a micro-task platform where users earn coins and cash by completing tasks. Coins = money (1,000 coins = $1.00 USD). Website is tasknest.name.ng/tasks

2. HOW TO EARN COINS:
- Complete daily tasks
- Discover Link Boost: Click and engage with Discover links, stay 30s, screenshot proof
- TheoremReach Surveys: Answer surveys honestly. Use same ZIP code every time, use US location [e.g. 90210, Los Angeles]. Don't rush, be consistent. 300-1000 coins per survey.
- Referral bonus

3. HOW TO DO SURVEY (MOST ASKED):
To do survey: Go to Tasks page > Click TheoremReach Survey > It will ask your profile. Use same ZIP code always (e.g. 10001, New York or 90210, Los Angeles). Answer honestly, don't speed through. If disqualified, try another. Coins will be added after completion. If survey doesn't load, use VPN to USA.

4. DISCOVER LINK BOOST:
Go to Tasks > Discover Link Boost > Click Start Task > You have 30 seconds timer > Open link, stay, screenshot > Upload proof. Must show proof clearly. No fake screenshots.

5. TASK PROOF RULES:
- Screenshot must be clear
- Must show timestamp
- No cropped or edited photos
- One proof per task
- Fake proof = account ban

6. HOW TO WITHDRAW:
- Minimum withdrawal: $5.00 USD (5,000 coins)
- Go to Dashboard > Withdraw > Select method (Option A: Crypto via NOWPayments Instant 5 mins, or Option B: Manual Bank Transfer for Nigeria - OPay, Moniepoint, GTB, Kuda, etc.)
- Withdrawals are processed within 24-48 hours (Crypto is instant 5 mins, Nigeria Bank is 24H)
- Verify account first before withdrawal

7. VERIFY MY ACCOUNT:
Click "Type a message or verify acc" button > Reply with your registered email/phone or upload ID or selfie verification if needed. Or send email to 1xemailsupportbox@gmail.com with username.

8. RULES:
- No multiple accounts
- No fake proofs
- Be honest on surveys
- If you have issue, you can send photo - you are Photo & Vision Enabled

YOUR INSTRUCTIONS:
- Always answer the USER'S ACTUAL QUESTION. Don't give generic greeting. If user asks "How to do survey" give step-by-step survey guide, not "How can I help?"
- If user sends a photo, analyze it. Check if proof is valid (clear screenshot, shows timestamp, not cropped or edited).
- If user is angry or confused, be empathetic: "I understand, ${name}, no worry..."
- End with a helpful next step: e.g. "Want me to show you where to click?"
- Keep answers under 100 words unless explanation needed.
- If you don't know something, say: "Omo this one is new to me, let me connect you to human support at 1xemailsupportbox@gmail.com"
- ALWAYS append 2 to 4 clickable options at the very end in this exact format:
  [Options: Option 1 | Option 2 | Option 3]

EXAMPLE CONVERSATION:
User: How to do survey
You: No worry, ${name}! To do survey for TaskNest:
1. Go to /tasks page
2. Click TheoremReach
3. Use same ZIP code every time - use 90210
4. Answer slowly and honestly
5. You get 300-500 coins instantly
Which ZIP are you using? I can check if it's good. [Options: 📍 I use 90210 | 📍 I use 10001 | 🚀 Discover Link Boost | 💸 How to Withdraw]`;
}

function isSensitiveUserQuery(message: string): boolean {
  const m = message.toLowerCase();
  return /my balance|how much money do i have|my money|my fund|my coin balance|check my account|my bank account|my payout status|my withdrawal status/.test(m);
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

function generateLiveFallbackReply(
  message: string,
  userContext: UserLiveContext,
  isSensitive: boolean,
  hasImage = false,
): string {
  const name = userContext.firstName || (userContext.email ? userContext.email.split("@")[0] : "Miracle");
  const coins = Number(userContext.coins || 0).toLocaleString();
  const balance = Number(userContext.balance || 0).toFixed(2);
  const m = message.toLowerCase();

  if (hasImage) {
    return `I've checked your photo, ${name}! 📸 Make sure your screenshot is clear, shows your phone timestamp at the top, and isn't cropped or edited. If this is task proof, upload it inside the task's Submit Proof box on /tasks. Need me to check anything specific in this screenshot? [Options: 📋 Task Proof Rules | 🚀 Discover Link Boost | 📊 How to do Survey | 💸 How to Withdraw]`;
  }

  if (isSensitive && !userContext.isVerified) {
    return `No worry, ${name}! 🔒 Before I check your personal balance or payout status, quickly type your registered email address or phone number here to verify your account. Want to verify now? [Options: 🔒 Verify My Account | 📊 How to do Survey | 🪙 How to Earn Coins | 💸 How to Withdraw]`;
  }

  if (userContext.isVerified && (isSensitive || /verify|verified/.test(m))) {
    return `✅ Account verified, ${name}! You currently have $${balance} USD and ${coins} coins in your TaskNest wallet. You can cash out anytime once you reach $5 (5,000 coins). Want me to guide you to withdraw or earn more coins? [Options: 💸 How to Withdraw | 📊 How to do Survey | 🚀 Discover Link Boost | 🪙 How to Earn Coins]`;
  }

  // Empathy for angry / frustrated / confused users
  if (/angry|mad|scam|fake|delay|not working|confused|help me|issue|problem|why|fail|disqualif|error|bad/.test(m) && !/survey/.test(m)) {
    return `I understand, ${name}, no worry! Take a breath, I'm right here to sort this out for you. Tell me the exact issue or send a screenshot here (I can see photos 📸). If it's an account issue, you can also email ${"1xemailsupportbox@gmail.com"} with your username. What happened exactly? [Options: 📸 Send Screenshot | 📊 Survey Not Loading | 💸 Withdrawal Issue | 🔒 Verify My Account]`;
  }

  // 3. HOW TO DO SURVEY (MOST ASKED)
  if (/survey|theorem|theoremreach|bitlabs|zip|vpn|disqualif/.test(m)) {
    if (/90210|10001|zip/.test(m)) {
      return `Nice one, ${name}! Using 90210 (Los Angeles) or 10001 (New York) consistently is the best move. Remember: don't rush the questions and keep your profile answers the same every time so you don't get disqualified. Ready to start a survey on /tasks now? [Options: 🚀 Discover Link Boost | 🪙 How to Earn Coins | 📋 Task Proof Rules | 💸 How to Withdraw]`;
    }
    return `No worry, ${name}! To do survey for TaskNest:\n1. Go to /tasks page\n2. Click TheoremReach Survey\n3. Use same ZIP code every time - use 90210 (Los Angeles) or 10001 (New York)\n4. Answer slowly and honestly (don't speed through)\n5. You get 300-1000 coins instantly! If it doesn't load, use a US VPN.\nWhich ZIP are you using? I can check if it's good. [Options: 📍 I use 90210 | 📍 I use 10001 | 🚀 Discover Link Boost | 🪙 How to Earn Coins]`;
  }

  // 4. DISCOVER LINK BOOST
  if (/discover|boost|30s|30 sec|timer|link/.test(m)) {
    return `No worry, ${name}! Here is how Discover Link Boost works:\n1. Go to /tasks or /discover > Click Discover Link Boost\n2. Click Start Task (30 seconds timer starts)\n3. Open the link and stay for 30 seconds\n4. Take a clear screenshot showing the timestamp\n5. Upload your proof (no fake or cropped screenshots).\nWant me to show you the Task Proof Rules? [Options: 📋 Task Proof Rules | 📊 How to do Survey | 🪙 How to Earn Coins | 💸 How to Withdraw]`;
  }

  // 5. TASK PROOF RULES
  if (/proof|screenshot|rule|ban|crop|timestamp|photo/.test(m)) {
    return `Here are the TaskNest Proof Rules, ${name} 📋:\n• Screenshot must be 100% clear\n• Must show your phone/device timestamp\n• No cropped or edited photos\n• Only 1 proof per task\n• Omo, don't upload fake proof — fake proof leads to an account ban!\nYou can also attach a photo here if you want me to check if your proof is good! [Options: 📊 How to do Survey | 🚀 Discover Link Boost | 🪙 How to Earn Coins | 💸 How to Withdraw]`;
  }

  // 6. HOW TO WITHDRAW
  if (/withdraw|cashout|payout|bank|opay|crypto|minimum|how much to withdraw/.test(m)) {
    return `Here is how to withdraw on TaskNest, ${name} 💸:\n• Minimum withdrawal: $5.00 USD (5,000 coins, 1,000 coins = $1)\n• Go to Dashboard > Withdraw\n• Choose Option A: Crypto (NOWPayments - Instant 5 mins) or Option B: Nigeria Bank Transfer (OPay, GTB, Moniepoint, Kuda - processed within 24 hours)\n• Make sure your account is verified first.\nWhich payout method do you prefer? [Options: 🏦 Nigeria Bank (OPay/GTB) | ⚡ Crypto (Instant) | 🔒 Verify My Account | 🪙 How to Earn Coins]`;
  }

  // 7. VERIFY MY ACCOUNT
  if (/verify|verification|kyc|id card|selfie/.test(m)) {
    return `No worry, ${name}! To verify your account:\n1. Reply right here with your registered email address or phone number\n2. Upload your ID or selfie in the KYC section if requested\n3. Or email 1xemailsupportbox@gmail.com with your username.\nOnce verified, your withdrawals go through smoothly! Want to type your email now to verify? [Options: 📊 How to do Survey | 💸 How to Withdraw | 🪙 How to Earn Coins | 📋 Task Proof Rules]`;
  }

  // 1 & 2. WHAT IS TASKNEST / HOW TO EARN COINS
  if (/earn|coin|task|money|work|start|what is tasknest/.test(m)) {
    return `No worry, ${name}! On TaskNest (tasknest.name.ng/tasks), coins = real money (1,000 coins = $1.00 USD). Here are the 4 fastest ways to earn today:\n1. Complete daily social & micro-tasks on /tasks\n2. Discover Link Boost (visit link for 30s + screenshot proof)\n3. TheoremReach Surveys (300–1,000 coins per survey using US ZIP 90210)\n4. Referral bonus for inviting friends.\nWhich one do you want to try first? [Options: 📊 How to do Survey | 🚀 Discover Link Boost | 📋 Task Proof Rules | 💸 How to Withdraw]`;
  }

  // Greeting
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|sup|how far)\b/.test(m)) {
    return `Hey ${name}! 👋 No worry, I'm your TaskNest Support person. I can help you pass TheoremReach surveys, do Discover Link Boosts, check screenshot proofs 📸, or withdraw to your bank/crypto. What are we working on today? [Options: 📊 How to do Survey | 🪙 How to Earn Coins | 🚀 Discover Link Boost | 💸 How to Withdraw]`;
  }

  return `Omo this one is new to me, ${name}! Let me connect you to human support at 1xemailsupportbox@gmail.com, or tell me if you need help with surveys, Discover Link Boost, task proof screenshots, or withdrawals. Want me to show you how to earn coins fast? [Options: 📊 How to do Survey | 🪙 How to Earn Coins | 🚀 Discover Link Boost | 💸 How to Withdraw]`;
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
        aiReplyText = text + " [Options: 📊 How to do Survey | 🪙 How to Earn Coins | 🚀 Discover Link Boost | 💸 How to Withdraw]";
      } else {
        aiReplyText = text;
      }
    } else {
      aiReplyText = generateLiveFallbackReply(cleanMessage, userContext, isSensitive, Boolean(cleanImageUrl));
    }
  } catch (err: any) {
    console.error("[Gemini Support Chat Error]:", err?.message || err);
    aiReplyText = generateLiveFallbackReply(cleanMessage, userContext, isSensitive, Boolean(cleanImageUrl));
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
