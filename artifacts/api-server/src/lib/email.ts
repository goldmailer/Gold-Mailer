import { routeNotification } from "./notification-router";
import {
  sendEmail,
  sendWithBrevo,
  sendWithResend,
  sendWithSmtp,
  getActiveEmailProvider,
  getResendApiKey,
} from "./email-provider";
import { buildUnsubscribeUrl, type UnsubscribeCategory } from "./email-preferences";
export { sendEmail, sendWithBrevo, sendWithResend, sendWithSmtp, getActiveEmailProvider, getResendApiKey };

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function sanitizeHttpUrl(rawUrl: string, fallback = "https://tasknest.name.ng"): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {}
  return fallback;
}

export function getFromAddress(): string {
  const configured = (process.env.FROM_EMAIL || "").trim().replace(/^["']|["']$/g, "");
  if (configured) {
    if (configured.includes("<") && configured.includes(">")) {
      return configured;
    }
    return `Task Nest <${configured}>`;
  }
  return "Task Nest <noreply@tasknest.name.ng>";
}

export async function sendEmailViaResend(options: {
  from?: string;
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  headers?: Record<string, string>;
}): Promise<{ data: any; error: any }> {
  const res = await sendEmail({
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
    headers: options.headers,
  });
  return {
    data: res.data || { id: res.messageId, provider: res.provider, fallbackUsed: res.fallbackUsed },
    error: null,
  };
}

const FROM = "Task Nest <noreply@tasknest.name.ng>";
const ADMIN_EMAIL = "1xemailsupportbox@gmail.com";

function baseHtml(title: string, preheader: string, bodyContent: string, unsubscribeUrl?: string): string {
  const safeUnsub = sanitizeHttpUrl(unsubscribeUrl || "https://tasknest.name.ng/unsubscribe", "https://tasknest.name.ng/unsubscribe");
  return `<!DOCTYPE html><html lang="en"><head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head><body style="margin:0;padding:0;background-color:#0a0a0a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#ffffff;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;color:#0a0a0a;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0a0a0a;min-height:100vh;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#121212;border-radius:18px;overflow:hidden;border:1px solid #262626;box-shadow:0 12px 40px rgba(0,0,0,0.6);">
          <!-- Header with Logo and Brand -->
          <tr>
            <td style="background-color:#171717;border-bottom:1px solid #262626;padding:26px 30px;text-align:center;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <div style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg, #00ff88 0%, #00aa55 100%);color:#000000;font-weight:900;font-size:22px;line-height:44px;text-align:center;box-shadow:0 4px 15px rgba(0,255,136,0.35);">
                      TN
                    </div>
                  </td>
                  <td style="vertical-align:middle;text-align:left;">
                    <p style="margin:0;font-size:22px;font-weight:900;letter-spacing:1.5px;color:#ffffff;font-family:Arial,sans-serif;">
                      TASK <span style="color:#00ff88;">NEST</span>
                    </p>
                    <p style="margin:2px 0 0;font-size:11px;color:#00ff88;font-weight:700;letter-spacing:1px;text-transform:uppercase;">
                      Earn Online By Completing Simple Tasks
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Body -->
          <tr>
            <td style="padding:32px 30px;color:#ededed;">
              ${bodyContent}
            </td>
          </tr>
          <!-- Quick Platform Links -->
          <tr>
            <td style="background-color:#151515;border-top:1px solid #222222;padding:18px 30px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="font-size:12px;color:#888888;">
                    <a href="https://tasknest.name.ng/surveys" style="color:#00ff88;text-decoration:none;font-weight:700;margin:0 8px;">Surveys</a> &bull;
                    <a href="https://tasknest.name.ng/tasks" style="color:#00ff88;text-decoration:none;font-weight:700;margin:0 8px;">Tasks</a> &bull;
                    <a href="https://tasknest.name.ng/microjobs" style="color:#ffffff;text-decoration:none;font-weight:600;margin:0 8px;">Microjobs</a> &bull;
                    <a href="https://tasknest.name.ng/dashboard" style="color:#ffffff;text-decoration:none;font-weight:600;margin:0 8px;">Dashboard</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color:#0d0d0d;border-top:1px solid #1f1f1f;padding:22px 30px;text-align:center;">
              <p style="margin:0 0 6px;font-size:12px;color:#888888;">
                Need help? Contact our support desk at <a href="mailto:${ADMIN_EMAIL}" style="color:#00ff88;text-decoration:none;">${ADMIN_EMAIL}</a>
              </p>
              <p style="margin:0 0 8px;font-size:11px;color:#555555;">
                &copy; ${new Date().getFullYear()} Task Nest. All rights reserved. Connecting workers and advertisers worldwide.
              </p>
              <p style="margin:0;font-size:11px;color:#666666;">
                <a href="${escapeHtml(safeUnsub)}" style="color:#888888;text-decoration:underline;">Manage Email Preferences / Unsubscribe</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body></html>`;
}

function getSharedHeaders(ref: string, recipientEmail?: string, category?: UnsubscribeCategory) {
  const unsubUrl = recipientEmail ? buildUnsubscribeUrl(recipientEmail, category) : "https://tasknest.name.ng/unsubscribe";
  return {
    "List-Unsubscribe": `<mailto:${ADMIN_EMAIL}?subject=unsubscribe>, <${unsubUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    "X-Entity-Ref-ID": `${ref}-${Date.now()}`,
    "X-Mailer": "Task Nest Notification System",
    "Precedence": "transactional",
  };
}

export async function sendVerificationEmail(email: string, code: string) {
  const targetEmail = (email || "").trim().toLowerCase();
  if (!targetEmail) {
    throw new Error("Recipient email address is required");
  }

  // Routing Condition:
  // IF signup_method == "goldmailer": dispatch via Gold-Mailer account/API, NOT direct Gmail.
  // IF signup_method == "gmail": direct to Gmail.
  const routeRes = await routeNotification({
    toEmail: targetEmail,
    subject: "Task Nest Email Verification",
    title: "Verify Your Email Address",
    message: `Your verification code is ${code}. It expires in 10 minutes.`,
    code,
    type: "verification",
  });
  if (routeRes.channel === "goldmailer") {
    return { data: { id: "goldmailer_account_routed" }, error: null };
  }
  const safeCode = escapeHtml(code);
  const plainText = `Welcome to Task Nest! Your verification code is ${code}. It expires in 10 minutes. Use this code to verify your account and start completing paid tasks. - Task Nest Team`;
  const bodyContent = `
    <div style="text-align:left;margin-bottom:20px;">
      <h1 style="margin:0 0 8px;font-size:24px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">
        Verify Your Email Address
      </h1>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#a1a1aa;">
        Thank you for joining <strong>Task Nest</strong> — the micro-task platform where you earn cash by completing simple online actions. Use the verification code below to activate your account:
      </p>
    </div>
    <!-- OTP Code Box -->
    <div style="background-color:#18181b;border:2px solid #00ff88;border-radius:14px;padding:26px;text-align:center;margin:24px 0;box-shadow:0 0 25px rgba(0,255,136,0.15);">
      <p style="margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:2.5px;color:#00ff88;text-transform:uppercase;">
        Your 6-Digit Verification Code
      </p>
      <div style="margin:12px auto;font-size:42px;font-weight:900;letter-spacing:10px;color:#ffffff;font-family:'Courier New',Courier,monospace;background:#0d0d0d;padding:12px 24px;border-radius:10px;display:inline-block;border:1px solid #333333;">
        ${safeCode}
      </div>
      <p style="margin:10px 0 0;font-size:12px;color:#888888;">
        This code is valid for <strong>10 minutes</strong>. Never share this code with anyone.
      </p>
    </div>
    <!-- What is Task Nest Section -->
    <div style="background-color:#161616;border:1px solid #262626;border-radius:12px;padding:20px;margin-bottom:24px;">
      <h3 style="margin:0 0 10px;font-size:14px;font-weight:700;color:#00ff88;letter-spacing:0.5px;text-transform:uppercase;">
        About Task Nest
      </h3>
      <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#cccccc;">
        Task Nest connects global advertisers and content creators with enthusiastic workers worldwide. You can complete tasks on social media (Telegram, YouTube, TikTok, Facebook), submit proofs, and withdraw your earnings directly to your bank account or crypto wallet.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;color:#a1a1aa;">
        <tr>
          <td style="padding:4px 0;">&bull; <strong>Micro Tasks:</strong> Earn per follow, like, review, and comment</td>
        </tr>
        <tr>
          <td style="padding:4px 0;">&bull; <strong>Partner Offerwall:</strong> Complete instant surveys and sponsor offers</td>
        </tr>
        <tr>
          <td style="padding:4px 0;">&bull; <strong>Instant Tracking:</strong> Real-time task review and instant dashboard updates</td>
        </tr>
        <tr>
          <td style="padding:4px 0;">&bull; <strong>Referral Rewards:</strong> Invite your friends and earn commissions</td>
        </tr>
      </table>
    </div>
    <!-- Action Button -->
    <div style="text-align:center;margin:28px 0 16px;">
      <a href="https://tasknest.name.ng/verify-email" style="display:inline-block;background-color:#00ff88;color:#000000;font-size:15px;font-weight:800;text-decoration:none;padding:14px 32px;border-radius:10px;box-shadow:0 4px 15px rgba(0,255,136,0.3);">
        Verify My Account &rarr;
      </a>
    </div>
    <p style="margin:24px 0 0;font-size:13px;color:#888888;text-align:center;">
      If you did not create an account on Task Nest, you can safely ignore this email.
    </p>
  `;

  return await sendEmailViaResend({
    from: getFromAddress(),
    to: targetEmail,
    subject: `Task Nest - Your Verification Code (${code})`,
    html: baseHtml("Task Nest - Your Verification Code", `Your verification code is ${code}. Welcome to Task Nest!`, bodyContent),
    text: plainText,
    headers: getSharedHeaders("verify"),
  });
}

export async function sendAdminNewSignupEmail(userEmail: string) {
  const safeEmail = escapeHtml(userEmail);
  const now = new Date().toUTCString();
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">New User Verified</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#a1a1aa;">A new user has verified their email and joined Task Nest.</p>
    <div style="background:#18181b;border:1px solid #27272a;border-radius:10px;padding:16px;">
      <p style="margin:0;font-size:14px;color:#ededed;"><strong>Email:</strong> ${safeEmail}</p>
      <p style="margin:6px 0 0;font-size:12px;color:#71717a;"><strong>Time:</strong> ${now}</p>
    </div>
  `;
  try {
    await sendEmail({
      to: ADMIN_EMAIL,
      subject: `New User Signup — ${userEmail}`,
      html: baseHtml("New User Signup — Task Nest", `New user verified: ${userEmail}`, bodyContent),
      text: `New Task Nest signup\n\nEmail: ${userEmail}\nTime: ${now}`,
      headers: getSharedHeaders("admin-signup"),
    });
  } catch {}
}

export async function sendAdminKycSubmissionEmail(userEmail: string, kycData: { docType: string; fullName: string; country: string }) {
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">New KYC Document Submitted</h2>
    <div style="background:#18181b;border:1px solid #27272a;border-radius:10px;padding:16px;">
      <p style="margin:0;font-size:14px;color:#ededed;"><strong>User:</strong> ${escapeHtml(userEmail)}</p>
      <p style="margin:6px 0 0;font-size:14px;color:#ededed;"><strong>Full Name:</strong> ${escapeHtml(kycData.fullName)}</p>
      <p style="margin:6px 0 0;font-size:14px;color:#ededed;"><strong>Document:</strong> ${escapeHtml(kycData.docType)}</p>
      <p style="margin:6px 0 0;font-size:14px;color:#ededed;"><strong>Country:</strong> ${escapeHtml(kycData.country)}</p>
    </div>
  `;
  try {
    await sendEmail({
      to: ADMIN_EMAIL,
      subject: `New KYC Submission — ${userEmail}`,
      html: baseHtml("New KYC Submission — Task Nest", `KYC submitted by ${userEmail}`, bodyContent),
      text: `New KYC submission on Task Nest for ${userEmail}`,
      headers: getSharedHeaders("admin-kyc"),
    });
  } catch {}
}

export async function sendUserKycReceivedEmail(email: string, firstName?: string | null) {
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">KYC Document Under Review</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#a1a1aa;line-height:1.6;">
      Hi ${escapeHtml(firstName || "there")}, we've received your identity document and are reviewing it. You'll hear from us within 24–48 hours.
    </p>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "Your Task Nest KYC document is under review",
      html: baseHtml("KYC Submitted — Task Nest", "We've received your identity document and are reviewing it.", bodyContent),
      text: `Hi ${firstName || "there"},\n\nWe've received your KYC document and our team is reviewing it.\n\nTask Nest Team\nhttps://tasknest.name.ng`,
      headers: getSharedHeaders("kyc-received"),
    });
  } catch {}
}

