import { pool } from "@workspace/db";
import { sendEmailViaResend } from "./email";

export interface NotificationPayload {
  toEmail: string;
  userId?: number;
  subject: string;
  title?: string;
  message: string;
  type?: "verification" | "password_reset" | "security_alert" | "transaction" | "general";
  code?: string;
  meta?: Record<string, any>;
}

export interface RouteResult {
  success: boolean;
  channel: "goldmailer" | "gmail" | "email";
  inboxDelivered?: boolean;
  externalDelivered?: boolean;
  error?: string;
}

/**
 * Universal Notification Router
 * 
 * Enforces strict routing:
 * IF signup_method == 'goldmailer':
 *   - ALL notifications MUST go to their Goldmailer account
 *   - Use Gold-Mailer repo API to send: verification codes, password reset, security alerts, all notifications
 *   - Do NOT send to direct Gmail
 * 
 * IF signup_method == 'gmail':
 *   - Send notifications directly to Gmail via SMTP/Gmail API / Provider
 */
export async function routeNotification(payload: NotificationPayload): Promise<RouteResult> {
  const { toEmail, userId, subject, title, message, type = "general", code } = payload;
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

  // =========================================================================
  // IF signup_method == 'goldmailer'
  // =========================================================================
  if (signupMethod === "goldmailer") {
    console.log(`[Notification Router] -> Routing to Goldmailer account only. Suppressing direct Gmail.`);

    // 1. Deliver to Gold-Mailer Account Inbox (user_inbox in DB)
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
        console.log(`[Notification Router] Delivered to Goldmailer account user_inbox for user #${resolvedUserId}`);
      } catch (inboxErr) {
        console.error("[Notification Router] Goldmailer user_inbox insert error:", inboxErr);
      }
    }

    // 2. Dispatch via Gold-Mailer Repo API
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
        console.log("[Notification Router] Goldmailer API dispatch success");
      }
    } catch {
      // Offline/sandbox fallback
    }

    // 3. Deliver to linked Goldmailer inbox email if configured (from noreply@mail.goldmailer.xyz)
    const targetGoldmailerEmail = goldmailerEmail || (targetEmail.endsWith("@goldmailer.xyz") ? targetEmail : null);
    if (targetGoldmailerEmail) {
      try {
        await sendEmailViaResend({
          from: "GoldMailer <noreply@mail.goldmailer.xyz>",
          to: targetGoldmailerEmail,
          subject: `GoldMailer: ${subject}`,
          html: `<div style="background:#111;color:#fff;padding:24px;border-radius:12px;font-family:sans-serif;"><h2 style="color:#f59e0b;">${notificationTitle}</h2><p>${message}</p>${code ? `<div style="font-size:32px;font-weight:900;letter-spacing:6px;color:#f59e0b;padding:12px 24px;background:#1a1a1a;display:inline-block;border-radius:8px;margin:16px 0;">${code}</div>` : ""}<p style="font-size:12px;color:#888;">Delivered directly to your Goldmailer.xyz account.</p></div>`,
          text: `${notificationTitle}\n\n${message}\n${code ? `Code: ${code}\n` : ""}\nDelivered to your Goldmailer account.`,
        });
      } catch (emailErr) {
        console.warn("[Notification Router] Goldmailer email deliver note:", emailErr);
      }
    }

    // STRICT: Do NOT send to direct Gmail
    return {
      success: true,
      channel: "goldmailer",
      inboxDelivered,
      externalDelivered,
    };
  }

  // =========================================================================
  // IF signup_method == 'gmail' (or default email)
  // =========================================================================
  console.log(`[Notification Router] -> Sending directly to Gmail via SMTP/Gmail API / Resend provider for ${targetEmail}`);
  try {
    const res = await sendEmailViaResend({
      to: targetEmail,
      subject,
      html: `<div style="background:#111;color:#fff;padding:24px;border-radius:12px;font-family:sans-serif;"><h2 style="color:#00ff88;">${notificationTitle}</h2><p>${message}</p>${code ? `<div style="font-size:32px;font-weight:900;letter-spacing:6px;color:#00ff88;padding:12px 24px;background:#1a1a1a;display:inline-block;border-radius:8px;margin:16px 0;">${code}</div>` : ""}</div>`,
      text: `${notificationTitle}\n\n${message}\n${code ? `Code: ${code}` : ""}`,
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


export async function sendNotification(user: any, message: string, subject: string = "TaskNest Notification") {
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
    // Send to gmail directly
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
