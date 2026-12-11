import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { AUDIO_CACHE_DIR, ensureMusicBed, prefetchVoices, renderAudioMix } from "./ad-audio-engine.mjs";

const execFileAsync = promisify(execFile);

const OUT_DIR = path.resolve(process.cwd(), "artifacts/gold-mailer/public/promo-videos");
const ASSETS_CACHE = path.resolve(process.cwd(), "scripts/ad-assets/cache");
const TEMP_DIR = path.join(AUDIO_CACHE_DIR, "tmp");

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

const PRESENTERS = [
  { key: "man", name: "Daniel", label: "Man - Daniel", base: "man_presenter" },
  { key: "woman", name: "Amaka", label: "Woman - Amaka", base: "woman_presenter" },
  { key: "boy", name: "Tobi", label: "Boy - Tobi", base: "boy_presenter" },
  { key: "girl", name: "Zara", label: "Girl - Zara", base: "girl_presenter" },
];
const ADV_MAN = { key: "adv", name: "David", label: "Man - David", base: "advertiser_man" };

function pickPresenter(index, topic) {
  const mod = index % 4;
  if (mod === 0 && (topic === "Post Tasks & Jobs" || topic === "AI Multi-Task Post") && index % 8 === 4) {
    return ADV_MAN;
  }
  return PRESENTERS[mod];
}

function pickScreenKey(topic, idx) {
  if (topic === "TaskNest Sign Up" || topic === "GoldMailer Sign Up") return idx % 3 === 2 ? "ui_home" : "ui_signup";
  if (topic === "Withdraw & Deposit") return "ui_wallet";
  if (topic === "Surveys & Tasks") return idx % 4 === 3 ? "ui_home" : "ui_surveys_tasks";
  if (topic === "Post Tasks & Jobs" || topic === "AI Multi-Task Post") return "ui_ai_post";
  if (topic === "TaskNest Ecosystem") return idx % 3 === 2 ? "ui_home" : "ui_ecosystem";
  return "ui_home";
}

const MUSIC_STYLES = ["pop", "afro", "sunny", "uplift"];
const PALETTES = [
  { bg: "0x081510", accent: "0x00ff88", pillText: "0x04120c" },
  { bg: "0x0b1322", accent: "0x38bdf8", pillText: "0x05101d" },
  { bg: "0x171206", accent: "0xfbbf24", pillText: "0x171002" },
  { bg: "0x140c21", accent: "0xc084fc", pillText: "0x140821" },
];

