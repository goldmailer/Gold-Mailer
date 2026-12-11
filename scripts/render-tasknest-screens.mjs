import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const ASSETS_DIR = path.resolve(process.cwd(), "scripts/ad-assets");
const CACHE_DIR = path.join(ASSETS_DIR, "cache");
fs.mkdirSync(ASSETS_DIR, { recursive: true });
fs.mkdirSync(CACHE_DIR, { recursive: true });

const FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf";
const FONT_REG = fs.existsSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf")
  ? "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
  : FONT_BOLD;

// Exact generated presenter image paths
const PRESENTER_MAP = {
  "man_presenter.jpg": "src/assets/images/man_presenter_1796977036763.jpg",
  "woman_presenter.jpg": "src/assets/images/woman_presenter_1796977035610.jpg",
  "boy_presenter.jpg": "src/assets/images/boy_presenter_1796977035982.jpg",
  "girl_presenter.jpg": "src/assets/images/girl_presenter_1796977035898.jpg",
  "advertiser_man.jpg": "src/assets/images/advertiser_man_1796977037486.jpg",
  "team_celebration.jpg": "src/assets/images/team_celebration_1796977036922.jpg",
};

// Crop top natural portion for images with split/solid lower band so backdrop looks seamless
const PRESENTER_CROP = {
  "man_presenter.jpg": null,
  "woman_presenter.jpg": "100%x48%+0+0",
  "boy_presenter.jpg": null,
  "girl_presenter.jpg": "100%x82%+0+0",
  "advertiser_man.jpg": null,
  "team_celebration.jpg": "100%x68%+0+0",
};

for (const [destName, srcRel] of Object.entries(PRESENTER_MAP)) {
  const src = path.resolve(process.cwd(), srcRel);
  const dest = path.join(ASSETS_DIR, destName);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  }
}

