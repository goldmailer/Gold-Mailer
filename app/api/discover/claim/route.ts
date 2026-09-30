/**
 * Traffic Exchange Claim Reward
 * Next.js 14 App Router: /app/api/discover/claim/route.ts
 * Phase 4: Server-authoritative timer enforcement. NEVER trusts frontend timers!
 */

import { claimTrafficSession } from "../../../../lib/security";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const userId = Number(body.userId || body.user_id || 1);

    if (!userId) {
      return new Response(JSON.stringify({ error: "Unauthorized: User ID required" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const result = await claimTrafficSession(userId);

    if (!result.success) {
      return new Response(
        JSON.stringify({
          error: result.error,
          elapsedSeconds: result.elapsedSeconds,
          status: "timer_violation",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Verified! You viewed the page for ${result.elapsedSeconds?.toFixed(1)}s (>= 10s required). Coins credited.`,
        coinsAwarded: result.coinsAwarded,
        elapsedSeconds: result.elapsedSeconds,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Failed to claim reward" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
