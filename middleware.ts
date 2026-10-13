import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Public routes that do NOT require authentication
const publicRoutes = [
  "/",
  "/login",
  "/register",
  "/auth/goldmailer/callback",
  "/oauth/authorize",
  "/api/auth",
  "/api/oauth",
  "/monetag-ads",
  "/public",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Add /auth/goldmailer/callback to public routes, don't protect it
  const isPublicRoute = publicRoutes.some((route) => pathname.startsWith(route));
  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Session check for protected routes
  const session = request.cookies.get("session")?.value;
  const token = request.cookies.get("token")?.value;

  if (!session && !token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images/assets
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
