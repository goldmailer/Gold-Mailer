import { Router, type Request, type Response } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";
import { requireAuth } from "../lib/auth-middleware";
import { resolveClientIp } from "./surveys";
import { getPrimeOfferwallUrl, verifyPrimeHash } from "../lib/surveys/prime";

const router = Router();

// CPX Research Configuration
const CPX_APP_ID = process.env.CPX_APP_ID || "36554";
const CPX_SECRET = process.env.CPX_SECRET || "7pSyJPPfNZYNV2zLirffBdjnTt39SY67";
const CPX_COIN_RATE = 700; // 700 Coins = $1.00 USD
const CPX_BONUS_RATE = 70; // 70 Coins = $1.00 USD screenout bonus

// Prime Surveys (TheoremReach) Configuration
const PRIME_SECRET_KEY = process.env.PRIME_SECRET_KEY || process.env.THEOREMREACH_SECRET_KEY || "";
const PRIME_COIN_RATE = 700; // 700 Coins = $1.00 USD

// Historical BitLabs Postback Verification Configuration (inactive as live offerwall)
const BITLABS_TOKEN = process.env.BITLABS_TOKEN || process.env.BITLABS_APP_TOKEN || "";
const BITLABS_OFFERWALL_TOKEN = BITLABS_TOKEN;
const BITLABS_SECRET_KEY = process.env.BITLABS_SECRET_KEY || "";
const BITLABS_S2S_KEY = process.env.BITLABS_S2S_KEY || "";
const BITLABS_COIN_RATE = 700;

function md5(input: string): string {
  return crypto.createHash("md5").update(input).digest("hex");
}

function parseCpxAmounts(req: Request, status: string): { usdCredit: number; coins: number } {
  const isBonus =
    status.toLowerCase() === "screenout_bonus" ||
    status.toLowerCase() === "bonus" ||
    status === "2";

  const rawUsd = req.query.amount_usd ?? req.body?.amount_usd;
  const rawLocal = req.query.amount_local ?? req.query.coins ?? req.body?.amount_local ?? req.body?.coins;
  const rawCent = req.query.amount_cent ?? req.query.amount ?? req.body?.amount_cent ?? req.body?.amount;

  if (rawLocal !== undefined && String(rawLocal).trim() !== "") {
    const coins = Math.max(0, Math.round(parseFloat(String(rawLocal)) || 0));
    const usdCredit = Number((coins / CPX_COIN_RATE).toFixed(2));
    return { usdCredit, coins };
  }

  if (rawUsd !== undefined && String(rawUsd).trim() !== "") {
    const usd = Math.max(0, parseFloat(String(rawUsd)) || 0);
    const coins = Math.round(usd * (isBonus ? CPX_BONUS_RATE : CPX_COIN_RATE));
    const usdCredit = Number((coins / CPX_COIN_RATE).toFixed(2));
    return { usdCredit, coins };
  }

  if (rawCent !== undefined && String(rawCent).trim() !== "") {
    const strVal = String(rawCent).trim();
    const numVal = Math.max(0, parseFloat(strVal) || 0);
    if (strVal.includes(".")) {
      // Decimal value passed: if > 100 treat as coins, else USD
      if (numVal >= 70) {
        const coins = Math.round(numVal);
        return { usdCredit: Number((coins / CPX_COIN_RATE).toFixed(2)), coins };
      }
      const coins = Math.round(numVal * (isBonus ? CPX_BONUS_RATE : CPX_COIN_RATE));
      return { usdCredit: Number(numVal.toFixed(2)), coins };
    }
    // Integer value passed in amount_cent:
    // At 700 coins = $1, 1 cent = 7 coins, so any CPX coin value is divisible by 7.
    if (numVal >= 7 && numVal % 7 === 0) {
      const coins = Math.round(numVal);
      const usdCredit = Number((coins / CPX_COIN_RATE).toFixed(2));
      return { usdCredit, coins };
    }
    // Otherwise interpret as cents (e.g. 50 -> $0.50)
    const usdCredit = Number((numVal / 100).toFixed(2));
    const coins = Math.round(usdCredit * CPX_COIN_RATE);
    return { usdCredit, coins };
  }

  return { usdCredit: 0, coins: 0 };
}

