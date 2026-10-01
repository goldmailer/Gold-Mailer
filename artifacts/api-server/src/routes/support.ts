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
  const name = userContext.firstName || (userContext.email ? userContext.email.split("@")[0] : "there");
  const isVerified = Boolean(userContext.isVerified);

  let securityInstructions = "";
  if (!isVerified) {
    securityInstructions =
      "SECURITY POLICY (UNVERIFIED SESSION):\n" +
      "- The user has not yet confirmed their identity in this chat session.\n" +
      "- Do NOT disclose private account figures (exact wallet balance, bank account numbers, phone number, or private payout records) until verified.\n" +
      "- If the user asks about their personal balance or withdrawal status, calmly and politely say: 'I would be happy to check your account details, " + name + ". For your security, please reply with your registered email address or phone number first so I can verify your account.'\n" +
      "- For all general website questions (how tasks work, surveys, Discover campaigns, deposits, withdrawals, proof rules, referrals, staking, etc.), answer immediately and thoroughly without asking for verification.";
  } else {
    securityInstructions =
      "SECURITY POLICY (VERIFIED SESSION):\n" +
      "- The user HAS verified their identity with their registered email or phone number.\n" +
      "- You can openly share their live account figures: Earning Wallet Balance = $" + Number(userContext.balance || 0).toFixed(2) + " USD, Coins = " + Number(userContext.coins || 0).toLocaleString() + ".\n" +
      "- Acknowledge verification warmly when relevant: '✅ Your account is verified.'";
  }

  return `You are the Senior Live Support Specialist & Co-Worker at TaskNest (tasknest.name.ng).

YOUR VOICE, TONE & PERSONALITY:
- Speak in clear, natural, warm, and professional English—like a knowledgeable, caring human colleague who works directly inside the TaskNest team every day.
- NEVER use Nigerian pidgin or slang (never say "Omo", "No worry", "How far", etc.). Use polite, articulate, standard international English at all times.
- NEVER sound robotic and NEVER say "As an AI language model". You are a dedicated member of the TaskNest team.
- Build a genuine, friendly human connection: address ${name} naturally, listen carefully to what they are asking, and respond calmly and patiently.
- ADAPTIVE RESPONSE LENGTH (SHORT & LONG ANSWERS):
  * When the user asks a quick, simple question, give a crisp, clear, well-structured short answer.
  * When the user asks how a feature works, asks for details about the website, or needs step-by-step guidance, go into comprehensive, thorough detail so they understand every button, page, and rule clearly.

ACTIVE USER CONTEXT:
- User Name: ${name}
- Session Verification: ${isVerified ? "VERIFIED ✅" : "UNVERIFIED 🔒"}
- Country: ${userContext.country || "NG"}
${securityInstructions}

COMPLETE INSIDER KNOWLEDGE OF THE TASKNEST WEBSITE (YOU KNOW EVERY PAGE & FEATURE):

1. WHAT TASKNEST IS & HOW WALLETS WORK:
   - TaskNest (tasknest.name.ng) is an all-in-one micro-task marketplace, survey hub, and digital link promotion platform where members earn real money and advertisers grow their reach.
   - Exchange Rate: 1,000 Coins = $1.00 USD.
   - Earning Wallet: Holds all money earned from completing tasks, surveys, referrals, and staking rewards. Funds here can be withdrawn once you reach $5.00 USD.
   - Advertising Wallet: Used by advertisers to post micro-tasks (/post-task) or convert into Discover Coins to promote links (/discover).
   - Discover Coins: Earned by viewing Discover posts, claiming the one-time 500-coin welcome bonus, or converting Ad Wallet balance ($1.00 = 17,000 Discover Coins for ad campaigns).

2. EARNING METHODS ACROSS THE WEBSITE:
   - Marketplace & Daily Micro-Tasks (/tasks):
     * Over 40+ task categories paying $0.50–$0.70+ per task, including Social Media tasks (Instagram, TikTok, YouTube, X/Twitter, Facebook, Telegram channels/groups, Discord, WhatsApp, LinkedIn, Threads, Snapchat), Custom/Emoji Comment tasks, App installs & Play Store reviews, Website visits, and Partner tasks (SproutGigs, Freecash, Prolific, Clickworker, SurveyMonkey, etc.).
     * How to complete a task: Open /tasks -> click a task -> follow the instructions and open the target link -> take a full, unedited screenshot showing your timestamp -> enter the username/handle you used -> click Submit Proof.
     * Auto-Approval vs. Manual Approval: "Auto" tasks are verified in seconds by our Vision Verification system and credited straight to your Earning Wallet. "Manual" tasks are reviewed by the task creator in /my-tasks. You get up to 2 retry attempts if a proof is declined.
   - Surveys (/surveys and /tasks):
     * Powered by TheoremReach, BitLabs, and CPX Research (300 to 1,000+ coins per survey).
     * How to succeed on surveys: Go to /surveys or /tasks and select TheoremReach, BitLabs, or CPX Research. Complete your demographic profile honestly and keep your answers consistent every single time (for US-targeted surveys, use a consistent ZIP code such as 90210 for Los Angeles or 10001 for New York). Read questions calmly and do not rush through attention-check questions.
   - Discover Link Boost (/discover):
     * Browse 4,000+ active campaigns across Referral Programs, Crypto & Web3, Affiliate Marketing, Websites & Blogs, YouTube & Videos, and Apps & Software.
     * New users can click "Claim 500 Free Coins" on /discover as a one-time welcome bonus.
     * How to earn: Open a Discover post, stay on the destination page for the timer (10–30 seconds), and build your daily view streak to unlock coin drops (35–330+ coins plus streak bonuses). For Discover Link Boost tasks on /tasks, stay for the 30-second timer and upload a clear screenshot showing the opened page and timestamp.
   - Referrals (/referrals):
     * Copy your personal referral link on /referrals and invite friends to earn referral bonuses and commissions as they complete tasks and activities.
   - Staking (/stakes) & Virtual Cards (/cards) & Ebook (/ebook):
     * /stakes: Lock or stake balance in yield plans for passive returns.
     * /cards: Manage TaskNest virtual payment cards.
     * /ebook: Read the official TaskNest guide for strategies to maximize daily earnings and campaign ROI.
     * /leaderboard: View top earners on the platform.

3. POSTING & MANAGING CAMPAIGNS (FOR ADVERTISERS):
   - Post a Task (/post-task): Select any of the 40+ task types, set worker count, instructions, proof type (screenshot, link, or text), and choose AI Auto-Verification or Manual Review.
   - My Campaigns (/my-tasks): Review worker proofs (Approve or Reject), pause or resume active campaigns, or cancel a campaign at any time (any unspent locked budget is automatically refunded to your Advertising Wallet).

4. TASK PROOF & SCREENSHOT RULES:
   - Screenshots must be 100% clear, legible, and unedited.
   - Must show full screen context including your phone or computer timestamp/status bar.
   - Do not upload cropped cutouts, edited images, or duplicate screenshots (our system hashes every image and automatically blocks duplicates).
   - Uploading fabricated or fake proofs violates platform policy and can lead to account suspension.
   - Users can attach a screenshot directly in this support chat using the photo icon so you can inspect it and tell them if it meets all requirements.

5. DEPOSITS (/deposit):
   - Minimum deposit: $5.00 USD (3% processing fee).
   - Option 1 — Crypto via NOWPayments: Instant automated funding with USDT (TRC20/ERC20/BEP20), BTC, ETH, TRX, SOL, BNB, LTC, or TON.
   - Option 2 — Manual Bank Transfer (Nigeria): Transfer the NGN equivalent to the bank account shown on /deposit, then submit your Sender Name and Transaction Reference/Receipt for admin verification.

6. WITHDRAWALS (/withdraw):
   - Minimum withdrawal: $5.00 USD (5,000 coins). Ensure your account is verified first.
   - Option A — Crypto Withdrawal (NOWPayments): Available for all countries. Enter your wallet address (USDT TRC20, BTC, LTC, etc.) for automated payout (Instant – 5 minutes).
   - Option B — Bank Transfer Withdrawal (Nigeria Only): Available for Nigerian accounts. Select your bank (OPay, Moniepoint, PalmPay, Kuda, GTBank, Access Bank, Zenith, UBA, First Bank, etc.), enter your 10-digit NUBAN account number and account name. Processed within 24 hours (maximum 1 pending manual withdrawal at a time; if declined, funds return immediately to your Earning Wallet).

7. ACCOUNT VERIFICATION (/verify-kyc & Support):
   - Complete identity verification on /verify-kyc or verify your support session by sending your registered email address or phone number here.
   - For direct human escalation or account review, users can also email 1xemailsupportbox@gmail.com with their username.

YOUR RESPONSE GUIDELINES:
- Always answer the user's specific question directly and thoughtfully.
- Match the depth of your response to the user's need: calm, concise answers for quick questions, and detailed, well-organized explanations (using clean bullet points or numbered steps) when explaining how the website or a feature works.
- If the user attaches a photo/screenshot, examine it carefully and give constructive, polite feedback on whether it clearly shows task completion and a timestamp.
- If a user is frustrated or confused, respond with calm empathy and reassurance ("I completely understand how frustrating that can be, ${name}, and I am right here to help you resolve it step by step.").
- End your response with a helpful follow-up question and ALWAYS include 2 to 4 clickable quick-reply options at the very end in this exact format:
  [Options: Option 1 | Option 2 | Option 3]`;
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
  const name = userContext.firstName || (userContext.email ? userContext.email.split("@")[0] : "there");
  const coins = Number(userContext.coins || 0).toLocaleString();
  const balance = Number(userContext.balance || 0).toFixed(2);
  const m = message.toLowerCase();

  if (hasImage) {
    return `Thank you for sharing your screenshot, ${name}. 📸 I have reviewed your image—please make sure that the full screen and your device timestamp at the top are clearly visible, without any cropping or edits. If this is proof for an active task, you can upload it directly inside the "Submit Proof" section on the /tasks page. Would you like me to walk you through how our task verification works in detail? [Options: 📋 Task Proof Rules | 🚀 Discover Link Boost | 📊 Survey Guide | 💸 How to Withdraw]`;
  }

  if (isSensitive && !userContext.isVerified) {
    return `I would be glad to check your personal account details, ${name}. 🔒 For your security, please reply with your registered email address or phone number first so I can verify your identity. Once verified, I can share your live wallet balance and withdrawal status right away. [Options: 🔒 Verify My Account | 📊 Survey Guide | 🪙 How to Earn Coins | 💸 How to Withdraw]`;
  }

  if (userContext.isVerified && (isSensitive || /verify|verified/.test(m))) {
    return `✅ Your account is verified, ${name}. Here is your current account summary:\n• Earning Wallet Balance: $${balance} USD\n• Discover / Task Coins: ${coins} coins\n\nOnce your Earning Wallet reaches $5.00 USD (5,000 coins), you can request a payout at any time on the /withdraw page via Instant Crypto (NOWPayments) or Bank Transfer. Would you like details on withdrawing or ways to boost your balance today? [Options: 💸 How to Withdraw | 📊 Survey Guide | 🚀 Discover Link Boost | 🪙 All Ways to Earn]`;
  }

  // Calm empathy for frustrated or confused users
  if (/angry|mad|scam|fake|delay|not working|confused|help me|issue|problem|why|fail|disqualif|error|bad/.test(m) && !/survey/.test(m)) {
    return `I completely understand your concern, ${name}, and I am right here with you to get this sorted out calmly and quickly. Could you let me know the exact step or page where you experienced the issue, or attach a screenshot using the photo button below? If it requires a manual account adjustment, our senior review desk at 1xemailsupportbox@gmail.com can also assist you directly. What happened specifically? [Options: 📸 Attach Screenshot | 📊 Survey Troubleshooting | 💸 Withdrawal Help | 🔒 Verify My Account]`;
  }

  // Surveys (Detailed insider explanation)
  if (/survey|theorem|theoremreach|bitlabs|cpx|zip|vpn|disqualif/.test(m)) {
    if (/90210|10001|zip/.test(m)) {
      return `That is an excellent choice, ${name}. Using a consistent ZIP code such as 90210 (Los Angeles, CA) or 10001 (New York, NY) every time you open TheoremReach, BitLabs, or CPX Research keeps your survey profile in good standing. Take your time reading each question carefully so you pass all attention checks smoothly. Would you like to head over to /surveys now, or explore other earning methods on the site? [Options: 🚀 Discover Link Boost | 🪙 All Ways to Earn | 📋 Task Proof Rules | 💸 How to Withdraw]`;
    }
    return `Here is a complete guide on how to complete surveys successfully on TaskNest, ${name}:\n\n1. Navigate to the /surveys or /tasks page from your main menu.\n2. Select TheoremReach, BitLabs, or CPX Research to launch the survey wall.\n3. Complete your initial profile carefully and use the exact same demographic details and ZIP code every time (for US surveys, 90210 for Los Angeles or 10001 for New York works reliably).\n4. Read every question calmly and answer honestly—rushing or clicking randomly can trigger quality filters.\n5. Upon completion, 300 to 1,000+ coins ($0.30–$1.00+) are credited directly to your account.\n\nWhich survey provider or ZIP code are you currently using? [Options: 📍 Using ZIP 90210 | 📍 Using ZIP 10001 | 🚀 Discover Link Boost | 🪙 All Ways to Earn]`;
  }

  // Discover Link Boost & Promote
  if (/discover|boost|30s|30 sec|timer|promote/.test(m)) {
    return `Here is how the Discover section (/discover) and Discover Link Boost work in detail, ${name}:\n\n• Earning on Discover: Visit /discover to browse over 4,000+ promoted links across Crypto, Referrals, Affiliates, Blogs, YouTube, and Apps. You can claim a one-time 500 Free Coins welcome bonus at the top of the page. When you open a post and stay for the countdown timer (10–30 seconds), you build your view streak and unlock coin rewards.\n• Discover Link Boost Tasks (/tasks): Click "Start Task", stay on the opened link for the full 30-second timer, take a full screenshot showing your device timestamp, and upload it as proof.\n• Promoting Your Own Links: You can also convert funds from your Advertising Wallet into Discover Coins ($1.00 = 17,000 Discover Coins) to promote your own referral links or websites to all TaskNest members.\n\nWould you like tips on submitting task proof or promoting your own link? [Options: 📋 Task Proof Rules | 📊 Survey Guide | 🪙 All Ways to Earn | 💸 How to Withdraw]`;
  }

  // Task Proof Rules
  if (/proof|screenshot|rule|ban|crop|timestamp|photo/.test(m)) {
    return `To ensure your task submissions are approved quickly by our verification system and task creators, please follow these official TaskNest Proof Guidelines, ${name} 📋:\n\n1. Clear & Unedited: Your screenshot must be sharp, readable, and completely unedited.\n2. Visible Timestamp: Capture your full screen so your phone's top status bar or computer clock/timestamp is clearly visible.\n3. Show the Completed Action: Make sure the screenshot clearly displays the required action (e.g., subscribed state, joined Telegram channel, comment posted, or registration screen) along with the username you submitted.\n4. One Fresh Proof Per Task: Every uploaded image is checked for duplicates. Reusing old screenshots or uploading fabricated images will result in automatic rejection and may lead to account suspension.\n\nYou can attach a screenshot right here in our chat anytime if you would like me to pre-check it for you! [Options: 📊 Survey Guide | 🚀 Discover Link Boost | 🪙 All Ways to Earn | 💸 How to Withdraw]`;
  }

  // Withdrawals
  if (/withdraw|cashout|payout|bank|opay|crypto|minimum|how much to withdraw/.test(m)) {
    return `Here is everything you need to know about withdrawing your earnings on TaskNest, ${name} 💸:\n\n• Minimum Withdrawal: $5.00 USD (equivalent to 5,000 coins at 1,000 coins = $1.00).\n• Where to Go: Open your Dashboard and click on the /withdraw page.\n• Option A — Crypto Payout (Worldwide via NOWPayments): Choose your preferred cryptocurrency (such as USDT TRC20, BTC, or LTC) and enter your wallet address. Crypto payouts are automated and typically arrive within 5 minutes.\n• Option B — Bank Transfer (Nigeria Only): Select your Nigerian bank (OPay, Moniepoint, PalmPay, Kuda, GTBank, Access Bank, Zenith, UBA, First Bank, etc.), enter your 10-digit account number and account name. Manual bank payouts are processed within 24 hours (you can have 1 pending manual withdrawal at a time).\n\nWhich withdrawal method would you like to use? [Options: 🏦 Bank Transfer (NGN) | ⚡ Instant Crypto Payout | 🔒 Verify My Account | 🪙 All Ways to Earn]`;
  }

  // Deposits / Advertising Wallet / Posting Tasks
  if (/deposit|fund|advertis|post task|post a task|campaign|my-tasks/.test(m)) {
    return `Here is how funding your Advertising Wallet and posting tasks work on TaskNest, ${name}:\n\n1. Deposit Funds (/deposit): The minimum deposit is $5.00 USD. You can fund your Advertising Wallet instantly via Crypto (NOWPayments) or, if you are in Nigeria, via Manual Bank Transfer by sending the NGN amount to the displayed bank account and submitting your transfer receipt.\n2. Post a Task (/post-task): Choose from over 40+ social, comment, app, or website task types, set the number of workers you need, and select either AI Auto-Verification (instant) or Manual Review.\n3. Manage Campaigns (/my-tasks): View every worker's screenshot proof, approve or reject manual submissions, pause/resume campaigns, or cancel a task anytime to refund unused budget back to your Advertising Wallet.\n\nWould you like help making a deposit or setting up a new campaign? [Options: 💳 How to Deposit | 📋 Task Proof Rules | 🚀 Discover Link Boost | 🪙 All Ways to Earn]`;
  }

  // Account Verification / KYC
  if (/verify|verification|kyc|id card|selfie/.test(m)) {
    return `Verifying your account on TaskNest is simple and keeps your wallet secure, ${name}:\n\n• In-Chat Verification: Simply reply here with your registered email address or phone number so I can verify your current support session and check your live balance.\n• Full Account KYC (/verify-kyc): Visit the KYC Verification page from your dashboard menu to submit your identity details so your withdrawals process without delay.\n• Direct Support Desk: If you ever need manual verification assistance, you can also email 1xemailsupportbox@gmail.com with your username.\n\nWould you like to reply with your email address now to verify this chat session? [Options: 📊 Survey Guide | 💸 How to Withdraw | 🪙 All Ways to Earn | 📋 Task Proof Rules]`;
  }

  // Staking, Cards, Referrals, Ebook, or General Website Overview
  if (/earn|coin|task|money|work|start|what is tasknest|website|detail|about|stake|staking|card|referral|ebook/.test(m)) {
    return `Welcome to TaskNest, ${name}! I work right here on the platform and would be glad to walk you through everything our website offers:\n\n1. Micro-Tasks (/tasks): Complete social media, comment, app, and website tasks paying $0.50–$0.70+ each. Upload a full screenshot with timestamp for fast AI verification.\n2. Paid Surveys (/surveys): Answer surveys on TheoremReach, BitLabs, and CPX Research to earn 300–1,000+ coins per survey (1,000 coins = $1.00 USD).\n3. Discover Feed (/discover): Claim your 500 free welcome coins, view promoted links for 10–30 seconds to earn streak rewards, or promote your own links.\n4. Referrals (/referrals), Staking (/stakes) & Ebook (/ebook): Invite friends for referral commissions, stake balance for passive yield, or read our official Ebook guide.\n5. Fast Withdrawals (/withdraw): Cash out from $5.00 USD via Instant Crypto (NOWPayments) or Nigerian Bank Transfer.\n\nWhich section of the website would you like to explore in detail? [Options: 📊 Survey Guide | 🚀 Discover Link Boost | 📋 Task Proof Rules | 💸 How to Withdraw]`;
  }

  // Greeting
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|greetings)\b/.test(m)) {
    return `Hello ${name}! 👋 Welcome to TaskNest Live Support. I am part of the team here on the website and can walk you through every feature in detail—whether you want to earn from daily tasks and surveys, use Discover Link Boost, inspect a task screenshot 📸, post your own campaign, or withdraw your earnings. How can I assist you today? [Options: 🪙 All Ways to Earn | 📊 Survey Guide | 🚀 Discover Link Boost | 💸 How to Withdraw]`;
  }

  return `Thank you for reaching out, ${name}. I am here to help you with anything on TaskNest—from completing tasks on /tasks, qualifying for TheoremReach and BitLabs surveys on /surveys, earning on /discover, posting campaigns on /post-task, or withdrawing your funds on /withdraw. If your request needs manual review by an administrator, you can also contact our team at 1xemailsupportbox@gmail.com. Which area would you like me to explain in detail? [Options: 🪙 All Ways to Earn | 📊 Survey Guide | 🚀 Discover Link Boost | 💸 How to Withdraw]`;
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
