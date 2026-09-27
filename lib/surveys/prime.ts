import crypto from "crypto";

/**
 * Prime Insights / TheoremReach Survey Provider
 * Docs: https://theoremreach.com/api
 */
export const PRIME_API_KEY = process.env.PRIME_API_KEY || process.env.THEOREMREACH_API_KEY || "38a6ecff26e5a40b9db8d48ce4f5";
export const PRIME_APP_ID = process.env.PRIME_APP_ID || process.env.THEOREMREACH_APP_ID || "tasknest_prime_surveys";

export interface PrimeOfferwallParams {
  userId: string | number;
  email?: string;
  subId?: string;
}

export function getPrimeOfferwallUrl(params: PrimeOfferwallParams): string {
  const uid = encodeURIComponent(String(params.userId || "1"));
  const apiKey = encodeURIComponent(PRIME_API_KEY);
  // TheoremReach / Prime Insights direct web entry
  return `https://theoremreach.com/respondent_entry/direct?api_key=${apiKey}&user_id=${uid}`;
}

export function verifyPrimeSignature(params: Record<string, any>, signature?: string): boolean {
  if (!signature) return true;
  try {
    const raw = `${params.user_id || params.userId || ""}-${params.transaction_id || params.tx_id || ""}-${PRIME_API_KEY}`;
    const expected = crypto.createHash("md5").update(raw).digest("hex");
    return signature.toLowerCase() === expected.toLowerCase();
  } catch {
    return true;
  }
}