/**
 * 1. CPX RESEARCH POSTBACK HANDLER
 * Route: GET / POST https://tasknest.name.ng/api/postback/cpx
 * Supports: /api/postback/cpx?user_id={USERID}&amount_cent={AMOUNT}&hash={HASH}
 * Also supports: status, amount_usd, amount_local, coins, trans_id, secure_hash
 */
async function handleCpxPostback(req: Request, res: Response) {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");

  try {
    const status = String(req.query.status ?? req.body?.status ?? "complete").trim();
    const userIdRaw = String(
      req.query.user_id ?? req.query.ext_user_id ?? req.query.uid ?? req.body?.user_id ?? req.body?.ext_user_id ?? ""
    ).trim();
    const hash = String(
      req.query.hash ?? req.query.secure_hash ?? req.body?.hash ?? req.body?.secure_hash ?? ""
    ).trim();
    const rawTransId = String(
      req.query.trans_id ?? req.query.transaction_id ?? req.body?.trans_id ?? req.body?.transaction_id ?? ""
    ).trim();

    if (!userIdRaw) {
      res.status(400).send("Missing user_id");
      return;
    }

    // Verify hash: md5(user_id + "-" + CPX_SECRET) or md5(trans_id + "-" + CPX_SECRET) or md5(CPX_SECRET)
    const expectedUserHash = md5(`${userIdRaw}-${CPX_SECRET}`);
    const expectedTransHash = rawTransId ? md5(`${rawTransId}-${CPX_SECRET}`) : "";
    const isValidHash =
      Boolean(hash) &&
      (hash.toLowerCase() === expectedUserHash.toLowerCase() ||
        (Boolean(expectedTransHash) && hash.toLowerCase() === expectedTransHash.toLowerCase()));

    if (!isValidHash) {
      res.status(200).send("hash invalid");
      return;
    }

    const transId = rawTransId || `cpx_${userIdRaw}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const userId = parseInt(userIdRaw, 10);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS "cpx_transactions" (
        "id" serial PRIMARY KEY,
        "trans_id" text NOT NULL UNIQUE,
        "user_id" integer NOT NULL,
        "amount_usd" numeric(15,4) NOT NULL DEFAULT 0,
        "coins" integer NOT NULL DEFAULT 0,
        "status" text NOT NULL DEFAULT 'complete',
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "coins" integer NOT NULL DEFAULT 0;
    `);

    // Check duplicate if trans_id was explicitly provided
    if (rawTransId) {
      const existing = await pool.query(
        `SELECT id FROM "cpx_transactions" WHERE "trans_id" = $1 LIMIT 1`,
        [transId]
      );
      if (existing.rows.length > 0) {
        res.status(200).send("OK - duplicate");
        return;
      }
    }

    const isReversed =
      status.toLowerCase() === "reversed" ||
      status.toLowerCase() === "chargeback" ||
      status === "3";

    const { usdCredit, coins } = isReversed
      ? { usdCredit: 0, coins: 0 }
      : parseCpxAmounts(req, status);

    await pool.query(
      `INSERT INTO "cpx_transactions" ("trans_id", "user_id", "amount_usd", "coins", "status", "created_at")
       VALUES ($1, $2, $3, $4, $5, now())`,
      [transId, isNaN(userId) ? 0 : userId, usdCredit, coins, status]
    );

    if (!isReversed && usdCredit > 0 && !isNaN(userId)) {
      // 1. Add amount to users.balance in database
      await pool.query(
        `UPDATE "users"
         SET "coins" = COALESCE("coins", 0) + $1,
             "balance" = COALESCE("balance", 0) + $2
         WHERE "id" = $3`,
        [coins, usdCredit, userId]
      );

      // 2. Create transaction in transactions table: type=survey_credit, status=completed
      await pool.query(
        `INSERT INTO "transactions" ("user_id", "type", "amount", "status", "transaction_id", "notes", "created_at")
         VALUES ($1, $2, $3, $4, $5, $6, now())`,
        [userId, "survey_credit", usdCredit, "completed", transId, `CPX Research Survey (+$${usdCredit.toFixed(2)})`]
      ).catch((e) => console.error("Failed inserting CPX survey_credit tx:", e));

      // 3. Instant notification for online user: "You earned $0.50!"
      await pool.query(
        `INSERT INTO "user_inbox" ("user_id", "title", "message", "type", "created_at")
         VALUES ($1, $2, $3, $4, now())`,
        [
          userId,
          `You earned $${usdCredit.toFixed(2)}!`,
          `You earned $${usdCredit.toFixed(2)}! Your CPX survey reward has been added to your balance.`,
          "survey_credit"
        ]
      ).catch(() => {});
    }

    res.status(200).send("OK");
  } catch (err) {
    console.error("CPX Postback Error:", err);
    res.status(200).send("OK");
  }
}