const TEN_SECOND_SLOTS = [
  ["TaskNest Sign Up", "TASKNEST FREE SIGN UP", "Join Free in 30 Seconds", "No fees. Earn daily anywhere.", "Sign Up - tasknest.name.ng", "Hey! Ready to earn online daily? Join TaskNest free in thirty seconds at tasknest.name.ng and start earning right away!"],
  ["TaskNest Sign Up", "TURN TIME INTO CASH", "Create Free TaskNest Account", "540+ daily tasks and surveys.", "Join Free - tasknest.name.ng", "Turn spare minutes into real cash on TaskNest! Create your free account today and unlock hundreds of tasks and surveys."],
  ["TaskNest Sign Up", "ZERO FEES TO START", "Fast Free Onboarding", "Register and start earning today.", "Start Now - tasknest.name.ng", "Zero fees needed to start! Sign up on TaskNest right now and start completing real paying tasks from your phone."],
  ["TaskNest Sign Up", "GLOBAL EARNER HUB", "TaskNest Works Everywhere", "Android, iOS and web browser.", "Register - tasknest.name.ng", "From any country on Android, iOS, or web, TaskNest connects you to paid surveys and microjobs every single day."],
  ["TaskNest Sign Up", "VERIFY & EARN FAST", "Instant Dashboard Access", "Earners and advertisers welcome.", "Join Today - tasknest.name.ng", "Verify your email in seconds on TaskNest and unlock daily rewards or launch ads for your brand in one place!"],
  ["GoldMailer Sign Up", "GOLDMAILER QUICK SYNC", "One-Tap OAuth Sign Up", "Connect GoldMailer to TaskNest.", "Connect - tasknest.name.ng", "Already use GoldMailer? Tap continue with GoldMailer on TaskNest to link your profile and start earning instantly!"],
  ["GoldMailer Sign Up", "SYNC WITH GOLDMAILER", "Seamless 1-Click Login", "Instant wallet and profile sync.", "Sign In - tasknest.name.ng", "GoldMailer users get instant one-click sync into TaskNest! Access paid surveys, tasks, and ad tools right away."],
  ["GoldMailer Sign Up", "GOLDMAILER + TASKNEST", "Dual Account Power", "Verify once for full marketplace.", "Try Now - tasknest.name.ng", "Combine GoldMailer and TaskNest for seamless onboarding, instant wallet tracking, and fast campaign access!"],
  ["GoldMailer Sign Up", "3-PROVIDER BACKUP OTP", "Reliable 6-Digit Email Code", "Fast GoldMailer verification.", "Join - tasknest.name.ng", "Never wait on sign up codes! TaskNest delivers instant GoldMailer verification codes so you get straight to earning."],
  ["Withdraw & Deposit", "24H FAST WITHDRAWALS", "Cash Out Bank or Crypto", "Paystack bank & USDT payouts.", "Withdraw - tasknest.name.ng", "Love fast payouts? Withdraw your TaskNest earnings in twenty four hours via Paystack bank transfer or instant USDT crypto!"],
  ["Withdraw & Deposit", "INSTANT CRYPTO PAYOUT", "NOWPayments Auto Settlement", "Withdraw USDT, BTC or LTC fast.", "Cash Out - tasknest.name.ng", "Cash out your TaskNest balance directly in USDT or crypto via NOWPayments with clear transparent transaction logs!"],
  ["Withdraw & Deposit", "DIRECT BANK PAYOUT", "Link Your Local Bank Once", "Fast Paystack bank transfers.", "Get Paid - tasknest.name.ng", "Link your bank account inside TaskNest and withdraw straight to your local bank through Paystack in minutes!"],
  ["Withdraw & Deposit", "FUND ADS IN SECONDS", "Instant Advertising Deposit", "Top up via Card, Bank or Crypto.", "Deposit - tasknest.name.ng", "Need to promote your business? Fund your TaskNest advertising wallet in seconds with card, bank, or crypto."],
  ["Withdraw & Deposit", "DUAL WALLET SYSTEM", "Separate Earnings & Ads", "Withdraw cash or boost ads.", "Manage - tasknest.name.ng", "TaskNest gives you two clear wallets — one for daily task cashouts and one to power your advertising campaigns!"],
  ["Withdraw & Deposit", "TRANSPARENT LEDGER", "Track Every Transaction", "Real-time deposit and payout log.", "View Wallet - tasknest.name.ng", "Check every deposit, task credit, and payout live inside the TaskNest wallet ledger anytime you log in!"],
  ["Withdraw & Deposit", "LIVE CURRENCY RATES", "NGN, USD & Global Support", "Real-time balance conversion.", "Check Wallet - tasknest.name.ng", "View your TaskNest wallet balance in US dollars or local currency with live exchange conversion built right in."],
  ["Surveys & Tasks", "PAID SURVEYS DAILY", "CPX & TheoremReach Live", "Tap Start Offerwall and earn.", "Take Surveys - tasknest.name.ng", "Tap Start Offerwall on TaskNest Surveys to unlock paid CPX Research and TheoremReach surveys synced around the clock!"],
  ["Surveys & Tasks", "COMPLETE MICROJOBS", "Social Follow & App Tasks", "Follow, screenshot & earn cash.", "Earn Now - tasknest.name.ng", "Follow creators, watch clips, upload screenshot proof, and watch your TaskNest earnings balance grow fast!"],
  ["Surveys & Tasks", "540+ TASKS DAILY", "Simple Clear Instructions", "Fast approved submissions pay.", "Browse Tasks - tasknest.name.ng", "Over five hundred fresh daily tasks are waiting on TaskNest right now. Pick a job, finish steps, and get paid!"],
  ["Surveys & Tasks", "HIGH-PAYING SURVEYS", "Instant Survey Cash Credits", "New opinion surveys all day.", "Start Survey - tasknest.name.ng", "Get paid for sharing your everyday opinions on TaskNest! High-paying surveys credit directly to your earnings wallet."],
  ["Surveys & Tasks", "SOCIAL TASK REWARDS", "IG, TikTok, YouTube & X Jobs", "Link verified socials to earn more.", "Link Socials - tasknest.name.ng", "Link your Instagram, TikTok, YouTube, and X handles on TaskNest to unlock higher paying brand engagement jobs!"],
  ["Surveys & Tasks", "AI PROOF VERIFICATION", "Fast Automatic Approvals", "Upload screenshot proof in 1 tap.", "Work Now - tasknest.name.ng", "Upload your screenshot and TaskNest AI checks your proof in seconds so you get approved and paid even faster!"],
  ["Surveys & Tasks", "EARN FROM YOUR PHONE", "Work Anytime Anywhere", "Flexible daily mobile income.", "Open App - tasknest.name.ng", "All you need is your smartphone! Open TaskNest anytime to knock out quick surveys and social tasks daily."],
  ["Surveys & Tasks", "INSTANT SURVEY ALERTS", "Push & Email Notifications", "Be first on hot new offers.", "Enable Alerts - tasknest.name.ng", "Turn on TaskNest push notifications so you never miss high-paying surveys and fresh daily microjobs!"],
  ["Post Tasks & Jobs", "POST TASKS IN MINUTES", "Reach Real Workers Fast", "Launch ads from 5 cents/task.", "Post Task - tasknest.name.ng", "Want real people promoting your brand? Post paid tasks on TaskNest starting at just five cents per worker!"],
  ["Post Tasks & Jobs", "HIRE VERIFIED WORKERS", "Screenshot & AI Proof Check", "Pay only for finished jobs.", "Advertise - tasknest.name.ng", "On TaskNest, every worker submits real screenshot proof checked by AI, so you only pay for completed results!"],
  ["Post Tasks & Jobs", "GROW SOCIAL CHANNELS", "TikTok, IG, YouTube & X", "Real engagement from active users.", "Launch Ads - tasknest.name.ng", "Grow your YouTube, TikTok, Instagram, and X channels fast with verified human engagement on TaskNest!"],
  ["Post Tasks & Jobs", "CUSTOM MICROJOBS", "Step-by-Step Instructions", "Control budget and worker speed.", "Post Microjob - tasknest.name.ng", "Set your exact steps, upload instructions, and daily worker limits inside the TaskNest Advertiser studio!"],
  ["Post Tasks & Jobs", "ADVERTISER ANALYTICS", "Live Campaign Tracking", "Real completion and spend metrics.", "View Analysis - tasknest.name.ng", "Track every submission, completion bar, and budget dollar live in the TaskNest Advertiser analysis dashboard!"],
  ["Post Tasks & Jobs", "BOOST WEBSITE CLICKS", "Promote Links in Discover", "Drive traffic from active users.", "Promote Now - tasknest.name.ng", "Promote your website or landing page inside the TaskNest Discover feed and watch targeted traffic flow in!"],
  ["AI Multi-Task Post", "AI MULTI-TASK STUDIO", "Post 10+ Jobs From 1 Prompt", "AI writes titles & proofs for you.", "Try AI Post - tasknest.name.ng", "Stop creating campaigns one by one! Describe your goal and TaskNest AI builds ten ready-to-launch jobs automatically!"],
  ["AI Multi-Task Post", "SMART AI JOB BUILDER", "Batch Tasks & Microjobs", "Describe your goal, AI builds all.", "Auto Post - tasknest.name.ng", "Just type what you want to grow and TaskNest AI drafts tasks, microjobs, and proof requirements in seconds!"],
  ["AI Multi-Task Post", "SAVE HOURS WITH AI", "Generate Multi-Job Packs", "Scale growth ads effortlessly.", "Launch AI - tasknest.name.ng", "Save hours of campaign setup! Use TaskNest AI Multi-Task Post to launch complete multi-platform job batches fast."],
  ["AI Multi-Task Post", "ONE PROMPT FULL FUNNEL", "AI Pricing & Proof Rules", "See exact cost before launch.", "Create Now - tasknest.name.ng", "One prompt generates your entire social funnel on TaskNest with transparent per-task pricing before you publish!"],
  ["AI Multi-Task Post", "AUTO-POST MULTIPLE JOBS", "Publish Whole Campaigns Fast", "Verified real worker fulfillment.", "Post With AI - tasknest.name.ng", "Auto-post multiple tasks and microjobs together with AI on TaskNest and get instant worker submissions!"],
  ["AI Multi-Task Post", "BULK GROWTH ENGINE", "YouTube, IG, X & Telegram", "Grow everywhere simultaneously.", "Scale Today - tasknest.name.ng", "Grow your YouTube, Instagram, X, and Telegram all in one click using the TaskNest AI Multi-Task launcher!"],
  ["TaskNest Ecosystem", "INVITE & EARN BONUS", "Share Your Referral Link", "Earn when friends join TaskNest.", "Invite - tasknest.name.ng", "Share your personal TaskNest referral link on WhatsApp and earn extra bonus rewards whenever friends join and work!"],
  ["TaskNest Ecosystem", "DOWNLOAD TASKNEST APP", "Always Active 24h Mobile App", "APK + Push Alerts for new tasks.", "Get App - tasknest.name.ng", "Download the TaskNest mobile app and enable push alerts so your earning feed stays active twenty four hours a day!"],
  ["TaskNest Ecosystem", "DISCOVER COIN EXCHANGE", "Earn & Trade Discover Coins", "Boost links or swap ad credits.", "Discover - tasknest.name.ng", "Collect Discover coins daily on TaskNest to boost your own links or convert into extra platform power!"],
  ["TaskNest Ecosystem", "24/7 LIVE SUPPORT", "Real In-App Help Desk", "Fast support tickets & live chat.", "Visit tasknest.name.ng", "Need help anytime? TaskNest offers twenty four seven in-app live chat and ticket support at tasknest.name.ng!"],
];

