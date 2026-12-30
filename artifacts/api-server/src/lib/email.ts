import { routeNotification } from "./notification-router";
import {
  sendEmail,
  sendWithSmtp,
  getActiveEmailProvider,
} from "./email-provider";
import { buildUnsubscribeUrl, type UnsubscribeCategory } from "./email-preferences";
export { sendEmail, sendWithSmtp, getActiveEmailProvider };

const SITE_URL = "https://paygigs.online";
const LOGO_URL = "https://paygigs.online/icon-192.png";
const BANNER_URL = "https://paygigs.online/opengraph.jpg";
const SUPPORT_EMAIL = "partner@paygigs.online";

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function sanitizeHttpUrl(rawUrl: string, fallback = SITE_URL): string {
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
  const configured = (process.env.BREVO_SENDER_EMAIL || process.env.FROM_EMAIL || "").trim().replace(/^["']|["']$/g, "");
  if (configured) {
    if (configured.includes("<") && configured.includes(">")) {
      return configured;
    }
    return `PayGigs <${configured}>`;
  }
  return `PayGigs <${SUPPORT_EMAIL}>`;
}

export async function sendEmailViaSmtp(options: {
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

function renderSteps(steps: Array<{ num: string; title: string; detail: string }>): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 6px;">
    ${steps
      .map(
        (s) => `<tr>
          <td width="36" valign="top" style="padding:0 12px 14px 0;">
            <div style="width:28px;height:28px;border-radius:50%;background-color:#e0f2fe;border:1px solid #bae6fd;color:#0284c7;font-size:13px;font-weight:800;line-height:28px;text-align:center;">
              ${escapeHtml(s.num)}
            </div>
          </td>
          <td valign="top" style="padding:0 0 14px 0;">
            <p style="margin:0;font-size:13px;font-weight:700;color:#0f172a;line-height:1.4;">${escapeHtml(s.title)}</p>
            <p style="margin:2px 0 0;font-size:12px;color:#475569;line-height:1.5;">${escapeHtml(s.detail)}</p>
          </td>
        </tr>`
      )
      .join("")}
  </table>`;
}

export function buildPayGigsEmailHtml(
  title: string,
  preheader: string,
  bodyContent: string,
  options?: { unsubscribeUrl?: string; showBanner?: boolean }
): string {
  const safeUnsub = sanitizeHttpUrl(options?.unsubscribeUrl || `${SITE_URL}/unsubscribe`, `${SITE_URL}/unsubscribe`);
  const showBanner = Boolean(options?.showBanner);
  return `<!DOCTYPE html><html lang="en"><head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head><body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;color:#f1f5f9;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;">
    <tr>
      <td align="center" style="padding:28px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 10px 28px rgba(15,23,42,0.07);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0369a1 0%,#0ea5e9 100%);padding:22px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <img src="${LOGO_URL}" width="40" height="40" alt="PayGigs" style="display:block;width:40px;height:40px;border-radius:10px;background:#ffffff;border:1px solid rgba(255,255,255,0.4);" />
                  </td>
                  <td style="vertical-align:middle;text-align:left;">
                    <p style="margin:0;font-size:21px;font-weight:900;letter-spacing:0.3px;color:#ffffff;line-height:1.1;">
                      PayGigs
                    </p>
                    <p style="margin:2px 0 0;font-size:11px;color:#e0f2fe;font-weight:600;letter-spacing:0.5px;text-transform:uppercase;">
                      Freelance Jobs &amp; Paid Tasks
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${
            showBanner
              ? `<tr>
                  <td style="padding:0;line-height:0;background-color:#0f172a;">
                    <img src="${BANNER_URL}" width="580" alt="PayGigs — Complete tasks, hire talent & earn" style="display:block;width:100%;max-width:580px;height:auto;border:0;" />
                  </td>
                </tr>`
              : ""
          }
          <!-- Body -->
          <tr>
            <td style="padding:28px 28px 24px;color:#1e293b;">
              ${bodyContent}
            </td>
          </tr>
          <!-- Quick Links -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="font-size:12px;color:#64748b;line-height:1.8;">
                    <a href="${SITE_URL}/tasks" style="color:#0284c7;text-decoration:none;font-weight:700;margin:0 8px;">Tasks</a> &bull;
                    <a href="${SITE_URL}/jobs" style="color:#0284c7;text-decoration:none;font-weight:700;margin:0 8px;">Jobs</a> &bull;
                    <a href="${SITE_URL}/freelancers" style="color:#0284c7;text-decoration:none;font-weight:700;margin:0 8px;">Freelancers</a> &bull;
                    <a href="${SITE_URL}/support" style="color:#334155;text-decoration:none;font-weight:600;margin:0 8px;">Support</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color:#0f172a;padding:22px 28px;text-align:center;">
              <p style="margin:0 0 6px;font-size:12px;color:#cbd5e1;">
                Need help? Email us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#38bdf8;text-decoration:none;font-weight:600;">${SUPPORT_EMAIL}</a>
              </p>
              <p style="margin:0 0 8px;font-size:11px;color:#94a3b8;">
                &copy; ${new Date().getFullYear()} PayGigs &middot; <a href="${SITE_URL}" style="color:#94a3b8;text-decoration:none;">paygigs.online</a> &middot; All rights reserved.
              </p>
              <p style="margin:0;font-size:11px;color:#64748b;">
                <a href="${escapeHtml(safeUnsub)}" style="color:#94a3b8;text-decoration:underline;">Manage Email Preferences / Unsubscribe</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body></html>`;
}

function baseHtml(title: string, preheader: string, bodyContent: string, unsubscribeUrl?: string): string {
  return buildPayGigsEmailHtml(title, preheader, bodyContent, { unsubscribeUrl });
}

function getSharedHeaders(ref: string, recipientEmail?: string, category?: UnsubscribeCategory) {
  const unsubUrl = recipientEmail ? buildUnsubscribeUrl(recipientEmail, category) : `${SITE_URL}/unsubscribe`;
  return {
    "List-Unsubscribe": `<mailto:${SUPPORT_EMAIL}?subject=unsubscribe>, <${unsubUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    "X-Entity-Ref-ID": `${ref}-${Date.now()}`,
    "X-Mailer": "PayGigs Notification System",
    "Precedence": "transactional",
  };
}

export async function sendVerificationEmail(email: string, code: string) {
  const targetEmail = (email || "").trim().toLowerCase();
  if (!targetEmail) {
    throw new Error("Recipient email address is required");
  }

  // Only suppress direct email when user is on Goldmailer inbox routing.
  const routeRes = await routeNotification({
    toEmail: targetEmail,
    subject: `PayGigs — Your Verification Code (${code})`,
    title: "Verify Your PayGigs Email",
    message: `Your verification code is ${code}. It expires in 10 minutes.`,
    code,
    type: "verification",
    skipDirectEmail: true,
  });
  if (routeRes.channel === "goldmailer") {
    return { data: { id: "goldmailer_account_routed" }, error: null };
  }

  const safeCode = escapeHtml(code);
  const plainText = [
    "Welcome to PayGigs!",
    "",
    `Your 6-digit verification code is: ${code}`,
    "This code expires in 10 minutes.",
    "",
    "How to verify:",
    `1. Open ${SITE_URL}/verify-email`,
    "2. Enter the 6-digit code shown above",
    "3. Start completing tasks, jobs, and earning rewards",
    "",
    "Security tip: Never share this code with anyone.",
    `Need help? Contact ${SUPPORT_EMAIL}`,
  ].join("\n");

  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;letter-spacing:1.2px;padding:4px 12px;border-radius:999px;text-transform:uppercase;">
      Account Verification
    </span>
    <h1 style="margin:12px 0 8px;font-size:23px;font-weight:800;color:#0f172a;letter-spacing:-0.3px;">
      Verify your email address
    </h1>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
      Welcome to <strong>PayGigs</strong>! Enter the 6-digit verification code below to confirm <strong>${escapeHtml(targetEmail)}</strong> and unlock your account.
    </p>

    <!-- Verification Code Card -->
    <div style="background-color:#f8fafc;border:2px solid #0ea5e9;border-radius:14px;padding:24px 20px;text-align:center;margin:0 0 22px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:800;letter-spacing:2px;color:#0284c7;text-transform:uppercase;">
        Your Verification Code
      </p>
      <div style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:38px;font-weight:900;letter-spacing:10px;font-family:'Courier New',Courier,monospace;padding:12px 24px;border-radius:10px;line-height:1.2;">
        ${safeCode}
      </div>
      <p style="margin:12px 0 0;font-size:12px;color:#64748b;">
        Expires in <strong style="color:#0f172a;">10 minutes</strong> &middot; One-time use only
      </p>
    </div>

    <!-- Step-by-step Visual Guide -->
    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px 6px;margin:0 0 22px;">
      <p style="margin:0 0 4px;font-size:12px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.6px;">
        How to finish setup
      </p>
      ${renderSteps([
        { num: "1", title: "Return to the verification screen", detail: "Tap the button below or go back to the open PayGigs tab." },
        { num: "2", title: "Enter your 6-digit code", detail: `Type ${code} carefully and tap Verify Email.` },
        { num: "3", title: "Start earning on PayGigs", detail: "Browse social tasks, microjobs, and freelance opportunities right away." },
      ])}
    </div>

    <!-- CTA -->
    <div style="text-align:center;margin:24px 0 20px;">
      <a href="${SITE_URL}/verify-email" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:13px 32px;border-radius:10px;">
        Verify My Account &rarr;
      </a>
    </div>

    <!-- Security Notice -->
    <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;font-size:12px;color:#92400e;line-height:1.5;">
      <strong>Security notice:</strong> PayGigs will never call or message you asking for this code. If you didn&apos;t sign up for PayGigs, you can safely ignore this email.
    </div>
  `;

  return await sendEmailViaSmtp({
    from: getFromAddress(),
    to: targetEmail,
    subject: `${code} is your PayGigs verification code`,
    html: buildPayGigsEmailHtml(
      "Verify Your PayGigs Email",
      `Your PayGigs verification code is ${code}. Expires in 10 minutes.`,
      bodyContent,
      { showBanner: true }
    ),
    text: plainText,
    headers: getSharedHeaders("verify"),
  });
}

export async function sendAdminNewSignupEmail(userEmail: string) {
  const safeEmail = escapeHtml(userEmail);
  const now = new Date().toUTCString();
  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Admin Alert</span>
    <h2 style="margin:12px 0 8px;font-size:20px;font-weight:800;color:#0f172a;">New User Verified</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#475569;">A new member has verified their email address and joined PayGigs.</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;">
      <p style="margin:0;font-size:13px;color:#0f172a;"><strong>Email:</strong> ${safeEmail}</p>
      <p style="margin:6px 0 0;font-size:12px;color:#64748b;"><strong>Verified at:</strong> ${now}</p>
    </div>
    <div style="text-align:center;margin:22px 0 4px;">
      <a href="${SITE_URL}/admin" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:10px 24px;border-radius:8px;">Open Admin Panel &rarr;</a>
    </div>
  `;
  try {
    await sendEmail({
      to: SUPPORT_EMAIL,
      subject: `PayGigs — New Verified User (${userEmail})`,
      html: baseHtml("New User Signup — PayGigs", `New user verified: ${userEmail}`, bodyContent),
      text: `New PayGigs signup\n\nEmail: ${userEmail}\nTime: ${now}`,
      headers: getSharedHeaders("admin-signup"),
    });
  } catch {}
}

export async function sendAdminKycSubmissionEmail(userEmail: string, kycData: { docType: string; fullName: string; country: string }) {
  const bodyContent = `
    <span style="display:inline-block;background-color:#fef3c7;color:#92400e;font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Action Needed</span>
    <h2 style="margin:12px 0 10px;font-size:20px;font-weight:800;color:#0f172a;">New KYC Document Submitted</h2>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:13px;">
        <tr><td style="padding:5px 0;color:#64748b;">User</td><td align="right" style="padding:5px 0;color:#0f172a;font-weight:700;">${escapeHtml(userEmail)}</td></tr>
        <tr><td style="padding:5px 0;color:#64748b;">Full Name</td><td align="right" style="padding:5px 0;color:#0f172a;font-weight:700;">${escapeHtml(kycData.fullName)}</td></tr>
        <tr><td style="padding:5px 0;color:#64748b;">Document</td><td align="right" style="padding:5px 0;color:#0f172a;font-weight:700;">${escapeHtml(kycData.docType)}</td></tr>
        <tr><td style="padding:5px 0;color:#64748b;">Country</td><td align="right" style="padding:5px 0;color:#0f172a;font-weight:700;">${escapeHtml(kycData.country)}</td></tr>
      </table>
    </div>
    <div style="text-align:center;margin:22px 0 4px;">
      <a href="${SITE_URL}/admin/kyc" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:10px 24px;border-radius:8px;">Review KYC &rarr;</a>
    </div>
  `;
  try {
    await sendEmail({
      to: SUPPORT_EMAIL,
      subject: `PayGigs — New KYC Submission (${userEmail})`,
      html: baseHtml("New KYC Submission — PayGigs", `KYC submitted by ${userEmail}`, bodyContent),
      text: `New KYC submission on PayGigs for ${userEmail}`,
      headers: getSharedHeaders("admin-kyc"),
    });
  } catch {}
}

export async function sendUserKycReceivedEmail(email: string, firstName?: string | null) {
  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Verification Received</span>
    <h2 style="margin:12px 0 8px;font-size:21px;font-weight:800;color:#0f172a;">Your KYC document is under review</h2>
    <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.6;">
      Hi ${escapeHtml(firstName || "there")}, we received your identity document and our verification team is reviewing it. Most reviews are completed within <strong>24&ndash;48 hours</strong>.
    </p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;">
      ${renderSteps([
        { num: "1", title: "Submitted", detail: "Your document has been uploaded securely." },
        { num: "2", title: "In review", detail: "Our team verifies your details match your profile." },
        { num: "3", title: "Notification", detail: "We will email you as soon as your KYC status updates." },
      ])}
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "PayGigs — Your KYC document is under review",
      html: baseHtml("KYC Submitted — PayGigs", "We've received your identity document and are reviewing it.", bodyContent),
      text: `Hi ${firstName || "there"},\n\nWe've received your KYC document and our team is reviewing it (24-48 hours).\n\nPayGigs Team\n${SITE_URL}`,
      headers: getSharedHeaders("kyc-received"),
    });
  } catch {}
}

