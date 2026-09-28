export function getPrimeOfferwallUrl(userId: string) {
  const apiKey =
    (typeof process !== 'undefined' &&
      (process.env?.PRIME_API_KEY || process.env?.THEOREMREACH_API_KEY)) ||
    (typeof import.meta !== 'undefined' &&
      ((import.meta as any).env?.VITE_PRIME_API_KEY ||
        (import.meta as any).env?.VITE_THEOREMREACH_API_KEY)) ||
    '7538106903cd8f07c19ee71196d0';
  const cleanUid = encodeURIComponent(String(userId || '1').trim());
  return `https://theoremreach.com/respondent_entry/direct?api_key=${apiKey}&user_id=${cleanUid}&apiKey=${apiKey}&userId=${cleanUid}`;
}
