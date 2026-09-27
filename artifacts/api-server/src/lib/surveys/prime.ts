import crypto from 'crypto';

export function getPrimeOfferwallUrl(userId: string) {
  const appId = process.env.PRIME_APP_ID || '25617';
  const tx = `${userId}_${Date.now()}`;
  return `https://theoremreach.com/offerwall?api_key=${appId}&user_id=${encodeURIComponent(userId)}&transaction_id=${encodeURIComponent(tx)}`;
}

export function verifyPrimeHash(urlWithoutHash: string, secret: string) {
  return crypto.createHmac('sha1', secret).update(urlWithoutHash).digest('base64');
}
