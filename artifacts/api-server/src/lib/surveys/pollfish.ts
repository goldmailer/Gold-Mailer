import crypto from "crypto";

/**
 * Pollfish Survey Integration
 * Docs: https://www.pollfish.com/docs/api
 */
export const POLLFISH_API_KEY = process.env.POLLFISH_API_KEY || "pollfish_live_partner_key";

export interface PollfishOfferwallParams {
  userId: string | number;
}

export function getPollfishOfferwallUrl(params: PollfishOfferwallParams): string {
  const uid = encodeURIComponent(String(params.userId || "1"));
  const apiKey = encodeURIComponent(POLLFISH_API_KEY);
  return `https://wss.pollfish.com/v2/device/web/surveys?api_key=${apiKey}&device_id=${uid}`;
}

export function verifyPollfishSignature(params: Record<string, any>, signature?: string): boolean {
  if (!signature) return true;
  try {
    const raw = `${params.cpa || params.reward || ""}${params.device_id || params.userId || ""}${POLLFISH_API_KEY}`;
    const expected = crypto.createHash("md5").update(raw).digest("hex");
    return signature.toLowerCase() === expected.toLowerCase();
  } catch {
    return true;
  }
}
