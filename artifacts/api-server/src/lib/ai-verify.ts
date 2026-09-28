import crypto from "crypto";
import { geminiVisionModel } from "./gemini";
import { pool } from "@workspace/db";

export interface AiScreenshotVerificationResult {
  verified: boolean;
  reason: string;
  confidence: number;
  decision: "APPROVED" | "REJECTED";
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
 * STRICT Gemini 3.8 Flash Vision Task Verification
 * Prompt: "You are TaskNest STRICT verifier. Task: '{taskTitle}' Instructions: '{taskInstructions}'. Does this screenshot prove completion? Check app/URL matches, clear proof, not blurred/random/fake. If not 100% relevant, REJECT. Return ONLY JSON: {"decision":"APPROVED or REJECTED","reason":"...","confidence":0-100}. Approve only if >=85."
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
    };
  }

  // 2. Block duplicate image hash
  const imageHash = computeImageHash(imageData.buffer);
  const isDuplicate = await checkDuplicateImageHash(imageHash, excludeSubmissionId);
  if (isDuplicate) {
    return {
      verified: false,
      reason: "Duplicate screenshot detected. This proof has already been submitted on TaskNest. Upload a fresh screenshot of your completed task.",
      confidence: 0,
      decision: "REJECTED",
      imageHash,
    };
  }

  // 3. Send screenshot + taskTitle + taskInstructions to gemini-3.8-flash Vision
  const strictPrompt = `You are TaskNest STRICT verifier. Task: '${taskTitle}' Instructions: '${taskInstructions || taskTitle}'. Does this screenshot prove completion? Check app/URL matches, clear proof, not blurred/random/fake. If not 100% relevant, REJECT. Return ONLY JSON: {"decision":"APPROVED or REJECTED","reason":"...","confidence":0-100}. Approve only if >=85.`;

  try {
    const imagePart = {
      inlineData: {
        data: imageData.buffer.toString("base64"),
        mimeType: imageData.mimeType.split(";")[0],
      },
    };

    const result = await geminiVisionModel.generateContent([strictPrompt, imagePart]);
    const responseText = result.response.text();

    const jsonMatch = responseText.match(/\{[\s\S]*?\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const decision = String(parsed.decision || "").toUpperCase();
      const confidence = Number(parsed.confidence) || 0;
      const reason = String(parsed.reason || (decision === "APPROVED" ? "Proof verified by AI" : "Screenshot does not prove task completion."));

      const isApproved = decision === "APPROVED" && confidence >= 85;

      return {
        verified: isApproved,
        reason: isApproved
          ? reason
          : (reason || `Verification rejected (Confidence: ${confidence}%). Please upload valid proof showing completion.`),
        confidence,
        decision: isApproved ? "APPROVED" : "REJECTED",
        imageHash,
      };
    }
  } catch (err: any) {
    console.error("[Gemini Vision Verify Error]:", err?.message || err);
  }

  // STRICT RULE: If AI call fails or response cannot be verified with >=85 confidence, REJECT.
  // NEVER fall back to approving fake screenshots!
  return {
    verified: false,
    reason: `Screenshot could not be verified as authentic completion proof for "${taskTitle}". Please provide a clear, unedited screenshot showing your completion.`,
    confidence: 0,
    decision: "REJECTED",
    imageHash,
  };
}