class MvgBuilder {
  constructor() {
    this.cmds = [];
  }
  rect(x, y, w, h, r, fill, stroke = null, strokeWidth = 1) {
    this.cmds.push(stroke ? `stroke "${stroke}" stroke-width ${strokeWidth}` : `stroke none stroke-width 0`);
    this.cmds.push(`fill "${fill}"`);
    this.cmds.push(r > 0 ? `roundrectangle ${x},${y} ${x + w},${y + h} ${r},${r}` : `rectangle ${x},${y} ${x + w},${y + h}`);
    return this;
  }
  circle(cx, cy, r, fill, stroke = null, strokeWidth = 1) {
    this.cmds.push(stroke ? `stroke "${stroke}" stroke-width ${strokeWidth}` : `stroke none stroke-width 0`);
    this.cmds.push(`fill "${fill}"`);
    this.cmds.push(`circle ${cx},${cy} ${cx + r},${cy}`);
    return this;
  }
  text(x, y, str, { size = 16, bold = false, color = "#ffffff", align = "left" } = {}) {
    const clean = String(str || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const grav = align === "center" ? "North" : align === "right" ? "NorthEast" : "NorthWest";
    const font = bold ? FONT_BOLD : FONT_REG;
    this.cmds.push(`stroke none stroke-width 0`);
    this.cmds.push(`font "${font}"`);
    this.cmds.push(`font-size ${size}`);
    this.cmds.push(`fill "${color}"`);
    const offsetX = align === "center" ? Math.round(x - 270) : align === "right" ? Math.round(540 - x) : x;
    this.cmds.push(`gravity ${grav}`);
    this.cmds.push(`text ${offsetX},${y} "${clean}"`);
    this.cmds.push(`gravity NorthWest`);
    return this;
  }
  toString() {
    return this.cmds.join("\n");
  }
}

function buildPhoneScreen({ urlPath, modeBadge, activeBottom = "home", adsMode = false, drawBody }) {
  const m = new MvgBuilder();
  m.rect(0, 0, 540, 960, 0, "#07130e");
  m.rect(4, 4, 532, 952, 28, "#081510", "#1f3d2f", 3);

  m.rect(16, 16, 508, 48, 16, "#0e1d16", "#214233", 1.5);
  m.circle(40, 40, 6, "#00ff88");
  m.text(56, 30, `tasknest.name.ng${urlPath}`, { size: 17, bold: true, color: "#f3f4f6" });
  m.rect(402, 26, 112, 28, 12, "rgba(0,255,136,0.16)", "rgba(0,255,136,0.5)", 1);
  m.text(458, 33, "LIVE SITE", { size: 12, bold: true, color: "#00ff88", align: "center" });

  m.rect(16, 74, 508, 58, 14, "#0b1913", "#1b3629", 1);
  m.rect(28, 87, 34, 34, 9, "#00ff88");
  m.text(45, 95, "TN", { size: 16, bold: true, color: "#04120c", align: "center" });
  m.text(72, 86, "TaskNest", { size: 20, bold: true, color: "#ffffff" });
  m.text(72, 110, "Earn & Advertise Globally", { size: 12, color: "#86efac" });
  m.rect(368, 88, 144, 30, 10, "#132c21", "#00ff88", 1);
  m.text(440, 96, modeBadge, { size: 12, bold: true, color: "#00ff88", align: "center" });

  drawBody(m);

  m.rect(16, 882, 508, 66, 18, "#0a1712", "#1e3d2f", 1.5);
  const navItems = adsMode
    ? [
        { id: "profile", label: "Profile" },
        { id: "analysis", label: "Analysis" },
        { id: "home", label: "Home" },
        { id: "deposit", label: "Deposit" },
        { id: "tx", label: "History" },
      ]
    : [
        { id: "withdraw", label: "Withdraw" },
        { id: "profile", label: "Profile" },
        { id: "home", label: "Home" },
        { id: "tasks", label: "Tasks" },
        { id: "surveys", label: "Surveys" },
      ];

  navItems.forEach((n, idx) => {
    const cx = 66 + idx * 102;
    const isHome = n.id === "home";
    const isAct = n.id === activeBottom;
    if (isHome) {
      m.circle(cx, 906, 20, "#00ff88");
      m.rect(cx - 8, 901, 16, 12, 2, "#04120c");
      m.text(cx, 930, "Home", { size: 11, bold: true, color: "#00ff88", align: "center" });
    } else {
      const col = isAct ? "#00ff88" : "#9ca3af";
      m.circle(cx, 906, 6, "none", col, 2);
      m.text(cx, 926, n.label, { size: 12, bold: isAct, color: col, align: "center" });
    }
  });

  return m.toString();
}

const SCREEN_DEFS = {
  ui_home: buildPhoneScreen({
    urlPath: "/dashboard",
    modeBadge: "EARNINGS MODE",
    activeBottom: "home",
    drawBody: (m) => {
      m.rect(18, 146, 504, 164, 18, "#0e241b", "#00ff88", 1.5);
      m.text(36, 162, "AVAILABLE EARNINGS BALANCE", { size: 13, bold: true, color: "#86efac" });
      m.text(36, 186, "$142.80", { size: 42, bold: true, color: "#00ff88" });
      m.text(215, 202, "approx 228,480 NGN", { size: 17, bold: true, color: "#d1fae5" });
      m.rect(36, 248, 224, 44, 12, "#00ff88");
      m.text(148, 261, "Withdraw Cash", { size: 16, bold: true, color: "#04120c", align: "center" });
      m.rect(274, 248, 230, 44, 12, "#122c21", "#00ff88", 1);
      m.text(389, 261, "Switch to Ads Mode", { size: 15, bold: true, color: "#ffffff", align: "center" });

      m.rect(18, 326, 158, 86, 14, "#10211a", "#1f3e30", 1);
      m.text(32, 340, "TASKS OPEN", { size: 12, bold: true, color: "#9ca3af" });
      m.text(32, 366, "540+", { size: 28, bold: true, color: "#ffffff" });

      m.rect(191, 326, 158, 86, 14, "#10211a", "#1f3e30", 1);
      m.text(205, 340, "SURVEYS LIVE", { size: 12, bold: true, color: "#9ca3af" });
      m.text(205, 366, "CPX & Prime", { size: 22, bold: true, color: "#38bdf8" });

      m.rect(364, 326, 158, 86, 14, "#10211a", "#1f3e30", 1);
      m.text(378, 340, "PAYOUT TIME", { size: 12, bold: true, color: "#9ca3af" });
      m.text(378, 366, "< 24 Hours", { size: 22, bold: true, color: "#fbbf24" });

      m.text(22, 430, "HOT DAILY TASKS & SURVEYS", { size: 16, bold: true, color: "#ffffff" });

      m.rect(18, 458, 504, 96, 16, "#0e1e17", "#234435", 1);
      m.rect(34, 480, 52, 52, 12, "rgba(0,255,136,0.16)");
      m.text(60, 496, "IG", { size: 18, bold: true, color: "#00ff88", align: "center" });
      m.text(102, 476, "Follow & Like Brand Page", { size: 17, bold: true, color: "#ffffff" });
      m.text(102, 502, "AI Screenshot Proof - Instant Pay", { size: 13, color: "#9ca3af" });
      m.rect(408, 486, 96, 40, 10, "#00ff88");
      m.text(456, 497, "+$0.45", { size: 16, bold: true, color: "#04120c", align: "center" });

      m.rect(18, 568, 504, 96, 16, "#0e1e17", "#234435", 1);
      m.rect(34, 590, 52, 52, 12, "rgba(56,189,248,0.18)");
      m.text(60, 606, "SV", { size: 18, bold: true, color: "#38bdf8", align: "center" });
      m.text(102, 586, "TheoremReach Paid Survey", { size: 17, bold: true, color: "#ffffff" });
      m.text(102, 612, "4 Min Survey - Cash Reward", { size: 13, color: "#9ca3af" });
      m.rect(408, 596, 96, 40, 10, "#38bdf8");
      m.text(456, 607, "+$2.50", { size: 16, bold: true, color: "#04101c", align: "center" });

      m.rect(18, 678, 504, 96, 16, "#0e1e17", "#234435", 1);
      m.rect(34, 700, 52, 52, 12, "rgba(251,191,36,0.18)");
      m.text(60, 716, "AI", { size: 18, bold: true, color: "#fbbf24", align: "center" });
      m.text(102, 696, "Post 10+ Jobs With AI Studio", { size: 17, bold: true, color: "#ffffff" });
      m.text(102, 722, "Hire Real Workers From $0.05/Job", { size: 13, color: "#9ca3af" });
      m.rect(408, 706, 96, 40, 10, "#fbbf24");
      m.text(456, 717, "LAUNCH", { size: 15, bold: true, color: "#171002", align: "center" });

      m.rect(18, 792, 504, 72, 14, "#0a1913", "#00ff88", 1);
      m.circle(44, 828, 7, "#00ff88");
      m.text(64, 808, "Live Payout: Amaka K. withdrew $45.00", { size: 15, bold: true, color: "#ffffff" });
      m.text(64, 833, "Paystack Bank & NOWPayments USDT Settled", { size: 13, color: "#86efac" });
    },
  }),

  ui_signup: buildPhoneScreen({
    urlPath: "/auth",
    modeBadge: "FREE SIGN UP",
    activeBottom: "home",
    drawBody: (m) => {
      m.rect(18, 148, 504, 240, 20, "#0e241b", "#00ff88", 1.5);
      m.rect(36, 168, 204, 28, 12, "rgba(0,255,136,0.16)");
      m.text(138, 174, "FREE 30-SEC SIGN UP", { size: 13, bold: true, color: "#00ff88", align: "center" });
      m.text(36, 210, "Create TaskNest Account", { size: 29, bold: true, color: "#ffffff" });
      m.text(36, 248, "Earn daily or post AI campaigns worldwide.", { size: 15, color: "#d1d5db" });

      m.rect(36, 282, 468, 86, 16, "#241b09", "#fbbf24", 1.5);
      m.circle(74, 325, 20, "#fbbf24");
      m.text(74, 314, "G", { size: 18, bold: true, color: "#171002", align: "center" });
      m.text(108, 304, "Continue With GoldMailer", { size: 18, bold: true, color: "#fde68a" });
      m.text(108, 330, "1-Tap OAuth Sync + 3-Channel OTP", { size: 13, color: "#d1d5db" });
      m.rect(404, 306, 84, 38, 10, "#fbbf24");
      m.text(446, 317, "SYNC", { size: 14, bold: true, color: "#171002", align: "center" });

      m.rect(18, 404, 504, 370, 18, "#0e1e17", "#214032", 1);
      m.text(36, 424, "FULL NAME", { size: 13, bold: true, color: "#9ca3af" });
      m.rect(36, 446, 468, 46, 10, "#07120d", "#294d3d", 1);
      m.text(54, 460, "Daniel Okafor", { size: 16, color: "#ffffff" });

      m.text(36, 510, "EMAIL ADDRESS", { size: 13, bold: true, color: "#9ca3af" });
      m.rect(36, 532, 468, 46, 10, "#07120d", "#294d3d", 1);
      m.text(54, 546, "daniel@goldmailer.app", { size: 16, color: "#ffffff" });

      m.text(36, 596, "6-DIGIT EMAIL VERIFICATION CODE", { size: 13, bold: true, color: "#9ca3af" });
      m.rect(36, 618, 468, 52, 10, "#07120d", "#00ff88", 1.5);
      m.text(54, 631, "8  4  2  9  1  5", { size: 22, bold: true, color: "#00ff88" });

      m.rect(36, 694, 468, 56, 14, "#00ff88");
      m.text(270, 711, "Verify & Start Earning Free", { size: 18, bold: true, color: "#04120c", align: "center" });

      m.rect(18, 790, 504, 74, 14, "#0b1813", "#1e3c2f", 1);
      m.text(270, 806, "Zero Fees - Instant Access - Global Countries", { size: 15, bold: true, color: "#ffffff", align: "center" });
      m.text(270, 832, "One account with Earner & Advertiser Modes", { size: 13, color: "#00ff88", align: "center" });
    },
  }),

  ui_wallet: buildPhoneScreen({
    urlPath: "/wallet",
    modeBadge: "24H PAYOUTS",
    activeBottom: "withdraw",
    drawBody: (m) => {
      m.rect(18, 146, 244, 146, 16, "#0e241b", "#00ff88", 1.5);
      m.text(34, 162, "EARNINGS WALLET", { size: 12, bold: true, color: "#86efac" });
      m.text(34, 188, "$184.50", { size: 34, bold: true, color: "#00ff88" });
      m.rect(34, 240, 164, 36, 10, "#00ff88");
      m.text(116, 250, "WITHDRAW CASH", { size: 13, bold: true, color: "#04120c", align: "center" });

      m.rect(278, 146, 244, 146, 16, "#111f2d", "#38bdf8", 1.5);
      m.text(294, 162, "ADVERTISING WALLET", { size: 12, bold: true, color: "#7dd3fc" });
      m.text(294, 188, "$250.00", { size: 34, bold: true, color: "#38bdf8" });
      m.rect(294, 240, 164, 36, 10, "#38bdf8");
      m.text(376, 250, "DEPOSIT FUNDS", { size: 13, bold: true, color: "#04121e", align: "center" });

      m.text(22, 314, "FAST WITHDRAW & DEPOSIT METHODS", { size: 16, bold: true, color: "#ffffff" });

      m.rect(18, 344, 504, 92, 16, "#0e1e17", "#234435", 1);
      m.rect(34, 364, 56, 52, 12, "rgba(0,255,136,0.16)");
      m.text(62, 381, "BANK", { size: 15, bold: true, color: "#00ff88", align: "center" });
      m.text(106, 362, "Paystack Direct Bank Payout", { size: 17, bold: true, color: "#ffffff" });
      m.text(106, 390, "GTBank / Access / OPay / Local Bank", { size: 13, color: "#9ca3af" });
      m.rect(406, 372, 98, 36, 10, "#00ff88");
      m.text(455, 382, "VERIFIED", { size: 13, bold: true, color: "#04120c", align: "center" });

      m.rect(18, 450, 504, 92, 16, "#0e1e17", "#234435", 1);
      m.rect(34, 470, 56, 52, 12, "rgba(251,191,36,0.18)");
      m.text(62, 487, "USDT", { size: 15, bold: true, color: "#fbbf24", align: "center" });
      m.text(106, 468, "NOWPayments Instant Crypto", { size: 17, bold: true, color: "#ffffff" });
      m.text(106, 496, "USDT TRC20 / BEP20 / BTC Settlement", { size: 13, color: "#9ca3af" });
      m.rect(406, 478, 98, 36, 10, "#fbbf24");
      m.text(455, 488, "INSTANT", { size: 13, bold: true, color: "#171002", align: "center" });

      m.rect(18, 560, 504, 304, 18, "#0a1712", "#1e3c2f", 1);
      m.text(36, 578, "LIVE TRANSACTION LEDGER", { size: 15, bold: true, color: "#ffffff" });

      m.rect(34, 612, 472, 68, 12, "#10211a");
      m.text(50, 624, "Bank Withdrawal #TN-9412", { size: 16, bold: true, color: "#ffffff" });
      m.text(50, 650, "Paid 18 mins ago via Paystack", { size: 12, color: "#86efac" });
      m.text(486, 634, "+$65.00", { size: 18, bold: true, color: "#00ff88", align: "right" });

      m.rect(34, 692, 472, 68, 12, "#10211a");
      m.text(50, 704, "Ads Wallet Crypto Top-Up", { size: 16, bold: true, color: "#ffffff" });
      m.text(50, 730, "Confirmed - NOWPayments USDT", { size: 12, color: "#7dd3fc" });
      m.text(486, 714, "+$100.00", { size: 18, bold: true, color: "#38bdf8", align: "right" });

      m.rect(34, 772, 472, 68, 12, "#10211a");
      m.text(50, 784, "Survey & Task Bonus Credit", { size: 16, bold: true, color: "#ffffff" });
      m.text(50, 810, "Auto Approved - AI Proof Match", { size: 12, color: "#fde68a" });
      m.text(486, 794, "+$12.40", { size: 18, bold: true, color: "#fbbf24", align: "right" });
    },
  }),

  ui_surveys_tasks: buildPhoneScreen({
    urlPath: "/surveys",
    modeBadge: "SURVEYS & TASKS",
    activeBottom: "surveys",
    drawBody: (m) => {
      m.rect(18, 146, 504, 198, 18, "#0e241b", "#38bdf8", 1.5);
      m.rect(36, 164, 210, 26, 12, "rgba(56,189,248,0.2)");
      m.text(141, 170, "CPX + THEOREMREACH", { size: 12, bold: true, color: "#7dd3fc", align: "center" });
      m.text(36, 202, "Paid Surveys & Microjobs", { size: 27, bold: true, color: "#ffffff" });
      m.text(36, 238, "Tap Start Offerwall to unlock cash surveys.", { size: 14, color: "#d1d5db" });
      m.rect(36, 274, 230, 48, 12, "#00ff88");
      m.text(151, 289, "Start Offerwall", { size: 16, bold: true, color: "#04120c", align: "center" });
      m.rect(282, 274, 220, 48, 12, "#102736", "#38bdf8", 1);
      m.text(392, 289, "Browse 500+ Tasks", { size: 15, bold: true, color: "#7dd3fc", align: "center" });

      m.text(22, 364, "TOP PAYING SURVEYS TODAY", { size: 16, bold: true, color: "#ffffff" });

      m.rect(18, 392, 504, 108, 16, "#0e1e17", "#234435", 1);
      m.text(36, 408, "Consumer App Feedback Survey", { size: 18, bold: true, color: "#ffffff" });
      m.text(36, 436, "Est. 5 mins - Mobile Friendly - Instant Credit", { size: 13, color: "#9ca3af" });
      m.rect(36, 462, 136, 24, 6, "rgba(0,255,136,0.16)");
      m.text(104, 467, "98 PCT MATCH", { size: 11, bold: true, color: "#00ff88", align: "center" });
      m.rect(400, 422, 104, 44, 12, "#00ff88");
      m.text(452, 434, "+$3.20", { size: 17, bold: true, color: "#04120c", align: "center" });

      m.text(22, 520, "MICROJOBS + AI PROOF CHECK", { size: 16, bold: true, color: "#ffffff" });

      m.rect(18, 548, 504, 134, 16, "#0e1e17", "#234435", 1);
      m.text(36, 566, "Follow TikTok + IG & Upload Proof", { size: 17, bold: true, color: "#ffffff" });
      m.text(36, 594, "1. Open profile  2. Screenshot  3. Auto Verify", { size: 13, color: "#d1d5db" });
      m.rect(36, 626, 290, 38, 10, "#132b21", "#00ff88", 1);
      m.text(181, 637, "AI Screenshot Verified in 4s", { size: 13, bold: true, color: "#86efac", align: "center" });
      m.rect(400, 624, 104, 42, 10, "#fbbf24");
      m.text(452, 635, "+$0.85", { size: 16, bold: true, color: "#171002", align: "center" });

      m.rect(18, 700, 504, 164, 16, "#0a1712", "#1e3c2f", 1);
      m.text(36, 718, "VERIFIED SOCIAL ACCOUNTS BONUS", { size: 15, bold: true, color: "#ffffff" });
      m.text(36, 744, "Link socials for priority high-paying tasks", { size: 13, color: "#9ca3af" });
      m.rect(36, 778, 104, 52, 12, "#142b21", "#00ff88", 1);
      m.text(88, 796, "Instagram", { size: 14, bold: true, color: "#00ff88", align: "center" });
      m.rect(154, 778, 104, 52, 12, "#142b21", "#00ff88", 1);
      m.text(206, 796, "TikTok", { size: 14, bold: true, color: "#00ff88", align: "center" });
      m.rect(272, 778, 104, 52, 12, "#142b21", "#00ff88", 1);
      m.text(324, 796, "YouTube", { size: 14, bold: true, color: "#00ff88", align: "center" });
      m.rect(390, 778, 114, 52, 12, "#142b21", "#00ff88", 1);
      m.text(447, 796, "X / Twitter", { size: 14, bold: true, color: "#00ff88", align: "center" });
    },
  }),

  ui_ai_post: buildPhoneScreen({
    urlPath: "/advertiser/ai-post",
    modeBadge: "ADS & AI STUDIO",
    activeBottom: "analysis",
    adsMode: true,
    drawBody: (m) => {
      m.rect(18, 146, 504, 224, 18, "#151128", "#c084fc", 1.5);
      m.rect(36, 164, 220, 26, 12, "rgba(192,132,252,0.22)");
      m.text(146, 170, "AI MULTI-TASK LAUNCHER", { size: 12, bold: true, color: "#e9d5ff", align: "center" });
      m.text(36, 200, "Launch 10+ Jobs With 1 Prompt", { size: 26, bold: true, color: "#ffffff" });
      m.rect(36, 238, 468, 62, 12, "#0b0916", "#7e22ce", 1);
      m.text(52, 248, "Prompt: Grow my YouTube, TikTok & App", { size: 14, color: "#e9d5ff" });
      m.text(52, 272, "OK - AI built 8 Tasks + 4 Microjobs + Proofs", { size: 14, bold: true, color: "#00ff88" });
      m.rect(36, 314, 468, 42, 12, "#00ff88");
      m.text(270, 326, "Publish AI Campaign Pack ($0.05/Task)", { size: 16, bold: true, color: "#04120c", align: "center" });

      m.text(22, 390, "LIVE ADVERTISER CAMPAIGN ANALYSIS", { size: 15, bold: true, color: "#ffffff" });

      m.rect(18, 418, 158, 94, 14, "#0e1e17", "#1e3c2f", 1);
      m.text(34, 434, "SUBMISSIONS", { size: 12, bold: true, color: "#9ca3af" });
      m.text(34, 464, "1,284", { size: 30, bold: true, color: "#00ff88" });

      m.rect(191, 418, 158, 94, 14, "#0e1e17", "#1e3c2f", 1);
      m.text(207, 434, "COST / JOB", { size: 12, bold: true, color: "#9ca3af" });
      m.text(207, 464, "$0.05", { size: 30, bold: true, color: "#fbbf24" });

      m.rect(364, 418, 158, 94, 14, "#0e1e17", "#1e3c2f", 1);
      m.text(380, 434, "COMPLETION", { size: 12, bold: true, color: "#9ca3af" });
      m.text(380, 464, "96%", { size: 30, bold: true, color: "#38bdf8" });

      m.rect(18, 530, 504, 102, 16, "#0e1e17", "#234435", 1);
      m.text(36, 548, "YouTube Subscribe + Watch 60s", { size: 17, bold: true, color: "#ffffff" });
      m.text(36, 574, "420 / 500 Verified Workers Done", { size: 13, color: "#9ca3af" });
      m.rect(36, 602, 468, 12, 6, "#183227");
      m.rect(36, 602, 392, 12, 6, "#00ff88");

      m.rect(18, 646, 504, 102, 16, "#0e1e17", "#234435", 1);
      m.text(36, 664, "Android App Install & Review", { size: 17, bold: true, color: "#ffffff" });
      m.text(36, 690, "185 / 200 Verified Workers Done", { size: 13, color: "#9ca3af" });
      m.rect(36, 718, 468, 12, 6, "#183227");
      m.rect(36, 718, 430, 12, 6, "#c084fc");

      m.rect(18, 764, 504, 100, 16, "#0a1712", "#1e3c2f", 1);
      m.text(270, 788, "Full Budget Control & Proof Review", { size: 16, bold: true, color: "#ffffff", align: "center" });
      m.text(270, 818, "Real active engagement on TaskNest", { size: 14, color: "#00ff88", align: "center" });
    },
  }),

  ui_ecosystem: buildPhoneScreen({
    urlPath: "/discover",
    modeBadge: "APP & DISCOVER",
    activeBottom: "home",
    drawBody: (m) => {
      m.rect(18, 146, 504, 206, 18, "#0e241b", "#00ff88", 1.5);
      m.rect(36, 166, 204, 26, 12, "rgba(0,255,136,0.18)");
      m.text(138, 172, "APP + PUSH NOTIFICATIONS", { size: 12, bold: true, color: "#00ff88", align: "center" });
      m.text(36, 204, "Download TaskNest App", { size: 28, bold: true, color: "#ffffff" });
      m.text(36, 240, "Always active 24h with instant job alerts.", { size: 14, color: "#d1d5db" });
      m.rect(36, 278, 232, 48, 12, "#00ff88");
      m.text(152, 293, "Download APK Free", { size: 16, bold: true, color: "#04120c", align: "center" });
      m.rect(284, 278, 218, 48, 12, "#132c21", "#00ff88", 1);
      m.text(393, 293, "Enable Push Alerts", { size: 15, bold: true, color: "#ffffff", align: "center" });

      m.rect(18, 370, 504, 150, 16, "#0e1e17", "#234435", 1);
      m.text(36, 388, "DISCOVER FEED & COIN EXCHANGE", { size: 16, bold: true, color: "#fbbf24" });
      m.text(36, 416, "Promote links & trade Discover coins daily.", { size: 14, color: "#d1d5db" });
      m.rect(36, 452, 152, 46, 10, "#172d23");
      m.text(112, 466, "2,450 Coins", { size: 15, bold: true, color: "#00ff88", align: "center" });
      m.rect(204, 452, 298, 46, 10, "#fbbf24");
      m.text(353, 466, "Boost Link on Discover", { size: 15, bold: true, color: "#171002", align: "center" });

      m.rect(18, 538, 504, 158, 16, "#0e1e17", "#234435", 1);
      m.text(36, 558, "INVITE FRIENDS & EARN BONUSES", { size: 16, bold: true, color: "#ffffff" });
      m.text(36, 586, "Share your referral link on WhatsApp & X", { size: 13, color: "#9ca3af" });
      m.rect(36, 618, 322, 48, 12, "#07120d", "#264b3b", 1);
      m.text(52, 633, "tasknest.name.ng/ref/user482", { size: 14, color: "#86efac" });
      m.rect(372, 618, 130, 48, 12, "#00ff88");
      m.text(437, 633, "COPY LINK", { size: 14, bold: true, color: "#04120c", align: "center" });

      m.rect(18, 714, 504, 150, 16, "#0a1712", "#1e3c2f", 1);
      m.circle(54, 764, 12, "#00ff88");
      m.text(80, 752, "24/7 Live Support & Anti-Fraud Guard", { size: 17, bold: true, color: "#ffffff" });
      m.text(36, 792, "Direct ticket & support chat inside TaskNest", { size: 14, color: "#d1d5db" });
      m.text(36, 822, "Verified platform at tasknest.name.ng", { size: 13, color: "#00ff88" });
    },
  }),
};

for (const [key, mvgContent] of Object.entries(SCREEN_DEFS)) {
  const pngPath = path.join(ASSETS_DIR, `${key}.png`);
  execFileSync("convert", ["-size", "540x960", "xc:none", "-draw", mvgContent, pngPath]);
}

function makeRoundedFramedCard(srcPng, w, h, radius, strokeHex, strokeW, outPng, extraPreArgs = []) {
  const innerW = w - strokeW * 2;
  const innerH = h - strokeW * 2;
  const maskMvg = `fill white stroke none roundrectangle 0,0 ${innerW - 1},${innerH - 1} ${radius},${radius}`;
  const ringMvg = `fill none stroke "${strokeHex}" stroke-width ${strokeW} roundrectangle ${strokeW / 2},${strokeW / 2} ${w - strokeW / 2 - 1},${h - strokeW / 2 - 1} ${radius + 2},${radius + 2}`;

  execFileSync("convert", [
    "-size", `${w}x${h}`, "xc:none",
    "(",
      srcPng,
      ...extraPreArgs,
      "-resize", `${innerW}x${innerH}^`, "-gravity", "North", "-extent", `${innerW}x${innerH}`,
      "-alpha", "set",
      "(", "-size", `${innerW}x${innerH}`, "xc:none", "-draw", maskMvg, ")",
      "-compose", "DstIn", "-composite",
    ")",
    "-gravity", "Center", "-compose", "Over", "-composite",
    "(", "-size", `${w}x${h}`, "xc:none", "-draw", ringMvg, ")",
    "-gravity", "Center", "-compose", "Over", "-composite",
    outPng,
  ]);
}

execFileSync("convert", [
  "-size", "720x260",
  "gradient:rgba(4,12,8,0.68)-rgba(4,12,8,0.0)",
  path.join(CACHE_DIR, "scrim-top.png"),
]);
execFileSync("convert", [
  "-size", "720x460",
  "gradient:rgba(4,12,8,0.0)-rgba(4,12,8,0.92)",
  path.join(CACHE_DIR, "scrim-bot.png"),
]);
execFileSync("convert", [
  "-size", "720x1280", "xc:none",
  path.join(CACHE_DIR, "scrim-top.png"), "-geometry", "+0+0", "-compose", "Over", "-composite",
  path.join(CACHE_DIR, "scrim-bot.png"), "-geometry", "+0+820", "-compose", "Over", "-composite",
  path.join(CACHE_DIR, "grad-720x1280.png"),
]);

for (const key of Object.keys(SCREEN_DEFS)) {
  const src = path.join(ASSETS_DIR, `${key}.png`);
  makeRoundedFramedCard(src, 272, 484, 24, "#00ff88", 4, path.join(CACHE_DIR, `card-${key}.png`));
  makeRoundedFramedCard(src, 346, 615, 26, "#00ff88", 4, path.join(CACHE_DIR, `stillcard-${key}.png`));
  makeRoundedFramedCard(src, 480, 853, 28, "#00ff88", 4, path.join(CACHE_DIR, `fullcard-${key}.png`));
  execFileSync("convert", [
    "-size", "720x1280", "xc:#07130e",
    path.join(CACHE_DIR, `fullcard-${key}.png`), "-geometry", "+120+196", "-compose", "Over", "-composite",
    "-quality", "90",
    path.join(CACHE_DIR, `full-${key}.jpg`),
  ]);
}

for (const file of Object.keys(PRESENTER_MAP)) {
  const src = path.join(ASSETS_DIR, file);
  const base = file.replace(/\.jpg$/, "");
  const cropSpec = PRESENTER_CROP[file];
  const cropArgs = cropSpec ? ["-crop", cropSpec, "+repage"] : [];

  execFileSync("convert", [
    src,
    ...cropArgs,
    "-resize", "720x1280^", "-gravity", "North", "-extent", "720x1280",
    "-quality", "90",
    path.join(CACHE_DIR, `bg-${base}.jpg`),
  ]);

  makeRoundedFramedCard(src, 312, 615, 22, "#fbbf24", 3, path.join(CACHE_DIR, `split-${base}.png`), cropArgs);

  const circMask = `fill white stroke none circle 88,88 88,2`;
  const circRing = `fill none stroke "#00ff88" stroke-width 4 circle 92,92 92,4`;
  execFileSync("convert", [
    "-size", "184x184", "xc:none",
    "(",
      src,
      ...cropArgs,
      "-resize", "176x176^", "-gravity", "North", "-extent", "176x176",
      "-alpha", "set",
      "(", "-size", "176x176", "xc:none", "-draw", circMask, ")",
      "-compose", "DstIn", "-composite",
    ")",
    "-gravity", "Center", "-compose", "Over", "-composite",
    "(", "-size", "184x184", "xc:none", "-draw", circRing, ")",
    "-gravity", "Center", "-compose", "Over", "-composite",
    path.join(CACHE_DIR, `pip-${base}.png`),
  ]);
}

console.log("Prepared all presenters (seam-free) & TaskNest UI preview overlays cleanly!");