export async function sendWelcomeEmail(email: string, firstName?: string | null) {
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">Welcome to Task Nest!</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#a1a1aa;line-height:1.6;">
      Hi ${escapeHtml(firstName || "there")}, your email address has been confirmed and your Task Nest account is now active.
    </p>
    <div style="text-align:center;margin:24px 0;">
      <a href="https://tasknest.name.ng/dashboard" style="display:inline-block;background-color:#00ff88;color:#0a0a0a;font-size:15px;font-weight:800;text-decoration:none;padding:14px 40px;border-radius:10px;">Go to Dashboard</a>
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "Welcome to Task Nest — Your account is active!",
      html: baseHtml("Account Verified — Task Nest", "Your Task Nest email has been verified.", bodyContent),
      text: `Hi ${firstName || "there"},\n\nYour email has been verified and your Task Nest account is active!\n\nVisit: https://tasknest.name.ng/dashboard\n\nThe Task Nest Team`,
      headers: getSharedHeaders("welcome"),
    });
  } catch {}
}

export async function sendKycApprovedEmail(email: string, firstName?: string | null, bonusAmount = "$20.00") {
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">KYC Approved!</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#a1a1aa;line-height:1.6;">
      Hi ${escapeHtml(firstName || "there")}, your KYC verification is approved and ${bonusAmount} has been credited to your balance.
    </p>
    <div style="text-align:center;margin:24px 0;">
      <a href="https://tasknest.name.ng/dashboard" style="display:inline-block;background-color:#00ff88;color:#0a0a0a;font-size:15px;font-weight:800;text-decoration:none;padding:14px 40px;border-radius:10px;">Go to Dashboard</a>
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "Your Task Nest KYC is Approved — Bonus Credited!",
      html: baseHtml("KYC Approved — Task Nest", `Your KYC is approved and ${bonusAmount} has been credited.`, bodyContent),
      text: `Hi ${firstName || "there"},\n\nYour KYC is approved! Bonus credited.\n\nTask Nest Team\nhttps://tasknest.name.ng`,
      headers: getSharedHeaders("kyc-approved"),
    });
  } catch {}
}

