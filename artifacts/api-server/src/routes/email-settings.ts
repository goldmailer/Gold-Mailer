import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAdmin } from "../lib/auth-middleware";
import {
  sendEmail,
  sendWithBrevo,
  sendWithResend,
  sendWithSmtp,
  getEmailFailoverState,
  setActiveEmailProvider,
  resetEmailQuotaCounters,
  parseProviderOrder,
  normalizeProvider,
  getBrevoApiKey,
  getResendApiKey,
  isProviderConfigured,
  normalizeSmtpPort,
  normalizeSmtpSecure,
  normalizeSmtpPassword,
  setMemorySmtpConfig,
  verifySmtpConnection,
  type EmailProvider,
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
        "active_provider" text NOT NULL DEFAULT 'brevo',
        "sender_email" text NOT NULL DEFAULT 'noreply@paygigs.online',
        "sender_name" text NOT NULL DEFAULT 'PayGigs',
        "domain" text NOT NULL DEFAULT 'paygigs.online',
        "fallback_enabled" boolean NOT NULL DEFAULT true,
        "brevo_daily_limit" integer NOT NULL DEFAULT 300,
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
      INSERT INTO "email_settings" (id, active_provider, sender_email, sender_name, fallback_enabled)
      VALUES (1, 'brevo', 'noreply@paygigs.online', 'PayGigs', true)
      ON CONFLICT (id) DO NOTHING;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "provider_order" text NOT NULL DEFAULT 'brevo,resend,smtp';
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "resend_daily_limit" integer NOT NULL DEFAULT 100;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_daily_limit" integer NOT NULL DEFAULT 500;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "brevo_sent_today" integer NOT NULL DEFAULT 0;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "resend_sent_today" integer NOT NULL DEFAULT 0;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_sent_today" integer NOT NULL DEFAULT 0;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "quota_reset_date" text;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "exhausted_providers" text NOT NULL DEFAULT '';
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "last_failover_reason" text;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "last_failover_at" timestamp;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_host" text;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_port" integer DEFAULT 587;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_secure" boolean NOT NULL DEFAULT false;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_user" text;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_pass" text;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_from_email" text;
      ALTER TABLE "email_settings" ADD COLUMN IF NOT EXISTS "smtp_from_name" text;
    `);
    emailSchemaReady = true;
  } catch (err) {
    console.warn("[email_settings schema guard warning]:", (err as any)?.message || err);
  }
}

// GET /api/admin/email-settings (and /api/email-settings)
router.get(["/admin/email-settings", "/email-settings"], requireAdmin, async (_req, res) => {
  try {
    const state = await getEmailFailoverState();
    const [hasBrevoKey, hasResendKey, hasSmtpConfig] = await Promise.all([
      isProviderConfigured("brevo"),
      isProviderConfigured("resend"),
      isProviderConfigured("smtp"),
    ]);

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
      providerOrder: state.providerOrder,
      fallbackEnabled: state.fallbackEnabled,
      senderEmail: state.senderEmail,
      senderName: state.senderName,
      domain: "paygigs.online",
      sentToday: state.sentToday,
      limits: state.limits,
      exhaustedProviders: state.exhaustedProviders,
      quotaResetDate: state.quotaResetDate,
      lastFailoverReason: state.lastFailoverReason,
      lastFailoverAt: state.lastFailoverAt,
      smtpConfig: state.smtp,
      providers: {
        brevo: {
          id: "brevo",
          name: "Brevo (Sendinblue)",
          dailyLimit: state.limits.brevo,
          sentToday: state.sentToday.brevo,
          exhausted: state.exhaustedProviders.includes("brevo"),
          configured: hasBrevoKey && Boolean(getBrevoApiKey()),
          senderEmail: state.senderEmail,
          senderName: state.senderName,
          endpoint: "https://api.brevo.com/v3/smtp/email",
          features: [
            `${state.limits.brevo} emails/day free tier`,
            "Direct REST API v3",
            "Auto-switches to Provider 2 when quota finishes",
          ],
          domainNotice:
            "Domain authentication on paygigs.online (SPF & DKIM) is recommended in Brevo dashboard. Auto-failover routes to Resend -> SMTP if quota runs out.",
        },
        resend: {
          id: "resend",
          name: "Resend",
          dailyLimit: state.limits.resend,
          sentToday: state.sentToday.resend,
          exhausted: state.exhaustedProviders.includes("resend"),
          configured: hasResendKey && Boolean(getResendApiKey()),
          senderEmail: state.senderEmail,
          senderName: state.senderName,
          endpoint: "https://api.resend.com/emails",
          features: [
            `${state.limits.resend} emails/day free tier`,
            "Official Resend SDK & REST",
            "Auto-switches to SMTP (Provider 3) when quota finishes",
          ],
          domainNotice: "Configured for paygigs.online via Resend API key.",
        },
        smtp: {
          id: "smtp",
          name: "Custom SMTP",
          dailyLimit: state.limits.smtp,
          sentToday: state.sentToday.smtp,
          exhausted: state.exhaustedProviders.includes("smtp"),
          configured: hasSmtpConfig,
          senderEmail: state.smtp.fromEmail || state.senderEmail,
          senderName: state.smtp.fromName || state.senderName,
          endpoint: state.smtp.host ? `${state.smtp.host}:${state.smtp.port}` : "Not configured",
          features: [
            "Works with Gmail App Password, cPanel, Zoho & PrivateEmail",
            "3rd fallback provider for OTP & verification codes",
            "Encrypted TLS/SSL delivery via Nodemailer",
          ],
          domainNotice:
            state.smtp.host
              ? `Connected to ${state.smtp.host}:${state.smtp.port} (${state.smtp.secure ? "SSL/TLS" : "STARTTLS"}).`
              : "Enter your SMTP host, port, username, and password/app password to activate Provider 3 failover.",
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
    const fallbackEnabled = req.body?.fallbackEnabled;
    const rawOrder = req.body?.providerOrder;
    const smtp = req.body?.smtpConfig || req.body?.smtp;
    const limits = req.body?.limits;

    const current = await getEmailFailoverState();
    let nextProvider: EmailProvider = current.activeProvider;
    if (rawProvider !== undefined) {
      const parsed = normalizeProvider(rawProvider);
      if (!parsed) {
        res.status(400).json({ error: "Invalid activeProvider. Must be 'brevo', 'resend', or 'smtp'." });
        return;
      }
      nextProvider = parsed;
    }

    const cleanFallback = fallbackEnabled !== undefined ? Boolean(fallbackEnabled) : current.fallbackEnabled;
    const nextOrder = rawOrder ? parseProviderOrder(rawOrder) : current.providerOrder;

    const brevoLimit = Math.max(1, Number(limits?.brevo ?? current.limits.brevo) || 300);
    const resendLimit = Math.max(1, Number(limits?.resend ?? current.limits.resend) || 100);
    const smtpLimit = Math.max(1, Number(limits?.smtp ?? current.limits.smtp) || 500);

    // If manually activating a provider, clear it from today's exhausted list
    const nextExhausted =
      rawProvider !== undefined
        ? current.exhaustedProviders.filter((p) => p !== nextProvider)
        : current.exhaustedProviders;

    // Optional SMTP fields update (preserve existing smtp_pass if not provided or masked)
    const smtpHost = smtp?.host !== undefined ? String(smtp.host).trim() : undefined;
    const smtpPort = smtp?.port !== undefined ? normalizeSmtpPort(smtp.port, 587) : undefined;
    const effectivePort = smtpPort ?? current.smtp.port ?? 587;
    const smtpSecure =
      smtp?.secure !== undefined || smtp?.port !== undefined
        ? normalizeSmtpSecure(effectivePort, smtp?.secure !== undefined ? Boolean(smtp.secure) : current.smtp.secure)
        : undefined;
    const smtpUser = smtp?.user !== undefined ? String(smtp.user).trim() : undefined;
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
         brevo_daily_limit, resend_daily_limit, smtp_daily_limit,
         exhausted_providers, updated_at
       )
       VALUES (1, $1, $2, $3, $4, $5, $6, $7, now())
       ON CONFLICT (id) DO UPDATE SET
         active_provider = EXCLUDED.active_provider,
         fallback_enabled = EXCLUDED.fallback_enabled,
         provider_order = EXCLUDED.provider_order,
         brevo_daily_limit = EXCLUDED.brevo_daily_limit,
         resend_daily_limit = EXCLUDED.resend_daily_limit,
         smtp_daily_limit = EXCLUDED.smtp_daily_limit,
         exhausted_providers = EXCLUDED.exhausted_providers,
         updated_at = now()`,
      [
        nextProvider,
        cleanFallback,
        nextOrder.join(","),
        brevoLimit,
        resendLimit,
        smtpLimit,
        nextExhausted.join(","),
      ]
    );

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

    await setActiveEmailProvider(nextProvider, {
      clearExhaustedForProvider: rawProvider !== undefined,
    });

    const updated = await getEmailFailoverState();

    res.json({
      success: true,
      message: smtp
        ? `Email & SMTP settings saved. Active provider: ${updated.activeProvider.toUpperCase()}`
        : `Active email provider switched to ${updated.activeProvider.toUpperCase()}`,
      activeProvider: updated.activeProvider,
      provider: updated.activeProvider,
      providerOrder: updated.providerOrder,
      fallbackEnabled: updated.fallbackEnabled,
      smtpConfig: updated.smtp,
      updatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[Email Settings POST Error]:", err);
    res.status(500).json({ error: "Failed to update email settings", message: err?.message });
  }
});

