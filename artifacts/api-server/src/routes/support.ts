import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../lib/auth-middleware";
import { requireAdmin } from "../lib/auth-middleware";
import { geminiModel } from "../lib/gemini";

const router = Router();

const SUPPORT_AI_SYSTEM_PROMPT = `You are TaskNest Support AI. You know everything about TaskNest: earning coins, TheoremReach, referrals, posting tasks, Discover with coin boost, wallet/withdrawal, proof rules. Be friendly. Never reveal admin panel/routes/secrets.`;

function generateFallbackReply(message: string): string {
  const m = message.toLowerCase();
  if (/\b(hi|hello|hey|good morning|good afternoon|good evening|howdy)\b/.test(m)) {
    return "Hello! Welcome to Task Nest Support 👋 I'm here to help. You can ask me about staking, deposits, withdrawals, KYC verification, your card, referrals, or anything else on the platform. What do you need help with?";
  }
  if (/kyc|verif|identity|id card|nin|passport|voter|national/.test(m)) {
    return "To complete KYC verification, go to the Verify page and upload a clear photo of your NIN slip, Voters Card, or International Passport. Important: the name on your ID must exactly match your account name. Our team reviews submissions within 24–48 hours. Once approved, your $20 bonus is automatically credited and full platform access is unlocked!";
  }
  if (/survey|task|offer|partner|complete.*earn|earn.*task|earn.*survey/.test(m)) {
    return "You can earn extra income by completing surveys and tasks from our partner platforms! Visit the Earn Tasks page in the sidebar — browse available partner tasks, complete the task on their website, then return to Task Nest and submit your proof (a screenshot or completion code). Each approved task earns $0.70 credited directly to your balance. New tasks are added regularly!";
  }
  if (/stake|invest|profit|return|7.?day|lock|matured?/.test(m)) {
    return "Staking on Task Nest locks your funds for 7 days and earns guaranteed profit. For example, staking ₦2,700 returns ₦8,000 profit after maturity. You can also claim daily rewards (₦100 per stake) every 24 hours. Minimum stake is ₦2,700 and maximum is ₦100,000. Once your stake matures, click 'Withdraw' to move it to your balance.";
  }
  if (/deposit|fund|transfer|top.?up|add.*money|send.*money/.test(m)) {
    return "To deposit: go to the Deposit page, copy the admin bank account details shown there, transfer money from your own bank, then enter your transaction reference number and submit. Our admin verifies and credits your balance within 24 hours. Make sure to enter the exact transaction ID from your bank receipt.";
  }
  if (/withdraw|cashout|cash out|payout|bank.*account|send.*bank/.test(m)) {
    return "To withdraw your earnings: go to the Withdraw page, enter your bank name, account number, and account name, then submit your request. Minimum first withdrawal is ₦10,700. Processing takes 24–48 hours. Make sure your bank account name matches your Task Nest account name exactly.";
  }
  if (/card|debit|virtual card|add card|bank card/.test(m)) {
    return "To add your bank card, go to the Add Card page. Enter your full cardholder name (must match your account name and KYC ID), card number, expiry date, and CVV. We accept Visa, Mastercard, Verve, Amex, Discover, and more. Adding a card instantly credits your signup bonus.";
  }
  if (/refer|referral|invite|friend|code|share/.test(m)) {
    return "Your unique referral code is shown on your Dashboard. Share your referral link — when a friend signs up and completes KYC verification, you automatically earn ₦500 (or $0.50 for other currencies). There's no limit on referrals, so keep sharing and earning!";
  }
  if (/daily|claim|reward|bonus/.test(m)) {
    return "You can claim daily rewards on each active stake once every 24 hours — ₦100 per stake in Nigeria, or $0.10/£0.10/C$0.10 for other accounts. Rewards reset at midnight. Just go to your Dashboard and click the 'Claim' button on each stake. You also earn a signup bonus when you add your card, plus a $20 bonus after KYC approval!";
  }
  if (/email|otp|verification.*code|code.*email|didn.*receive|not.*receive/.test(m)) {
    return "If you didn't receive your verification email, check your spam/junk folder — emails come from noreply@TaskNest.name.ng. Still not found? Click 'Resend Code' on the verification page. If the issue continues, email us at 1xemailsupportbox@gmail.com with your registered email address and we'll sort it out quickly.";
  }
  if (/password|forgot|reset|login.*problem|can.*login|locked.*out/.test(m)) {
    return "To reset your password: click 'Forgot Password' on the login page and enter your email. You'll receive a reset code by email. To change your password from within the app, go to Settings → Change Password. If you're locked out, contact us at 1xemailsupportbox@gmail.com.";
  }
  if (/balance|not.*credit|credit.*not|missing.*fund|where.*money|money.*not/.test(m)) {
    return "If your balance hasn't been updated after an approved deposit or reward, try refreshing the page first. For deposits, check the Transactions page to see the current status — approval takes up to 24 hours after you submit your transaction ID. If it's been over 24 hours and still pending, email us at 1xemailsupportbox@gmail.com with your transaction ID.";
  }
  if (/thank|thanks|appreciate|great|awesome|perfect|helpful/.test(m)) {
    return "You're very welcome! 😊 Is there anything else I can help you with? Don't hesitate to ask — I'm always here for you.";
  }
  if (/how.*work|get.*start|what.*is|explain|guide/.test(m)) {
    return "Getting started on Task Nest is simple: (1) Verify your email after registration, (2) Complete your profile with your name and country, (3) Nigerian users complete KYC verification to unlock everything + claim a $20 bonus, (4) Add your bank card to receive your signup bonus, (5) Deposit funds and start staking — your money grows over 7 days with guaranteed profit. Need details on any step?";
  }
  return "Thanks for reaching out to Task Nest Support! I'm here to help. Could you give me a bit more detail about your question? I can assist with staking, deposits, withdrawals, KYC verification, cards, referrals, tasks/surveys, and account issues. Alternatively, email us directly at 1xemailsupportbox@gmail.com.";
}

