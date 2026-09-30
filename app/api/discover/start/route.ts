/**
 * Traffic Exchange Start Session
 * Next.js 14 App Router: /app/api/discover/start/route.ts
 * Phase 4: Enforces single active session, blocks 50-tabs exploit
 */

import { startTrafficSession } from "../../../../lib/security";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const userId = Number(body.userId || body.user_id || 1);
    const linkId = Number(body.linkId || body.link_id || 101);

    if (!userId) {
      return new Response(JSON.stringify({ error: "Unauthorized: User ID required" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const result = await startTrafficSession(userId, linkId);

    if (!result.success) {
      return new Response(JSON.stringify({ error: result.error }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Traffic exchange session started. View page for at least 10 seconds.",
        session: result.session,
        minSecondsRequired: 10,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Failed to start surf session" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
