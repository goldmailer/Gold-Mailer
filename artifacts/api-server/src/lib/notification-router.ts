import { pool } from "@workspace/db";
import { sendEmailViaSmtp } from "./email";

export interface NotificationPayload {
  toEmail: string;
  userId?: number;
  subject: string;
  title?: string;
  message: string;
  type?: "verification" | "password_reset" | "security_alert" | "transaction" | "general";
  code?: string;
  meta?: Record<string, any>;
  skipDirectEmail?: boolean;
}

export interface RouteResult {
  success: boolean;
  channel: "goldmailer" | "gmail" | "email";
  inboxDelivered?: boolean;
  externalDelivered?: boolean;
  error?: string;
}

function escapeBasic(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBrandedHtml(title: string, message: string, code?: string): string {
  return `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f5f9;">
      <tr><td align="center" style="padding:28px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr><td style="background:linear-gradient(135deg,#0369a1 0%,#0ea5e9 100%);padding:20px 24px;text-align:center;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
              <tr>
                <td style="padding-right:10px;vertical-align:middle;"><img src="https://paygigs.online/icon-192.png" width="36" height="36" alt="PayGigs" style="display:block;border-radius:9px;background:#fff;" /></td>
                <td style="vertical-align:middle;text-align:left;"><p style="margin:0;font-size:20px;font-weight:900;color:#ffffff;">PayGigs</p></td>
              </tr>
            </table>
          </td></tr>
          <tr><td style="padding:26px 24px;color:#0f172a;">
            <h2 style="margin:0 0 10px;font-size:20px;font-weight:800;color:#0f172a;">${escapeBasic(title)}</h2>
            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">${escapeBasic(message)}</p>
            ${
              code
                ? `<div style="background:#f8fafc;border:2px solid #0ea5e9;border-radius:12px;padding:18px;text-align:center;margin:16px 0;">
                    <div style="display:inline-block;background:#0f172a;color:#ffffff;font-size:34px;font-weight:900;letter-spacing:8px;font-family:'Courier New',monospace;padding:10px 20px;border-radius:8px;">${escapeBasic(code)}</div>
                   </div>`
                : ""
            }
          </td></tr>
          <tr><td style="background:#0f172a;padding:16px 24px;text-align:center;font-size:11px;color:#94a3b8;">
            PayGigs &middot; <a href="https://paygigs.online" style="color:#38bdf8;text-decoration:none;">paygigs.online</a> &middot; partner@paygigs.online
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body></html>`;
}

export async function routeNotification(payload: NotificationPayload): Promise<RouteResult> {
  const { toEmail, userId, subject, title, message, type = "general", code, skipDirectEmail } = payload;
  const targetEmail = (toEmail || "").trim().toLowerCase();

  let signupMethod = "email";
  let goldmailerId: string | null = null;
  let goldmailerEmail: string | null = null;
  let resolvedUserId: number | undefined = userId;

  try {
    let userRow: any = null;
    if (resolvedUserId) {
      const res = await pool.query(
        "SELECT id, email, signup_method, goldmailer_id, goldmailer_email FROM users WHERE id = $1 LIMIT 1",
        [resolvedUserId]
      );
      userRow = res.rows[0];
    } else if (targetEmail) {
      const res = await pool.query(
        "SELECT id, email, signup_method, goldmailer_id, goldmailer_email FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
        [targetEmail]
      );
      userRow = res.rows[0];
    }

    if (userRow) {
      resolvedUserId = userRow.id;
      signupMethod = userRow.signup_method || (userRow.email?.endsWith("@gmail.com") ? "gmail" : "email");
      goldmailerId = userRow.goldmailer_id;
      goldmailerEmail = userRow.goldmailer_email;
    } else if (targetEmail.endsWith("@gmail.com")) {
      signupMethod = "gmail";
    } else if (targetEmail.endsWith("@goldmailer.xyz")) {
      signupMethod = "goldmailer";
    }
  } catch (err) {
    console.error("[Notification Router] DB lookup error:", err);
  }

  const notificationTitle = title || subject;
  console.log(`[Notification Router] Route notification "${subject}" for ${targetEmail} (method: ${signupMethod})`);

  if (signupMethod === "goldmailer") {
    let inboxDelivered = false;
    if (resolvedUserId) {
      try {
        await pool.query(
          `INSERT INTO user_inbox (user_id, title, message, type) VALUES ($1, $2, $3, $4)`,
          [
            resolvedUserId,
            notificationTitle,
            code ? `${message} Verification Code: ${code}` : message,
            type,
          ]
        );
        inboxDelivered = true;
      } catch (inboxErr) {
        console.error("[Notification Router] Goldmailer user_inbox insert error:", inboxErr);
      }
    }

    let externalDelivered = false;
    try {
      const gmApiUrl = process.env.GOLDMAILER_API_URL || "https://goldmailer.xyz/api/notifications";
      const gmApiKey = process.env.GOLDMAILER_API_KEY || "gm_internal_secret_key";
      const apiRes = await fetch(gmApiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${gmApiKey}`,
        },
        body: JSON.stringify({
          goldmailer_id: goldmailerId,
          goldmailer_email: goldmailerEmail || targetEmail,
          subject,
          title: notificationTitle,
          message,
          code,
          type,
          timestamp: new Date().toISOString(),
        }),
      });
      if (apiRes.ok) {
        externalDelivered = true;
      }
    } catch {}

    const targetGoldmailerEmail = goldmailerEmail || (targetEmail.endsWith("@goldmailer.xyz") ? targetEmail : null);
    if (targetGoldmailerEmail) {
      try {
        await sendEmailViaSmtp({
          from: "PayGigs <partner@paygigs.online>",
          to: targetGoldmailerEmail,
          subject: `PayGigs: ${subject}`,
          html: buildBrandedHtml(notificationTitle, message, code),
          text: `${notificationTitle}\n\n${message}\n${code ? `Code: ${code}\n` : ""}\nPayGigs — https://paygigs.online`,
        });
      } catch {}
    }

    return {
      success: true,
      channel: "goldmailer",
      inboxDelivered,
      externalDelivered,
    };
  }

  // Avoid sending a duplicate plain email when caller sends the full rich template right after.
  if (skipDirectEmail) {
    return {
      success: true,
      channel: signupMethod === "gmail" ? "gmail" : "email",
      externalDelivered: false,
    };
  }

  try {
    await sendEmailViaSmtp({
      to: targetEmail,
      subject,
      html: buildBrandedHtml(notificationTitle, message, code),
      text: `${notificationTitle}\n\n${message}\n${code ? `Code: ${code}` : ""}\n\nPayGigs — https://paygigs.online`,
    });
    return {
      success: true,
      channel: signupMethod === "gmail" ? "gmail" : "email",
      externalDelivered: true,
    };
  } catch (err: any) {
    console.error("[Notification Router] Direct email delivery failed:", err?.message || err);
    return {
      success: false,
      channel: signupMethod === "gmail" ? "gmail" : "email",
      error: err?.message,
    };
  }
}

export async function sendNotification(user: any, message: string, subject: string = "PayGigs Notification") {
  if (user?.signup_method === "goldmailer" || user?.signupMethod === "goldmailer") {
    const to = user.goldmailer_email || user.goldmailerEmail || user.email;
    try {
      await fetch("https://goldmailer.xyz/api/send-notification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, message, subject }),
      });
    } catch (e) {
      console.warn("[Goldmailer Notification Warning]:", e);
    }
  } else {
    const to = user?.email;
    if (to) {
      routeNotification({
        toEmail: to,
        userId: user.id,
        subject,
        message,
      }).catch(() => {});
    }
  }
}
