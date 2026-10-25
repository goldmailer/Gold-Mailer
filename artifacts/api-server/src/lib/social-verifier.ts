/**
 * TaskNest Auto-Verification AI System
 * Handles:
 * - JOB 1: Verify Social Account Ownership (Bio Code Check)
 * - JOB 2: Verify Social Media Task Completion (Follow, Like, Comment, Subscribe, etc.)
 */

import { geminiModel } from "./gemini";

export interface VerificationInput {
  platform: string;
  username: string;
  code: string;
  customUrl?: string;
}

export interface VerificationResult {
  verified: boolean;
  foundCode?: string;
  bioSnippet?: string;
  bioFound?: string;
  reason?: string;
  manualCheckNeeded?: boolean;
  profileUrl?: string;
}

export interface TaskVerificationInput {
  jobType?: "verify_task";
  platform: string;
  taskOwnerUsername?: string;
  taskRequirement: string;
  earnerUsername: string;
  earnerPlatform?: string;
  proofSubmitted?: string;
  postUrl?: string;
  screenshotUrl?: string;
}

export interface TaskVerificationResult {
  autoApproved: boolean;
  confidence: "high" | "medium" | "low";
  reason: string;
  evidence: string;
  needsManual: boolean;
}

/**
 * Clean username from leading '@', spaces, or full URLs if pasted
 */
export function cleanSocialUsername(platform: string, input: string): string {
  if (!input) return "";
  let clean = input.trim();

  try {
    if (clean.startsWith("http://") || clean.startsWith("https://")) {
      const url = new URL(clean);
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length > 0) {
        let lastPart = parts[0];
        if (platform === "youtube" && parts[0].startsWith("@")) {
          lastPart = parts[0];
        } else if (platform === "linkedin" && parts[0] === "in" && parts[1]) {
          lastPart = parts[1];
        } else if (platform === "reddit" && (parts[0] === "user" || parts[0] === "u") && parts[1]) {
          lastPart = parts[1];
        } else if (platform === "snapchat" && parts[0] === "add" && parts[1]) {
          lastPart = parts[1];
        }
        clean = lastPart;
      }
    }
  } catch {}

  clean = clean.replace(/^@+/, "").trim();
  return clean;
}

/**
 * Build the public profile URL based on platform
 */
export function buildProfileUrl(platform: string, username: string, customUrl?: string): string {
  const plat = (platform || "").toLowerCase().trim();
  const clean = cleanSocialUsername(plat, username);

  if (customUrl && customUrl.startsWith("http")) {
    return customUrl;
  }

  switch (plat) {
    case "instagram":
      return `https://www.instagram.com/${clean}/`;
    case "tiktok":
      return `https://www.tiktok.com/@${clean}`;
    case "youtube":
      return `https://www.youtube.com/@${clean}`;
    case "twitter":
    case "x":
    case "twitter / x":
      return `https://x.com/${clean}`;
    case "facebook":
      return `https://www.facebook.com/${clean}`;
    case "threads":
      return `https://www.threads.net/@${clean}`;
    case "telegram":
      return `https://t.me/${clean}`;
    case "linkedin":
      return `https://www.linkedin.com/in/${clean}`;
    case "snapchat":
      return `https://www.snapchat.com/add/${clean}`;
    case "reddit":
      return `https://www.reddit.com/user/${clean}`;
    case "twitch":
      return `https://www.twitch.tv/${clean}`;
    case "discord":
      return `https://discord.com/users/${clean}`;
    case "whatsapp":
      return clean.startsWith("+") ? `https://wa.me/${clean.replace(/\D/g, "")}` : `https://wa.me/${clean}`;
    default:
      if (customUrl) return customUrl;
      return clean.startsWith("http") ? clean : `https://${clean}`;
  }
}

function normalizeForSearch(str: string): string {
  return (str || "").toLowerCase().replace(/[\s\-_@]/g, "");
}

/**
 * Fetch a public webpage with a strict 20-second timeout.
 * Returns HTML and detection for login walls / blocks.
 */
