import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../lib/auth-middleware";
import { requireAdmin } from "../lib/auth-middleware";
import { geminiModel } from "../lib/gemini";

const router = Router();

interface UserLiveContext {
  firstName?: string;
  lastName?: string;
  email?: string;
  country?: string;
  balance?: number;
  coins?: number;
}

function buildSystemPrompt(userContext: UserLiveContext): string {
  const name = userContext.firstName || (userContext.email ? userContext.email.split("@")[0] : "Valued Member");
  const balance = Number(userContext.balance || 0).toFixed(2);
  const coins = Number(userContext.coins || 0).toLocaleString();
  const country = userContext.country || "Global";

  return "You are TaskNest Live Support AI. You are knowledgeable, friendly, and provide real-time assistance.\n\n" +
    "Active User Information:\n" +
    "- Member Name: " + name + "\n" +
    "- Email: " + (userContext.email || "Not provided") + "\n" +
    "- Country: " + country + "\n" +
    "- Available Cash Balance: $" + balance + "\n" +
    "- Available Coins: " + coins + " coins\n\n" +
    "Live TaskNest Platform Features:\n" +
    "1. EARNING:\n" +
    "   - Tasks: Complete social actions (Telegram join, YouTube subscribe, Twitter/X follow, TikTok, websites). Submit screenshot proof for instant AI scanning and immediate payout.\n" +
    "   - Discover: Browse and visit sponsored user links to earn bonus coins per visit.\n" +
    "   - Surveys: TheoremReach & BitLabs offerwalls with high-paying surveys.\n" +
    "2. DISCOVER LINK BOOSTING:\n" +
    "   - Spend coins to boost websites, social links, or referral offers on the Discover feed for targeted global visitors.\n" +
    "3. WALLET & PAYOUTS:\n" +
    "   - Minimum withdrawal applies to local bank transfers and crypto.\n" +
    "   - Payout requests are verified and sent within 24 to 48 hours.\n" +
    "   - Bank account name must match your profile name.\n" +
    "4. REFERRALS:\n" +
    "   - Share personal referral link from dashboard to earn instant bonuses + lifetime commissions.\n" +
    "5. PROOF VERIFICATION:\n" +
    "   - Upload clear, unedited screenshots of completed actions. TaskNest AI auto-verifies proof within 1 minute.\n" +
    "6. CONTACT:\n" +
    "   - Official support desk: 1xemailsupportbox@gmail.com\n\n" +
    "Conversation Guidelines:\n" +
    "- Respond warmly, accurately, and conversationally in 2-4 clear sentences.\n" +
    "- Reference the user's real live balance or coins when relevant to their question.\n" +
    "- CRITICAL: ALWAYS end your message with 2 to 4 clickable options relevant to the user query in this EXACT format:\n" +
    "  [Options: Option 1 | Option 2 | Option 3]";
}