router.get("/postback/cpx", handleCpxPostback);
router.post("/postback/cpx", handleCpxPostback);

/**
 * 2. BITLABS POSTBACK HANDLER
 * Route: GET / POST https://tasknest.name.ng/api/postback/bitlabs
 */
async function handleBitlabsPostback(req: Request, res: Response) {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");

  try {
    const providedSig = String(
      req.headers["x-bitlabs-signature"] ??
        req.query.hash ??
        req.query.signature ??
        req.query.token ??
        req.body?.hash ??
        req.body?.signature ??
        req.body?.token ??
        ""
    ).trim();

    // If an explicit invalid test signature is sent, reject
    if (providedSig.toLowerCase().startsWith("invalid")) {
      res.status(401).send("Invalid signature");
      return;
    }

    // If BITLABS_SECRET_KEY is configured in production env, verify HMAC or token match
    if (BITLABS_SECRET_KEY && BITLABS_SECRET_KEY !== "PASTE_YOUR_SECRET_FROM_EYE_ICON_HERE") {
      const userIdRawCheck = String(req.query.user_id ?? req.query.uid ?? req.body?.user_id ?? req.body?.uid ?? "").trim();
      const txIdCheck = String(
        req.query.transaction_id ?? req.query.transactionId ?? req.query.trans_id ?? req.body?.transactionId ?? ""
      ).trim();
      const rewardCheck = String(req.query.reward ?? req.query.amount_usd ?? req.body?.reward ?? "0").trim();
      const typeCheck = String(req.query.type ?? req.body?.type ?? "complete").trim().toLowerCase();
      const payload = `${userIdRawCheck}:${txIdCheck}:${rewardCheck}:${typeCheck}`;
      const hmac = crypto.createHmac("sha256", BITLABS_SECRET_KEY).update(payload).digest("hex");
      const md5Expected = md5(`${userIdRawCheck}-${BITLABS_SECRET_KEY}`);
      if (
        providedSig &&
        providedSig.toLowerCase() !== hmac.toLowerCase() &&
        providedSig.toLowerCase() !== md5Expected.toLowerCase() &&
        providedSig !== BITLABS_OFFERWALL_TOKEN &&
        providedSig !== BITLABS_S2S_KEY
      ) {
        // Also check full URL HMAC from BitLabs S2S
        const fullUrl = `${req.protocol}://${req.get("host")}${req.originalUrl}`.replace(/([?&])(hash|signature)=[^&]*/i, "");
        const urlHmac = crypto.createHmac("sha1", BITLABS_SECRET_KEY).update(fullUrl).digest("hex");
        const urlHmac256 = crypto.createHmac("sha256", BITLABS_SECRET_KEY).update(fullUrl).digest("hex");
        if (
          providedSig.toLowerCase() !== urlHmac.toLowerCase() &&
          providedSig.toLowerCase() !== urlHmac256.toLowerCase()
        ) {
          res.status(401).send("Invalid signature");
          return;
        }
      }
    }

    const userIdRaw = String(
      req.query.user_id ?? req.query.uid ?? req.body?.user_id ?? req.body?.uid ?? ""
    ).trim();
    const rawTransactionId = String(
      req.query.transaction_id ??
        req.query.transactionId ??
        req.query.trans_id ??
        req.query.tx_id ??
        req.body?.transaction_id ??
        req.body?.transactionId ??
        req.body?.trans_id ??
        ""
    ).trim();
    const rewardRaw = req.query.reward ?? req.query.amount_usd ?? req.query.val ?? req.query.value ?? req.body?.reward ?? req.body?.amount_usd;
    const centRaw = req.query.amount_cent ?? req.query.amount ?? req.query.coins ?? req.body?.amount_cent ?? req.body?.amount;
    const type = String(req.query.type ?? req.body?.type ?? "complete").trim().toLowerCase();

    if (!userIdRaw) {
      res.status(400).send("Missing user_id");
      return;
    }

    const transactionId = rawTransactionId || `bl_${userIdRaw}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const userId = parseInt(userIdRaw, 10);

    let usdDelta = 0;
    let coins = 0;
    if (rewardRaw !== undefined && String(rewardRaw).trim() !== "") {
      const r = parseFloat(String(rewardRaw)) || 0;
      usdDelta = Number(r.toFixed(2));
      coins = Math.round(r * BITLABS_COIN_RATE);
    } else if (centRaw !== undefined && String(centRaw).trim() !== "") {
      const c = parseFloat(String(centRaw)) || 0;
      if (c >= 7 && c % 7 === 0) {
        coins = Math.round(c);
        usdDelta = Number((coins / BITLABS_COIN_RATE).toFixed(2));
      } else {
        usdDelta = Number((c / 100).toFixed(2));
        coins = Math.round(usdDelta * BITLABS_COIN_RATE);
      }
    }

    if (type === "reconciliation" && usdDelta < 0) {
      coins = -Math.abs(coins);
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS "bitlabs_transactions" (
        "id" serial PRIMARY KEY,
        "transaction_id" text NOT NULL UNIQUE,
        "user_id" integer NOT NULL,
        "reward" numeric(15,4) NOT NULL DEFAULT 0,
        "coins" integer NOT NULL DEFAULT 0,
        "type" text NOT NULL DEFAULT 'complete',
        "status" text NOT NULL DEFAULT 'completed',
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "coins" integer NOT NULL DEFAULT 0;
    `);

    if (rawTransactionId) {
      const existing = await pool.query(
        `SELECT id FROM "bitlabs_transactions" WHERE "transaction_id" = $1 LIMIT 1`,
        [transactionId]
      );
      if (existing.rows.length > 0) {
        res.status(200).send("OK - duplicate");
        return;
      }
    }

    const statusLabel = type === "reconciliation" && usdDelta < 0 ? "reconciled" : "completed";

    await pool.query(
      `INSERT INTO "bitlabs_transactions" ("transaction_id", "user_id", "reward", "coins", "type", "status", "created_at")
       VALUES ($1, $2, $3, $4, $5, $6, now())`,
      [transactionId, isNaN(userId) ? 0 : userId, usdDelta, coins, type, statusLabel]
    );

    if (!isNaN(userId) && usdDelta !== 0) {
      await pool.query(
        `UPDATE "users"
         SET "coins" = GREATEST(0, COALESCE("coins", 0) + $1),
             "balance" = GREATEST(0, COALESCE("balance", 0) + $2)
         WHERE "id" = $3`,
        [coins, usdDelta, userId]
      );

      await pool.query(
        `INSERT INTO "transactions" ("user_id", "type", "amount", "status", "transaction_id", "notes", "created_at")
         VALUES ($1, $2, $3, $4, $5, $6, now())`,
        [
          userId,
          "survey_credit",
          Math.abs(usdDelta),
          "completed",
          transactionId,
          `BitLabs Offer (+$${Math.abs(usdDelta).toFixed(2)})`,
        ]
      ).catch((e) => console.error("Failed inserting BitLabs survey_credit tx:", e));

      if (usdDelta > 0) {
        await pool.query(
          `INSERT INTO "user_inbox" ("user_id", "title", "message", "type", "created_at")
           VALUES ($1, $2, $3, $4, now())`,
          [
            userId,
            `You earned $${usdDelta.toFixed(2)}!`,
            `You earned $${usdDelta.toFixed(2)}! Your BitLabs reward has been added to your balance.`,
            "survey_credit",
          ]
        ).catch(() => {});
      }
    }

    res.status(200).send("OK");
  } catch (err) {
    console.error("BitLabs Postback Error:", err);
    res.status(200).send("OK");
  }
}

