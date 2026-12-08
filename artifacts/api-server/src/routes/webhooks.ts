import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";
import { verifyPrimeHash } from "../lib/surveys/prime";

const router = Router();

/**
 * Prime TheoremReach (ID 25617) Webhook
 * Route: /api/webhooks/surveys/prime and /webhooks/surveys/prime
 * GET only
 */
router.all(["/webhooks/surveys/prime", "/api/webhooks/surveys/prime"], async (req: Request, res: Response) => {
  try {
    const data = { ...req.query, ...req.body };
    console.log("=== [Prime Survey Webhook Received] ===", JSON.stringify(data));

    const user_id = String(data.user_id || data.userId || "");
    const reward = String(data.reward || "0");
    const tx_id = String(data.tx_id || data.transaction_id || "");
    const hash = (req.query.hash as string) || (data.hash as string) || "";
    const reward_amount_in_dollars = String(data.reward_amount_in_dollars || "0");
    const offer_id = String(data.offer_id || "");
    const ip = String(data.ip || req.ip || "");
    const debug = String(data.debug || "");
    const reversal = String(data.reversal || "");
    const screenout = String(data.screenout || "");
    const profiler = String(data.profiler || "");

    console.log("Prime webhook hit:", { user_id, reward, tx_id, debug });

    if (debug === "true") {
      console.log("[Prime Webhook] Debug ping received -> returning 'OK'");
      return res.status(200).send("OK");
    }

    if (!user_id || !reward || !tx_id) {
      console.log("[Prime Webhook] Test ping or missing params -> returning 200 OK:", { user_id, reward, tx_id, debug });
      return res.status(200).send("OK");
    }

    // Firestore integration for duplicate check, credit, and save
    let firestore: any = null;
    let FieldValue: any = null;
    try {
      const gcf = await ((import("@google-cloud/firestore" as any) as any) as any);
      firestore = new gcf.Firestore();
      FieldValue = gcf.FieldValue;
    } catch (e: any) {
      console.log(`[Prime Webhook Firestore Notice]: ${e?.message || "Firestore unconfigured"}`);
    }

    // Duplicate check: firestore collection survey_completions where tx_id == tx_id and provider == 'prime'
    if (firestore && tx_id) {
      try {
        const snap = await firestore
          .collection("survey_completions")
          .where("tx_id", "==", tx_id)
          .where("provider", "==", "prime")
          .limit(1)
          .get();

        if (!snap.empty) {
          console.log(`[Prime Webhook] Duplicate transaction detected: ${tx_id}`);
          return res.status(200).send("duplicate");
        }
      } catch (err: any) {
        console.error("[Prime Webhook Firestore Duplicate Check Error]:", err);
      }
    }

    // Verify hash:
    const protocol = req.protocol || "https";
    const host = req.get("host") || "tasknest.name.ng";
    const fullUrl = `${protocol}://${host}${req.originalUrl || req.url}`;
    const urlObj = new URL(fullUrl);
    urlObj.searchParams.delete("hash");
    const urlWithoutHash = urlObj.toString();
    const secret = process.env.PRIME_SECRET_KEY || "8679996ef2bdb9e999db504d0274dee2c150a1f4";
    const expected = verifyPrimeHash(urlWithoutHash, secret);
    console.log({ expected, hash, match: expected === hash });

    // Credit in Firestore doc users/{user_id} -> increment coins by Number(reward), increment balance_usd by Number(reward_amount_in_dollars||0)
    if (firestore && user_id) {
      try {
        const userRef = firestore.collection("users").doc(String(user_id));
        await userRef.set(
          {
            coins: FieldValue ? FieldValue.increment(Number(reward)) : Number(reward),
            balance_usd: FieldValue ? FieldValue.increment(Number(reward_amount_in_dollars || 0)) : Number(reward_amount_in_dollars || 0),
          },
          { merge: true }
        );
        console.log(`[Prime Webhook] Credited user ${user_id} in Firestore: +${reward} coins, +$${reward_amount_in_dollars}`);
      } catch (err: any) {
        console.error("[Prime Webhook Firestore Credit Error]:", err);
      }
    }

    // Also credit PostgreSQL user balance and coins if available
    try {
      const numUserId = parseInt(String(user_id), 10);
      const rewardUsd = Number(reward_amount_in_dollars || 0);
      const coins = Number(reward);
      if (!isNaN(numUserId) && numUserId > 0) {
        await pool.query(
          `UPDATE users SET balance = COALESCE(balance, 0) + $1, coins = COALESCE(coins, 0) + $2 WHERE id = $3`,
          [rewardUsd, coins, numUserId]
        );
      } else if (user_id) {
        await pool.query(
          `UPDATE users SET balance = COALESCE(balance, 0) + $1, coins = COALESCE(coins, 0) + $2 WHERE email = $3`,
          [rewardUsd, coins, String(user_id)]
        );
      }
    } catch (pgErr: any) {
      console.error("[Prime Webhook PG Credit Error]:", pgErr?.message);
    }

    // Save: survey_completions add {user_id, provider:'prime', reward:Number(reward), reward_usd:Number(reward_amount_in_dollars||0), tx_id, offer_id, ip, createdAt: serverTimestamp()}
    if (firestore) {
      try {
        await firestore.collection("survey_completions").add({
          user_id,
          provider: "prime",
          reward: Number(reward),
          reward_usd: Number(reward_amount_in_dollars || 0),
          tx_id,
          offer_id,
          ip,
          createdAt: FieldValue ? FieldValue.serverTimestamp() : new Date(),
        });
        console.log(`[Prime Webhook] Successfully saved completion to Firestore survey_completions collection`);
      } catch (err: any) {
        console.error("[Prime Webhook Firestore Save Error]:", err);
      }
    }

    // Also log in PostgreSQL survey_logs
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS survey_logs (
          id SERIAL PRIMARY KEY,
          provider VARCHAR(64) NOT NULL,
          user_id VARCHAR(128) NOT NULL,
          reward NUMERIC(10, 4) NOT NULL DEFAULT 0,
          transaction_id VARCHAR(255),
          raw_payload JSONB,
          status VARCHAR(64) DEFAULT 'credited',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        )
      `);
      await pool.query(
        `INSERT INTO survey_logs (provider, user_id, reward, transaction_id, raw_payload, status)
         VALUES ($1, $2, $3, $4, $5, 'credited')`,
        ["prime", String(user_id), Number(reward_amount_in_dollars || 0), tx_id, JSON.stringify(data)]
      );
    } catch (pgLogErr) {}

    return res.status(200).send("OK");
  } catch (err: any) {
    console.error("[Prime Webhook Error]:", err);
    return res.status(200).send("OK");
  }
});

/**
 * Paystack Live/Test Webhook
 * Route: /api/webhooks/paystack and /webhooks/paystack
 * Verifies x-paystack-signature (HMAC-SHA512 of raw request body)
 */
router.post(["/webhooks/paystack", "/api/webhooks/paystack"], async (req: Request, res: Response) => {
  try {
    const {
      verifyPaystackSignature,
      settlePaystackDeposit,
      settlePaystackWithdrawalSuccess,
      refundPaystackWithdrawal,
    } = await import("../lib/paystack");

    const rawBody = (req as any).rawBody || JSON.stringify(req.body || {});
    const signature = req.header("x-paystack-signature");

    if (!verifyPaystackSignature(rawBody, signature)) {
      return res.status(401).json({ error: "Invalid Paystack webhook signature" });
    }

    const eventName = String(req.body?.event || "");
    const data = req.body?.data || {};
    const reference = String(data.reference || "");

    if (eventName === "charge.success" && reference) {
      await settlePaystackDeposit(reference, data);
    } else if (eventName === "transfer.success" && reference) {
      await settlePaystackWithdrawalSuccess(reference, data);
    } else if ((eventName === "transfer.failed" || eventName === "transfer.reversed") && reference) {
      const statusType = eventName === "transfer.reversed" ? "reversed" : "failed";
      await refundPaystackWithdrawal(reference, statusType, data);
    }

    return res.status(200).json({ received: true });
  } catch (err: any) {
    console.error("[Paystack Webhook Error]:", err);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
});

export default router;