export async function sendWelcomeEmail(email: string, firstName?: string | null) {
  const safeName = escapeHtml(firstName || "there");
  const bodyContent = `
    <span style="display:inline-block;background-color:#dcfce7;color:#166534;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">Account Active</span>
    <h1 style="margin:12px 0 8px;font-size:23px;font-weight:800;color:#0f172a;">Welcome to PayGigs, ${safeName}!</h1>
    <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.6;">
      Your email address is verified and your PayGigs account is ready to go. Here is how to get started in under 2 minutes:
    </p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px 6px;margin-bottom:22px;">
      ${renderSteps([
        { num: "1", title: "Complete your profile", detail: "Add your photo and link your social accounts so you qualify for more paid tasks." },
        { num: "2", title: "Browse open tasks & jobs", detail: "Pick social tasks, microjobs, or freelance gigs with clear rewards." },
        { num: "3", title: "Submit genuine proof & get paid", detail: "Follow the task instructions, upload clear proof, and withdraw your earnings." },
      ])}
    </div>
    <div style="text-align:center;margin:24px 0 8px;">
      <a href="${SITE_URL}/dashboard" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:13px 34px;border-radius:10px;">
        Go to My Dashboard &rarr;
      </a>
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "Welcome to PayGigs — Your account is active!",
      html: buildPayGigsEmailHtml(
        "Welcome to PayGigs",
        "Your PayGigs email is verified and your account is active.",
        bodyContent,
        { showBanner: true }
      ),
      text: `Hi ${firstName || "there"},\n\nYour email has been verified and your PayGigs account is active!\n\nVisit: ${SITE_URL}/dashboard\n\nThe PayGigs Team`,
      headers: getSharedHeaders("welcome"),
    });
  } catch {}
}

export async function sendKycApprovedEmail(email: string, firstName?: string | null, bonusAmount = "$20.00") {
  const bodyContent = `
    <span style="display:inline-block;background-color:#dcfce7;color:#166534;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">KYC Approved</span>
    <h2 style="margin:12px 0 8px;font-size:22px;font-weight:800;color:#0f172a;">Your identity is verified!</h2>
    <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.6;">
      Hi ${escapeHtml(firstName || "there")}, great news — your KYC verification has been approved and <strong>${escapeHtml(bonusAmount)}</strong> has been credited to your PayGigs balance.
    </p>
    <div style="text-align:center;margin:24px 0 8px;">
      <a href="${SITE_URL}/dashboard" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:13px 34px;border-radius:10px;">Go to Dashboard &rarr;</a>
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "PayGigs — Your KYC is Approved!",
      html: baseHtml("KYC Approved — PayGigs", `Your KYC is approved and ${bonusAmount} has been credited.`, bodyContent),
      text: `Hi ${firstName || "there"},\n\nYour KYC is approved and ${bonusAmount} has been credited.\n\nPayGigs Team\n${SITE_URL}`,
      headers: getSharedHeaders("kyc-approved"),
    });
  } catch {}
}