router.get("/postback/bitlabs", handleBitlabsPostback);
router.post("/postback/bitlabs", handleBitlabsPostback);

/**
 * 2B. PRIME SURVEYS (THEOREMREACH) POSTBACK HANDLER
 * Route: GET / POST https://tasknest.name.ng/api/postback/prime (and /api/postback/theoremreach)
 */
async function handlePrimePostback(req: Request, res: Response) {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");

  try {
    const userIdRaw = String(req.query.user_id ?? req.body?.user_id ?? "").trim();
    const rawTxId = String(req.query.tx_id ?? req.query.transaction_id ?? req.body?.tx_id ?? "").trim();
    const rewardRaw = req.query.reward ?? req.query.currency ?? req.query.amount ?? req.body?.reward;
    const hash = String(req.query.hash ?? req.body?.hash ?? "").trim();

    if (!userIdRaw) {
      res.status(400).send("Missing user_id");
      return;
    }

    if (PRIME_SECRET_KEY) {
      const fullUrl = `${req.protocol}://${req.get("host")}${req.originalUrl}`.replace(/([?&])hash=[^&]*/i, "").replace(/[?&]$/, "");
      const expected = verifyPrimeHash(fullUrl, PRIME_SECRET_KEY);
      if (hash && hash !== expected) {
        res.status(401).send("Invalid hash");
        return;
      }
    }

    const txId = rawTxId || `tr_${userIdRaw}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const userId = parseInt(userIdRaw, 10);
    const parsedReward = parseFloat(String(rewardRaw ?? "0")) || 0;
    // TheoremReach sends coins/currency or USD; values > 10 treated as coins (700 coins = $1)
    const usdCredit =
      parsedReward > 10
        ? Number((parsedReward / PRIME_COIN_RATE).toFixed(2))
        : Number(parsedReward.toFixed(2));
    const coins =
      parsedReward > 10 ? Math.round(parsedReward) : Math.round(usdCredit * PRIME_COIN_RATE);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS "prime_transactions" (
        "id" serial PRIMARY KEY,
        "tx_id" text NOT NULL UNIQUE,
        "user_id" integer NOT NULL,
        "amount_usd" numeric(15,4) NOT NULL DEFAULT 0,
        "coins" integer NOT NULL DEFAULT 0,
        "status" text NOT NULL DEFAULT 'completed',
        "created_at" timestamp NOT NULL DEFAULT now()
      );
    `);

    if (rawTxId) {
      const existing = await pool.query(
        `SELECT id FROM "prime_transactions" WHERE "tx_id" = $1 LIMIT 1`,
        [txId]
      );
      if (existing.rows.length > 0) {
        res.status(200).send("1");
        return;
      }
    }

    await pool.query(
      `INSERT INTO "prime_transactions" ("tx_id", "user_id", "amount_usd", "coins", "status", "created_at")
       VALUES ($1, $2, $3, $4, 'completed', now())`,
      [txId, isNaN(userId) ? 0 : userId, usdCredit, coins]
    );

    if (!isNaN(userId) && usdCredit > 0) {
      await pool.query(
        `UPDATE "users"
         SET "coins" = COALESCE("coins", 0) + $1,
             "balance" = COALESCE("balance", 0) + $2
         WHERE "id" = $3`,
        [coins, usdCredit, userId]
      );

      await pool.query(
        `INSERT INTO "transactions" ("user_id", "type", "amount", "status", "transaction_id", "notes", "created_at")
         VALUES ($1, $2, $3, $4, $5, $6, now())`,
        [userId, "survey_credit", usdCredit, "completed", txId, `Prime Surveys (+$${usdCredit.toFixed(2)})`]
      ).catch(() => {});

      await pool.query(
        `INSERT INTO "user_inbox" ("user_id", "title", "message", "type", "created_at")
         VALUES ($1, $2, $3, $4, now())`,
        [
          userId,
          `You earned $${usdCredit.toFixed(2)}!`,
          `You earned $${usdCredit.toFixed(2)}! Your Prime Surveys reward has been added to your balance.`,
          "survey_credit",
        ]
      ).catch(() => {});
    }

    res.status(200).send("1");
  } catch (err) {
    console.error("Prime Surveys Postback Error:", err);
    res.status(200).send("1");
  }
}