export async function sendKycRejectedEmail(email: string, firstName?: string | null, notes?: string | null) {
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">KYC Verification Update</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#a1a1aa;line-height:1.6;">
      Hi ${escapeHtml(firstName || "there")}, we were unable to verify your identity.${notes ? ` Reason: ${escapeHtml(notes)}` : ""}
    </p>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "Action Required: Re-submit your Task Nest KYC",
      html: baseHtml("KYC Update — Task Nest", "Your KYC verification was unsuccessful.", bodyContent),
      text: `Hi ${firstName || "there"},\n\nPlease re-submit your KYC.\n\nTask Nest Team\nhttps://tasknest.name.ng`,
      headers: getSharedHeaders("kyc-rejected"),
    });
  } catch {}
}

export async function sendPasswordResetEmail(email: string, code: string) {
  const targetEmail = (email || "").trim().toLowerCase();
  if (!targetEmail) {
    throw new Error("Recipient email address is required");
  }

  const routeRes = await routeNotification({
    toEmail: targetEmail,
    subject: `${code} — Your Task Nest password reset code`,
    title: "Reset Your Password",
    message: `Your password reset code is ${code}. It expires in 10 minutes.`,
    code,
    type: "password_reset",
  });
  if (routeRes.channel === "goldmailer") {
    return { data: { id: "goldmailer_account_routed" }, error: null };
  }
  const safeCode = escapeHtml(code);
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">Reset Your Password</h2>
    <div style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:24px;text-align:center;margin:16px 0;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:2px;color:#a1a1aa;text-transform:uppercase;">Reset Code</p>
      <p style="margin:8px 0;font-size:40px;font-weight:900;letter-spacing:8px;color:#00ff88;font-family:'Courier New',Courier,monospace;">${safeCode}</p>
      <p style="margin:4px 0 0;font-size:12px;color:#71717a;">Expires in 10 minutes</p>
    </div>
    <p style="margin:16px 0;font-size:14px;color:#a1a1aa;">Enter this code on the password reset page.</p>
  `;

  return await sendEmailViaResend({
    from: getFromAddress(),
    to: targetEmail,
    subject: `${code} — Your Task Nest password reset code`,
    html: baseHtml("Reset Your Password — Task Nest", `Your password reset code is ${code}`, bodyContent),
    text: `Your Task Nest password reset code is ${code}. It expires in 10 minutes.`,
    headers: getSharedHeaders("password-reset"),
  });
}

export async function sendAdminMessageEmail(email: string, firstName: string | null, subject: string, message: string) {
  const bodyContent = `
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#ffffff;">${escapeHtml(subject)}</h2>
    <div style="background:#18181b;border:1px solid #27272a;border-radius:10px;padding:16px;white-space:pre-wrap;color:#ededed;">
      ${escapeHtml(message)}
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: `Task Nest: ${subject}`,
      html: baseHtml(subject + " — Task Nest", message.slice(0, 100), bodyContent),
      text: `Hi ${firstName || "there"},\n\n${message}\n\nTask Nest\nhttps://tasknest.name.ng`,
      headers: getSharedHeaders("admin-message"),
    });
  } catch {}
}

