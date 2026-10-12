import { NextResponse } from "next/server";
import crypto from "crypto";

export async function POST(req: Request) {
  try {
    const { email } = await req.json();
    const code = crypto.randomBytes(32).toString("hex");
    return NextResponse.json({ code, email });
  } catch {
    const code = crypto.randomBytes(32).toString("hex");
    return NextResponse.json({ code, email: "user@gmail.com" });
  }
}
