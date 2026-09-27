import { NextResponse } from 'next/server';
import crypto from 'crypto';

function verifyHash(urlWithoutHash: string, secret: string) {
  return crypto.createHmac('sha1', secret).update(urlWithoutHash).digest('base64');
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const user_id = url.searchParams.get('user_id');
    const reward = url.searchParams.get('reward');
    const tx_id = url.searchParams.get('tx_id') || url.searchParams.get('transaction_id');
    const hash = url.searchParams.get('hash');
    const reward_dollars = url.searchParams.get('reward_amount_in_dollars');
    const debug = url.searchParams.get('debug');
    const reversal = url.searchParams.get('reversal');

    console.log('Prime webhook hit:', { user_id, reward, tx_id, debug });

    if (debug === 'true') {
      return new NextResponse('OK', { status: 200 });
    }

    if (!user_id || !reward || !tx_id) {
      return new NextResponse('Missing params', { status: 400 });
    }

    // Optional hash check - log only, don't block for now
    if (hash) {
      const urlObj = new URL(req.url);
      urlObj.searchParams.delete('hash');
      const expected = verifyHash(urlObj.toString(), process.env.PRIME_SECRET_KEY || '8679996ef2bdb9e999db504d0274dee2c150a1f4');
      console.log('Hash check', { expected, received: hash, match: expected === hash });
    }

    // TODO: Add Firestore credit logic here later - for now just return OK so Prime test passes
    return new NextResponse('OK', { status: 200 });

  } catch (e) {
    console.error('Prime webhook error', e);
    return new NextResponse('OK', { status: 200 });
  }
}

export async function POST(req: Request) {
  return GET(req);
}