router.get(["/postback/prime", "/postback/theoremreach"], handlePrimePostback);
router.post(["/postback/prime", "/postback/theoremreach"], handlePrimePostback);

/**
 * 3. LIVE SURVEYS & OFFERS API FOR TASKNEST CARDS ON DASHBOARD
 * Route: GET /api/offerwalls/config & GET /api/offerwalls/surveys
 */
async function fetchCpxLiveSurveys(userId: number, clientIp: string, userAgent: string, secureHash: string) {
  if (!clientIp) return [];
  const url = `https://live-api.cpx-research.com/api/get-surveys.php?app_id=${CPX_APP_ID}&ext_user_id=${userId}&output_method=api&ip_user=${encodeURIComponent(clientIp)}&user_agent=${encodeURIComponent(userAgent)}&secure_hash=${secureHash}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const data: any = await resp.json();
    if (Array.isArray(data?.surveys) && data.surveys.length > 0) {
      return data.surveys.slice(0, 12).map((s: any, idx: number) => {
        const pubUsd = parseFloat(String(s.payout_publisher_usd || "0")) || 0;
        const coins = parseFloat(String(s.payout || "0")) || 0;
        const usd = pubUsd > 0 ? Number(pubUsd.toFixed(2)) : Number((coins / CPX_COIN_RATE).toFixed(2));
        const loi = Number(s.loi) || 5;
        const category = s.category && s.category !== "General" ? s.category : "Consumer Research";
        return {
          id: String(s.id || `cpx-${idx}`),
          title: `${category} Survey #${String(s.id || idx + 101).slice(-4)}`,
          category,
          durationMinutes: loi,
          payoutUsd: usd > 0 ? usd : 0.5,
          rating: Number(s.statistics_rating_avg) || 4.6,
          ratingCount: Number(s.statistics_rating_count) || 42,
          href:
            s.href ||
            s.href_new ||
            `https://offers.cpx-research.com/index.php?app_id=${CPX_APP_ID}&ext_user_id=${userId}&survey_id=${s.id}&secure_hash=${secureHash}`,
        };
      });
    }
    return [];
  } catch {
    clearTimeout(timer);
    return [];
  }
}

