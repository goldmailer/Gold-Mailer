import { Router } from "express";
import crypto from "crypto";
import { extractUserIdFromReq } from "../lib/auth-middleware";

const router = Router();

// GET /surveys/fetch-live (Mounted on router -> /api/surveys/fetch-live)
const handleFetchLiveSurveys = async (req: any, res: any) => {
  try {
    // 1. Get userId from auth token (req.user.id)
    const tokenUserId = extractUserIdFromReq(req);
    const userIdRaw = (req as any).user?.id || req.session?.userId || tokenUserId || req.query.userId || req.query.user_id || "1";
    const userId = String(userIdRaw);

    (req as any).user = { id: userId };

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

    console.log(`[TaskNest Render] [Surveys] fetch-live called for userId=${userId}`);

    // Fetch from BitLabs:
    let bitlabs: any = null;
    try {
      bitlabs = await fetch(`https://api.bitlabs.ai/v1/client/surveys?uid=${userId}`, {
        headers: { 'X-Api-Token': bitlabsToken },
      }).then(r => r.json()).catch((e) => {
        console.error("BitLabs v1 json parse error:", e.message);
        return null;
      });
    } catch (e: any) {
      console.error("BitLabs v1 fetch error:", e.message);
    }

    // Try fallback v2 if v1 returns error or empty
    if (!bitlabs || bitlabs.status === "error" || !bitlabs.data) {
      try {
        const v2 = await fetch(`https://api.bitlabs.ai/v2/client/surveys?platform=WEB`, {
          headers: {
            'X-Api-Token': bitlabsToken,
            'X-User-Id': userId,
            Accept: 'application/json',
          },
        }).then(r => r.json()).catch(() => null);
        if (v2 && (v2.data || v2.status === "success")) {
          bitlabs = v2;
        }
      } catch {}
    }

    // Fetch from CPX:
    let cpx: any = null;
    try {
      cpx = await fetch(`https://offers.cpx-research.com/api2/get-surveys.php?app_id=${cpxAppId}&user_id=${userId}&hash=${cpxHash}`, {
        headers: { 'User-Agent': 'TaskNest' },
      }).then(r => r.json()).catch((e) => {
        console.error("CPX api2 json parse error:", e.message);
        return null;
      });
    } catch (e: any) {
      console.error("CPX api2 fetch error:", e.message);
    }

    // If CPX api2 failed or returned empty/error, try CPX live-api
    if (!cpx || cpx.status === "error" || !cpx.surveys || (Array.isArray(cpx.surveys) && cpx.surveys.length === 0)) {
      try {
        const clientIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "102.89.23.4";
        const userAgent = (req.headers["user-agent"] as string) || "TaskNest";
        const liveCpx = await fetch(`https://live-api.cpx-research.com/api/get-surveys.php?app_id=${cpxAppId}&ext_user_id=${userId}&output_method=api&ip_user=${encodeURIComponent(clientIp)}&user_agent=${encodeURIComponent(userAgent)}&secure_hash=${cpxHash}`, {
          headers: { 'User-Agent': 'TaskNest' },
        }).then(r => r.json()).catch(() => null);
        if (liveCpx && (liveCpx.surveys || liveCpx.status === "success")) {
          cpx = liveCpx;
        }
      } catch {}
    }

    console.log('BITLABS RESULT:', bitlabs);
    console.log('CPX RESULT:', cpx);

    // Merge both results into one array: { id, title, reward, time, provider: 'BitLabs' or 'CPX', url: survey_url }
    const mergedSurveys: Array<{
      id: string;
      title: string;
      reward: string;
      time: string;
      provider: 'BitLabs' | 'CPX';
      url: string;
    }> = [];

    // Parse BitLabs
    const bitlabsList =
      bitlabs?.data?.surveys ||
      bitlabs?.surveys ||
      (Array.isArray(bitlabs?.data) ? bitlabs.data : Array.isArray(bitlabs) ? bitlabs : []);

    if (Array.isArray(bitlabsList) && bitlabsList.length > 0) {
      for (const [idx, s] of bitlabsList.entries()) {
        const rawVal = parseFloat(String(s.cpi ?? s.value ?? s.reward ?? "0")) || 0;
        const payoutUsd = rawVal > 10 ? rawVal / 700 : rawVal;
        const rewardStr = payoutUsd > 0 ? `$${payoutUsd.toFixed(2)}` : "$0.50";
        const loi = s.loi || s.time || 10;
        const cat = typeof s.category === "object" && s.category?.name ? s.category.name : s.category || "Consumer";
        const sId = String(s.id || s.survey_id || idx + 1);
        mergedSurveys.push({
          id: `bl-${sId}`,
          title: s.title || `${cat} Survey #${sId.slice(-4) || idx + 1}`,
          reward: rewardStr,
          time: `${loi} mins`,
          provider: 'BitLabs',
          url:
            s.click_url ||
            s.url ||
            `https://web.bitlabs.ai?token=${encodeURIComponent(bitlabsToken)}&uid=${encodeURIComponent(userId)}`,
        });
      }
    }

    // Parse CPX
    const cpxList = cpx?.surveys || cpx?.data || (Array.isArray(cpx) ? cpx : []);
    if (Array.isArray(cpxList) && cpxList.length > 0) {
      for (const [idx, s] of cpxList.entries()) {
        let rewardStr = "$0.75";
        if (s.payout) {
          rewardStr = `$${Number(s.payout).toFixed(2)}`;
        } else if (s.coins) {
          rewardStr = `$${(Number(s.coins) / 700).toFixed(2)}`;
        } else if (s.cpi) {
          rewardStr = `$${Number(s.cpi).toFixed(2)}`;
        } else if (s.payout_publisher) {
          rewardStr = `$${Number(s.payout_publisher).toFixed(2)}`;
        }
        const loi = s.loi || s.durationMinutes || s.time || 15;
        const sId = String(s.id || s.survey_id || idx + 1);
        mergedSurveys.push({
          id: `cpx-${sId}`,
          title: s.title || s.topic || `CPX Research Survey #${sId.slice(-4) || idx + 1}`,
          reward: rewardStr,
          time: `${loi} mins`,
          provider: 'CPX',
          url:
            s.href ||
            s.url ||
            `https://offers.cpx-research.com/index.php?app_id=${cpxAppId}&ext_user_id=${userId}&survey_id=${sId}&secure_hash=${cpxHash}`,
        });
      }
    }

    console.log(`[TaskNest Render] Total merged surveys: ${mergedSurveys.length} (BitLabs: ${bitlabsList?.length || 0}, CPX: ${cpxList?.length || 0})`);

    return res.json(mergedSurveys);
  } catch (err: any) {
    console.error("[Surveys fetch-live error]:", err);
    return res.status(500).json({ error: "Failed to fetch surveys", message: err.message, surveys: [] });
  }
};

router.get("/surveys/fetch-live", handleFetchLiveSurveys);
router.get("/api/surveys/fetch-live", handleFetchLiveSurveys);

export default router;