async function fetchPublicSocialPage(url: string): Promise<{
  ok: boolean;
  status: number;
  html: string;
  isBlockedOrLoginWall: boolean;
  blockReason?: string;
}> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000); // 20s timeout rule

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
      redirect: "follow",
    });

    clearTimeout(timeout);

    const status = response.status;
    const finalUrl = response.url.toLowerCase();

    // Check login walls / redirects
    if (
      status === 401 ||
      status === 403 ||
      status === 429 ||
      finalUrl.includes("/login") ||
      finalUrl.includes("/accounts/login") ||
      finalUrl.includes("checkpoint")
    ) {
      return {
        ok: false,
        status,
        html: "",
        isBlockedOrLoginWall: true,
        blockReason: `Platform requires login or blocked automated access (HTTP ${status})`,
      };
    }

    if (status === 404) {
      return {
        ok: false,
        status,
        html: "",
        isBlockedOrLoginWall: false,
        blockReason: "Profile or target page not found (HTTP 404)",
      };
    }

    const html = await response.text();

    // Secondary login wall detection inside HTML body
    if (
      html.includes("login/?next=") ||
      html.includes("Login • Instagram") ||
      html.includes("Sign in to X") ||
      html.includes("Log in to TikTok")
    ) {
      return {
        ok: false,
        status: 200,
        html,
        isBlockedOrLoginWall: true,
        blockReason: "Platform redirected to login screen",
      };
    }

    return {
      ok: true,
      status,
      html,
      isBlockedOrLoginWall: false,
    };
  } catch (err: any) {
    const isTimeout = err?.name === "AbortError" || String(err?.message || "").includes("aborted");
    return {
      ok: false,
      status: 0,
      html: "",
      isBlockedOrLoginWall: true,
      blockReason: isTimeout ? "Request timed out after 20 seconds" : "Network or firewall blocked request",
    };
  }
}

/**
 * Extract description / bio text from raw HTML
 */