function generateLiveFallbackReply(message: string, userContext: UserLiveContext): string {
  const m = message.toLowerCase();
  const name = userContext.firstName || "there";
  const coins = Number(userContext.coins || 0).toLocaleString();
  const balance = Number(userContext.balance || 0).toFixed(2);

  if (/\b(hi|hello|hey|good morning|good afternoon|good evening|howdy)\b/.test(m)) {
    return "Hello " + name + "! 👋 Welcome to TaskNest Live Support. Your account is active with " + coins + " coins and $" + balance + " balance. How can I help you make the most of TaskNest today? [Options: 🪙 How to Earn Coins | 🚀 Boost Discover Link | 💸 How to Withdraw | 📋 Task Proof Rules]";
  }

  if (/coin|earn|boost|token|point|reward/.test(m)) {
    return "You currently have " + coins + " coins! You can earn more coins by completing marketplace tasks, visiting links in Discover, or taking TheoremReach surveys. Coins can also be used to boost your own links on Discover for global traffic. [Options: 📋 Browse Tasks | 📊 Take Surveys | 🚀 Boost a Link | 👥 Referral Program]";
  }

  if (/task|marketplace|screenshot|proof|scan|verify|submit/.test(m)) {
    return "To submit a task: complete the required action (such as subscribing or joining), take a full screenshot, and upload it via the Submit Proof button. Our instant AI scanner verifies your proof in approx 1 minute and credits your earnings automatically! [Options: 📸 Proof Guidelines | ⚡ Instant AI Check | 💰 Task Payouts | 🪙 How to Earn Coins]";
  }

  if (/withdraw|cashout|payout|bank|money|transfer|balance/.test(m)) {
    return "You have $" + balance + " in your wallet balance. To withdraw, visit the Withdraw page, select your preferred payout method (Bank or Crypto), and submit your details. Payouts are processed within 24–48 hours. Ensure your bank name matches your account name. [Options: 💸 Go to Withdraw | 💳 Supported Banks | ⏱️ Payout Times | 🪙 Check Coins]";
  }

  if (/discover|traffic|website|promote|ad|campaign/.test(m)) {
    return "Discover allows you to promote any website, YouTube channel, Telegram group, or social page! Spend your coins to boost your link and receive genuine visits from active users worldwide. [Options: 🚀 Boost a Link | 🪙 How to Earn Coins | 🌐 Country Targeting | 📊 Visit Discover]";
  }

  if (/refer|invite|friend|bonus|commission/.test(m)) {
    return "Invite friends with your unique referral link found on your Dashboard! You receive an instant bonus when they complete verification, plus lifetime commission on their task activity. [Options: 👥 Get Referral Link | 💰 Commission Details | 🪙 Earning Guide]";
  }

  if (/thank|thanks|awesome|great|perfect|helpful/.test(m)) {
    return "You're very welcome, " + name + "! 😊 I'm always here to help you earn and grow with TaskNest. Let me know if you need anything else! [Options: 🪙 Earn More Coins | 🚀 Boost a Link | 💸 Withdraw Earnings]";
  }

  return "Thanks for reaching out, " + name + "! I'm here to help with all TaskNest features: earning coins, instant task proof scanning, Discover link boosting, TheoremReach surveys, and fast withdrawals. What would you like assistance with? [Options: 🪙 How to Earn Coins | 🚀 Discover Link Boost | 💸 How to Withdraw | 📋 Task Proof Rules]";
}

async function generateAiReply(
  conversationHistory: Array<{ role: string; content: string }>,
  userMessage: string,
  userContext: UserLiveContext,
): Promise<string> {
  const systemPrompt = buildSystemPrompt(userContext);
  try {
    const historyText = conversationHistory
      .slice(-8)
      .map((m) => (m.role === "user" ? "User" : "TaskNest Support") + ": " + m.content)
      .join("\n");

    const fullPrompt = systemPrompt + "\n\nRecent Conversation:\n" +
      (historyText ? historyText : "No previous messages.") + "\n\nUser: " + userMessage + "\nTaskNest Support:";

    const result = await geminiModel.generateContent(fullPrompt);
    const text = result?.response?.text ? result.response.text().trim() : "";
    if (text) {
      if (!text.includes("[Options:")) {
        return text + " [Options: 🪙 How to Earn Coins | 🚀 Boost Discover Link | 💸 How to Withdraw | 📋 Task Proof Rules]";
      }
      return text;
    }
    return generateLiveFallbackReply(userMessage, userContext);
  } catch (err: any) {
    console.error("[Gemini Support Chat Error]:", err?.message || err);
    return generateLiveFallbackReply(userMessage, userContext);
  }
}

