import { NextResponse } from 'next/server';
import { formatE164, sendWhatsAppOtpMeta } from '@/lib/whatsapp';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const phone = body.phone || body.phoneNumber || '';
    if (!phone) {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
    }

    const formatted_phone = formatE164(phone);
    const code = body.code || String(Math.floor(100000 + Math.random() * 900000));

    const result = await sendWhatsAppOtpMeta(formatted_phone, code);

    console.log(`WhatsApp OTP sent to ${formatted_phone}, code: ${code} - Check phone now`);

    return NextResponse.json({
      success: true,
      formatted_phone,
      message_id: result.message_id || `msg_${Date.now()}`,
      code,
      message: `WhatsApp OTP sent to ${formatted_phone}, code: ${code} - Check phone now`,
    });
  } catch (error: any) {
    console.error('[send-otp Route Error]:', error);
    return NextResponse.json({ error: error?.message || 'Server error' }, { status: 500 });
  }
}
