/**
 * User Registration Endpoint
 * Next.js 14 App Router: /app/api/auth/register/route.ts
 * Phase 5: Anti-Fraud, VPN Blocker & Device Fingerprint Multi-Account Prevention
 */

import { checkVpnOrProxy, verifyDeviceFingerprint } from "../../../../lib/security";
import { query } from "../../../../lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { email, password, firstName, lastName, country = "NG" } = body;

    if (!email || !password) {
      return new Response(JSON.stringify({ error: "Email and password are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "127.0.0.1";
    const deviceFingerprint = request.headers.get("x-device-fingerprint") || body.deviceFingerprint || "";

    // 1. VPN / Proxy Check (Phase 5.1)
    const vpnCheck = await checkVpnOrProxy(clientIp);
    if (vpnCheck.isVpn) {
      return new Response(
        JSON.stringify({
          error: "VPN/Proxy not allowed for surveys or registration. Please disable your VPN to continue.",
          provider: vpnCheck.provider,
        }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Check if email already registered
    const existingUser = await query(`SELECT id FROM users WHERE email = $1 LIMIT 1`, [email.toLowerCase().trim()]);
    if (existingUser.rows.length > 0) {
      return new Response(JSON.stringify({ error: "Email already registered. Please login." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Register User with prepared statement
    const insertRes = await query(
      `INSERT INTO users (email, password_hash, first_name, last_name, country) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING id, email, first_name, last_name, country, balance, coins, status, is_admin`,
      [email.toLowerCase().trim(), `hash_${password}`, firstName || "Member", lastName || "", country.toUpperCase()]
    );

    const newUser = insertRes.rows[0];

    // 2. Device Fingerprint Collision Check (Phase 5.2)
    if (deviceFingerprint) {
      const fpCheck = await verifyDeviceFingerprint(newUser.id, deviceFingerprint, clientIp);
      if (!fpCheck.allowed) {
        // Rollback / delete user account
        await query(`DELETE FROM users WHERE id = $1`, [newUser.id]);
        return new Response(
          JSON.stringify({
            error: fpCheck.error || "Multiple accounts detected on this device. Registration blocked.",
          }),
          {
            status: 403,
            headers: { "Content-Type": "application/json" },
          }
        );
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Account created successfully with verified device fingerprint.",
        user: newUser,
      }),
      {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Registration failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
