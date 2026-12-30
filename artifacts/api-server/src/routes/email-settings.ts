import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAdmin } from "../lib/auth-middleware";
import {
  sendEmail,
  sendWithBrevo,
  sendWithSmtp,
  getEmailFailoverState,
  setActiveEmailProvider,
  resetEmailQuotaCounters,
  isProviderConfigured,
  normalizeSmtpHost,
  normalizeSmtpPort,
  normalizeSmtpSecure,
  normalizeSmtpPassword,
  setMemoryBrevoConfig,
  setMemorySmtpConfig,
  verifyBrevoConnection,
  verifySmtpConnection,
} from "../lib/email-provider";
import {
  getNotificationJobsStatus,
  runNewSurveyNotificationJob,
  runTasksAndJobsDigestJob,
  runDailyWorldNewsJob,
} from "../lib/notification-jobs";

const router = Router();

let emailSchemaReady = false;
async function ensureEmailSettingsTable() {
  if (emailSchemaReady) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "email_settings" (
        "id" serial PRIMARY KEY,
        "active_provider" text NOT NULL DEFAULT 'smtp',
        "sender_email" text NOT NULL DEFAULT 'noreply@paygigs.online',
        "sender_name" text NOT NULL DEFAULT 'PayGigs',
        "domain" text NOT NULL DEFAULT 'paygigs.online',
        "fallback_enabled" boolean NOT NULL DEFAULT false,
        "smtp_daily_limit" integer NOT NULL DEFAULT 500,
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await pool.query(`
      INSERT INTO "email_settings" (id, active_provider, sender_email, sender_name, fallback_enabled)
      VALUES (1, 'smtp', 'noreply@paygigs.online', 'PayGigs', false)
      ON CONFLICT (id) DO NOTHING
    `);
    const alterStatements = [
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "provider_order" text NOT NULL DEFAULT 'brevo,smtp'`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_daily_limit" integer NOT NULL DEFAULT 500`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_sent_today" integer NOT NULL DEFAULT 0`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "quota_reset_date" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "exhausted_providers" text NOT NULL DEFAULT ''`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "last_failover_reason" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "last_failover_at" timestamp`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_host" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_port" integer DEFAULT 587`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_secure" boolean NOT NULL DEFAULT false`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_user" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_pass" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_from_email" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_from_name" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "brevo_api_key" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "brevo_sender_email" text`,
      `ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "brevo_sender_name" text`,
    ];
    for (const stmt of alterStatements) {
      try {
        await pool.query(stmt);
      } catch (colErr: any) {
        console.warn("[email_settings alter warning]:", colErr?.message || colErr);
      }
    }
    emailSchemaReady = true;
  } catch (err) {
    console.warn("[email_settings schema guard warning]:", (err as any)?.message || err);
  }
}

// GET /api/admin/email-settings (and /api/email-settings)
router.get(["/admin/email-settings", "/email-settings"], requireAdmin, async (_req, res) => {
  try {
    await ensureEmailSettingsTable();
    const state = await getEmailFailoverState();
    const hasBrevoConfig = await isProviderConfigured("brevo");
    const hasSmtpConfig = await isProviderConfigured("smtp");

    const row = await pool
      .query(`SELECT updated_at FROM email_settings WHERE id = 1 LIMIT 1`)
      .catch(() => null);
    const updatedAt = row?.rows?.[0]?.updated_at
      ? new Date(row.rows[0].updated_at).toISOString()
      : new Date().toISOString();

    res.json({
      success: true,
      activeProvider: state.activeProvider,
      provider: state.activeProvider,
      providerOrder: ["brevo", "smtp"],
      fallbackEnabled: false,
      senderEmail: state.senderEmail,
      senderName: state.senderName,
      domain: "paygigs.online",
      sentToday: state.sentToday,
      limits: state.limits,
      exhaustedProviders: [],
      quotaResetDate: state.quotaResetDate,
      lastFailoverReason: null,
      lastFailoverAt: null,
      brevoConfig: state.brevo,
      smtpConfig: state.smtp,
      providers: {
        brevo: {
          id: "brevo",
          name: "Brevo HTTPS API",
          configured: hasBrevoConfig,
          senderEmail: state.brevo.senderEmail,
          senderName: state.brevo.senderName,
          source: state.brevo.source,
          endpoint: "https://api.brevo.com/v3/smtp/email (port 443)",
        },
        smtp: {
          id: "smtp",
          name: "Custom SMTP",
          dailyLimit: state.limits.smtp,
          sentToday: state.sentToday.smtp,
          exhausted: false,
          configured: hasSmtpConfig,
          senderEmail: state.smtp.fromEmail || state.senderEmail,
          senderName: state.smtp.fromName || state.senderName,
          endpoint: state.smtp.host ? `${state.smtp.host}:${state.smtp.port}` : "Not configured",
          features: [
            "Works with Gmail App Password, cPanel, Zoho & PrivateEmail",
            "Automatic fallback when Brevo API key is not configured",
            "Encrypted TLS/SSL delivery via Nodemailer",
          ],
          domainNotice: state.smtp.host
            ? `Configured: ${state.smtp.host}:${state.smtp.port} (${state.smtp.secure ? "SSL/TLS" : "STARTTLS"}).`
            : "Enter your SMTP host, port, username, and password/app password if using SMTP.",
        },
      },
      updatedAt,
    });
  } catch (err: any) {
    console.error("[Email Settings GET Error]:", err);
    res.status(500).json({ error: "Failed to retrieve email settings", message: err?.message });
  }
});

