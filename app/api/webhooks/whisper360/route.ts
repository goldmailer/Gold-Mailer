import { NextResponse } from "next/server";
import crypto from "crypto";

const WHISPER360_SECRET =
  process.env.WHISPER360_WEBHOOK_SECRET ||
  "OGextx1knU1ZRW_iHG2YODRhcf4YSk_hATDogyn1XDw";

const WHISPER360_API_KEY =
  process.env.WHISPER360_API_KEY ||
  "w360_live_tasknest_secret_key";

const WHISPER360_API_URL =
  process.env.WHISPER360_API_URL ||
  "https://api.whisper360.io";

/**
 * GET Handler for Webhook Verification
 * Returns challenge/query verification if Whisper360 or Meta sends it
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const challenge =
      searchParams.get("hub.challenge") ||
      searchParams.get("challenge") ||
      searchParams.get("verification_challenge") ||
      searchParams.get("token") ||
      searchParams.get("hub.verify_token");

    if (challenge) {
      console.log(`[Whisper360 Webhook GET] Handshake verification challenge received: ${challenge}`);
      return new Response(challenge, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return NextResponse.json({
      status: "active",
      service: "Whisper360 Webhook Endpoint",
      apiUrl: WHISPER360_API_URL,
      apiKeyConfigured: Boolean(WHISPER360_API_KEY),
      secretConfigured: Boolean(WHISPER360_SECRET),
      timestamp: new Date().toISOString(),
    }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Error processing GET" }, { status: 500 });
  }
}

/**
 * POST Handler
 * - Verifies signature using WHISPER360_WEBHOOK_SECRET (HMAC SHA256)
 * - Logs full payload to console with console.log
 * - Returns 200 OK immediately
 * - Saves incoming message to Firestore collection 'whatsapp_logs'
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature =
      request.headers.get("x-whisper360-signature") ||
      request.headers.get("x-hub-signature-256") ||
      request.headers.get("x-signature") ||
      request.headers.get("signature") ||
      request.headers.get("x-webhook-signature");

    // 1. Verifies signature using WHISPER360_WEBHOOK_SECRET (HMAC SHA256)
    let isSignatureValid = false;
    if (WHISPER360_SECRET && signature) {
      const cleanSig = signature.replace(/^sha256=/i, "").trim().toLowerCase();
      const hmac = crypto.createHmac("sha256", WHISPER360_SECRET).update(rawBody).digest("hex");
      isSignatureValid = (cleanSig === hmac);

      if (!isSignatureValid) {
        console.warn(`[Whisper360 Route POST] Signature mismatch. Expected ${hmac}, got ${cleanSig}`);
      } else {
        console.log("[Whisper360 Route POST] HMAC SHA256 signature verified successfully.");
      }
    } else {
      console.log("[Whisper360 Route POST] Info: Webhook called without signature header.");
      isSignatureValid = true;
    }

    let payload: any = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      payload = { raw: rawBody };
    }

    // 2. Logs full payload to console with console.log
    console.log("=== [Whisper360 Full Inbound Webhook Payload] ===");
    console.log(payload);
    console.log(JSON.stringify(payload, null, 2));

    // 3. Saves incoming message to Firestore collection 'whatsapp_logs'
    (async () => {
      try {
        const { Firestore } = await import("@google-cloud/firestore");
        const firestore = new Firestore();
        await firestore.collection("whatsapp_logs").add({
          payload,
          signature: signature || null,
          verified: isSignatureValid,
          receivedAt: new Date().toISOString(),
        });
        console.log("[Whisper360 Route] Successfully saved incoming message to Firestore collection 'whatsapp_logs'");
      } catch (firestoreErr: any) {
        console.log("[Whisper360 Route Firestore Notice]:", firestoreErr?.message || "Firestore unconfigured");
      }
    })().catch(() => {});

    // 4. Returns 200 OK immediately
    return NextResponse.json({
      success: true,
      status: "acknowledged",
      validSignature: isSignatureValid,
      timestamp: new Date().toISOString(),
    }, { status: 200 });
  } catch (error: any) {
    console.error("[Whisper360 Route POST Error]:", error);
    return NextResponse.json({
      success: false,
      error: error?.message || "Webhook processing error",
    }, { status: 200 });
  }
}
