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
  "w360_live_9829a2f2d0fdf646_dVeBjf2Tmp0QAHvOUzFYx2ZUPnHmQtAx";

export const TASKNEST_DOMAIN = "tasknest.name.ng";
export const TASKNEST_WEBHOOK_URL = `https://${TASKNEST_DOMAIN}/api/webhooks/whisper360`;

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  data?: any;
}

/**
 * Normalizes phone number into international WhatsApp digits without "+"
 */
export function formatWhatsAppPhone(rawPhone: string, dialCodeOrCountry: string = "US"): string {
  if (!rawPhone) return "";
  let cleaned = rawPhone.trim().replace(/[^\d+]/g, "");

  if (cleaned.startsWith("+")) {
    return cleaned.substring(1);
  }

  let dialDigits = "1";
  if (dialCodeOrCountry.startsWith("+")) {
    dialDigits = dialCodeOrCountry.replace(/[^\d]/g, "");
  } else if (dialCodeOrCountry === "US" || dialCodeOrCountry === "CA") {
    dialDigits = "1";
  } else if (dialCodeOrCountry === "GB" || dialCodeOrCountry === "UK") {
    dialDigits = "44";
  } else if (dialCodeOrCountry === "NG") {
    dialDigits = "234";
  } else if (/^\d{1,4}$/.test(dialCodeOrCountry)) {
    dialDigits = dialCodeOrCountry;
  }

  if (dialDigits && cleaned.startsWith(dialDigits) && cleaned.length >= 10) {
    return cleaned;
  }

  if (cleaned.startsWith("0")) {
    return dialDigits + cleaned.substring(1);
  }

  if (cleaned.length === 10 && dialDigits) {
    return dialDigits + cleaned;
  }

  return cleaned;
}

/**
 * Clean phone to digits without +, ensuring 234 prefix for local Nigerian numbers
 */
export function cleanWhatsAppDigits(phone: string): string {
  if (!phone) return "";
  let digits = phone.trim().replace(/[^\d]/g, "");
  if (digits.startsWith("0") && (digits.length === 11 || digits.length === 10)) {
    digits = "234" + digits.slice(1);
  }
  return digits;
}

/**
 * Sends WhatsApp OTP using Whisper360 API.
 * Uses WHISPER360_API_URL + "/messages"
 * Headers: x-api-key and Authorization Bearer with WHISPER360_API_KEY
 * Body: { to: phone cleaned to 234... without +, type: "text", text: code }
 * Logs: URL, key exists, phone, full Whisper360 response
 */
