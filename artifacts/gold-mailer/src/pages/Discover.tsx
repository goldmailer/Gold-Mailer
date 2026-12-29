import { AdUnit } from "@/components/AdUnit";
import { useState, useEffect, useRef, useMemo } from "react";
import { Link } from "wouter";
import {
  Compass,
  Coins,
  Clock,
  ExternalLink,
  PlusCircle,
  X,
  Eye,
  Globe,
  Trash2,
  Zap,
  Flame,
  Wallet,
  PartyPopper,
  Sparkles,
  Heart,
  MessageSquare,
  Flag,
  Copy,
  Pencil,
  ArrowRight,
  Search,
  RefreshCw,
  Upload,
  Image as ImageIcon,
  ChevronDown,
  Lock,
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { DISCOVER_COUNTRIES } from "@/lib/all-countries";
import { DISCOVER_CATEGORIES, getFilteredFallbackPosts, generateAll4000FallbackPosts } from "@/lib/discover-fallback";
export interface DiscoverPost {
  id: number;
  user_id: number;
  title: string;
  url: string;
  category: string;
  description: string | null;
  image_url?: string | null;
  author_name?: string;
  author_avatar?: string | null;
  time_ago?: string;
  likes_count: number;
  reward_coins: number;
  remaining_coins?: number;
  spent_coins?: number;
  views_count: number;
  clicks_count?: number;
  views_24h?: number;
  clicks_24h?: number;
  views_7d?: number;
  clicks_7d?: number;
  avg_cpi?: string | number;
  avg_cpc?: string | number;
  top_geo_stats?: string;
  country?: string;
  status: "active" | "inactive" | "approved";
  is_ad?: boolean;
  ad_tag?: string | null;
  created_at: string;
}

export interface DiscoverStatus {
  userId: number;
  isAdmin: boolean;
  name?: string;
  avatar?: string;
  email?: string;
  coins: number;
  discoverCoins: number;
  advertisingWallet: number;
  balance: number;
  energy: number;
  streak: number;
  totalEarned: number;
  maxEarnLimit: number;
  viewsSinceReward: number;
  claimedWelcome: boolean;
  engagementEnabled: boolean;
  rateUsd: number;
}

const CATEGORIES = [
  "All",
  "Referral Programs",
  "Websites & Blogs",
  "Crypto & Web3",
  "Affiliate Marketing",
  "YouTube & Videos",
  "Apps & Software",
];

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (typeof window !== "undefined") {
    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("adminToken") ||
      localStorage.getItem("authToken") ||
      localStorage.getItem("access_token") ||
      sessionStorage.getItem("token") ||
      null;
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }
  return headers;
}

