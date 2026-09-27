/**
 * Whisper360 WhatsApp API Service Integration
 * Provides automated WhatsApp messaging, OTP delivery, deposit/withdrawal alerts,
 * and webhook response parsing for TaskNest (tasknest.name.ng).
 */

const WHISPER360_API_URL =
  process.env.WHISPER360_API_URL ||
  "https://api.whisper360.io";

const WHISPER360_API_KEY =
  process.env.WHISPER360_API_KEY ||
  "w360_live_tasknest_secret_key";

export const TASKNEST_DOMAIN = "tasknest.name.ng";
export const TASKNEST_WEBHOOK_URL = `https://${TASKNEST_DOMAIN}/api/webhooks/whisper360`;

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  data?: any;
}

/**
 * Normalizes any phone number into international WhatsApp E.164 digits without "+"
 * e.g., 08012345678 (NG) -> 2348012345678
 *       +234 801 234 5678 -> 2348012345678
 *       (555) 123-4567 (US) -> 15551234567
 */
export function formatWhatsAppPhone(rawPhone: string, dialCodeOrCountry: string = "NG"): string {
  if (!rawPhone) return "";
  let cleaned = rawPhone.trim().replace(/[^\d+]/g, "");

  // If already starts with '+', strip '+'
  if (cleaned.startsWith("+")) {
    return cleaned.substring(1);
  }

  // Extract dial code if passed as e.g. "+234" or "234"
  let dialDigits = "";
  if (dialCodeOrCountry.startsWith("+")) {
    dialDigits = dialCodeOrCountry.replace(/[^\d]/g, "");
  } else if (dialCodeOrCountry === "NG") {
    dialDigits = "234";
  } else if (dialCodeOrCountry === "US" || dialCodeOrCountry === "CA") {
    dialDigits = "1";
  } else if (dialCodeOrCountry === "GB" || dialCodeOrCountry === "UK") {
    dialDigits = "44";
  } else if (dialCodeOrCountry === "GH") {
    dialDigits = "233";
  } else if (dialCodeOrCountry === "KE") {
    dialDigits = "254";
  } else if (dialCodeOrCountry === "ZA") {
    dialDigits = "27";
  } else if (dialCodeOrCountry === "IN") {
    dialDigits = "91";
  } else if (/^\d{1,4}$/.test(dialCodeOrCountry)) {
    dialDigits = dialCodeOrCountry;
  } else {
    dialDigits = "234";
  }

  // If phone already starts with dial code digits
  if (dialDigits && cleaned.startsWith(dialDigits) && cleaned.length >= 10) {
    return cleaned;
  }

  // Handle local 0 prefix (e.g. 0801..., 071...)
  if (cleaned.startsWith("0")) {
    return dialDigits + cleaned.substring(1);
  }

  // If it's a 10 digit number and dialDigits given
  if (cleaned.length === 10 && dialDigits) {
    return dialDigits + cleaned;
  }

  return cleaned;
}

/**
 * Sends an outbound WhatsApp message via the Whisper360 API.
 */
export async function sendWhatsAppMessage(
  phone: string,
  message: string,
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  const formattedPhone = formatWhatsAppPhone(phone, countryHint);
  if (!formattedPhone || formattedPhone.length < 8) {
    return { success: false, error: "Invalid WhatsApp phone number format" };
  }

  console.log(`[Whisper360] Dispatching WhatsApp message to +${formattedPhone} (Length: ${message.length} chars)`);

  const apiKey = process.env.WHISPER360_API_KEY || WHISPER360_API_KEY;
  const baseUrl = (process.env.WHISPER360_API_URL || WHISPER360_API_URL).replace(/\/$/, "");

  // Whisper360 API Endpoint (support both /v1/messages and root)
  const endpoint = baseUrl.includes("/v1")
    ? `${baseUrl}/messages`
    : `${baseUrl}/v1/messages`;

  const payload = {
    to: `+${formattedPhone}`,
    phone: formattedPhone,
    recipient: `+${formattedPhone}`,
    message: message,
    text: message,
    content: message,
    source: TASKNEST_DOMAIN,
    webhook_url: TASKNEST_WEBHOOK_URL,
  };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "X-Api-Key": apiKey,
        "User-Agent": "TaskNest-Whisper360-Client/2.0",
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

/**
 * Sends WhatsApp notification for deposit events (Submitted, Approved, Declined).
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
 * Sends WhatsApp notification for withdrawal events.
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
