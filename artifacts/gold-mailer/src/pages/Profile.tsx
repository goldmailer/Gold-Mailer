import React, { useState, useEffect } from "react";
import { Link, useRoute } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { ReportBlockMenu } from "@/components/ReportBlockMenu";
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
  UserCheck,
  UserPlus,
  Edit3,
  AlertCircle,
  Briefcase,
  ListTodo,
  ShieldAlert,
  Camera,
  Calendar,
  Globe,
  MapPin,
  MessageSquare,
  Star,
  X,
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
    iconColor: "text-foreground",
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
    iconColor: "text-foreground",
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

interface ProfileUser {
  id: number;
  name: string;
  username: string;
  bio: string;
  avatarUrl: string | null;
  bannerUrl?: string | null;
  websiteUrl?: string | null;
  country: string;
  accountType?: string;
  isVerified: boolean;
  hasFreelancerProfile?: boolean;
  freelancerSlug?: string | null;
  freelancerTitle?: string | null;
  followersCount: number;
  followingCount: number;
  connectionsCount?: number;
  connectionStatus?: "none" | "pending_sent" | "pending_received" | "connected";
  connectionRequestId?: number | null;
  completedCount?: number;
  rating?: number;
  reviewsCount?: number;
  isFollowing: boolean;
  isBlocked: boolean;
  isOwner: boolean;
  createdAt?: string;
}