const TWENTY_SECOND_STILL_SLOTS = [
  ["TaskNest Sign Up", "TASKNEST FREE ACCOUNT", "Earn Daily With Zero Fees", "Free 30-second signup | Instant task access | Global payouts", "Sign Up - tasknest.name.ng", "Looking for a reliable way to earn daily from your phone? TaskNest is completely free to sign up in thirty seconds. Just create your account, verify your email, and jump straight into over five hundred daily tasks and surveys at tasknest.name.ng!"],
  ["TaskNest Sign Up", "TURN SPARE TIME INTO CASH", "Join Thousands Active Daily", "Verified email login | Mobile friendly | Track live wallet", "Join Free - tasknest.name.ng", "Whether you have ten minutes between classes or an evening at home, TaskNest turns your free time into steady cash. Everything works smoothly right on your phone screen with clear real-time wallet tracking!"],
  ["TaskNest Sign Up", "ONE ACCOUNT TWO MODES", "Earner & Advertiser Modes", "Earn cash from jobs OR launch brand campaigns fast", "Create Account - tasknest.name.ng", "With a single TaskNest account, you get two full modes! Stay in Earnings mode to complete tasks and surveys, or switch to Advertising mode anytime to promote your brand and grow your channels."],
  ["GoldMailer Sign Up", "GOLDMAILER + TASKNEST SYNC", "1-Tap Secure Authorization", "GoldMailer one-tap login | Auto wallet sync | Zero hassle", "Connect - tasknest.name.ng", "Do you already have a GoldMailer account? Connecting to TaskNest takes just one tap! Your verified email syncs seamlessly so you skip long forms and enter the live marketplace immediately."],
  ["GoldMailer Sign Up", "FAST EMAIL VERIFICATION", "3-Provider Backup OTP System", "6-digit instant codes | Account guard | Quick login", "Register - tasknest.name.ng", "TaskNest uses a smart three-provider email delivery system so your GoldMailer verification code arrives within seconds. Verify once, stay logged in, and start earning safely."],
  ["GoldMailer Sign Up", "GOLDMAILER MEMBER PERKS", "Seamless Profile Linking", "Unified GoldMailer sign up | Dual wallets | Priority alerts", "Open App - tasknest.name.ng", "Connect GoldMailer with TaskNest today! Manage your earnings wallet, ad campaigns, and task notifications from one verified account built for speed."],
  ["Withdraw & Deposit", "24-HOUR PAYOUT PROMISE", "Bank Transfer or Crypto Cashout", "Paystack bank payouts | NOWPayments USDT | Live ledger", "Cash Out - tasknest.name.ng", "Earning online only matters when payouts are fast and reliable! On TaskNest, cash out your wallet within twenty four hours directly to your local bank via Paystack or choose instant USDT crypto via NOWPayments."],
  ["Withdraw & Deposit", "DIRECT LOCAL BANK PAYOUT", "Withdraw Straight to Bank", "Fast currency conversion | Clear fee summary | Live tracking", "Withdraw - tasknest.name.ng", "Link your bank details once inside TaskNest and withdraw cleanly to your local bank account. You always see exact exchange rates and transaction status right inside your ledger!"],
  ["Withdraw & Deposit", "CRYPTO WITHDRAWAL READY", "USDT, BTC & LTC Settlements", "NOWPayments verified | Zero guesswork | Track every hash", "Get Paid - tasknest.name.ng", "Prefer cryptocurrency payouts? TaskNest supports fast USDT TRC20, BEP20, and crypto withdrawals powered by NOWPayments — simple, transparent, and built for global earners."],
  ["Withdraw & Deposit", "FUND ADS IN SECONDS", "Advertising Wallet Top-Ups", "Card & Bank via Paystack | Crypto USDT | Instant credit", "Deposit Now - tasknest.name.ng", "Ready to launch a campaign on TaskNest? Top up your Advertising wallet in seconds using Paystack card, bank transfer, or NOWPayments crypto, and your balance updates instantly!"],
  ["Withdraw & Deposit", "MULTI-CURRENCY WALLET", "Live Local Exchange Display", "Real-time NGN & USD rates | Clear inflows & cashouts", "Check Wallet - tasknest.name.ng", "TaskNest automatically displays your earnings and advertising balances in live USD and local Naira rates so you always know exact values before depositing or cashing out."],
  ["Surveys & Tasks", "HIGH-PAYING PAID SURVEYS", "CPX Research & TheoremReach", "Tap Start Offerwall | Daily matched surveys | Instant credit", "Take Surveys - tasknest.name.ng", "Share your opinions and earn! Inside TaskNest Surveys, just tap Start Offerwall to access TheoremReach and CPX Research surveys matched to your profile with instant wallet credits."],
  ["Surveys & Tasks", "COMPLETE DAILY MICROJOBS", "Social, App & Content Tasks", "Simple clear steps | Screenshot proof | Fast payouts", "Browse Jobs - tasknest.name.ng", "From following a creator on TikTok to testing an app or reviewing a page, TaskNest microjobs list clear step-by-step instructions so anyone can finish in minutes and earn."],
  ["Surveys & Tasks", "VERIFIED SOCIAL EARNING", "Earn More With Linked Socials", "Link IG, TikTok, YouTube & X | Higher trust | More offers", "Link Socials - tasknest.name.ng", "Verify your Instagram, TikTok, YouTube, and X accounts on TaskNest to unlock premium social campaigns with higher payouts and priority worker access!"],
  ["Surveys & Tasks", "AI PROOF VERIFICATION", "Fast Automatic Screenshot Checks", "Upload proof in 1 tap | Instant AI verification | Quick credit", "Start Tasks - tasknest.name.ng", "No more waiting days for manual approval! Upload your task screenshot and TaskNest AI checks your proof right away for quick approval and faster payouts."],
  ["Surveys & Tasks", "NEVER MISS NEW SURVEYS", "Push & Email Task Alerts", "24h active feed | Hot survey notifications | Priority spots", "Enable Alerts - tasknest.name.ng", "High-paying surveys fill up quickly! Turn on TaskNest push notifications and email alerts so you are always first in line whenever new tasks drop."],
  ["Post Tasks & Jobs", "ADVERTISE ON TASKNEST", "Launch Paid Tasks From $0.05", "Real human workers | Custom worker count | Live analytics", "Post a Task - tasknest.name.ng", "Promoting an app, brand, or social channel? Post paid tasks on TaskNest starting from just five cents each and reach thousands of active, verified real people."],
  ["Post Tasks & Jobs", "CUSTOM MICROJOB STUDIO", "Control Every Worker Step", "Require screenshot proof | Auto or manual review | Pause anytime", "Post Microjob - tasknest.name.ng", "Create custom multi-step microjobs on TaskNest with exact instructions, proof screenshot rules, and complete pause or budget controls from your dashboard."],
  ["Post Tasks & Jobs", "GROW REAL ENGAGEMENT", "Followers, Views & App Installs", "Active global audience | Verified completions | Transparent spend", "Start Campaign - tasknest.name.ng", "Stop wasting ad budgets on fake bots! Get real views, authentic followers, genuine reviews, and verified app installs from active TaskNest earners."],
  ["Post Tasks & Jobs", "ADVERTISER ANALYSIS HUB", "Track Every Dollar & Click", "Deposits vs ad spend | Live progress bars | Submission stats", "Open Analysis - tasknest.name.ng", "Keep total visibility over your campaigns inside the TaskNest Advertiser Analysis screen — live completion bars, worker counts, and clear ROI tracking."],
  ["Post Tasks & Jobs", "DISCOVER TRAFFIC FEED", "Promote Links & Websites Daily", "Targeted human clicks | Ad balance or coins | Fast launch", "Open Discover - tasknest.name.ng", "Drive targeted clicks straight to your website, Telegram, or product page using the TaskNest Discover traffic feed in just two taps!"],
  ["AI Multi-Task Post", "AI MULTI-TASK LAUNCHER", "Generate 10+ Campaigns at Once", "One short prompt | AI writes steps & proofs | Instant batch", "Try AI Post - tasknest.name.ng", "Meet the TaskNest AI Multi-Task Launcher! Type one short prompt describing your marketing goal and watch AI write titles, steps, and proof rules for ten plus jobs at once."],
  ["AI Multi-Task Post", "SCALE BRANDS WITH AI", "Post 5 to 20 Jobs in 1 Click", "Smart pricing breakdown | Review before launch | Fast fill", "Launch AI - tasknest.name.ng", "Scale your business in half the time! Generate five to twenty customized tasks and microjobs in one click, check the exact total cost, and publish live immediately."],
  ["AI Multi-Task Post", "ZERO COPYWRITING NEEDED", "Clear AI Worker Instructions", "Fewer errors | Higher approval rate | Faster campaign results", "Use AI Studio - tasknest.name.ng", "Not sure how to write task rules? TaskNest AI crafts crystal-clear worker instructions and verification requirements so campaigns complete cleanly and accurately."],
  ["AI Multi-Task Post", "MULTI-PLATFORM AI PACKS", "YouTube, IG, X & Web Together", "Combined tasks & microjobs | Full growth funnel | Instant launch", "Build AI Pack - tasknest.name.ng", "Launch coordinated YouTube, Instagram, X, and website campaigns all from a single AI prompt inside TaskNest — smart growth built for busy creators!"],
  ["TaskNest Ecosystem", "INVITE & EARN REFERRALS", "Turn Your Network Into Rewards", "Unique invite link | Easy WhatsApp share | Passive bonuses", "Share Link - tasknest.name.ng", "Why earn alone? Copy your unique TaskNest referral link, share it with friends on WhatsApp or Telegram, and collect extra bonus rewards as your team grows!"],
  ["TaskNest Ecosystem", "TASKNEST MOBILE APP", "Android APK + 24h Push Alerts", "Always online | Instant task alerts | Live wallet access", "Download App - tasknest.name.ng", "Install the TaskNest Android app and keep instant push notifications turned on so your earning feed stays active twenty four hours a day!"],
  ["TaskNest Ecosystem", "TRY LIVE APP PREVIEW", "Experience TaskNest Firsthand", "Fast responsive mobile UI | Seamless sign in | Instant tools", "Preview App - tasknest.name.ng", "Explore the clean TaskNest interface right from your mobile browser or installed app — switch modes, check surveys, and track cashouts effortlessly."],
  ["TaskNest Ecosystem", "COIN EXCHANGE & STAKING", "Convert Coins & Watch Crypto", "Live market prices | Discover coins to ad boosts | Clear logs", "Explore Hub - tasknest.name.ng", "Earn Discover coins while browsing TaskNest, swap them for extra ad promotion power, and follow live crypto market rates right inside your dashboard!"],
  ["TaskNest Ecosystem", "24/7 SAFE MARKETPLACE", "Anti-Fraud Verified & Online", "IPQS protected | Verified payouts | 24/7 support chat", "Visit tasknest.name.ng", "Built with real anti-fraud protection and twenty four seven live customer support, TaskNest keeps earners rewarded and advertisers protected every day at tasknest.name.ng!"],
];

