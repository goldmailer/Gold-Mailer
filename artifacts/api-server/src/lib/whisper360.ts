/**
 * Whisper360 WhatsApp Integration Service
 * Configured for domain: tasknest.name.ng
 * Webhook: https://tasknest.name.ng/api/webhooks/whisper360
 * Uses WHISPER360_API_KEY and WHISPER360_API_URL to send WhatsApp OTP and notifications.
 */

export const TASKNEST_DOMAIN = "tasknest.name.ng";
export const TASKNEST_WEBHOOK_URL = `https://${TASKNEST_DOMAIN}/api/webhooks/whisper360`;

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  data?: any;
}

/**
 * Formats a phone number for international WhatsApp delivery (E.164 format without leading +)
 */
export function formatWhatsAppPhone(rawPhone: string, defaultCountry: string = "NG"): string {
  if (!rawPhone) return "";
  let cleaned = rawPhone.trim().replace(/[^\d+]/g, "");

  // If starts with '+', strip '+'
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.substring(1);
    return cleaned;
  }

  // Handle standard Nigerian local format (080..., 070..., 090..., 081..., 071...)
  if (cleaned.startsWith("0") && cleaned.length === 11) {
    return "234" + cleaned.substring(1);
  }

  // Handle standard US/CA 10-digit number
  if (defaultCountry === "US" || defaultCountry === "CA") {
    if (cleaned.length === 10) {
      return "1" + cleaned;
    }
  }

  // Handle UK 11-digit number starting with 0
  if (defaultCountry === "GB" || defaultCountry === "UK") {
    if (cleaned.startsWith("0") && cleaned.length === 11) {
      return "44" + cleaned.substring(1);
    }
  }

  // Default: if it's 10 digits and default is NG
  if (cleaned.length === 10 && (defaultCountry === "NG" || !defaultCountry)) {
    return "234" + cleaned;
  }

  return cleaned;
}

/**
 * Sends a WhatsApp message via the Whisper360 API.
 * Uses WHISPER360_API_KEY and WHISPER360_API_URL.
 */
export async function sendWhatsAppMessage(
  toPhone: string,
  message: string,
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  const apiKey = process.env.WHISPER360_API_KEY;
  const formattedPhone = formatWhatsAppPhone(toPhone, countryHint);

  if (!formattedPhone) {
    return { success: false, error: "Invalid phone number provided" };
  }

  const endpoint =
    process.env.WHISPER360_API_URL ||
    process.env.WHISPER360_BASE_URL ||
    "https://api.whisper360.io/v1/messages";

  if (!apiKey || apiKey.trim() === "") {
    console.warn(
      `[Whisper360] WHISPER360_API_KEY not configured. Simulated WhatsApp to +${formattedPhone} (endpoint: ${endpoint}):\n${message}`
    );
    return {
      success: false,
      error: "WHISPER360_API_KEY environment variable is not configured",
      data: { simulated: true, to: formattedPhone, endpoint },
    };
  }

  const payload = {
    to: formattedPhone,
    phone: formattedPhone,
    recipient: formattedPhone,
    phoneNumber: formattedPhone,
    message: message,
    body: message,
    text: message,
    channel: "whatsapp",
    type: "text",
    webhookUrl: TASKNEST_WEBHOOK_URL,
    domain: TASKNEST_DOMAIN,
  };

  try {
    console.log(`[Whisper360] Dispatching WhatsApp message to +${formattedPhone} via ${endpoint}...`);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey.trim()}`,
        "x-api-key": apiKey.trim(),
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const responseText = await res.text().catch(() => "");
    let responseData: any = {};
    try {
      responseData = responseText ? JSON.parse(responseText) : {};
    } catch {
      responseData = { raw: responseText };
    }

    if (res.ok) {
      console.log(`[Whisper360] Successfully sent WhatsApp message to +${formattedPhone}`);
      return {
        success: true,
        messageId: responseData.id || responseData.messageId || responseData.message_id || `wmid_${Date.now()}`,
        data: responseData,
      };
    } else {
      const errMsg =
        responseData?.message ||
        responseData?.error ||
        `HTTP ${res.status}: ${responseText.slice(0, 150)}`;
      console.error(`[Whisper360] API error response (${res.status}):`, errMsg);
      return { success: false, error: errMsg, data: responseData };
    }
  } catch (error: any) {
    console.error("[Whisper360] Network error while sending WhatsApp message:", error?.message || error);
    return { success: false, error: error?.message || "Network error" };
  }
}

/**
 * Sends a 6-digit WhatsApp OTP for Login authentication on tasknest.name.ng.
 */
export async function sendLoginOtpWhatsApp(
  phone: string,
  otpCode: string,
  name?: string,
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  const greeting = name ? `Hello ${name},` : "Hello,";
  const message = [
    `🔐 *TaskNest Login Verification*`,
    ``,
    `${greeting}`,
    `Your WhatsApp security verification code for signing in to TaskNest (${TASKNEST_DOMAIN}) is:`,
    ``,
    `👉 *${otpCode}*`,
    ``,
    `⏱️ This code expires in 10 minutes.`,
    `⚠️ Never share this code with anyone. TaskNest staff will never ask for your code.`,
    ``,
    `🌐 Login: https://${TASKNEST_DOMAIN}/login`,
    `— Team TaskNest & GoldMailer`,
  ].join("\n");

  return sendWhatsAppMessage(phone, message, countryHint);
}

