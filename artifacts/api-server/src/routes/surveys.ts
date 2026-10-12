import { Router } from "express";
import crypto from "crypto";
import { extractUserIdFromReq } from "../lib/auth-middleware";
import { pool } from "@workspace/db";

const router = Router();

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
  const apiKey =
    process.env.PRIME_API_KEY ||
    process.env.THEOREMREACH_API_KEY ||
    "7538106903cd8f07c19ee71196d0";
  const dynamicId = encodeURIComponent(String(userId ?? "").trim());
  const dynamicEmail = encodeURIComponent(String(email ?? "").trim());
  const dynamicTxId = Date.now().toString();
  return `https://theoremreach.com/respondent_entry/direct?api_key=${apiKey}&user_id=${dynamicId}&email=${dynamicEmail}&tx_id=${dynamicTxId}`;
};

// Auto-authenticated BitLabs redirect / direct URL
export const getBitlabsRedirectUrl = (userId: string, email: string = "") => {
  const token =
    process.env.BITLABS_API_TOKEN ||
    process.env.BITLABS_TOKEN ||
    process.env.BITLABS_APP_TOKEN ||
    "81fdaa8f-fd8c-41e7-9010-459713b88e45";
  const cleanUid = encodeURIComponent(String(userId || "1").trim());
  const emailParam = email
    ? `&email=${encodeURIComponent(email)}&username=${encodeURIComponent(email.split("@")[0] || cleanUid)}`
    : "";
  return `https://web.bitlabs.ai?token=${encodeURIComponent(token)}&uid=${cleanUid}&user_id=${cleanUid}${emailParam}`;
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

router.get(["/surveys/bitlabs-direct", "/api/surveys/bitlabs-direct"], async (req: any, res: any) => {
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
  const targetUrl = getBitlabsRedirectUrl(userId, userEmail);
  return res.redirect(302, targetUrl);
});

// GET /api/surveys/config — Returns authenticated URLs for all providers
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
    offerwalls: {
      prime: getPrimeRedirectUrl(userId, userEmail),
      cpx: getCpxRedirectUrl(userId, userEmail),
      bitlabs: getBitlabsRedirectUrl(userId, userEmail),
    },
  });
});