export async function sendKycRejectedEmail(email: string, firstName?: string | null, notes?: string | null) {
  const bodyContent = `
    <span style="display:inline-block;background-color:#fee2e2;color:#991b1b;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">Action Required</span>
    <h2 style="margin:12px 0 8px;font-size:21px;font-weight:800;color:#0f172a;">KYC verification needs another look</h2>
    <p style="margin:0 0 14px;font-size:14px;color:#475569;line-height:1.6;">
      Hi ${escapeHtml(firstName || "there")}, we were unable to approve your submitted document.${notes ? ` <strong>Reason:</strong> ${escapeHtml(notes)}` : ""}
    </p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;font-size:12px;color:#475569;line-height:1.6;">
      Make sure your photo is bright, uncropped, and clearly shows your full name and document details before resubmitting.
    </div>
    <div style="text-align:center;margin:22px 0 6px;">
      <a href="${SITE_URL}/settings" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:12px 28px;border-radius:10px;">Resubmit KYC &rarr;</a>
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: "PayGigs — Action Required on Your KYC",
      html: baseHtml("KYC Update — PayGigs", "Please review and resubmit your KYC document.", bodyContent),
      text: `Hi ${firstName || "there"},\n\nPlease resubmit your KYC.${notes ? ` Reason: ${notes}` : ""}\n\nPayGigs Team\n${SITE_URL}`,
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
    subject: `${code} is your PayGigs password reset code`,
    title: "Reset Your Password",
    message: `Your password reset code is ${code}. It expires in 10 minutes.`,
    code,
    type: "password_reset",
    skipDirectEmail: true,
  });
  if (routeRes.channel === "goldmailer") {
    return { data: { id: "goldmailer_account_routed" }, error: null };
  }

  const safeCode = escapeHtml(code);
  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">Password Reset</span>
    <h1 style="margin:12px 0 8px;font-size:22px;font-weight:800;color:#0f172a;">Reset your password</h1>
    <p style="margin:0 0 20px;font-size:14px;color:#475569;line-height:1.6;">
      We received a request to reset the password for your PayGigs account. Use the code below to choose a new password:
    </p>
    <div style="background-color:#f8fafc;border:2px solid #0ea5e9;border-radius:14px;padding:22px;text-align:center;margin:0 0 20px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:800;letter-spacing:2px;color:#0284c7;text-transform:uppercase;">Reset Code</p>
      <div style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:38px;font-weight:900;letter-spacing:10px;font-family:'Courier New',Courier,monospace;padding:12px 24px;border-radius:10px;">
        ${safeCode}
      </div>
      <p style="margin:10px 0 0;font-size:12px;color:#64748b;">Expires in <strong style="color:#0f172a;">10 minutes</strong></p>
    </div>
    <div style="text-align:center;margin:20px 0 18px;">
      <a href="${SITE_URL}/reset-password" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:12px 30px;border-radius:10px;">Reset Password &rarr;</a>
    </div>
    <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;font-size:12px;color:#92400e;">
      If you didn&apos;t request a password reset, ignore this email — your account stays secure.
    </div>
  `;

  return await sendEmailViaSmtp({
    from: getFromAddress(),
    to: targetEmail,
    subject: `${code} is your PayGigs password reset code`,
    html: baseHtml("Reset Your Password — PayGigs", `Your password reset code is ${code}.`, bodyContent),
    text: `Your PayGigs password reset code is ${code}. It expires in 10 minutes.\n\nVisit: ${SITE_URL}/reset-password`,
    headers: getSharedHeaders("password-reset"),
  });
}

