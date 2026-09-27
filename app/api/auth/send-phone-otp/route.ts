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
      console.log("[API Route send-phone-otp] WhatsApp dispatch result:", whatsappSent, res);
    } catch (err: any) {
      console.error("[API Route send-phone-otp] Exception calling sendWhatsAppOTP:", err?.message || err);
    }

    return NextResponse.json({
      success: true,
      whatsappSent,
      message: whatsappSent ? "WhatsApp OTP sent successfully" : "OTP processed",
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Server error" }, { status: 500 });
  }
}
