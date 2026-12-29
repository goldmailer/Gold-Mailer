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
  country: string;
  isVerified: boolean;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  isBlocked: boolean;
  isOwner: boolean;
  createdAt?: string;
}

export default function Profile() {
  const { user } = useAuth();
  const { toast } = useToast();

  // Route matches for /profile/:userId or /u/:username
  const [, matchParam] = useRoute("/profile/:param*");
  const [, matchU] = useRoute("/u/:username");

  const requestedParam = matchU?.username || matchParam?.param || "";

  const [profileUser, setProfileUser] = useState<ProfileUser | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [userUnavailable, setUserUnavailable] = useState(false);

  // Social tabs: "tasks" | "microjobs" | "socials"
  const [activeTab, setActiveTab] = useState<"tasks" | "microjobs" | "socials">("tasks");

  // User posts (Tasks vs Microjobs)
  const [userTasks, setUserTasks] = useState<any[]>([]);
  const [userMicrojobs, setUserMicrojobs] = useState<any[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  // Follow / Unfollow state
  const [followLoading, setFollowLoading] = useState(false);

  // Bio Edit Modal state
  const [showBioModal, setShowBioModal] = useState(false);
  const [newBio, setNewBio] = useState("");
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
      if (!target) return;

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
      setNewBio(data.bio || "");

      // If user profile is loaded, fetch their tasks & microjobs
      fetchUserPosts(data.id);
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

  // Fetch user's social verifications from backend
  const fetchVerifications = async () => {
    try {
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
    } catch {
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchVerifications();
  }, [requestedParam, user?.id]);

  // Follow / Unfollow
  const handleFollowToggle = async () => {
    if (!profileUser || followLoading) return;
    setFollowLoading(true);
    const isNowFollowing = !profileUser.isFollowing;
    const endpoint = isNowFollowing ? "/api/user/follow" : "/api/user/unfollow";

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ targetUserId: profileUser.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Action failed", description: data.error || "Could not update follow status", variant: "destructive" });
        return;
      }
      setProfileUser((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: isNowFollowing,
              followersCount: Math.max(0, prev.followersCount + (isNowFollowing ? 1 : -1)),
            }
          : null
      );
      toast({
        title: isNowFollowing ? `Following @${profileUser.username}` : `Unfollowed @${profileUser.username}`,
      });
    } catch {
      toast({ title: "Network error", description: "Failed to follow user", variant: "destructive" });
    } finally {
      setFollowLoading(false);
    }
  };

  // Save updated bio
  const handleSaveBio = async () => {
    setSavingBio(true);
    try {
      const res = await fetch("/api/user/update-social-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ bio: newBio }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to update bio", description: data.error, variant: "destructive" });
        return;
      }
      toast({ title: "Bio Updated ✅", description: "Your profile bio has been updated." });
      setProfileUser((prev) => (prev ? { ...prev, bio: data.user.bio } : null));
      setShowBioModal(false);
    } catch {
      toast({ title: "Error", description: "Failed to save bio", variant: "destructive" });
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
                  className="inline-flex items-center gap-1.5 text-xs text-amber-400 font-bold hover:underline whitespace-nowrap"
                >
                  <Sparkles size={12} /> Sync Gold-Mailer Handle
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
              {/* Profile Header Card */}
              <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 relative">
                {/* 3-dots Instagram Style Menu (Block / Report User) */}
                <div className="absolute top-6 right-6 flex items-center gap-2">
                  {!profileUser.isOwner && (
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

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                  {/* Avatar & Main Info */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                    <div className="relative">
                      {profileUser.avatarUrl ? (
                        <img
                          src={profileUser.avatarUrl}
                          alt={profileUser.name}
                          className="w-20 h-20 rounded-2xl object-cover border-2 border-primary/40"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-sky-400/20 to-[#00aa55]/20 border border-primary/40 flex items-center justify-center text-primary text-3xl font-black">
                          {profileUser.name?.[0]?.toUpperCase() || "U"}
                        </div>
                      )}
                      {profileUser.isVerified && (
                        <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-primary hover:bg-sky-600 text-primary-foreground flex items-center justify-center text-xs font-black shadow-md">
                          ✓
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h1 className="text-2xl font-black text-foreground">{profileUser.name}</h1>
                        <span className="text-sm font-semibold text-muted-foreground">@{profileUser.username}</span>
                        {profileUser.isVerified && (
                          <span className="flex items-center gap-1 rounded-full bg-primary/15 border border-primary/30 px-2 py-0.5 text-[11px] font-bold text-primary">
                            <CheckCircle2 size={11} /> Verified
                          </span>
                        )}
                      </div>

                      {/* Bio */}
                      <p className="text-sm text-foreground max-w-xl leading-relaxed whitespace-pre-line">
                        {profileUser.bio || "No bio yet."}
                      </p>

                      {/* Follow stats */}
                      <div className="flex items-center gap-6 pt-2 text-sm">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-foreground">{profileUser.followersCount}</span>
                          <span className="text-muted-foreground text-xs font-medium">Followers</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-foreground">{profileUser.followingCount}</span>
                          <span className="text-muted-foreground text-xs font-medium">Following</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-primary">{userTasks.length + userMicrojobs.length}</span>
                          <span className="text-muted-foreground text-xs font-medium">Total Posts</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons: Follow/Unfollow OR Edit Bio */}
                  <div className="flex items-center gap-3 self-stretch sm:self-auto sm:mt-1 pt-3 sm:pt-0 border-t sm:border-t-0 border-border">
                    {!profileUser.isOwner ? (
                      <Button
                        onClick={handleFollowToggle}
                        disabled={followLoading}
                        className={`h-10 px-6 rounded-xl font-bold cursor-pointer transition-all flex items-center gap-2 ${
                          profileUser.isFollowing
                            ? "bg-zinc-800 hover:bg-zinc-700 text-foreground border border-zinc-700"
                            : "bg-primary hover:bg-sky-600 text-primary-foreground shadow-md shadow-primary/20"
                        }`}
                      >
                        {followLoading ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : profileUser.isFollowing ? (
                          <>
                            <UserCheck size={16} /> Following
                          </>
                        ) : (
                          <>
                            <UserPlus size={16} /> Follow
                          </>
                        )}
                      </Button>
                    ) : (
                      <Button
                        onClick={() => setShowBioModal(true)}
                        variant="outline"
                        className="h-10 px-4 rounded-xl border-border bg-muted text-foreground hover:text-foreground hover:border-primary/40 font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <Edit3 size={15} /> Edit Bio
                      </Button>
                    )}
                  </div>
                </div>

                {/* Tab Navigation: Tasks | Microjobs | Linked Accounts */}
                <div className="flex items-center gap-2 mt-8 border-t border-border pt-4 overflow-x-auto no-scrollbar">
                  <button
                    onClick={() => setActiveTab("tasks")}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      activeTab === "tasks"
                        ? "bg-primary/15 border border-primary/40 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent"
                    }`}
                  >
                    <ListTodo size={16} /> Tasks ({userTasks.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("microjobs")}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      activeTab === "microjobs"
                        ? "bg-primary/15 border border-primary/40 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent"
                    }`}
                  >
                    <Briefcase size={16} /> Microjobs ({userMicrojobs.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("socials")}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      activeTab === "socials"
                        ? "bg-primary/15 border border-primary/40 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent"
                    }`}
                  >
                    <Share2 size={16} /> Socials ({verifiedCount})
                  </button>
                </div>
              </div>

              {/* TAB CONTENT: TASKS */}
              {activeTab === "tasks" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-black text-foreground flex items-center gap-2">
                      <ListTodo size={18} className="text-primary" /> Tasks by {profileUser.name}
                    </h3>
                    <Link href="/post-task">
                      <Button size="sm" className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold rounded-xl">
                        <Plus size={14} className="mr-1" /> Post Task
                      </Button>
                    </Link>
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
                    <Link href="/post-microjob">
                      <Button size="sm" className="bg-cyan-400 text-black font-extrabold rounded-xl">
                        <Plus size={14} className="mr-1" /> Post Microjob
                      </Button>
                    </Link>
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

          {/* EDIT BIO MODAL */}
          {showBioModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
              <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
                    <Edit3 size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-foreground">Edit Profile Bio</h3>
                    <p className="text-xs text-muted-foreground">Tell the PayGigs community about yourself</p>
                  </div>
                </div>

                <div>
                  <textarea
                    rows={4}
                    maxLength={280}
                    value={newBio}
                    onChange={(e) => setNewBio(e.target.value)}
                    placeholder="Write a short bio about what you do or offer..."
                    className="w-full rounded-xl bg-background border border-border p-3 text-sm text-foreground placeholder:text-zinc-600 focus:outline-none focus:border-primary"
                  />
                  <div className="text-right text-[11px] text-muted-foreground mt-1">
                    {newBio.length}/280 characters
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setShowBioModal(false)}
                    className="flex-1 border-border bg-muted text-foreground rounded-xl"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveBio}
                    disabled={savingBio}
                    className="flex-1 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600 rounded-xl"
                  >
                    {savingBio ? "Saving..." : "Save Bio"}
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
