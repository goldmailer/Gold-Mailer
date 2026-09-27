import { NextResponse } from "next/server";
import { verifyPrimeSignature } from "@/lib/surveys/prime";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { searchParams } = new URL(req.url);
    const params = { ...Object.fromEntries(searchParams.entries()), ...body };
    const sig = params.signature || params.hash;
    const isValid = verifyPrimeSignature(params, sig);

    console.log("[App Route Prime Webhook] Received:", params, "Valid:", isValid);
    return new Response("1", { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message }, { status: 200 });
  }
}

export async function GET(req: Request) {
  return POST(req);
}
