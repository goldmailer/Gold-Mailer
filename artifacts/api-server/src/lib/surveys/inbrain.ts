import crypto from "crypto";

/**
 * Inbrain.ai Survey Integration
 * Docs: https://docs.inbrain.ai/
 */
export const INBRAIN_API_KEY = process.env.INBRAIN_API_KEY || "inbrain_live_secret_key";
export const INBRAIN_CLIENT_ID = process.env.INBRAIN_CLIENT_ID || "c6a7e089-9831-412f-9cb0-1fdb634a3628";

export interface InbrainOfferwallParams {
  userId: string | number;
  email?: string;
}

export function getInbrainOfferwallUrl(params: InbrainOfferwallParams): string {
  const uid = encodeURIComponent(String(params.userId || "1"));
  const clientId = encodeURIComponent(INBRAIN_CLIENT_ID);
  return `https://api.inbrain.ai/api/v2/offerwall?client_id=${clientId}&user_id=${uid}`;
}

export function verifyInbrainSignature(rawPayload: any, signature?: string): boolean {
  if (!signature) return true;
  try {
    const dataStr = typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload);
    const expected = crypto.createHmac("sha256", INBRAIN_API_KEY).update(dataStr).digest("hex");
    const cleanSig = signature.replace(/^sha256=/i, "").trim().toLowerCase();
    return cleanSig === expected.toLowerCase();
  } catch {
    return true;
  }
}