export async function sendAdminMessageEmail(email: string, firstName: string | null, subject: string, message: string) {
  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;text-transform:uppercase;">Message from PayGigs</span>
    <h2 style="margin:12px 0 10px;font-size:20px;font-weight:800;color:#0f172a;">${escapeHtml(subject)}</h2>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;white-space:pre-wrap;color:#1e293b;font-size:14px;line-height:1.6;">
      ${escapeHtml(message)}
    </div>
    <div style="text-align:center;margin:22px 0 4px;">
      <a href="${SITE_URL}/inbox" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 26px;border-radius:8px;">Open Inbox &rarr;</a>
    </div>
  `;
  try {
    await sendEmail({
      to: email,
      subject: `PayGigs — ${subject}`,
      html: baseHtml(`${subject} — PayGigs`, message.slice(0, 100), bodyContent),
      text: `Hi ${firstName || "there"},\n\n${message}\n\nPayGigs\n${SITE_URL}`,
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
  const labelNoun = isMicrojob ? "Job" : "Task";
  const safeTitle = escapeHtml(task.title);
  const safeType = escapeHtml(task.taskType);
  const safePay = Number(task.payPerTask).toFixed(2);
  const safeDesc = escapeHtml(task.description);
  const taskUrl = isMicrojob
    ? `${SITE_URL}/earner/jobs/${task.id}/perform`
    : `${SITE_URL}/earner/tasks/${task.id}/perform`;

  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;letter-spacing:1px;padding:4px 12px;border-radius:999px;text-transform:uppercase;">
      New ${labelNoun} &middot; ${safeType}
    </span>
    <h1 style="margin:12px 0 6px;font-size:22px;font-weight:800;color:#0f172a;">New paid ${labelNoun.toLowerCase()} available</h1>
    <p style="margin:0 0 18px;font-size:14px;color:#475569;">
      Spots are limited — complete it early on PayGigs to claim your reward.
    </p>
    <div style="background-color:#f8fafc;border:1px solid #bae6fd;border-radius:14px;padding:20px;margin:0 0 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="vertical-align:top;">
            <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#0284c7;text-transform:uppercase;">${safeType}</p>
            <h2 style="margin:0 0 8px;font-size:17px;font-weight:800;color:#0f172a;">${safeTitle}</h2>
            <p style="margin:0;font-size:13px;line-height:1.55;color:#475569;">${safeDesc}</p>
          </td>
          <td style="vertical-align:top;text-align:right;padding-left:14px;">
            <div style="background:#0284c7;color:#ffffff;font-size:16px;font-weight:900;padding:8px 14px;border-radius:8px;display:inline-block;white-space:nowrap;">
              +$${safePay}
            </div>
          </td>
        </tr>
      </table>
    </div>
    ${renderSteps([
      { num: "1", title: `Open the ${labelNoun.toLowerCase()} page`, detail: "Review the instructions and required proof." },
      { num: "2", title: "Agree & perform the action", detail: "Tap Agree & Continue, then open the link and complete the task." },
      { num: "3", title: "Upload clear proof", detail: `Submit your screenshot or proof to earn $${safePay}.` },
    ])}
    <div style="text-align:center;margin:22px 0 6px;">
      <a href="${taskUrl}" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:13px 32px;border-radius:10px;">
        Perform ${labelNoun} Now &rarr;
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
        subject: `PayGigs — New ${labelNoun}: "${task.title}" (+$${safePay})`,
        html: baseHtml(`New ${labelNoun} — PayGigs`, `Earn $${safePay} on PayGigs: ${task.title}`, bodyContent, unsubUrl),
        text: `New ${labelNoun} on PayGigs: ${task.title}. Reward: $${safePay}. Perform: ${taskUrl}\n\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("task-alert", user.email, "tasks"),
      });
      sentCount += 1;
    } catch {}
  }
  return { sentCount };
}