export async function sendWhatsAppOTP(phone: string, code: string): Promise<WhatsAppSendResult> {
  const url = `${WHISPER360_API_URL.replace(/\/$/, "")}/messages`;
  const apiKey = WHISPER360_API_KEY;
  const cleanedPhone = cleanWhatsAppDigits(phone);

  console.log("[Whisper360 OTP] Target URL:", url);
  console.log("[Whisper360 OTP] Key exists:", !!apiKey, "(length:", apiKey?.length || 0, ")");
  console.log("[Whisper360 OTP] Target Phone:", cleanedPhone, "(raw:", phone, ")");
  console.log("[Whisper360 OTP] OTP Code:", code);

  const payload = {
    to: cleanedPhone,
    type: "text",
    text: code,
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "Authorization": `Bearer ${apiKey}`,
        "User-Agent": "TaskNest-Whisper360-Client/2.0",
      },
      body: JSON.stringify(payload),
    });

    const responseText = await res.text().catch(() => "");
    console.log(`[Whisper360 OTP] Status: ${res.status}`);
    console.log("[Whisper360 OTP] Full Whisper360 response:", responseText);

    let responseData: any = {};
    try {
      responseData = responseText ? JSON.parse(responseText) : {};
    } catch {
      responseData = { raw: responseText };
    }

    if (res.ok) {
      console.log(`[Whisper360 OTP] Successfully delivered WhatsApp OTP to ${cleanedPhone}`);
      return {
        success: true,
        messageId: responseData.id || responseData.messageId || responseData.message_id || `wmid_${Date.now()}`,
        data: responseData,
      };
    } else {
      console.error(`[Whisper360 OTP] API returned error status ${res.status}:`, responseText);
      // Attempt fallback with formatted text message if single code string is rejected
      try {
        const fallbackRes = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "Authorization": `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            to: cleanedPhone,
            type: "text",
            text: `Your TaskNest verification code is: ${code}. Valid for 10 minutes.`,
          }),
        });
        const fbText = await fallbackRes.text().catch(() => "");
        console.log("[Whisper360 OTP Fallback] Response:", fbText);
        if (fallbackRes.ok) {
          return { success: true, data: fbText };
        }
      } catch {}

      return {
        success: false,
        error: responseData?.message || responseData?.error || `HTTP ${res.status}`,
        data: responseData,
      };
    }
  } catch (error: any) {
    console.error("[Whisper360 OTP] Network/Fetch exception:", error?.message || error);
    return {
      success: false,
      error: error?.message || "Network request failed",
    };
  }
}

/**
 * Generic WhatsApp Message Dispatcher
 */
export async function sendWhatsAppMessage(
  phone: string,
  message: string,
  dialCodeOrCountry: string = "US"
): Promise<WhatsAppSendResult> {
  const url = `${WHISPER360_API_URL.replace(/\/$/, "")}/messages`;
  const apiKey = WHISPER360_API_KEY;
  const formattedPhone = formatWhatsAppPhone(phone, dialCodeOrCountry);

  console.log("[Whisper360 Message] URL:", url, "Key exists:", !!apiKey, "Phone:", formattedPhone);

  const payload = {
    to: formattedPhone,
    type: "text",
    text: message,
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "Authorization": `Bearer ${apiKey}`,
        "User-Agent": "TaskNest-Whisper360-Client/2.0",
      },
      body: JSON.stringify(payload),
    });

    const responseText = await res.text().catch(() => "");
    console.log("[Whisper360 Message] Response:", responseText);

    let responseData: any = {};
    try {
      responseData = responseText ? JSON.parse(responseText) : {};
    } catch {
      responseData = { raw: responseText };
    }

    if (res.ok) {
      return {
        success: true,
        messageId: responseData.id || responseData.messageId || `wmid_${Date.now()}`,
        data: responseData,
      };
    } else {
      return { success: false, error: responseData?.message || `HTTP ${res.status}`, data: responseData };
    }
  } catch (error: any) {
    return { success: false, error: error?.message || "Network error" };
  }
}

export async function sendRegistrationOtpWhatsApp(
  phone: string,
  otpCode: string,
  _name?: string,
  _countryHint: string = "US"
): Promise<WhatsAppSendResult> {
  return sendWhatsAppOTP(phone, otpCode);
}

export async function sendLoginOtpWhatsApp(
  phone: string,
  otpCode: string,
  _name?: string,
  _countryHint: string = "US"
): Promise<WhatsAppSendResult> {
  return sendWhatsAppOTP(phone, otpCode);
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
    countryHint = "US",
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
      `Once approved, these funds will be credited directly to your *Advertising Wallet* so you can post tasks on ${TASKNEST_DOMAIN}!`,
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
      `You can now post micro-tasks and promote campaigns immediately: https://${TASKNEST_DOMAIN}/post-task`,
      ``,
      `— Team TaskNest`,
    ].join("\n");
  } else {
    message = [
      `❌ *Deposit Update — TaskNest*`,
      ``,
      `${greeting}`,
      `Your deposit request of *${formattedAmount}* (Ref: #${txId}) could not be verified.`,
      notes ? `Reason: ${notes}` : `Please ensure your transaction proof and reference ID match.`,
      ``,
      `Contact support: https://${TASKNEST_DOMAIN}/support`,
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
    countryHint = "US",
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
      `Your withdrawal request of *${formattedAmount}* has been submitted.`,
      `Payout Destination: *${destination}*`,
      `Estimated Net Payout: *${payout}*`,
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
      `Your payout of *${payout}* has been approved and processed to *${destination}*.`,
      ``,
      `Thank you for earning with TaskNest!`,
      `— Team TaskNest (https://${TASKNEST_DOMAIN})`,
    ].join("\n");
  } else {
    message = [
      `❌ *Withdrawal Declined — TaskNest*`,
      ``,
      `${greeting}`,
      `Your withdrawal request of *${formattedAmount}* could not be processed and has been refunded back to your available balance.`,
      ``,
      `Please check your payout details or contact support: https://${TASKNEST_DOMAIN}/support`,
      `— Team TaskNest`,
    ].join("\n");
  }

  return sendWhatsAppMessage(phone, message, countryHint);
}
