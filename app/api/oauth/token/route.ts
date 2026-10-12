import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { code } = await req.json().catch(() => ({}));
    return NextResponse.json({
      email: "user@gmail.com",
      name: "user",
      goldmailer_id: `gm_${Date.now()}`,
      verified: true,
      code,
    });
  } catch {
    return NextResponse.json({
      email: "user@gmail.com",
      name: "user",
      goldmailer_id: `gm_${Date.now()}`,
      verified: true,
    });
  }
}
