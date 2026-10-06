export function getPrimeOfferwallUrl(userId?: string | number, email: string = ""): string {
  const apiKey =
    (typeof process !== 'undefined' &&
      (process.env?.PRIME_API_KEY || process.env?.THEOREMREACH_API_KEY)) ||
    (typeof import.meta !== 'undefined' &&
      ((import.meta as any).env?.VITE_PRIME_API_KEY ||
        (import.meta as any).env?.VITE_THEOREMREACH_API_KEY)) ||
    '7538106903cd8f07c19ee71196d0';
  const dynamicId = encodeURIComponent(String(userId ?? '').trim());
  const dynamicEmail = encodeURIComponent(String(email ?? '').trim());
  const dynamicTxId = Date.now().toString();
  return `https://theoremreach.com/respondent_entry/direct?api_key=${apiKey}&user_id=${dynamicId}&email=${dynamicEmail}&tx_id=${dynamicTxId}`;
}