const THIRTY_SECOND_STORY_SLOTS = [
  ["TaskNest Sign Up", "WANT TO EARN ONLINE DAILY?", "Free 30s Sign Up + 540+ Daily Tasks", "Join Free - tasknest.name.ng", "Want a real platform where your daily online time actually pays off? Sign up free on TaskNest in thirty seconds! Inside your dashboard, browse hundreds of paid tasks, microjobs, and surveys with transparent rewards, then cash out straight to your bank or crypto. Visit tasknest.name.ng today!"],
  ["TaskNest Sign Up", "NO SKILLS OR FEES NEEDED", "Simple Social & Survey Jobs Daily", "Start Free - tasknest.name.ng", "No special degrees or upfront fees required to get started! On TaskNest, just verify your free account, open daily social tasks or quick opinion surveys on your phone, upload a simple screenshot proof, and watch your cash balance grow every single day!"],
  ["TaskNest Sign Up", "ONE PLATFORM TWO WORLDS", "Switch Between Earner & Ads Modes", "Create Account - tasknest.name.ng", "Most apps only do one thing — TaskNest gives you both worlds in one clean account! Earn daily in Earnings mode completing surveys and tasks, then flip to Advertising mode anytime to fund ads and promote your own brand worldwide!"],
  ["GoldMailer Sign Up", "ALREADY USE GOLDMAILER?", "1-Tap Account Sync & Fast Access", "Connect Now - tasknest.name.ng", "If you already use GoldMailer, getting onto TaskNest takes literally one tap! Select GoldMailer sign up, verify your instant email code, and your wallet and profile are immediately live across tasks, surveys, and advertiser tools at tasknest.name.ng!"],
  ["GoldMailer Sign Up", "FAST RELIABLE VERIFICATION", "3-Channel OTP + Instant Profile", "Verify & Earn - tasknest.name.ng", "Tired of sign up codes never arriving in your inbox? TaskNest powers GoldMailer authentication with a reliable three-provider email failover system so your verification code lands right on time and gets you straight to earning!"],
  ["GoldMailer Sign Up", "UNIFIED EARNER IDENTITY", "GoldMailer Unlocks Everything", "Sign In Free - tasknest.name.ng", "Connect your GoldMailer email once and unlock the complete TaskNest marketplace — dual wallets, high-paying CPX and TheoremReach surveys, daily microjobs, and AI ad launchers all synced in one secure place!"],
  ["Withdraw & Deposit", "TIRED OF SLOW PAYOUTS?", "24h Bank & Crypto Withdrawals", "Withdraw Now - tasknest.name.ng", "Nothing feels better than seeing your hard-earned balance hit your real bank or wallet fast! TaskNest processes payouts within twenty four hours through verified Paystack local bank transfers and instant NOWPayments USDT crypto settlements!"],
  ["Withdraw & Deposit", "YOUR EARNINGS YOUR WAY", "Link Bank or Withdraw Crypto", "Get Paid Fast - tasknest.name.ng", "Choose how you want to get paid on TaskNest! Link your bank account once for clean local currency transfers, or pick USDT TRC20, BEP20, and crypto payouts anytime — every transaction tracked live in your wallet history."],
  ["Withdraw & Deposit", "NEED INSTANT AD FUNDING?", "Deposit via Card, Bank or USDT", "Deposit Funds - tasknest.name.ng", "Launching an urgent promotion on TaskNest? Deposit directly into your Advertising wallet using Paystack card, bank transfer, or NOWPayments crypto! Your funds credit fast so your campaigns go live to workers right away."],
  ["Withdraw & Deposit", "CLEAR DUAL WALLET LEDGER", "Live Rates + Full Tx History", "Check Wallet - tasknest.name.ng", "Stay in complete control of your finances! TaskNest separates your Earnings wallet from your Advertising wallet, converts live USD and local Naira exchange rates automatically, and logs every deposit and payout cleanly."],
  ["Withdraw & Deposit", "BUILT FOR GLOBAL USERS", "Multi-Currency & Instant Tools", "Visit tasknest.name.ng", "Whether you are earning from Lagos, London, or Nairobi, TaskNest makes deposits and withdrawals effortless. Enjoy local currency visibility, trusted payment rails, and smooth mobile wallet management twenty four seven!"],
  ["Surveys & Tasks", "MAKE OPINIONS PAY CASH", "CPX & TheoremReach Live 24/7", "Start Surveys - tasknest.name.ng", "Your everyday opinions have real value! Head to the Surveys tab on TaskNest, tap Start Offerwall to open CPX Research or TheoremReach, answer quick mobile-friendly surveys, and get rewarded with cash directly to your wallet!"],
  ["Surveys & Tasks", "TURN MINUTES INTO MONEY", "540+ Microjobs & Social Tasks", "Earn Daily - tasknest.name.ng", "Spare five minutes? Open TaskNest Tasks and pick from social follows, video watches, app installs, and brand reviews. Follow the clear instructions, submit your screenshot proof, and collect steady daily payouts!"],
  ["Surveys & Tasks", "AI PROOF CHECKS IN SECONDS", "Fast Automated Proof Approval", "Work Smart - tasknest.name.ng", "Gone are the days of waiting forever for task reviews! When you upload your screenshot proof on TaskNest, smart AI checks the details in seconds so approved rewards hit your wallet faster than ever!"],
  ["Surveys & Tasks", "LINK SOCIALS EARN MORE", "Verify IG, TikTok, YouTube & X", "Link Profiles - tasknest.name.ng", "Pro tip for TaskNest earners: verify your Instagram, TikTok, YouTube, and X accounts in your profile! Verified social profiles unlock exclusive higher-paying campaigns and boost your daily income potential."],
  ["Surveys & Tasks", "NEVER MISS HOT OFFERS", "Push & Email Alerts Active 24h", "Enable Alerts - tasknest.name.ng", "The best paying surveys and tasks fill up fast! Enable TaskNest push notifications and email alerts so your phone pings the moment fresh surveys or high-reward microjobs drop."],
  ["Post Tasks & Jobs", "NEED REAL USER GROWTH?", "Post Tasks From Just $0.05 Each", "Post Task - tasknest.name.ng", "Trying to grow an app, YouTube channel, or business page? Post real tasks on TaskNest starting from just five cents each! Real human users follow your instructions, upload screenshot proof, and deliver genuine engagement."],
  ["Post Tasks & Jobs", "VERIFIED SCREENSHOT PROOF", "Pay Only For Real Completed Work", "Post Microjob - tasknest.name.ng", "Say goodbye to wasted ad spend! On TaskNest, workers must upload visual screenshot proof for every microjob, verified by AI or reviewed by you, guaranteeing real completed actions for every dollar you invest."],
  ["Post Tasks & Jobs", "TRACK EVERY CAMPAIGN LIVE", "Full Advertiser Analytics View", "Open Analysis - tasknest.name.ng", "Monitor your advertising performance in real time! From your TaskNest Advertiser Analysis screen, inspect live deposit versus ad spend bars, track completed submissions, and scale winning campaigns in one click."],
  ["Post Tasks & Jobs", "DRIVE TRAFFIC TO YOUR LINK", "Discover Feed + Paid Tasks", "Advertise - tasknest.name.ng", "Need fast visitors to your website, product offer, or social profile? Combine TaskNest paid microjobs with the Discover feed to put your link directly in front of thousands of active daily users!"],
  ["Post Tasks & Jobs", "FULL CAMPAIGN CONTROL", "Pause, Resume & Adjust Anytime", "Launch Ads - tasknest.name.ng", "You hold the steering wheel on TaskNest! Launch campaigns quickly, cap daily workers, pause or resume anytime with instant budget protection, and manage all jobs smoothly from mobile or desktop."],
  ["AI Multi-Task Post", "POSTING 10 JOBS MANUALLY?", "Use AI Multi-Task & Job Builder", "Try AI Post - tasknest.name.ng", "Still writing ten marketing tasks one by one? Save hours with the TaskNest AI Multi-Task and Microjob Post tool! Enter a single goal prompt and watch AI draft multiple campaigns, instructions, and proof checks automatically."],
  ["AI Multi-Task Post", "ONE PROMPT. 20 CAMPAIGNS.", "AI Writes Steps & Proof Rules", "Open AI Studio - tasknest.name.ng", "Imagine typing one sentence and instantly getting up to twenty custom tasks and microjobs ready to run! TaskNest AI builds every headline, worker instruction, and verification check in seconds at tasknest.name.ng."],
  ["AI Multi-Task Post", "SCALE FASTER WITH AI", "Multi-Platform Batch Campaigns", "Launch AI - tasknest.name.ng", "Grow across YouTube, Instagram, TikTok, X, and Telegram all at the same time! Use TaskNest AI Multi-Task Post to bundle multi-platform jobs together and get real worker submissions rolling in today."],
  ["AI Multi-Task Post", "SMART PRICING CALCULATOR", "Preview Exact Budget Before Launch", "Publish AI - tasknest.name.ng", "No hidden fees with TaskNest AI! Before you publish any AI-generated task batch, review the clean per-worker cost breakdown, edit any step if needed, and launch with complete budget confidence."],
  ["AI Multi-Task Post", "GROW ON AUTOPILOT", "Built-In AI Job Studio Inside App", "Advertise Now - tasknest.name.ng", "Whether you run a startup, store, or creator channel, TaskNest puts an AI campaign studio right inside your Advertiser dashboard so scaling authentic human engagement is finally effortless!"],
  ["TaskNest Ecosystem", "INVITE FRIENDS EARN MORE", "Share Referral Link on WhatsApp", "Invite Now - tasknest.name.ng", "Turn your social circle into extra earnings! Grab your personal referral link on TaskNest, share it across WhatsApp and friends, and collect extra bonus rewards every time new users join and earn."],
  ["TaskNest Ecosystem", "CARRY TASKNEST EVERYWHERE", "Android App + 24h Push Alerts", "Download App - tasknest.name.ng", "Stay connected twenty four hours a day! Download the TaskNest Android app or install the web app, keep push notifications switched on, and catch fresh surveys, tasks, and payouts wherever you go!"],
  ["TaskNest Ecosystem", "DISCOVER & COIN EXCHANGE", "Earn Coins, Boost Links & Trade", "Open Discover - tasknest.name.ng", "TaskNest is more than tasks — collect daily Discover coins, trade or convert credits to boost your own links, and track live crypto market trends all inside one sleek app!"],
  ["TaskNest Ecosystem", "ALL-IN-ONE EARN & ADS HUB", "Sign Up, Work, Post AI Jobs, Cash Out", "Visit tasknest.name.ng", "Sign up free, earn daily from surveys and microjobs, launch multi-task campaigns with AI, and withdraw to your bank or crypto in twenty four hours — welcome to TaskNest at tasknest.name.ng!"],
];

