import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const OUT_DIR = path.resolve(process.cwd(), "artifacts/gold-mailer/public/promo-videos");
const FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf";
const FONT_REG = fs.existsSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf")
  ? "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
  : FONT_BOLD;

function safeText(input) {
  return String(input || "")
    .replace(/['"`\\]/g, "")
    .replace(/:/g, " -")
    .replace(/%/g, " pct")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

const PALETTES = [
  { bg: "0x091611", card: "0x11221b", accent: "0x00ff88", pillText: "0x04120c" },
  { bg: "0x0f1221", card: "0x171c30", accent: "0x38bdf8", pillText: "0x07101c" },
  { bg: "0x1a1408", card: "0x261d0c", accent: "0xfbbf24", pillText: "0x171003" },
  { bg: "0x170e21", card: "0x231633", accent: "0xc084fc", pillText: "0x140821" },
  { bg: "0x0b191d", card: "0x11272e", accent: "0x2dd4bf", pillText: "0x041417" },
];

const TEN_SECOND_SLOTS = [
  // TaskNest Sign Up (5)
  ["TaskNest Sign Up", "TASKNEST FREE SIGN UP", "Join in 30 Seconds", "No fees. Earn globally daily.", "Sign Up at tasknest.name.ng"],
  ["TaskNest Sign Up", "TURN TIME INTO CASH", "Create Free TaskNest Account", "Unlock 500+ daily tasks & surveys.", "Join Free - tasknest.name.ng"],
  ["TaskNest Sign Up", "ZERO FEES TO START", "Fast Free TaskNest Onboarding", "Register & start earning today.", "Start Now - tasknest.name.ng"],
  ["TaskNest Sign Up", "GLOBAL EARNER HUB", "TaskNest Welcomes Everyone", "Works on Android, iOS & Web.", "Register at tasknest.name.ng"],
  ["TaskNest Sign Up", "DAILY REWARDS AWAIT", "Verify Email & Start Earning", "Instant access to tasks & offers.", "Join Today - tasknest.name.ng"],
  // GoldMailer Sign Up (4)
  ["GoldMailer Sign Up", "GOLDMAILER QUICK SIGN UP", "One-Tap Account Sync", "Connect GoldMailer to TaskNest fast.", "Connect at tasknest.name.ng"],
  ["GoldMailer Sign Up", "SYNC WITH GOLDMAILER", "Seamless OAuth Sign Up", "Access earning & ad tools instantly.", "Sign In - tasknest.name.ng"],
  ["GoldMailer Sign Up", "GOLDMAILER + TASKNEST", "Dual Account Power", "Verify once and unlock full access.", "Try Now - tasknest.name.ng"],
  ["GoldMailer Sign Up", "FAST EMAIL VERIFICATION", "3-Provider Backup OTP", "Instant reliable GoldMailer codes.", "Join at tasknest.name.ng"],
  // Withdraw & Deposit (7)
  ["Withdraw & Deposit", "24H FAST WITHDRAWALS", "Cash Out Bank or Crypto", "Paystack bank & USDT payouts.", "Withdraw at tasknest.name.ng"],
  ["Withdraw & Deposit", "INSTANT CRYPTO PAYOUTS", "NOWPayments Auto Settlement", "Withdraw earnings in minutes.", "Cash Out - tasknest.name.ng"],
  ["Withdraw & Deposit", "DIRECT BANK PAYOUT", "Link Your Local Bank", "Fast Paystack verified transfers.", "Get Paid - tasknest.name.ng"],
  ["Withdraw & Deposit", "FUND ADS IN SECONDS", "Instant Advertising Deposit", "Top up with Card, Bank or Crypto.", "Deposit - tasknest.name.ng"],
  ["Withdraw & Deposit", "DUAL WALLET SYSTEM", "Separate Earnings & Ads", "Withdraw earnings or boost ads.", "Manage at tasknest.name.ng"],
  ["Withdraw & Deposit", "TRANSPARENT HISTORY", "Track Every Transaction", "Real-time deposit & payout logs.", "View Wallet - tasknest.name.ng"],
  ["Withdraw & Deposit", "MULTI-CURRENCY WALLET", "NGN, USD & Global Rates", "Live local currency conversions.", "Check Rates - tasknest.name.ng"],
  // Surveys & Completing Tasks (8)
  ["Surveys & Tasks", "PAID SURVEYS DAILY", "CPX & Prime Offerwalls", "Share opinions & get paid cash.", "Take Surveys - tasknest.name.ng"],
  ["Surveys & Tasks", "COMPLETE MICROJOBS", "Fast Social & App Tasks", "Follow, screenshot & get paid.", "Earn Now - tasknest.name.ng"],
  ["Surveys & Tasks", "500+ TASKS DAILY", "Simple Clear Proof", "Verified submissions pay fast.", "Browse Tasks - tasknest.name.ng"],
  ["Surveys & Tasks", "HIGH-PAYING SURVEYS", "Instant Survey Credits", "New surveys synced around the clock.", "Start Survey - tasknest.name.ng"],
  ["Surveys & Tasks", "SOCIAL TASK REWARDS", "Instagram, TikTok & X Jobs", "Use verified socials to earn more.", "Link Socials - tasknest.name.ng"],
  ["Surveys & Tasks", "AI PROOF VERIFICATION", "Fast Task Approvals", "Upload screenshot proof in 1 tap.", "Work Now - tasknest.name.ng"],
  ["Surveys & Tasks", "EARN FROM YOUR PHONE", "Complete Tasks Anytime", "Flexible daily side income.", "Open App - tasknest.name.ng"],
  ["Surveys & Tasks", "SURVEY BONUS ALERTS", "Never Miss Hot Surveys", "Instant email & push alerts.", "Enable Alerts - tasknest.name.ng"],
  // Posting Tasks & Jobs (6)
  ["Post Tasks & Jobs", "POST TASKS IN MINUTES", "Reach Real Workers Fast", "Launch campaigns from $0.05/task.", "Post Task - tasknest.name.ng"],
  ["Post Tasks & Jobs", "HIRE VERIFIED WORKERS", "Screenshot & AI Proof", "Pay only for real completed jobs.", "Advertise - tasknest.name.ng"],
  ["Post Tasks & Jobs", "GROW SOCIAL FOLLOWERS", "TikTok, IG, YouTube & X", "Real engagement from active users.", "Launch Ads - tasknest.name.ng"],
  ["Post Tasks & Jobs", "MICROJOBS MARKETPLACE", "Custom Step-by-Step Jobs", "Control budget, pace & approvals.", "Post Microjob - tasknest.name.ng"],
  ["Post Tasks & Jobs", "ADVERTISER ANALYTICS", "Track Campaign Progress", "Live completion & submission stats.", "View Analysis - tasknest.name.ng"],
  ["Post Tasks & Jobs", "BOOST WEBSITE TRAFFIC", "Promote Links in Discover", "Drive targeted clicks & views.", "Promote Now - tasknest.name.ng"],
  // Multi-Task & Jobs Post with AI (6)
  ["AI Multi-Task Post", "AI MULTI-TASK LAUNCHER", "Post 10+ Campaigns at Once", "AI writes titles & proofs for you.", "Try AI Post - tasknest.name.ng"],
  ["AI Multi-Task Post", "SMART AI JOB BUILDER", "Batch Tasks & Microjobs", "Describe your goal, AI builds all.", "Auto Post - tasknest.name.ng"],
  ["AI Multi-Task Post", "SAVE HOURS WITH AI", "Generate Multi-Job Packs", "Scale growth campaigns effortlessly.", "Launch AI - tasknest.name.ng"],
  ["AI Multi-Task Post", "AI AD CAMPAIGN STUDIO", "One Prompt, Full Funnel", "Tasks, microjobs & proofs ready.", "Create Now - tasknest.name.ng"],
  ["AI Multi-Task Post", "AUTO-POST MULTIPLE JOBS", "Verified AI Pricing", "Transparent cost before publishing.", "Post with AI - tasknest.name.ng"],
  ["AI Multi-Task Post", "BULK GROWTH ENGINE", "Multi-Platform AI Campaigns", "Grow YouTube, IG, X & Telegram.", "Scale Today - tasknest.name.ng"],
  // Extra TaskNest Features (4)
  ["TaskNest Ecosystem", "INVITE & EARN BONUS", "Share Your Referral Link", "Earn rewards when friends sign up.", "Invite at tasknest.name.ng"],
  ["TaskNest Ecosystem", "DOWNLOAD TASKNEST APP", "Mobile Android & PWA Ready", "Get push alerts for new tasks.", "Get App - tasknest.name.ng"],
  ["TaskNest Ecosystem", "DISCOVER FEED BOOST", "Promote Links with Coins", "Earn or convert ads wallet to coins.", "Open Discover - tasknest.name.ng"],
  ["TaskNest Ecosystem", "24/7 LIVE SUPPORT", "Real Help Inside TaskNest", "Instant ticket & support chat.", "Visit tasknest.name.ng"],
];

const TWENTY_SECOND_STILL_SLOTS = [
  ["TaskNest Sign Up", "TASKNEST FREE ACCOUNT", "Start Earning Daily With Zero Fees", "Free 30-second signup | Instant task access | Global payouts", "Sign Up Now - tasknest.name.ng"],
  ["TaskNest Sign Up", "TURN SPARE TIME INTO INCOME", "Join Thousands Active on TaskNest", "Email verified safely | Mobile friendly | Track live earnings", "Create Account - tasknest.name.ng"],
  ["TaskNest Sign Up", "ONE ACCOUNT TWO MODES", "Switch Earning & Advertising Anytime", "Earn from tasks & surveys OR launch campaigns for your brand", "Join Free - tasknest.name.ng"],
  ["GoldMailer Sign Up", "GOLDMAILER + TASKNEST SYNC", "Fast Secure Sign Up & Authorization", "Seamless GoldMailer sign in | Instant wallet sync | Verified access", "Connect Account - tasknest.name.ng"],
  ["GoldMailer Sign Up", "VERIFIED EMAIL ONBOARDING", "Reliable 6-Digit Verification Codes", "3-provider failover delivery | Protected account | Instant login", "Register Today - tasknest.name.ng"],
  ["GoldMailer Sign Up", "GOLDMAILER MEMBER PERKS", "Seamless Profile & Wallet Linking", "One-click OAuth flow | Auto profile sync | Zero hassle setup", "Open TaskNest - tasknest.name.ng"],
  ["Withdraw & Deposit", "24-HOUR PAYOUT GUARANTEE", "Withdraw via Bank Transfer or Crypto", "Paystack bank payouts | NOWPayments USDT | Full tx history", "Cash Out - tasknest.name.ng"],
  ["Withdraw & Deposit", "LOCAL BANK WITHDRAWALS", "Link Your Bank Account Once", "Fast currency conversion | Clear fee breakdown | Track status", "Withdraw Now - tasknest.name.ng"],
  ["Withdraw & Deposit", "CRYPTO WITHDRAWAL READY", "Instant USDT & Crypto Transfers", "Direct wallet settlement | Secure verification | Fast processing", "Get Paid - tasknest.name.ng"],
  ["Withdraw & Deposit", "DEPOSIT TO ADVERTISING WALLET", "Fund Campaigns in Seconds", "Paystack card/bank | NOWPayments crypto | Instant balance credit", "Deposit Now - tasknest.name.ng"],
  ["Withdraw & Deposit", "MULTI-CURRENCY DASHBOARD", "View Balances in Local Currency", "Live USD & NGN exchange rates | Clear deposits & payouts", "Check Wallet - tasknest.name.ng"],
  ["Surveys & Tasks", "HIGH-PAYING PAID SURVEYS", "CPX Research & Prime Surveys", "New surveys daily | Instant completion credit | Bonus alerts", "Take Surveys - tasknest.name.ng"],
  ["Surveys & Tasks", "COMPLETE DAILY MICROJOBS", "Follow, Watch, Share & Earn", "Clear instructions | Upload screenshot proof | Fast payouts", "Browse Microjobs - tasknest.name.ng"],
  ["Surveys & Tasks", "VERIFIED SOCIAL EARNING", "Earn More With Linked Socials", "Link IG, TikTok, X & YouTube | Higher trust | More task offers", "Link Socials - tasknest.name.ng"],
  ["Surveys & Tasks", "SMART PROOF VERIFICATION", "Fast Automated Proof Checks", "Instant AI screenshot review | Quick approvals | Less waiting", "Start Tasks - tasknest.name.ng"],
  ["Surveys & Tasks", "DAILY WORLD NEWS & ALERTS", "Stay Informed While You Earn", "Opt-in email & push alerts | New tasks & surveys delivered fast", "Subscribe - tasknest.name.ng"],
  ["Post Tasks & Jobs", "ADVERTISE ON TASKNEST", "Launch Paid Tasks From $0.05", "Target real active users | Set worker count | Track live ROI", "Post a Task - tasknest.name.ng"],
  ["Post Tasks & Jobs", "CUSTOM MICROJOB CAMPAIGNS", "Step-by-Step Worker Instructions", "Require proof screenshots | Auto or manual approval | Full control", "Post Microjob - tasknest.name.ng"],
  ["Post Tasks & Jobs", "GROW REAL ENGAGEMENT", "Followers, Views, App Installs & Reviews", "Verified human workers | Pause or resume anytime | Budget lock", "Start Campaign - tasknest.name.ng"],
  ["Post Tasks & Jobs", "ADVERTISER ANALYSIS DASHBOARD", "Real-Time Campaign Telemetry", "Deposit vs ad spend bars | Submission counts | Completion metrics", "Open Analysis - tasknest.name.ng"],
  ["Post Tasks & Jobs", "DISCOVER TRAFFIC EXCHANGE", "Promote Websites & Social Links", "Reach thousands of active earners | Coin & ad wallet options", "Promote Link - tasknest.name.ng"],
  ["AI Multi-Task Post", "AI MULTI-TASK & JOB LAUNCHER", "Generate Multiple Campaigns From 1 Prompt", "AI drafts tasks & microjobs | Sets proofs | Publishes in batch", "Use AI Post - tasknest.name.ng"],
  ["AI Multi-Task Post", "SCALE BRANDS WITH AI", "Post 5 to 20 Jobs in One Click", "Smart pricing calculator | Review before launch | Fast worker fill", "Launch AI Batch - tasknest.name.ng"],
  ["AI Multi-Task Post", "ZERO COPYWRITING NEEDED", "AI Writes Clear Worker Steps", "Higher completion quality | Fewer rejections | Instant deployment", "Try AI Builder - tasknest.name.ng"],
  ["AI Multi-Task Post", "MULTI-PLATFORM CAMPAIGN PACKS", "Combine Tasks & Microjobs Automatically", "YouTube, IG, X, Telegram & web traffic all in one AI workflow", "Build Pack - tasknest.name.ng"],
  ["TaskNest Ecosystem", "REFERRAL REWARDS PROGRAM", "Invite Friends & Earn Bonuses", "Unique referral link | Instant WhatsApp share | Passive extras", "Share & Earn - tasknest.name.ng"],
  ["TaskNest Ecosystem", "TASKNEST MOBILE & PUSH ALERTS", "Install App & Never Miss a Task", "Android APK & PWA support | Instant push notifications", "Download App - tasknest.name.ng"],
  ["TaskNest Ecosystem", "LIVE ANDROID APP PREVIEW", "Try TaskNest Before You Install", "Interactive mobile experience | Fast login | Real-time balance", "Preview App - tasknest.name.ng"],
  ["TaskNest Ecosystem", "COIN EXCHANGE & STAKING", "Convert Discover Coins & Track Crypto", "Live crypto market prices | Transparent exchange & staking logs", "Explore Tools - tasknest.name.ng"],
  ["TaskNest Ecosystem", "24/7 PROTECTED PLATFORM", "Anti-Fraud Verified & Always Online", "Verified payouts | Active support inbox | Built for real users", "Visit tasknest.name.ng"],
];

const THIRTY_SECOND_STORY_SLOTS = [
  ["TaskNest Sign Up", "LOOKING TO EARN ONLINE DAILY?", "Free 30s Sign Up + 500+ Daily Tasks", "Join TaskNest Free at tasknest.name.ng"],
  ["TaskNest Sign Up", "NO SKILLS OR FEES NEEDED", "Complete Simple Social & Survey Tasks", "Create Free Account - tasknest.name.ng"],
  ["TaskNest Sign Up", "EARN FROM ANY COUNTRY", "Switch Between Earner & Advertiser Modes", "Start Today at tasknest.name.ng"],
  ["GoldMailer Sign Up", "ALREADY USE GOLDMAILER?", "Connect With GoldMailer in One Click", "Sync Instantly - tasknest.name.ng"],
  ["GoldMailer Sign Up", "FAST RELIABLE VERIFICATION", "3-Channel Email OTP + Profile Linking", "Verify & Earn at tasknest.name.ng"],
  ["GoldMailer Sign Up", "UNIFIED EARNER IDENTITY", "GoldMailer Sign Up Unlocks Full Marketplace", "Sign In Now - tasknest.name.ng"],
  ["Withdraw & Deposit", "TIRED OF SLOW PAYOUTS?", "24h Withdrawals via Paystack & Crypto", "Cash Out at tasknest.name.ng"],
  ["Withdraw & Deposit", "YOUR EARNINGS YOUR WAY", "Link Bank Account or Withdraw USDT", "Get Paid Fast - tasknest.name.ng"],
  ["Withdraw & Deposit", "NEED INSTANT AD FUNDING?", "Deposit With Card, Bank or NOWPayments", "Fund Ads Wallet - tasknest.name.ng"],
  ["Withdraw & Deposit", "CLEAR WALLET & LEDGER", "Live Local Rates + Full Tx History", "Check Wallet - tasknest.name.ng"],
  ["Withdraw & Deposit", "BUILT FOR GLOBAL USERS", "Auto Currency Conversion in Real Time", "Deposit & Withdraw - tasknest.name.ng"],
  ["Surveys & Tasks", "MAKE OPINIONS PAY CASH", "CPX Research & Prime Surveys Live 24/7", "Start Surveys - tasknest.name.ng"],
  ["Surveys & Tasks", "TURN MINUTES INTO MONEY", "Microjobs, App Tests & Social Follows", "Complete Tasks - tasknest.name.ng"],
  ["Surveys & Tasks", "FAST AI PROOF CHECKS", "Upload Proof Screenshot & Get Approved", "Browse Feed - tasknest.name.ng"],
  ["Surveys & Tasks", "BOOST PAYOUTS WITH SOCIALS", "Verify Instagram, TikTok, YouTube & X", "Link Profile - tasknest.name.ng"],
  ["Surveys & Tasks", "INSTANT NEW SURVEY ALERTS", "Push + Email Notifications Keep You First", "Enable Alerts - tasknest.name.ng"],
  ["Post Tasks & Jobs", "NEED REAL USER GROWTH?", "Post Paid Tasks Starting at $0.05 Each", "Launch Campaign - tasknest.name.ng"],
  ["Post Tasks & Jobs", "GET VERIFIED PROOF ONLY", "Review Worker Screenshots or Use Auto-AI", "Post Microjob - tasknest.name.ng"],
  ["Post Tasks & Jobs", "TRACK EVERY DOLLAR SPENT", "Live Advertiser Analysis & Progress Bars", "Open Analysis - tasknest.name.ng"],
  ["Post Tasks & Jobs", "DRIVE TRAFFIC TO YOUR LINK", "Discover Feed & Paid Task Promotions", "Advertise Now - tasknest.name.ng"],
  ["Post Tasks & Jobs", "FULL CAMPAIGN CONTROL", "Pause, Resume or Cancel Any Time", "Post Jobs at tasknest.name.ng"],
  ["AI Multi-Task Post", "POSTING 10 JOBS MANUALLY?", "Use AI Multi-Task & Microjob Generator", "Auto-Post With AI - tasknest.name.ng"],
  ["AI Multi-Task Post", "ONE PROMPT. 20 CAMPAIGNS.", "AI Writes Titles, Steps & Proof Rules", "Try AI Studio - tasknest.name.ng"],
  ["AI Multi-Task Post", "SCALE FASTER WITH AUTOMATION", "Launch Multi-Platform Tasks in Seconds", "Start AI Batch - tasknest.name.ng"],
  ["AI Multi-Task Post", "SMART BUDGET BREAKDOWN", "See Exact Worker Cost Before Publishing", "Publish Now - tasknest.name.ng"],
  ["AI Multi-Task Post", "GROW ON AUTOPILOT", "AI Multi-Job Posting Built Into TaskNest", "Advertise at tasknest.name.ng"],
  ["TaskNest Ecosystem", "INVITE FRIENDS. EARN MORE.", "Share Referral Link Across WhatsApp", "Get Your Link - tasknest.name.ng"],
  ["TaskNest Ecosystem", "CARRY TASKNEST EVERYWHERE", "Download App + Push Alerts + Live Preview", "Download at tasknest.name.ng"],
  ["TaskNest Ecosystem", "DISCOVER & COIN EXCHANGE", "Earn Coins, Promote Posts & Track Crypto", "Explore Hub - tasknest.name.ng"],
  ["TaskNest Ecosystem", "ALL-IN-ONE EARNING PLATFORM", "Sign Up, Work, Post AI Jobs & Cash Out", "Join Today - tasknest.name.ng"],
];

function buildVideoArgs({ outPath, duration, style, topic, headline, subline, extra, cta, paletteIndex }) {
  const pal = PALETTES[paletteIndex % PALETTES.length];
  const tTopic = safeText(topic).toUpperCase();
  const tHead = safeText(headline);
  const tSub = safeText(subline);
  const tExtra = safeText(extra);
  const tCta = safeText(cta);

  let filters = [];
  if (style === "10s-virtual") {
    filters = [
      `drawbox=x=36:y=84:w=648:h=1112:color=${pal.card}@0.92:t=fill`,
      `drawbox=x=36:y=84:w=648:h=1112:color=${pal.accent}@0.65:t=3`,
      // Animated moving glow bar across top card
      `drawbox=x='36+mod(t*220\\,460)':y=84:w=188:h=8:color=${pal.accent}:t=fill`,
      // Top badge pill
      `drawbox=x=110:y=155:w=500:h=58:color=${pal.accent}@0.18:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tTopic}':fontcolor=${pal.accent}:fontsize=26:x=(w-text_w)/2:y=172`,
      // Main animated Brand & Headline
      `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST':fontcolor=white:fontsize=62:x=(w-text_w)/2:y=295`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=${pal.accent}:fontsize=42:x=(w-text_w)/2:y=430`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tSub}':fontcolor=white:fontsize=34:x=(w-text_w)/2:y=560`,
      `drawtext=fontfile=${FONT_REG}:text='${tExtra}':fontcolor=0xd4d4d8:fontsize=27:x=(w-text_w)/2:y=650`,
      // Animated CTA pill
      `drawbox=x=86:y=920:w=548:h=102:color=${pal.accent}:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tCta}':fontcolor=${pal.pillText}:fontsize=30:x=(w-text_w)/2:y=956`,
      // Bottom 10s progress bar
      `drawbox=x=36:y=1186:w='648*t/${duration}':h=10:color=${pal.accent}:t=fill`,
    ];
  } else if (style === "20s-still") {
    const parts = tExtra.split("|").map((s) => s.trim()).filter(Boolean);
    const b1 = safeText(parts[0] || "Fast Onboarding & Real Rewards");
    const b2 = safeText(parts[1] || "Instant Verification & Tracking");
    const b3 = safeText(parts[2] || "Available Worldwide 24/7");
    filters = [
      `drawbox=x=40:y=72:w=640:h=1136:color=${pal.card}:t=fill`,
      `drawbox=x=40:y=72:w=640:h=1136:color=${pal.accent}@0.8:t=4`,
      `drawbox=x=40:y=72:w=640:h=130:color=${pal.accent}@0.14:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST OFFICIAL AD':fontcolor=${pal.accent}:fontsize=24:x=(w-text_w)/2:y=102`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tTopic}':fontcolor=white:fontsize=26:x=(w-text_w)/2:y=142`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=${pal.accent}:fontsize=40:x=(w-text_w)/2:y=275`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tSub}':fontcolor=white:fontsize=31:x=(w-text_w)/2:y=355`,
      // 3 crisp still-ad benefit cards
      `drawbox=x=76:y=460:w=568:h=104:color=${pal.bg}:t=fill`,
      `drawbox=x=76:y=460:w=8:h=104:color=${pal.accent}:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='${b1}':fontcolor=white:fontsize=25:x=108:y=498`,
      `drawbox=x=76:y=592:w=568:h=104:color=${pal.bg}:t=fill`,
      `drawbox=x=76:y=592:w=8:h=104:color=${pal.accent}:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='${b2}':fontcolor=white:fontsize=25:x=108:y=630`,
      `drawbox=x=76:y=724:w=568:h=104:color=${pal.bg}:t=fill`,
      `drawbox=x=76:y=724:w=8:h=104:color=${pal.accent}:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='${b3}':fontcolor=white:fontsize=25:x=108:y=762`,
      // Still CTA footer
      `drawbox=x=76:y=920:w=568:h=112:color=${pal.accent}:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tCta}':fontcolor=${pal.pillText}:fontsize=30:x=(w-text_w)/2:y=960`,
      `drawtext=fontfile=${FONT_REG}:text='STILL AD FORMAT  |  20 SEC PROMO':fontcolor=0xa1a1aa:fontsize=20:x=(w-text_w)/2:y=1120`,
    ];
  } else {
    // 30s 3-scene story video: Scene 1 (0-10s Hook), Scene 2 (10-20s Solution), Scene 3 (20-30s CTA)
    filters = [
      `drawbox=x=36:y=84:w=648:h=1112:color=${pal.card}@0.95:t=fill`,
      `drawbox=x=36:y=84:w=648:h=1112:color=${pal.accent}@0.7:t=3`,
      `drawbox=x=120:y=145:w=480:h=54:color=${pal.accent}@0.2:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST  -  ${tTopic}':fontcolor=${pal.accent}:fontsize=24:x=(w-text_w)/2:y=160`,
      // Scene 1 (0-10s)
      `drawtext=fontfile=${FONT_BOLD}:text='STEP 1 OF 3':fontcolor=0xa1a1aa:fontsize=24:x=(w-text_w)/2:y=310:enable='between(t,0,10)'`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=white:fontsize=44:x=(w-text_w)/2:y=460:enable='between(t,0,10)'`,
      `drawtext=fontfile=${FONT_REG}:text='Built for earners and advertisers worldwide':fontcolor=0xd4d4d8:fontsize=26:x=(w-text_w)/2:y=560:enable='between(t,0,10)'`,
      // Scene 2 (10-20s)
      `drawtext=fontfile=${FONT_BOLD}:text='HOW TASKNEST WORKS':fontcolor=${pal.accent}:fontsize=26:x=(w-text_w)/2:y=310:enable='between(t,10,20)'`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tSub}':fontcolor=white:fontsize=36:x=(w-text_w)/2:y=460:enable='between(t,10,20)'`,
      `drawtext=fontfile=${FONT_REG}:text='Fast, transparent & verified on TaskNest':fontcolor=0xd4d4d8:fontsize=26:x=(w-text_w)/2:y=560:enable='between(t,10,20)'`,
      // Scene 3 (20-30s)
      `drawtext=fontfile=${FONT_BOLD}:text='START NOW ON TASKNEST':fontcolor=${pal.accent}:fontsize=32:x=(w-text_w)/2:y=340:enable='between(t,20,30.5)'`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=white:fontsize=36:x=(w-text_w)/2:y=460:enable='between(t,20,30.5)'`,
      `drawtext=fontfile=${FONT_REG}:text='24/7 Active Platform  |  Instant Tools':fontcolor=0xd4d4d8:fontsize=26:x=(w-text_w)/2:y=560:enable='between(t,20,30.5)'`,
      // Persistent Bottom CTA Card
      `drawbox=x=86:y=920:w=548:h=102:color=${pal.accent}:t=fill`,
      `drawtext=fontfile=${FONT_BOLD}:text='${tCta}':fontcolor=${pal.pillText}:fontsize=30:x=(w-text_w)/2:y=956`,
      // Progress bar
      `drawbox=x=36:y=1186:w='648*t/${duration}':h=10:color=${pal.accent}:t=fill`,
    ];
  }

  const freq = style === "10s-virtual" ? 523 : style === "20s-still" ? 392 : 440;
  return [
    "-y",
    "-f", "lavfi", "-i", `color=c=${pal.bg}:s=720x1280:d=${duration}:r=15`,
    "-f", "lavfi", "-i", `sine=frequency=${freq}:duration=${duration}`,
    "-vf", filters.join(","),
    "-af", "volume=0.03,afade=t=in:st=0:d=0.4,afade=t=out:st=" + (duration - 0.5) + ":d=0.5",
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", "-shortest",
    outPath,
  ];
}

function buildCatalog() {
  const items = [];

  TEN_SECOND_SLOTS.forEach((slot, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const filename = `tn-10s-${num}.mp4`;
    items.push({
      id: `tn-10s-${num}`,
      filename,
      title: `${slot[1]} (#${num})`,
      topic: slot[0],
      durationSeconds: 10,
      style: "10s-virtual",
      styleLabel: "10s Virtual Ad",
      headline: slot[1],
      subline: slot[2],
      extra: slot[3],
      cta: slot[4],
      paletteIndex: idx,
    });
  });

  TWENTY_SECOND_STILL_SLOTS.forEach((slot, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const filename = `tn-20s-${num}.mp4`;
    items.push({
      id: `tn-20s-${num}`,
      filename,
      title: `${slot[1]} (#${num})`,
      topic: slot[0],
      durationSeconds: 20,
      style: "20s-still",
      styleLabel: "20s Still Ad",
      headline: slot[1],
      subline: slot[2],
      extra: slot[3],
      cta: slot[4],
      paletteIndex: idx + 1,
    });
  });

  THIRTY_SECOND_STORY_SLOTS.forEach((slot, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const filename = `tn-30s-${num}.mp4`;
    items.push({
      id: `tn-30s-${num}`,
      filename,
      title: `${slot[1]} (#${num})`,
      topic: slot[0],
      durationSeconds: 30,
      style: "30s-story",
      styleLabel: "30s Story Ad",
      headline: slot[1],
      subline: slot[2],
      extra: slot[3],
      cta: slot[3],
      paletteIndex: idx + 2,
    });
  });

  return items;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const testFile = path.join(OUT_DIR, "test-sample.mp4");
  if (fs.existsSync(testFile)) fs.unlinkSync(testFile);

  const items = buildCatalog();
  console.log(`Generating ${items.length} TaskNest ad videos into ${OUT_DIR}...`);

  const concurrency = 4;
  let completed = 0;

  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (item) => {
        const outPath = path.join(OUT_DIR, item.filename);
        const args = buildVideoArgs({
          outPath,
          duration: item.durationSeconds,
          style: item.style,
          topic: item.topic,
          headline: item.headline,
          subline: item.subline,
          extra: item.extra,
          cta: item.cta,
          paletteIndex: item.paletteIndex,
        });
        await execFileAsync("ffmpeg", args, { maxBuffer: 1024 * 1024 });
        const stat = fs.statSync(outPath);
        item.sizeBytes = stat.size;
        item.url = `/promo-videos/${item.filename}`;
        completed += 1;
      })
    );
    if (completed % 20 === 0 || completed === items.length) {
      console.log(`Progress: ${completed}/${items.length} videos rendered`);
    }
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "catalog.json"),
    JSON.stringify(items, null, 2),
    "utf-8"
  );
  console.log(`Done! ${items.length} videos + catalog.json saved.`);
}

main().catch((err) => {
  console.error("Video generation failed:", err);
  process.exit(1);
});