export async function sendTasksAndJobsDigestEmail(
  users: Array<{ email: string; firstName?: string | null }>,
  items: Array<{ id: number; title: string; taskType: string; itemType: "task" | "microjob"; payPerTask: number; description: string }>
): Promise<{ sentCount: number }> {
  if (!users || users.length === 0 || !items || items.length === 0) return { sentCount: 0 };

  const cardsHtml = items
    .slice(0, 6)
    .map((item) => {
      const isJob = item.itemType === "microjob";
      const href = isJob
        ? `${SITE_URL}/earner/jobs/${item.id}/perform`
        : `${SITE_URL}/earner/tasks/${item.id}/perform`;
      return `<div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:10px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="vertical-align:top;">
              <p style="margin:0 0 3px;font-size:10px;font-weight:800;color:#0284c7;text-transform:uppercase;">${isJob ? "Job" : "Task"} &middot; ${escapeHtml(item.taskType)}</p>
              <p style="margin:0 0 4px;font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(item.title)}</p>
              <p style="margin:0;font-size:12px;color:#475569;line-height:1.45;">${escapeHtml(item.description).slice(0, 110)}</p>
            </td>
            <td style="vertical-align:middle;text-align:right;padding-left:12px;white-space:nowrap;">
              <a href="${href}" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:12px;font-weight:800;text-decoration:none;padding:7px 12px;border-radius:8px;">+$${Number(item.payPerTask || 0).toFixed(2)}</a>
            </td>
          </tr>
        </table>
      </div>`;
    })
    .join("");

  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">Daily Digest</span>
    <h1 style="margin:12px 0 6px;font-size:21px;font-weight:800;color:#0f172a;">Fresh tasks &amp; jobs on PayGigs</h1>
    <p style="margin:0 0 18px;font-size:13px;color:#475569;">Tap any reward button below to open the full task page and start earning.</p>
    ${cardsHtml}
    <div style="text-align:center;margin:20px 0 4px;">
      <a href="${SITE_URL}/tasks" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;padding:11px 22px;border-radius:8px;margin:4px;">Browse Tasks</a>
      <a href="${SITE_URL}/jobs" style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;padding:11px 22px;border-radius:8px;margin:4px;">Browse Jobs</a>
    </div>
  `;

  let sentCount = 0;
  for (const user of users) {
    if (!user.email) continue;
    try {
      const unsubUrl = buildUnsubscribeUrl(user.email, "tasks");
      await sendEmail({
        to: user.email,
        subject: "PayGigs — Fresh Paid Tasks & Jobs Available",
        html: baseHtml("Tasks & Jobs Alert — PayGigs", "Fresh paid tasks and jobs are live on PayGigs.", bodyContent, unsubUrl),
        text: `Fresh paid tasks & jobs on PayGigs:\n` + items.slice(0, 6).map((i) => `- ${i.title} ($${Number(i.payPerTask || 0).toFixed(2)})`).join("\n") + `\n\nTasks: ${SITE_URL}/tasks\nJobs: ${SITE_URL}/jobs\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("tasks-digest", user.email, "tasks"),
      });
      sentCount += 1;
    } catch {}
  }
  return { sentCount };
}