// LIVE SURVEYS FETCHER: GET /api/surveys/fetch-live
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

    const bitlabsToken =
      process.env.BITLABS_API_TOKEN ||
      process.env.BITLABS_TOKEN ||
      process.env.BITLABS_APP_TOKEN ||
      "81fdaa8f-fd8c-41e7-9010-459713b88e45";

    const cpxAppId = process.env.CPX_APP_ID || "36554";
    const cpxSecret = process.env.CPX_SECRET || "7pSyJPPfNZYNV2zLirffBdjnTt39SY67";
    const cpxHash =
      process.env.CPX_HASH ||
      crypto.createHash("md5").update(`${userId}-${cpxSecret}`).digest("hex");

    console.log(`[Surveys Fetch] Starting live survey fetch for userId=${userId}, bitlabsToken=${bitlabsToken ? "present" : "missing"}, cpxAppId=${cpxAppId}`);

    // 1. Fetch from BitLabs (try standard v1 then fallback)
    let bitlabs: any = null;
    try {
      bitlabs = await fetch(`https://api.bitlabs.ai/v1/client/surveys?uid=${userId}`, {
        headers: { "X-Api-Token": bitlabsToken },
        signal: AbortSignal.timeout(5000),
      }).then((r) => r.json());
    } catch (e: any) {
      console.warn("[Surveys Fetch] BitLabs v1 error:", e?.message);
    }

    if (!bitlabs || bitlabs.status === "error" || !bitlabs.data) {
      try {
        const v2 = await fetch(`https://api.bitlabs.ai/v2/client/surveys?platform=WEB`, {
          headers: {
            "X-Api-Token": bitlabsToken,
            "X-User-Id": userId,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(5000),
        }).then((r) => r.json());
        if (v2 && (v2.data || v2.status === "success")) {
          bitlabs = v2;
        }
      } catch {}
    }

    console.log("BITLABS RESULT:", JSON.stringify(bitlabs || null).slice(0, 500));

    // 2. Fetch from CPX
    let cpx: any = null;
    try {
      const cpxUrl = `https://offers.cpx-research.com/api2/get-surveys.php?app_id=${cpxAppId}&user_id=${userId}&hash=${cpxHash}`;
      cpx = await fetch(cpxUrl, {
        headers: { "User-Agent": "TaskNest" },
        signal: AbortSignal.timeout(5000),
      }).then((r) => r.json());
    } catch (e: any) {
      console.warn("[Surveys Fetch] CPX api2 error:", e?.message);
    }

    if (!cpx || cpx.status === "error" || (!cpx.surveys && !Array.isArray(cpx))) {
      try {
        const liveUrl = `https://live-api.cpx-research.com/api/get-surveys.php?app_id=${cpxAppId}&ext_user_id=${userId}&output_method=api&secure_hash=${cpxHash}`;
        const altCpx = await fetch(liveUrl, {
          headers: { "User-Agent": "TaskNest" },
          signal: AbortSignal.timeout(5000),
        }).then((r) => r.json());
        if (altCpx && (altCpx.surveys || Array.isArray(altCpx))) {
          cpx = altCpx;
        }
      } catch {}
    }

    console.log("CPX RESULT:", JSON.stringify(cpx || null).slice(0, 500));

    // 3. Merge both results into one array: { id, title, reward, time, provider: 'BitLabs' or 'CPX', url }
    const mergedSurveys: Array<{
      id: string;
      title: string;
      reward: string;
      time: string;
      provider: "BitLabs" | "CPX";
      url: string;
    }> = [];

    // Map CPX Surveys
    const cpxList =
      cpx?.status === "error" || cpx?.error
        ? []
        : cpx?.surveys || cpx?.data || (Array.isArray(cpx) ? cpx : []);

    if (Array.isArray(cpxList) && cpxList.length > 0) {
      for (const [idx, s] of cpxList.entries()) {
        const rawP = parseFloat(String(s.payout_publisher_usd || s.payout || s.cpi || "0"));
        if (!rawP || rawP <= 0) continue;
        const payoutUsd = rawP > 10 ? rawP / 700 : rawP;
        const loi = s.loi || s.durationMinutes || s.time || 12;
        const sId = String(s.id || s.survey_id || idx + 1);
        const directSurveyUrl =
          s.href_new ||
          s.href ||
          `https://offers.cpx-research.com/index.php?app_id=${cpxAppId}&ext_user_id=${encodeURIComponent(
            userId
          )}&survey_id=${encodeURIComponent(sId)}&secure_hash=${cpxHash}&hash=${cpxHash}&email=${encodeURIComponent(userEmail)}`;

        mergedSurveys.push({
          id: `cpx-${sId}`,
          title: s.title || `${s.category || "Consumer Research"} Survey #${sId.slice(-4) || idx + 1}`,
          reward: `$${payoutUsd.toFixed(2)}`,
          time: `${loi} mins`,
          provider: "CPX",
          url: directSurveyUrl,
        });
      }
    }

    // Map BitLabs Surveys
    const bitlabsList =
      !bitlabs || bitlabs?.status === "error" || bitlabs?.error
        ? []
        : bitlabs?.data?.surveys ||
          bitlabs?.surveys ||
          (Array.isArray(bitlabs?.data) ? bitlabs.data : Array.isArray(bitlabs) ? bitlabs : []);

    if (Array.isArray(bitlabsList) && bitlabsList.length > 0) {
      for (const [idx, s] of bitlabsList.entries()) {
        const rawVal = parseFloat(String(s.cpi ?? s.value ?? s.reward ?? "0")) || 0;
        if (rawVal <= 0) continue;
        const payoutUsd = rawVal > 10 ? rawVal / 700 : rawVal;
        const loi = s.loi || s.time || 10;
        const sId = String(s.id || s.survey_id || idx + 1);
        const directSurveyUrl =
          s.click_url ||
          s.url ||
          getBitlabsRedirectUrl(userId, userEmail);

        mergedSurveys.push({
          id: `bitlabs-${sId}`,
          title: s.title || `BitLabs Market Survey #${sId.slice(-4) || idx + 1}`,
          reward: `$${payoutUsd.toFixed(2)}`,
          time: `${loi} mins`,
          provider: "BitLabs",
          url: directSurveyUrl,
        });
      }
    }

    console.log(`[Surveys Fetch] Total live surveys merged: ${mergedSurveys.length}`);
    return res.json(mergedSurveys);
  } catch (err: any) {
    console.error("[Surveys fetch-live error]:", err);
    return res.status(500).json({ error: "Failed to fetch surveys", message: err.message, surveys: [] });
  }
};

router.get("/surveys/fetch-live", handleFetchLiveSurveys);
router.get("/api/surveys/fetch-live", handleFetchLiveSurveys);

export default router;