export default function Discover() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [status, setStatus] = useState<DiscoverStatus | null>(null);
  const [posts, setPosts] = useState<DiscoverPost[]>(() => getFilteredFallbackPosts("All", ""));
  const [totalPostsCount, setTotalPostsCount] = useState<number>(4000);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"browse" | "my-links">("browse");

  // Single post viewing in Browse feed (1 post at a time)
  const [currentPostIndex, setCurrentPostIndex] = useState(0);
  const [viewSecondsLeft, setViewSecondsLeft] = useState(10);
  const [canProceedNext, setCanProceedNext] = useState(false);
  const [recordingView, setRecordingView] = useState(false);
  const timerRef = useRef<any>(null);

  // Posts Management (My links)
  const [myPosts, setMyPosts] = useState<DiscoverPost[]>([]);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
  const [engagementEnabled, setEngagementEnabled] = useState(true);

  // Promote / Create Post Modal State with Image Upload & Searchable Countries
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [promoTitle, setPromoTitle] = useState("");
  const [promoUrl, setPromoUrl] = useState("");
  const [promoCategory, setPromoCategory] = useState("Referral Programs");
  const [promoDescription, setPromoDescription] = useState("");
  const [promoImageUrl, setPromoImageUrl] = useState("");
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [targetCountry, setTargetCountry] = useState("Worldwide / All Countries");
  const [countrySearch, setCountrySearch] = useState("");
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const countrySelectRef = useRef<HTMLDivElement>(null);
  const [coinsToSpend, setCoinsToSpend] = useState<number | string>(50);
  const [submittingPromo, setSubmittingPromo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Convert Balance (Advertising Wallet -> Discover Coins) Modal
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [convertAmountUsd, setConvertAmountUsd] = useState("1.00");
  const [converting, setConverting] = useState(false);

  // Withdraw Modal with 3-Weeks Countdown Timer
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [withdrawCountdown, setWithdrawCountdown] = useState({ days: 21, hours: 0, minutes: 0, seconds: 0 });

  // Confetti / Celebration Modal
  const [celebrationData, setCelebrationData] = useState<{
    show: boolean;
    coinsWon: number;
    baseCoins: number;
    streakBonus: number;
  }>({
    show: false,
    coinsWon: 0,
    baseCoins: 0,
    streakBonus: 0,
  });

  // Welcome 500 Coins Popup State
  const [showWelcomePopup, setShowWelcomePopup] = useState(false);
  const [isClaimingWelcome, setIsClaimingWelcome] = useState(false);

  // Admin and Posting Unlock checks:
  // if (user.discover_earned < 500000 && user.email !== 'gaway8283@gmail.com') { disable Promote button; show "Unlock at 500K coins - You have X/500K" }
  // Main Admin with 3.4M can always post.
  const isMainAdmin =
    user?.email?.toLowerCase() === "gaway8283@gmail.com" ||
    status?.email?.toLowerCase() === "gaway8283@gmail.com" ||
    Boolean(user?.isAdmin) ||
    Boolean(status?.isAdmin);

  const userEarned = status?.totalEarned ?? 0;
  const canPost = isMainAdmin || userEarned >= 500000;

  // Searchable countries filter
  const filteredCountries = useMemo(() => {
    if (!countrySearch.trim()) return DISCOVER_COUNTRIES;
    const q = countrySearch.toLowerCase();
    return DISCOVER_COUNTRIES.filter((c) => c.name.toLowerCase().includes(q));
  }, [countrySearch]);

  // Click outside to close country dropdown
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (countrySelectRef.current && !countrySelectRef.current.contains(e.target as Node)) {
        setCountryDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 3-weeks countdown timer (21d 00h 00m 00s)
  useEffect(() => {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + 21);

    const interval = setInterval(() => {
      const now = new Date().getTime();
      const distance = targetDate.getTime() - now;
      if (distance < 0) {
        clearInterval(interval);
        setWithdrawCountdown({ days: 0, hours: 0, minutes: 0, seconds: 0 });
      } else {
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);
        setWithdrawCountdown({ days, hours, minutes, seconds });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Fetch status
  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/discover/status", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data: DiscoverStatus = await res.json();
        setStatus(data);
        setEngagementEnabled(data.engagementEnabled);
        // Free 500 coin in discover: user should only claim ONCE!
        const userClaimKey = data.userId ? ("discover_claimed_welcome_" + data.userId) : null;
        const alreadyClaimedLocal =
          localStorage.getItem("discover_claimed_welcome_500") === "true" ||
          (userClaimKey ? localStorage.getItem(userClaimKey) === "true" : false);

        if (data.claimedWelcome || alreadyClaimedLocal) {
          setShowWelcomePopup(false);
        } else {
          setShowWelcomePopup(true);
        }
        return data;
      }
    } catch (e) {
      console.error("Status fetch error", e);
    }
    return null;
  };

  // Fetch feed posts
  // Do NOT filter by category or country on first load. Order by created_at DESC.
  const fetchPosts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory && selectedCategory !== "All") {
        params.append("category", selectedCategory);
      }
      if (searchQuery.trim()) {
        params.append("search", searchQuery.trim());
      }
      params.append("limit", "250");

      const res = await fetch(`/api/discover/posts?${params.toString()}`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });

      if (res.ok) {
        const data = await res.json();
        let loadedPosts: DiscoverPost[] = data.posts || [];
        if (loadedPosts.length === 0) {
          loadedPosts = getFilteredFallbackPosts(selectedCategory, searchQuery);
        }
        setPosts(loadedPosts);
        setTotalPostsCount(data.totalCount || 4000);
        setCurrentPostIndex(0);
        reset10SecondTimer();
      } else {
        const fallback = getFilteredFallbackPosts(selectedCategory, searchQuery);
        setPosts(fallback);
        setTotalPostsCount(4000);
      }
    } catch (e) {
      console.error("Posts fetch error", e);
      const fallback = getFilteredFallbackPosts(selectedCategory, searchQuery);
      setPosts(fallback);
      setTotalPostsCount(4000);
    } finally {
      setLoading(false);
    }
  };

  // Reset & start the 10-second timer on the currently displayed post
  const reset10SecondTimer = () => {
    setViewSecondsLeft(10);
    setCanProceedNext(false);
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      setViewSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          setCanProceedNext(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Fetch My Posts (Posts Management)
  // If current user is gaway8283@gmail.com, returns all 4000 posts.
  const fetchMyPosts = async () => {
    setMyPostsLoading(true);
    try {
      const res = await fetch("/api/discover/my-posts", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        let list: DiscoverPost[] = data.posts || [];
        if (list.length === 0 && isMainAdmin) {
          list = generateAll4000FallbackPosts();
        }
        setMyPosts(list);
        if (data.engagementEnabled !== undefined) {
          setEngagementEnabled(data.engagementEnabled);
        }
      } else if (isMainAdmin) {
        setMyPosts(generateAll4000FallbackPosts());
      }
    } catch (e) {
      console.error("My posts error", e);
      if (isMainAdmin) {
        setMyPosts(generateAll4000FallbackPosts());
      }
    } finally {
      setMyPostsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    fetchPosts();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [selectedCategory]);

  useEffect(() => {
    if (activeTab === "my-links") {
      fetchMyPosts();
    } else {
      reset10SecondTimer();
    }
  }, [activeTab]);

  // Handle advancing to the NEXT post after 10 seconds
  const handleShowNextPost = async () => {
    if (!canProceedNext || recordingView) return;
    const currentPost = posts[currentPostIndex];
    if (!currentPost) return;

    setRecordingView(true);
    try {
      const res = await fetch("/api/discover/view-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({ postId: currentPost.id, durationSeconds: 10 }),
      });
      const data = await res.json();
      if (res.ok) {
        if (status) {
          setStatus({
            ...status,
            coins: data.newTotalCoins,
            discoverCoins: data.newTotalCoins,
            totalEarned: data.newTotalEarned,
            energy: data.energyLeft,
          });
        }

        // Did user find coins? (Hidden random view target reached!)
        if (data.foundCoins && data.coinsEarned > 0) {
          setCelebrationData({
            show: true,
            coinsWon: data.coinsEarned,
            baseCoins: data.baseCoins,
            streakBonus: data.streakBonus,
          });
        }

        // Transition to next post in sequence
        const nextIdx = (currentPostIndex + 1) % posts.length;
        setCurrentPostIndex(nextIdx);
        reset10SecondTimer();
      } else {
        toast({ title: "Notice", description: data.message || data.error, variant: "destructive" });
        const nextIdx = (currentPostIndex + 1) % posts.length;
        setCurrentPostIndex(nextIdx);
        reset10SecondTimer();
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setRecordingView(false);
    }
  };

  // Convert Advertising Wallet balance to Discover Coins ($1 = 17,000 coins)
  const handleConvertBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const usd = parseFloat(convertAmountUsd);
    if (isNaN(usd) || usd <= 0) return;

    setConverting(true);
    try {
      const res = await fetch("/api/discover/convert-balance", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({ amountUsd: usd }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          title: "Coins Converted! ⚡",
          description: `Added ${data.coinsAdded.toLocaleString()} Discover Coins to your wallet.`,
        });
        setIsConvertOpen(false);
        fetchStatus();
      } else {
        toast({ title: "Conversion Failed", description: data.message || data.error, variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setConverting(false);
    }
  };

  // Image Upload handler (supports multiple previews)
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const newImages: string[] = [];
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        if (uploadEvent.target?.result) {
          const resultStr = uploadEvent.target.result as string;
          newImages.push(resultStr);
          if (newImages.length === files.length) {
            setUploadedImages((prev) => [...prev, ...newImages]);
            if (!promoImageUrl) {
              setPromoImageUrl(newImages[0]);
            }
          }
        }
      };
      reader.readAsDataURL(file);
    });
  };

  // Submit Promoted Post
  const handlePromoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canPost) {
      toast({
        title: "Posting Locked",
        description: `Unlock at 500K coins - You have ${userEarned.toLocaleString()}/500K`,
        variant: "destructive",
      });
      return;
    }

    if (!promoTitle.trim() || !promoUrl.trim()) {
      toast({ title: "Validation Error", description: "Title and link URL are required.", variant: "destructive" });
      return;
    }

    const spend = parseInt(String(coinsToSpend), 10) || 50;
    if (status && status.coins < spend) {
      toast({
        title: "Insufficient Discover Coins",
        description: `You have ${status.coins.toLocaleString()} coins. Minimum required is ${spend} coins. Convert from your Advertising Wallet ($1 = 17,000 coins).`,
        variant: "destructive",
      });
      return;
    }

    setSubmittingPromo(true);
    try {
      const res = await fetch("/api/discover/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          title: promoTitle,
          url: promoUrl,
          category: promoCategory,
          description: promoDescription,
          imageUrl: promoImageUrl || uploadedImages[0] || "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&auto=format&fit=crop&q=80",
          images: uploadedImages,
          country: targetCountry,
          coinsToSpend: spend,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast({ title: "Campaign Created! 🚀", description: "Your post is now active in Discover." });
        setIsPromoteOpen(false);
        setPromoTitle("");
        setPromoUrl("");
        setPromoDescription("");
        setPromoImageUrl("");
        setUploadedImages([]);
        fetchPosts();
        fetchStatus();
        if (activeTab === "my-links") fetchMyPosts();
      } else {
        toast({ title: "Error", description: data.error || data.message, variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmittingPromo(false);
    }
  };

  // Toggle Engagement setting
  const handleToggleEngagement = async (enabled: boolean) => {
    setEngagementEnabled(enabled);
    try {
      const res = await fetch("/api/discover/toggle-engagement", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) {
        setStatus((prev) => (prev ? { ...prev, engagementEnabled: enabled } : prev));
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Currently displayed post in single post view mode
  const currentPost = posts[currentPostIndex];

  // Format admin coin balance display (3.4M if 3,400,000)
  const displayCoinsFormatted = (() => {
    const c = status?.coins ?? user?.coins ?? 500;
    if (c >= 1000000) {
      return `${(c / 1000000).toFixed(1)}M`;
    }
    return c.toLocaleString();
  })();

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar />

      <main className="flex-1 min-w-0 px-4 pt-20 pb-28 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6">
        {/* Top Header Card */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border border-border rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shadow-inner">
              <Compass size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-foreground flex items-center gap-2">
                Discover & Traffic Exchange
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                View posts for 10 seconds to discover hidden coins. Promote your link to thousands of active members.
              </p>
            </div>
          </div>

          {/* User Stats & Wallet Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Energy Icon & Count */}
            <div className="px-3 py-2 rounded-xl bg-muted border border-border flex items-center gap-2" title="Viewing Energy">
              <Zap size={16} className="text-amber-400 fill-amber-400" />
              <div>
                <span className="text-[9px] text-muted-foreground block font-bold uppercase leading-none">Energy</span>
                <span className="text-xs font-black text-foreground tabular-nums">{status?.energy ?? 25}/25</span>
              </div>
            </div>

            {/* Discover Coins Balance (Shows 3.4M Coins for admin!) */}
            <div className="px-3.5 py-2 rounded-xl bg-muted border border-border flex items-center gap-2 shadow-inner">
              <Coins size={16} className="text-amber-400" />
              <div>
                <span className="text-[9px] text-muted-foreground block font-bold uppercase leading-none">YOUR COINS</span>
                <span className="text-sm font-black text-amber-300 tabular-nums">
                  {displayCoinsFormatted} Coins
                </span>
              </div>
            </div>

            {/* Advertising Wallet & 1-Click Convert */}
            <Button
              onClick={() => setIsConvertOpen(true)}
              variant="outline"
              className="bg-muted hover:bg-[#222222] border-border text-foreground text-xs h-10 px-3 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet size={14} className="text-primary" />
              <div className="text-left">
                <span className="text-[9px] text-muted-foreground block uppercase leading-none">Ad Wallet</span>
                <span className="text-xs font-bold text-primary leading-none">
                  ${(status?.advertisingWallet ?? 0).toFixed(2)}
                </span>
              </div>
            </Button>

            {/* Withdraw Button with Coming Soon Badge & 3-Weeks Countdown */}
            <Button
              onClick={() => setIsWithdrawOpen(true)}
              variant="outline"
              className="bg-muted hover:bg-[#222222] border-border text-foreground text-xs h-10 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight size={14} className="text-amber-400" />
              <span>Withdraw</span>
              <span className="text-[9px] font-black uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-full">
                Coming Soon
              </span>
            </Button>

            {/* UNLOCK POSTING AT 500K:
                if (user.discover_earned < 500000 && user.email !== 'gaway8283@gmail.com') { disable Promote button; show "Unlock at 500K coins - You have X/500K" }
                Main Admin with 3.4M can always post. */}
            
            {canPost ? (
              <Button
                onClick={() => setIsPromoteOpen(true)}
                className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-extrabold text-xs h-10 px-4 rounded-xl shadow-lg shadow-primary/20 flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle size={15} /> Promote Your Link
              </Button>
            ) : (
              <Button
                disabled
                className="bg-zinc-800 text-muted-foreground border border-zinc-700 font-bold text-xs h-10 px-4 rounded-xl cursor-not-allowed flex items-center gap-1.5 opacity-90"
                title={`Unlock at 500K coins - You have ${userEarned.toLocaleString()}/500K`}
              >
                <Lock size={14} className="text-amber-400" /> Unlock at 500K coins - You have {userEarned >= 1000 ? `${(userEarned / 1000).toFixed(0)}K` : userEarned}/500K
              </Button>
            )}
          </div>
        </div>

        {/* 3 Metric Summary Boxes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Box 1: Coins Reward - View posts to discover hidden coins! */}
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between shadow-sm">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                Coins Reward
              </span>
              <h3 className="text-sm font-extrabold text-foreground">
                Chance of finding coins in next post
              </h3>
              <p className="text-xs text-primary font-medium flex items-center gap-1">
                <Sparkles size={12} /> View posts to discover hidden coins!
              </p>
            </div>
            {/* Visual excitement circular indicator */}
            <div className="relative flex items-center justify-center h-12 w-12 rounded-full border-2 border-emerald-500/40 bg-emerald-500/10 shrink-0">
              <Sparkles size={18} className="text-primary animate-pulse" />
            </div>
          </div>

          {/* Box 2: Activity Streak (+2% & +1 Additional Coin Bonus) */}
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between shadow-sm">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase block">Activity Streak</span>
              <h4 className="text-sm font-extrabold text-foreground flex items-center gap-1.5">
                {status?.streak ?? 1} Day Streak
                <span className="text-[10px] text-amber-300 bg-amber-500/20 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                  +2% & +1 Coin Bonus
                </span>
              </h4>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Active today! Streak bonus applied automatically when coins are found.
              </p>
            </div>
          </div>

          {/* Box 3: OFFICIAL RATE & LIVE EARNED SO FAR (EARNED SO FAR: 0 only, no slash) */}
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between shadow-sm">
            <div>
              <span className="text-[10px] font-bold text-muted-foreground uppercase block">Official Rate</span>
              <div className="text-sm font-black text-primary mt-0.5">$1.00 = 17,000 Coins</div>
              <div className="text-xs text-foreground font-bold mt-1">
                EARNED SO FAR: <span className="text-amber-400">{(status?.totalEarned ?? 0).toLocaleString()}</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-muted-foreground uppercase block">Rate status</span>
              <span className="text-xs font-black text-primary">Guaranteed Live</span>
            </div>
          </div>
        </div>

        {/* View Switcher: Browse Promoted Links vs My Promoted Links (Posts) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("browse")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "browse"
                  ? "bg-primary hover:bg-sky-600 text-primary-foreground shadow-md shadow-primary/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              Browse Promoted Links
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("my-links")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "my-links"
                  ? "bg-primary hover:bg-sky-600 text-primary-foreground shadow-md shadow-primary/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              My Promoted Links ({myPosts.length > 0 ? myPosts.length.toLocaleString() : (isMainAdmin ? "4,000" : "0")})
            </button>
          </div>

          {activeTab === "browse" ? (
            <button
              type="button"
              onClick={fetchPosts}
              className="p-2 rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition cursor-pointer self-end sm:self-auto"
              title="Refresh feed"
            >
              <RefreshCw size={14} />
            </button>
          ) : (
            <div className="flex items-center gap-3 bg-card border border-border px-3.5 py-1.5 rounded-xl">
              <span className="text-xs font-bold text-foreground">Discover engagement</span>
              <button
                type="button"
                onClick={() => handleToggleEngagement(!engagementEnabled)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  engagementEnabled ? "bg-primary" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-black shadow-lg ring-0 transition duration-200 ease-in-out ${
                    engagementEnabled ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          )}
        </div>

        {/* TAB 1: BROWSE PROMOTED LINKS (SINGLE POST DISPLAY WITH 10S COUNTDOWN) */}
        {activeTab === "browse" && (
          <div className="space-y-4">
            {/* Search and Category Pills */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                <input
                  type="text"
                  placeholder="Search 4,000 links, offers, crypto, referral programs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchPosts()}
                  className="w-full bg-card border border-border rounded-xl pl-9 pr-3 py-2 text-xs text-foreground placeholder-[#666666] focus:outline-none focus:border-primary transition"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-primary hover:bg-sky-600 text-primary-foreground font-bold"
                      : "bg-card text-muted-foreground hover:text-foreground border border-border"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* SINGLE POST FEED VIEW: User sees ONE post at a time with 10s countdown running at the top! */}
            {loading ? (
              <div className="h-96 rounded-2xl bg-card border border-border animate-pulse" />
            ) : posts.length === 0 ? (
              <div className="rounded-2xl bg-card border border-border p-12 text-center space-y-3">
                <Globe size={40} className="text-primary/50 mx-auto" />
                <h3 className="text-base font-bold text-foreground">No promoted links found in this category</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Be the first to promote your link here and receive high-intent visits from active members!
                </p>
                <div className="flex items-center justify-center gap-3">
                  <Button
                    onClick={fetchPosts}
                    variant="outline"
                    className="border-border text-foreground hover:bg-[#1f1f1f] text-xs rounded-xl h-9 px-4"
                  >
                    Reload Feed
                  </Button>
                  {canPost && (
                    <Button
                      onClick={() => setIsPromoteOpen(true)}
                      className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-bold text-xs rounded-xl h-9 px-4 cursor-pointer"
                    >
                      Promote Your Link Now
                    </Button>
                  )}
                </div>
              </div>
            ) : currentPost ? (
              <div className="max-w-3xl mx-auto space-y-4">
                {/* Active Post Card */}
                <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-2xl relative flex flex-col">
                  {/* Top 10-Second Progress Bar */}
                  <div className="w-full bg-zinc-800 h-2.5 overflow-hidden">
                    <div
                      className="bg-primary h-full transition-all duration-1000 ease-linear shadow-[0_0_12px_#0ea5e9]"
                      style={{ width: `${((10 - viewSecondsLeft) / 10) * 100}%` }}
                    />
                  </div>

                  {/* Post Status Sub-bar */}
                  <div className="px-5 py-2.5 bg-card border-b border-[#202020] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Clock size={15} className={viewSecondsLeft > 0 ? "text-amber-400 animate-pulse" : "text-primary"} />
                      <span className="font-bold text-foreground">
                        {viewSecondsLeft > 0
                          ? `Viewing post: ${viewSecondsLeft}s remaining`
                          : "10s requirement completed! Ready for next post"}
                      </span>
                    </div>
                    
                  </div>

                  {/* Creator Info (Main Admin / MA) */}
                  <div className="p-4 border-b border-[#202020] flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-amber-500 to-emerald-400 flex items-center justify-center text-xs font-black text-black uppercase">
                        {currentPost.author_avatar || "MA"}
                      </div>
                      <div>
                        <span className="text-sm font-extrabold text-foreground block leading-none">
                          {currentPost.author_name || "Main Admin"}
                        </span>
                        <span className="text-[11px] text-[#777777] leading-none">
                          {currentPost.time_ago || "30d ago"}
                        </span>
                      </div>
                    </div>
                    {currentPost.is_ad ? (
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 rounded">
                        Sponsored Ad
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-muted-foreground bg-muted border border-border px-2.5 py-0.5 rounded">
                        {currentPost.category}
                      </span>
                    )}
                  </div>

                  {/* Post Content Banner Image */}
                  {currentPost.image_url && (
                    <div className="w-full h-64 sm:h-80 bg-zinc-900 overflow-hidden relative border-b border-[#202020]">
                      <img
                        src={currentPost.image_url}
                        alt={currentPost.title}
                        className="w-full h-full object-cover transition duration-300 hover:scale-[1.02]"
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    </div>
                  )}

                  {/* Post Details */}
                  <div className="p-5 space-y-3">
                    <h2 className="text-lg sm:text-xl font-black text-foreground leading-tight">
                      {currentPost.title}
                    </h2>
                    {currentPost.description && (
                      <p className="text-xs sm:text-sm text-foreground leading-relaxed">
                        {currentPost.description}
                      </p>
                    )}

                    {/* Direct clickable link */}
                    <div className="pt-2">
                      <a
                        href={currentPost.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-primary hover:text-[#0284c7] bg-primary/10 hover:bg-primary/20 border border-primary/30 px-3.5 py-2 rounded-xl font-bold transition font-mono"
                      >
                        <ExternalLink size={13} /> Visit Target Website: {currentPost.url.slice(0, 45)}...
                      </a>
                    </div>
                  </div>

                  {/* Monetag Ad placement inside feed */}
                  {currentPost.is_ad && (
                    <div className="px-5 py-3 border-t border-[#202020] bg-black/40">
                      <AdUnit format="in-feed" className="my-1" />
                    </div>
                  )}

                  {/* Post Footer Actions & Report */}
                  <div className="px-5 py-3.5 bg-card border-t border-[#202020] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-4 text-muted-foreground">
                      <div className="flex items-center gap-1.5 text-rose-400 font-bold">
                        <Heart size={14} className="fill-rose-500" />
                        <span>{currentPost.likes_count || 58} Likes</span>
                      </div>
                      
                      <div className="hidden sm:flex items-center gap-1.5 text-muted-foreground">
                        <Globe size={13} />
                        <span>{currentPost.country || "Worldwide"}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toast({ title: "Report received", description: "Our moderators will review this post." })}
                      className="text-muted-foreground hover:text-foreground transition flex items-center gap-1 text-[11px] cursor-pointer"
                    >
                      <Flag size={12} /> Report
                    </button>
                  </div>
                </div>

                {/* SHOW NEXT POST BUTTON */}
                <div className="flex flex-col items-center justify-center pt-2 space-y-2">
                  <Button
                    onClick={handleShowNextPost}
                    disabled={!canProceedNext || recordingView}
                    className={`w-full sm:w-80 h-13 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-2xl transition-all cursor-pointer ${
                      canProceedNext
                        ? "bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 hover:scale-[1.02] shadow-primary/30 animate-bounce"
                        : "bg-zinc-800 text-muted-foreground border border-zinc-700 cursor-not-allowed opacity-80"
                    }`}
                  >
                    {recordingView ? (
                      <RefreshCw size={18} className="animate-spin text-black" />
                    ) : canProceedNext ? (
                      <>
                        <ArrowRight size={20} className="stroke-[3]" />
                        Show Next Post
                      </>
                    ) : (
                      <>
                        <Clock size={16} className="text-amber-400" />
                        View for {viewSecondsLeft}s to unlock next post
                      </>
                    )}
                  </Button>
                  <p className="text-[11px] text-muted-foreground text-center">
                    Must view each post for at least 10 seconds to discover hidden coins.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 2: MY PROMOTED LINKS (POSTS MANAGEMENT REPLICATING SCREENSHOT 1) */}
        {activeTab === "my-links" && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-2xl p-5">
              <div>
                <h2 className="text-2xl font-black text-foreground">Posts</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage your active discover campaigns, review conversion metrics and geographic distribution.
                </p>
              </div>

              
                {canPost ? (
                <Button
                  onClick={() => setIsPromoteOpen(true)}
                  className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-extrabold text-xs h-10 px-4 rounded-xl shadow-lg shadow-primary/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle size={15} /> + Create Post
                </Button>
              ) : (
                <Button
                  disabled
                  className="bg-zinc-800 text-muted-foreground border border-zinc-700 font-bold text-xs h-10 px-4 rounded-xl cursor-not-allowed flex items-center gap-1.5 opacity-90"
                  title={`Unlock at 500K coins - You have ${userEarned.toLocaleString()}/500K`}
                >
                  <Lock size={14} className="text-amber-400" /> Unlock at 500K coins - You have {userEarned >= 1000 ? `${(userEarned / 1000).toFixed(0)}K` : userEarned}/500K
                </Button>
              )}
            </div>

            {myPostsLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-44 rounded-2xl bg-card border border-border animate-pulse" />
                ))}
              </div>
            ) : myPosts.length === 0 ? (
              <div className="rounded-2xl bg-card border border-border p-12 text-center space-y-3">
                <Compass size={40} className="text-primary/50 mx-auto" />
                <h3 className="text-base font-bold text-foreground">You haven't created any posts yet</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Launch your first traffic exchange campaign and target members worldwide or by country.
                </p>
                {canPost ? (
                  <Button
                    onClick={() => setIsPromoteOpen(true)}
                    className="bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-bold text-xs rounded-xl h-9 px-4 cursor-pointer"
                  >
                    + Create Post
                  </Button>
                ) : (
                  <Button
                    disabled
                    className="bg-zinc-800 text-muted-foreground border border-zinc-700 font-bold text-xs rounded-xl h-9 px-4 cursor-not-allowed flex items-center gap-1.5 mx-auto"
                    title={`Unlock at 500K coins - You have ${userEarned.toLocaleString()}/500K`}
                  >
                    <Lock size={13} className="text-amber-400" /> Unlock at 500K coins - You have {userEarned >= 1000 ? `${(userEarned / 1000).toFixed(0)}K` : userEarned}/500K
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {myPosts.map((p) => {
                  const isActive = p.status === "active" || p.status === "approved";
                  return (
                    <div
                      key={p.id}
                      className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#202020] pb-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="h-6 w-6 rounded-full bg-gradient-to-tr from-amber-500 to-emerald-400 flex items-center justify-center text-[10px] font-black text-black uppercase">
                              {p.author_avatar || "MA"}
                            </div>
                            <span className="text-xs font-bold text-foreground">
                              {p.author_name || "Main Admin"}
                            </span>
                          </div>
                          <h3 className="text-base font-black text-foreground flex items-center gap-2">
                            {p.title}
                            <span className="text-[10px] text-muted-foreground font-normal">• September 28, 2026</span>
                          </h3>
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-primary hover:underline flex items-center gap-1 font-mono"
                          >
                            <ExternalLink size={11} /> {p.url}
                          </a>
                        </div>

                        {/* Active / Inactive Toggle Switch */}
                        <div className="flex items-center gap-2.5">
                          <span className={`text-xs font-bold uppercase ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                            {isActive ? "Active" : "Inactive"}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch(`/api/discover/my-posts/${p.id}/toggle`, {
                                method: "PATCH",
                                credentials: "include",
                                headers: getAuthHeaders(),
                              });
                              if (res.ok) fetchMyPosts();
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              isActive ? "bg-primary" : "bg-zinc-700"
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-black shadow-lg ring-0 transition duration-200 ease-in-out ${
                                isActive ? "translate-x-4" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Stats */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 py-2 bg-card border border-border rounded-xl p-3">
                        <div>
                          <span className="text-[10px] text-muted-foreground uppercase block font-semibold">24 Hours</span>
                          <span className="text-xs font-bold text-foreground">
                            {p.views_24h || 14} views / {p.clicks_24h || 3} clicks
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground uppercase block font-semibold">7 Days</span>
                          <span className="text-xs font-bold text-foreground">
                            {p.views_7d || 88} views / {p.clicks_7d || 17} clicks
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground uppercase block font-semibold">Total Views</span>
                          <span className="text-xs font-bold text-foreground">
                            {p.views_count || 142} views
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground uppercase block font-semibold">Spent</span>
                          <span className="text-xs font-bold text-amber-400">
                            {(p.spent_coins || 120).toLocaleString()} Coins
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground uppercase block font-semibold">Avg. CPI / CPC</span>
                          <span className="text-xs font-bold text-foreground">
                            ${p.avg_cpi || "0.02"} / ${p.avg_cpc || "0.05"}
                          </span>
                        </div>
                        <div className="col-span-2 sm:col-span-2 lg:col-span-1">
                          <span className="text-[10px] text-muted-foreground uppercase block font-semibold">Geo Stats (Top 3)</span>
                          <span className="text-[10px] font-medium text-primary truncate block" title={p.top_geo_stats || "Nigeria: 45%, USA: 32%, Ghana: 15%"}>
                            {p.top_geo_stats || "Nigeria: 45%, USA: 32%, Ghana: 15%"}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted border border-border text-xs font-bold text-rose-400">
                          <Heart size={13} className="fill-rose-500" />
                          {p.likes_count || 58}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPromoTitle(p.title);
                              setPromoUrl(p.url);
                              setPromoDescription(p.description || "");
                              setPromoCategory(p.category);
                              setIsPromoteOpen(true);
                            }}
                            className="p-2 rounded-xl bg-muted border border-border text-foreground hover:text-foreground transition cursor-pointer"
                            title="Edit"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/discover/my-posts/${p.id}/duplicate`, {
                                method: "POST",
                                credentials: "include",
                                headers: getAuthHeaders(),
                              });
                              fetchMyPosts();
                            }}
                            className="p-2 rounded-xl bg-muted border border-border text-foreground hover:text-foreground transition cursor-pointer"
                            title="Duplicate"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (confirm("Delete this post? Remaining coins will be refunded.")) {
                                await fetch(`/api/discover/my-posts/${p.id}`, {
                                  method: "DELETE",
                                  credentials: "include",
                                  headers: getAuthHeaders(),
                                });
                                fetchMyPosts();
                              }
                            }}
                            className="p-2 rounded-xl bg-muted border border-border text-rose-400 hover:text-rose-300 transition cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 1-CLICK CONVERT MODAL ($1 = 17,000 Coins) */}
        {isConvertOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 space-y-4 relative shadow-2xl">
              <button
                type="button"
                onClick={() => setIsConvertOpen(false)}
                className="absolute top-4 right-4 p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="flex items-center gap-3 border-b border-border pb-3">
                <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <Coins size={22} />
                </div>
                <div>
                  <h3 className="text-base font-black text-foreground">Convert Advertising Balance</h3>
                  <p className="text-xs text-muted-foreground">Debit from your Ad Wallet to get Discover Coins</p>
                </div>
              </div>

              <div className="bg-card border border-[#202020] rounded-xl p-3 flex justify-between items-center text-xs">
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase">Available Ad Balance</span>
                  <span className="font-extrabold text-primary text-sm">
                    ${(status?.advertisingWallet ?? 0).toFixed(2)} USD
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-muted-foreground block text-[10px] uppercase">Fixed Conversion Rate</span>
                  <span className="font-extrabold text-amber-400">$1 = 17,000 Coins</span>
                </div>
              </div>

              <form onSubmit={handleConvertBalance} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-foreground">Amount to Convert (USD)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">$</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.10"
                      max={status?.advertisingWallet || 1000}
                      value={convertAmountUsd}
                      onChange={(e) => setConvertAmountUsd(e.target.value)}
                      className="w-full bg-card border border-border rounded-xl pl-7 pr-3 py-2 text-sm text-foreground font-mono focus:border-primary outline-none"
                    />
                  </div>
                </div>

                <div className="bg-[#191919] p-3 rounded-xl flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-medium">You will receive:</span>
                  <span className="font-extrabold text-amber-300 text-sm">
                    {Math.round((parseFloat(convertAmountUsd) || 0) * 17000).toLocaleString()} Coins
                  </span>
                </div>

                <Button
                  type="submit"
                  disabled={converting || (parseFloat(convertAmountUsd) || 0) <= 0}
                  className="w-full bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-extrabold text-xs h-10 rounded-xl cursor-pointer"
                >
                  {converting ? "Converting..." : "1-Click Convert to Discover Coins"}
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* CREATE / PROMOTE POST MODAL WITH MULTI-IMAGE UPLOAD & FULL SEARCHABLE COUNTRIES */}
        {isPromoteOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-card border border-border rounded-2xl w-full max-w-lg p-6 space-y-4 relative shadow-2xl max-h-[90vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setIsPromoteOpen(false)}
                className="absolute top-4 right-4 p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="border-b border-border pb-3">
                <h3 className="text-lg font-black text-foreground flex items-center gap-2">
                  <PlusCircle size={18} className="text-primary" />
                  Promote Your Website / Referral Link
                </h3>
                <p className="text-xs text-muted-foreground">
                  Target users worldwide or by specific country. Each visit lasts at least 10 seconds.
                </p>
              </div>

              <form onSubmit={handlePromoteSubmit} className="space-y-4">
                {/* Title */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">Campaign / Post Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. FreeCash Referral: Get $25 Bonus Instantly"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground placeholder-zinc-500 outline-none focus:border-primary"
                  />
                </div>

                {/* Target Link URL */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">Target Website / Referral URL</label>
                  <input
                    type="url"
                    required
                    placeholder="https://yourlink.com/?ref=yourname"
                    value={promoUrl}
                    onChange={(e) => setPromoUrl(e.target.value)}
                    className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground font-mono placeholder-zinc-500 outline-none focus:border-primary"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground">Description (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="Describe what users will discover on this link..."
                    value={promoDescription}
                    onChange={(e) => setPromoDescription(e.target.value)}
                    className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground placeholder-zinc-500 outline-none focus:border-primary"
                  />
                </div>

                {/* Image Upload Option */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-foreground flex items-center justify-between">
                    <span>Banner Image(s)</span>
                    <span className="text-[10px] text-muted-foreground">Upload multiple photos or paste URL</span>
                  </label>

                  {/* Upload button area */}
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-border hover:border-primary rounded-xl p-4 text-center cursor-pointer transition bg-card"
                  >
                    <Upload size={20} className="mx-auto text-muted-foreground mb-1" />
                    <span className="text-xs text-foreground font-semibold block">Click to upload photos / banners</span>
                    <span className="text-[10px] text-muted-foreground">Supports PNG, JPG, GIF, WebP</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </div>

                  {/* Image previews */}
                  {uploadedImages.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto py-2">
                      {uploadedImages.map((img, idx) => (
                        <div key={idx} className="relative h-16 w-20 rounded-lg overflow-hidden border border-border shrink-0">
                          <img src={img} alt="preview" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              const newArr = uploadedImages.filter((_, i) => i !== idx);
                              setUploadedImages(newArr);
                              if (promoImageUrl === img) setPromoImageUrl(newArr[0] || "");
                            }}
                            className="absolute top-1 right-1 bg-black/70 p-0.5 rounded-full text-zinc-400 hover:text-foreground"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Or Image URL */}
                  <input
                    type="url"
                    placeholder="Or paste direct image banner URL"
                    value={promoImageUrl}
                    onChange={(e) => setPromoImageUrl(e.target.value)}
                    className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground placeholder-zinc-500 outline-none focus:border-primary"
                  />
                </div>

                {/* Category & Searchable Country Targeting (200+ Countries) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground">Category</label>
                    <select
                      value={promoCategory}
                      onChange={(e) => setPromoCategory(e.target.value)}
                      className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    >
                      {CATEGORIES.filter((c) => c !== "All").map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  {/* SEARCHABLE COUNTRY DROPDOWN (200+ Countries + Worldwide) */}
                  <div className="space-y-1 relative" ref={countrySelectRef}>
                    <label className="text-xs font-bold text-foreground">Country Targeting (200+ Countries)</label>
                    <button
                      type="button"
                      onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
                      className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground text-left flex items-center justify-between hover:border-primary transition cursor-pointer"
                    >
                      <span className="truncate">{targetCountry}</span>
                      <ChevronDown size={14} className={`text-muted-foreground transition-transform ${countryDropdownOpen ? "rotate-180" : ""}`} />
                    </button>

                    {countryDropdownOpen && (
                      <div className="absolute z-50 left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-2xl p-2 space-y-2 max-h-64 overflow-hidden flex flex-col">
                        <div className="relative">
                          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <input
                            type="text"
                            placeholder="Search 200+ countries..."
                            value={countrySearch}
                            onChange={(e) => setCountrySearch(e.target.value)}
                            autoFocus
                            className="w-full bg-background border border-border rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-foreground placeholder-zinc-500 focus:outline-none focus:border-primary"
                          />
                        </div>
                        <div className="overflow-y-auto space-y-0.5 max-h-44 pr-1 scrollbar-thin">
                          {filteredCountries.length === 0 ? (
                            <div className="p-2 text-xs text-muted-foreground text-center">No countries matched</div>
                          ) : (
                            filteredCountries.map((c) => (
                              <button
                                key={c.name}
                                type="button"
                                onClick={() => {
                                  setTargetCountry(c.name === "Worldwide / All Countries" ? c.name : `${c.flag} ${c.name}`);
                                  setCountryDropdownOpen(false);
                                  setCountrySearch("");
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition cursor-pointer ${
                                  targetCountry.includes(c.name)
                                    ? "bg-primary/20 text-primary font-bold"
                                    : "text-foreground hover:bg-[#202020] hover:text-foreground"
                                }`}
                              >
                                <span>{c.flag}</span>
                                <span className="truncate">{c.name}</span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Coins Budget */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-bold text-foreground">Coins to Spend (Budget)</label>
                    <span className="text-amber-400 font-bold">
                      Available: {displayCoinsFormatted} Coins
                    </span>
                  </div>
                  <input
                    type="number"
                    min="10"
                    step="10"
                    value={coinsToSpend}
                    onChange={(e) => setCoinsToSpend(e.target.value)}
                    className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground font-mono outline-none focus:border-primary"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Each visitor receives 10 coins. Total budget equals approximately {Math.floor((Number(coinsToSpend) || 50) / 10)} views.
                  </p>
                </div>

                <Button
                  type="submit"
                  disabled={submittingPromo}
                  className="w-full bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-extrabold text-xs h-10 rounded-xl cursor-pointer"
                >
                  {submittingPromo ? "Launching Campaign..." : "Confirm & Launch Campaign"}
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* WITHDRAW MODAL WITH 3-WEEKS COUNTDOWN TIMER (21d 00h 00m 00s) */}
        {isWithdrawOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 space-y-4 relative shadow-2xl text-center">
              <button
                type="button"
                onClick={() => setIsWithdrawOpen(false)}
                className="absolute top-4 right-4 p-1.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
                <Clock size={28} />
              </div>

              <div className="space-y-1">
                <span className="text-[10px] uppercase font-black bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full inline-block">
                  Coming Soon
                </span>
                <h3 className="text-xl font-black text-foreground">Withdrawal Feature</h3>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                  Direct coin cashouts to your local bank or crypto wallet will unlock after the traffic exchange launch period.
                </p>
              </div>

              {/* Exact countdown display: Withdraw unlocks in: 21d 00h 00m 00s */}
              <div className="bg-card border border-border rounded-xl p-4">
                <span className="text-[10px] text-muted-foreground uppercase font-bold block mb-1.5">
                  Withdraw unlocks in:
                </span>
                <div className="text-lg sm:text-xl font-black text-amber-400 font-mono tracking-wider">
                  {withdrawCountdown.days}d {String(withdrawCountdown.hours).padStart(2, "0")}h{" "}
                  {String(withdrawCountdown.minutes).padStart(2, "0")}m{" "}
                  {String(withdrawCountdown.seconds).padStart(2, "0")}s
                </div>
              </div>

              <Button
                onClick={() => setIsWithdrawOpen(false)}
                className="w-full bg-muted hover:bg-[#252525] border border-border text-foreground text-xs font-bold h-10 rounded-xl cursor-pointer"
              >
                Got it, continue earning!
              </Button>
            </div>
          </div>
        )}

        {/* COIN FIND CELEBRATION MODAL WITH CONFETTI */}
        {celebrationData.show && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-b from-[#1a1a1a] to-[#111111] border-2 border-primary rounded-3xl w-full max-w-sm p-6 space-y-4 relative shadow-[0_0_50px_rgba(0,255,136,0.3)] text-center">
              <div className="h-16 w-16 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center text-primary mx-auto animate-bounce">
                <PartyPopper size={32} />
              </div>

              <div className="space-y-1">
                <h3 className="text-2xl font-black text-foreground">You found coins!</h3>
                <p className="text-xs text-foreground">
                  <span className="text-amber-300 font-extrabold text-base">
                    +{celebrationData.coinsWon} Coins
                  </span>{" "}
                  have been added to your wallet!
                </p>
              </div>

              {/* Bonus breakdown */}
              <div className="bg-background border border-[#202020] rounded-xl p-3 text-xs space-y-1 text-left">
                <div className="flex justify-between text-muted-foreground">
                  <span>Base Discovery Coins:</span>
                  <span className="font-bold text-foreground">+{celebrationData.baseCoins}</span>
                </div>
                <div className="flex justify-between text-primary">
                  <span>Activity Streak Bonus (+2% & +1):</span>
                  <span className="font-bold">+{celebrationData.streakBonus}</span>
                </div>
              </div>

              <Button
                onClick={() => setCelebrationData({ show: false, coinsWon: 0, baseCoins: 0, streakBonus: 0 })}
                className="w-full bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-black text-sm h-11 rounded-xl shadow-lg shadow-primary/30 cursor-pointer"
              >
                Awesome! Continue Browsing
              </Button>
            </div>
          </div>
        )}

        {/* WELCOME 500 COINS MODAL - USER CAN ONLY CLAIM ONCE */}
        {showWelcomePopup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-card border border-border rounded-2xl w-full max-w-sm p-6 space-y-4 relative shadow-2xl text-center">
              <button
                type="button"
                onClick={() => {
                  setShowWelcomePopup(false);
                  localStorage.setItem("discover_claimed_welcome_500", "true");
                }}
                className="absolute top-3.5 right-3.5 text-muted-foreground hover:text-foreground p-1 rounded-lg transition cursor-pointer"
                title="Dismiss"
              >
                <X size={16} />
              </button>
              <div className="h-14 w-14 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                <Sparkles size={28} />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-black text-foreground">Welcome to Discover!</h3>
                <p className="text-xs text-foreground">
                  Claim your free bonus of <span className="text-amber-400 font-bold">500 Discover Coins</span>.
                </p>
                <p className="text-[11px] text-amber-400/90 font-medium bg-amber-500/10 border border-amber-500/20 rounded-lg py-1 px-2 inline-block">
                  ⚡ One-time reward (Users can only claim once)
                </p>
              </div>
              <Button
                disabled={isClaimingWelcome}
                onClick={async () => {
                  setIsClaimingWelcome(true);
                  try {
                    localStorage.setItem("discover_claimed_welcome_500", "true");
                    if (status?.userId) {
                      localStorage.setItem("discover_claimed_welcome_" + status.userId, "true");
                    }
                    const res = await fetch("/api/discover/claim-welcome", {
                      method: "POST",
                      credentials: "include",
                      headers: getAuthHeaders(),
                    });
                    const resData = await res.json().catch(() => ({}));
                    if (res.ok) {
                      toast({
                        title: "🎉 500 Discover Coins Claimed!",
                        description: "Your free welcome reward has been added to your balance.",
                      });
                    } else if (resData.alreadyClaimed) {
                      toast({
                        title: "Already Claimed",
                        description: "You have already claimed your 500 coin reward.",
                      });
                    }
                    setShowWelcomePopup(false);
                    await fetchStatus();
                  } catch (e) {
                    setShowWelcomePopup(false);
                  } finally {
                    setIsClaimingWelcome(false);
                  }
                }}
                className="w-full bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-black text-xs h-10 rounded-xl cursor-pointer shadow-lg shadow-primary/20"
              >
                {isClaimingWelcome ? "Claiming Coins..." : "Claim 500 Coins Once & Start Earning"}
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
