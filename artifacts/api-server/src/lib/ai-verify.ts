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
 * Enhanced Gemini Vision Verification with Fake & Edited Screenshot Detection.
 */
export async function verifyTaskScreenshotWithExistingAI(
  taskTitle: string,
  taskInstructions: string,
  screenshotUrl: string,
  excludeSubmissionId?: number
): Promise<AiScreenshotVerificationResult> {
  const cleanUrl = (screenshotUrl || "").trim();
  if (!cleanUrl || cleanUrl.length < 20) {
    return {
      verified: false,
      reason: "Screenshot image is missing, corrupted, or unreadable.",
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
      reason: "Invalid or corrupted screenshot image file.",
      confidence: 0,
      decision: "REJECTED",
      isFakeOrEdited: false,
    };
  }

  // 2. Immediate solid/blank image detection
  if (isSolidOrBlankImage(imageData.buffer)) {
    return {
      verified: false,
      reason: "Fake or blank screenshot detected. Solid or empty images cannot be accepted as proof.",
      confidence: 0,
      decision: "REJECTED",
      isFakeOrEdited: true,
    };
  }

  // 3. Block duplicate image hash
  const imageHash = computeImageHash(imageData.buffer);
  const isDuplicate = await checkDuplicateImageHash(imageHash, excludeSubmissionId);
  if (isDuplicate) {
    return {
      verified: false,
      reason: "Duplicate screenshot detected. This proof has already been submitted on TaskNest. Upload a fresh screenshot of your completed task.",
      confidence: 0,
      decision: "REJECTED",
      isFakeOrEdited: false,
      imageHash,
    };
  }

  // 4. Strict Multimodal Vision Check: Detect fake/edited vs real valid screenshots
  const strictPrompt = "You are TaskNest's Fraud Detection & Screenshot Verification AI.\n" +
    "Task Title: \"" + taskTitle + "\"\n" +
    "Task Instructions: \"" + (taskInstructions || taskTitle) + "\"\n\n" +
    "YOUR PRIMARY MISSION: Reject fake, edited, forged, or invalid screenshots, and approve ONLY authentic, unedited, valid screenshots of genuine completion.\n\n" +
    "INSPECTION CRITERIA:\n" +
    "1. DETECT FAKE / EDITED PROOF:\n" +
    "   - Inspect text, font consistency, alignment, and pixel artifacts for digital manipulation (photoshop, text overlays, pasted badges, painted over areas).\n" +
    "   - Check if this is a real screenshot of the application/website or a fake screenshot generator / mockup / meme / generic stock photo.\n" +
    "   - Check if the image shows a photo of another monitor/phone screen rather than a direct device screenshot.\n" +
    "   - If any signs of tampering or fake elements are found, set isFakeOrEdited = true and decision = 'REJECTED'.\n\n" +
    "2. VERIFY TASK COMPLETION:\n" +
    "   - Does the screenshot clearly show the specific account, channel, video, or target of the task?\n" +
    "   - Telegram: Must show channel/group view with joined state or chat feed.\n" +
    "   - YouTube: Must show video title and 'Subscribed' button state or like status.\n" +
    "   - Twitter / X: Must show 'Following' status on the target profile or retweeted post.\n" +
    "   - TikTok / Instagram: Must show 'Following' status or completed engagement.\n" +
    "   - Websites / Surveys: Must show successful completion screen, confirmation page, or user profile.\n\n" +
    "3. APPROVAL THRESHOLD:\n" +
    "   - Approve ONLY if isFakeOrEdited is false AND completion is proven with >= 85 confidence.\n" +
    "   - If doubtful, unclear, blurred, or cropped to hide UI context, REJECT.\n\n" +
    "Return ONLY a JSON object:\n" +
    "{\n" +
    "  \"decision\": \"APPROVED\" | \"REJECTED\",\n" +
    "  \"isFakeOrEdited\": boolean,\n" +
    "  \"confidence\": number,\n" +
    "  \"reason\": \"Detailed explanation of what was verified or why it was rejected\"\n" +
    "}";

  try {
    const imagePart = {
      inlineData: {
        data: imageData.buffer.toString("base64"),
        mimeType: imageData.mimeType.split(";")[0],
      },
    };

    const result = await geminiVisionModel.generateContent([strictPrompt, imagePart]);
    const responseText = result?.response?.text ? result.response.text() : "";
    const jsonMatch = responseText.match(/\{[\s\S]*?\}/);

    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const decision = String(parsed.decision || "").toUpperCase();
      const confidence = Number(parsed.confidence) || 0;
      const isFakeOrEdited = Boolean(parsed.isFakeOrEdited);
      const reason = String(parsed.reason || (decision === "APPROVED" ? "Proof verified by AI" : "Screenshot does not prove task completion."));

      const isApproved = !isFakeOrEdited && decision === "APPROVED" && confidence >= 85;

      return {
        verified: isApproved,
        reason: isApproved
          ? reason
          : (isFakeOrEdited ? "Fake or edited screenshot detected: " + reason : (reason || "Verification rejected (" + confidence + "% confidence). Valid completion proof required.")),
        confidence,
        decision: isApproved ? "APPROVED" : "REJECTED",
        isFakeOrEdited,
        imageHash,
      };
    }
  } catch (err: any) {
    console.error("[Gemini Vision Verify Error]:", err?.message || err);
  }

  // STRICT RULE: If AI call fails or response cannot be verified with >=85 confidence, REJECT.
  return {
    verified: false,
    reason: 'Screenshot could not be verified as authentic completion proof for "' + taskTitle + '". Please provide a clear, unedited screenshot showing your completion.',
    confidence: 0,
    decision: "REJECTED",
    isFakeOrEdited: false,
    imageHash,
  };
}