function buildCatalog() {
  const items = [];
  TEN_SECOND_SLOTS.forEach((slot, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const presenter = pickPresenter(idx, slot[0]);
    items.push({
      id: `tn-10s-${num}`,
      filename: `tn-10s-${num}.mp4`,
      title: `${slot[1]} (#${num})`,
      topic: slot[0],
      durationSeconds: 10,
      style: "10s-virtual",
      styleLabel: "10s Virtual Ad",
      presenter: presenter.label,
      presenterKey: presenter.key,
      presenterName: presenter.name,
      presenterBase: presenter.base,
      uiScreen: pickScreenKey(slot[0], idx),
      musicStyle: MUSIC_STYLES[idx % MUSIC_STYLES.length],
      headline: slot[1],
      subline: slot[2],
      extra: slot[3],
      cta: slot[4],
      spokenScript: slot[5],
      paletteIndex: idx,
    });
  });
  TWENTY_SECOND_STILL_SLOTS.forEach((slot, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const presenter = pickPresenter(idx + 1, slot[0]);
    items.push({
      id: `tn-20s-${num}`,
      filename: `tn-20s-${num}.mp4`,
      title: `${slot[1]} (#${num})`,
      topic: slot[0],
      durationSeconds: 20,
      style: "20s-still",
      styleLabel: "20s Still Ad",
      presenter: presenter.label,
      presenterKey: presenter.key,
      presenterName: presenter.name,
      presenterBase: presenter.base,
      uiScreen: pickScreenKey(slot[0], idx + 1),
      musicStyle: MUSIC_STYLES[(idx + 1) % MUSIC_STYLES.length],
      headline: slot[1],
      subline: slot[2],
      extra: slot[3],
      cta: slot[4],
      spokenScript: slot[5],
      paletteIndex: idx + 1,
    });
  });
  THIRTY_SECOND_STORY_SLOTS.forEach((slot, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const presenter = pickPresenter(idx + 2, slot[0]);
    items.push({
      id: `tn-30s-${num}`,
      filename: `tn-30s-${num}.mp4`,
      title: `${slot[1]} (#${num})`,
      topic: slot[0],
      durationSeconds: 30,
      style: "30s-story",
      styleLabel: "30s Story Ad",
      presenter: presenter.label,
      presenterKey: presenter.key,
      presenterName: presenter.name,
      presenterBase: presenter.base,
      uiScreen: pickScreenKey(slot[0], idx + 2),
      musicStyle: MUSIC_STYLES[(idx + 2) % MUSIC_STYLES.length],
      headline: slot[1],
      subline: slot[2],
      extra: slot[3],
      cta: slot[3],
      spokenScript: slot[4],
      paletteIndex: idx + 2,
    });
  });
  return items;
}

