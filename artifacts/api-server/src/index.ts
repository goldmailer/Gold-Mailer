import app from "./app";
import { logger } from "./lib/logger";
import { ensureUsersSchema } from "@workspace/db";
import fs from "fs";
import path from "path";

// Load .env if present
try {
  if (typeof (process as any).loadEnvFile === "function") {
    const envPaths = [
      path.resolve(process.cwd(), ".env"),
      path.resolve(process.cwd(), "../../.env"),
      path.resolve(process.cwd(), "../.env"),
    ];
    for (const ep of envPaths) {
      if (fs.existsSync(ep)) {
        (process as any).loadEnvFile(ep);
        break;
      }
    }
  }
} catch (e) {}

const rawPort = process.env["PORT"];
const port = rawPort ? Number(rawPort) : 5000;

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const brevoApiKeySet = Boolean((process.env.BREVO_API_KEY || "").trim());
const smtpUser = (process.env.SMTP_USER || process.env.GOOGLE_EMAIL || "").trim();
const smtpPass = (process.env.SMTP_PASS || process.env.GOOGLE_PASSWORD || "").trim();
const smtpHost = (process.env.SMTP_HOST || (process.env.GOOGLE_EMAIL ? "smtp.gmail.com" : "")).trim();
console.log(
  `[BOOT] Server starting on port ${port}. Brevo API env: ${brevoApiKeySet ? "YES" : "NO"}. SMTP env: ${smtpHost && smtpUser && smtpPass ? "YES (" + smtpHost + ")" : "NO"}`
);

process.on("unhandledRejection", (reason) => {
  logger.warn({ reason }, "Unhandled promise rejection caught (server stayed alive)");
});

process.on("uncaughtException", (err) => {
  logger.error({ err }, "Uncaught exception caught (server kept alive)");
});

async function startServer() {
  try {
    await ensureUsersSchema();
    const { ensurePayGigsSchema } = await import("./routes/paygigs");
    await ensurePayGigsSchema();
    const { ensureFreelanceMarketplaceSchema } = await import("./routes/freelance-marketplace");
    await ensureFreelanceMarketplaceSchema();
  } catch (err: any) {
    logger.warn({ err }, "Schema migration warning on startup");
  }

  const server = app.listen(port, "0.0.0.0", (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
    import("./lib/keep-alive")
      .then(({ startKeepAliveService }) => startKeepAliveService())
      .catch((kaErr) => logger.warn({ kaErr }, "Keep-alive init warning"));
  });

  // Prevent reverse-proxy 502 drops (Render/Cloudflare keep-alive window)
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

startServer();


// FIX 2: Auto-check pending social bio verifications every 10 minutes
setInterval(async () => {
  try {
    const { pool } = await import("@workspace/db");
    const { verifyBioCode } = await import("./lib/social-verifier");
    const pending = await pool.query(
      `SELECT id, user_id, platform, username, code FROM social_verifications WHERE status IN ('pending', 'pending_verification') AND verified = FALSE LIMIT 30`
    );
    for (const row of pending.rows) {
      try {
        const res = await verifyBioCode(row.platform, row.username, row.code);
        if (res.verified) {
          await pool.query(
            `UPDATE social_verifications SET verified = TRUE, status = 'verified', verified_at = NOW(), manual_check_needed = FALSE, failure_reason = NULL, bio_snippet = $1, updated_at = NOW() WHERE id = $2`,
            [res.bioSnippet || row.code, row.id]
          );
          await pool.query(
            `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, 'system')`,
            [row.user_id, "Social Account Verified! ✅", `Your ${row.platform} account @${row.username} has been verified.`]
          ).catch(() => {});
        }
      } catch {}
    }
  } catch (err) {
    console.warn("[Social Bio 10-Minute Poller Notice]:", err);
  }
}, 10 * 60 * 1000);

// Automated email notification scheduler (Daily random world news + 12h new survey alerts)
const runScheduledEmailNotifications = async () => {
  try {
    const { runDailyWorldNewsJob, runNewSurveyNotificationJob } = await import("./lib/notification-jobs");
    await runDailyWorldNewsJob({ initiatedBy: "scheduler" }).catch((err) => {
      console.warn("[Scheduled World News Notice]:", err?.message || err);
    });
    await runNewSurveyNotificationJob({ initiatedBy: "scheduler" }).catch((err) => {
      console.warn("[Scheduled Survey Alert Notice]:", err?.message || err);
    });
  } catch (err: any) {
    console.warn("[Notification Scheduler Notice]:", err?.message || err);
  }
};

setTimeout(() => {
  runScheduledEmailNotifications();
}, 45 * 1000);

setInterval(() => {
  runScheduledEmailNotifications();
}, 30 * 60 * 1000);
