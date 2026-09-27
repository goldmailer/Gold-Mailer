import { NextResponse } from "next/server";
import { sendWhatsAppOTP } from "@/lib/whisper360";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const phone = body.phone || body.phoneNumber || "";
    const code = body.code || String(Math.floor(100000 + Math.random() * 900000));

    if (!phone) {
      return NextResponse.json({ error: "Phone number is required" }, { status: 400 });
    }

    let whatsappSent = false;
    try {
      const res = await sendWhatsAppOTP(phone, code);
      whatsappSent = res.success;
    } catch (err: any) {
      console.error("[API Route resend] Error in sendWhatsAppOTP:", err);
    }

    return NextResponse.json({
      success: true,
      whatsappSent,
      message: "Resent verification code",
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Server error" }, { status: 500 });
  }
}
