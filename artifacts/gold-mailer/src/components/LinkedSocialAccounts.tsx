import React from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  Loader2,
} from "lucide-react";
import {
  FaInstagram,
  FaTiktok,
  FaYoutube,
  FaXTwitter,
  FaFacebookF,
  FaLinkedinIn,
  FaSnapchat,
  FaTelegram,
  FaReddit,
  FaThreads,
  FaTwitch,
  FaDiscord,
  FaWhatsapp,
  FaGlobe,
} from "react-icons/fa6";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";

export interface SocialAccountItem {
  id: number;
  userId?: number;
  platform: string;
  customPlatformName?: string | null;
  username: string;
  profileUrl?: string | null;
  code?: string;
  status: string; // "pending" | "verified" | "pending_verification" | "failed"
  verified: boolean;
  bioSnippet?: string | null;
  manualCheckNeeded?: boolean;
  expiresAt?: string;
  createdAt?: string;
}

interface LinkedSocialAccountsProps {
  accounts: SocialAccountItem[];
  allowUnlink?: boolean;
  onUnlink?: (id: number) => void;
  onVerifyPending?: (account: SocialAccountItem) => void;
  onAccountUpdated?: (account: SocialAccountItem) => void;
  title?: string;
  description?: string;
}

export function getPlatformMeta(platform: string, customName?: string | null) {
  const p = (platform || "").toLowerCase().trim();
  switch (p) {
    case "instagram":
      return {
        name: "Instagram",
        icon: FaInstagram,
        color: "text-pink-400",
        bg: "bg-pink-500/10 border-pink-500/20",
      };
    case "tiktok":
      return {
        name: "TikTok",
        icon: FaTiktok,
        color: "text-cyan-400",
        bg: "bg-cyan-500/10 border-cyan-500/20",
      };
    case "youtube":
      return {
        name: "YouTube",
        icon: FaYoutube,
        color: "text-red-400",
        bg: "bg-red-500/10 border-red-500/20",
      };
    case "twitter":
    case "x":
    case "twitter / x":
      return {
        name: "Twitter / X",
        icon: FaXTwitter,
        color: "text-zinc-200",
        bg: "bg-zinc-700/20 border-zinc-700/30",
      };
    case "facebook":
      return {
        name: "Facebook",
        icon: FaFacebookF,
        color: "text-blue-400",
        bg: "bg-blue-500/10 border-blue-500/20",
      };
    case "linkedin":
      return {
        name: "LinkedIn",
        icon: FaLinkedinIn,
        color: "text-sky-400",
        bg: "bg-sky-500/10 border-sky-500/20",
      };
    case "snapchat":
      return {
        name: "Snapchat",
        icon: FaSnapchat,
        color: "text-yellow-400",
        bg: "bg-yellow-500/10 border-yellow-500/20",
      };
    case "telegram":
      return {
        name: "Telegram",
        icon: FaTelegram,
        color: "text-sky-300",
        bg: "bg-sky-500/10 border-sky-500/20",
      };
    case "reddit":
      return {
        name: "Reddit",
        icon: FaReddit,
        color: "text-orange-400",
        bg: "bg-orange-500/10 border-orange-500/20",
      };
    case "threads":
      return {
        name: "Threads",
        icon: FaThreads,
        color: "text-zinc-100",
        bg: "bg-zinc-800/40 border-zinc-700/40",
      };
    case "twitch":
      return {
        name: "Twitch",
        icon: FaTwitch,
        color: "text-purple-400",
        bg: "bg-purple-500/10 border-purple-500/20",
      };
    case "discord":
      return {
        name: "Discord",
        icon: FaDiscord,
        color: "text-indigo-400",
        bg: "bg-indigo-500/10 border-indigo-500/20",
      };
    case "whatsapp":
      return {
        name: "WhatsApp",
        icon: FaWhatsapp,
        color: "text-[#25D366]",
        bg: "bg-[#25D366]/10 border-[#25D366]/20",
      };
    default:
      return {
        name: customName || "Custom Platform",
        icon: FaGlobe,
        color: "text-emerald-400",
        bg: "bg-emerald-500/10 border-emerald-500/20",
      };
  }
}

