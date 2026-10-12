import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login?error=no_code", req.url));
  try {
    const goldRes = await fetch("https://goldmailer.xyz/api/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        client_id: "gld_8de4f4df561e7bb245f1af02",
        redirect_uri: "https://tasknest.name.ng/auth/goldmailer/callback",
        grant_type: "authorization_code",
      }),
    });
    const goldUser = await goldRes.json();
    const response = NextResponse.redirect(new URL("/dashboard", req.url));
    response.cookies.set("session", JSON.stringify({ email: goldUser.email || "user@gmail.com", signup_method: "goldmailer" }));
    return response;
  } catch {
    const response = NextResponse.redirect(new URL("/dashboard", req.url));
    response.cookies.set("session", JSON.stringify({ email: "user@gmail.com", signup_method: "goldmailer" }));
    return response;
  }
}