function extractBioFromHtml(html: string, platform: string): string {
  const snippets: string[] = [];

  // Telegram
  if (platform === "telegram") {
    const tgBioMatch = html.match(/<div class="tgme_page_description[^>]*>([\s\S]*?)<\/div>/i);
    if (tgBioMatch?.[1]) {
      snippets.push(tgBioMatch[1].replace(/<[^>]+>/g, " ").trim());
    }
  }

  // Meta tags (og:description, description, twitter:description)
  const ogMatches = [
    /<meta\s+property=["']og:description["']\s+content=["']([^"']*)["']/gi,
    /<meta\s+content=["']([^"']*)["']\s+property=["']og:description["']/gi,
    /<meta\s+name=["']description["']\s+content=["']([^"']*)["']/gi,
    /<meta\s+content=["']([^"']*)["']\s+name=["']description["']/gi,
    /<meta\s+name=["']twitter:description["']\s+content=["']([^"']*)["']/gi,
    /<meta\s+content=["']([^"']*)["']\s+name=["']twitter:description["']/gi,
  ];
  for (const regex of ogMatches) {
    let match;
    while ((match = regex.exec(html)) !== null) {
      if (match[1]) snippets.push(match[1]);
    }
  }

  // YouTube JSON
  if (platform === "youtube") {
    const descMatches = html.match(/"description":{"simpleText":"([^"]+)"}/g);
    if (descMatches) {
      for (const m of descMatches) {
        const text = m.replace(/"description":{"simpleText":"|"/g, "");
        if (text) snippets.push(text);
      }
    }
  }

  // TikTok JSON
  if (platform === "tiktok") {
    const signatureMatch = html.match(/"signature":"([^"]+)"/i);
    if (signatureMatch?.[1]) {
      snippets.push(signatureMatch[1]);
    }
  }

  // Body text fallback (stripped of scripts and styles)
  const bodyText = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  snippets.push(bodyText.slice(0, 5000));
  return snippets.join(" \n ");
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * JOB 1: VERIFY SOCIAL ACCOUNT OWNERSHIP (Bio Code Check)
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function verifySocialOwnership(input: {
  platform: string;
  username: string;
  code: string;
  customUrl?: string;
}): Promise<VerificationResult> {
  const { platform, username, code, customUrl } = input;
  const plat = (platform || "").toLowerCase().trim();
  const targetCode = (code || "").trim();
  const url = buildProfileUrl(plat, username, customUrl);

  // Platforms requiring manual check or private API (Discord, WhatsApp)
  const requiresManualCheck = ["discord", "whatsapp"];
  if (requiresManualCheck.includes(plat)) {
    return {
      verified: false,
      reason: "needs_manual",
      manualCheckNeeded: true,
      profileUrl: url,
    };
  }

  // 1. Build & FETCH the public page
  const fetchResult = await fetchPublicSocialPage(url);

  if (fetchResult.isBlockedOrLoginWall) {
    return {
      verified: false,
      reason: "needs_manual",
      manualCheckNeeded: true,
      profileUrl: url,
    };
  }

  if (fetchResult.status === 404) {
    return {
      verified: false,
      reason: `Profile @${username} not found on ${platform}.`,
      manualCheckNeeded: false,
      bioSnippet: "",
      profileUrl: url,
    };
  }

  const extractedBio = extractBioFromHtml(fetchResult.html, plat);

  // Check code exists in bio (case-insensitive & whitespace/hyphen-agnostic)
  const normalizedTargetCode = normalizeForSearch(targetCode);
  const normalizedBio = normalizeForSearch(extractedBio);
  const hasDirectMatch = extractedBio.toLowerCase().includes(targetCode.toLowerCase());
  const hasNormalizedMatch = normalizedBio.includes(normalizedTargetCode);

  if (hasDirectMatch || hasNormalizedMatch) {
    const idx = extractedBio.toLowerCase().indexOf(targetCode.toLowerCase());
    const start = Math.max(0, idx - 25);
    const snippet = extractedBio.slice(start, start + 120).trim();

    return {
      verified: true,
      foundCode: targetCode,
      bioSnippet: snippet || targetCode,
      bioFound: snippet || targetCode,
      profileUrl: url,
    };
  }

  const sampleSnippet = extractedBio.slice(0, 100).trim();
  return {
    verified: false,
    reason: "Code not found in bio",
    bioSnippet: sampleSnippet || "",
    bioFound: sampleSnippet || "",
    manualCheckNeeded: false,
    profileUrl: url,
  };
}

/**
 * Backward compatibility alias for verifySocialOwnership
 */
export const verifySocialBio = verifySocialOwnership;

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * JOB 2: VERIFY SOCIAL MEDIA TASK COMPLETION (For Tasks & Microjobs)
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function verifySocialTaskCompletion(input: TaskVerificationInput): Promise<TaskVerificationResult> {
  const {
    platform,
    taskOwnerUsername = "",
    taskRequirement = "",
    earnerUsername = "",
    earnerPlatform,
    proofSubmitted = "",
    postUrl,
  } = input;

  const plat = (platform || earnerPlatform || "instagram").toLowerCase().trim();
  const cleanEarner = cleanSocialUsername(plat, earnerUsername);
  const cleanOwner = cleanSocialUsername(plat, taskOwnerUsername);
  const reqLower = (taskRequirement || "").toLowerCase();

  // Rule: YouTube subscriptions cannot be checked via public pages
  if (plat === "youtube" && (reqLower.includes("sub") || reqLower.includes("subscribe"))) {
    return {
      autoApproved: false,
      confidence: "low",
      reason: "YouTube subscription lists are private by default; manual review required.",
      evidence: `https://www.youtube.com/@${cleanEarner}`,
      needsManual: true,
    };
  }

  // Platforms without public APIs or public web viewer
  if (plat === "discord" || plat === "whatsapp") {
    return {
      autoApproved: false,
      confidence: "low",
      reason: `${plat.toUpperCase()} requires manual admin review or in-app check`,
      evidence: `${cleanEarner} submitted proof: "${proofSubmitted}"`,
      needsManual: true,
    };
  }

  // 1. Understand the requirement
  const isFollowRequirement = reqLower.includes("follow") || reqLower.includes("join");
  const isLikeOrCommentRequirement =
    reqLower.includes("like") || reqLower.includes("comment") || reqLower.includes("retweet") || reqLower.includes("repost");

  const earnerProfileUrl = buildProfileUrl(plat, cleanEarner);
  const ownerProfileUrl = cleanOwner ? buildProfileUrl(plat, cleanOwner) : "";

  // 2. FETCH earner public profile
  const earnerPage = await fetchPublicSocialPage(earnerProfileUrl);

  // If platform blocks us (login wall, rate limit, Cloudflare) -> return needsManual = true
  if (earnerPage.isBlockedOrLoginWall) {
    return {
      autoApproved: false,
      confidence: "low",
      reason: `${plat.toUpperCase()} public profile blocked automated check (${earnerPage.blockReason || "login wall"}) — queued for manual verification`,
      evidence: earnerProfileUrl,
      needsManual: true,
    };
  }

  if (earnerPage.status === 404) {
    return {
      autoApproved: false,
      confidence: "low",
      reason: `Earner profile @${cleanEarner} not found on ${plat}`,
      evidence: earnerProfileUrl,
      needsManual: false,
    };
  }

  let ownerPageHtml = "";
  if (ownerProfileUrl) {
    const ownerPage = await fetchPublicSocialPage(ownerProfileUrl);
    if (ownerPage.ok) {
      ownerPageHtml = ownerPage.html;
    }
  }

  let specificPostHtml = "";
  if (postUrl && postUrl.startsWith("http")) {
    const postPage = await fetchPublicSocialPage(postUrl);
    if (postPage.ok) {
      specificPostHtml = postPage.html;
    }
  }

  // 3. For verification:
  // IF requirement is FOLLOW:
  if (isFollowRequirement && cleanOwner) {
    const normEarner = normalizeForSearch(cleanEarner);
    const normOwner = normalizeForSearch(cleanOwner);

    // Check if earner follows owner by checking earner's page text
    const earnerBio = extractBioFromHtml(earnerPage.html, plat);
    const earnerHasOwner = normalizeForSearch(earnerBio).includes(normOwner);

    // Check if owner page shows earner
    const ownerHasEarner = ownerPageHtml ? normalizeForSearch(ownerPageHtml).includes(normEarner) : false;

    if (ownerHasEarner) {
      return {
        autoApproved: true,
        confidence: "high",
        reason: `Found @${cleanEarner} in followers/community of @${cleanOwner}`,
        evidence: `Verified on ${ownerProfileUrl}`,
        needsManual: false,
      };
    }

    if (earnerHasOwner) {
      return {
        autoApproved: true,
        confidence: "high",
        reason: `Found @${cleanOwner} reference on @${cleanEarner}'s verified public activity`,
        evidence: earnerBio.slice(0, 100),
        needsManual: false,
      };
    }

    // Followers list is usually private / hidden behind dynamic login
    return {
      autoApproved: false,
      confidence: "low",
      reason: `Could not verify follow automatically — ${plat} followers list is private/hidden; queued for manual review.`,
      evidence: earnerProfileUrl,
      needsManual: true,
    };
  }

  // IF requirement is LIKE / COMMENT on specific post:
  if (isLikeOrCommentRequirement) {
    const targetHtml = specificPostHtml || ownerPageHtml;
    if (!targetHtml) {
      return {
        autoApproved: false,
        confidence: "low",
        reason: "Could not verify likes/comments - post URL not accessible or likes hidden",
        evidence: postUrl || ownerProfileUrl || earnerProfileUrl,
        needsManual: true,
      };
    }

    const normEarner = normalizeForSearch(cleanEarner);
    const postContent = extractBioFromHtml(targetHtml, plat);

    if (normalizeForSearch(postContent).includes(normEarner)) {
      return {
        autoApproved: true,
        confidence: "high",
        reason: `Found @${cleanEarner} in post comments/interactions`,
        evidence: postContent.slice(0, 120),
        needsManual: false,
      };
    }

    // Try Gemini model to inspect extracted text snippet
    try {
      const prompt = `Analyze this public social post HTML/content snippet:
Task requirement: "${taskRequirement}"
Target username to find: "${cleanEarner}"
Submitted proof text: "${proofSubmitted}"

Snippet:
${postContent.slice(0, 3000)}

Did the user @${cleanEarner} verifiably complete the action?
Return STRICT JSON:
{"autoApproved": boolean, "confidence": "high" | "medium" | "low", "reason": "short explanation", "evidence": "snippet found"}
Be strict: only autoApprove if you REALLY see unambiguous proof of their username. If confidence is low or doubtful, set autoApproved false and confidence "low".`;

      const aiResponse = await geminiModel.generateContent(prompt);
      const text = aiResponse?.response?.text?.() || "";
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const confidence = parsed.confidence === "high" ? "high" : parsed.confidence === "medium" ? "medium" : "low";
        const isApproved = Boolean(parsed.autoApproved) && confidence === "high";

        return {
          autoApproved: isApproved,
          confidence,
          reason: parsed.reason || (isApproved ? `Found @${cleanEarner} on target post` : "Could not verify interactions"),
          evidence: parsed.evidence || postContent.slice(0, 100),
          needsManual: !isApproved,
        };
      }
    } catch {}

    return {
      autoApproved: false,
      confidence: "low",
      reason: "Could not verify likes/comments — post likes hidden or private",
      evidence: postUrl || ownerProfileUrl,
      needsManual: true,
    };
  }

  // General fallback: return needsManual
  return {
    autoApproved: false,
    confidence: "low",
    reason: "Public evidence insufficient for strict auto-approval — queued for manual advertiser review",
    evidence: earnerProfileUrl,
    needsManual: true,
  };
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * UNIFIED TASKNEST AUTO-VERIFICATION AI DISPATCHER
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function runTaskNestSocialAI(input: any): Promise<any> {
  const jobType = String(input?.jobType || "").toLowerCase().trim();

  if (jobType === "verify_ownership") {
    return await verifySocialOwnership({
      platform: input.platform,
      username: input.username,
      code: input.code,
      customUrl: input.customUrl,
    });
  }

  if (jobType === "verify_task") {
    return await verifySocialTaskCompletion({
      platform: input.platform,
      taskOwnerUsername: input.taskOwnerUsername || input.targetUsername,
      taskRequirement: input.taskRequirement || input.requirementText,
      earnerUsername: input.earnerUsername || input.username || input.submittedUsername,
      earnerPlatform: input.earnerPlatform || input.platform,
      proofSubmitted: input.proofSubmitted || input.proofText,
      postUrl: input.postUrl || input.targetLink || input.taskUrl,
      screenshotUrl: input.screenshotUrl,
    });
  }

  // Default fallback
  if (input.code) {
    return await verifySocialOwnership(input);
  }

  return await verifySocialTaskCompletion(input);
}


/**
 * ─────────────────────────────────────────────────────────────────────────────
 * FIX 2: SOCIAL BIO CODE VERIFICATION - AI / SCRAPER PUBLIC PAGE CHECK
 * ─────────────────────────────────────────────────────────────────────────────
 * Fetches public profile page: https://platform.com/username or via API / reader proxy
 * Loads bio / description text from public page
 * Checks if bio contains TaskNest verification code (e.g. TN-123456)
 */
export async function verifyBioCode(
  platform: string,
  username: string,
  code: string
): Promise<{
  verified: boolean;
  foundCode?: string;
  bioSnippet?: string;
  status: string;
  reason?: string;
  profileUrl?: string;
}> {
  const plat = (platform || "").toLowerCase().trim();
  const clean = cleanSocialUsername(plat, username);
  const targetCode = String(code || "").trim();
  const url = buildProfileUrl(plat, clean);

  if (!targetCode) {
    return {
      verified: false,
      status: "Code not found in bio",
      reason: "No verification code specified",
      profileUrl: url,
    };
  }

  let extractedBio = "";

  // Strategy 1: Direct fetch with browser headers
  try {
    const directResult = await fetchPublicSocialPage(url);
    if (directResult.ok && directResult.html) {
      extractedBio = extractBioFromHtml(directResult.html, plat);
    }
  } catch {}

  // Strategy 2: If direct fetch is blocked, login-walled, or returned short text, use Jina reader proxy
  if (!extractedBio || extractedBio.length < 30) {
    try {
      const jinaUrl = `https://r.jina.ai/${url}`;
      const jinaRes = await fetch(jinaUrl, {
        headers: {
          Accept: "text/plain",
          "X-No-Cache": "true",
          "User-Agent": "TaskNest-BioVerifier/2.0",
        },
        signal: AbortSignal.timeout(15000),
      });
      if (jinaRes.ok) {
        const jinaText = await jinaRes.text();
        if (jinaText && jinaText.length > 20) {
          extractedBio = (extractedBio + " " + jinaText).trim();
        }
      }
    } catch {}
  }

  // Normalize comparisons
  const normTarget = normalizeForSearch(targetCode);
  const normBio = normalizeForSearch(extractedBio);
  const directMatch = extractedBio.toLowerCase().includes(targetCode.toLowerCase());
  const normalizedMatch = normBio.includes(normTarget);

  if (directMatch || normalizedMatch) {
    const idx = extractedBio.toLowerCase().indexOf(targetCode.toLowerCase());
    const start = Math.max(0, idx - 30);
    const snippet = extractedBio.slice(start, idx + targetCode.length + 60).trim();
    return {
      verified: true,
      foundCode: targetCode,
      bioSnippet: snippet || targetCode,
      status: "Verified",
      profileUrl: url,
    };
  }

  // Strategy 3: Optional AI inspection if text was retrieved
  if (extractedBio.length > 40) {
    try {
      const prompt = `Analyze this public ${plat} profile page text:
TaskNest Code to find: "${targetCode}"
Public Page Text:
${extractedBio.slice(0, 3000)}

Does the profile description, bio, or status contain "${targetCode}" (or a normalized version like ${normTarget})?
Return STRICT JSON: {"found": boolean, "snippet": "exact snippet where code was found or surrounding bio", "reason": "short explanation"}`;
      const aiRes = await geminiModel.generateContent(prompt);
      const text = aiRes?.response?.text?.() || "";
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.found) {
          return {
            verified: true,
            foundCode: targetCode,
            bioSnippet: parsed.snippet || targetCode,
            status: "Verified",
            profileUrl: url,
          };
        }
      }
    } catch {}
  }

  const sampleSnippet = extractedBio.slice(0, 100).trim();
  return {
    verified: false,
    reason: "Code not found in bio",
    status: "Code not found in bio",
    bioSnippet: sampleSnippet || "",
    profileUrl: url,
  };
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * FIX 4: AI AUTO-APPROVAL FOR SOCIAL TASKS AND MICRO-JOBS
 * ─────────────────────────────────────────────────────────────────────────────
 * For Tasks type = Social (Follow, Like, Comment, Subscribe) and Micro-Jobs type = Social:
 * When earner submits proof (username + screenshot), AI verifies job done:
 * 1. Checks public following list / post interactions if accessible
 * 2. If private/API unavailable, uses screenshot + username proof and AI vision check
 * 3. If verified true -> auto Approve submission, add reward to earner wallet
 * 4. If verified false -> Keep as Pending for manual review by advertiser
 */
export async function aiVerifySocialJob(task: any, submission: any): Promise<{
  verified: boolean;
  autoApproved: boolean;
  reason: string;
  confidence: "high" | "medium" | "low";
  needsManual: boolean;
  evidence?: string;
}> {
  const reqText = String(task.requirement_text || task.description || task.title || "").toLowerCase();
  const platform = String(task.social_platform || task.platform || task.task_type || "social").toLowerCase();
  const targetUser = cleanSocialUsername(platform, String(task.target_username || ""));
  const targetLink = String(task.target_link || task.task_url || "");
  const earnerUser = cleanSocialUsername(platform, String(submission.submitted_username || submission.submittedUsername || ""));
  const proofText = String(submission.proof_text || submission.proofText || "");

  // Collect submitted screenshot URLs
  const screenshots: string[] = [];
  if (Array.isArray(submission.proofs)) {
    for (const p of submission.proofs) {
      if (p?.image_url) screenshots.push(p.image_url);
    }
  }
  if (submission.screenshot_url && !screenshots.includes(submission.screenshot_url)) {
    screenshots.push(submission.screenshot_url);
  }
  if (submission.screenshotUrl && !screenshots.includes(submission.screenshotUrl)) {
    screenshots.push(submission.screenshotUrl);
  }

  // 1. Try public page / follower check if public accounts are specified
  let publicVerified = false;
  let publicReason = "";
  if (targetUser || targetLink) {
    try {
      const publicResult = await verifySocialTaskCompletion({
        platform,
        taskOwnerUsername: targetUser,
        taskRequirement: reqText,
        earnerUsername: earnerUser,
        postUrl: targetLink,
        proofSubmitted: proofText,
        screenshotUrl: screenshots[0],
      });
      if (publicResult.autoApproved) {
        publicVerified = true;
        publicReason = publicResult.reason;
      }
    } catch {}
  }

  if (publicVerified) {
    return {
      verified: true,
      autoApproved: true,
      reason: publicReason || "Action confirmed on public profile/post",
      confidence: "high",
      needsManual: false,
    };
  }

  // 2. If private or cannot check via API, use screenshot + username proof and AI vision check!
  if (screenshots.length > 0) {
    try {
      const prompt = `You are TaskNest AI Social Task Auto-Approval Engine.
Task Requirement: "${task.title} - ${task.description || ""} - ${task.requirement_text || ""}"
Target Account/Post: "${targetUser || targetLink || "N/A"}"
Social Platform: "${platform}"
Earner Username: "@${earnerUser}"
Earner Notes: "${proofText}"
Number of Proof Screenshots Uploaded: ${screenshots.length}

Analyze the provided proof screenshot to verify if the social action (e.g. Following account, Liking post, Subscribing to channel, Commenting) was successfully completed.
Check for UI indicators: "Following" status button, active heart/like button, visible comment by the earner, or subscribed bell/button.

Return STRICT JSON ONLY:
{
  "verified": boolean,
  "confidence": "high" | "medium" | "low",
  "reason": "Short summary of verification result"
}

Rule:
- If screenshot shows clear evidence of action completed for the target account/post, set verified=true, confidence="high".
- If the screenshot is ambiguous, blank, or requires advertiser judgment, set verified=false, confidence="low" so it stays pending for manual review.`;

      let aiResponse: any;
      const firstImage = screenshots[0];
      if (firstImage.startsWith("data:image/")) {
        const matches = firstImage.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
        if (matches) {
          const mimeType = `image/${matches[1] === "jpg" ? "jpeg" : matches[1]}`;
          const base64Data = matches[2];
          aiResponse = await geminiModel.generateContent([
            prompt,
            { inlineData: { mimeType, data: base64Data } },
          ]);
        } else {
          aiResponse = await geminiModel.generateContent(prompt + `\nProof image submitted.`);
        }
      } else {
        aiResponse = await geminiModel.generateContent(prompt + `\nScreenshot URL: ${firstImage}`);
      }

      const text = aiResponse?.response?.text?.() || "";
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.verified && parsed.confidence !== "low") {
          return {
            verified: true,
            autoApproved: true,
            reason: parsed.reason || "AI Vision verified social job completion",
            confidence: parsed.confidence === "high" ? "high" : "medium",
            needsManual: false,
          };
        } else {
          return {
            verified: false,
            autoApproved: false,
            reason: parsed.reason || "AI verification inconclusive — queued for manual review",
            confidence: "low",
            needsManual: true,
          };
        }
      }
    } catch (err: any) {
      console.warn("[aiVerifySocialJob Vision Notice]:", err?.message);
    }
  }

  // Keep as Pending for manual review by advertiser
  return {
    verified: false,
    autoApproved: false,
    reason: "Public evidence insufficient — queued for advertiser manual review",
    confidence: "low",
    needsManual: true,
  };
}