export const sendUserAccountVerifiedEmail = sendWelcomeEmail;
export const sendInboxNotificationEmail = sendAdminMessageEmail;


export async function sendNewTaskBroadcastEmail(
  users: Array<{ email: string; firstName?: string | null }>,
  task: { title: string; taskType: string; itemType?: "task" | "microjob"; payPerTask: number; description: string; id: number }
): Promise<{ sentCount: number }> {
  if (!users || users.length === 0) return { sentCount: 0 };
  const isMicrojob = task.itemType === "microjob";
  const labelNoun = isMicrojob ? "Microjob" : "Task";
  const safeTitle = escapeHtml(task.title);
  const safeType = escapeHtml(task.taskType);
  const safePay = Number(task.payPerTask).toFixed(2);
  const safeDesc = escapeHtml(task.description);
  const taskUrl = isMicrojob ? "https://tasknest.name.ng/microjobs" : "https://tasknest.name.ng/tasks";

  const bodyContent = `
    <div style="text-align:left;margin-bottom:20px;">
      <span style="display:inline-block;background-color:rgba(0,255,136,0.15);color:#00ff88;font-size:11px;font-weight:800;letter-spacing:1.5px;padding:4px 10px;border-radius:20px;text-transform:uppercase;border:1px solid rgba(0,255,136,0.3);">
        New ${labelNoun} Alert &bull; ${safeType}
      </span>
      <h1 style="margin:12px 0 6px;font-size:22px;font-weight:800;color:#ffffff;">New Paid ${labelNoun} Available!</h1>
      <p style="margin:0;font-size:14px;color:#a1a1aa;">
        A new ${labelNoun.toLowerCase()} has just been posted on Task Nest. Spots are limited, so start now to secure your reward!
      </p>
    </div>

    <!-- Task/Job Card in Email -->
    <div style="background-color:#18181b;border:1px solid #00ff88;border-radius:14px;padding:24px;margin:20px 0;box-shadow:0 0 20px rgba(0,255,136,0.1);">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="vertical-align:top;">
            <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#00ff88;text-transform:uppercase;letter-spacing:1px;">
              ${safeType}
            </p>
            <h2 style="margin:0 0 10px;font-size:18px;font-weight:800;color:#ffffff;">
              ${safeTitle}
            </h2>
            <p style="margin:0;font-size:13px;line-height:1.6;color:#bbbbbb;">
              ${safeDesc}
            </p>
          </td>
          <td style="vertical-align:top;text-align:right;padding-left:16px;">
            <div style="background:#00ff88;color:#000000;font-size:18px;font-weight:900;padding:8px 14px;border-radius:8px;display:inline-block;white-space:nowrap;">
              +$${safePay}
            </div>
          </td>
        </tr>
      </table>
    </div>

    <!-- Instructions / Next Steps -->
    <div style="background-color:#151515;border:1px solid #262626;border-radius:12px;padding:18px;margin-bottom:24px;">
      <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#ffffff;">How to complete this ${labelNoun.toLowerCase()}:</p>
      <ol style="margin:0;padding-left:20px;font-size:12px;line-height:1.8;color:#a1a1aa;">
        <li>Open the Task Nest marketplace and click <strong>Start ${labelNoun}</strong>.</li>
        <li>Follow the instructions and perform the requested action.</li>
        <li>Submit your proof to have $${safePay} credited directly to your balance!</li>
      </ol>
    </div>

    <!-- CTA -->
    <div style="text-align:center;margin:28px 0 16px;">
      <a href="${taskUrl}" style="display:inline-block;background-color:#00ff88;color:#000000;font-size:15px;font-weight:800;text-decoration:none;padding:14px 34px;border-radius:10px;box-shadow:0 4px 15px rgba(0,255,136,0.3);">
        Start ${labelNoun} Now &rarr;
      </a>
    </div>
  `;

  let sentCount = 0;
  for (const user of users) {
    if (!user.email) continue;
    try {
      const unsubUrl = buildUnsubscribeUrl(user.email, "tasks");
      await sendEmail({
        to: user.email,
        subject: `New ${labelNoun} Alert: "${task.title}" — Earn $${safePay}`,
        html: baseHtml(`New ${labelNoun} Alert — Task Nest`, `A new ${labelNoun.toLowerCase()} "${task.title}" is available on Task Nest. Earn $${safePay}!`, bodyContent, unsubUrl),
        text: `New ${labelNoun} on Task Nest: ${task.title}. Reward: $${safePay}. Open ${taskUrl} to complete and earn.\n\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("task-alert", user.email, "tasks"),
      });
      sentCount += 1;
    } catch {
      // Continue next user
    }
  }
  return { sentCount };
}

export async function sendTasksAndJobsDigestEmail(
  users: Array<{ email: string; firstName?: string | null }>,
  items: Array<{ id: number; title: string; taskType: string; itemType: "task" | "microjob"; payPerTask: number; description: string }>
): Promise<{ sentCount: number }> {
  if (!users || users.length === 0 || !items || items.length === 0) return { sentCount: 0 };

  const cardsHtml = items.slice(0, 6).map((item) => {
    const isJob = item.itemType === "microjob";
    const href = isJob ? "https://tasknest.name.ng/microjobs" : "https://tasknest.name.ng/tasks";
    return `
      <div style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:16px;margin-bottom:12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="vertical-align:top;">
              <span style="display:inline-block;background-color:${isJob ? "rgba(59,130,246,0.18)" : "rgba(0,255,136,0.15)"};color:${isJob ? "#60a5fa" : "#00ff88"};font-size:10px;font-weight:800;letter-spacing:1px;padding:3px 8px;border-radius:12px;text-transform:uppercase;">
                ${isJob ? "Microjob" : "Task"} &bull; ${escapeHtml(item.taskType)}
              </span>
              <h3 style="margin:8px 0 6px;font-size:16px;font-weight:800;color:#ffffff;">${escapeHtml(item.title)}</h3>
              <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#a1a1aa;">${escapeHtml(item.description.slice(0, 140))}${item.description.length > 140 ? "..." : ""}</p>
              <a href="${href}" style="color:#00ff88;font-size:12px;font-weight:700;text-decoration:none;">Open ${isJob ? "Microjobs" : "Tasks"} &rarr;</a>
            </td>
            <td style="vertical-align:top;text-align:right;padding-left:12px;">
              <div style="background:#00ff88;color:#000000;font-size:15px;font-weight:900;padding:6px 12px;border-radius:8px;white-space:nowrap;">
                +$${Number(item.payPerTask).toFixed(2)}
              </div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }).join("");

  const bodyContent = `
    <div style="margin-bottom:18px;">
      <span style="display:inline-block;background-color:rgba(0,255,136,0.15);color:#00ff88;font-size:11px;font-weight:800;letter-spacing:1.5px;padding:4px 10px;border-radius:20px;text-transform:uppercase;border:1px solid rgba(0,255,136,0.3);">
        Tasks &amp; Microjobs Alert
      </span>
      <h1 style="margin:12px 0 6px;font-size:22px;font-weight:800;color:#ffffff;">Fresh Paid Tasks &amp; Microjobs Open Now</h1>
      <p style="margin:0;font-size:14px;color:#a1a1aa;line-height:1.6;">
        New paid social tasks and microjobs are open on Task Nest. Claim your spots before worker limits fill up.
      </p>
    </div>
    ${cardsHtml}
    <div style="text-align:center;margin:24px 0 8px;">
      <a href="https://tasknest.name.ng/tasks" style="display:inline-block;background-color:#00ff88;color:#000000;font-size:14px;font-weight:800;text-decoration:none;padding:12px 24px;border-radius:10px;margin:4px;">
        Browse Tasks &rarr;
      </a>
      <a href="https://tasknest.name.ng/microjobs" style="display:inline-block;background-color:#1f2937;color:#ffffff;border:1px solid #374151;font-size:14px;font-weight:800;text-decoration:none;padding:12px 24px;border-radius:10px;margin:4px;">
        Browse Microjobs &rarr;
      </a>
    </div>
  `;

  let sentCount = 0;
  for (const user of users) {
    if (!user.email) continue;
    try {
      const unsubUrl = buildUnsubscribeUrl(user.email, "tasks");
      await sendEmail({
        to: user.email,
        subject: `TaskNest Jobs Alert: ${items.length} Paid Tasks & Microjobs Open Now`,
        html: baseHtml("Tasks & Microjobs Alert — Task Nest", "Fresh paid tasks and microjobs are live on Task Nest.", bodyContent, unsubUrl),
        text: `Fresh paid tasks & microjobs on Task Nest:\n` +
          items.slice(0, 6).map((i) => `- [${i.itemType.toUpperCase()}] ${i.title} (+$${Number(i.payPerTask).toFixed(2)})`).join("\n") +
          `\n\nTasks: https://tasknest.name.ng/tasks\nMicrojobs: https://tasknest.name.ng/microjobs\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("tasks-jobs-digest", user.email, "tasks"),
      });
      sentCount += 1;
    } catch {
      // Continue
    }
  }
  return { sentCount };
}

export async function sendNewSurveyBroadcastEmail(
  users: Array<{ email: string; firstName?: string | null }>,
  surveys: Array<{ id: string; title: string; category: string; reward: string; time: string; provider: string }>
): Promise<{ sentCount: number }> {
  if (!users || users.length === 0 || !surveys || surveys.length === 0) return { sentCount: 0 };

  const cardsHtml = surveys.slice(0, 5).map((s) => `
    <div style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:16px;margin-bottom:12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="vertical-align:top;">
            <span style="display:inline-block;background-color:rgba(0,255,136,0.14);color:#00ff88;font-size:10px;font-weight:800;letter-spacing:1px;padding:3px 8px;border-radius:12px;text-transform:uppercase;">
              ${escapeHtml(s.provider)} &bull; ${escapeHtml(s.category)}
            </span>
            <h3 style="margin:8px 0 4px;font-size:16px;font-weight:800;color:#ffffff;">${escapeHtml(s.title)}</h3>
            <p style="margin:0;font-size:12px;color:#a1a1aa;">Estimated time: ${escapeHtml(s.time)}</p>
          </td>
          <td style="vertical-align:top;text-align:right;padding-left:12px;">
            <div style="background:#00ff88;color:#000000;font-size:16px;font-weight:900;padding:7px 12px;border-radius:8px;white-space:nowrap;">
              ${escapeHtml(s.reward)}
            </div>
          </td>
        </tr>
      </table>
    </div>
  `).join("");

  const bodyContent = `
    <div style="margin-bottom:18px;">
      <span style="display:inline-block;background-color:rgba(0,255,136,0.15);color:#00ff88;font-size:11px;font-weight:800;letter-spacing:1.5px;padding:4px 10px;border-radius:20px;text-transform:uppercase;border:1px solid rgba(0,255,136,0.3);">
        New Survey Alert &bull; Instant Payouts
      </span>
      <h1 style="margin:12px 0 6px;font-size:22px;font-weight:800;color:#ffffff;">New Paid Surveys Are Ready For You!</h1>
      <p style="margin:0;font-size:14px;color:#a1a1aa;line-height:1.6;">
        New research surveys from our active survey partners are available now. Complete them directly on Task Nest for instant balance credits.
      </p>
    </div>
    ${cardsHtml}
    <div style="text-align:center;margin:26px 0 10px;">
      <a href="https://tasknest.name.ng/surveys" style="display:inline-block;background-color:#00ff88;color:#000000;font-size:15px;font-weight:800;text-decoration:none;padding:14px 34px;border-radius:10px;box-shadow:0 4px 15px rgba(0,255,136,0.3);">
        Take Paid Surveys Now &rarr;
      </a>
    </div>
  `;

  let sentCount = 0;
  for (const user of users) {
    if (!user.email) continue;
    try {
      const unsubUrl = buildUnsubscribeUrl(user.email, "surveys");
      await sendEmail({
        to: user.email,
        subject: `New Paid Surveys Live on TaskNest (Earn ${surveys[0]?.reward || "Rewards"})`,
        html: baseHtml("New Paid Surveys — Task Nest", `New paid surveys are ready on Task Nest!`, bodyContent, unsubUrl),
        text: `New Paid Surveys Available on Task Nest!\n\n` +
          surveys.slice(0, 5).map((s) => `- ${s.title} (${s.reward} · ${s.time})`).join("\n") +
          `\n\nStart earning: https://tasknest.name.ng/surveys\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("survey-alert", user.email, "surveys"),
      });
      sentCount += 1;
    } catch {
      // Continue
    }
  }
  return { sentCount };
}

export async function sendDailyWorldNewsEmail(
  users: Array<{ email: string; firstName?: string | null }>,
  articles: Array<{ title: string; link: string; source: string; summary: string; publishedAt?: string }>,
  highlights?: { openTasksCount?: number; openMicrojobsCount?: number }
): Promise<{ sentCount: number }> {
  if (!users || users.length === 0 || !articles || articles.length === 0) return { sentCount: 0 };

  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  const newsHtml = articles.slice(0, 6).map((art) => {
    const safeLink = sanitizeHttpUrl(art.link, "https://tasknest.name.ng");
    return `
      <div style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:16px;margin-bottom:12px;">
        <span style="display:inline-block;background-color:rgba(0,255,136,0.12);color:#00ff88;font-size:10px;font-weight:800;letter-spacing:1px;padding:3px 8px;border-radius:10px;text-transform:uppercase;">
          ${escapeHtml(art.source)}
        </span>
        <h3 style="margin:8px 0 6px;font-size:15px;font-weight:800;line-height:1.4;color:#ffffff;">
          ${escapeHtml(art.title)}
        </h3>
        ${art.summary ? `<p style="margin:0 0 10px;font-size:12px;line-height:1.6;color:#a1a1aa;">${escapeHtml(art.summary)}</p>` : ""}
        <a href="${escapeHtml(safeLink)}" style="color:#00ff88;font-size:12px;font-weight:700;text-decoration:none;">
          Read Full Story &rarr;
        </a>
      </div>
    `;
  }).join("");

  const openTasks = Number(highlights?.openTasksCount || 0);
  const openJobs = Number(highlights?.openMicrojobsCount || 0);

  const bodyContent = `
    <div style="margin-bottom:20px;">
      <span style="display:inline-block;background-color:rgba(0,255,136,0.15);color:#00ff88;font-size:11px;font-weight:800;letter-spacing:1.5px;padding:4px 10px;border-radius:20px;text-transform:uppercase;border:1px solid rgba(0,255,136,0.3);">
        Daily Worldwide Random News &bull; ${escapeHtml(todayLabel)}
      </span>
      <h1 style="margin:12px 0 6px;font-size:22px;font-weight:800;color:#ffffff;">Today&apos;s Global News Briefing</h1>
      <p style="margin:0;font-size:14px;color:#a1a1aa;line-height:1.6;">
        Here is your random daily selection of international headlines from around the world, paired with today&apos;s earning opportunities on Task Nest.
      </p>
    </div>

    ${newsHtml}

    <div style="background-color:#151515;border:1px solid rgba(0,255,136,0.28);border-radius:14px;padding:18px;margin-top:20px;text-align:center;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:1px;color:#00ff88;text-transform:uppercase;">
        Ready to Earn Today?
      </p>
      <p style="margin:0 0 14px;font-size:13px;color:#d4d4d8;">
        ${openTasks > 0 || openJobs > 0
          ? `${openTasks} paid tasks &amp; ${openJobs} microjobs plus live partner surveys are open right now.`
          : "Live paid surveys, social tasks, and microjobs are open on your dashboard."}
      </p>
      <a href="https://tasknest.name.ng/surveys" style="display:inline-block;background-color:#00ff88;color:#000000;font-size:13px;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;margin:4px;">
        Open Surveys &rarr;
      </a>
      <a href="https://tasknest.name.ng/tasks" style="display:inline-block;background-color:#262626;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:10px;margin:4px;">
        Tasks &amp; Microjobs &rarr;
      </a>
    </div>
  `;

  let sentCount = 0;
  for (const user of users) {
    if (!user.email) continue;
    try {
      const unsubUrl = buildUnsubscribeUrl(user.email, "news");
      await sendEmail({
        to: user.email,
        subject: `TaskNest Daily World News — ${articles[0]?.title.slice(0, 60) || todayLabel}`,
        html: baseHtml(`Daily Worldwide News — ${todayLabel}`, `Today's random world headlines & earning highlights on Task Nest.`, bodyContent, unsubUrl),
        text: `TaskNest Daily Worldwide News (${todayLabel})\n\n` +
          articles.slice(0, 6).map((a, idx) => `${idx + 1}. [${a.source}] ${a.title}\n${a.link}`).join("\n\n") +
          `\n\nEarn on TaskNest: https://tasknest.name.ng/surveys\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("daily-world-news", user.email, "news"),
      });
      sentCount += 1;
    } catch {
      // Continue
    }
  }
  return { sentCount };
}

export async function sendUnverifiedReminderEmail(email: string, code: string) {
  const targetEmail = (email || "").trim().toLowerCase();
  if (!targetEmail) {
    throw new Error("Recipient email address is required");
  }
  const safeCode = escapeHtml(code);
  const plainText = `Task Nest Account Verification Reminder: Your new verification code is ${code}. Please complete your verification to start earning rewards. Visit https://tasknest.name.ng/verify-email`;
  const bodyContent = `
    <div style="text-align:left;margin-bottom:20px;">
      <div style="display:inline-block;background-color:rgba(0,255,136,0.15);border:1px solid #00ff88;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;color:#00ff88;margin-bottom:12px;">
        ACTION REQUIRED
      </div>
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#ffffff;">Complete Your Task Nest Verification 🚀</h1>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#a1a1aa;">
        You recently registered on <strong>Task Nest</strong>, but your account is not yet verified. Our email delivery system is now fully upgraded with direct inbox delivery.
      </p>
    </div>

    <!-- OTP Code Box -->
    <div style="background-color:#18181b;border:2px solid #00ff88;border-radius:14px;padding:26px;text-align:center;margin:24px 0;box-shadow:0 0 25px rgba(0,255,136,0.15);">
      <p style="margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:2.5px;color:#00ff88;text-transform:uppercase;">
        Your New 6-Digit Verification Code
      </p>
      <div style="margin:12px auto;font-size:42px;font-weight:900;letter-spacing:10px;color:#ffffff;font-family:'Courier New',Courier,monospace;background:#0d0d0d;padding:12px 24px;border-radius:10px;display:inline-block;border:1px solid #333333;">
        ${safeCode}
      </div>
      <p style="margin:10px 0 0;font-size:12px;color:#888888;">
        This code is valid for <strong>10 minutes</strong>.
      </p>
    </div>

    <!-- Action Button -->
    <div style="text-align:center;margin:28px 0 16px;">
      <a href="https://tasknest.name.ng/verify-email" style="display:inline-block;background-color:#00ff88;color:#000000;font-size:15px;font-weight:800;text-decoration:none;padding:14px 32px;border-radius:10px;box-shadow:0 4px 15px rgba(0,255,136,0.3);">
        Verify My Account Now &rarr;
      </a>
    </div>

    <div style="background-color:#161616;border:1px solid #262626;border-radius:12px;padding:16px;margin-top:20px;text-align:left;">
      <p style="margin:0;font-size:13px;color:#a1a1aa;line-height:1.5;">
        💡 <strong>Start Earning Immediately:</strong> Once verified, you will immediately have access to perform tasks, invite friends for bonus rewards, and withdraw your earnings directly to your bank or crypto wallet.
      </p>
    </div>
  `;

  const res = await sendEmail({
    to: targetEmail,
    subject: `Task Nest Reminder - Complete Your Verification (${code})`,
    html: baseHtml("Complete Your Task Nest Verification", `Your verification code is ${code}. Verify your account now!`, bodyContent),
    text: plainText,
    headers: getSharedHeaders("unverified-reminder"),
  });
  return res.data || { id: res.messageId, provider: res.provider };
}


// Aliases for KYC emails
export const sendUserKycApprovedEmail = sendKycApprovedEmail;
export const sendUserKycDeclinedEmail = sendKycRejectedEmail;
export const sendUserKycSubmittedEmail = sendUserKycReceivedEmail;