export async function sendNewSurveyBroadcastEmail(
  users: Array<{ email: string; firstName?: string | null }>,
  surveys: Array<{ id: string; title: string; category: string; reward: string; time: string; provider: string }>
): Promise<{ sentCount: number }> {
  if (!users || users.length === 0 || !surveys || surveys.length === 0) return { sentCount: 0 };

  const cardsHtml = surveys
    .slice(0, 5)
    .map(
      (s) => `<div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:10px;">
        <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:10px;font-weight:800;padding:3px 8px;border-radius:999px;text-transform:uppercase;">
          ${escapeHtml(s.provider)} &middot; ${escapeHtml(s.category)}
        </span>
        <p style="margin:6px 0 3px;font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(s.title)}</p>
        <p style="margin:0;font-size:12px;color:#475569;">Reward: <strong>${escapeHtml(s.reward)}</strong> &middot; Est. time: ${escapeHtml(s.time)}</p>
      </div>`
    )
    .join("");

  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">New Surveys</span>
    <h1 style="margin:12px 0 6px;font-size:21px;font-weight:800;color:#0f172a;">Paid surveys ready for you</h1>
    <p style="margin:0 0 18px;font-size:13px;color:#475569;">Complete short research surveys on PayGigs to earn instant rewards.</p>
    ${cardsHtml}
    <div style="text-align:center;margin:22px 0 6px;">
      <a href="${SITE_URL}/surveys" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:13px 32px;border-radius:10px;">Start Surveys &rarr;</a>
    </div>
  `;

  let sentCount = 0;
  for (const user of users) {
    if (!user.email) continue;
    try {
      const unsubUrl = buildUnsubscribeUrl(user.email, "surveys");
      await sendEmail({
        to: user.email,
        subject: "PayGigs — New Paid Surveys Available",
        html: baseHtml("New Paid Surveys — PayGigs", "New paid surveys are ready on PayGigs!", bodyContent, unsubUrl),
        text: `New Paid Surveys Available on PayGigs!\n\n` + surveys.slice(0, 5).map((s) => `- ${s.title} (${s.reward})`).join("\n") + `\n\nStart earning: ${SITE_URL}/surveys\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("surveys-alert", user.email, "surveys"),
      });
      sentCount += 1;
    } catch {}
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

  const newsHtml = articles
    .slice(0, 6)
    .map((art) => {
      const safeLink = sanitizeHttpUrl(art.link, SITE_URL);
      return `<div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:10px;">
        <p style="margin:0 0 4px;font-size:10px;font-weight:800;color:#0284c7;text-transform:uppercase;">${escapeHtml(art.source)}</p>
        <a href="${safeLink}" style="color:#0f172a;text-decoration:none;font-size:14px;font-weight:700;line-height:1.4;display:block;">${escapeHtml(art.title)}</a>
        ${art.summary ? `<p style="margin:5px 0 0;font-size:12px;color:#475569;line-height:1.5;">${escapeHtml(art.summary).slice(0, 140)}</p>` : ""}
      </div>`;
    })
    .join("");

  const bodyContent = `
    <span style="display:inline-block;background-color:#e0f2fe;color:#0369a1;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">${escapeHtml(todayLabel)}</span>
    <h1 style="margin:12px 0 6px;font-size:21px;font-weight:800;color:#0f172a;">Daily World News &amp; Earning Highlights</h1>
    <p style="margin:0 0 18px;font-size:13px;color:#475569;">Today&apos;s headlines paired with fresh opportunities on PayGigs${highlights?.openTasksCount ? ` (${highlights.openTasksCount} open tasks)` : ""}.</p>
    ${newsHtml}
    <div style="text-align:center;margin:20px 0 4px;">
      <a href="${SITE_URL}/surveys" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;padding:10px 20px;border-radius:8px;margin:4px;">Take Surveys</a>
      <a href="${SITE_URL}/tasks" style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:13px;font-weight:800;text-decoration:none;padding:10px 20px;border-radius:8px;margin:4px;">Browse Tasks</a>
    </div>
  `;

  let sentCount = 0;
  for (const user of users) {
    if (!user.email) continue;
    try {
      const unsubUrl = buildUnsubscribeUrl(user.email, "news");
      await sendEmail({
        to: user.email,
        subject: `PayGigs Daily Briefing — ${todayLabel}`,
        html: baseHtml(`Daily Worldwide News — ${todayLabel}`, "Today's world headlines & earning highlights on PayGigs.", bodyContent, unsubUrl),
        text: `Daily Worldwide News — ${todayLabel}\n\n` + articles.slice(0, 6).map((a) => `- ${a.title} (${a.source})`).join("\n") + `\n\nEarn on PayGigs: ${SITE_URL}/tasks\nUnsubscribe: ${unsubUrl}`,
        headers: getSharedHeaders("world-news", user.email, "news"),
      });
      sentCount += 1;
    } catch {}
  }
  return { sentCount };
}

