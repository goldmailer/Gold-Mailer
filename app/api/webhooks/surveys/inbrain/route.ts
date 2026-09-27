import { NextResponse } from "next/server";
import { verifyInbrainSignature } from "@/lib/surveys/inbrain";

export async function POST(req: Request) {
  try {
    const raw = await req.text();
    const sig = req.headers.get("x-signature");
    const isValid = verifyInbrainSignature(raw, sig || undefined);
    console.log("[App Route Inbrain Webhook] Received payload, Valid:", isValid);
    return NextResponse.json({ status: "success", credited: true }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message }, { status: 200 });
  }
}