async function render10sVirtual(item, audioWav, outPath) {
  const pal = PALETTES[item.paletteIndex % PALETTES.length];
  const bgPath = path.join(ASSETS_CACHE, `bg-${item.presenterBase}.jpg`);
  const cardPath = path.join(ASSETS_CACHE, `card-${item.uiScreen}.png`);
  const gradPath = path.join(ASSETS_CACHE, "grad-720x1280.png");

  const tTopic = safeText(item.topic).toUpperCase();
  const tPres = safeText(item.presenter).toUpperCase();
  const tHead = safeText(item.headline);
  const tSub = safeText(item.subline);
  const tCta = safeText(item.cta);

  const filterComplex = [
    `[0:v][2:v]overlay=0:0[base]`,
    `[base][1:v]overlay=428:'460-14*sin(t*1.6)'[stage]`,
    `[stage]` +
      [
        `drawbox=x=24:y=26:w=352:h=46:color=0x06130e@0.88:t=fill`,
        `drawbox=x=24:y=26:w=352:h=46:color=${pal.accent}@0.65:t=2`,
        `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST - ${tTopic}':fontcolor=${pal.accent}:fontsize=17:x=40:y=41`,
        `drawbox=x=462:y=26:w=234:h=46:color=0x06130e@0.88:t=fill`,
        `drawbox=x=462:y=26:w=234:h=46:color=0xfbbf24@0.65:t=2`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tPres}':fontcolor=0xfbbf24:fontsize=17:x=478:y=41`,
        `drawbox=x=24:y=780:w=392:h=196:color=0x07140e@0.86:t=fill`,
        `drawbox=x=24:y=780:w=6:h=196:color=${pal.accent}:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=${pal.accent}:fontsize=23:x=42:y=808`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tSub}':fontcolor=white:fontsize=20:x=42:y=856`,
        `drawtext=fontfile=${FONT_REG}:text='Real Website Preview ->':fontcolor=0xa7f3d0:fontsize=18:x=42:y=924`,
        `drawbox=x=24:y=1120:w=672:h=86:color=${pal.accent}:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tCta}':fontcolor=${pal.pillText}:fontsize=30:x=(w-text_w)/2:y=1148`,
        `drawbox=x=24:y=1246:w='672*t/10':h=8:color=${pal.accent}:t=fill`,
      ].join(",") + `[outv]`,
  ].join(";");

  await execFileAsync(
    "ffmpeg",
    [
      "-y", "-nostdin",
      "-loop", "1", "-framerate", "12", "-t", "10", "-i", bgPath,
      "-loop", "1", "-framerate", "12", "-t", "10", "-i", cardPath,
      "-i", gradPath,
      "-i", audioWav,
      "-filter_complex", filterComplex,
      "-map", "[outv]", "-map", "3:a", "-t", "10",
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", "-shortest", outPath,
    ],
    { maxBuffer: 2 * 1024 * 1024 }
  );
}

