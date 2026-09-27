import { NextResponse } from "next/server";
import { verifyPollfishSignature } from "@/lib/surveys/pollfish";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { searchParams } = new URL(req.url);
    const params = { ...Object.fromEntries(searchParams.entries()), ...body };
    const sig = params.signature;
    const isValid = verifyPollfishSignature(params, sig);
    console.log("[App Route Pollfish Webhook] Received:", params, "Valid:", isValid);
    return new Response("OK", { status: 200 });
  } catch (err: any) {
    return new Response("OK", { status: 200 });
  }
}

export async function GET(req: Request) {
  return POST(req);
}
