/**
 * TaskNest Verification AI Engine
 * Verifies if a user owns a social media account by checking if verification code exists in their bio/description.
 */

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
  reason?: string;
  manualCheckNeeded?: boolean;
  profileUrl?: string;
}

/**
 * Clean username from leading '@', spaces, or full URLs if pasted
 */
export function cleanSocialUsername(platform: string, input: string): string {
  if (!input) return "";
  let clean = input.trim();
  
  // If user pasted a full URL, extract handle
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
 * 1. Build the public profile URL based on platform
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

/**
 * Helper to normalize string for case-insensitive and whitespace/hyphen-agnostic matching
 */
function normalizeForSearch(str: string): string {
  return (str || "").toLowerCase().replace(/[\s\-_]/g, "");
}

/**
 * Extract description / bio text from raw HTML
 */
function extractBioFromHtml(html: string, platform: string): string {
  const snippets: string[] = [];

  // 1. Telegram specific bio
  if (platform === "telegram") {
    const tgBioMatch = html.match(/<div class="tgme_page_description[^>]*>([\s\S]*?)<\/div>/i);
    if (tgBioMatch?.[1]) {
      snippets.push(tgBioMatch[1].replace(/<[^>]+>/g, " ").trim());
    }
  }

  // 2. OpenGraph and Twitter description meta tags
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

  // 3. YouTube about/channel description in JSON or meta
  if (platform === "youtube") {
    const descMatches = html.match(/"description":{"simpleText":"([^"]+)"}/g);
    if (descMatches) {
      for (const m of descMatches) {
        const text = m.replace(/"description":{"simpleText":"|"/g, "");
        if (text) snippets.push(text);
      }
    }
  }

  // 4. TikTok user description in script
  if (platform === "tiktok") {
    const signatureMatch = html.match(/"signature":"([^"]+)"/i);
    if (signatureMatch?.[1]) {
      snippets.push(signatureMatch[1]);
    }
  }

  // 5. Clean up html tags from body as general fallback
  const bodyText = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  snippets.push(bodyText);

  return snippets.join(" \n ");
}

/**
 * TaskNest Verification AI - Core Verification Function
 */
export async function verifySocialBio(input: VerificationInput): Promise<VerificationResult> {
  const { platform, username, code, customUrl } = input;
  const plat = (platform || "").toLowerCase().trim();
  const targetCode = (code || "").trim();
  const url = buildProfileUrl(plat, username, customUrl);

  // Platforms that strictly block unauthenticated scraping or require manual verification
  const requiresManualCheck = ["discord", "whatsapp"];
  if (requiresManualCheck.includes(plat)) {
    return {
      verified: false,
      reason: `${plat.toUpperCase()} requires manual admin review or in-app check`,
      manualCheckNeeded: true,
      profileUrl: url,
    };
  }

  const normalizedTargetCode = normalizeForSearch(targetCode);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000); // 15-second timeout rule

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
      redirect: "follow",
    });

    clearTimeout(timeout);

    // Rule: If Instagram blocks you (needs login) or 401/403/429
    if (plat === "instagram" && (response.status === 401 || response.status === 403 || response.url.includes("accounts/login") || response.url.includes("login"))) {
      return {
        verified: false,
        reason: "Instagram login required / blocked automated access, manual check needed",
        manualCheckNeeded: true,
        profileUrl: url,
      };
    }

    if (response.status === 404) {
      return {
        verified: false,
        reason: `Profile @${username} not found on ${platform}. Please check the username or link.`,
        manualCheckNeeded: false,
        bioSnippet: "",
        profileUrl: url,
      };
    }

    if (!response.ok) {
      return {
        verified: false,
        reason: `Profile private or not accessible (HTTP ${response.status}), need manual check`,
        manualCheckNeeded: true,
        profileUrl: url,
      };
    }

    const html = await response.text();
    const extractedBio = extractBioFromHtml(html, plat);

    // Check if Instagram redirected to login in html
    if (plat === "instagram" && (html.includes("login/?next=") || html.includes("Login • Instagram"))) {
      return {
        verified: false,
        reason: "Instagram login required to view profile, manual check needed",
        manualCheckNeeded: true,
        profileUrl: url,
      };
    }

    // Direct case-insensitive search
    const hasDirectMatch = extractedBio.toLowerCase().includes(targetCode.toLowerCase());
    
    // Normalized search (ignoring spaces / dashes)
    const normalizedBio = normalizeForSearch(extractedBio);
    const hasNormalizedMatch = normalizedBio.includes(normalizedTargetCode);

    if (hasDirectMatch || hasNormalizedMatch) {
      // Find where code was located for snippet
      const index = extractedBio.toLowerCase().indexOf(targetCode.toLowerCase());
      let bioSnippet = "";
      if (index !== -1) {
        const start = Math.max(0, index - 20);
        bioSnippet = extractedBio.slice(start, start + 100).trim();
      } else {
        bioSnippet = extractedBio.slice(0, 100).trim();
      }

      return {
        verified: true,
        foundCode: targetCode,
        bioSnippet: bioSnippet || targetCode,
        profileUrl: url,
      };
    }

    // Code not found in fetched text
    const sampleSnippet = extractedBio.slice(0, 100).trim();
    return {
      verified: false,
      reason: "Code not found in bio",
      bioSnippet: sampleSnippet || "",
      manualCheckNeeded: false,
      profileUrl: url,
    };
  } catch (err: any) {
    const isTimeout = err?.name === "AbortError" || String(err?.message || "").includes("aborted");
    return {
      verified: false,
      reason: isTimeout
        ? "Profile page request timed out after 15 seconds, need manual check"
        : "Profile private or not accessible, need manual check",
      manualCheckNeeded: true,
      profileUrl: url,
    };
  }
}
