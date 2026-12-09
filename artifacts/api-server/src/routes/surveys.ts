import { Router } from "express";
import crypto from "crypto";
import { extractUserIdFromReq } from "../lib/auth-middleware";
import { pool } from "@workspace/db";
import { getPrimeOfferwallUrl } from "../lib/surveys/prime";

const router = Router();

let cachedPublicIp: { ip: string; expiresAt: number } | null = null;

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip) return true;
  const clean = ip.replace(/^::ffff:/i, "").trim();
  return (
    clean === "::1" ||
    clean === "127.0.0.1" ||
    clean === "0.0.0.0" ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(clean) ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    clean.startsWith("fe80")
  );
}

export async function resolveClientIp(req: any): Promise<string> {
  const candidates = [
    req.headers["cf-connecting-ip"],
    req.headers["x-real-ip"],
    String(req.headers["x-forwarded-for"] || "").split(",")[0],
    req.ip,
    req.socket?.remoteAddress,
  ];
  for (const cand of candidates) {
    const clean = String(cand || "").replace(/^::ffff:/i, "").trim();
    if (clean && !isPrivateOrLocalIp(clean)) {
      return clean;
    }
  }

  // Fallback for local/proxied environments where socket IP is private
  if (cachedPublicIp && cachedPublicIp.expiresAt > Date.now()) {
    return cachedPublicIp.ip;
  }
  try {
    const resp = await fetch("https://api.ipify.org?format=json", {
      signal: AbortSignal.timeout(3000),
    });
    const data: any = await resp.json().catch(() => null);
    if (data?.ip && !isPrivateOrLocalIp(String(data.ip))) {
      cachedPublicIp = { ip: String(data.ip), expiresAt: Date.now() + 15 * 60 * 1000 };
      return cachedPublicIp.ip;
    }
  } catch {}

  return "8.8.8.8";
}

// Auto-authenticated CPX redirect / direct URL
export const getCpxRedirectUrl = (userId: string, email: string = "") => {
  const cpxAppId = process.env.CPX_APP_ID || "36554";
  const cpxSecret = process.env.CPX_SECRET || "7pSyJPPfNZYNV2zLirffBdjnTt39SY67";
  const cleanUid = encodeURIComponent(String(userId || "1").trim());
  const cpxHash =
    process.env.CPX_HASH ||
    crypto.createHash("md5").update(`${cleanUid}-${cpxSecret}`).digest("hex");
  const emailParam = email
    ? `&email=${encodeURIComponent(email)}&username=${encodeURIComponent(email.split("@")[0] || cleanUid)}`
    : "";
  return `https://offers.cpx-research.com/index.php?app_id=${cpxAppId}&ext_user_id=${cleanUid}&secure_hash=${cpxHash}&hash=${cpxHash}${emailParam}&subId_1=${cleanUid}`;
};

// Auto-authenticated Prime Surveys (TheoremReach) redirect / direct URL
export const getPrimeRedirectUrl = (userId: string | number, email: string = "") => {
  return getPrimeOfferwallUrl(userId, email);
};

// Direct redirects with auto-passed user credentials
router.get(["/surveys/cpx-direct", "/api/surveys/cpx-direct"], async (req: any, res: any) => {
  const tokenUserId = extractUserIdFromReq(req);
  const userId = String(
    (req as any).user?.id ||
      req.session?.userId ||
      tokenUserId ||
      req.query?.userId ||
      req.query?.user_id ||
      "1"
  );
  let userEmail = (req as any).user?.email || req.session?.userEmail || req.query?.email || "";
  if (!userEmail && userId && userId !== "1") {
    try {
      const uRes = await pool.query("SELECT email FROM users WHERE id = $1 LIMIT 1", [Number(userId)]);
      if (uRes.rows.length) userEmail = uRes.rows[0].email || "";
    } catch {}
  }
  const targetUrl = getCpxRedirectUrl(userId, userEmail);
  return res.redirect(302, targetUrl);
});

router.get(
  ["/surveys/prime-direct", "/api/surveys/prime-direct", "/offerwall", "/api/offerwall"],
  async (req: any, res: any) => {
    const tokenUserId = extractUserIdFromReq(req);
    const userId = String(
      (req as any).user?.id ||
        req.session?.userId ||
        tokenUserId ||
        req.query?.userId ||
        req.query?.user_id ||
        "1"
    );
    let userEmail = (req as any).user?.email || req.session?.userEmail || req.query?.email || "";
    if (!userEmail && userId && userId !== "1") {
      try {
        const uRes = await pool.query("SELECT email FROM users WHERE id = $1 LIMIT 1", [Number(userId)]);
        if (uRes.rows.length) userEmail = uRes.rows[0].email || "";
      } catch {}
    }
    const targetUrl = getPrimeRedirectUrl(userId, userEmail);
    return res.redirect(302, targetUrl);
  }
);

