import { AdUnit } from "@/components/AdUnit";
import { useState, useEffect, useRef } from "react";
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
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { DISCOVER_COUNTRIES } from "@/lib/all-countries";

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
  status: "active" | "inactive";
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

export default function Discover() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [status, setStatus] = useState<DiscoverStatus | null>(null);
  const [posts, setPosts] = useState<DiscoverPost[]>([]);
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

  // Promote / Create Post Modal State with Image Upload
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [promoTitle, setPromoTitle] = useState("");
  const [promoUrl, setPromoUrl] = useState("");
  const [promoCategory, setPromoCategory] = useState("Referral Programs");
  const [promoDescription, setPromoDescription] = useState("");
  const [promoImageUrl, setPromoImageUrl] = useState("");
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [targetCountry, setTargetCountry] = useState("Worldwide / All Countries");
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

  // 3-weeks countdown timer (21d 00h 00m 00s)
  useEffect(() => {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + 21);

    const interval = setInterval(() => {
      const now = new Date().getTime();
      const distance = targetDate.getTime() - now;

      if (distance < 0) {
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
      const res = await fetch("/api/discover/status", { credentials: "include" });
      if (res.ok) {
        const data: DiscoverStatus = await res.json();
        setStatus(data);
        setEngagementEnabled(data.engagementEnabled);
        if (!data.claimedWelcome) {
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
  const fetchPosts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== "All") params.append("category", selectedCategory);
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      params.append("limit", "150");

      const res = await fetch(`/api/discover/posts?${params.toString()}`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        const loadedPosts: DiscoverPost[] = data.posts || [];
        setPosts(loadedPosts);
        setCurrentPostIndex(0);
        reset10SecondTimer();
      }
    } catch (e) {
      console.error("Posts fetch error", e);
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
  const fetchMyPosts = async () => {
    setMyPostsLoading(true);
    try {
      const res = await fetch("/api/discover/my-posts", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setMyPosts(data.posts || []);
        if (data.engagementEnabled !== undefined) {
          setEngagementEnabled(data.engagementEnabled);
        }
      }
    } catch (e) {
      console.error("My posts error", e);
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
        headers: { "Content-Type": "application/json" },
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

        // Did user find coins? (Hidden random 8-20 view target reached!)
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
        headers: { "Content-Type": "application/json" },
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

  // Image Upload handler (supports drag and drop or multiple previews)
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
        headers: { "Content-Type": "application/json" },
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
    <div className="flex min-h-screen bg-[#0a0a0a] text-white">
      <Sidebar />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Top Header Card */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#141414] border border-[#262626] rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] shadow-inner">
              <Compass size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                Discover & Traffic Exchange
              </h1>
              <p className="text-xs text-[#888888] mt-0.5">
                View posts for 10 seconds to discover hidden coins. Promote your link to thousands of active members.
              </p>
            </div>
          </div>

          {/* User Stats & Wallet Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Energy Icon & Count */}
            <div className="px-3 py-2 rounded-xl bg-[#1a1a1a] border border-[#262626] flex items-center gap-2" title="Viewing Energy">
              <Zap size={16} className="text-amber-400 fill-amber-400" />
              <div>
                <span className="text-[9px] text-[#888888] block font-bold uppercase leading-none">Energy</span>
                <span className="text-xs font-black text-white tabular-nums">{status?.energy ?? 25}/25</span>
              </div>
            </div>

            {/* Discover Coins Balance (Shows 3.4M Coins for admin!) */}
            <div className="px-3.5 py-2 rounded-xl bg-[#1a1a1a] border border-[#262626] flex items-center gap-2 shadow-inner">
              <Coins size={16} className="text-amber-400" />
              <div>
                <span className="text-[9px] text-[#888888] block font-bold uppercase leading-none">YOUR COINS</span>
                <span className="text-sm font-black text-amber-300 tabular-nums">
                  {displayCoinsFormatted} Coins
                </span>
              </div>
            </div>

            {/* Advertising Wallet & 1-Click Convert */}
            <Button
              onClick={() => setIsConvertOpen(true)}
              variant="outline"
              className="bg-[#1a1a1a] hover:bg-[#222222] border-[#262626] text-white text-xs h-10 px-3 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet size={14} className="text-[#00ff88]" />
              <div className="text-left">
                <span className="text-[9px] text-[#888888] block uppercase leading-none">Ad Wallet</span>
                <span className="text-xs font-bold text-[#00ff88] leading-none">
                  ${(status?.advertisingWallet ?? 0).toFixed(2)}
                </span>
              </div>
            </Button>

            {/* Withdraw Button with Coming Soon Badge & 3-Weeks Countdown */}
            <Button
              onClick={() => setIsWithdrawOpen(true)}
              variant="outline"
              className="bg-[#1a1a1a] hover:bg-[#222222] border-[#262626] text-white text-xs h-10 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight size={14} className="text-amber-400" />
              <span>Withdraw</span>
              <span className="text-[9px] font-black uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-full">
                Coming Soon
              </span>
            </Button>

            {/* Green Promote Your Link Button */}
            <Button
              onClick={() => setIsPromoteOpen(true)}
              className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-10 px-4 rounded-xl shadow-lg shadow-[#00ff88]/20 flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle size={15} /> Promote Your Link
            </Button>
          </div>
        </div>

        {/* 3 Metric Summary Boxes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Box 1: Coins Reward - View posts to discover hidden coins! */}
          <div className="bg-[#141414] border border-[#262626] rounded-2xl p-4 flex items-center justify-between shadow-sm">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-[#888888] uppercase tracking-wider block">
                Coins Reward
              </span>
              <h3 className="text-sm font-extrabold text-white">
                Chance of finding coins in next post
              </h3>
              <p className="text-[11px] text-[#00ff88] font-bold">
                View posts to discover hidden coins!
              </p>
            </div>

            {/* Visual Excitement Pulse Circle (No countdown or hidden count displayed!) */}
            <div className="relative h-16 w-16 flex items-center justify-center shrink-0">
              <svg className="w-16 h-16 transform -rotate-90">
                <circle cx="32" cy="32" r="26" stroke="#262626" strokeWidth="5" fill="transparent" />
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  stroke="#00ff88"
                  strokeWidth="5"
                  fill="transparent"
                  strokeDasharray="163.36"
                  strokeDashoffset="120"
                  strokeLinecap="round"
                  className="animate-spin"
                  style={{ animationDuration: "8s" }}
                />
              </svg>
              <Sparkles size={16} className="absolute text-[#00ff88] animate-pulse" />
            </div>
          </div>

          {/* Box 2: Activity Streak Bonus */}
          <div className="bg-[#141414] border border-[#262626] rounded-2xl p-4 flex items-center gap-3.5 shadow-sm">
            <div className="h-12 w-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Flame size={24} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-[#888888] uppercase block">Activity Streak</span>
              <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                {status?.streak ?? 1} Day Streak
                <span className="text-[10px] text-amber-300 bg-amber-500/20 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                  +2% & +1 Coin Bonus
                </span>
              </h4>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Active today! Streak bonus applied automatically when coins are found.
              </p>
            </div>
          </div>

          {/* Box 3: OFFICIAL RATE & LIVE EARNED SO FAR (No Max discovery earning text) */}
          <div className="bg-[#141414] border border-[#262626] rounded-2xl p-4 flex items-center justify-between shadow-sm">
            <div>
              <span className="text-[10px] font-bold text-[#888888] uppercase block">Official Rate</span>
              <div className="text-sm font-black text-[#00ff88] mt-0.5">$1.00 = 17,000 Coins</div>
              <div className="text-xs text-zinc-300 font-bold mt-1">
                EARNED SO FAR: <span className="text-amber-400">{(status?.totalEarned ?? 0).toLocaleString()} / 510,000</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-[#888888] uppercase block">Rate status</span>
              <span className="text-xs font-black text-[#00ff88]">Guaranteed Live</span>
            </div>
          </div>
        </div>

        {/* View Switcher: Browse Promoted Links vs My Promoted Links (Posts) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#262626] pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("browse")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "browse"
                  ? "bg-[#00ff88] text-black shadow-md shadow-[#00ff88]/20"
                  : "text-[#888888] hover:text-white hover:bg-[#1a1a1a]"
              }`}
            >
              Browse Promoted Links (4,000)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("my-links")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "my-links"
                  ? "bg-[#00ff88] text-black shadow-md shadow-[#00ff88]/20"
                  : "text-[#888888] hover:text-white hover:bg-[#1a1a1a]"
              }`}
            >
              My Promoted Links
            </button>
          </div>

          {activeTab === "browse" ? (
            <button
              type="button"
              onClick={fetchPosts}
              className="p-2 rounded-xl bg-[#141414] border border-[#262626] text-[#888888] hover:text-white transition cursor-pointer self-end sm:self-auto"
              title="Refresh feed"
            >
              <RefreshCw size={14} />
            </button>
          ) : (
            <div className="flex items-center gap-3 bg-[#141414] border border-[#262626] px-3.5 py-1.5 rounded-xl">
              <span className="text-xs font-bold text-white">Discover engagement</span>
              <button
                type="button"
                onClick={() => setEngagementEnabled(!engagementEnabled)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  engagementEnabled ? "bg-[#00ff88]" : "bg-zinc-700"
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
            {/* Search and Category Pills (Country dropdown and Min Coins removed) */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888888]" size={14} />
                <input
                  type="text"
                  placeholder="Search 4,000 links, offers, crypto, referral programs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchPosts()}
                  className="w-full bg-[#141414] border border-[#262626] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00ff88] transition"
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
                      ? "bg-[#00ff88] text-black font-bold"
                      : "bg-[#141414] text-[#888888] hover:text-white border border-[#262626]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* SINGLE POST FEED VIEW: User sees ONE post at a time with 10s countdown running at the top! */}
            {loading ? (
              <div className="h-96 rounded-2xl bg-[#141414] border border-[#262626] animate-pulse" />
            ) : posts.length === 0 ? (
              <div className="rounded-2xl bg-[#141414] border border-[#262626] p-12 text-center space-y-3">
                <Globe size={40} className="text-[#00ff88]/50 mx-auto" />
                <h3 className="text-base font-bold text-white">No promoted links found in this category</h3>
                <p className="text-xs text-[#888888] max-w-sm mx-auto">
                  Be the first to promote your link here and receive high-intent visits from active members!
                </p>
                <Button
                  onClick={() => setIsPromoteOpen(true)}
                  className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold text-xs rounded-xl h-9 px-4"
                >
                  Promote Your Link Now
                </Button>
              </div>
            ) : currentPost ? (
              <div className="max-w-3xl mx-auto space-y-4">
                {/* Active Post Card */}
                <div className="rounded-2xl border border-[#262626] bg-[#141414] overflow-hidden shadow-2xl relative flex flex-col">
                  {/* Top 10-Second Progress Bar */}
                  <div className="w-full bg-zinc-800 h-2.5 overflow-hidden">
                    <div
                      className="bg-[#00ff88] h-full transition-all duration-1000 ease-linear shadow-[0_0_12px_#00ff88]"
                      style={{ width: `${((10 - viewSecondsLeft) / 10) * 100}%` }}
                    />
                  </div>

                  {/* Post Status Sub-bar */}
                  <div className="px-5 py-2.5 bg-[#0e0e0e] border-b border-[#202020] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Clock size={15} className={viewSecondsLeft > 0 ? "text-amber-400 animate-pulse" : "text-[#00ff88]"} />
                      <span className="font-bold text-white">
                        {viewSecondsLeft > 0
                          ? `Viewing post: ${viewSecondsLeft}s remaining`
                          : "10s requirement completed! Ready for next post"}
                      </span>
                    </div>

                    <div className="text-[11px] text-zinc-400 font-mono">
                      Post #{currentPostIndex + 1} of 4,000
                    </div>
                  </div>

                  {/* Creator Info (Admin: Abdulrasheed Adesanya / AA) */}
                  <div className="p-4 border-b border-[#202020] flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-amber-500 to-emerald-400 flex items-center justify-center text-xs font-black text-black uppercase">
                        {currentPost.author_avatar || "AA"}
                      </div>
                      <div>
                        <span className="text-sm font-extrabold text-white block leading-none">
                          {currentPost.author_name || "Abdulrasheed Adesanya"}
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
                      <span className="text-[10px] font-bold text-[#888888] bg-[#1a1a1a] border border-[#262626] px-2.5 py-0.5 rounded">
                        {currentPost.category}
                      </span>
                    )}
                  </div>

                  {/* Banner Image */}
                  {currentPost.image_url && (
                    <div className="relative aspect-video w-full overflow-hidden bg-black/60 max-h-96">
                      <img
                        src={currentPost.image_url}
                        alt={currentPost.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  )}

                  {/* Post Title & Description */}
                  <div className="p-5 space-y-4">
                    <div>
                      <h2 className="text-lg sm:text-xl font-black text-white leading-snug">
                        {currentPost.title}
                      </h2>
                      {currentPost.description && (
                        <p className="text-xs sm:text-sm text-zinc-300 mt-2 leading-relaxed">
                          {currentPost.description}
                        </p>
                      )}
                    </div>

                    {/* External Link & Engagement Icons */}
                    <div className="pt-2 border-t border-[#202020] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <a
                        href={currentPost.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#00ff88] hover:underline flex items-center gap-1 font-mono truncate max-w-md"
                      >
                        <ExternalLink size={13} className="shrink-0" />
                        {currentPost.url}
                      </a>

                      <div className="flex items-center gap-3 text-[#777777]">
                        <span className="flex items-center gap-1.5 text-xs text-rose-400">
                          <Heart size={14} className="fill-rose-500" />
                          {currentPost.likes_count || 58}
                        </span>
                        <span className="text-amber-400" title="Comments">
                          <MessageSquare size={14} />
                        </span>
                        <span className="hover:text-red-400 transition" title="Report">
                          <Flag size={13} />
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Action: Green "Show Next Post" Button after 10s */}
                  <div className="p-4 bg-[#0e0e0e] border-t border-[#202020] flex items-center justify-between">
                    <span className="text-xs text-zinc-400">
                      {canProceedNext
                        ? "10s completed! Click next to advance & search for coins:"
                        : `Please view for ${viewSecondsLeft} more seconds`}
                    </span>

                    <Button
                      onClick={handleShowNextPost}
                      disabled={!canProceedNext || recordingView}
                      className={`h-11 px-6 font-extrabold text-xs rounded-xl shadow-lg transition duration-200 cursor-pointer ${
                        canProceedNext
                          ? "bg-[#00ff88] text-black hover:bg-[#00dd77] shadow-[#00ff88]/20 animate-bounce"
                          : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                      }`}
                    >
                      {recordingView ? "Processing..." : "Show Next Post →"}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 2: POSTS MANAGEMENT (Screenshot 1 Replication) */}
        {activeTab === "my-links" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">Posts</h2>
                <p className="text-xs text-[#888888] mt-0.5">
                  Manage your active discover campaigns, review conversion metrics and geographic distribution.
                </p>
              </div>

              <Button
                onClick={() => setIsPromoteOpen(true)}
                className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-10 px-4 rounded-xl shadow-lg shadow-[#00ff88]/20 flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle size={15} /> + Create Post
              </Button>
            </div>

            {myPostsLoading ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-44 rounded-2xl bg-[#141414] border border-[#262626] animate-pulse" />
                ))}
              </div>
            ) : myPosts.length === 0 ? (
              <div className="rounded-2xl bg-[#141414] border border-[#262626] p-12 text-center space-y-3">
                <Compass size={40} className="text-[#00ff88]/50 mx-auto" />
                <h3 className="text-base font-bold text-white">You haven't created any posts yet</h3>
                <p className="text-xs text-[#888888] max-w-sm mx-auto">
                  Launch your first traffic exchange campaign and target members worldwide or by country.
                </p>
                <Button
                  onClick={() => setIsPromoteOpen(true)}
                  className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold text-xs rounded-xl h-9 px-4 cursor-pointer"
                >
                  + Create Post
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {myPosts.map((p) => {
                  const isActive = p.status === "active";
                  return (
                    <div
                      key={p.id}
                      className="bg-[#141414] border border-[#262626] rounded-2xl p-5 shadow-sm space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#202020] pb-3">
                        <div className="space-y-1">
                          <h3 className="text-base font-black text-white flex items-center gap-2">
                            {p.title}
                            <span className="text-[10px] text-[#888888] font-normal">• September 28, 2026</span>
                          </h3>
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-[#00ff88] hover:underline flex items-center gap-1 font-mono"
                          >
                            <ExternalLink size={11} /> {p.url}
                          </a>
                        </div>

                        {/* Active / Inactive Toggle Switch */}
                        <div className="flex items-center gap-2.5">
                          <span className={`text-xs font-bold uppercase ${isActive ? "text-[#00ff88]" : "text-zinc-500"}`}>
                            {isActive ? "Active" : "Inactive"}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch(`/api/discover/my-posts/${p.id}/toggle`, {
                                method: "PATCH",
                                credentials: "include",
                              });
                              if (res.ok) fetchMyPosts();
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              isActive ? "bg-[#00ff88]" : "bg-zinc-700"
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
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 py-2 bg-[#0e0e0e] border border-[#1f1f1f] rounded-xl p-3">
                        <div>
                          <span className="text-[10px] text-[#888888] uppercase block font-semibold">24 Hours</span>
                          <span className="text-xs font-bold text-white">
                            {p.views_24h || 14} views / {p.clicks_24h || 3} clicks
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] text-[#888888] uppercase block font-semibold">7 Days</span>
                          <span className="text-xs font-bold text-white">
                            {p.views_7d || 88} views / {p.clicks_7d || 17} clicks
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] text-[#888888] uppercase block font-semibold">Total Views</span>
                          <span className="text-xs font-bold text-white">
                            {p.views_count || 142} views
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] text-[#888888] uppercase block font-semibold">Spent</span>
                          <span className="text-xs font-bold text-amber-400">
                            {(p.spent_coins || 120).toLocaleString()} Coins
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] text-[#888888] uppercase block font-semibold">Avg. CPI / CPC</span>
                          <span className="text-xs font-bold text-zinc-300">
                            ${p.avg_cpi || "0.02"} / ${p.avg_cpc || "0.05"}
                          </span>
                        </div>

                        <div className="col-span-2 sm:col-span-2 lg:col-span-1">
                          <span className="text-[10px] text-[#888888] uppercase block font-semibold">Geo Stats (Top 3)</span>
                          <span className="text-[10px] font-medium text-[#00ff88] truncate block" title={p.top_geo_stats || "Nigeria: 45%, USA: 32%, Ghana: 15%"}>
                            {p.top_geo_stats || "Nigeria: 45%, USA: 32%, Ghana: 15%"}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a1a1a] border border-[#262626] text-xs font-bold text-rose-400">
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
                            className="p-2 rounded-xl bg-[#1a1a1a] border border-[#262626] text-zinc-300 hover:text-white transition cursor-pointer"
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
                              });
                              fetchMyPosts();
                            }}
                            className="p-2 rounded-xl bg-[#1a1a1a] border border-[#262626] text-zinc-300 hover:text-white transition cursor-pointer"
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
                                });
                                fetchMyPosts();
                              }
                            }}
                            className="p-2 rounded-xl bg-[#1a1a1a] border border-[#262626] text-rose-400 hover:text-rose-300 transition cursor-pointer"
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

        {/* MODAL: CELEBRATION WHEN COINS ARE DISCOVERED */}
        {celebrationData.show && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in zoom-in-95 duration-200">
            <div className="bg-[#141414] border-2 border-[#00ff88] rounded-3xl w-full max-w-md p-6 text-center space-y-5 relative shadow-[0_0_50px_rgba(0,255,136,0.3)]">
              <div className="h-16 w-16 mx-auto rounded-2xl bg-[#00ff88]/20 border border-[#00ff88]/40 flex items-center justify-center text-[#00ff88] shadow-lg animate-bounce">
                <PartyPopper size={36} />
              </div>

              <div>
                <span className="text-xs font-black uppercase tracking-widest text-[#00ff88] block">
                  🎉 Discovery Jackpot!
                </span>
                <h2 className="text-2xl font-black text-white mt-1">
                  You found coins!
                </h2>
                <div className="text-3xl font-black text-amber-300 mt-2 flex items-center justify-center gap-2">
                  <Coins size={30} className="text-amber-400" />
                  +{celebrationData.coinsWon} Coins
                </div>
                <p className="text-xs text-zinc-400 mt-1">
                  {celebrationData.coinsWon} coins have been added to your Discover wallet!
                </p>
              </div>

              <div className="bg-[#1a1a1a] border border-[#262626] rounded-xl p-3 text-xs space-y-1 text-left">
                <div className="flex justify-between text-zinc-300">
                  <span>Base Discovery Reward:</span>
                  <span className="font-bold text-white">+{celebrationData.baseCoins} coins</span>
                </div>
                <div className="flex justify-between text-amber-400">
                  <span>Activity Streak Bonus (+2% & +1 coin):</span>
                  <span className="font-bold">+{celebrationData.streakBonus} coins</span>
                </div>
                <div className="flex justify-between border-t border-[#333] pt-1 text-[#00ff88] font-bold">
                  <span>Total Credited:</span>
                  <span>+{celebrationData.coinsWon} coins</span>
                </div>
              </div>

              <Button
                onClick={() => setCelebrationData({ show: false, coinsWon: 0, baseCoins: 0, streakBonus: 0 })}
                className="w-full bg-[#00ff88] text-black hover:bg-[#00dd77] font-black text-xs h-11 rounded-xl shadow-lg shadow-[#00ff88]/20 cursor-pointer"
              >
                Continue Earning from Discover
              </Button>
            </div>
          </div>
        )}

        {/* MODAL: CREATE POST WITH DRAG & DROP PICTURE UPLOADS */}
        {isPromoteOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-[#141414] border border-[#262626] rounded-2xl w-full max-w-lg p-6 space-y-4 relative shadow-2xl max-h-[90vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setIsPromoteOpen(false)}
                className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white transition cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
                  <PlusCircle size={20} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Promote Your Link</h3>
                  <p className="text-xs text-[#888888]">Target verified members and exchange traffic</p>
                </div>
              </div>

              <form onSubmit={handlePromoteSubmit} className="space-y-3.5">
                {/* Title */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">Campaign Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Master Solana DeFi Yields or CashApp $15 Bonus"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    className="w-full bg-[#111111] border border-[#262626] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00ff88]"
                  />
                </div>

                {/* Description (Textarea) */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">Description</label>
                  <textarea
                    rows={3}
                    placeholder="Write anything you want users to know about this offer..."
                    value={promoDescription}
                    onChange={(e) => setPromoDescription(e.target.value)}
                    className="w-full bg-[#111111] border border-[#262626] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00ff88]"
                  />
                </div>

                {/* Upload Pictures (Drag & Drop, Multiple, Preview) */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">Upload Pictures</label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-[#2b2b2b] hover:border-[#00ff88] rounded-xl p-4 text-center cursor-pointer bg-[#0e0e0e] transition"
                  >
                    <Upload size={22} className="mx-auto text-zinc-400 mb-1" />
                    <span className="text-xs text-zinc-300 font-bold block">
                      Click to upload pictures or drag and drop
                    </span>
                    <span className="text-[10px] text-zinc-500">PNG, JPG, WEBP (multiple allowed)</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </div>

                  {/* Previews */}
                  {uploadedImages.length > 0 && (
                    <div className="grid grid-cols-4 gap-2 pt-2">
                      {uploadedImages.map((img, idx) => (
                        <div key={idx} className="relative aspect-video rounded-lg overflow-hidden border border-[#333]">
                          <img src={img} alt="preview" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setUploadedImages((prev) => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 bg-black/80 rounded-full p-0.5 text-zinc-300 hover:text-white"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Target URL */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300">Link URL (https://...)</label>
                  <input
                    type="url"
                    required
                    placeholder="https://yourwebsite.com/ref"
                    value={promoUrl}
                    onChange={(e) => setPromoUrl(e.target.value)}
                    className="w-full bg-[#111111] border border-[#262626] rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#00ff88]"
                  />
                </div>

                {/* Category & Country Targeting */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300">Category</label>
                    <select
                      value={promoCategory}
                      onChange={(e) => setPromoCategory(e.target.value)}
                      className="w-full bg-[#111111] border border-[#262626] rounded-xl px-3 py-2 text-xs text-zinc-300 outline-none focus:border-[#00ff88]"
                    >
                      {CATEGORIES.filter((c) => c !== "All").map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300">Country Targeting</label>
                    <select
                      value={targetCountry}
                      onChange={(e) => setTargetCountry(e.target.value)}
                      className="w-full bg-[#111111] border border-[#262626] rounded-xl px-3 py-2 text-xs text-zinc-300 outline-none focus:border-[#00ff88]"
                    >
                      <option value="Worldwide / All Countries">🌍 Worldwide / All Countries</option>
                      <option value="Nigeria">🇳🇬 Nigeria</option>
                      <option value="United States">🇺🇸 United States</option>
                      <option value="United Kingdom">🇬🇧 United Kingdom</option>
                      <option value="Canada">🇨🇦 Canada</option>
                      <option value="Germany">🇩🇪 Germany</option>
                      <option value="Ghana">🇬🇭 Ghana</option>
                      <option value="Kenya">🇰🇪 Kenya</option>
                      <option value="South Africa">🇿🇦 South Africa</option>
                      <option value="India">🇮🇳 India</option>
                    </select>
                  </div>
                </div>

                {/* Coins Budget */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-bold text-zinc-300">Coins to Spend (Budget)</label>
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
                    className="w-full bg-[#111111] border border-[#262626] rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#00ff88]"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submittingPromo}
                  className="w-full bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-11 rounded-xl shadow-lg shadow-[#00ff88]/20 cursor-pointer"
                >
                  {submittingPromo ? "Launching..." : "Launch Campaign Now"}
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: 1-CLICK CONVERT FROM ADVERTISING WALLET */}
        {isConvertOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-[#141414] border border-[#262626] rounded-2xl w-full max-w-md p-6 space-y-5 relative shadow-2xl">
              <button
                type="button"
                onClick={() => setIsConvertOpen(false)}
                className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white transition cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
                  <Wallet size={20} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Convert Advertising Wallet</h3>
                  <p className="text-xs text-[#888888]">1-click debit to buy Discover Coins</p>
                </div>
              </div>

              <div className="bg-[#1a1a1a] border border-[#262626] rounded-xl p-3.5 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[10px] text-[#777777] block uppercase font-bold">Guaranteed Rate</span>
                  <span className="font-extrabold text-[#00ff88]">$1.00 = 17,000 Discover Coins</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-[#777777] block uppercase font-bold">Ad Wallet Balance</span>
                  <span className="font-extrabold text-white">
                    ${(status?.advertisingWallet ?? 0).toFixed(2)}
                  </span>
                </div>
              </div>

              <form onSubmit={handleConvertBalance} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-300">Amount in USD ($)</label>
                  <input
                    type="number"
                    step="0.10"
                    min="0.10"
                    value={convertAmountUsd}
                    onChange={(e) => setConvertAmountUsd(e.target.value)}
                    className="w-full bg-[#111111] border border-[#262626] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#00ff88]"
                  />
                  <div className="text-[11px] text-zinc-400 flex items-center justify-between pt-1">
                    <span>You will receive:</span>
                    <span className="font-extrabold text-amber-300">
                      {Math.round((parseFloat(convertAmountUsd) || 0) * 17000).toLocaleString()} Coins
                    </span>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={converting}
                  className="w-full bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-11 rounded-xl shadow-lg shadow-[#00ff88]/20 cursor-pointer"
                >
                  {converting ? "Converting..." : "1-Click Convert to Discover Coins"}
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: WITHDRAW 3-WEEKS COUNTDOWN */}
        {isWithdrawOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-[#141414] border border-[#262626] rounded-3xl w-full max-w-md p-6 text-center space-y-5 relative shadow-2xl">
              <button
                type="button"
                onClick={() => setIsWithdrawOpen(false)}
                className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white transition cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="h-14 w-14 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Clock size={28} />
              </div>

              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                  Withdrawal Coming Soon
                </span>
                <h3 className="text-xl font-black text-white mt-2">Discover Cashout Vault</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Discover withdrawals unlock at the official exchange rate of $1 = 17,000 Coins.
                </p>
              </div>

              <div className="bg-[#0e0e0e] border border-[#262626] rounded-2xl p-4">
                <span className="text-[10px] font-bold text-[#888888] uppercase block mb-2">
                  Withdraw unlocks in:
                </span>
                <div className="grid grid-cols-4 gap-2 font-mono">
                  <div className="bg-[#1a1a1a] rounded-xl p-2 border border-[#2a2a2a]">
                    <span className="text-xl font-black text-white block">
                      {String(withdrawCountdown.days).padStart(2, "0")}d
                    </span>
                    <span className="text-[9px] text-zinc-500 uppercase">Days</span>
                  </div>
                  <div className="bg-[#1a1a1a] rounded-xl p-2 border border-[#2a2a2a]">
                    <span className="text-xl font-black text-white block">
                      {String(withdrawCountdown.hours).padStart(2, "0")}h
                    </span>
                    <span className="text-[9px] text-zinc-500 uppercase">Hours</span>
                  </div>
                  <div className="bg-[#1a1a1a] rounded-xl p-2 border border-[#2a2a2a]">
                    <span className="text-xl font-black text-white block">
                      {String(withdrawCountdown.minutes).padStart(2, "0")}m
                    </span>
                    <span className="text-[9px] text-zinc-500 uppercase">Minutes</span>
                  </div>
                  <div className="bg-[#1a1a1a] rounded-xl p-2 border border-[#2a2a2a]">
                    <span className="text-xl font-black text-[#00ff88] block">
                      {String(withdrawCountdown.seconds).padStart(2, "0")}s
                    </span>
                    <span className="text-[9px] text-zinc-500 uppercase">Seconds</span>
                  </div>
                </div>
              </div>

              <Button
                onClick={() => setIsWithdrawOpen(false)}
                className="w-full bg-[#1a1a1a] hover:bg-[#252525] border border-[#262626] text-white font-bold text-xs h-10 rounded-xl cursor-pointer"
              >
                Close & Keep Earning Coins
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