export function LinkedSocialAccounts({
  accounts,
  allowUnlink = true,
  onUnlink,
  onVerifyPending,
  onAccountUpdated,
  title = "Linked Accounts",
  description = "Publicly verified and connected social media profiles on TaskNest",
}: LinkedSocialAccountsProps) {
  const { toast } = useToast();
  const [localAccounts, setLocalAccounts] = useState<SocialAccountItem[]>(accounts || []);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [loadingUrl, setLoadingUrl] = useState<string | null>(null);

  useEffect(() => {
    setLocalAccounts(accounts || []);
  }, [accounts]);

  const handleConfirmCode = async (acc: SocialAccountItem) => {
    const cleanUser = acc.username.replace(/^@/, "");
    const targetUrl = acc.profileUrl || (acc.platform === "instagram" ? `https://www.instagram.com/${cleanUser}/` : `https://${acc.platform}.com/${cleanUser}`);
    const loadingText = `Loading public page ${targetUrl}...`;
    setVerifyingId(acc.id);
    setLoadingUrl(loadingText);
    toast({
      title: "Verifying Bio...",
      description: loadingText,
    });

    try {
      const res = await fetch("/api/verify-social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          platform: acc.platform,
          username: cleanUser,
          code: acc.code || "TASKNEST-THL35K",
          verificationId: acc.id,
          customUrl: acc.profileUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.verified) {
        toast({
          title: "Account Verified! ✅",
          description: `Your ${acc.platform} account @${cleanUser} has been verified.`,
        });
        const updatedAcc = {
          ...acc,
          verified: true,
          status: "verified",
          bioSnippet: data.bioSnippet || data.bio,
        };
        setLocalAccounts((prev) =>
          prev.map((a) => (a.id === acc.id ? updatedAcc : a))
        );
        if (onAccountUpdated) {
          onAccountUpdated(updatedAcc);
        }
      } else if (data.manualCheckNeeded) {
        toast({
          title: "Verification Submitted ⏳",
          description: "We will check your profile manually within 2 hours.",
        });
        const updatedAcc = {
          ...acc,
          status: "pending_verification",
          manualCheckNeeded: true,
        };
        setLocalAccounts((prev) =>
          prev.map((a) => (a.id === acc.id ? updatedAcc : a))
        );
        if (onAccountUpdated) {
          onAccountUpdated(updatedAcc);
        }
      } else {
        const bioText = data.bio || data.bioSnippet || "";
        const bioPreview = bioText ? (bioText.length > 80 ? bioText.slice(0, 80) + "..." : bioText) : "Creative Okosisi...";
        const errorMsg = data.message || `We loaded bio: '${bioPreview}' - but didn't find code. Make sure you saved?`;
        toast({
          title: "Code not found",
          description: errorMsg,
          variant: "destructive",
        });
        if (onVerifyPending) {
          onVerifyPending(acc);
        }
      }
    } catch (err) {
      toast({
        title: "Network Error",
        description: "Could not reach server to verify bio.",
        variant: "destructive",
      });
    } finally {
      setVerifyingId(null);
      setLoadingUrl(null);
    }
  };

  if (!accounts || accounts.length === 0) {
    return (
      <div className="rounded-2xl border border-[#262626] bg-[#0e0e0e] p-6 text-center">
        <ShieldCheck className="mx-auto mb-2 text-zinc-500" size={32} />
        <h4 className="font-bold text-sm text-zinc-300">{title}</h4>
        <p className="text-xs text-zinc-500 mt-1">No social accounts linked yet.</p>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-[#262626] bg-[#141414] p-6 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-5 border-b border-[#262626]">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-[#00ff88]" />
            <h3 className="text-lg font-black text-white">{title}</h3>
            <span className="rounded-full bg-[#00ff88]/15 border border-[#00ff88]/30 px-2.5 py-0.5 text-xs font-bold text-[#00ff88]">
              {localAccounts.filter((a) => a.verified || a.status === "verified").length} Verified
            </span>
          </div>
          <p className="text-xs text-[#888888] mt-1">{description}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-5">
        {localAccounts.map((acc) => {
          const meta = getPlatformMeta(acc.platform, acc.customPlatformName);
          const Icon = meta.icon;
          const isVerified = acc.verified || acc.status === "verified";
          const isPending = !isVerified && (acc.status === "pending" || acc.status === "pending_verification");
          const isExpired = acc.expiresAt && new Date() > new Date(acc.expiresAt);

          return (
            <div
              key={acc.id}
              className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[#262626] bg-[#0a0a0a] hover:border-[#383838] transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${meta.bg}`}
                >
                  <Icon size={20} className={meta.color} />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white truncate">
                      {meta.name}
                    </span>
                    {/* Verified badge green, pending yellow */}
                    {isVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                        <CheckCircle2 size={11} /> Verified
                      </span>
                    ) : isPending ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-yellow-500/15 border border-yellow-500/30 px-2 py-0.5 text-[11px] font-bold text-yellow-400">
                        <Clock size={11} /> {acc.manualCheckNeeded ? "In Review" : "Pending"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[11px] font-bold text-red-400">
                        <AlertTriangle size={11} /> Unverified
                      </span>
                    )}
                  </div>

                  {acc.profileUrl ? (
                    <a
                      href={acc.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-zinc-400 hover:text-[#00ff88] flex items-center gap-1 truncate mt-0.5"
                    >
                      @{acc.username.replace(/^@/, "")}
                      <ExternalLink size={10} className="shrink-0" />
                    </a>
                  ) : (
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      @{acc.username.replace(/^@/, "")}
                    </p>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0">
                {isPending && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={verifyingId === acc.id}
                    onClick={() => handleConfirmCode(acc)}
                    className="h-8 text-xs font-bold border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/10 rounded-lg px-2.5 cursor-pointer"
                  >
                    {verifyingId === acc.id ? (
                      <>
                        <Loader2 size={12} className="animate-spin mr-1" />
                        Checking...
                      </>
                    ) : (
                      "Confirm Code"
                    )}
                  </Button>
                )}

                {allowUnlink && onUnlink && (
                  <button
                    onClick={() => onUnlink(acc.id)}
                    title="Unlink Account"
                    className="p-2 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