// GET /api/surveys/config — Returns authenticated URLs for active survey providers (CPX Research & Prime Surveys)
router.get(["/surveys/config", "/api/surveys/config"], async (req: any, res: any) => {
  const tokenUserId = extractUserIdFromReq(req);
  const userId = String(
    (req as any).user?.id ||
      req.session?.userId ||
      tokenUserId ||
      req.query?.userId ||
      req.query?.user_id ||
      "1"
  );
  let userEmail = (req as any).user?.email || req.session?.userEmail || req.query?.email || "";
  if (!userEmail && userId && userId !== "1") {
    try {
      const uRes = await pool.query("SELECT email FROM users WHERE id = $1 LIMIT 1", [Number(userId)]);
      if (uRes.rows.length) userEmail = uRes.rows[0].email || "";
    } catch {}
  }
  const cpxSecret = process.env.CPX_SECRET || "7pSyJPPfNZYNV2zLirffBdjnTt39SY67";
  const cpxHash = crypto.createHash("md5").update(`${userId}-${cpxSecret}`).digest("hex");
  return res.json({
    userId,
    email: userEmail,
    cpxHash,
    activeProviders: ["cpx", "prime"],
    offerwalls: {
      cpx: getCpxRedirectUrl(userId, userEmail),
      prime: getPrimeRedirectUrl(userId, userEmail),
    },
  });
});

// LIVE SURVEYS FETCHER: GET /api/surveys/fetch-live (CPX Research live-api with required ip_user & user_agent)
const handleFetchLiveSurveys = async (req: any, res: any) => {
  try {
    const tokenUserId = extractUserIdFromReq(req);
    const userIdRaw =
      (req as any).user?.id ||
      req.session?.userId ||
      tokenUserId ||
      req.query?.userId ||
      req.query?.user_id ||
      "1";
    const userId = String(userIdRaw);

    let userEmail = (req as any).user?.email || req.session?.userEmail || req.query?.email || "";
    if (!userEmail && userId && userId !== "1") {
      try {
        const uRes = await pool.query("SELECT email FROM users WHERE id = $1 LIMIT 1", [Number(userId)]);
        if (uRes.rows.length) userEmail = uRes.rows[0].email || "";
      } catch {}
    }

    const cpxAppId = process.env.CPX_APP_ID || "36554";
    const cpxSecret = process.env.CPX_SECRET || "7pSyJPPfNZYNV2zLirffBdjnTt39SY67";
    const cpxHash =
      process.env.CPX_HASH ||
      crypto.createHash("md5").update(`${userId}-${cpxSecret}`).digest("hex");

    const clientIp = await resolveClientIp(req);
    const userAgent = String(
      req.headers["user-agent"] ||
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36"
    );

    let cpx: any = null;
    try {
      const liveUrl = `https://live-api.cpx-research.com/api/get-surveys.php?app_id=${encodeURIComponent(
        cpxAppId
      )}&ext_user_id=${encodeURIComponent(userId)}&output_method=api&ip_user=${encodeURIComponent(
        clientIp
      )}&user_agent=${encodeURIComponent(userAgent)}&secure_hash=${encodeURIComponent(cpxHash)}`;
      const cpxRes = await fetch(liveUrl, {
        headers: { "User-Agent": userAgent, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      cpx = await cpxRes.json().catch(() => null);
    } catch (e: any) {
      console.warn("[Surveys Fetch] CPX live-api error:", e?.message);
    }

    const mergedSurveys: Array<{
      id: string;
      title: string;
      category: string;
      reward: string;
      time: string;
      durationMinutes: number;
      rating: number;
      provider: "CPX";
      url: string;
    }> = [];

    const cpxList =
      cpx?.status === "error" || cpx?.error
        ? []
        : cpx?.surveys || cpx?.data || (Array.isArray(cpx) ? cpx : []);

    if (Array.isArray(cpxList) && cpxList.length > 0) {
      for (const [idx, s] of cpxList.entries()) {
        const rawP = parseFloat(String(s.payout_publisher_usd || s.payout || s.cpi || "0"));
        if (!rawP || rawP <= 0) continue;
        // Prefer payout_publisher_usd when present (USD), else convert 700 coins = $1.00
        const pubUsd = parseFloat(String(s.payout_publisher_usd || "0"));
        const payoutUsd = pubUsd > 0 ? pubUsd : rawP > 10 ? rawP / 700 : rawP;
        const loi = Math.max(1, Math.round(Number(s.loi || s.durationMinutes || s.time || 10)));
        const sId = String(s.id || s.survey_id || idx + 1);
        const category = s.category && s.category !== "General" ? String(s.category) : "Consumer Research";
        const directSurveyUrl =
          s.href ||
          s.href_new ||
          `https://offers.cpx-research.com/index.php?app_id=${cpxAppId}&ext_user_id=${encodeURIComponent(
            userId
          )}&survey_id=${encodeURIComponent(sId)}&secure_hash=${cpxHash}&hash=${cpxHash}&email=${encodeURIComponent(
            userEmail
          )}`;

        mergedSurveys.push({
          id: `cpx-${sId}`,
          title: s.title || `${category} Survey #${sId.slice(-4) || idx + 1}`,
          category,
          reward: `$${payoutUsd.toFixed(2)}`,
          time: `${loi} mins`,
          durationMinutes: loi,
          rating: Number(s.statistics_rating_avg) || 4.8,
          provider: "CPX",
          url: directSurveyUrl,
        });
      }
    }

    return res.json(mergedSurveys);
  } catch (err: any) {
    console.error("[Surveys fetch-live error]:", err);
    return res.status(500).json({ error: "Failed to fetch surveys", message: err.message, surveys: [] });
  }
};

router.get("/surveys/fetch-live", handleFetchLiveSurveys);
router.get("/api/surveys/fetch-live", handleFetchLiveSurveys);

export default router;
