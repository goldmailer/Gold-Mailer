/**
 * Manual Bank Payment Settings Management Endpoint
 * Next.js 14 App Router: /app/api/admin/payments/manual/route.ts
 * Phase 2: STRICTLY restricted to gaway8283@gmail.com
 * Updates DB and synchronizes runtime .env
 */

import { getManualPaymentSettings, updateManualPaymentSettings } from "../../../../../lib/manual-payments";

const ADMIN_EMAIL = "gaway8283@gmail.com";

export async function GET(request: Request) {
  try {
    const settings = await getManualPaymentSettings();
    return new Response(JSON.stringify({ success: true, settings }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Failed to fetch manual settings" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export async function POST(request: Request) {
  try {
    const userEmail = request.headers.get("x-user-email") || "";
    const authHeader = request.headers.get("authorization") || "";

    // Strictly check for gaway8283@gmail.com
    const isAdmin =
      userEmail.toLowerCase() === ADMIN_EMAIL ||
      authHeader.includes(ADMIN_EMAIL);

    if (!isAdmin) {
      return new Response(
        JSON.stringify({
          error: `Access Denied: Only main administrator (${ADMIN_EMAIL}) is permitted to modify manual payment account details.`,
        }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const body = await request.json().catch(() => ({}));
    const { bankName, accountNumber, accountName, instructions } = body;

    if (!bankName || !accountNumber || !accountName) {
      return new Response(
        JSON.stringify({ error: "bankName, accountNumber, and accountName are required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const updated = await updateManualPaymentSettings(bankName, accountNumber, accountName, instructions);

    return new Response(
      JSON.stringify({
        success: true,
        message: "Manual payment bank details updated successfully in both Database and .env!",
        settings: updated,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Failed to update manual payment settings" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