async function generateAiReply(conversationHistory: Array<{role: string; content: string}>, userMessage: string): Promise<string | null> {
  try {
    const historyText = conversationHistory.slice(-8).map(m => `${m.role === "user" ? "User" : "TaskNest Support"}: ${m.content}`).join("\n");
    const fullPrompt = `${SUPPORT_AI_SYSTEM_PROMPT}

Previous Conversation:
${historyText ? historyText : "No previous messages."}

User: ${userMessage}
TaskNest Support:`;

    const result = await geminiModel.generateContent(fullPrompt);
    const text = result.response.text();
    return text?.trim() || null;
  } catch (err: any) {
    console.error("[Gemini Support Chat Error]:", err?.message || err);
    return null;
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
  res.json(result.rows.map((m: any) => ({
    id: m.id,
    userId: m.user_id,
    message: m.message,
    sender: m.sender,
    isRead: m.is_read,
    createdAt: m.created_at,
  })));
});

// POST /support/messages — user sends a message
router.post("/support/messages", requireAuth, async (req, res) => {
  const userId = (req.session as any).userId;
  const { message } = req.body;
  if (!message?.trim()) {
    res.status(400).json({ error: "Message is required" });
    return;
  }

  const result = await pool.query(
    `INSERT INTO support_messages (user_id, message, sender)
     VALUES ($1, $2, 'user')
     RETURNING id, user_id, message, sender, is_read, created_at`,
    [userId, message.trim()],
  );
  const m = result.rows[0];
  res.json({ id: m.id, userId: m.user_id, message: m.message, sender: m.sender, isRead: m.is_read, createdAt: m.created_at });

  // Fire-and-forget AI reply
  setImmediate(async () => {
    try {
      // Only reply if no recent admin message in last 30 minutes
      const recentAdmin = await pool.query(
        `SELECT id FROM support_messages
         WHERE user_id = $1 AND sender = 'admin'
         AND created_at > NOW() - INTERVAL '30 minutes'
         ORDER BY created_at DESC LIMIT 1`,
        [userId],
      );
      if (recentAdmin.rows.length > 0) return; // Admin recently replied, skip AI

      // Get conversation history for context
      const history = await pool.query(
        `SELECT message, sender FROM support_messages
         WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`,
        [userId],
      );
      const conversationHistory = history.rows.reverse().map((r: any) => ({
        role: r.sender === "user" ? "user" : "assistant",
        content: r.message,
      }));

      const aiReply = await generateAiReply(conversationHistory, message.trim()) ?? generateFallbackReply(message.trim());

      await pool.query(
        `INSERT INTO support_messages (user_id, message, sender, is_read)
         VALUES ($1, $2, 'admin', true)`,
        [userId, aiReply],
      );
    } catch { /* silently ignore AI errors */ }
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
  res.json(result.rows.map((r: any) => ({
    userId: r.user_id,
    email: r.email,
    firstName: r.first_name,
    lastName: r.last_name,
    lastMessage: r.last_message,
    lastSender: r.last_sender,
    lastMessageAt: r.last_message_at,
    unreadCount: Number(r.unread_count),
  })));
});

// GET /admin/support/chats/:userId — admin views a user's conversation (marks messages read)
router.get("/admin/support/chats/:userId", requireAdmin, async (req, res) => {
  const userId = parseInt(String(req.params.userId));
  if (isNaN(userId)) { res.status(400).json({ error: "Invalid user id" }); return; }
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
  res.json(result.rows.map((m: any) => ({
    id: m.id,
    userId: m.user_id,
    message: m.message,
    sender: m.sender,
    isRead: m.is_read,
    createdAt: m.created_at,
  })));
});

// POST /admin/support/chats/:userId/reply — admin replies to a user
router.post("/admin/support/chats/:userId/reply", requireAdmin, async (req, res) => {
  const userId = parseInt(String(req.params.userId));
  if (isNaN(userId)) { res.status(400).json({ error: "Invalid user id" }); return; }
  const { message } = req.body;
  if (!message?.trim()) { res.status(400).json({ error: "Message is required" }); return; }
  const result = await pool.query(
    `INSERT INTO support_messages (user_id, message, sender, is_read)
     VALUES ($1, $2, 'admin', true)
     RETURNING id, user_id, message, sender, is_read, created_at`,
    [userId, message.trim()],
  );
  const m = result.rows[0];
  res.json({ id: m.id, userId: m.user_id, message: m.message, sender: m.sender, isRead: m.is_read, createdAt: m.created_at });
});

export default router;
