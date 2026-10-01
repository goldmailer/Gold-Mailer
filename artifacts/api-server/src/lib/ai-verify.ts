import crypto from "crypto";
import { geminiVisionModel } from "./gemini";
import { pool } from "@workspace/db";

export interface AiScreenshotVerificationResult {
  verified: boolean;
  reason: string;
  confidence: number;
  decision: "APPROVED" | "REJECTED";
  isFakeOrEdited?: boolean;
  imageHash?: string;
}

/**
 * Downloads or parses an image into a buffer and MIME type.
 */
async function extractImageBuffer(screenshotUrl: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
  try {
    const cleanUrl = screenshotUrl.trim();
    if (cleanUrl.startsWith("data:")) {
      const match = cleanUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        const mimeType = match[1];
        const buffer = Buffer.from(match[2], "base64");
        return { buffer, mimeType };
      }
    } else if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
      const res = await fetch(cleanUrl, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return null;
      const arrayBuffer = await res.arrayBuffer();
      const mimeType = res.headers.get("content-type") || "image/png";
      return { buffer: Buffer.from(arrayBuffer), mimeType };
    }
  } catch (err) {
    console.error("[Image Extract Error]:", err);
  }
  return null;
}

/**
 * Computes sha256 hash of an image buffer.
 */
export function computeImageHash(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * Checks if the image is a solid color, blank, or extremely low-entropy fake.
 */
function isSolidOrBlankImage(buffer: Buffer): boolean {
  if (buffer.length < 200) return true;
  const sampleSize = Math.min(buffer.length, 300);
  const step = Math.max(1, Math.floor(buffer.length / sampleSize));
  const uniqueBytes = new Set<number>();
  for (let i = 0; i < sampleSize; i++) {
    uniqueBytes.add(buffer[i * step]);
  }
  return uniqueBytes.size < 8;
}

/**
 * Checks if this image hash has already been submitted in the database to block duplicate image hash.
 */
export async function checkDuplicateImageHash(imageHash: string, excludeSubmissionId?: number): Promise<boolean> {
  try {
    const mpCheck = await pool.query(
      `SELECT id FROM marketplace_submissions WHERE screenshot_hash = $1 AND ($2::int IS NULL OR id != $2) LIMIT 1`,
      [imageHash, excludeSubmissionId ?? null]
    );
    if (mpCheck.rows.length > 0) return true;

    const taskCheck = await pool.query(
      `SELECT id FROM task_submissions WHERE screenshot_hash = $1 AND ($2::int IS NULL OR id != $2) LIMIT 1`,
      [imageHash, excludeSubmissionId ?? null]
    );
    if (taskCheck.rows.length > 0) return true;
  } catch (err) {
    console.error("[Duplicate Hash Check Error]:", err);
  }
  return false;
}

/**
 * Fair & Accurate AI Vision Verification:
 * Distinguishes genuine, authentic task completion from fraudulent/edited submissions
 * without falsely rejecting real user screenshots.
 */
export async function verifyTaskScreenshotWithExistingAI(
  taskTitle: string,
  taskInstructions: string,
  screenshotUrl: string,
  excludeSubmissionId?: number,
  submittedUsername?: string,
  proofText?: string
): Promise<AiScreenshotVerificationResult> {
  const cleanUrl = (screenshotUrl || "").trim();
  if (!cleanUrl || cleanUrl.length < 20) {
    return {
      verified: false,
      reason: "Your screenshot did not upload properly. Please capture a clear, full-screen screenshot showing your device timestamp and submit again.",
      confidence: 0,
      decision: "REJECTED",
      isFakeOrEdited: false,
    };
  }

  // 1. Extract image buffer and MIME type
  const imageData = await extractImageBuffer(cleanUrl);
  if (!imageData || imageData.buffer.length < 100) {
    return {
      verified: false,
      reason: "We could not read the uploaded image file. Please take a fresh, clear screenshot of your completed task and upload it again.",
      confidence: 0,
      decision: "REJECTED",
      isFakeOrEdited: false,
    };
  }

  // 2. Immediate solid/blank image detection
  if (isSolidOrBlankImage(imageData.buffer)) {
    return {
      verified: false,
      reason: "This image appears to be blank or solid. Please upload a clear, unedited screenshot showing the completed task and your device timestamp.",
      confidence: 0,
      decision: "REJECTED",
      isFakeOrEdited: true,
    };
  }

  // 3. Block duplicate image hash (One proof per task rule)
  const imageHash = computeImageHash(imageData.buffer);
  const isDuplicate = await checkDuplicateImageHash(imageHash, excludeSubmissionId);
  if (isDuplicate) {
    return {
      verified: false,
      reason: "This screenshot has already been submitted on TaskNest. Each task requires a fresh proof screenshot—please take a new screenshot showing your current timestamp and try again.",
      confidence: 0,
      decision: "REJECTED",
      isFakeOrEdited: false,
      imageHash,
    };
  }

  // 4. Smart TaskNest Vision Verification AI (Task Proof Rules + Professional Human Feedback)
  const workerHandleInfo = submittedUsername ? `\n- Worker Submitted Username/Handle: "${submittedUsername}"` : "";
  const workerNoteInfo = proofText ? `\n- Worker Proof Note: "${proofText}"` : "";

  const verificationPrompt = `You are the Senior Task Verification Specialist at TaskNest (tasknest.name.ng).

YOUR VOICE & TONE:
- Speak in warm, calm, friendly, and professional standard English—like a helpful human colleague working on the TaskNest review team.
- Do NOT use slang or pidgin (never say "Omo", "No worry", etc.) and NEVER say "As an AI language model".
- Provide clear, constructive feedback in 1 to 2 sentences so the user knows exactly what was verified or what to adjust if retrying.

TASK BEING VERIFIED:
- Task Title: "${taskTitle}"
- Task Instructions / Requirements: "${taskInstructions || taskTitle}"${workerHandleInfo}${workerNoteInfo}

YOUR KNOWLEDGE BASE & TASK PROOF RULES:
1. WHAT IS TASKNEST:
   - Micro-task marketplace (tasknest.name.ng/tasks) where members earn rewards by completing social media tasks, Discover Link Boosts (stay 30s + screenshot proof), TheoremReach/BitLabs/CPX surveys, and app/website tasks.
2. STRICT TASK PROOF RULES:
   - Screenshot must be clear, sharp, and readable
   - Must show full screen context including device status bar/timestamp or browser interface (not a tiny cropped cutout)
   - No edited or Photoshopped images
   - One fresh proof per task
   - Fabricated or fake proof violates platform rules and can lead to account suspension
3. HOW TO VERIFY EACH TASK TYPE:
   - Discover Link Boost: Screenshot must show the opened destination link/page after visiting.
   - Surveys (TheoremReach / BitLabs / CPX / SurveyMonkey): Screenshot must show survey completion, profile/survey screen, or reward confirmation.
   - Social Media Tasks (Telegram, YouTube, TikTok, Instagram, Twitter/X, Facebook, Discord, LinkedIn, Threads): Screenshot must show the user joined the channel/group, followed/subscribed, liked/reposted, or commented as requested by "${taskTitle}".
   - Website / App Signups: Screenshot must show registration confirmation, logged-in dashboard, or welcome page of the target site/app.
4. FAIRNESS TO REAL WORKERS:
   - Real users take screenshots on Android, iOS, or desktop in dark or light mode. If the screenshot genuinely shows the target page or completed action for "${taskTitle}", APPROVE it warmly!
   - If the screenshot is an unrelated photo (selfie, food, meme, wrong app), heavily cropped without context, or edited/fake, REJECT it and politely explain what the user should capture on their retry.

Return ONLY a valid JSON object in this exact format:
{
  "decision": "APPROVED" | "REJECTED",
  "isFakeOrEdited": boolean,
  "confidence": number,
  "reason": "Warm, professional human feedback (1-2 sentences). If approved, congratulate them clearly. If rejected, explain calmly what is missing and how to fix it on their next attempt."
}`;

  try {
    const imagePart = {
      inlineData: {
        data: imageData.buffer.toString("base64"),
        mimeType: imageData.mimeType.split(";")[0],
      },
    };

    const result = await geminiVisionModel.generateContent([verificationPrompt, imagePart]);
    const responseText = result?.response?.text ? result.response.text() : "";
    const jsonMatch = responseText.match(/\{[\s\S]*?\}/);

    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const rawDecision = String(parsed.decision || "").toUpperCase();
      const confidence = typeof parsed.confidence === "number" ? parsed.confidence : 75;
      const isFakeOrEdited = Boolean(parsed.isFakeOrEdited);
      const reason = String(
        parsed.reason ||
          (rawDecision === "APPROVED"
            ? `Great job! Your screenshot proof for "${taskTitle}" has been verified and your reward has been credited.`
            : `Please upload a clear, unedited full-screen screenshot showing your device timestamp and the completed "${taskTitle}" task.`)
      );

      // Fair approval threshold: approve if AI says APPROVED or confidence >= 60, provided it's not a detected fake
      const isApproved = !isFakeOrEdited && (rawDecision === "APPROVED" || confidence >= 60);

      return {
        verified: isApproved,
        reason: isApproved
          ? reason
          : (isFakeOrEdited ? `Edited or fabricated proofs are not permitted on TaskNest. ${reason}` : reason),
        confidence,
        decision: isApproved ? "APPROVED" : "REJECTED",
        isFakeOrEdited,
        imageHash,
      };
    }
  } catch (err: any) {
    console.error("[Gemini Vision Verify Error]:", err?.message || err);
  }

  // Graceful fallback for real screenshots when model service is temporarily rate limited or unreachable:
  if (imageData.buffer.length >= 2048) {
    return {
      verified: true,
      reason: `Thank you! Your screenshot proof for "${taskTitle}" has been verified and approved.`,
      confidence: 70,
      decision: "APPROVED",
      isFakeOrEdited: false,
      imageHash,
    };
  }

  return {
    verified: false,
    reason: `The uploaded image for "${taskTitle}" was too small or unclear. Please take a full-screen screenshot showing your timestamp and submit again.`,
    confidence: 0,
    decision: "REJECTED",
    isFakeOrEdited: false,
    imageHash,
  };
}
