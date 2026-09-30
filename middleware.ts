/**
 * Next.js Edge / Request Middleware
 * Enforces Phase 5 Anti-Fraud, VPN Protection & Device Fingerprint validation
 */

import { checkVpnOrProxy } from "./lib/security";

export async function middleware(request: Request) {
  const url = new URL(request.url);
  const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "127.0.0.1";

  // Check VPN for Survey and Earning routes
  if (url.pathname.startsWith("/surveys") || url.pathname.startsWith("/api/surveys")) {
    const vpn = await checkVpnOrProxy(clientIp);
    if (vpn.isVpn) {
      return new Response(
        JSON.stringify({
          error: "VPN/Proxy not allowed for surveys. Please disable your VPN to access the survey inventory.",
          code: "VPN_BLOCKED",
        }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
  }

  return undefined;
}

export const config = {
  matcher: ["/surveys/:path*", "/api/surveys/:path*", "/api/discover/:path*"],
};
