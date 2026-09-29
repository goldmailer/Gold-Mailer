import { AdUnit } from "@/components/AdUnit";
import { useState, useEffect, useRef, useMemo } from "react";
import { Link } from "wouter";
import {
  Info,
  Smile,
  Wand2,
  Image as ImageIcon,
  Compass,
  Sparkles,
  Coins,
  Clock,
  ExternalLink,
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  Lock,
  Crown,
  Search,
  Check,
  RefreshCw,
  X,
  Eye,
  Layers,
  Globe,
  Trash2,
  Zap,
  TrendingUp,
  Share2,
  ChevronDown,
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { DISCOVER_COUNTRIES } from "@/lib/all-countries";

interface DiscoverPost {
  id: number;
  user_id: number;
  title: string;
  url: string;
  category: string;
  description: string | null;
  reward_coins: number;
  remaining_coins: number;
  views_count: number;
  created_at: string;
  first_name?: string;
  avatar_url?: string | null;
  viewed_today?: boolean;
  country?: string;
  boost_coins?: number;
}

interface DiscoverStatus {
  userId: number;
  balance: number;
  coins: number;
  isPremium: boolean;
  inTrial: boolean;
  canAccess: boolean;
  trialEndsAt: string;
  hoursLeft: number;
  daysLeft: number;
}

const CATEGORIES = [
  "All",
  "Referral Programs",
  "Websites & Blogs",
  "Crypto & Web3",
  "YouTube & Videos",
  "Social Media",
  "Apps & Software",
  "General",
];

export default function Discover() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [status, setStatus] = useState<DiscoverStatus | null>(null);
  const [posts, setPosts] = useState<DiscoverPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [feedCountryFilter, setFeedCountryFilter] = useState("All");
  const [minCoinFilter, setMinCoinFilter] = useState("");
  const [activeTab, setActiveTab] = useState<"browse" | "my-links">("browse");
  const [myPosts, setMyPosts] = useState<DiscoverPost[]>([]);
  const [myPostsLoading, setMyPostsLoading] = useState(false);

  // Promote Modal & ScaleUp Post Creator State
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [businessOffer, setBusinessOffer] = useState("");
  const [postImageName, setPostImageName] = useState("No file chosen");
  const [imageDestUrl, setImageDestUrl] = useState("");
  const [targetCountry, setTargetCountry] = useState("Worldwide / All Countries");
  const [countrySearch, setCountrySearch] = useState("");
  const [coinsToSpend, setCoinsToSpend] = useState<number | string>(50);
  const promoBudget = parseInt(String(coinsToSpend), 10) || 50;
  const [cpiCoins, setCpiCoins] = useState(10);
  const [dailyLimit, setDailyLimit] = useState("No limit set");
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [postReferenceName, setPostReferenceName] = useState("");
  const [runAfterValidation, setRunAfterValidation] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [promoTitle, setPromoTitle] = useState("");
  const [promoUrl, setPromoUrl] = useState("");
  const [promoCategory, setPromoCategory] = useState("Referral Programs");
  const [promoDescription, setPromoDescription] = useState("");
  const [submittingPromo, setSubmittingPromo] = useState(false);

  // 10-Second Viewing Modal
  const [viewingPost, setViewingPost] = useState<DiscoverPost | null>(null);
  const [viewSecondsLeft, setViewSecondsLeft] = useState(10);
  const [hasClaimed, setHasClaimed] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Unlock Paywall State
  // Upgrade discover removed

  // Fetch Discover Status
  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/discover/status", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
        return data;
      }
    } catch (e) {
      console.error("Status fetch error", e);
    }
    return null;
  };

  // Fetch Posts
  const fetchPosts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== "All") params.append("category", selectedCategory);
      if (searchQuery.trim()) params.append("search", searchQuery.trim());

      const res = await fetch(`/api/discover/posts?${params.toString()}`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts || []);
        if (data.userCoins !== undefined && status) {
          setStatus((prev) => prev ? { ...prev, coins: data.userCoins } : null);
        }
      } else if (res.status === 403) {
        // Trial expired
        const data = await res.json();
        if (data.trialExpired) {
          setStatus((prev) => prev ? { ...prev, canAccess: false, inTrial: false } : null);
        }
      }
    } catch (e) {
      console.error("Posts fetch error", e);
    } finally {
      setLoading(false);
    }
  };

  // Fetch My Promoted Links
  const fetchMyPosts = async () => {
    setMyPostsLoading(true);
    try {
      const res = await fetch("/api/discover/my-posts", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setMyPosts(data.posts || []);
      }
    } catch (e) {
      console.error("My posts error", e);
    } finally {
      setMyPostsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus().then((s) => {
      if (s?.canAccess) {
        fetchPosts();
      } else {
        setLoading(false);
      }
    });
  }, [selectedCategory]);

  useEffect(() => {
    if (activeTab === "my-links") {
      fetchMyPosts();
    }
  }, [activeTab]);

  // Handle 10-Second Viewing Timer
  const startViewing = (post: DiscoverPost) => {
    setViewingPost(post);
    setViewSecondsLeft(10);
    setHasClaimed(false);
    setClaiming(false);

    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      setViewSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          claimReward(post);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const closeViewer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setViewingPost(null);
  };

  // Claim coins after 10s
  const claimReward = async (post: DiscoverPost) => {
    setClaiming(true);
    try {
      const res = await fetch("/api/discover/view-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ postId: post.id, durationSeconds: 10 }),
      });

      const data = await res.json();
      if (res.ok) {
        setHasClaimed(true);
        toast({
          title: `+${data.coinsEarned} Coins Earned! 🎉`,
          description: "Reward automatically credited to your balance.",
        });
        // Update local user coins
        if (status) {
          setStatus({ ...status, coins: data.newTotalCoins });
        }
        // Mark post as viewed in list
        setPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, viewed_today: true } : p))
        );
      } else {
        toast({
          title: "Claim Failed",
          description: data.error || "Could not claim reward.",
          variant: "destructive",
        });
      }
    } catch (e: any) {
      toast({
        title: "Error",
        description: e.message,
        variant: "destructive",
      });
    } finally {
      setClaiming(false);
    }
  };

  // Submit Promoted Link
  const handlePromoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitle = postReferenceName.trim() || businessOffer.trim().slice(0, 50) || promoTitle.trim() || "Promoted Post";
    const finalUrl = imageDestUrl.trim() || promoUrl.trim() || "https://goldmailer.com";
    const finalDesc = businessOffer.trim() || promoDescription.trim();

    if (!finalTitle && !businessOffer.trim()) {
      toast({ title: "Validation Error", description: "Please enter your business offer or post name.", variant: "destructive" });
      return;
    }
    if (!finalUrl.startsWith("http")) {
      toast({ title: "Validation Error", description: "Please enter a valid image destination URL (https://...).", variant: "destructive" });
      return;
    }

    const spend = parseInt(String(coinsToSpend), 10);
    const userBalance = Number(status?.coins ?? user?.coins ?? 0);
    if (isNaN(spend) || spend < 10) {
      toast({
        title: "Validation Error",
        description: "Coins to spend (for boost) must be at least 10 coins.",
        variant: "destructive",
      });
      return;
    }
    if (spend > userBalance) {
      toast({
        title: "Insufficient Coins",
        description: `You entered ${spend} coins, but your balance is only ${userBalance} coins. Maximum you can spend is ${userBalance} coins.`,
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
          title: finalTitle,
          url: finalUrl,
          category: promoCategory || "General",
          description: finalDesc,
          coinsToSpend: spend,
          boostCoins: spend,
          totalBudgetCoins: spend,
          rewardCoins: cpiCoins || 10,
          country: targetCountry || "Worldwide / All Countries",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          title: "Post Created Successfully! 🚀",
          description: `Post launched with ${spend} coins boost! ${spend} coins deducted.`,
        });
        setIsPromoteOpen(false);
        setBusinessOffer("");
        setPostReferenceName("");
        setImageDestUrl("");
        setPostImageName("No file chosen");
        setPromoTitle("");
        setPromoUrl("");
        setPromoDescription("");
        setCoinsToSpend(50);
        if (status) setStatus({ ...status, coins: data.newCoins });
        fetchPosts();
        if (activeTab === "my-links") fetchMyPosts();
      } else {
        toast({
          title: "Promotion Failed",
          description: data.message || data.error,
          variant: "destructive",
        });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmittingPromo(false);
    }
  };

  // Delete My Promoted Link
  const handleDeletePost = async (id: number) => {
    if (!confirm("Are you sure you want to delete this link? Any unused coins will be refunded.")) return;
    try {
      const res = await fetch(`/api/discover/my-posts/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          title: "Link Removed",
          description: `Refunded ${data.refundedCoins || 0} unused coins to your balance.`,
        });
        fetchMyPosts();
        fetchStatus();
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };


  const filteredPosts = posts.filter((post) => {
    if (selectedCategory !== "All" && post.category !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match = post.title.toLowerCase().includes(q) || (post.description && post.description.toLowerCase().includes(q));
      if (!match) return false;
    }
    if (minCoinFilter && Number(minCoinFilter) > 0) {
      if (post.reward_coins < Number(minCoinFilter)) return false;
    }
    return true;
  });

  return (
    <div className="flex min-h-screen bg-[#0a0a0a] text-white">
      <Sidebar />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Sponsored Small Banner Ad (Allowed on Discovery Page) */}
        <div className="w-full">
          <AdUnit placement="general" zoneId={import.meta.env.VITE_MONETAG_ZONE_DASHBOARD || "284730"} label="Sponsored" />
        </div>

        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#141414] border border-[#262626] rounded-2xl p-5 shadow-lg">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88]">
                <Compass size={22} />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                  Discover & Traffic Exchange
                </h1>
                <p className="text-xs text-[#888888] mt-0.5">
                  Promote your links to real users. Earn coins viewing other posts (10-second timer).
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Coins Balance */}
            <div className="px-3.5 py-2 rounded-xl bg-[#1a1a1a] border border-[#262626] flex items-center gap-2 shadow-inner">
              <Coins size={16} className="text-amber-400" />
              <div>
                <span className="text-[10px] text-[#888888] block font-bold uppercase">Your Coins</span>
                <span className="text-sm font-black text-amber-300 tabular-nums">
                  {status?.coins ?? user?.coins ?? 0} Coins
                </span>
              </div>
            </div>

            {/* Promote Link Button */}
            <Button
              onClick={() => setIsPromoteOpen(true)}
              className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-extrabold text-xs h-10 px-4 rounded-xl shadow-lg shadow-[#00ff88]/20 flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle size={15} /> Promote Your Link
            </Button>
          </div>
        </div>

        {/* MAIN FEED CONTENT (Rendered when canAccess is true) */}
        {(!status || status.canAccess) && (
          <div className="space-y-6">
            {/* View Switcher: Browse vs My Promoted Links */}
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("browse")}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                    activeTab === "browse"
                      ? "bg-[#00ff88] text-black"
                      : "text-[#888888] hover:text-white hover:bg-[#1a1a1a]"
                  }`}
                >
                  Browse Promoted Links ({posts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("my-links")}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                    activeTab === "my-links"
                      ? "bg-[#00ff88] text-black"
                      : "text-[#888888] hover:text-white hover:bg-[#1a1a1a]"
                  }`}
                >
                  My Promoted Links
                </button>
              </div>

              {activeTab === "browse" && (
                <button
                  type="button"
                  onClick={fetchPosts}
                  className="p-2 rounded-xl bg-[#141414] border border-[#262626] text-[#888888] hover:text-white transition"
                  title="Refresh Posts"
                >
                  <RefreshCw size={14} />
                </button>
              )}
            </div>

            {/* BROWSE TAB */}
            {activeTab === "browse" && (
              <div id="discover-feed" className="space-y-4">
                {/* Search & Categories Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888888]" size={14} />
                    <input
                      type="text"
                      placeholder="Search links, offers, channels..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && fetchPosts()}
                      className="w-full bg-[#141414] border border-[#262626] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00ff88] transition"
                    />
                  </div>

                  {/* Country Dropdown Filter */}
                  <div className="w-full sm:w-44">
                    <select
                      value={feedCountryFilter}
                      onChange={(e) => setFeedCountryFilter(e.target.value)}
                      className="w-full bg-[#141414] border border-[#262626] rounded-xl px-3 py-2 text-xs text-zinc-300 outline-none focus:border-[#00ff88] cursor-pointer"
                    >
                      <option value="All">🌍 All Countries</option>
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

                  {/* Coin Limit Typ-in Filter */}
                  <div className="flex items-center gap-1.5 bg-[#141414] border border-[#262626] rounded-xl px-3 py-1.5 w-full sm:w-36">
                    <Coins size={14} className="text-amber-400 shrink-0" />
                    <input
                      type="number"
                      min="0"
                      placeholder="Min coins..."
                      value={minCoinFilter}
                      onChange={(e) => setMinCoinFilter(e.target.value)}
                      className="w-full bg-transparent text-xs text-white placeholder-zinc-500 outline-none font-mono"
                    />
                  </div>
                </div>

                {/* Categories Pills */}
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

                {/* Feed Cards Grid */}
                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                      <div key={i} className="h-40 rounded-2xl bg-[#141414] border border-[#262626] animate-pulse" />
                    ))}
                  </div>
                ) : posts.length === 0 ? (
                  <div className="rounded-2xl bg-[#141414] border border-[#262626] p-10 text-center space-y-3">
                    <Globe size={36} className="text-[#00ff88]/50 mx-auto" />
                    <h3 className="text-base font-bold text-white">No promoted links found in this category</h3>
                    <p className="text-xs text-[#888888] max-w-sm mx-auto">
                      Be the first to promote your link here and receive high-intent visits from active members!
                    </p>
                    <Button
                      size="sm"
                      onClick={() => setIsPromoteOpen(true)}
                      className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold text-xs rounded-xl h-8 px-4"
                    >
                      Promote Your Link Now
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {filteredPosts.map((post) => {
                      const hostname = (() => {
                        try {
                          return new URL(post.url).hostname;
                        } catch {
                          return post.url;
                        }
                      })();

                      return (
                        <div
                          key={post.id}
                          className="group relative rounded-2xl border border-[#262626] bg-[#141414] p-4 hover:border-[#00ff88]/40 transition-all duration-200 flex flex-col justify-between shadow-sm"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#888888] bg-[#1a1a1a] border border-[#262626] px-2 py-0.5 rounded">
                                {post.category}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#00ff88] bg-[#00ff88]/10 border border-[#00ff88]/30 px-2 py-0.5 rounded-full">
                                <Coins size={11} className="text-amber-400" /> +{post.reward_coins} Coins
                              </span>
                            </div>

                            <h3 className="font-bold text-white text-sm line-clamp-1 group-hover:text-[#00ff88] transition-colors">
                              {post.title}
                            </h3>

                            <p className="text-[11px] text-[#888888] font-mono truncate mt-0.5 flex items-center gap-1">
                              <Globe size={11} className="text-zinc-500" /> {hostname}
                            </p>

                            {post.description && (
                              <p className="text-xs text-[#a0a0a0] mt-2 line-clamp-2 leading-relaxed">
                                {post.description}
                              </p>
                            )}

                            <div className="flex items-center justify-between text-[11px] border-t border-[#222222] pt-2 mt-3 text-[#777777]">
                              <span className="flex items-center gap-1">
                                <Clock size={11} className="text-[#00ff88]" /> 10-sec view
                              </span>
                              <span>
                                {Math.floor(post.remaining_coins / post.reward_coins)} views left
                              </span>
                            </div>
                          </div>

                          <div className="pt-3">
                            {post.viewed_today ? (
                              <div className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-zinc-400">
                                <Check size={14} className="text-[#00ff88]" /> Viewed Today (+{post.reward_coins} credited)
                              </div>
                            ) : post.user_id === user?.id ? (
                              <div className="w-full text-center py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-zinc-400">
                                Your Promoted Post
                              </div>
                            ) : (
                              <Button
                                onClick={() => startViewing(post)}
                                className="w-full bg-[#00ff88] text-black hover:bg-[#00dd77] font-black text-xs h-9 rounded-xl shadow cursor-pointer flex items-center justify-center gap-1.5"
                              >
                                <Eye size={13} /> View & Earn {post.reward_coins} Coins
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* MY PROMOTED LINKS TAB */}
            {activeTab === "my-links" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Your Active & Completed Campaigns</h3>
                  <Button
                    size="sm"
                    onClick={() => setIsPromoteOpen(true)}
                    className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold text-xs h-8 px-3 rounded-lg"
                  >
                    + New Campaign
                  </Button>
                </div>

                {myPostsLoading ? (
                  <div className="h-32 bg-[#141414] border border-[#262626] rounded-2xl animate-pulse" />
                ) : myPosts.length === 0 ? (
                  <div className="bg-[#141414] border border-[#262626] rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm font-bold text-white">You haven't promoted any links yet</p>
                    <p className="text-xs text-[#888888] max-w-sm mx-auto">
                      Spend your earned coins to drive high-retention 10-second views to your site, channel, or referral link!
                    </p>
                    <Button
                      size="sm"
                      onClick={() => setIsPromoteOpen(true)}
                      className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold text-xs rounded-xl h-8 px-4"
                    >
                      Promote Your First Link
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {myPosts.map((p) => (
                      <div
                        key={p.id}
                        className="bg-[#141414] border border-[#262626] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] uppercase font-bold text-[#888888] bg-[#1a1a1a] px-2 py-0.5 rounded">
                              {p.category}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                p.status === "active"
                                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                  : "bg-zinc-800 text-zinc-400"
                              }`}
                            >
                              {p.status.toUpperCase()}
                            </span>
                          </div>
                          <h4 className="font-bold text-white text-sm truncate">{p.title}</h4>
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-[#00ff88] hover:underline flex items-center gap-1 font-mono mt-0.5"
                          >
                            {p.url} <ExternalLink size={11} />
                          </a>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right">
                            <span className="text-[10px] uppercase text-[#888888] block font-bold">Views Delivered</span>
                            <span className="font-black text-white text-sm tabular-nums">{p.views_count} views</span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] uppercase text-[#888888] block font-bold">Remaining</span>
                            <span className="font-black text-amber-400 text-sm tabular-nums">
                              {p.remaining_coins} coins
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeletePost(p.id)}
                            className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 transition cursor-pointer"
                            title="Delete campaign and refund unused coins"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* 10-SECOND VIEWING MODAL */}
      {viewingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 animate-in fade-in duration-150">
          <div className="relative flex h-[94vh] w-full max-w-5xl flex-col rounded-2xl border border-white/15 bg-[#121212] shadow-2xl overflow-hidden">
            {/* Top Bar with Timer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/10 bg-[#181818] px-4 py-3 gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] font-bold text-xs shrink-0">
                  <Compass size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">{viewingPost.title}</h3>
                  <a
                    href={viewingPost.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-[#00ff88] hover:underline flex items-center gap-1 font-mono truncate"
                  >
                    {viewingPost.url} <ExternalLink size={10} />
                  </a>
                </div>
              </div>

              {/* Timer Progress Indicator */}
              <div className="flex items-center gap-3 shrink-0">
                {hasClaimed ? (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs font-black animate-bounce">
                    <CheckCircle2 size={16} />
                    <span>+{viewingPost.reward_coins} Coins Claimed!</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0a0a0a] border border-[#262626]">
                    <div className="relative flex items-center justify-center w-7 h-7">
                      <Clock size={16} className="text-[#00ff88] animate-spin" />
                    </div>
                    <div>
                      <span className="text-[10px] text-[#888888] block font-bold uppercase leading-none">
                        Reward Timer
                      </span>
                      <span className="text-xs font-black text-white tabular-nums">
                        {viewSecondsLeft > 0 ? `${viewSecondsLeft} seconds remaining` : "Claiming..."}
                      </span>
                    </div>
                  </div>
                )}

                <a
                  href={viewingPost.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition"
                >
                  <ExternalLink size={13} /> Visit Site
                </a>

                <button
                  type="button"
                  onClick={closeViewer}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Linear Progress Bar for 10s */}
            <div className="h-1.5 w-full bg-[#1a1a1a]">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-[#00ff88] transition-all duration-1000 ease-linear"
                style={{ width: `${((10 - viewSecondsLeft) / 10) * 100}%` }}
              />
            </div>

            {/* Iframe Preview Container */}
            <div className="relative flex-1 w-full bg-[#0a0a0a]">
              <iframe
                src={viewingPost.url}
                title={viewingPost.title}
                className="h-full w-full border-0 bg-white"
                sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
              />
            </div>
          </div>
        </div>
      )}

      {/* PROMOTE / MODIFY POST MODAL (ScaleUp exact style) */}
      {isPromoteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg my-auto rounded-3xl border border-[#1e293b] bg-[#0c1524] p-5 sm:p-6 shadow-2xl space-y-4 text-white">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#facc15] uppercase tracking-wider">
                  Create / Modify Post
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsPromoteOpen(false)}
                className="text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handlePromoteSubmit} className="space-y-4">
              {/* 1. Share business offer textarea card */}
              <div className="rounded-2xl bg-[#111f35] border border-[#1e2e48] p-3.5 focus-within:border-yellow-400/70 transition-colors">
                <textarea
                  rows={4}
                  required
                  placeholder="Share your business offer or anything you want..."
                  value={businessOffer}
                  onChange={(e) => setBusinessOffer(e.target.value)}
                  className="w-full bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none resize-none leading-relaxed"
                />
                <div className="flex items-center justify-between pt-2 border-t border-slate-700/40 text-slate-400">
                  <div className="w-4 h-4 rounded-full border-2 border-slate-600 border-t-transparent animate-spin opacity-40" />
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBusinessOffer((prev) => prev + " 🚀")}
                      className="hover:text-yellow-400 transition"
                      title="Add Emoji"
                    >
                      <Smile size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!businessOffer) {
                          setBusinessOffer("Exclusive offer: Check out this high-converting promotion today!");
                        } else {
                          setBusinessOffer((prev) => prev + " (Verified Offer)");
                        }
                      }}
                      className="hover:text-yellow-400 transition"
                      title="AI Assist"
                    >
                      <Wand2 size={18} />
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Add Image (optional) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-200">
                  Add Image (optional)
                </label>
                <div className="flex items-center gap-3 rounded-xl bg-[#111f35] border border-[#1e2e48] px-2 py-1.5">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setPostImageName(file.name);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-lg bg-[#facc15] hover:bg-[#eab308] text-black font-extrabold text-xs transition active:scale-95 shadow-sm"
                  >
                    Choose File
                  </button>
                  <span className="text-xs text-slate-400 truncate max-w-[220px]">
                    {postImageName}
                  </span>
                </div>
              </div>

              {/* 3. Image Destination Link (optional) */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-200">
                  <span>Image Destination Link (optional)</span>
                  <Info size={13} className="text-slate-400" />
                </div>
                <input
                  type="url"
                  placeholder="https://..."
                  value={imageDestUrl}
                  onChange={(e) => setImageDestUrl(e.target.value)}
                  className="w-full rounded-xl bg-[#111f35] border border-[#1e2e48] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400 font-mono"
                />
              </div>

              {/* 4. Coins to spend (for boost) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Coins size={14} className="text-yellow-400" />
                    <span>Coins to spend (for boost)</span>
                  </div>
                  <span className="text-[11px] text-zinc-400 font-mono">
                    Balance: <strong className="text-yellow-400">{Number(status?.coins ?? user?.coins ?? 0)}</strong> coins
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min="10"
                    max={Number(status?.coins ?? user?.coins ?? 0)}
                    placeholder="e.g. 50"
                    value={coinsToSpend}
                    onChange={(e) => setCoinsToSpend(e.target.value)}
                    required
                    className="w-full rounded-xl bg-[#111f35] border border-[#1e2e48] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400 font-mono"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCoinsToSpend(Math.min(50, Number(status?.coins ?? user?.coins ?? 0)))}
                      className="px-2 py-0.5 rounded bg-[#1e2e48] hover:bg-yellow-400/20 text-[10px] text-yellow-300 font-mono transition cursor-pointer"
                    >
                      50
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoinsToSpend(Number(status?.coins ?? user?.coins ?? 0))}
                      className="px-2 py-0.5 rounded bg-[#1e2e48] hover:bg-yellow-400/20 text-[10px] text-yellow-300 font-mono transition cursor-pointer"
                    >
                      Max
                    </button>
                  </div>
                </div>
                {Number(coinsToSpend) < 10 && (
                  <p className="text-[11px] text-red-400">Minimum 10 coins required for post boost.</p>
                )}
                {Number(coinsToSpend) > Number(status?.coins ?? user?.coins ?? 0) && (
                  <p className="text-[11px] text-red-400">
                    Insufficient coins. Maximum you can spend is {Number(status?.coins ?? user?.coins ?? 0)} coins.
                  </p>
                )}
              </div>

              {/* 5. Country Targeting Dropdown - ALL 250+ COUNTRIES SEARCHABLE */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Globe size={14} className="text-yellow-400" />
                    <span>Country Targeting</span>
                    <Info size={13} className="text-slate-400" />
                  </div>
                  <span className="text-[10px] text-yellow-400 font-mono truncate max-w-[200px]">
                    Target: {targetCountry}
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search 250+ countries..."
                    value={countrySearch}
                    onChange={(e) => setCountrySearch(e.target.value)}
                    className="w-full rounded-xl bg-[#0d1726] border border-[#1e2e48] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400 mb-1"
                  />
                  <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
                </div>

                <select
                  value={targetCountry}
                  onChange={(e) => setTargetCountry(e.target.value)}
                  className="w-full rounded-xl bg-[#111f35] border border-[#1e2e48] px-3.5 py-2.5 text-xs text-white outline-none focus:border-yellow-400 cursor-pointer"
                  size={countrySearch.trim() ? 5 : 1}
                >
                  <option value="Worldwide / All Countries">🌍 Worldwide / All Countries</option>
                  {DISCOVER_COUNTRIES.filter((c) =>
                    c.name !== "Worldwide / All Countries" &&
                    (!countrySearch.trim() || c.name.toLowerCase().includes(countrySearch.toLowerCase()))
                  ).map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400">
                  Worldwide / All Countries is selected by default.
                </p>
              </div>

              {/* 6. CPI (Cost per Impression) */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-200">
                  <span>CPI (Cost per Impression)</span>
                  <Info size={13} className="text-slate-400" />
                </div>
                <div className="rounded-xl bg-[#14243d] border border-[#1e3456] p-3 w-full sm:w-64 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🪙</span>
                    <span className="text-sm font-black text-white">3 - 30 Coins</span>
                  </div>
                  <p className="text-[10px] text-slate-400">* CPI can change over time</p>
                </div>
              </div>

              {/* 6. Daily Spend Limit (Allow Coin Limit Typ-in) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-200">
                    <span>Daily Coin Limit (Type-in)</span>
                    <Info size={13} className="text-slate-400" />
                  </div>
                  <label className="flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dailyLimit === "No limit set"}
                      onChange={(e) => setDailyLimit(e.target.checked ? "No limit set" : "500 Coins/day")}
                      className="rounded accent-yellow-400"
                    />
                    <span>Unlimited</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="10"
                    step="10"
                    disabled={dailyLimit === "No limit set"}
                    value={dailyLimit === "No limit set" ? "" : (parseInt(dailyLimit.replace(/\D/g, "")) || "")}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDailyLimit(v ? `${v} Coins/day` : "No limit set");
                    }}
                    placeholder={dailyLimit === "No limit set" ? "No limit (unlimited)" : "Type coin limit e.g. 500"}
                    className="flex-1 rounded-xl bg-[#111f35] border border-[#1e2e48] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400 disabled:opacity-40 font-mono"
                  />
                  <div className="flex gap-1 shrink-0">
                    {[100, 250, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDailyLimit(`${preset} Coins/day`)}
                        className="px-2 py-1 rounded-lg bg-[#14243d] border border-[#1e3456] text-[10px] text-yellow-300 hover:bg-yellow-400/20 font-mono transition"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7. Post Name (optional) */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-200">
                  <span>Post Name (optional)</span>
                  <Info size={13} className="text-slate-400" />
                </div>
                <input
                  type="text"
                  placeholder="Enter the post name for your reference."
                  value={postReferenceName}
                  onChange={(e) => setPostReferenceName(e.target.value)}
                  className="w-full rounded-xl bg-[#111f35] border border-[#1e2e48] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>

              {/* 8. Run Post After Validation */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-200">
                  <span>Run Post After Validation</span>
                  <Info size={13} className="text-slate-400" />
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRunAfterValidation(!runAfterValidation)}
                    className={`w-10 h-5 rounded-full transition-colors relative p-0.5 ${
                      runAfterValidation ? "bg-[#10b981]" : "bg-slate-700"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white transition-transform ${
                        runAfterValidation ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                  <span className="text-xs text-slate-300 leading-snug">
                    The post will be automatically launched once approved.
                  </span>
                </div>
              </div>

              {/* Insufficient Coins Warning & Action Options */}
              {(status?.coins ?? user?.coins ?? 0) < promoBudget && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-amber-400 font-bold text-xs">
                    <AlertCircle size={16} />
                    <span>Insufficient Coins to Promote Link</span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    You have <strong className="text-amber-300">{(status?.coins ?? user?.coins ?? 0)} Coins</strong>, but this promotion requires <strong className="text-amber-300">{promoBudget} Coins</strong>. You must deposit funds or view other discover links (10s timer) to earn coins!
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPromoteOpen(false);
                        const el = document.getElementById("discover-feed");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold text-xs transition cursor-pointer shadow-md shadow-[#00ff88]/20"
                    >
                      View Posts to Earn Coins &rarr;
                    </button>
                    <Link
                      href="/deposit"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs border border-zinc-700 transition"
                    >
                      Deposit Funds &rarr;
                    </Link>
                  </div>
                </div>
              )}

              {/* 9. Action Button: Yellow POST Button */}
              <div className="pt-3">
                <button
                  type="submit"
                  disabled={submittingPromo || (status?.coins ?? user?.coins ?? 0) < promoBudget}
                  className="px-8 py-3 rounded-full bg-[#facc15] hover:bg-[#eab308] text-black font-black text-xs uppercase tracking-wider shadow-lg shadow-yellow-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  {submittingPromo ? "Posting..." : "Post"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}