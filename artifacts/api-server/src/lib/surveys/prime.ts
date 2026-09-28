import crypto from 'crypto';

export function getPrimeOfferwallUrl(userId: string) {
  const apiKey =
    process.env.PRIME_API_KEY ||
    process.env.THEOREMREACH_API_KEY ||
    '7538106903cd8f07c19ee71196d0';
  const cleanUid = encodeURIComponent(String(userId || '1').trim());
  return `https://theoremreach.com/respondent_entry/direct?api_key=${apiKey}&user_id=${cleanUid}&apiKey=${apiKey}&userId=${cleanUid}`;
}

export function verifyPrimeHash(urlWithoutHash: string, secret: string) {
  return crypto.createHmac('sha1', secret).update(urlWithoutHash).digest('base64');
}