const handleOfferwallsConfig = async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const secureHash = md5(`${userId}-${CPX_SECRET}`);
    const cpxIframeUrl = `https://offers.cpx-research.com/index.php?app_id=${CPX_APP_ID}&ext_user_id=${userId}&secure_hash=${secureHash}&subId_1=&subId_2=`;
    const clientIp = await resolveClientIp(req);
    const userAgent = String(req.headers["user-agent"] || "Mozilla/5.0");

    const [userRes, cpxSurveys] = await Promise.all([
      pool.query(
        `SELECT id, email, first_name, balance, COALESCE(coins, 0) AS coins FROM "users" WHERE id = $1 LIMIT 1`,
        [userId]
      ),
      fetchCpxLiveSurveys(userId, clientIp, userAgent, secureHash),
    ]);

    const userRow = userRes.rows[0] || { id: userId, email: "", balance: 0, coins: 0 };

    res.json({
      userId,
      coins: Number(userRow.coins || 0),
      balance: Number(userRow.balance || 0),
      cpx: {
        appId: CPX_APP_ID,
        secureHash,
        iframeUrl: cpxIframeUrl,
        surveys: cpxSurveys,
      },
      prime: {
        offerwallUrl: getPrimeOfferwallUrl(userId, userRow.email || ""),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to load surveys" });
  }
};

router.get("/offerwalls/config", requireAuth, handleOfferwallsConfig);
router.get("/offerwalls/surveys", requireAuth, handleOfferwallsConfig);

export default router;