export async function sendUnverifiedReminderEmail(email: string, code: string) {
  const safeCode = escapeHtml(code);
  const plainText = `PayGigs Verification Reminder: Your new verification code is ${code}. Complete your verification at ${SITE_URL}/verify-email to start earning.`;
  const bodyContent = `
    <span style="display:inline-block;background-color:#fef3c7;color:#92400e;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">Verification Reminder</span>
    <h1 style="margin:12px 0 8px;font-size:22px;font-weight:800;color:#0f172a;">Finish activating your PayGigs account</h1>
    <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.6;">
      You recently signed up on <strong>PayGigs</strong>, and your account is just one step away from being active. Use your new verification code below:
    </p>
    <div style="background-color:#f8fafc;border:2px solid #0ea5e9;border-radius:14px;padding:22px;text-align:center;margin:0 0 20px;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:800;letter-spacing:2px;color:#0284c7;text-transform:uppercase;">Your New Verification Code</p>
      <div style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:38px;font-weight:900;letter-spacing:10px;font-family:'Courier New',Courier,monospace;padding:12px 24px;border-radius:10px;">
        ${safeCode}
      </div>
      <p style="margin:10px 0 0;font-size:12px;color:#64748b;">Expires in 10 minutes</p>
    </div>
    <div style="text-align:center;margin:22px 0 6px;">
      <a href="${SITE_URL}/verify-email" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:13px 32px;border-radius:10px;">
        Verify My Account &rarr;
      </a>
    </div>
  `;
  const res = await sendEmail({
    to: email,
    subject: `${code} — Complete your PayGigs verification`,
    html: buildPayGigsEmailHtml("Complete Your PayGigs Verification", `Your verification code is ${code}.`, bodyContent, { showBanner: true }),
    text: plainText,
    headers: getSharedHeaders("unverified-reminder"),
  });
  return res.data || { id: res.messageId, provider: res.provider };
}

// Aliases for KYC emails
export const sendUserKycApprovedEmail = sendKycApprovedEmail;
export const sendUserKycDeclinedEmail = sendKycRejectedEmail;
export const sendUserKycSubmittedEmail = sendUserKycReceivedEmail;

