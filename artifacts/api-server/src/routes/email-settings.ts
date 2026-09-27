import { Router } from "express";
import { pool } from "@workspace/db";
import {
  sendEmail,
  sendWithBrevo,
  sendWithResend,
  getActiveEmailProvider,
  setActiveEmailProvider,
  getBrevoApiKey,
  getResendApiKey,
  type EmailProvider,
} from "../lib/email-provider";

const router = Router();

// GET /api/admin/email-settings (and /api/email-settings)
router.get(["/admin/email-settings", "/email-settings"], async (_req, res) => {
  try {
    let activeProvider: EmailProvider = "brevo";
    let senderEmail = "noreply@tasknest.name.ng";
    let senderName = "TaskNest";
    let fallbackEnabled = true;
    let updatedAt = new Date().toISOString();

    const row = await pool.query(
      `SELECT * FROM email_settings WHERE id = 1 LIMIT 1`
    ).catch(() => null);

    if (row?.rows?.[0]) {
      const data = row.rows[0];
      activeProvider = (data.active_provider === "resend" ? "resend" : "brevo") as EmailProvider;
      senderEmail = data.sender_email || senderEmail;
      senderName = data.sender_name || senderName;
      fallbackEnabled = data.fallback_enabled ?? true;
      updatedAt = data.updated_at ? new Date(data.updated_at).toISOString() : updatedAt;
    } else {
      activeProvider = await getActiveEmailProvider();
    }

    const hasBrevoKey = Boolean(getBrevoApiKey());
    const hasResendKey = Boolean(getResendApiKey());

    res.json({
      success: true,
      activeProvider,
      provider: activeProvider,
      fallbackEnabled,
      senderEmail,
      senderName,
      domain: "tasknest.name.ng",
      providers: {
        brevo: {
          id: "brevo",
          name: "Brevo (Sendinblue)",
          dailyLimit: 300,
          configured: hasBrevoKey,
          senderEmail: "noreply@tasknest.name.ng",
          senderName: "TaskNest",
          endpoint: "https://api.brevo.com/v3/smtp/email",
          features: [
            "300 emails/day free tier",
            "Direct SMTP & REST API v3",
            "Automatic failover recipient",
          ],
          domainNotice:
            "Domain authentication on tasknest.name.ng (SPF & DKIM) is required in Brevo dashboard for 100% deliverability. Auto-failover will route through Resend if Brevo is restricted.",
        },
        resend: {
          id: "resend",
          name: "Resend",
          dailyLimit: 100,
          configured: hasResendKey,
          senderEmail: "noreply@tasknest.name.ng",
          senderName: "TaskNest",
          endpoint: "https://api.resend.com/emails",
          features: [
            "100 emails/day free tier",
            "Official Resend SDK & REST",
            "Automatic failover recipient",
          ],
          domainNotice: "Configured for tasknest.name.ng via Resend API key.",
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
router.post(["/admin/email-settings", "/email-settings"], async (req, res) => {
  try {
    const rawProvider = req.body?.activeProvider || req.body?.provider;
    const fallbackEnabled = req.body?.fallbackEnabled;

    if (!rawProvider || (rawProvider !== "brevo" && rawProvider !== "resend")) {
      res.status(400).json({ error: "Invalid activeProvider. Must be 'brevo' or 'resend'." });
      return;
    }

    const cleanProvider: EmailProvider = rawProvider;
    const cleanFallback = fallbackEnabled !== undefined ? Boolean(fallbackEnabled) : true;

    // Update email_settings table
    await pool.query(
      `INSERT INTO email_settings (id, active_provider, fallback_enabled, updated_at) 
       VALUES (1, $1, $2, now()) 
       ON CONFLICT (id) DO UPDATE SET 
         active_provider = EXCLUDED.active_provider, 
         fallback_enabled = EXCLUDED.fallback_enabled, 
         updated_at = now()`,
      [cleanProvider, cleanFallback]
    ).catch(async () => {
      await setActiveEmailProvider(cleanProvider);
    });

    // Sync to settings table
    await pool.query(
      `INSERT INTO settings (key, value, updated_at) 
       VALUES ('active_email_provider', $1, now()) 
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [cleanProvider]
    ).catch(() => null);

    res.json({
      success: true,
      message: `Active email provider switched to ${cleanProvider.toUpperCase()}`,
      activeProvider: cleanProvider,
      provider: cleanProvider,
      fallbackEnabled: cleanFallback,
      updatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[Email Settings POST Error]:", err);
    res.status(500).json({ error: "Failed to update email settings", message: err?.message });
  }
});

// POST /api/admin/email-settings/test
router.post(["/admin/email-settings/test", "/email-settings/test"], async (req, res) => {
  try {
    const toEmail = String(req.body?.to || req.body?.recipient || "1xemailsupportbox@gmail.com").trim();
    const requestedProvider = String(req.body?.provider || "").toLowerCase().trim();

    if (!toEmail || !toEmail.includes("@")) {
      res.status(400).json({ error: "Valid recipient email address is required" });
      return;
    }

    const testSubject = `TaskNest Email Provider Test (${new Date().toLocaleTimeString()})`;
    const testHtml = `
      <div style="font-family: Arial, sans-serif; background-color: #0a0a0a; color: #ffffff; padding: 24px; border-radius: 12px; border: 1px solid #262626;">
        <div style="display: flex; align-items: center; margin-bottom: 16px;">
          <div style="width: 36px; height: 36px; border-radius: 8px; background: #00ff88; color: #000; font-weight: 900; line-height: 36px; text-align: center; margin-right: 12px;">TN</div>
          <h2 style="margin: 0; color: #00ff88;">TaskNest Test Email</h2>
        </div>
        <p style="color: #d4d4d8; font-size: 14px; line-height: 1.6;">
          This is a live test email from your TaskNest email provider toggle system.
        </p>
        <div style="background: #141414; border: 1px solid #333; border-radius: 8px; padding: 14px; margin: 16px 0;">
          <p style="margin: 4px 0; font-size: 13px;"><strong>Provider:</strong> ${requestedProvider || "Auto (Current Active Provider)"}</p>
          <p style="margin: 4px 0; font-size: 13px;"><strong>Sender:</strong> TaskNest &lt;noreply@tasknest.name.ng&gt;</p>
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
        text: `TaskNest Live Email Test dispatched via Brevo to ${toEmail}`,
      });
    } else if (requestedProvider === "resend") {
      result = await sendWithResend({
        to: toEmail,
        subject: testSubject,
        html: testHtml,
        text: `TaskNest Live Email Test dispatched via Resend to ${toEmail}`,
      });
    } else {
      result = await sendEmail({
        to: toEmail,
        subject: testSubject,
        html: testHtml,
        text: `TaskNest Live Email Test to ${toEmail}`,
      });
    }

    res.json({
      success: true,
      message: `Test email sent successfully via ${result.provider.toUpperCase()}!`,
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

export default router;
