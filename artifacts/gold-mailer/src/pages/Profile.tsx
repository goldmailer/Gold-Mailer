import React, { useState, useEffect } from "react";
import { Link } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  User,
  Share2,
  CheckCircle2,
  ArrowLeft,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Plus,
  Loader2,
  Clock,
  KeyRound,
  Trash2,
} from "lucide-react";
import {
  FaInstagram,
  FaFacebookF,
  FaTiktok,
  FaYoutube,
  FaXTwitter,
  FaTelegram,
  FaWhatsapp,
  FaLinkedinIn,
  FaSnapchat,
  FaReddit,
  FaThreads,
  FaTwitch,
  FaDiscord,
  FaGlobe,
} from "react-icons/fa6";
import {
  SocialVerificationModal,
} from "@/components/SocialVerificationModal";
import {
  LinkedSocialAccounts,
  SocialAccountItem,
} from "@/components/LinkedSocialAccounts";

interface PlatformDef {
  key: string;
  label: string;
  icon: any;
  iconColor: string;
  iconBg: string;
  placeholder: string;
  helper: string;
  placementNote: string;
}

export const ALL_SOCIAL_PLATFORMS: PlatformDef[] = [
  {
    key: "instagram",
    label: "Instagram",
    icon: FaInstagram,
    iconColor: "text-pink-400",
    iconBg: "bg-pink-500/10 border-pink-500/20",
    placeholder: "@username",
    helper: "Put code in your bio to verify account ownership.",
    placementNote: "Bio",
  },
  {
    key: "tiktok",
    label: "TikTok",
    icon: FaTiktok,
    iconColor: "text-cyan-400",
    iconBg: "bg-cyan-500/10 border-cyan-500/20",
    placeholder: "@username",
    helper: "Put code in your bio to verify account ownership.",
    placementNote: "Bio",
  },
  {
    key: "youtube",
    label: "YouTube",
    icon: FaYoutube,
    iconColor: "text-red-400",
    iconBg: "bg-red-500/10 border-red-500/20",
    placeholder: "youtube.com/@channel or @channel",
    helper: "Put code in Channel description / About section.",
    placementNote: "Channel description / About",
  },
  {
    key: "twitter",
    label: "Twitter / X",
    icon: FaXTwitter,
    iconColor: "text-zinc-200",
    iconBg: "bg-zinc-700/20 border-zinc-700/30",
    placeholder: "@username",
    helper: "Put code in your Twitter / X bio.",
    placementNote: "Bio",
  },
  {
    key: "facebook",
    label: "Facebook",
    icon: FaFacebookF,
    iconColor: "text-blue-400",
    iconBg: "bg-blue-500/10 border-blue-500/20",
    placeholder: "https://facebook.com/username or @username",
    helper: "Put code in your bio or intro section.",
    placementNote: "Bio/Intro",
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    icon: FaLinkedinIn,
    iconColor: "text-sky-400",
    iconBg: "bg-sky-500/10 border-sky-500/20",
    placeholder: "linkedin.com/in/username or username",
    helper: "Put code in your About or Headline temporarily.",
    placementNote: "About or Headline temporarily",
  },
  {
    key: "snapchat",
    label: "Snapchat",
    icon: FaSnapchat,
    iconColor: "text-yellow-400",
    iconBg: "bg-yellow-500/10 border-yellow-500/20",
    placeholder: "@username",
    helper: "Put code in your Snapchat bio.",
    placementNote: "Bio",
  },
  {
    key: "telegram",
    label: "Telegram",
    icon: FaTelegram,
    iconColor: "text-sky-300",
    iconBg: "bg-sky-500/10 border-sky-500/20",
    placeholder: "@username or link",
    helper: "Put code in your public Telegram bio.",
    placementNote: "Bio",
  },
  {
    key: "reddit",
    label: "Reddit",
    icon: FaReddit,
    iconColor: "text-orange-400",
    iconBg: "bg-orange-500/10 border-orange-500/20",
    placeholder: "u/username or username",
    helper: "Put code in your Reddit About / Bio.",
    placementNote: "About / Bio",
  },
  {
    key: "threads",
    label: "Threads",
    icon: FaThreads,
    iconColor: "text-zinc-100",
    iconBg: "bg-zinc-800/40 border-zinc-700/40",
    placeholder: "@username",
    helper: "Put code in your Threads bio.",
    placementNote: "Bio",
  },
  {
    key: "twitch",
    label: "Twitch",
    icon: FaTwitch,
    iconColor: "text-purple-400",
    iconBg: "bg-purple-500/10 border-purple-500/20",
    placeholder: "twitch.tv/username or username",
    helper: "Put code in your Twitch channel bio.",
    placementNote: "Bio",
  },
  {
    key: "discord",
    label: "Discord",
    icon: FaDiscord,
    iconColor: "text-indigo-400",
    iconBg: "bg-indigo-500/10 border-indigo-500/20",
    placeholder: "username or username#0000",
    helper: "Put code in your Discord About Me bio.",
    placementNote: "About Me",
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    icon: FaWhatsapp,
    iconColor: "text-[#25D366]",
    iconBg: "bg-[#25D366]/10 border-[#25D366]/20",
    placeholder: "+234... or international number",
    helper: "Put code in your WhatsApp About / Bio status.",
    placementNote: "About / Bio",
  },
];

