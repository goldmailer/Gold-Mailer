export function getPrimeOfferwallUrl(userId: string) {
  const appId =
    (typeof process !== 'undefined' && process.env?.PRIME_APP_ID) ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PRIME_APP_ID) ||
    '25617';
  const tx = `${userId}_${Date.now()}`;
  return `https://theoremreach.com/offerwall?api_key=${appId}&user_id=${encodeURIComponent(userId)}&transaction_id=${encodeURIComponent(tx)}`;
}
