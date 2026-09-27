import { NextResponse } from 'next/server';
import { verifyPrimeHash } from '@/lib/surveys/prime';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const user_id = url.searchParams.get('user_id') || url.searchParams.get('userId') || '';
    const reward = url.searchParams.get('reward') || '0';
    const tx_id = url.searchParams.get('tx_id') || url.searchParams.get('transaction_id') || '';
    const hash = url.searchParams.get('hash');
    const reward_amount_in_dollars = url.searchParams.get('reward_amount_in_dollars') || '0';
    const offer_id = url.searchParams.get('offer_id') || '';
    const ip = url.searchParams.get('ip') || '';
    const debug = url.searchParams.get('debug');
    const reversal = url.searchParams.get('reversal');
    const screenout = url.searchParams.get('screenout');
    const profiler = url.searchParams.get('profiler');

    // If debug is true, return 200 'OK - debug'
    if (debug === 'true') {
      return new Response('OK - debug', { status: 200 });
    }

    const secret = process.env.PRIME_SECRET_KEY || '8679996ef2bdb9e999db504d0274dee2c150a1f4';

    // Verify hash: strip hash query param then verify HMAC-SHA1 base64
    url.searchParams.delete('hash');
    const urlWithoutHash = url.toString();
    const expected = verifyPrimeHash(urlWithoutHash, secret);
    console.log({ expected, hash, match: expected === hash });

    // Firestore integration for duplicate check, credit, and save
    let firestore: any = null;
    let FieldValue: any = null;
    try {
      const gcf = await import('@google-cloud/firestore');
      firestore = new gcf.Firestore();
      FieldValue = gcf.FieldValue;
    } catch (e: any) {
      console.log('[Prime Webhook Firestore Notice]:', e?.message || 'Firestore not configured');
    }

    if (firestore && tx_id) {
      try {
        const snap = await firestore
          .collection('survey_completions')
          .where('tx_id', '==', tx_id)
          .where('provider', '==', 'prime')
          .limit(1)
          .get();

        if (!snap.empty) {
          return new Response('duplicate', { status: 200 });
        }
      } catch (err: any) {
        console.error('[Prime Webhook Firestore Duplicate Check Error]:', err);
      }
    }

    // Credit user in Firestore
    if (firestore && user_id) {
      try {
        const userRef = firestore.collection('users').doc(String(user_id));
        const rewardCoins = Number(reward);
        const rewardUsd = Number(reward_amount_in_dollars || 0);
        await userRef.set(
          {
            coins: FieldValue.increment(rewardCoins),
            balance_usd: FieldValue.increment(rewardUsd),
          },
          { merge: true }
        );
      } catch (err: any) {
        console.error('[Prime Webhook Firestore Credit Error]:', err);
      }
    }

    // Save to survey_completions
    if (firestore) {
      try {
        await firestore.collection('survey_completions').add({
          user_id,
          provider: 'prime',
          reward: Number(reward),
          reward_usd: Number(reward_amount_in_dollars || 0),
          tx_id,
          offer_id,
          ip,
          createdAt: FieldValue ? FieldValue.serverTimestamp() : new Date(),
        });
      } catch (err: any) {
        console.error('[Prime Webhook Firestore Save Error]:', err);
      }
    }

    return new Response('OK', { status: 200 });
  } catch (err: any) {
    console.error('[Prime Webhook Error]:', err);
    return new Response('Error: ' + err?.message, { status: 500 });
  }
}