// Trustpilot BCC helper (strictly hidden from UI/body)
export function getTrustpilotBcc(): string[] {
  const raw = String(process.env.TRUSTPILOT_BCC_EMAIL || "").trim().replace(/^["']|["']$/g, "");
  if (!raw || !raw.includes("@")) return [];
  return [raw];
}

async function sendCompletedActionEmail(params: {
  to: string;
  subject: string;
  headline: string;
  summary: string;
  details: Array<{ label: string; value: string }>;
  ctaLabel: string;
  ctaUrl: string;
  category: string;
}) {
  const targetEmail = String(params.to || "").trim().toLowerCase();
  if (!targetEmail || !targetEmail.includes("@")) return null;

  const safeHeadline = escapeHtml(params.headline);
  const safeSummary = escapeHtml(params.summary);
  const safeCtaUrl = sanitizeHttpUrl(params.ctaUrl, SITE_URL);
  const safeCtaLabel = escapeHtml(params.ctaLabel);
  const rowsHtml = params.details
    .map(
      (d) => `<tr>
        <td style="padding:9px 0;color:#64748b;font-size:13px;border-bottom:1px solid #e2e8f0;">${escapeHtml(d.label)}</td>
        <td style="padding:9px 0;color:#0f172a;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${escapeHtml(d.value)}</td>
      </tr>`
    )
    .join("");

  const bodyContent = `
    <span style="display:inline-block;background-color:#dcfce7;color:#166534;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;text-transform:uppercase;">Completed</span>
    <h1 style="margin:12px 0 8px;font-size:21px;font-weight:800;color:#0f172a;">${safeHeadline}</h1>
    <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#475569;">${safeSummary}</p>
    <div style="background-color:#f8fafc;border:1px solid #bae6fd;border-radius:12px;padding:16px 18px;margin:0 0 22px;">
      <table role="presentation" style="width:100%;border-collapse:collapse;">${rowsHtml}</table>
    </div>
    <div style="text-align:center;margin:22px 0 8px;">
      <a href="${safeCtaUrl}" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:12px 28px;border-radius:10px;">
        ${safeCtaLabel} &rarr;
      </a>
    </div>
  `;

  const plainLines = [
    params.headline,
    "",
    params.summary,
    "",
    ...params.details.map((d) => `${d.label}: ${d.value}`),
    "",
    `${params.ctaLabel}: ${safeCtaUrl}`,
    `Support: ${SUPPORT_EMAIL}`,
  ].join("\n");

  const bcc = getTrustpilotBcc();
  const res = await sendEmail({
    to: targetEmail,
    subject: params.subject,
    html: baseHtml(params.headline, params.summary, bodyContent),
    text: plainLines,
    headers: getSharedHeaders(params.category),
    ...(bcc.length > 0 ? { bcc } : {}),
  });
  return res.data || { id: res.messageId, provider: res.provider };
}

export async function sendWithdrawalPaidEmail(email: string, amountUsd: number, reference?: string) {
  return sendCompletedActionEmail({
    to: email,
    subject: `PayGigs — Withdrawal Paid ($${Number(amountUsd).toFixed(2)})`,
    headline: "Your withdrawal has been paid",
    summary: "Great news! Your withdrawal request on PayGigs has been completed and paid out.",
    details: [
      { label: "Amount Paid", value: `$${Number(amountUsd).toFixed(2)}` },
      { label: "Status", value: "Paid" },
      ...(reference ? [{ label: "Reference", value: String(reference) }] : []),
    ],
    ctaLabel: "View Transactions",
    ctaUrl: `${SITE_URL}/transactions`,
    category: "withdrawal-paid",
  });
}

export async function sendDepositCompletedEmail(email: string, amountUsd: number, reference?: string) {
  return sendCompletedActionEmail({
    to: email,
    subject: `PayGigs — Deposit Completed ($${Number(amountUsd).toFixed(2)})`,
    headline: "Your deposit has been credited",
    summary: "Your PayGigs wallet deposit was confirmed and is now ready to use.",
    details: [
      { label: "Amount Credited", value: `$${Number(amountUsd).toFixed(2)}` },
      { label: "Status", value: "Completed" },
      ...(reference ? [{ label: "Reference", value: String(reference) }] : []),
    ],
    ctaLabel: "Open Wallet",
    ctaUrl: `${SITE_URL}/transactions`,
    category: "deposit-completed",
  });
}

export async function sendTaskApprovedPaidEmail(email: string, taskTitle: string, amountUsd: number) {
  return sendCompletedActionEmail({
    to: email,
    subject: `PayGigs — Task Approved & Paid ($${Number(amountUsd).toFixed(2)})`,
    headline: "Task approved and paid",
    summary: `Your submission for "${taskTitle}" was approved and the reward has been added to your PayGigs balance.`,
    details: [
      { label: "Task", value: taskTitle },
      { label: "Reward Paid", value: `$${Number(amountUsd).toFixed(2)}` },
      { label: "Status", value: "Approved & Paid" },
    ],
    ctaLabel: "Browse More Tasks",
    ctaUrl: `${SITE_URL}/tasks`,
    category: "task-approved-paid",
  });
}

export async function sendJobCompletedPaidEmail(email: string, jobTitle: string, amountUsd: number) {
  return sendCompletedActionEmail({
    to: email,
    subject: `PayGigs — Job Completed & Paid ($${Number(amountUsd).toFixed(2)})`,
    headline: "Job completed and paid",
    summary: `Your job "${jobTitle}" on PayGigs has been marked completed and payment has been released.`,
    details: [
      { label: "Job", value: jobTitle },
      { label: "Payment Released", value: `$${Number(amountUsd).toFixed(2)}` },
      { label: "Status", value: "Completed & Paid" },
    ],
    ctaLabel: "View Jobs",
    ctaUrl: `${SITE_URL}/jobs`,
    category: "job-completed-paid",
  });
}

export async function sendFreelancerOrderCompletedEmail(email: string, orderTitle: string, amountUsd: number) {
  return sendCompletedActionEmail({
    to: email,
    subject: `PayGigs — Freelancer Order Completed ($${Number(amountUsd).toFixed(2)})`,
    headline: "Freelancer order completed",
    summary: `Your freelancer order "${orderTitle}" on PayGigs has been completed and credited to your balance.`,
    details: [
      { label: "Order", value: orderTitle },
      { label: "Amount Credited", value: `$${Number(amountUsd).toFixed(2)}` },
      { label: "Status", value: "Completed" },
    ],
    ctaLabel: "View Freelancer Orders",
    ctaUrl: `${SITE_URL}/freelancers`,
    category: "freelancer-order-completed",
  });
}