async function render20sStill(item, audioWav, outPath) {
  const pal = PALETTES[item.paletteIndex % PALETTES.length];
  const splitPresPath = path.join(ASSETS_CACHE, `split-${item.presenterBase}.png`);
  const stillUiPath = path.join(ASSETS_CACHE, `stillcard-${item.uiScreen}.png`);

  const tTopic = safeText(item.topic).toUpperCase();
  const tPres = safeText(item.presenter).toUpperCase();
  const tHead = safeText(item.headline);
  const tSub = safeText(item.subline);
  const parts = safeText(item.extra).split("|").map((s) => s.trim()).filter(Boolean);
  const b1 = safeText(parts[0] || "Fast 30s Sign Up & Live Dashboard");
  const b2 = safeText(parts[1] || "Instant Verification & Tracking");
  const b3 = safeText(parts[2] || "24h Bank & USDT Crypto Payouts");
  const tCta = safeText(item.cta);

  const filterComplex = [
    `[0:v][1:v]overlay=22:258[p1]`,
    `[p1][2:v]overlay=352:258[p2]`,
    `[p2]` +
      [
        `drawbox=x=22:y=24:w=676:h=214:color=0x0d1f17@0.95:t=fill`,
        `drawbox=x=22:y=24:w=676:h=214:color=${pal.accent}@0.65:t=2`,
        `drawbox=x=40:y=42:w=336:h=34:color=${pal.accent}@0.18:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST - ${tTopic}':fontcolor=${pal.accent}:fontsize=16:x=54:y=51`,
        `drawbox=x=456:y=42:w=224:h=34:color=0xfbbf24@0.18:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tPres}':fontcolor=0xfbbf24:fontsize=16:x=472:y=51`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=white:fontsize=34:x=40:y=102`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tSub}':fontcolor=${pal.accent}:fontsize=22:x=40:y=158`,
        `drawtext=fontfile=${FONT_REG}:text='Real Human Presenter + Live Website Preview':fontcolor=0x9ca3af:fontsize=17:x=40:y=198`,
        `drawbox=x=22:y=890:w=676:h=168:color=0x0d1f17@0.95:t=fill`,
        `drawbox=x=22:y=890:w=8:h=168:color=${pal.accent}:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='+ ${b1}':fontcolor=white:fontsize=21:x=46:y=912`,
        `drawtext=fontfile=${FONT_BOLD}:text='+ ${b2}':fontcolor=0xd1fae5:fontsize=21:x=46:y=960`,
        `drawtext=fontfile=${FONT_BOLD}:text='+ ${b3}':fontcolor=0xfde68a:fontsize=21:x=46:y=1008`,
        `drawbox=x=22:y=1092:w=676:h=96:color=${pal.accent}:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tCta}':fontcolor=${pal.pillText}:fontsize=30:x=(w-text_w)/2:y=1124`,
        `drawtext=fontfile=${FONT_REG}:text='20 SEC STILL AD FORMAT - TASKNEST.NAME.NG':fontcolor=0x9ca3af:fontsize=17:x=(w-text_w)/2:y=1216`,
      ].join(",") + `[outv]`,
  ].join(";");

  await execFileAsync(
    "ffmpeg",
    [
      "-y", "-nostdin",
      "-f", "lavfi", "-i", `color=c=${pal.bg}:s=720x1280:d=20:r=8`,
      "-loop", "1", "-framerate", "8", "-t", "20", "-i", splitPresPath,
      "-loop", "1", "-framerate", "8", "-t", "20", "-i", stillUiPath,
      "-i", audioWav,
      "-filter_complex", filterComplex,
      "-map", "[outv]", "-map", "3:a", "-t", "20",
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", "-shortest", outPath,
    ],
    { maxBuffer: 2 * 1024 * 1024 }
  );
}