export default function Profile() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { toast } = useToast();

  // Route matches for /profile/:userId or /u/:username
  const [, matchParam] = useRoute("/profile/:param*");
  const [, matchU] = useRoute("/u/:username");

  const requestedParam = matchU?.username || matchParam?.param || "";

  const [profileUser, setProfileUser] = useState<ProfileUser | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [userUnavailable, setUserUnavailable] = useState(false);

  // Social tabs
  const [activeTab, setActiveTab] = useState<"tasks" | "microjobs" | "socials">("tasks");

  // User posts (Tasks vs Microjobs)
  const [userTasks, setUserTasks] = useState<any[]>([]);
  const [userMicrojobs, setUserMicrojobs] = useState<any[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  // Connection state
  const [connLoading, setConnLoading] = useState(false);

  // Edit Profile Modal state
  const [showBioModal, setShowBioModal] = useState(false);
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [newBio, setNewBio] = useState("");
  const [editCountry, setEditCountry] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [editAvatar, setEditAvatar] = useState<string>("");
  const [editBanner, setEditBanner] = useState<string>("");
  const [savingBio, setSavingBio] = useState(false);

  // User input states for social account linking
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

  // Fetch target profile info
  const fetchProfile = async () => {
    setLoadingProfile(true);
    setUserUnavailable(false);
    try {
      const target = requestedParam || (user ? String(user.id) : "");
      if (!target) {
        if (!authLoading) setUserUnavailable(true);
        return;
      }

      const res = await fetch(`/api/user/${encodeURIComponent(target)}/social-profile`, {
        credentials: "include",
      });

      if (res.status === 404 || res.status === 403) {
        setUserUnavailable(true);
        setProfileUser(null);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        if (data.unavailable) {
          setUserUnavailable(true);
        }
        setProfileUser(null);
        return;
      }

      setProfileUser(data);
      setEditName(data.name || "");
      setEditUsername(data.username || "");
      setNewBio(data.bio || "");
      setEditCountry(data.country || "");
      setEditWebsite(data.websiteUrl || "");
      setEditAvatar(data.avatarUrl || "");
      setEditBanner(data.bannerUrl || "");

      // Fetch posts and the viewed user's social verifications (own vs public)
      fetchUserPosts(data.id);
      fetchVerifications(data.id, Boolean(data.isOwner));
    } catch {
      setUserUnavailable(true);
    } finally {
      setLoadingProfile(false);
    }
  };

  const fetchUserPosts = async (targetUserId: number) => {
    setLoadingPosts(true);
    try {
      const [tasksRes, microjobsRes] = await Promise.all([
        fetch(`/api/marketplace/tasks?creatorId=${targetUserId}&item_type=task`, { credentials: "include" }),
        fetch(`/api/marketplace/tasks?creatorId=${targetUserId}&item_type=microjob`, { credentials: "include" }),
      ]);

      if (tasksRes.ok) {
        const tasksData = await tasksRes.json();
        setUserTasks(Array.isArray(tasksData) ? tasksData : []);
      }
      if (microjobsRes.ok) {
        const microData = await microjobsRes.json();
        setUserMicrojobs(Array.isArray(microData) ? microData : []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingPosts(false);
    }
  };

  // Fetch the viewed user's social verifications (own full list vs public verified list)
  const fetchVerifications = async (targetUserId?: number, isOwnerView?: boolean) => {
    const resolvedOwner = isOwnerView ?? Boolean(profileUser?.isOwner);
    const resolvedUserId = targetUserId ?? profileUser?.id;
    setLoadingAccounts(true);
    try {
      if (resolvedOwner || (!resolvedUserId && !requestedParam)) {
        const res = await fetch("/api/user/social-verifications", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          if (data.verifications) {
            setLinkedAccounts(data.verifications);
            const newInputs: Record<string, string> = {};
            data.verifications.forEach((v: any) => {
              newInputs[v.platform] = v.username;
            });
            setInputs((prev) => ({ ...newInputs, ...prev }));
          }
        }
      } else if (resolvedUserId) {
        const res = await fetch(`/api/user/social-verifications/public/${resolvedUserId}`, { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          setLinkedAccounts(Array.isArray(data.accounts) ? data.accounts : []);
        } else {
          setLinkedAccounts([]);
        }
      }
    } catch {
      if (!resolvedOwner) setLinkedAccounts([]);
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    if (!requestedParam && authLoading) return;
    setLinkedAccounts([]);
    fetchProfile();
  }, [requestedParam, user?.id, authLoading]);

  const handleImageFileSelect = (file: File | undefined, target: "avatar" | "banner") => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Please choose an image file", variant: "destructive" });
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      toast({ title: "Image must be under 2.5MB", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      if (target === "avatar") setEditAvatar(dataUrl);
      else setEditBanner(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  // Connections actions
  const handleConnectionAction = async (action: "add" | "accept" | "decline" | "remove") => {
    if (!profileUser || connLoading) return;
    setConnLoading(true);
    try {
      let res: Response;
      if (action === "add") {
        res = await fetch("/api/connections/request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ targetUserId: profileUser.id }),
        });
      } else if (action === "accept" && profileUser.connectionRequestId) {
        res = await fetch(`/api/connections/${profileUser.connectionRequestId}/accept`, {
          method: "POST",
          credentials: "include",
        });
      } else if (action === "decline" && profileUser.connectionRequestId) {
        res = await fetch(`/api/connections/${profileUser.connectionRequestId}/decline`, {
          method: "POST",
          credentials: "include",
        });
      } else {
        res = await fetch(`/api/connections/${profileUser.id}`, {
          method: "DELETE",
          credentials: "include",
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: "Action failed", description: data.error || "Could not update connection", variant: "destructive" });
        return;
      }
      const nextStatus = data.status || "none";
      const prevConnected = profileUser.connectionStatus === "connected";
      const nowConnected = nextStatus === "connected";
      setProfileUser((prev) =>
        prev
          ? {
              ...prev,
              connectionStatus: nextStatus,
              connectionRequestId: data.requestId ?? prev.connectionRequestId,
              connectionsCount: Math.max(
                0,
                Number(prev.connectionsCount || 0) + (nowConnected && !prevConnected ? 1 : !nowConnected && prevConnected ? -1 : 0)
              ),
            }
          : null
      );
      toast({
        title:
          nextStatus === "connected"
            ? "Connected"
            : nextStatus === "pending_sent"
              ? "Connection request sent"
              : action === "decline"
                ? "Request declined"
                : "Connection removed",
      });
    } catch {
      toast({ title: "Network error", description: "Please try again", variant: "destructive" });
    } finally {
      setConnLoading(false);
    }
  };

  // Save full profile edits
  const handleSaveProfile = async () => {
    setSavingBio(true);
    try {
      const res = await fetch("/api/user/update-social-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: editName,
          username: editUsername,
          bio: newBio,
          country: editCountry,
          websiteUrl: editWebsite,
          avatarUrl: editAvatar,
          bannerUrl: editBanner,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: "Could not save profile", description: data.error, variant: "destructive" });
        return;
      }
      const p = data.profile || {};
      setProfileUser((prev) =>
        prev
          ? {
              ...prev,
              name: p.name ?? editName,
              username: p.username || editUsername || prev.username,
              bio: p.bio ?? newBio,
              country: p.country ?? editCountry,
              websiteUrl: p.websiteUrl ?? editWebsite,
              avatarUrl: p.avatarUrl !== undefined ? p.avatarUrl : editAvatar || prev.avatarUrl,
              bannerUrl: p.bannerUrl !== undefined ? p.bannerUrl : editBanner || prev.bannerUrl,
            }
          : null
      );
      refreshUser();
      toast({ title: "Profile updated" });
      setShowBioModal(false);
    } catch {
      toast({ title: "Error", description: "Failed to save profile", variant: "destructive" });
    } finally {
      setSavingBio(false);
    }
  };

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

      if (data.alreadyVerified) {
        toast({
          title: "Already Verified ✅",
          description: `This ${platformName} account @${username} is already verified on your profile.`,
        });
        fetchVerifications();
        return;
      }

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

  const handleVerifyPending = (item: SocialAccountItem) => {
    const platDef = ALL_SOCIAL_PLATFORMS.find((p) => p.key === item.platform);
    setModalState({
      isOpen: true,
      platform: item.platform,
      platformName: item.customPlatformName || platDef?.label || item.platform,
      username: item.username,
      code: item.code || "PAYGIGS-VERIFY",
      profileUrl: item.profileUrl || undefined,
      placementNote: platDef?.placementNote || "Bio/Description",
      verificationId: item.id,
    });
  };

  const handleAccountUpdated = (updated: SocialAccountItem) => {
    setLinkedAccounts((prev) =>
      prev.map((a) =>
        a.id === updated.id || (a.platform === updated.platform && a.username.toLowerCase() === updated.username.toLowerCase())
          ? { ...a, ...updated }
          : a
      )
    );
    fetchVerifications();
  };

  const verifiedCount = linkedAccounts.filter((a) => a.verified).length;

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      <Sidebar />
      <main className="px-4 pb-32 pt-24 sm:px-8">
        <div className="mx-auto max-w-5xl space-y-8">
          {/* Top Bar Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/tasks"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft size={16} /> Back to tasks feed
            </Link>
            {profileUser?.isOwner ? (
              <div className="flex items-center gap-3">
                <Link
                  href="/confirm-username"
                  className="inline-flex items-center gap-1.5 text-xs text-primary font-bold hover:underline whitespace-nowrap"
                >
                  <Sparkles size={12} /> Edit Handle
                </Link>
                <Link
                  href="/settings"
                  className="inline-flex items-center gap-1 text-sm text-primary font-bold hover:underline"
                >
                  Settings <ExternalLink size={13} />
                </Link>
              </div>
            ) : null}
          </div>

          {/* USER NOT AVAILABLE (BLOCKED OR DELETED) */}
          {userUnavailable ? (
            <div className="rounded-3xl border border-border bg-card p-12 text-center max-w-lg mx-auto space-y-4">
              <div className="w-16 h-16 rounded-full bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center mx-auto text-muted-foreground">
                <ShieldAlert size={28} />
              </div>
              <h2 className="text-2xl font-black text-foreground">User not available</h2>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                This account may have been removed, or you do not have permission to view this profile.
              </p>
              <div className="pt-2">
                <Link href="/tasks">
                  <Button className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold px-6 rounded-xl">
                    Back to Feed
                  </Button>
                </Link>
              </div>
            </div>
          ) : loadingProfile ? (
            <div className="rounded-3xl border border-border bg-card p-12 text-center flex flex-col items-center justify-center gap-3">
              <Loader2 className="animate-spin text-primary" size={28} />
              <p className="text-sm text-muted-foreground">Loading social profile...</p>
            </div>
          ) : profileUser ? (
            <>
              {/* TikTok-Style PayGigs Profile Header Card */}
              <div className="rounded-2xl border border-border bg-card overflow-hidden">
                {/* Cover Banner */}
                <div className="relative h-28 sm:h-40 w-full bg-gradient-to-r from-sky-500 via-primary to-cyan-500">
                  {profileUser.bannerUrl && (
                    <img
                      src={profileUser.bannerUrl}
                      alt="Profile banner"
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    {profileUser.isOwner ? (
                      <button
                        type="button"
                        onClick={() => setShowBioModal(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-black/50 hover:bg-black/65 text-white px-2.5 py-1.5 text-[11px] font-bold backdrop-blur-sm cursor-pointer"
                      >
                        <Camera size={13} /> {profileUser.bannerUrl ? "Change banner" : "Add banner"}
                      </button>
                    ) : (
                      <ReportBlockMenu
                        reportedUserId={profileUser.id}
                        reportedUserName={profileUser.name}
                        onBlocked={() => {
                          setUserUnavailable(true);
                          toast({ title: `You blocked @${profileUser.username}` });
                        }}
                      />
                    )}
                  </div>
                </div>

                <div className="px-4 sm:px-6 pb-4">
                  {/* Avatar on left, Stats Row on right (TikTok layout) */}
                  <div className="flex items-end justify-between gap-3 -mt-10 sm:-mt-12 mb-3">
                    <div className="relative shrink-0">
                      {profileUser.avatarUrl ? (
                        <img
                          src={profileUser.avatarUrl}
                          alt={profileUser.name}
                          className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-card bg-card shadow-md"
                        />
                      ) : (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-sky-500 to-cyan-600 border-4 border-card flex items-center justify-center text-white text-3xl font-black shadow-md">
                          {profileUser.name?.[0]?.toUpperCase() || "U"}
                        </div>
                      )}
                      {profileUser.isVerified && (
                        <div className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-primary text-primary-foreground border-2 border-card flex items-center justify-center text-[11px] font-black shadow">
                          ✓
                        </div>
                      )}
                    </div>

                    <div className="flex-1 flex items-center justify-around sm:justify-start sm:gap-8 pt-12 sm:pt-14 min-w-0">
                      <Link
                        href={profileUser.isOwner ? "/followers" : `/profile/${profileUser.id}/followers`}
                        className="text-center hover:opacity-80 min-w-0"
                      >
                        <div className="text-base sm:text-lg font-black tabular-nums text-foreground leading-tight">
                          {profileUser.connectionsCount ?? 0}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-medium text-muted-foreground truncate">
                          Connections
                        </div>
                      </Link>
                      <div className="text-center min-w-0">
                        <div className="text-base sm:text-lg font-black tabular-nums text-foreground leading-tight">
                          {profileUser.completedCount ?? 0}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-medium text-muted-foreground truncate">
                          Completed
                        </div>
                      </div>
                      <div className="text-center min-w-0">
                        <div className="text-base sm:text-lg font-black tabular-nums text-foreground leading-tight flex items-center justify-center gap-0.5">
                          {(profileUser.rating || 0) > 0 ? (
                            <>
                              {profileUser.rating}
                              <Star size={13} className="text-amber-500 fill-amber-500" />
                            </>
                          ) : (
                            "New"
                          )}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-medium text-muted-foreground truncate">
                          {(profileUser.rating || 0) > 0 ? `${profileUser.reviewsCount || 0} Reviews` : "Rating"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Name, Username, Bio, Country, Links, Joined */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-lg sm:text-xl font-black text-foreground leading-tight">{profileUser.name}</h1>
                      <span className="text-xs sm:text-sm font-semibold text-muted-foreground">@{profileUser.username}</span>
                      {profileUser.isVerified && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                          <CheckCircle2 size={11} /> Verified
                        </span>
                      )}
                    </div>

                    {profileUser.bio ? (
                      <p className="text-xs sm:text-sm text-foreground max-w-xl leading-relaxed whitespace-pre-line">
                        {profileUser.bio}
                      </p>
                    ) : profileUser.isOwner ? (
                      <p className="text-xs text-muted-foreground">Add a bio to tell others what you do on PayGigs.</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground pt-0.5">
                      {profileUser.country && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} /> {profileUser.country}
                        </span>
                      )}
                      {profileUser.createdAt && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} /> Joined {new Date(profileUser.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
                        </span>
                      )}
                      {profileUser.websiteUrl && (
                        <a
                          href={profileUser.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary font-semibold hover:underline truncate max-w-[220px]"
                        >
                          <Globe size={12} /> {profileUser.websiteUrl.replace(/^https?:\/\//i, "")}
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 mt-3.5">
                    {profileUser.isOwner ? (
                      <Button
                        onClick={() => setShowBioModal(true)}
                        variant="outline"
                        className="h-9 px-4 rounded-xl border-border bg-muted text-foreground font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 size={14} /> Edit Profile
                      </Button>
                    ) : (
                      <>
                        {profileUser.connectionStatus === "pending_received" ? (
                          <>
                            <Button
                              onClick={() => handleConnectionAction("accept")}
                              disabled={connLoading}
                              className="h-9 px-4 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <UserCheck size={14} /> Accept Request
                            </Button>
                            <Button
                              onClick={() => handleConnectionAction("decline")}
                              disabled={connLoading}
                              variant="outline"
                              className="h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                            >
                              Decline
                            </Button>
                          </>
                        ) : profileUser.connectionStatus === "connected" ? (
                          <Button
                            onClick={() => handleConnectionAction("remove")}
                            disabled={connLoading}
                            variant="outline"
                            className="h-9 px-4 rounded-xl border-primary/40 bg-primary/10 text-primary font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <UserCheck size={14} /> Connected
                          </Button>
                        ) : profileUser.connectionStatus === "pending_sent" ? (
                          <Button
                            onClick={() => handleConnectionAction("remove")}
                            disabled={connLoading}
                            variant="outline"
                            className="h-9 px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Clock size={14} /> Pending
                          </Button>
                        ) : (
                          <Button
                            onClick={() => handleConnectionAction("add")}
                            disabled={connLoading}
                            className="h-9 px-4 rounded-xl bg-primary hover:bg-sky-600 text-primary-foreground font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            {connLoading ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                            Add Connection
                          </Button>
                        )}

                        {(user?.accountType === "hirer" || profileUser.hasFreelancerProfile) && (
                          <Link href="/messages">
                            <Button
                              variant="outline"
                              className="h-9 px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <MessageSquare size={14} /> Message
                            </Button>
                          </Link>
                        )}
                      </>
                    )}
                    {profileUser.hasFreelancerProfile && profileUser.freelancerSlug && (
                      <Link href={`/freelancers/${profileUser.freelancerSlug}`}>
                        <Button variant="outline" className="h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                          <Briefcase size={14} /> Freelancer Page
                        </Button>
                      </Link>
                    )}
                  </div>

                  {/* Tab Navigation */}
                  <div className="flex items-center gap-1.5 mt-4 border-t border-border pt-3 overflow-x-auto no-scrollbar">
                    <button
                      onClick={() => setActiveTab("tasks")}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        activeTab === "tasks"
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      <ListTodo size={14} /> Tasks ({userTasks.length})
                    </button>
                    <button
                      onClick={() => setActiveTab("microjobs")}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        activeTab === "microjobs"
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      <Briefcase size={14} /> Jobs ({userMicrojobs.length})
                    </button>
                    <button
                      onClick={() => setActiveTab("socials")}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        activeTab === "socials"
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      <Share2 size={14} /> Socials ({verifiedCount})
                    </button>
                  </div>
                </div>
              </div>

              {/* TAB CONTENT: TASKS */}
              {activeTab === "tasks" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-foreground flex items-center gap-2">
                      <ListTodo size={16} className="text-primary" /> Tasks by {profileUser.name}
                    </h3>
                    {profileUser.isOwner && (user?.accountType === "advertiser" || user?.isAdmin) && (
                      <Link href="/post-task">
                        <Button size="sm" className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold rounded-xl">
                          <Plus size={14} className="mr-1" /> Post Task
                        </Button>
                      </Link>
                    )}
                  </div>

                  {loadingPosts ? (
                    <div className="py-12 text-center text-muted-foreground">
                      <Loader2 className="animate-spin mx-auto text-primary mb-2" size={20} />
                      Loading tasks...
                    </div>
                  ) : userTasks.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground space-y-2">
                      <ListTodo size={32} className="mx-auto text-zinc-600" />
                      <p className="font-semibold text-muted-foreground">No active tasks posted yet</p>
                      <p className="text-xs text-muted-foreground">Tasks created by this user will appear here.</p>
                    </div>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {userTasks.map((t) => (
                        <div key={t.id} className="rounded-xl border border-border bg-card p-3 space-y-2 hover:border-primary/40 transition-colors">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 truncate max-w-[120px]">
                              {t.taskType || "Task"}
                            </span>
                            <span className="text-sm font-black text-primary">
                              ${Number(t.payPerTask || t.pay_per_task || 0).toFixed(2)}
                            </span>
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-foreground line-clamp-1">{t.title}</h4>
                          <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">{t.description}</p>
                          <div className="flex items-center justify-between pt-2 border-t border-border text-[11px] text-muted-foreground">
                            <span>{t.workersCompleted || 0} / {t.workersNeeded || 0} spots</span>
                            <Link href={`/tasks`}>
                              <span className="text-primary font-bold hover:underline cursor-pointer">View →</span>
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: MICROJOBS */}
              {activeTab === "microjobs" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-black text-foreground flex items-center gap-2">
                      <Briefcase size={18} className="text-cyan-400" /> Microjobs by {profileUser.name}
                    </h3>
                    {profileUser.isOwner && (user?.accountType === "advertiser" || user?.isAdmin) && (
                      <Link href="/post-microjob">
                        <Button size="sm" className="bg-cyan-400 text-black font-extrabold rounded-xl">
                          <Plus size={14} className="mr-1" /> Post Microjob
                        </Button>
                      </Link>
                    )}
                  </div>

                  {loadingPosts ? (
                    <div className="py-12 text-center text-muted-foreground">
                      <Loader2 className="animate-spin mx-auto text-cyan-400 mb-2" size={20} />
                      Loading microjobs...
                    </div>
                  ) : userMicrojobs.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-card p-10 text-center text-muted-foreground space-y-2">
                      <Briefcase size={32} className="mx-auto text-zinc-600" />
                      <p className="font-semibold text-muted-foreground">No active microjobs posted yet</p>
                      <p className="text-xs text-muted-foreground">Microjobs created by this user will appear here.</p>
                    </div>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {userMicrojobs.map((t) => (
                        <div key={t.id} className="rounded-xl border border-border bg-card p-3 space-y-2 hover:border-cyan-400/40 transition-colors">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 truncate max-w-[120px]">
                              {t.taskType || "Microjob"}
                            </span>
                            <span className="text-sm font-black text-cyan-400">
                              ${Number(t.payPerTask || t.pay_per_task || 0).toFixed(2)}
                            </span>
                          </div>
                          <h4 className="font-bold text-xs sm:text-sm text-foreground line-clamp-1">{t.title}</h4>
                          <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">{t.description}</p>
                          <div className="flex items-center justify-between pt-2 border-t border-border text-[11px] text-muted-foreground">
                            <span>{t.workersCompleted || 0} / {t.workersNeeded || 0} spots</span>
                            <Link href={`/microjobs`}>
                              <span className="text-cyan-400 font-bold hover:underline cursor-pointer">View →</span>
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: LINKED ACCOUNTS */}
              {activeTab === "socials" && (
                <div className="space-y-8">
                  {/* DISPLAY VERIFIED SOCIALS */}
                  <LinkedSocialAccounts
                    accounts={linkedAccounts}
                    allowUnlink={profileUser.isOwner}
                    onUnlink={handleUnlink}
                    onVerifyPending={handleVerifyPending}
                    onAccountUpdated={handleAccountUpdated}
                    title="Verified Social Accounts"
                    description="Verified social accounts with live badges and clickable profile links"
                  />

                  {/* OWNER ONLY: LINK SOCIAL MEDIA (ALL PLATFORMS) */}
                  {profileUser.isOwner && (
                    <section className="rounded-3xl border border-border bg-card p-6 sm:p-8">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
                        <div>
                          <div className="flex items-center gap-2">
                            <Share2 className="text-primary" size={22} />
                            <h2 className="text-xl font-black tracking-tight">Link Social Media</h2>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            Connect your accounts across all supported platforms. Generate a unique code, paste it into your bio, and verify ownership instantly.
                          </p>
                        </div>

                        <Button
                          onClick={() => setShowCustomModal(true)}
                          variant="outline"
                          className="border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 font-bold h-10 px-4 shrink-0 rounded-xl gap-2 cursor-pointer"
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
                              className="rounded-2xl border border-border bg-background p-5 transition hover:border-[#383838]"
                            >
                              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 min-w-[200px]">
                                  <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${plat.iconBg}`}
                                  >
                                    <Icon size={20} className={plat.iconColor} />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <h4 className="font-bold text-sm text-foreground">{plat.label}</h4>
                                      {isVerified && (
                                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                          <CheckCircle2 size={10} /> Verified
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-[#777777] mt-0.5">{plat.helper}</p>
                                  </div>
                                </div>

                                <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                  <Input
                                    value={currentInput}
                                    onChange={(e) => handleInputChange(plat.key, e.target.value)}
                                    placeholder={plat.placeholder}
                                    className="bg-card border-border text-foreground placeholder:text-muted-foreground rounded-xl h-11 text-sm font-medium focus-visible:ring-primary"
                                  />

                                  <Button
                                    onClick={() =>
                                      handleGenerateCode(plat.key, plat.label, plat.placementNote)
                                    }
                                    disabled={isGenerating || !currentInput.trim()}
                                    className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold h-11 px-5 rounded-xl shrink-0 cursor-pointer shadow-md shadow-primary/15"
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
                  )}
                </div>
              )}
            </>
          ) : null}

          {/* EDIT PROFILE MODAL */}
          {showBioModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
              <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
                      <Edit3 size={16} />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-foreground">Edit Profile</h3>
                      <p className="text-[11px] text-muted-foreground">Update your photo, banner, and profile details</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBioModal(false)}
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Banner preview & upload */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold block">Cover banner</label>
                  <div className="relative h-24 rounded-xl overflow-hidden bg-gradient-to-r from-sky-500 via-primary to-cyan-500 border border-border">
                    {editBanner && <img src={editBanner} alt="Banner preview" className="w-full h-full object-cover" />}
                    <label className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/45 text-white text-xs font-bold cursor-pointer gap-1.5">
                      <Camera size={14} /> Upload banner
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageFileSelect(e.target.files?.[0], "banner")}
                      />
                    </label>
                  </div>
                </div>

                {/* Avatar preview & upload */}
                <div className="flex items-center gap-3">
                  <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-border bg-muted shrink-0">
                    {editAvatar ? (
                      <img src={editAvatar} alt="Avatar preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-black text-xl text-primary">
                        {(editName || "U")[0]?.toUpperCase()}
                      </div>
                    )}
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-bold hover:bg-muted cursor-pointer">
                    <Camera size={13} /> Change photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageFileSelect(e.target.files?.[0], "avatar")}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold block mb-1">Display name</label>
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="rounded-xl h-9 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-bold block mb-1">Username</label>
                    <Input value={editUsername} onChange={(e) => setEditUsername(e.target.value)} placeholder="your_handle" className="rounded-xl h-9 text-sm" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">Bio</label>
                  <textarea
                    rows={3}
                    maxLength={280}
                    value={newBio}
                    onChange={(e) => setNewBio(e.target.value)}
                    placeholder="Write a short bio about what you do..."
                    className="w-full rounded-xl bg-background border border-border p-3 text-sm text-foreground focus:outline-none focus:border-primary"
                  />
                  <div className="text-right text-[10px] text-muted-foreground mt-0.5">{newBio.length}/280</div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold block mb-1">Country code</label>
                    <Input value={editCountry} onChange={(e) => setEditCountry(e.target.value.toUpperCase().slice(0, 4))} placeholder="NG, US, GB..." className="rounded-xl h-9 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-bold block mb-1">Website / link</label>
                    <Input value={editWebsite} onChange={(e) => setEditWebsite(e.target.value)} placeholder="https://example.com" className="rounded-xl h-9 text-sm" />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <Button
                    variant="outline"
                    onClick={() => setShowBioModal(false)}
                    className="flex-1 border-border bg-muted text-foreground rounded-xl"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveProfile}
                    disabled={savingBio}
                    className="flex-1 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold rounded-xl"
                  >
                    {savingBio ? "Saving..." : "Save Profile"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Add Custom Platform Modal */}
          {showCustomModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
              <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
                    <FaGlobe size={20} />
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-foreground">Add Custom Platform</h3>
                    <p className="text-xs text-muted-foreground">Link any other website or social network</p>
                  </div>
                </div>

                <div className="space-y-4 my-5">
                  <div>
                    <label className="text-xs font-semibold mb-1 block text-foreground">
                      Platform Name *
                    </label>
                    <Input
                      placeholder="e.g. Medium, GitHub, Pinterest, OnlyFans"
                      value={customPlatformName}
                      onChange={(e) => setCustomPlatformName(e.target.value)}
                      className="bg-muted border-border text-foreground rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold mb-1 block text-foreground">
                      Username / Handle *
                    </label>
                    <Input
                      placeholder="@yourhandle or profile name"
                      value={customUsername}
                      onChange={(e) => setCustomUsername(e.target.value)}
                      className="bg-muted border-border text-foreground rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold mb-1 block text-foreground">
                      Profile URL (optional)
                    </label>
                    <Input
                      placeholder="https://example.com/@yourprofile"
                      value={customUrl}
                      onChange={(e) => setCustomUrl(e.target.value)}
                      className="bg-muted border-border text-foreground rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <Button
                    variant="outline"
                    onClick={() => setShowCustomModal(false)}
                    className="flex-1 border-border bg-muted text-foreground hover:text-foreground rounded-xl"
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
                    className="flex-1 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 rounded-xl"
                  >
                    Generate Code
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Verification Popup */}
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