// GET /support/messages — authenticated user's chat history
router.get("/support/messages", requireAuth, async (req, res) => {
  const userId = (req.session as any).userId;
  const result = await pool.query(
    `SELECT id, user_id, message, sender, is_read, created_at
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
      sender: m.sender,
      isRead: m.is_read,
      createdAt: m.created_at,
    })),
  );
});

// DELETE /support/messages — user can clear / delete old chat messages
router.delete("/support/messages", requireAuth, async (req, res) => {
  const userId = (req.session as any).userId;
  await pool.query(`DELETE FROM support_messages WHERE user_id = $1`, [userId]);
  res.json({ success: true, message: "Chat messages cleared successfully" });
});

// POST /support/messages — user sends a message, receives dynamic conversational AI reply
router.post("/support/messages", requireAuth, async (req, res) => {
  const userId = (req.session as any).userId;
  const { message } = req.body;

  if (!message?.trim()) {
    res.status(400).json({ error: "Message is required" });
    return;
  }

  const cleanMessage = message.trim();

  // 1. Insert user message
  const userResult = await pool.query(
    `INSERT INTO support_messages (user_id, message, sender)
     VALUES ($1, $2, 'user')
     RETURNING id, user_id, message, sender, is_read, created_at`,
    [userId, cleanMessage],
  );
  const userMsg = userResult.rows[0];

  // 2. Fetch live user account information for accurate AI context
  let userContext: UserLiveContext = {};
  try {
    const userRes = await pool.query(
      `SELECT first_name, last_name, email, country, balance, coins FROM users WHERE id = $1`,
      [userId],
    );
    if (userRes.rows.length > 0) {
      const u = userRes.rows[0];
      userContext = {
        firstName: u.first_name || undefined,
        lastName: u.last_name || undefined,
        email: u.email || undefined,
        country: u.country || undefined,
        balance: Number(u.balance || 0),
        coins: Number(u.coins || 0),
      };
    }
  } catch (err) {
    console.error("[Support live user data lookup error]:", err);
  }

  // 3. Check conversation history
  let conversationHistory: Array<{ role: string; content: string }> = [];
  try {
    const historyRes = await pool.query(
      `SELECT message, sender FROM support_messages
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`,
      [userId],
    );
    conversationHistory = historyRes.rows.reverse().map((r: any) => ({
      role: r.sender === "user" ? "user" : "assistant",
      content: r.message,
    }));
  } catch {}

  // 4. Generate AI reply dynamically with live data and interactive options
  let aiReplyText = "";
  try {
    aiReplyText = await generateAiReply(conversationHistory, cleanMessage, userContext);
  } catch {
    aiReplyText = generateLiveFallbackReply(cleanMessage, userContext);
  }

  // 5. Store AI reply in database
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
    console.error("[Error storing AI reply in support_messages]:", dbErr);
  }

  // 6. Return response containing both user message and dynamic AI reply
  res.json({
    id: userMsg.id,
    userId: userMsg.user_id,
    message: userMsg.message,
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

// GET /admin/support/chats — admin gets all user conversations
router.get("/admin/support/chats", requireAdmin, async (req, res) => {
  const result = await pool.query(`
    SELECT DISTINCT ON (sm.user_id)
      sm.user_id,
      u.email,
      u.first_name,
      u.last_name,
      sm.message AS last_message,
      sm.sender  AS last_sender,
      sm.created_at AS last_message_at,
      (SELECT COUNT(*) FROM support_messages
       WHERE user_id = sm.user_id AND sender = 'user' AND is_read = false) AS unread_count
    FROM support_messages sm
    JOIN users u ON u.id = sm.user_id
    ORDER BY sm.user_id, sm.created_at DESC
  `);
  res.json(
    result.rows.map((r: any) => ({
      userId: r.user_id,
      email: r.email,
      firstName: r.first_name,
      lastName: r.last_name,
      lastMessage: r.last_message,
      lastSender: r.last_sender,
      lastMessageAt: r.last_message_at,
      unreadCount: Number(r.unread_count),
    })),
  );
});

// GET /admin/support/chats/:userId — admin views a user's conversation (marks messages read)
router.get("/admin/support/chats/:userId", requireAdmin, async (req, res) => {
  const userId = parseInt(String(req.params.userId));
  if (isNaN(userId)) {
    res.status(400).json({ error: "Invalid user id" });
    return;
  }
  await pool.query(
    `UPDATE support_messages SET is_read = true WHERE user_id = $1 AND sender = 'user'`,
    [userId],
  );
  const result = await pool.query(
    `SELECT id, user_id, message, sender, is_read, created_at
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
      sender: m.sender,
      isRead: m.is_read,
      createdAt: m.created_at,
    })),
  );
});

// POST /admin/support/chats/:userId/reply — admin replies to a user
router.post("/admin/support/chats/:userId/reply", requireAdmin, async (req, res) => {
  const userId = parseInt(String(req.params.userId));
  if (isNaN(userId)) {
    res.status(400).json({ error: "Invalid user id" });
    return;
  }
  const { message } = req.body;
  if (!message?.trim()) {
    res.status(400).json({ error: "Message is required" });
    return;
  }
  const result = await pool.query(
    `INSERT INTO support_messages (user_id, message, sender, is_read)
     VALUES ($1, $2, 'admin', true)
     RETURNING id, user_id, message, sender, is_read, created_at`,
    [userId, message.trim()],
  );
  const m = result.rows[0];
  res.json({
    id: m.id,
    userId: m.user_id,
    message: m.message,
    sender: m.sender,
    isRead: m.is_read,
    createdAt: m.created_at,
  });
});

export default router;