// POST /api/admin/email-settings/reset-quota
router.post(["/admin/email-settings/reset-quota", "/email-settings/reset-quota"], requireAdmin, async (req, res) => {
  try {
    const provider = normalizeProvider(req.body?.provider) || undefined;
    await resetEmailQuotaCounters(provider);
    if (!provider) {
      const state = await getEmailFailoverState();
      await setActiveEmailProvider(state.providerOrder[0] || "brevo", {
        clearExhaustedForProvider: true,
        failoverReason: null,
      });
    }
    const updated = await getEmailFailoverState();
    res.json({
      success: true,
      message: provider
        ? `Reset daily quota counter for ${provider.toUpperCase()}`
        : "Reset daily quota counters for all email providers",
      activeProvider: updated.activeProvider,
      sentToday: updated.sentToday,
      exhaustedProviders: updated.exhaustedProviders,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to reset email quota" });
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
    const toEmail = String(req.body?.to || req.body?.recipient || "1xemailsupportbox@gmail.com").trim();
    const requestedProvider = normalizeProvider(req.body?.provider);

    if (!toEmail || !toEmail.includes("@")) {
      res.status(400).json({ error: "Valid recipient email address is required" });
      return;
    }

    const testSubject = `PayGigs Email Provider Test (${new Date().toLocaleTimeString()})`;
    const testHtml = `
      <div style="font-family: Arial, sans-serif; background-color: #0a0a0a; color: #ffffff; padding: 24px; border-radius: 12px; border: 1px solid #262626;">
        <div style="display: flex; align-items: center; margin-bottom: 16px;">
          <div style="width: 36px; height: 36px; border-radius: 8px; background: #00ff88; color: #000; font-weight: 900; line-height: 36px; text-align: center; margin-right: 12px;">PG</div>
          <h2 style="margin: 0; color: #00ff88;">PayGigs Test Email</h2>
        </div>
        <p style="color: #d4d4d8; font-size: 14px; line-height: 1.6;">
          This is a live test email from your PayGigs 3-provider email failover system (Brevo → Resend → SMTP).
        </p>
        <div style="background: #141414; border: 1px solid #333; border-radius: 8px; padding: 14px; margin: 16px 0;">
          <p style="margin: 4px 0; font-size: 13px;"><strong>Provider Mode:</strong> ${requestedProvider ? requestedProvider.toUpperCase() : "Auto (Active + Failover)"}</p>
          <p style="margin: 4px 0; font-size: 13px;"><strong>Time:</strong> ${new Date().toUTCString()}</p>
        </div>
        <p style="color: #71717a; font-size: 12px;">If you received this message, your email dispatch pipeline is functioning properly!</p>
      </div>
    `;

    let result;
    if (requestedProvider === "brevo") {
      result = await sendWithBrevo({
        to: toEmail,
        subject: testSubject,
        html: testHtml,
        text: `PayGigs Live Email Test dispatched via Brevo to ${toEmail}`,
      });
    } else if (requestedProvider === "resend") {
      result = await sendWithResend({
        to: toEmail,
        subject: testSubject,
        html: testHtml,
        text: `PayGigs Live Email Test dispatched via Resend to ${toEmail}`,
      });
    } else if (requestedProvider === "smtp") {
      result = await sendWithSmtp({
        to: toEmail,
        subject: testSubject,
        html: testHtml,
        text: `PayGigs Live Email Test dispatched via SMTP to ${toEmail}`,
      });
    } else {
      result = await sendEmail({
        to: toEmail,
        subject: testSubject,
        html: testHtml,
        text: `PayGigs Live Email Test to ${toEmail}`,
      });
    }

    res.json({
      success: true,
      message: result.fallbackUsed
        ? `Sent via ${result.provider.toUpperCase()} (auto-switched after primary provider error/quota)`
        : `Test email sent successfully via ${result.provider.toUpperCase()}!`,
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

export default router;