// POST /api/admin/email-settings (and /api/email-settings)
router.post(["/admin/email-settings", "/email-settings"], requireAdmin, async (req, res) => {
  try {
    const rawProvider = req.body?.activeProvider ?? req.body?.provider;
    const brevo = req.body?.brevoConfig || req.body?.brevo;
    const smtp = req.body?.smtpConfig || req.body?.smtp;
    const limits = req.body?.limits;

    const normalizedRawProvider =
      rawProvider !== undefined ? String(rawProvider).toLowerCase().trim() : undefined;
    if (normalizedRawProvider !== undefined && normalizedRawProvider !== "smtp" && normalizedRawProvider !== "brevo") {
      res.status(400).json({ error: "Supported providers are 'brevo' and 'smtp'." });
      return;
    }

    const current = await getEmailFailoverState();
    const smtpLimit = Math.max(1, Number(limits?.smtp ?? current.limits.smtp) || 500);

    // Optional Brevo HTTPS API fields update
    const rawBrevoKey =
      brevo?.apiKey !== undefined
        ? String(brevo.apiKey).trim()
        : req.body?.brevoApiKey !== undefined
        ? String(req.body.brevoApiKey).trim()
        : undefined;
    const clearBrevoKey = Boolean(brevo?.clearApiKey);
    const brevoApiKey =
      clearBrevoKey
        ? ""
        : rawBrevoKey && !/^[•*]+/.test(rawBrevoKey) && !rawBrevoKey.includes("••••")
        ? rawBrevoKey
        : undefined;
    if (brevoApiKey && brevoApiKey.startsWith("xsmtpsib-")) {
      res.status(400).json({
        error:
          'You entered a Brevo SMTP key ("xsmtpsib-..."). Please use a Brevo v3 API key ("xkeysib-...") from Brevo → SMTP & API → API Keys.',
      });
      return;
    }
    const brevoSenderEmail =
      brevo?.senderEmail !== undefined ? String(brevo.senderEmail).trim() : undefined;
    const brevoSenderName =
      brevo?.senderName !== undefined ? String(brevo.senderName).trim() : undefined;

    if (brevo && typeof brevo === "object") {
      setMemoryBrevoConfig({
        ...(brevoApiKey !== undefined ? { apiKey: brevoApiKey } : {}),
        ...(brevoSenderEmail !== undefined ? { senderEmail: brevoSenderEmail } : {}),
        ...(brevoSenderName !== undefined ? { senderName: brevoSenderName } : {}),
      });
    } else if (brevoApiKey !== undefined) {
      setMemoryBrevoConfig({ apiKey: brevoApiKey });
    }

    // Optional SMTP fields update (preserve existing smtp_pass if not provided or masked)
    const rawHostInput = smtp?.host !== undefined ? String(smtp.host).trim() : undefined;
    const smtpHost = rawHostInput !== undefined ? normalizeSmtpHost(rawHostInput) : undefined;
    if (smtpHost && smtpHost.includes("@")) {
      res.status(400).json({
        error: `SMTP Host cannot be an email address ("${smtpHost}"). Enter a mail server hostname such as smtp.gmail.com.`,
      });
      return;
    }
    const smtpPort = smtp?.port !== undefined ? normalizeSmtpPort(smtp.port, 587) : undefined;
    const effectivePort = smtpPort ?? current.smtp.port ?? 587;
    const smtpSecure =
      smtp?.secure !== undefined || smtp?.port !== undefined
        ? normalizeSmtpSecure(
            effectivePort,
            smtp?.secure !== undefined ? Boolean(smtp.secure) : current.smtp.secure
          )
        : undefined;
    const rawUserInput = smtp?.user !== undefined ? String(smtp.user).trim() : undefined;
    const smtpUser =
      rawUserInput || (rawHostInput && rawHostInput.includes("@") ? rawHostInput : rawUserInput);
    const rawPass = smtp?.pass !== undefined ? String(smtp.pass) : undefined;
    const targetHostForPass = smtpHost ?? current.smtp.host ?? "";
    const smtpPass =
      rawPass && rawPass.trim() && !/^[•*]+$/.test(rawPass.trim())
        ? normalizeSmtpPassword(targetHostForPass, rawPass)
        : undefined;
    const smtpFromEmail = smtp?.fromEmail !== undefined ? String(smtp.fromEmail).trim() : undefined;
    const smtpFromName = smtp?.fromName !== undefined ? String(smtp.fromName).trim() : undefined;

    if (smtp && typeof smtp === "object") {
      setMemorySmtpConfig({
        ...(smtpHost !== undefined ? { host: smtpHost } : {}),
        ...(smtpPort !== undefined ? { port: smtpPort } : {}),
        ...(smtpSecure !== undefined ? { secure: smtpSecure } : {}),
        ...(smtpUser !== undefined ? { user: smtpUser } : {}),
        ...(smtpPass !== undefined ? { pass: smtpPass } : {}),
        ...(smtpFromEmail !== undefined ? { fromEmail: smtpFromEmail } : {}),
        ...(smtpFromName !== undefined ? { fromName: smtpFromName } : {}),
      });
    }

    await ensureEmailSettingsTable();

    await pool.query(
      `INSERT INTO email_settings (
         id, active_provider, fallback_enabled, provider_order,
         smtp_daily_limit, exhausted_providers, updated_at
       )
       VALUES (1, 'smtp', false, 'brevo,smtp', $1, '', now())
       ON CONFLICT (id) DO UPDATE SET
         fallback_enabled = false,
         provider_order = 'brevo,smtp',
         smtp_daily_limit = EXCLUDED.smtp_daily_limit,
         exhausted_providers = '',
         updated_at = now()`,
      [smtpLimit]
    );

    if (brevoApiKey !== undefined || brevoSenderEmail !== undefined || brevoSenderName !== undefined) {
      await pool.query(
        `UPDATE email_settings SET
           brevo_api_key = CASE WHEN $4 THEN NULL ELSE COALESCE($1, brevo_api_key) END,
           brevo_sender_email = COALESCE($2, brevo_sender_email),
           brevo_sender_name = COALESCE($3, brevo_sender_name),
           updated_at = now()
         WHERE id = 1`,
        [
          brevoApiKey !== undefined && !clearBrevoKey ? brevoApiKey : null,
          brevoSenderEmail !== undefined ? brevoSenderEmail : null,
          brevoSenderName !== undefined ? brevoSenderName : null,
          clearBrevoKey,
        ]
      );
    }

    if (smtp && typeof smtp === "object") {
      await pool.query(
        `UPDATE email_settings SET
           smtp_host = COALESCE($1, smtp_host),
           smtp_port = COALESCE($2, smtp_port),
           smtp_secure = COALESCE($3, smtp_secure),
           smtp_user = COALESCE($4, smtp_user),
           smtp_pass = COALESCE($5, smtp_pass),
           smtp_from_email = COALESCE($6, smtp_from_email),
           smtp_from_name = COALESCE($7, smtp_from_name),
           updated_at = now()
         WHERE id = 1`,
        [
          smtpHost !== undefined ? smtpHost : null,
          smtpPort !== undefined ? smtpPort : null,
          smtpSecure !== undefined ? smtpSecure : null,
          smtpUser !== undefined ? smtpUser : null,
          smtpPass !== undefined ? smtpPass : null,
          smtpFromEmail !== undefined ? smtpFromEmail : null,
          smtpFromName !== undefined ? smtpFromName : null,
        ]
      );
    }

    const updatedBeforeSet = await getEmailFailoverState();
    await setActiveEmailProvider(updatedBeforeSet.activeProvider);

    res.json({
      success: true,
      message: brevo ? "Brevo HTTPS API settings saved." : "SMTP settings saved.",
      activeProvider: updatedBeforeSet.activeProvider,
      provider: updatedBeforeSet.activeProvider,
      providerOrder: ["brevo", "smtp"],
      fallbackEnabled: false,
      brevoConfig: updatedBeforeSet.brevo,
      smtpConfig: updatedBeforeSet.smtp,
      updatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[Email Settings POST Error]:", err);
    res.status(500).json({ error: "Failed to update email settings", message: err?.message });
  }
});

// POST /api/admin/email-settings/reset-quota
router.post(["/admin/email-settings/reset-quota", "/email-settings/reset-quota"], requireAdmin, async (_req, res) => {
  try {
    await resetEmailQuotaCounters();
    const updated = await getEmailFailoverState();
    res.json({
      success: true,
      message: "Reset daily email sent counter to 0.",
      activeProvider: updated.activeProvider,
      sentToday: updated.sentToday,
      exhaustedProviders: [],
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to reset email counter" });
  }
});

// POST /api/admin/email-settings/verify-brevo
router.post(["/admin/email-settings/verify-brevo", "/email-settings/verify-brevo"], requireAdmin, async (req, res) => {
  try {
    const brevo = req.body?.brevoConfig || req.body?.brevo || req.body;
    const result = await verifyBrevoConnection(
      brevo && typeof brevo === "object"
        ? {
            apiKey: brevo.apiKey !== undefined ? String(brevo.apiKey).trim() : undefined,
            senderEmail: brevo.senderEmail !== undefined ? String(brevo.senderEmail).trim() : undefined,
            senderName: brevo.senderName !== undefined ? String(brevo.senderName).trim() : undefined,
          }
        : undefined
    );
    res.json({
      success: true,
      message: `Brevo HTTPS API verified (${result.accountEmail || "account ok"} · ${result.planType} plan in ${result.latencyMs}ms).`,
      details: result,
    });
  } catch (err: any) {
    console.error("[Brevo Verify Error]:", err?.message || err);
    res.status(400).json({
      success: false,
      error: err?.message || "Brevo API verification failed.",
    });
  }
});

// POST /api/admin/email-settings/verify-smtp
router.post(["/admin/email-settings/verify-smtp", "/email-settings/verify-smtp"], requireAdmin, async (req, res) => {
  try {
    const smtp = req.body?.smtpConfig || req.body?.smtp || req.body;
    const result = await verifySmtpConnection(
      smtp && typeof smtp === "object"
        ? {
            host: smtp.host !== undefined ? String(smtp.host).trim() : undefined,
            port: smtp.port !== undefined ? normalizeSmtpPort(smtp.port, 587) : undefined,
            secure: smtp.secure !== undefined ? Boolean(smtp.secure) : undefined,
            user: smtp.user !== undefined ? String(smtp.user).trim() : undefined,
            pass: smtp.pass !== undefined ? String(smtp.pass) : undefined,
            fromEmail: smtp.fromEmail !== undefined ? String(smtp.fromEmail).trim() : undefined,
            fromName: smtp.fromName !== undefined ? String(smtp.fromName).trim() : undefined,
          }
        : undefined
    );
    res.json({
      success: true,
      message: `SMTP connection verified (${result.host}:${result.port} via ${result.secure ? "SSL/TLS" : "STARTTLS"} in ${result.latencyMs}ms).`,
      details: result,
    });
  } catch (err: any) {
    console.error("[SMTP Verify Error]:", err?.message || err);
    res.status(400).json({
      success: false,
      error: err?.message || "SMTP connection verification failed.",
    });
  }
});

// POST /api/admin/email-settings/test
router.post(["/admin/email-settings/test", "/email-settings/test"], requireAdmin, async (req, res) => {
  try {
    const toEmail = String(req.body?.to || req.body?.recipient || "").trim();
    const requestedProvider = String(req.body?.provider || "").toLowerCase().trim();

    if (!toEmail || !toEmail.includes("@")) {
      res.status(400).json({ error: "Valid recipient email address is required" });
      return;
    }

    const useBrevo = requestedProvider === "brevo" ? true : requestedProvider === "smtp" ? false : undefined;
    const providerLabel = useBrevo === true ? "Brevo HTTPS API" : useBrevo === false ? "SMTP" : "Active Provider";
    const testSubject = `PayGigs Email Test (${new Date().toLocaleTimeString()})`;
    const testHtml = `
      <div style="font-family: Arial, sans-serif; background-color: #0a0a0a; color: #ffffff; padding: 24px; border-radius: 12px; border: 1px solid #262626;">
        <div style="display: flex; align-items: center; margin-bottom: 16px;">
          <div style="width: 36px; height: 36px; border-radius: 8px; background: #0ea5e9; color: #fff; font-weight: 900; line-height: 36px; text-align: center; margin-right: 12px;">P</div>
          <h2 style="margin: 0; color: #38bdf8;">PayGigs Live Email Test</h2>
        </div>
        <p style="color: #d4d4d8; font-size: 14px; line-height: 1.6;">
          This is a live test email sent directly through your PayGigs email configuration (${providerLabel}).
        </p>
        <div style="background: #141414; border: 1px solid #333; border-radius: 8px; padding: 14px; margin: 16px 0;">
          <p style="margin: 4px 0; font-size: 13px;"><strong>Transport:</strong> ${providerLabel}</p>
          <p style="margin: 4px 0; font-size: 13px;"><strong>Time:</strong> ${new Date().toUTCString()}</p>
        </div>
        <p style="color: #71717a; font-size: 12px;">If you received this message, your transactional email delivery pipeline is working properly.</p>
      </div>
    `;

    const mailOptions = {
      to: toEmail,
      subject: testSubject,
      html: testHtml,
      text: `PayGigs Live Email Test (${providerLabel}) dispatched to ${toEmail}`,
    };

    const result =
      useBrevo === true
        ? await sendWithBrevo(mailOptions)
        : useBrevo === false
        ? await sendWithSmtp(mailOptions)
        : await sendEmail(mailOptions);

    const usedName = result.provider === "brevo" ? "Brevo HTTPS API" : "SMTP";
    res.json({
      success: true,
      message: `Test email sent successfully via ${usedName}!`,
      details: result,
    });
  } catch (err: any) {
    console.error("[Email Settings Test Error]:", err);
    res.status(500).json({
      success: false,
      error: err?.message || "Failed to dispatch test email",
    });
  }
});

// GET /api/admin/notifications/status
router.get(["/admin/notifications/status", "/notifications/status"], requireAdmin, async (_req, res) => {
  try {
    const status = await getNotificationJobsStatus();
    res.json({ success: true, ...status });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load notification status" });
  }
});

// POST /api/admin/notifications/send-surveys
router.post(["/admin/notifications/send-surveys", "/notifications/send-surveys"], requireAdmin, async (_req, res) => {
  try {
    const result = await runNewSurveyNotificationJob({ force: true, initiatedBy: "admin" });
    res.json({
      success: true,
      message: `Sent new survey alert to ${result.sentCount} subscriber(s) (${result.surveysCount} live surveys).`,
      ...result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to dispatch new survey notifications" });
  }
});

// POST /api/admin/notifications/send-tasks-jobs
router.post(["/admin/notifications/send-tasks-jobs", "/notifications/send-tasks-jobs"], requireAdmin, async (_req, res) => {
  try {
    const result = await runTasksAndJobsDigestJob({ initiatedBy: "admin" });
    res.json({
      success: true,
      message:
        result.itemsCount === 0
          ? "No open approved tasks or microjobs available to broadcast right now."
          : `Sent tasks & microjobs alert (${result.itemsCount} items) to ${result.sentCount} subscriber(s).`,
      ...result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to dispatch tasks & jobs notifications" });
  }
});

// POST /api/admin/notifications/send-world-news
router.post(["/admin/notifications/send-world-news", "/notifications/send-world-news"], requireAdmin, async (_req, res) => {
  try {
    const result = await runDailyWorldNewsJob({ force: true, initiatedBy: "admin" });
    res.json({
      success: true,
      message: result.skipped
        ? result.reason || "No world news articles could be fetched."
        : `Sent daily random worldwide news (${result.articlesCount} stories) to ${result.sentCount} subscriber(s).`,
      ...result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to dispatch daily world news" });
  }
});

export { sendEmail };
export default router;
