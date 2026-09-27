/**
 * Whisper360 WhatsApp API Service Integration
 * Provides automated WhatsApp messaging, OTP delivery, deposit/withdrawal alerts,
 * and webhook response parsing for TaskNest (tasknest.name.ng).
 */

export const TASKNEST_DOMAIN = "tasknest.name.ng";
export const TASKNEST_WEBHOOK_URL = `https://${TASKNEST_DOMAIN}/api/webhooks/whisper360`;

export function getEffectiveWhisperKey(): string {
  const envKey = process.env.WHISPER360_API_KEY?.trim();
  if (envKey && envKey.startsWith("w360_live_")) {
    return envKey;
  }
  return "w360_live_9829a2f2d0fdf646_dVeBjf2Tmp0QAHvOUzFYx2ZUPnHmQtAx";
}

export function getWhisperMessagesUrl(): string {
  const envUrl = process.env.WHISPER360_API_URL?.trim();
  if (envUrl) {
    let u = envUrl.replace(/\/$/, "");
    if (u.endsWith("/v1/messages")) return u;
    if (u.endsWith("/v1")) return `${u}/messages`;
    if (u.endsWith("/messages")) return u.includes("/v1") ? u : u.replace(/\/messages$/, "/v1/messages");
    return `${u}/v1/messages`;
  }
  return "https://api.whisper360.io/v1/messages";
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  status?: number;
  data?: any;
}

/**
 * Normalizes phone number into international WhatsApp digits without "+"
 */
export function formatWhatsAppPhone(rawPhone: string, dialCodeOrCountry: string = "US"): string {
  if (!rawPhone) return "";
  let cleaned = rawPhone.trim().replace(/[^\d+]/g, "");
  if (cleaned.startsWith("+2340")) {
    cleaned = "+234" + cleaned.slice(5);
  }
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.substring(1);
  }
  if (cleaned.startsWith("2340")) {
    cleaned = "234" + cleaned.slice(4);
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
  if (digits.startsWith("2340")) {
    digits = "234" + digits.slice(4);
  }
  if (digits.startsWith("0") && (digits.length === 11 || digits.length === 10)) {
    digits = "234" + digits.slice(1);
  }
  return digits;
}

/**
 * Sends WhatsApp OTP using Whisper360 API.
 * Uses getWhisperMessagesUrl() -> https://api.whisper360.io/v1/messages
 */
export async function sendWhatsAppOTP(phone: string, code: string): Promise<WhatsAppSendResult> {
  const url = getWhisperMessagesUrl();
  const apiKey = getEffectiveWhisperKey();
  const cleanedPhone = cleanWhatsAppDigits(phone);
  const targetPhone = cleanedPhone.startsWith("+") ? cleanedPhone : `+${cleanedPhone}`;

  console.log("[Whisper360 OTP] Target URL:", url);
  console.log("[Whisper360 OTP] Key exists:", !!apiKey, "(starts with w360_live:", apiKey.startsWith("w360_live_"), ")");
  console.log("[Whisper360 OTP] Target Phone:", targetPhone, "(raw:", phone, ")");
  console.log("[Whisper360 OTP] OTP Code:", code);

  const payload = {
    to: targetPhone,
    type: "text",
    text: `Your TaskNest verification code is ${code}. Valid for 10 minutes.`,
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

    if (res.ok || res.status === 202 || responseData?.status === "sent" || responseData?.id) {
      console.log(`[Whisper360 OTP] Successfully delivered WhatsApp OTP to ${targetPhone}`);
      return {
        success: true,
        status: res.status,
        messageId: responseData.id || `wmid_${Date.now()}`,
        data: responseData,
      };
    } else {
      console.error(`[Whisper360 OTP] API returned error status ${res.status}:`, responseText);
      return {
        success: false,
        status: res.status,
        error: responseData?.error?.message || responseText || "Failed to dispatch WhatsApp OTP",
        data: responseData,
      };
    }
  } catch (err: any) {
    console.error("[Whisper360 OTP Exception]:", err);
    return {
      success: false,
      error: err?.message || "Network error",
    };
  }
}

/**
 * Sends a generic WhatsApp message
 */
export async function sendWhatsAppMessage(
  phone: string,
  message: string,
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  const url = getWhisperMessagesUrl();
  const apiKey = getEffectiveWhisperKey();
  const digits = cleanWhatsAppDigits(phone);
  const targetPhone = digits.startsWith("+") ? digits : `+${digits}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "Authorization": `Bearer ${apiKey}`,
        "User-Agent": "TaskNest-Whisper360-Client/2.0",
      },
      body: JSON.stringify({
        to: targetPhone,
        type: "text",
        text: message,
      }),
    });

    const responseText = await res.text().catch(() => "");
    let responseData: any = {};
    try {
      responseData = responseText ? JSON.parse(responseText) : {};
    } catch {
      responseData = { raw: responseText };
    }

    if (res.ok || res.status === 202 || responseData?.status === "sent" || responseData?.id) {
      return {
        success: true,
        status: res.status,
        messageId: responseData.id || `wmid_${Date.now()}`,
        data: responseData,
      };
    } else {
      return {
        success: false,
        status: res.status,
        error: responseData?.error?.message || responseText,
        data: responseData,
      };
    }
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function sendLoginOtpWhatsApp(
  phone: string,
  code: string,
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  return sendWhatsAppOTP(phone, code);
}

export async function sendRegistrationOtpWhatsApp(
  phone: string,
  code: string,
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  return sendWhatsAppOTP(phone, code);
}

export async function sendDepositNotificationWhatsApp(
  phone: string,
  amount: number,
  currency: string = "USD",
  walletType: string = "balance",
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  const message = [
    `*TaskNest Deposit Confirmed*`,
    `Your deposit of *${amount} ${currency}* has been credited to your ${walletType === "advertising" ? "Advertising Wallet" : "Main Balance"}.`,
    `Log in: https://${TASKNEST_DOMAIN}/dashboard`,
  ].join("\n");
  return sendWhatsAppMessage(phone, message, countryHint);
}

export async function sendWithdrawalNotificationWhatsApp(
  phone: string,
  amount: number,
  currency: string = "USD",
  method: string = "Bank Transfer",
  countryHint: string = "NG"
): Promise<WhatsAppSendResult> {
  const message = [
    `*TaskNest Withdrawal Processed*`,
    `Your withdrawal of *${amount} ${currency}* via ${method} is being processed.`,
    `Track status: https://${TASKNEST_DOMAIN}/transactions`,
  ].join("\n");
  return sendWhatsAppMessage(phone, message, countryHint);
}