/**
 * Sends WhatsApp notification for deposit events (Submitted, Approved, Declined).
 * Clarifies that approved deposits fund the Advertising Wallet!
 */
export async function sendDepositNotificationWhatsApp(
  phone: string,
  params: {
    firstName?: string;
    amount: number;
    txId: string;
    status: "submitted" | "approved" | "declined";
    currencySymbol?: string;
    netAmount?: number;
    notes?: string;
    countryHint?: string;
  }
): Promise<WhatsAppSendResult> {
  const {
    firstName,
    amount,
    txId,
    status,
    currencySymbol = "$",
    netAmount,
    notes,
    countryHint = "NG",
  } = params;
  const greeting = firstName ? `Hello ${firstName},` : "Hello,";
  const formattedAmount = `${currencySymbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  let message = "";

  if (status === "submitted") {
    message = [
      `💰 *Deposit Received — TaskNest*`,
      ``,
      `${greeting}`,
      `We have received your deposit request of *${formattedAmount}* (Ref: #${txId}).`,
      `Your payment proof is currently under review by our verification team.`,
      ``,
      `Once approved, these funds will be credited directly to your *Advertising Wallet* so you can post tasks and promote your campaigns on ${TASKNEST_DOMAIN}!`,
      ``,
      `— TaskNest Financial Desk`,
    ].join("\n");
  } else if (status === "approved") {
    const creditedAmount = netAmount
      ? `${currencySymbol}${netAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : formattedAmount;
    message = [
      `✅ *Deposit Approved — TaskNest*`,
      ``,
      `${greeting}`,
      `Great news! Your deposit of *${formattedAmount}* has been *APPROVED*.`,
      ``,
      `📢 *Credited to:* Advertising Wallet`,
      `💵 *Net Credited:* *${creditedAmount}*`,
      ``,
      `You can now post micro-tasks and promote campaigns immediately:`,
      `👉 https://${TASKNEST_DOMAIN}/post-task`,
      ``,
      `— Team TaskNest`,
    ].join("\n");
  } else {
    message = [
      `❌ *Deposit Update — TaskNest*`,
      ``,
      `${greeting}`,
      `Your deposit request of *${formattedAmount}* (Ref: #${txId}) could not be verified and was declined.`,
      notes ? `Reason: ${notes}` : `Please ensure your transaction proof and reference ID match.`,
      ``,
      `If you have questions, please reach out to our in-app support team at https://${TASKNEST_DOMAIN}/support`,
      ``,
      `— Team TaskNest`,
    ].join("\n");
  }

  return sendWhatsAppMessage(phone, message, countryHint);
}

