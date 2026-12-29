export function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

export async function pgFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers: {
      ...getAuthHeaders(),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatDiamonds(val: number): string {
  return Math.max(0, Math.round(Number(val) || 0)).toLocaleString();
}

export function formatCurrency(amount: number, currency = "USD"): string {
  const num = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency || "USD"} ${num.toFixed(2)}`;
  }
}

export function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
  } catch {}
  return null;
}

export const FREELANCE_CATEGORIES = [
  "Web Development",
  "Mobile Apps",
  "Graphic Design",
  "UI/UX Design",
  "Writing & Translation",
  "Video Editing",
  "Digital Marketing",
  "Social Media Management",
  "SEO & Content",
  "Virtual Assistant",
  "Data Entry",
  "Audio & Voiceover",
  "Other",
];

export const SOCIAL_PLATFORMS = [
  "Instagram",
  "TikTok",
  "YouTube",
  "X / Twitter",
  "Facebook",
  "Telegram",
  "WhatsApp",
  "LinkedIn",
  "Threads",
  "Snapchat",
  "Reddit",
  "Discord",
];

export const SOCIAL_ACTION_TYPES = [
  "Follow",
  "Like",
  "Comment",
  "Share",
  "Subscribe",
  "Repost",
  "Save Post",
  "Join Group / Channel",
];

export const COMMON_CURRENCIES = [
  { code: "USD", label: "USD ($)" },
  { code: "EUR", label: "EUR (€)" },
  { code: "GBP", label: "GBP (£)" },
  { code: "NGN", label: "NGN (₦)" },
  { code: "GHS", label: "GHS (₵)" },
  { code: "KES", label: "KES (KSh)" },
  { code: "ZAR", label: "ZAR (R)" },
  { code: "CAD", label: "CAD (C$)" },
  { code: "AUD", label: "AUD (A$)" },
  { code: "INR", label: "INR (₹)" },
  { code: "AED", label: "AED" },
  { code: "EGP", label: "EGP" },
  { code: "XOF", label: "XOF (CFA)" },
];