async function render30sStory(item, audioWav, outPath) {
  const pal = PALETTES[item.paletteIndex % PALETTES.length];
  const bgPresPath = path.join(ASSETS_CACHE, `bg-${item.presenterBase}.jpg`);
  const cardPath = path.join(ASSETS_CACHE, `card-${item.uiScreen}.png`);
  const fullUiPath = path.join(ASSETS_CACHE, `full-${item.uiScreen}.jpg`);
  const pipPath = path.join(ASSETS_CACHE, `pip-${item.presenterBase}.png`);
  const endBgPath = path.join(
    ASSETS_CACHE,
    item.paletteIndex % 2 === 0 ? "bg-team_celebration.jpg" : `bg-${item.presenterBase}.jpg`
  );
  const gradPath = path.join(ASSETS_CACHE, "grad-720x1280.png");

  const tTopic = safeText(item.topic).toUpperCase();
  const tPres = safeText(item.presenter).toUpperCase();
  const tHead = safeText(item.headline);
  const tSub = safeText(item.subline);
  const tCta = safeText(item.cta);

  const filterComplex = [
    `[0:v][6:v]overlay=0:0[s1g]`,
    `[s1g][1:v]overlay=428:'450-12*sin(t*1.6)'[s1card]`,
    `[s1card]` +
      [
        `drawbox=x=24:y=26:w=352:h=46:color=0x06130e@0.88:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST - ${tTopic}':fontcolor=${pal.accent}:fontsize=17:x=40:y=41`,
        `drawbox=x=462:y=26:w=234:h=46:color=0x06130e@0.88:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tPres}':fontcolor=0xfbbf24:fontsize=17:x=478:y=41`,
        `drawbox=x=24:y=860:w=392:h=186:color=0x07140e@0.88:t=fill`,
        `drawbox=x=24:y=860:w=6:h=186:color=${pal.accent}:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=white:fontsize=23:x=42:y=892`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tSub}':fontcolor=${pal.accent}:fontsize=19:x=42:y=944`,
        `drawtext=fontfile=${FONT_REG}:text='Real Preview Inside ->':fontcolor=0xd1fae5:fontsize=18:x=42:y=998`,
        `drawbox=x=24:y=1246:w='672*t/30':h=8:color=${pal.accent}:t=fill`,
        `setsar=1,format=yuv420p`,
      ].join(",") + `[v1]`,

    `[2:v][3:v]overlay=22:24[s2pip]`,
    `[s2pip]` +
      [
        `drawbox=x=224:y=56:w=472:h=82:color=0x0d2118@0.94:t=fill`,
        `drawbox=x=224:y=56:w=472:h=82:color=${pal.accent}@0.65:t=2`,
        `drawtext=fontfile=${FONT_BOLD}:text='LIVE WEBSITE PREVIEW - ${tPres}':fontcolor=${pal.accent}:fontsize=18:x=242:y=72`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tSub}':fontcolor=white:fontsize=22:x=242:y=102`,
        `drawbox=x=24:y=1112:w=672:h=84:color=0x0b1c14@0.95:t=fill`,
        `drawbox=x=24:y=1112:w=672:h=84:color=${pal.accent}@0.7:t=2`,
        `drawtext=fontfile=${FONT_BOLD}:text='Real TaskNest Interface - tasknest.name.ng':fontcolor=white:fontsize=24:x=(w-text_w)/2:y=1142`,
        `drawbox=x=24:y=1246:w='672*(9+t)/30':h=8:color=${pal.accent}:t=fill`,
        `setsar=1,format=yuv420p`,
      ].join(",") + `[v2]`,

    `[4:v][6:v]overlay=0:0[s3g]`,
    `[s3g]` +
      [
        `drawbox=x=24:y=26:w=310:h=46:color=0x06130e@0.86:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='START TODAY ON TASKNEST':fontcolor=${pal.accent}:fontsize=17:x=40:y=41`,
        `drawbox=x=24:y=930:w=672:h=136:color=0x07140e@0.9:t=fill`,
        `drawbox=x=24:y=930:w=672:h=136:color=${pal.accent}@0.6:t=2`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tHead}':fontcolor=white:fontsize=30:x=(w-text_w)/2:y=958`,
        `drawtext=fontfile=${FONT_REG}:text='${tSub}':fontcolor=0xd1fae5:fontsize=22:x=(w-text_w)/2:y=1012`,
        `drawbox=x=24:y=1100:w=672:h=96:color=${pal.accent}:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${tCta}':fontcolor=${pal.pillText}:fontsize=32:x=(w-text_w)/2:y=1132`,
        `drawbox=x=24:y=1246:w='672*(21+t)/30':h=8:color=${pal.accent}:t=fill`,
        `setsar=1,format=yuv420p`,
      ].join(",") + `[v3]`,

    `[v1][v2][v3]concat=n=3:v=1:a=0[outv]`,
  ].join(";");

  await execFileAsync(
    "ffmpeg",
    [
      "-y", "-nostdin",
      "-loop", "1", "-framerate", "12", "-t", "9", "-i", bgPresPath,
      "-loop", "1", "-framerate", "12", "-t", "9", "-i", cardPath,
      "-loop", "1", "-framerate", "12", "-t", "12", "-i", fullUiPath,
      "-loop", "1", "-framerate", "12", "-t", "12", "-i", pipPath,
      "-loop", "1", "-framerate", "12", "-t", "9", "-i", endBgPath,
      "-i", audioWav,
      "-i", gradPath,
      "-filter_complex", filterComplex,
      "-map", "[outv]", "-map", "5:a", "-t", "30",
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", "-shortest", outPath,
    ],
    { maxBuffer: 4 * 1024 * 1024 }
  );
}

async function renderOneVideo(item) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, item.filename);
  const wavPath = path.join(TEMP_DIR, `${item.id}.wav`);

  await renderAudioMix({
    id: item.id,
    presenterKey: item.presenterKey,
    spokenText: item.spokenScript,
    duration: item.durationSeconds,
    musicStyle: item.musicStyle,
    outWavPath: wavPath,
  });

  if (item.style === "10s-virtual") await render10sVirtual(item, wavPath, outPath);
  else if (item.style === "20s-still") await render20sStill(item, wavPath, outPath);
  else await render30sStory(item, wavPath, outPath);

  try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch {}
  return fs.statSync(outPath).size;
}

function writeFinalCatalog(items) {
  const output = items.map((item) => {
    const outPath = path.join(OUT_DIR, item.filename);
    const sizeBytes = fs.existsSync(outPath) ? fs.statSync(outPath).size : 0;
    return {
      id: item.id,
      filename: item.filename,
      title: item.title,
      topic: item.topic,
      durationSeconds: item.durationSeconds,
      style: item.style,
      styleLabel: item.styleLabel,
      presenter: item.presenter.replace(/-/g, "·"),
      presenterKey: item.presenterKey,
      presenterName: item.presenterName,
      uiScreen: item.uiScreen,
      headline: item.headline,
      subline: item.subline,
      extra: item.extra,
      cta: item.cta,
      sizeBytes,
      url: `/promo-videos/${item.filename}`,
    };
  });
  fs.writeFileSync(path.join(OUT_DIR, "catalog.json"), JSON.stringify(output, null, 2), "utf-8");
  console.log(`Saved catalog.json (${output.length} entries)`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  for (const ms of MUSIC_STYLES) ensureMusicBed(ms);

  const items = buildCatalog();
  if (process.argv.includes("--write-catalog")) {
    writeFinalCatalog(items);
    return;
  }

  let selected = items;
  if (process.argv.includes("--sample")) {
    selected = [items[0], items[40], items[70]];
  } else {
    const rangeArg = process.argv.find((a) => a.startsWith("--range="));
    if (rangeArg) {
      const [sStr, eStr] = rangeArg.replace("--range=", "").split("-");
      const s = Math.max(0, Number(sStr) || 0);
      const e = Math.min(items.length - 1, Number(eStr) ?? items.length - 1);
      selected = items.slice(s, e + 1);
    }
  }

  console.log(`Pre-fetching voiceovers for ${selected.length} ads...`);
  await prefetchVoices(selected, 8);

  console.log(`Rendering ${selected.length} realistic TaskNest ad videos...`);
  const concurrency = 4;
  let done = 0;

  for (let i = 0; i < selected.length; i += concurrency) {
    const batch = selected.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (item) => {
        const bytes = await renderOneVideo(item);
        done += 1;
        if (done % 10 === 0 || done === selected.length) {
          console.log(`Progress: ${done}/${selected.length} (${item.filename} ${(bytes / 1024).toFixed(0)} KB)`);
        }
      })
    );
  }

  if (!process.argv.includes("--sample") && (!process.argv.some((a) => a.startsWith("--range=")) || process.argv.includes("--catalog"))) {
    writeFinalCatalog(items);
  }
}

main().catch((err) => {
  console.error("Video generation failed:", err);
  process.exit(1);
});