/**
 * Sends WhatsApp notification for withdrawal events (Requested, Approved, Declined).
 */
export async function sendWithdrawalNotificationWhatsApp(
  phone: string,
  params: {
    firstName?: string;
    amount: number;
    bankName?: string;
    accountNumber?: string;
    status: "requested" | "approved" | "declined";
    currencySymbol?: string;
    netAmount?: number;
    countryHint?: string;
  }
): Promise<WhatsAppSendResult> {
  const {
    firstName,
    amount,
    bankName = "Bank Account",
    accountNumber = "",
    status,
    currencySymbol = "$",
    netAmount,
    countryHint = "NG",
  } = params;
  const greeting = firstName ? `Hello ${firstName},` : "Hello,";
  const formattedAmount = `${currencySymbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const destination = accountNumber ? `${bankName} (•••• ${accountNumber.slice(-4)})` : bankName;

  let message = "";

  if (status === "requested") {
    const payout = netAmount
      ? `${currencySymbol}${netAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : formattedAmount;
    message = [
      `🏦 *Withdrawal Request Submitted — TaskNest*`,
      ``,
      `${greeting}`,
      `Your withdrawal request of *${formattedAmount}* has been submitted successfully.`,
      `Payout Destination: *${destination}*`,
      `Estimated Net Payout: *${payout}*`,
      ``,
      `Our finance department is processing your payout. You will be notified once transfer is completed.`,
      ``,
      `— TaskNest Financial Desk (https://${TASKNEST_DOMAIN})`,
    ].join("\n");
  } else if (status === "approved") {
    const payout = netAmount
      ? `${currencySymbol}${netAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : formattedAmount;
    message = [
      `🎉 *Withdrawal Approved & Sent — TaskNest*`,
      ``,
      `${greeting}`,
      `Your payout of *${payout}* has been approved and processed to your destination:`,
      `*${destination}*`,
      ``,
      `Please allow standard banking clearing time for funds to reflect in your account.`,
      ``,
      `Thank you for earning with TaskNest!`,
      `— Team TaskNest (https://${TASKNEST_DOMAIN})`,
    ].join("\n");
  } else {
    message = [
      `❌ *Withdrawal Declined — TaskNest*`,
      ``,
      `${greeting}`,
      `Your withdrawal request of *${formattedAmount}* could not be processed.`,
      `The full amount has been refunded back to your TaskNest available balance.`,
      ``,
      `Please verify your bank details or contact support: https://${TASKNEST_DOMAIN}/support`,
      ``,
      `— Team TaskNest`,
    ].join("\n");
  }

  return sendWhatsAppMessage(phone, message, countryHint);
}


/**
 * Sends a 6-digit WhatsApp OTP for Human Verification during Account Registration on tasknest.name.ng.
 * Specifically designed to reduce spam and ensure real human users.
 */
export async function sendRegistrationOtpWhatsApp(
  phone: string,
  otpCode: string,
  name?: string,
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  const greeting = name ? `Hello ${name},` : "Hello,";
  const message = [
    `🛡️ *TaskNest Anti-Spam Human Verification*`,
    ``,
    `${greeting}`,
    `Welcome to TaskNest (${TASKNEST_DOMAIN})!`,
    `Your WhatsApp human verification code is:`,
    ``,
    `👉 *${otpCode}*`,
    ``,
    `⏱️ Valid for 10 minutes.`,
    `Enter this code to verify your WhatsApp phone number, prove you are a real human, and activate your account.`,
    ``,
    `⚠️ Never share this code with anyone. TaskNest staff will never ask for your code.`,
    ``,
    `— Team TaskNest & GoldMailer (Anti-Spam Security)`,
  ].join("\n");
  return sendWhatsAppMessage(phone, message, countryHint);
}