export default function Profile() {
  const { user, login } = useAuth();
  const { toast } = useToast();

  // User input states for each platform
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [generatingKey, setGeneratingKey] = useState<string | null>(null);

  // Custom platform state
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customPlatformName, setCustomPlatformName] = useState("");
  const [customUsername, setCustomUsername] = useState("");
  const [customUrl, setCustomUrl] = useState("");

  // Linked accounts from database
  const [linkedAccounts, setLinkedAccounts] = useState<SocialAccountItem[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);

  // Active verification popup state
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    platform: string;
    platformName: string;
    username: string;
    code: string;
    profileUrl?: string;
    placementNote?: string;
    verificationId?: number;
  }>({
    isOpen: false,
    platform: "",
    platformName: "",
    username: "",
    code: "",
  });

  // Fetch user's social verifications from backend
  const fetchVerifications = async () => {
    try {
      const res = await fetch("/api/user/social-verifications", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data.verifications) {
          setLinkedAccounts(data.verifications);
          // Pre-fill inputs with existing handles
          const newInputs: Record<string, string> = {};
          data.verifications.forEach((v: any) => {
            newInputs[v.platform] = v.username;
          });
          setInputs((prev) => ({ ...newInputs, ...prev }));
        }
      }
    } catch {
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    fetchVerifications();
  }, [user]);

  const handleInputChange = (platform: string, val: string) => {
    setInputs((prev) => ({ ...prev, [platform]: val }));
  };

  // Generate code for ANY platform
  const handleGenerateCode = async (
    platformKey: string,
    platformName: string,
    placementNote: string,
    overrideUsername?: string,
    customData?: { name?: string; url?: string }
  ) => {
    const username = (overrideUsername ?? inputs[platformKey] ?? "").trim();
    if (!username) {
      toast({
        title: "Username required",
        description: `Please enter your ${platformName} username or handle first.`,
        variant: "destructive",
      });
      return;
    }

    setGeneratingKey(platformKey);
    try {
      const res = await fetch("/api/user/social-verifications/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          platform: platformKey,
          username,
          customPlatformName: customData?.name,
          customUrl: customData?.url,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate verification code");
      }

      // If already verified
      if (data.alreadyVerified) {
        toast({
          title: "Already Verified ✅",
          description: `This ${platformName} account @${username} is already verified on your profile.`,
        });
        fetchVerifications();
        return;
      }

      // Open dynamic instruction popup
      setModalState({
        isOpen: true,
        platform: platformKey,
        platformName: customData?.name || platformName,
        username,
        code: data.code,
        profileUrl: data.verification?.profileUrl,
        placementNote: placementNote,
        verificationId: data.verification?.id,
      });

      fetchVerifications();
    } catch (err: any) {
      toast({
        title: "Could not generate code",
        description: err.message || "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setGeneratingKey(null);
    }
  };

  // Unlink account
  const handleUnlink = async (id: number) => {
    if (!confirm("Are you sure you want to unlink this social media account?")) return;
    try {
      const res = await fetch(`/api/user/social-verifications/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        toast({ title: "Account Unlinked", description: "Social account has been unlinked." });
        setLinkedAccounts((prev) => prev.filter((a) => a.id !== id));
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ title: "Error", description: data.error || "Failed to unlink", variant: "destructive" });
      }
    } catch {
      toast({ title: "Network error", description: "Could not unlink account", variant: "destructive" });
    }
  };

  // Re-open confirmation modal for pending item
  const handleVerifyPending = (item: SocialAccountItem) => {
    const platDef = ALL_SOCIAL_PLATFORMS.find((p) => p.key === item.platform);
    setModalState({
      isOpen: true,
      platform: item.platform,
      platformName: item.customPlatformName || platDef?.label || item.platform,
      username: item.username,
      code: item.code || "TASKNEST-VERIFY",
      profileUrl: item.profileUrl || undefined,
      placementNote: platDef?.placementNote || "Bio/Description",
      verificationId: item.id,
    });
  };

  const verifiedCount = linkedAccounts.filter((a) => a.verified).length;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white selection:bg-[#00ff88] selection:text-black">
      <Sidebar />
      <main className="px-4 pb-20 pt-20 sm:ml-16 sm:px-8">
        <div className="mx-auto max-w-5xl space-y-8">
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 text-sm text-[#888888] hover:text-white transition-colors"
            >
              <ArrowLeft size={16} /> Back to dashboard
            </Link>
            <Link
              href="/settings"
              className="inline-flex items-center gap-2 text-sm text-[#00ff88] font-bold hover:underline"
            >
              Profile Settings <ExternalLink size={14} />
            </Link>
          </div>

          {/* Profile Overview Card */}
          <div className="rounded-3xl border border-[#262626] bg-[#141414] p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] text-2xl font-black">
                  {user?.firstName?.[0] || user?.email?.[0] || "T"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-black">
                      {user?.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : "My Social Profile"}
                    </h1>
                    {user?.isVerified && (
                      <span className="flex items-center gap-1 rounded-full bg-[#00ff88]/15 border border-[#00ff88]/30 px-2.5 py-0.5 text-xs font-bold text-[#00ff88]">
                        <CheckCircle2 size={12} /> Verified
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[#888888] mt-1">{user?.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="rounded-2xl border border-[#262626] bg-[#0a0a0a] px-5 py-3 text-center">
                  <p className="text-xs text-[#888888] font-medium">Verified Accounts</p>
                  <p className="text-2xl font-black text-[#00ff88]">{verifiedCount}</p>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 3: DISPLAY VERIFIED SOCIALS */}
          <LinkedSocialAccounts
            accounts={linkedAccounts}
            allowUnlink={true}
            onUnlink={handleUnlink}
            onVerifyPending={handleVerifyPending}
            title="Linked Accounts"
            description="Verified and connected social accounts with live badges and clickable profile links"
          />

          {/* SECTION 1: LINK SOCIAL MEDIA (ALL PLATFORMS) */}
          <section className="rounded-3xl border border-[#262626] bg-[#141414] p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#262626]">
              <div>
                <div className="flex items-center gap-2">
                  <Share2 className="text-[#00ff88]" size={22} />
                  <h2 className="text-xl font-black tracking-tight">Link Social Media</h2>
                </div>
                <p className="text-sm text-[#888888] mt-1">
                  Connect your accounts across all supported platforms. Generate a unique code, paste it into your bio, and verify ownership instantly.
                </p>
              </div>

              <Button
                onClick={() => setShowCustomModal(true)}
                variant="outline"
                className="border-[#00ff88]/40 bg-[#00ff88]/10 text-[#00ff88] hover:bg-[#00ff88]/20 font-bold h-10 px-4 shrink-0 rounded-xl gap-2 cursor-pointer"
              >
                <Plus size={16} /> Add Custom Platform
              </Button>
            </div>

            {/* List of ALL Platforms */}
            <div className="mt-8 space-y-4">
              {ALL_SOCIAL_PLATFORMS.map((plat) => {
                const Icon = plat.icon;
                const currentInput = inputs[plat.key] || "";
                const isGenerating = generatingKey === plat.key;
                const existingLinked = linkedAccounts.find((a) => a.platform === plat.key);
                const isVerified = existingLinked?.verified;

                return (
                  <div
                    key={plat.key}
                    className="rounded-2xl border border-[#262626] bg-[#0a0a0a] p-5 transition hover:border-[#383838]"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      {/* Platform Icon & Label */}
                      <div className="flex items-center gap-3.5 min-w-[200px]">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${plat.iconBg}`}
                        >
                          <Icon size={20} className={plat.iconColor} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm text-white">{plat.label}</h4>
                            {isVerified && (
                              <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                <CheckCircle2 size={10} /> Verified
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#777777] mt-0.5">{plat.helper}</p>
                        </div>
                      </div>

                      {/* Input Field & Button */}
                      <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <Input
                          value={currentInput}
                          onChange={(e) => handleInputChange(plat.key, e.target.value)}
                          placeholder={plat.placeholder}
                          className="bg-[#141414] border-[#262626] text-white placeholder:text-[#555555] rounded-xl h-11 text-sm font-medium focus-visible:ring-[#00ff88]"
                        />

                        <Button
                          onClick={() =>
                            handleGenerateCode(plat.key, plat.label, plat.placementNote)
                          }
                          disabled={isGenerating || !currentInput.trim()}
                          className="bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold h-11 px-5 rounded-xl shrink-0 cursor-pointer shadow-md shadow-[#00ff88]/15"
                        >
                          {isGenerating ? (
                            <>
                              <Loader2 size={15} className="mr-1.5 animate-spin" />
                              Generating...
                            </>
                          ) : isVerified ? (
                            <>
                              <CheckCircle2 size={15} className="mr-1.5" />
                              Re-verify Code
                            </>
                          ) : (
                            <>
                              <KeyRound size={15} className="mr-1.5" />
                              Generate Verification Code
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Add Custom Platform Modal */}
          {showCustomModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
              <div className="w-full max-w-md rounded-3xl border border-[#262626] bg-[#121212] p-6 text-white shadow-2xl">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
                    <FaGlobe size={20} />
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-white">Add Custom Platform</h3>
                    <p className="text-xs text-zinc-400">Link any other website or social network</p>
                  </div>
                </div>

                <div className="space-y-4 my-5">
                  <div>
                    <label className="text-xs font-semibold mb-1 block text-zinc-300">
                      Platform Name *
                    </label>
                    <Input
                      placeholder="e.g. Medium, GitHub, Pinterest, OnlyFans"
                      value={customPlatformName}
                      onChange={(e) => setCustomPlatformName(e.target.value)}
                      className="bg-[#181818] border-[#262626] text-white rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold mb-1 block text-zinc-300">
                      Username / Handle *
                    </label>
                    <Input
                      placeholder="@yourhandle or profile name"
                      value={customUsername}
                      onChange={(e) => setCustomUsername(e.target.value)}
                      className="bg-[#181818] border-[#262626] text-white rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold mb-1 block text-zinc-300">
                      Profile URL (optional)
                    </label>
                    <Input
                      placeholder="https://example.com/@yourprofile"
                      value={customUrl}
                      onChange={(e) => setCustomUrl(e.target.value)}
                      className="bg-[#181818] border-[#262626] text-white rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <Button
                    variant="outline"
                    onClick={() => setShowCustomModal(false)}
                    className="flex-1 border-[#262626] bg-[#181818] text-zinc-300 hover:text-white rounded-xl"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      if (!customPlatformName.trim() || !customUsername.trim()) {
                        toast({
                          title: "Required fields",
                          description: "Please enter both platform name and username.",
                          variant: "destructive",
                        });
                        return;
                      }
                      setShowCustomModal(false);
                      handleGenerateCode(
                        "custom",
                        customPlatformName.trim(),
                        "Bio/Description",
                        customUsername.trim(),
                        { name: customPlatformName.trim(), url: customUrl.trim() }
                      );
                    }}
                    className="flex-1 bg-[#00ff88] text-black font-extrabold hover:bg-[#00dd77] rounded-xl"
                  >
                    Generate Code
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: Dynamic Instructions & Verification Popup */}
          <SocialVerificationModal
            isOpen={modalState.isOpen}
            onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
            platform={modalState.platform}
            platformName={modalState.platformName}
            username={modalState.username}
            code={modalState.code}
            profileUrl={modalState.profileUrl}
            placementNote={modalState.placementNote}
            verificationId={modalState.verificationId}
            onVerified={() => {
              fetchVerifications();
            }}
          />
        </div>
      </main>
    </div>
  );
}
