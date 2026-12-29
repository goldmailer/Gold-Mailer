import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link } from "wouter";
import {
  Wallet,
  Users,
  CheckCircle2,
  ArrowUpRight,
  Share2,
  Copy,
  Check,
  Sparkles,
  Home,
  UserCheck,
  ArrowDownCircle,
  ArrowUpCircle,
  Clock,
  ClipboardList,
  ExternalLink,
  ShieldAlert,
  Star,
  Layers,
  RefreshCw,
  X,
  Compass,
  TrendingUp,
  BarChart3,
  Activity,
  Megaphone,
  Coins,
  DollarSign,
  ChevronRight,
  Eye,
  Calendar,
  Zap,
  Plus,
  Briefcase,
  Play,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { getPrimeOfferwallUrl } from "../lib/surveys/prime";
import { Sidebar } from "@/components/Sidebar";
import { NotificationBell } from "@/components/NotificationBell";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";
import { useToast } from "@/hooks/use-toast";
import { AdUnit } from "@/components/AdUnit";
import { Button } from "@/components/ui/button";
import { CreatePostModal } from "@/components/CreatePostModal";

interface DashboardStats {
  balance: number;
  advertisingWallet: number;
  totalDeposited: number;
  totalWithdrawn: number;
  pendingDeposits: number;
  pendingWithdrawals: number;
}

interface ReferralStats {
  referralCode: string | null;
  totalReferrals: number;
  totalEarned: number;
}

interface TransactionItem {
  id: number | string;
  type: string;
  amount: string | number;
  status: string;
  transactionId?: string | null;
  notes?: string | null;
  createdAt?: string;
  date?: string;
}

interface SubmissionItem {
  id: number;
  websiteName: string;
  websiteUrl: string;
  proofText: string;
  status: string;
  earnedAmount: number;
  createdAt: string;
}

interface SurveyCardItem {
  id: string;
  title: string;
  category: string;
  durationMinutes: number;
  payoutUsd: number;
  coins: number;
  rating?: number;
  provider: "Prime Surveys" | "CPX";
  href: string;
}

function safeExtractDateStr(val: any): string {
  if (!val) return "";
  if (typeof val === "string") {
    const m = val.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  try {
    const d = new Date(val);
    if (!isNaN(d.getTime())) {
      return d.toISOString().split("T")[0];
    }
  } catch {}
  return "";
}

export default function Dashboard() {
  const { user, updateUser } = useAuth();
  const { convert: convertCurrency } = useLiveCurrency(user?.country);
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"overview" | "transactions" | "referrals">("overview");
  const [surveyTab, setSurveyTab] = useState<"cpx" | "prime">("cpx");
  const [activeModalProvider, setActiveModalProvider] = useState<{
    id: string;
    name: string;
    iconBg: string;
  } | null>(null);
  const [modalUrl, setModalUrl] = useState<string>("");
  const [iframeLoading, setIframeLoading] = useState(true);

  const isInsideIframe = typeof window !== "undefined" && window.self !== window.top;

  const resolvedSurveyUserId = useMemo(() => {
    if ((user as any)?.uid) return String((user as any).uid);
    if (user?.id) return String(user.id);
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("userId");
      if (saved) return saved;
    }
    return "1";
  }, [user]);

  const primeOfferwallUrl = useMemo(
    () => getPrimeOfferwallUrl(user?.id ?? resolvedSurveyUserId, user?.email || ""),
    [user?.id, user?.email, resolvedSurveyUserId]
  );

  const handleStartProviderSurvey = (provider: {
    id: string;
    name: string;
    iconBg: string;
    getUrl: (uid: string) => string;
  }) => {
    const uid = String(user?.id || resolvedSurveyUserId || 1);
    const url = provider.getUrl(uid);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const closeModal = () => {
    setActiveModalProvider(null);
    setModalUrl("");
  };
  const [copied, setCopied] = useState(false);

  const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
    balance: Number(user?.balance) || 0,
    advertisingWallet: Number((user as any)?.advertisingWallet) || 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    pendingDeposits: 0,
    pendingWithdrawals: 0,
  });

  const [dashboardMode, setDashboardMode] = useState<"earning" | "advertising">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("tasknest_dashboard_mode");
      if (saved === "advertising" || saved === "earning") return saved;
    }
    return "earning";
  });

  useEffect(() => {
    const onModeEvent = (e: any) => {
      const next = e?.detail;
      if (next === "advertising" || next === "earning") {
        setDashboardMode(next);
      }
    };
    window.addEventListener("tasknest-dashboard-mode-change", onModeEvent);
    return () => window.removeEventListener("tasknest-dashboard-mode-change", onModeEvent);
  }, []);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [adCampaignsFilter, setAdCampaignsFilter] = useState<"all" | "task" | "microjob">("all");
  const [advertiserCampaigns, setAdvertiserCampaigns] = useState<any[]>([]);
  const [advertiserLoading, setAdvertiserLoading] = useState(false);

  const fetchAdvertiserData = useCallback(async () => {
    setAdvertiserLoading(true);
    try {
      const res = await fetch("/api/marketplace/my-tasks", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setAdvertiserCampaigns(Array.isArray(data) ? data : []);
      }
    } catch {
      // silently handle
    } finally {
      setAdvertiserLoading(false);
    }
  }, []);

  useEffect(() => {
    if (dashboardMode === "advertising") {
      fetchAdvertiserData();
    }
  }, [dashboardMode, fetchAdvertiserData]);

  const [chartTimeframe, setChartTimeframe] = useState<"7d" | "30d">("7d");
  const [chartMetric, setChartMetric] = useState<"all" | "deposits" | "posts">("all");

  const [referralStats, setReferralStats] = useState<ReferralStats>({
    referralCode: user?.referralCode || null,
    totalReferrals: 0,
    totalEarned: 0,
  });

  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [myPromotedPosts, setMyPromotedPosts] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [primeSurveys, setPrimeSurveys] = useState<SurveyCardItem[]>([]);
  const [cpxSurveys, setCpxSurveys] = useState<SurveyCardItem[]>([]);
  const [activeInlineSurvey, setActiveInlineSurvey] = useState<{
    url: string;
    title: string;
    provider: string;
    coins: number;
  } | null>(null);
  const [inlineLoading, setInlineLoading] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [surveyConfig, setSurveyConfig] = useState<{
    offerwalls?: { prime?: string; cpx?: string };
    cpxHash?: string;
  }>({});
  const [surveysLoading, setSurveysLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  const seenSurveyTxIds = useRef<Set<string>>(new Set());
  const initializedTxRef = useRef(false);

  const userId = user?.id ?? 0;
  const cpxDirectUrl = `/api/surveys/cpx-direct${user?.id ? "?userId=" + user.id : ""}`;

  const fetchDashboardData = useCallback(async () => {
    try {
      const [dashRes, txRes, postsRes] = await Promise.all([
        fetch("/api/user/dashboard", { credentials: "include" }),
        fetch("/api/transactions", { credentials: "include" }),
        fetch("/api/discover/my-posts", { credentials: "include" }),
      ]);

      if (dashRes.ok) {
        const data = await dashRes.json();
        if (data) {
          const newBal = typeof data.balance === "number" ? data.balance : Number(user?.balance) || 0;
          setDashboardStats({
            balance: newBal,
            advertisingWallet: typeof data.advertisingWallet === "number" ? data.advertisingWallet : Number((user as any)?.advertisingWallet) || 0,
            totalDeposited: data.totalDeposited || 0,
            totalWithdrawn: data.totalWithdrawn || 0,
            pendingDeposits: data.pendingDeposits || 0,
            pendingWithdrawals: data.pendingWithdrawals || 0,
          });
          if (user && Math.abs(Number(user.balance) - newBal) > 0.001) {
            updateUser({ ...user, balance: newBal });
          }
        }
      }

      if (postsRes && postsRes.ok) {
        try {
          const pData = await postsRes.json();
          if (Array.isArray(pData?.posts)) setMyPromotedPosts(pData.posts);
        } catch {}
      }
      if (txRes.ok) {
        const txData = await txRes.json();
        if (Array.isArray(txData)) {
          setTransactions(txData);
          // Check for newly completed survey_credit transactions to trigger instant toast
          if (!initializedTxRef.current) {
            for (const tx of txData) {
              seenSurveyTxIds.current.add(String(tx.id));
            }
            initializedTxRef.current = true;
          } else {
            for (const tx of txData) {
              const txKey = String(tx.id);
              if (!seenSurveyTxIds.current.has(txKey)) {
                seenSurveyTxIds.current.add(txKey);
                if (tx.type === "survey_credit" && (tx.status === "completed" || tx.status === "approved")) {
                  const amt = Number(tx.amount || 0).toFixed(2);
                  toast({
                    title: `You earned $${amt}!`,
                    description: "Survey reward has been credited to your balance.",
                  });
                }
              }
            }
          }
        }
      }
    } catch {}
  }, [user, updateUser, toast]);

  const fetchSurveys = useCallback(async () => {
    setSurveysLoading(true);
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token") ||
            localStorage.getItem("authToken") ||
            localStorage.getItem("access_token")
          : null;
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const uEmail = encodeURIComponent(user?.email || "");
      const uid = encodeURIComponent(String(user?.id || 1));

      // Fetch survey config & live surveys in parallel
      const [liveRes, configRes] = await Promise.all([
        fetch(`/api/surveys/fetch-live?userId=${uid}&email=${uEmail}`, {
          headers,
          credentials: "include",
        }),
        fetch(`/api/surveys/config?userId=${uid}&email=${uEmail}`, {
          headers,
          credentials: "include",
        }).catch(() => null),
      ]);

      if (configRes && configRes.ok) {
        const cData = await configRes.json().catch(() => ({}));
        if (cData?.offerwalls) {
          setSurveyConfig(cData);
        }
      }

      if (liveRes.ok) {
        const data = await liveRes.json();
        const list = Array.isArray(data) ? data : [];

        const cpxItems: SurveyCardItem[] = list
          .filter((s: any) => s.provider === "CPX")
          .map((s: any) => ({
            id: s.id,
            title: s.title,
            category: s.category || "CPX Research",
            durationMinutes: parseInt(s.time) || s.durationMinutes || 10,
            payoutUsd: parseFloat(String(s.reward).replace(/[^0-9.]/g, "")) || 0.86,
            coins: s.coins || Math.round((parseFloat(String(s.reward).replace(/[^0-9.]/g, "")) || 0.86) * 1000),
            rating: s.rating || 4.9,
            provider: "CPX" as const,
            href: s.url,
          }));

        setPrimeSurveys([]);
        setCpxSurveys(cpxItems);
      }
    } catch (err) {
      console.error("Dashboard live surveys error:", err);
    } finally {
      setSurveysLoading(false);
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    let isMounted = true;
    fetchDashboardData().finally(() => {
      if (isMounted) setLoading(false);
    });
    fetchSurveys();

    fetch("/api/user/referral", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data) return;
        setReferralStats({
          referralCode: data.referralCode || user?.referralCode || null,
          totalReferrals: data.totalReferrals || 0,
          totalEarned: data.totalEarned || 0,
        });
      })
      .catch(() => {});

    fetch("/api/tasks/my", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data) return;
        if (Array.isArray(data)) {
          setSubmissions(data);
        }
      })
      .catch(() => {});

    // Auto-refresh balance and transactions every 10 seconds OR immediately on window focus
    const interval = setInterval(() => {
      fetchDashboardData();
    }, 10000);

    const handleFocus = () => {
      fetchDashboardData();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [userId, fetchDashboardData, fetchSurveys]);

  const liveBalance = Number(dashboardStats.balance ?? user?.balance ?? 0);

  const referralCode = referralStats.referralCode || user?.referralCode || "GM" + (user?.id || "");
  const referralLink =
    typeof window !== "undefined"
      ? `${window.location.origin}/register?ref=${referralCode}`
      : `https://paygigs.online/register?ref=${referralCode}`;

  const copyReferralLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    toast({
      title: "Referral Link Copied!",
      description: "Share with friends to earn commission on their activity.",
    });
    setTimeout(() => setCopied(false), 2500);
  };

  const shareOnWhatsApp = () => {
    const text = encodeURIComponent(
      `Join me on PayGigs to complete simple tasks and earn payouts! Register here: ${referralLink}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  };

  const surveyProviders = [
    {
      id: "cpx",
      name: "CPX Research",
      badge: "Top Payouts",
      color: "#ff8800",
      iconBg: "bg-[#ff8800]/10 text-[#ff8800] border-[#ff8800]/30",
      availableCount: `${cpxSurveys.length} Surveys`,
      rewardRange: "$0.30 - $3.00",
      avgTime: "8 - 20m",
      description: "Global router with partial compensation",
      getUrl: (uid: string) =>
        surveyConfig?.offerwalls?.cpx ||
        `/api/surveys/cpx-direct?userId=${encodeURIComponent(uid)}&email=${encodeURIComponent(user?.email || "")}`,
    },
    {
      id: "prime",
      name: "Prime Surveys",
      badge: "TheoremReach",
      color: "#a855f7",
      iconBg: "bg-[#a855f7]/10 text-[#a855f7] border-[#a855f7]/30",
      availableCount: "Tap Start to Enter",
      rewardRange: "$0.50 - $3.00",
      avgTime: "Up to 15m",
      description: "Tap Start to enter TheoremReach offerwall",
      getUrl: (uid: string) =>
        getPrimeOfferwallUrl(user?.id ?? uid, user?.email || ""),
    },
  ];

  const cpxProvider = surveyProviders.find((p) => p.id === "cpx")!;
  const primeProvider = surveyProviders.find((p) => p.id === "prime")!;

  const handleOpenSurvey = (href: string) => {
    window.open(href, "_blank", "noopener,noreferrer");
  };

  // Real database deposit analytics
  const depositTransactions = useMemo(() => {
    return Array.isArray(transactions)
      ? transactions.filter((t: any) => t.type === "deposit" && (t.status === "approved" || t.status === "completed"))
      : [];
  }, [transactions]);

  const totalRealDeposited = useMemo(() => {
    return Number(dashboardStats?.totalDeposited) || depositTransactions.reduce((s: number, t: any) => s + (parseFloat(t.amount) || 0), 0);
  }, [dashboardStats?.totalDeposited, depositTransactions]);

  const depositChartData = useMemo(() => {
    const daysCount = chartTimeframe === "30d" ? 14 : 7;
    const result: { day: string; dateStr: string; val: number }[] = [];
    const now = new Date();

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const dayLabel = daysCount > 7
        ? (d.getMonth() + 1) + "/" + d.getDate()
        : d.toLocaleDateString("en-US", { weekday: "short" });

      const dayTotal = depositTransactions
        .filter((t: any) => {
          return safeExtractDateStr(t.createdAt || t.date) === dateStr;
        })
        .reduce((sum: number, t: any) => sum + (parseFloat(t.amount) || 0), 0);

      result.push({
        day: dayLabel,
        dateStr,
        val: Math.round(dayTotal * 100) / 100,
      });
    }
    return result;
  }, [depositTransactions, chartTimeframe]);

  // Real database promoted posts & view traffic
  const totalPromotedViews = useMemo(() => {
    return Array.isArray(myPromotedPosts)
      ? myPromotedPosts.reduce((acc: number, p: any) => acc + (Number(p.views_count) || 0), 0)
      : 0;
  }, [myPromotedPosts]);

  const totalPromotedCount = useMemo(() => {
    return Array.isArray(myPromotedPosts) ? myPromotedPosts.length : 0;
  }, [myPromotedPosts]);

  const postsChartData = useMemo(() => {
    const daysCount = chartTimeframe === "30d" ? 14 : 7;
    const result: { day: string; dateStr: string; posts: number; views: number }[] = [];
    const now = new Date();

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const dayLabel = daysCount > 7
        ? (d.getMonth() + 1) + "/" + d.getDate()
        : d.toLocaleDateString("en-US", { weekday: "short" });

      const dayPosts = Array.isArray(myPromotedPosts)
        ? myPromotedPosts.filter((p: any) => {
            return safeExtractDateStr(p.created_at || p.createdAt) === dateStr;
          })
        : [];

      const posts = dayPosts.length;
      const views = dayPosts.reduce((s: number, p: any) => s + (Number(p.views_count) || 0), 0);

      result.push({
        day: dayLabel,
        dateStr,
        posts,
        views,
      });
    }
    return result;
  }, [myPromotedPosts, chartTimeframe]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans selection:bg-primary selection:text-primary-foreground">
      {/* Desktop / Tablet Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 pb-24 md:pb-12 pt-20 px-4 sm:px-6 max-w-7xl mx-auto w-full">
        {/* Create Post Modal */}
        <CreatePostModal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} />

        {/* Top Header with Account Mode Switcher (Earning vs Advertising) */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8 pb-6 border-b border-border">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className={`text-xs uppercase tracking-widest font-black px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 ${
                dashboardMode === "advertising"
                  ? "bg-amber-400/10 border-amber-400/30 text-amber-300"
                  : "bg-primary/10 border-primary/20 text-primary"
              }`}>
                <Sparkles size={12} />
                {dashboardMode === "advertising" ? "ADVERTISER PORTAL" : "EARNER DASHBOARD"}
              </span>
              <span className="text-xs text-muted-foreground font-medium">Real-Time Hub</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {dashboardMode === "advertising" ? "Advertising Hub" : `Welcome back, ${user?.firstName || "Worker"} 👋`}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {dashboardMode === "advertising"
                ? "Manage campaigns, fund your advertising balance, launch tasks & microjobs, and monitor worker submissions."
                : "Live earning balance, paid surveys, fast tasks, daily rewards, and instant cash out."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Account Switcher Toggle */}
            <div className="flex items-center p-1 bg-card border border-[#27272a] rounded-2xl shadow-inner">
              <button
                type="button"
                onClick={() => {
                  setDashboardMode("earning");
                  localStorage.setItem("tasknest_dashboard_mode", "earning");
                  window.dispatchEvent(new CustomEvent("tasknest-dashboard-mode-change", { detail: "earning" }));
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  dashboardMode === "earning"
                    ? "bg-primary hover:bg-sky-600 text-primary-foreground shadow-md shadow-primary/20"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Briefcase size={13} />
                <span>Earning Mode</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDashboardMode("advertising");
                  localStorage.setItem("tasknest_dashboard_mode", "advertising");
                  window.dispatchEvent(new CustomEvent("tasknest-dashboard-mode-change", { detail: "advertising" }));
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  dashboardMode === "advertising"
                    ? "bg-amber-400 text-black shadow-md shadow-amber-400/20"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Megaphone size={13} />
                <span>Advertising Mode</span>
              </button>
            </div>

            {/* Header Balance Badge */}
            <Link
              href={dashboardMode === "advertising" ? "/deposit" : "/transactions"}
              data-testid="header-balance"
              className="inline-flex items-center gap-2 rounded-xl bg-card border border-border hover:border-primary/50 px-3.5 py-2 text-sm font-black text-foreground transition-colors"
              title={dashboardMode === "advertising" ? "Advertising Balance" : "Wallet & Transaction History"}
            >
              {dashboardMode === "advertising" ? (
                <>
                  <Megaphone size={14} className="text-amber-400" />
                  <span className="tabular-nums text-amber-300">
                    ${Number((user as any)?.advertisingWallet || (user as any)?.advertising_wallet || 0).toFixed(2)}
                  </span>
                </>
              ) : (
                <>
                  <Wallet size={15} className="text-primary" />
                  <span className="tabular-nums">${liveBalance.toFixed(2)}</span>
                </>
              )}
            </Link>

            <NotificationBell />

            {dashboardMode === "advertising" ? (
              <Button
                onClick={() => setIsCreateModalOpen(true)}
                className="bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-sm px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-amber-400/20 gap-1.5 cursor-pointer"
              >
                <Plus size={16} /> Create Campaign
              </Button>
            ) : (
              <Link
                href="/tasks"
                className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold text-sm px-5 py-2.5 rounded-xl transition-all shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98]"
              >
                Browse Tasks
                <ArrowUpRight size={17} className="stroke-[2.5]" />
              </Link>
            )}
          </div>
        </div>

        {dashboardMode === "advertising" ? (
          <div className="space-y-7 animate-in fade-in duration-200">
            {/* Top 4 Advertising Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Advertising Wallet Balance */}
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#211a10] to-[#141414] border border-amber-400/30 p-5 shadow-lg shadow-amber-400/5 group flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      Advertising Balance
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
                      <Megaphone size={18} />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <p className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                      ${Number((user as any)?.advertisingWallet || (user as any)?.advertising_wallet || 0).toFixed(2)}
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Available to fund tasks & microjobs</p>
                </div>
                <div className="mt-4 pt-3 border-t border-amber-400/20 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Locked: ${advertiserCampaigns.reduce((sum, c) => sum + Number(c.lockedBudget || c.totalCost || 0), 0).toFixed(2)}
                  </span>
                  <Link href="/deposit" className="text-amber-400 hover:text-amber-300 font-bold inline-flex items-center gap-0.5">
                    + Add Funds &rarr;
                  </Link>
                </div>
              </div>

              {/* Card 2: Active Campaigns */}
              <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-5 shadow-lg flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Active Campaigns</span>
                    <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      <Briefcase size={18} />
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                      {advertiserCampaigns.filter((c) => c.status === "approved" || c.status === "active").length}
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Running across Tasks & Microjobs</p>
                </div>
                <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{advertiserCampaigns.length} total created</span>
                  <Link href="/my-tasks" className="text-primary hover:underline font-bold">
                    View All &rarr;
                  </Link>
                </div>
              </div>

              {/* Card 3: Total Submissions Received */}
              <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-5 shadow-lg flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Worker Submissions</span>
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                      <Users size={18} />
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                      {advertiserCampaigns.reduce((sum, c) => sum + (c.submissions?.length || 0), 0)}
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Submitted proofs from earners</p>
                </div>
                <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Manage submissions</span>
                  <Link href="/submissions" className="text-cyan-400 hover:underline font-bold">
                    Review Proofs &rarr;
                  </Link>
                </div>
              </div>

              {/* Card 4: Total Ad Spend */}
              <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-5 shadow-lg flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Total Ad Spend</span>
                    <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                      <Coins size={18} />
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                      ${advertiserCampaigns.reduce((sum, c) => sum + Number(c.totalCost || 0), 0).toFixed(2)}
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Invested in community growth</p>
                </div>
                <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">100% verified workers</span>
                  <span className="text-purple-400 font-bold">High ROI</span>
                </div>
              </div>
            </div>

            {/* Quick Actions Panel */}
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-foreground text-base">Quick Campaign Actions</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Launch new tasks or review worker activity</p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Link href="/post-task">
                    <Button className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold text-xs h-10 px-4 rounded-xl gap-1.5 cursor-pointer">
                      <Briefcase size={14} /> Post a Task
                    </Button>
                  </Link>
                  <Link href="/post-microjob">
                    <Button className="bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs h-10 px-4 rounded-xl gap-1.5 cursor-pointer">
                      <Zap size={14} /> Post a Microjob
                    </Button>
                  </Link>
                  <Link href="/submissions">
                    <Button variant="outline" className="border-border bg-muted text-foreground hover:bg-white/5 text-xs h-10 px-4 rounded-xl gap-1.5">
                      <CheckCircle2 size={14} className="text-primary" /> Review Submissions
                    </Button>
                  </Link>
                  <Link href="/deposit">
                    <Button variant="outline" className="border-border bg-muted text-amber-300 hover:bg-amber-400/10 text-xs h-10 px-4 rounded-xl gap-1.5">
                      <Wallet size={14} /> Fund Ad Wallet
                    </Button>
                  </Link>
                </div>
              </div>
            </div>

            {/* Campaign Manager Table */}
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                <div>
                  <h3 className="font-extrabold text-lg text-foreground">Your Campaigns</h3>
                  <p className="text-xs text-muted-foreground">Real-time status of your created tasks and microjobs</p>
                </div>

                <div className="flex gap-1.5 bg-background p-1 rounded-xl border border-border">
                  <button
                    type="button"
                    onClick={() => setAdCampaignsFilter("all")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      adCampaignsFilter === "all" ? "bg-white/15 text-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    All ({advertiserCampaigns.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdCampaignsFilter("task")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      adCampaignsFilter === "task" ? "bg-primary text-primary-foreground" : "text-zinc-500 hover:text-foreground"
                    }`}
                  >
                    Tasks ({advertiserCampaigns.filter((c) => (c.itemType || c.item_type || "task") === "task").length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdCampaignsFilter("microjob")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      adCampaignsFilter === "microjob" ? "bg-amber-400 text-black" : "text-zinc-500 hover:text-foreground"
                    }`}
                  >
                    Microjobs ({advertiserCampaigns.filter((c) => (c.itemType || c.item_type) === "microjob").length})
                  </button>
                </div>
              </div>

              {advertiserLoading ? (
                <div className="py-12 text-center text-muted-foreground text-xs">Loading campaigns...</div>
              ) : advertiserCampaigns.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-amber-400/10 text-amber-400 flex items-center justify-center mx-auto border border-amber-400/20">
                    <Megaphone size={28} />
                  </div>
                  <h4 className="text-base font-bold text-foreground">No campaigns created yet</h4>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    Start promoting your website, social media, or app. Thousands of verified workers are ready!
                  </p>
                  <div className="pt-2 flex justify-center gap-2">
                    <Button
                      onClick={() => setIsCreateModalOpen(true)}
                      className="bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs px-5 rounded-xl cursor-pointer"
                    >
                      <Plus size={14} className="mr-1" /> Create Your First Campaign
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {advertiserCampaigns
                    .filter((c) => {
                      if (adCampaignsFilter === "task") return (c.itemType || c.item_type || "task") === "task";
                      if (adCampaignsFilter === "microjob") return (c.itemType || c.item_type) === "microjob";
                      return true;
                    })
                    .map((campaign) => {
                      const isMj = (campaign.itemType || campaign.item_type) === "microjob";
                      const progress = Math.min(100, Math.round((Number(campaign.workersCompleted || 0) / Number(campaign.workersNeeded || 1)) * 100));
                      return (
                        <div
                          key={campaign.id}
                          className="bg-[#18181b] border border-[#27272a] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition hover:border-[#383838]"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] uppercase font-black px-2 py-0.5 rounded-full ${
                                  isMj ? "bg-amber-400/15 text-amber-300 border border-amber-400/30" : "bg-primary/15 text-primary border border-primary/30"
                                }`}
                              >
                                {isMj ? "⚡ Microjob" : "📋 Task"}
                              </span>
                              <span className="text-[10px] uppercase font-bold text-muted-foreground bg-white/5 px-2 py-0.5 rounded-full">
                                {campaign.taskType}
                              </span>
                              <span className="text-[10px] uppercase font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                                {campaign.status || "active"}
                              </span>
                            </div>
                            <h4 className="font-bold text-foreground text-sm truncate">{campaign.title}</h4>
                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                              <span>Pay: <strong className="text-foreground">${Number(campaign.payPerTask || 0).toFixed(2)}</strong></span>
                              <span>Total Budget: <strong className="text-foreground">${Number(campaign.totalCost || 0).toFixed(2)}</strong></span>
                              <span>Completed: <strong className="text-foreground">{campaign.workersCompleted || 0} / {campaign.workersNeeded}</strong></span>
                            </div>
                            <div className="w-full bg-[#27272a] rounded-full h-1.5 overflow-hidden mt-1">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${isMj ? "bg-amber-400" : "bg-primary"}`}
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Link href="/submissions">
                              <Button size="sm" variant="outline" className="border-[#27272a] bg-card text-xs h-9">
                                Submissions ({campaign.submissions?.length || 0})
                              </Button>
                            </Link>
                            <Link href={isMj ? "/microjobs" : "/tasks"}>
                              <Button size="sm" className="bg-[#27272a] hover:bg-[#383838] text-foreground text-xs h-9">
                                View Feed &rarr;
                              </Button>
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {user && !user.isVerified && (
          <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <ShieldAlert size={20} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-amber-300">Account Verification Required</h3>
                <p className="text-xs text-foreground mt-0.5">
                  Complete your email verification to unlock all paid tasks, bonus rewards, and instant withdrawals. Check the bell icon above or click below.
                </p>
              </div>
            </div>
            <Link
              href="/verify-email"
              className="inline-flex items-center justify-center bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow shrink-0"
            >
              Verify My Account &rarr;
            </Link>
          </div>
        )}

        {/* Ad Unit */}
        <div className="mb-6 flex justify-center">
          <AdUnit placement="dashboard" zoneId={import.meta.env.VITE_MONETAG_ZONE_DASHBOARD || "284730"} label="Sponsored" />
        </div>

        {/* TOP 4 EASY METRICS CARDS (Total Deposit, Available Balance, Total Withdrawal, Advertising Balance) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
          {/* Card 1: Total Deposit */}
          <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-5 shadow-lg hover:border-emerald-500/40 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-emerald-500/10 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Total Deposit</span>
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
                  <ArrowDownCircle size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                  {convertCurrency(Number(dashboardStats.totalDeposited)).symbol}{convertCurrency(Number(dashboardStats.totalDeposited)).formatted}
                </p>
                <span className="text-[11px] font-bold text-emerald-400">
                  {convertCurrency(Number(dashboardStats.totalDeposited)).currencyCode}
                </span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {dashboardStats.pendingDeposits > 0 ? (
                  <span className="text-amber-400 font-bold">{dashboardStats.pendingDeposits} pending</span>
                ) : (
                  <span className="text-muted-foreground">Instant gateway</span>
                )}
              </span>
              <Link href="/deposit" className="text-emerald-400 hover:text-emerald-300 font-bold inline-flex items-center gap-0.5">
                + Add Funds <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>

          {/* Card 2: Available Balance */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#18231c] to-[#141414] border border-primary/30 p-5 shadow-lg shadow-primary/5 hover:border-primary/60 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-primary/10 rounded-full blur-2xl pointer-events-none group-hover:bg-primary/20 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  Available Balance
                </span>
                <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                  <Wallet size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p data-testid="top-balance-card" className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                  {convertCurrency(liveBalance).symbol}{convertCurrency(liveBalance).formatted}
                </p>
                <span className="text-[11px] font-bold text-primary">
                  {convertCurrency(liveBalance).currencyCode}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-primary font-semibold">
                  <Sparkles size={11} /> {Number(user?.coins || 0).toLocaleString()} Coins
                </span>
                <span>•</span>
                <span>Ready to cash out</span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-primary/20 flex items-center justify-between text-xs">
              <Link href="/withdraw" className="text-primary hover:text-[#0284c7] font-extrabold inline-flex items-center gap-1">
                Withdraw Now <ArrowUpRight size={12} />
              </Link>
              <Link href="/surveys" className="text-muted-foreground hover:text-foreground font-medium">
                Earn More &rarr;
              </Link>
            </div>
          </div>

          {/* Card 3: Total Withdrawal */}
          <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-5 shadow-lg hover:border-cyan-500/40 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-cyan-500/10 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Total Withdrawal</span>
                <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform">
                  <ArrowUpCircle size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                  {convertCurrency(Number(dashboardStats.totalWithdrawn)).symbol}{convertCurrency(Number(dashboardStats.totalWithdrawn)).formatted}
                </p>
                <span className="text-[11px] font-bold text-cyan-400">
                  {convertCurrency(Number(dashboardStats.totalWithdrawn)).currencyCode}
                </span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {dashboardStats.pendingWithdrawals > 0 ? (
                  <span className="text-amber-400 font-bold">{dashboardStats.pendingWithdrawals} processing</span>
                ) : (
                  <span className="text-muted-foreground">Payouts direct</span>
                )}
              </span>
              <Link href="/withdraw" className="text-cyan-400 hover:text-cyan-300 font-bold inline-flex items-center gap-0.5">
                History <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>

          {/* Card 4: Advertising Balance */}
          <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-5 shadow-lg hover:border-purple-500/40 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-purple-500/10 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Advertising Balance</span>
                <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform">
                  <Megaphone size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-3xl font-black text-foreground tracking-tight tabular-nums">
                  {convertCurrency(Number(dashboardStats.advertisingWallet ?? (user as any)?.advertisingWallet ?? 0)).symbol}{convertCurrency(Number(dashboardStats.advertisingWallet ?? (user as any)?.advertisingWallet ?? 0)).formatted}
                </p>
                <span className="text-[11px] font-bold text-purple-400">
                  {convertCurrency(Number(dashboardStats.advertisingWallet ?? (user as any)?.advertisingWallet ?? 0)).currencyCode}
                </span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                For ads & link posts
              </span>
              <Link href="/discover" className="text-purple-400 hover:text-purple-300 font-bold inline-flex items-center gap-0.5">
                Promote <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>
        </div>

        {/* ANALYTICS CHARTS AND BAR GRAPHS (Posts & Deposits Trends) */}
        <section className="mb-8 rounded-2xl bg-card border border-border p-5 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <BarChart3 size={15} />
                </div>
                <h2 className="text-lg font-black text-foreground">Performance & Activity Analytics</h2>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/5 border border-border text-foreground px-2 py-0.5 rounded-full">
                  Live Insights
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Visual analytics and bar graphs for your promoted posts, views, and deposit volume over time.
              </p>
            </div>

            {/* Timeframe & Filter Controls */}
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <div className="inline-flex rounded-xl bg-background border border-border p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setChartMetric("all")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartMetric === "all" ? "bg-primary hover:bg-sky-600 text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric("deposits")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartMetric === "deposits" ? "bg-primary hover:bg-sky-600 text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Deposits
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric("posts")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartMetric === "posts" ? "bg-primary hover:bg-sky-600 text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Posts & Views
                </button>
              </div>

              <div className="inline-flex rounded-xl bg-background border border-border p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setChartTimeframe("7d")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartTimeframe === "7d" ? "bg-white/15 text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  7D
                </button>
                <button
                  type="button"
                  onClick={() => setChartTimeframe("30d")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartTimeframe === "30d" ? "bg-white/15 text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  30D
                </button>
              </div>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Chart 1: Deposit Volume Trend (Real Database Data Only) */}
            {(chartMetric === "all" || chartMetric === "deposits") && (
              <div className="rounded-xl border border-border bg-background p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                      <h3 className="font-bold text-foreground text-sm">Deposit Volume Activity</h3>
                    </div>
                    <span className="text-xs font-bold text-emerald-400 tabular-nums">
                      ${totalRealDeposited.toFixed(2)} Total
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mb-4">
                    Daily deposit inflows and verified funding history from database
                  </p>

                  {totalRealDeposited === 0 || depositChartData.every((d) => d.val === 0) ? (
                    <div className="h-44 w-full flex flex-col items-center justify-center rounded-xl bg-card border border-border p-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground mb-2">
                        <ArrowDownCircle size={18} />
                      </div>
                      <p className="text-xs font-bold text-foreground">No activity yet</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[220px]">
                        Deposit volume is $0.00. Fund your wallet to view real funding trends.
                      </p>
                      <Link
                        href="/deposit"
                        className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                      >
                        Make First Deposit &rarr;
                      </Link>
                    </div>
                  ) : (
                    <div className="h-44 w-full relative pt-2">
                      <svg className="w-full h-full overflow-visible" viewBox="0 0 320 120" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id="depositBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity="0.9" />
                            <stop offset="100%" stopColor="#059669" stopOpacity="0.4" />
                          </linearGradient>
                        </defs>
                        <line x1="0" y1="20" x2="320" y2="20" stroke="#1f1f1f" strokeDasharray="3 3" />
                        <line x1="0" y1="50" x2="320" y2="50" stroke="#1f1f1f" strokeDasharray="3 3" />
                        <line x1="0" y1="80" x2="320" y2="80" stroke="#1f1f1f" strokeDasharray="3 3" />
                        <line x1="0" y1="110" x2="320" y2="110" stroke="#262626" />
                        {depositChartData.map((bar, idx) => {
                          const maxVal = Math.max(...depositChartData.map((d) => d.val), 10);
                          const barH = bar.val > 0 ? Math.max(6, Math.round((bar.val / maxVal) * 80)) : 2;
                          const colWidth = Math.floor(280 / Math.max(depositChartData.length, 1));
                          const x = 20 + idx * colWidth + colWidth / 2;
                          return (
                            <g key={idx} className="group/bar cursor-pointer">
                              <rect
                                x={x - 10}
                                y={110 - barH}
                                width="20"
                                height={barH}
                                rx="3"
                                fill={bar.val > 0 ? "url(#depositBarGrad)" : "#1f1f1f"}
                                className="transition-all duration-200 hover:brightness-125"
                              />
                              {bar.val > 0 && (
                                <text
                                  x={x}
                                  y={110 - barH - 6}
                                  textAnchor="middle"
                                  fill="#10b981"
                                  fontSize="9"
                                  fontWeight="bold"
                                  className="opacity-0 group-hover/bar:opacity-100 transition-opacity"
                                >
                                  ${bar.val}
                                </text>
                              )}
                              <text
                                x={x}
                                y="119"
                                textAnchor="middle"
                                fill="#71717a"
                                fontSize="9"
                                fontWeight="500"
                              >
                                {bar.day}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  )}
                </div>
                <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground font-medium">
                      {totalRealDeposited > 0 ? "Real database volume" : "0 deposits recorded"}
                    </span>
                  </div>
                  <Link href="/deposit" className="text-emerald-400 hover:underline font-bold text-xs">
                    Deposit Details &rarr;
                  </Link>
                </div>
              </div>
            )}

            {/* Chart 2: Posts & Views Engagement (Real Database Data Only) */}
            {(chartMetric === "all" || chartMetric === "posts") && (
              <div className="rounded-xl border border-border bg-background p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-purple-400" />
                      <h3 className="font-bold text-foreground text-sm">Promoted Posts & View Traffic</h3>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="flex items-center gap-1 text-purple-400 font-bold tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-purple-400" /> {totalPromotedCount} Posts
                      </span>
                      <span className="flex items-center gap-1 text-primary font-bold tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-primary" /> {totalPromotedViews} Views
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground mb-4">
                    Real campaign posts and verified interactions from database
                  </p>

                  {totalPromotedCount === 0 && totalPromotedViews === 0 ? (
                    <div className="h-44 w-full flex flex-col items-center justify-center rounded-xl bg-card border border-border p-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground mb-2">
                        <Eye size={18} />
                      </div>
                      <p className="text-xs font-bold text-foreground">No activity yet</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[240px]">
                        0 views and 0 promoted posts recorded. Promote a link to track real traffic.
                      </p>
                      <Link
                        href="/discover"
                        className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-purple-400 hover:underline"
                      >
                        Promote First Link &rarr;
                      </Link>
                    </div>
                  ) : (
                    <div className="h-44 w-full relative pt-2">
                      <svg className="w-full h-full overflow-visible" viewBox="0 0 320 120" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id="purpleBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#c084fc" stopOpacity="0.8" />
                            <stop offset="100%" stopColor="#7e22ce" stopOpacity="0.4" />
                          </linearGradient>
                        </defs>
                        <line x1="0" y1="20" x2="320" y2="20" stroke="#1f1f1f" strokeDasharray="3 3" />
                        <line x1="0" y1="50" x2="320" y2="50" stroke="#1f1f1f" strokeDasharray="3 3" />
                        <line x1="0" y1="80" x2="320" y2="80" stroke="#1f1f1f" strokeDasharray="3 3" />
                        <line x1="0" y1="110" x2="320" y2="110" stroke="#262626" />
                        {postsChartData.map((item, idx) => {
                          const maxPosts = Math.max(...postsChartData.map((d) => d.posts), 5);
                          const maxViews = Math.max(...postsChartData.map((d) => d.views), 10);
                          const colWidth = Math.floor(280 / Math.max(postsChartData.length, 1));
                          const x = 20 + idx * colWidth + colWidth / 2;
                          const barH = item.posts > 0 ? Math.max(6, Math.round((item.posts / maxPosts) * 60)) : 2;
                          const viewsY = item.views > 0 ? Math.round(110 - (item.views / maxViews) * 80) : 108;
                          return (
                            <g key={idx} className="group/post cursor-pointer">
                              <rect
                                x={x - 7}
                                y={110 - barH}
                                width="14"
                                height={barH}
                                rx="3"
                                fill={item.posts > 0 ? "url(#purpleBarGrad)" : "#1f1f1f"}
                                className="transition-all duration-200 hover:brightness-125"
                              />
                              {item.views > 0 && (
                                <circle cx={x} cy={viewsY} r="3" fill="#0ea5e9" />
                              )}
                              <text
                                x={x}
                                y="119"
                                textAnchor="middle"
                                fill="#71717a"
                                fontSize="9"
                                fontWeight="500"
                              >
                                {item.day}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  )}
                </div>
                <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-purple-400 font-bold tabular-nums">
                      <Eye size={13} /> {totalPromotedViews} Views
                    </span>
                    <span className="text-muted-foreground">• {totalPromotedCount} Promoted Posts</span>
                  </div>
                  <Link href="/discover" className="text-purple-400 hover:underline font-bold text-xs">
                    Promote More Links &rarr;
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* AVAILABLE SURVEYS SECTION (Mobile Small App-Sized Grid + Desktop Layout) */}
        <section className="mb-8 rounded-2xl bg-muted border border-border p-4 sm:p-5 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <Layers size={18} className="text-primary" />
                <h2 className="text-lg sm:text-xl font-black text-foreground">Available Surveys</h2>
                <span className="text-[10px] font-bold bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full">
                  {surveyProviders.length} Active Providers
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Complete research studies and surveys for automatic balance payouts.
              </p>
            </div>
            <Link
              href="/surveys"
              className="text-xs text-primary hover:text-[#0284c7] font-bold inline-flex items-center gap-1 transition-colors self-start sm:self-auto"
            >
              View Full Survey Catalog &rarr;
            </Link>
          </div>

          {/* MOBILE: Small App-Sized Grid (2 columns for active providers) */}
          <div className="grid grid-cols-2 sm:hidden gap-2.5 mb-4">
            {surveyProviders.map((provider) =>
              provider.id === "prime" ? (
                <a
                  key={provider.id}
                  href={primeOfferwallUrl}
                  target={isInsideIframe ? "_blank" : "_self"}
                  rel="noopener noreferrer"
                  data-prevent-ad="true"
                  className="group flex flex-col items-center justify-center p-3 rounded-2xl bg-card border border-[#a855f7]/35 hover:border-[#a855f7] active:scale-95 transition-all text-center relative overflow-hidden"
                >
                  <span className="text-[8px] font-black uppercase text-[#d8b4fe] bg-[#a855f7]/15 border border-[#a855f7]/30 px-1.5 py-0.5 rounded-full mb-1.5 line-clamp-1">
                    {provider.badge}
                  </span>
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center font-black text-sm mb-1.5 shadow-md group-hover:scale-105 transition-transform ${provider.iconBg}`}
                  >
                    TR
                  </div>
                  <span className="font-extrabold text-foreground text-[11px] leading-tight truncate w-full">
                    {provider.name}
                  </span>
                  <span className="text-[10px] font-black text-primary mt-0.5 tabular-nums">
                    {provider.rewardRange}
                  </span>
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#a855f7] px-2.5 py-0.5 text-[9px] font-black text-foreground">
                    <Play size={8} className="fill-current" /> Tap Start
                  </span>
                </a>
              ) : (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => handleStartProviderSurvey(provider)}
                  className="group flex flex-col items-center justify-center p-3 rounded-2xl bg-card border border-border hover:border-primary/50 active:scale-95 transition-all text-center relative overflow-hidden"
                >
                  {/* Mini badge */}
                  <span className="text-[8px] font-black uppercase text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-full mb-1.5 line-clamp-1">
                    {provider.badge}
                  </span>
                  {/* App icon */}
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center font-black text-sm mb-1.5 shadow-md group-hover:scale-105 transition-transform ${provider.iconBg}`}
                  >
                    {provider.name.slice(0, 2).toUpperCase()}
                  </div>
                  {/* Name */}
                  <span className="font-extrabold text-foreground text-[11px] leading-tight truncate w-full">
                    {provider.name}
                  </span>
                  {/* Reward */}
                  <span className="text-[10px] font-black text-primary mt-0.5 tabular-nums">
                    {provider.rewardRange.split(" - ")[1] || provider.rewardRange}
                  </span>
                  <span className="text-[8px] text-muted-foreground">{provider.avgTime}</span>
                </button>
              )
            )}
          </div>

          {/* TABLET / DESKTOP: Extended Responsive Provider Cards */}
          <div className="hidden sm:grid sm:grid-cols-2 gap-3 mb-5">
            {surveyProviders.map((provider) => (
              <div
                key={provider.id}
                className="group rounded-xl border border-border bg-card p-3.5 hover:border-primary/40 transition-all duration-200 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`h-8 w-8 rounded-xl border flex items-center justify-center font-black text-xs shrink-0 shadow-inner ${provider.iconBg}`}
                      >
                        {provider.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-foreground text-xs sm:text-sm truncate group-hover:text-primary transition-colors">
                          {provider.name}
                        </h3>
                        <span className="text-[10px] text-muted-foreground font-medium block">
                          {provider.availableCount}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-full border border-border bg-white/5 px-2 py-0.5 text-[9px] font-bold text-foreground shrink-0">
                      {provider.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mb-2.5 line-clamp-1 leading-snug">
                    {provider.description}
                  </p>
                  <div className="flex items-center justify-between text-[11px] border-t border-border pt-2 mb-2.5">
                    <div>
                      <span className="text-[9px] uppercase font-bold text-muted-foreground block">Payout</span>
                      <span className="font-extrabold text-primary text-xs tabular-nums">
                        {provider.rewardRange}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] uppercase font-bold text-muted-foreground block">Time</span>
                      <span className="text-foreground font-semibold text-xs">
                        {provider.avgTime}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {provider.id === "prime" ? (
                    <a
                      href={primeOfferwallUrl}
                      target={isInsideIframe ? "_blank" : "_self"}
                      rel="noopener noreferrer"
                      data-prevent-ad="true"
                      className="col-span-3 inline-flex items-center justify-center gap-1.5 bg-[#a855f7] hover:bg-[#9333ea] text-foreground font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm transition-colors"
                    >
                      <Play size={11} className="fill-current" /> Start Offerwall
                    </a>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleStartProviderSurvey(provider)}
                      className="col-span-3 bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm"
                    >
                      Start Survey
                    </Button>
                  )}
                  <a
                    href={provider.id === "prime" ? primeOfferwallUrl : provider.getUrl(String(user?.id || resolvedSurveyUserId || 1))}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-prevent-ad="true"
                    className="col-span-1 border border-border bg-white/5 hover:bg-white/10 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors h-8"
                    title={`Open ${provider.name} in new tab`}
                  >
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Tabbed individual live survey feeds */}
          <div className="pt-3 border-t border-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                  Direct Survey Opportunities
                </span>
              </div>
              {/* Provider Filter Pills */}
              <div className="flex items-center gap-1.5 bg-card p-1 rounded-xl border border-border w-fit">
                <button
                  type="button"
                  onClick={() => setSurveyTab("cpx")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    surveyTab === "cpx"
                      ? "bg-primary hover:bg-sky-600 text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  CPX ({cpxSurveys.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSurveyTab("prime")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    surveyTab === "prime"
                      ? "bg-[#a855f7] text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  TheoremReach
                </button>
              </div>
            </div>

            {/* CPX Surveys Tab Content */}
            {surveyTab === "cpx" && (
              <div>
                {surveysLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-28 rounded-2xl bg-card border border-border animate-pulse" />
                    ))}
                  </div>
                ) : cpxSurveys.length === 0 ? (
                  <div className="rounded-2xl bg-card border border-border p-6 text-center space-y-3">
                    <p className="text-sm font-bold text-foreground">
                      No matched single surveys right now
                    </p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      Launch the CPX Research offerwall directly or tap Start to enter the TheoremReach Offerwall.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <Button
                        size="sm"
                        onClick={() => handleStartProviderSurvey(cpxProvider)}
                        className="px-4 py-2 rounded-xl bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold text-xs hover:bg-sky-600 transition-all cursor-pointer h-8 shadow-sm"
                      >
                        Open CPX Research
                      </Button>
                      <a
                        href={primeOfferwallUrl}
                        target={isInsideIframe ? "_blank" : "_self"}
                        rel="noopener noreferrer"
                        data-prevent-ad="true"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#a855f7] hover:bg-[#9333ea] text-foreground font-extrabold text-xs transition-all cursor-pointer h-8 shadow-sm"
                      >
                        <Play size={11} className="fill-current" /> Start TheoremReach
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {cpxSurveys.map((survey) => (
                      <div
                        key={survey.id}
                        className="bg-card border border-border rounded-xl p-3 flex flex-col justify-between gap-2 hover:border-primary/40 transition-colors"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">
                              {survey.category}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-semibold shrink-0">
                              <Star size={11} className="fill-amber-400 text-amber-400" />
                              {(survey.rating || 4.8).toFixed(1)}
                            </span>
                          </div>
                          <p className="font-bold text-foreground text-xs line-clamp-1">{survey.title}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                            <Clock size={11} className="text-primary" /> {survey.durationMinutes} mins
                          </p>
                        </div>
                        <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-primary">
                            +${Number(survey.payoutUsd).toFixed(2)}
                          </span>
                          <Button
                            size="sm"
                            onClick={() => handleOpenSurvey(survey.href)}
                            className="h-7 px-3 text-[11px] bg-primary hover:bg-sky-600 text-primary-foreground font-black hover:bg-sky-600 rounded-lg"
                          >
                            Take Survey <ExternalLink size={11} className="ml-1" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TheoremReach / Prime Surveys Start Gate Content */}
            {surveyTab === "prime" && (
              <div className="rounded-2xl border border-[#a855f7]/35 bg-gradient-to-br from-[#171222] via-[#141414] to-[#101613] p-5 sm:p-6 shadow-md">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-2 max-w-xl">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#a855f7]/15 border border-[#a855f7]/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#d8b4fe]">
                        TheoremReach &bull; Prime Surveys
                      </span>
                      <span className="text-[11px] font-bold text-primary">$0.50 – $3.00+</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-foreground">
                      Tap Start to Enter the TheoremReach Offerwall
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      TheoremReach opens in its dedicated offerwall session so your profile matches and survey walls display reliably.
                      Rewards credit automatically to your wallet.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 size={12} className="text-primary" /> Instant Payouts
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck size={12} className="text-[#a855f7]" /> Respondent ID #{resolvedSurveyUserId}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0">
                    <a
                      href={primeOfferwallUrl}
                      target={isInsideIframe ? "_blank" : "_self"}
                      rel="noopener noreferrer"
                      data-prevent-ad="true"
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#a855f7] hover:bg-[#9333ea] active:scale-[0.98] text-foreground px-6 py-3 text-xs sm:text-sm font-black transition-all cursor-pointer shadow-lg shadow-[#a855f7]/25"
                    >
                      <Play size={14} className="fill-current" />
                      Start Offerwall
                      <ArrowRight size={14} />
                    </a>
                    <a
                      href={primeOfferwallUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-prevent-ad="true"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-foreground px-4 py-2 text-[11px] font-bold transition-colors"
                    >
                      Open in New Tab <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="flex gap-2 mb-6 border-b border-border pb-3">
          {[
            { key: "overview", label: "Overview & Submissions" },
            { key: "transactions", label: `Transactions (${transactions.length})` },
            { key: "referrals", label: "Referral Link" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                activeTab === tab.key
                  ? "bg-primary hover:bg-sky-600 text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview & Submissions */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Quick Actions Bar */}
            <div className="rounded-2xl bg-muted border border-border p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-foreground text-base">Ready to earn more today?</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Browse available tasks, submit your proof, or invite friends with your referral link.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/discover"
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-400 to-sky-600 hover:from-emerald-300 hover:to-[#0284c7] text-black font-black text-xs px-4 py-2.5 rounded-xl transition-all shadow-md shadow-primary/20"
                >
                  <Compass size={14} /> Discover Links (Earn Coins)
                </Link>
                <Link
                  href="/tasks"
                  className="inline-flex items-center gap-1.5 bg-[#262626] hover:bg-[#333333] text-foreground font-bold text-xs px-4 py-2.5 rounded-xl transition-all"
                >
                  <ClipboardList size={14} /> Available Tasks
                </Link>
                <Link
                  href="/deposit"
                  className="inline-flex items-center gap-1.5 bg-[#262626] hover:bg-[#333333] text-foreground font-bold text-xs px-4 py-2.5 rounded-xl transition-all"
                >
                  <ArrowDownCircle size={14} className="text-primary" /> Deposit
                </Link>
                <Link
                  href="/withdraw"
                  className="inline-flex items-center gap-1.5 bg-[#262626] hover:bg-[#333333] text-foreground font-bold text-xs px-4 py-2.5 rounded-xl transition-all"
                >
                  <ArrowUpCircle size={14} className="text-primary" /> Withdraw
                </Link>
              </div>
            </div>

            {/* Recent Task Submissions */}
            <div className="rounded-2xl bg-muted border border-border overflow-hidden">
              <div className="p-5 border-b border-border flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-foreground text-base">Recent Task Submissions</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Track your proof approvals and task rewards</p>
                </div>
                <Link href="/tasks" className="text-xs font-bold text-primary hover:underline">
                  View All &rarr;
                </Link>
              </div>

              {loading ? (
                <div className="p-8 text-center text-xs text-muted-foreground">Loading your activity...</div>
              ) : submissions.length === 0 ? (
                <div className="p-10 text-center">
                  <CheckCircle2 size={36} className="text-primary/50 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-foreground">No task submissions yet</p>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                    Head over to the tasks marketplace to complete your first task and submit proof.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#262626]">
                  {submissions.slice(0, 8).map((sub) => (
                    <div key={sub.id} className="p-4 sm:px-5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{sub.websiteName}</p>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">{sub.proofText}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-primary">+${Number(sub.earnedAmount).toFixed(2)}</p>
                        <span
                          className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full mt-1 ${
                            sub.status === "approved"
                              ? "bg-primary/10 text-primary border border-primary/30"
                              : sub.status === "rejected"
                              ? "bg-red-500/10 text-red-400 border border-red-500/30"
                              : "bg-zinc-800 text-muted-foreground border border-zinc-700"
                          }`}
                        >
                          {sub.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Real Transactions */}
        {activeTab === "transactions" && (
          <div className="rounded-2xl bg-muted border border-border overflow-hidden">
            <div className="p-5 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-bold text-foreground text-base">Transactions History</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Survey credits, deposits, and withdrawals</p>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/deposit"
                  className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold text-xs px-3.5 py-1.5 rounded-lg hover:bg-sky-600 transition-colors"
                >
                  Deposit
                </Link>
                <Link
                  href="/withdraw"
                  className="bg-[#262626] text-foreground font-bold text-xs px-3.5 py-1.5 rounded-lg hover:bg-[#333333] transition-colors"
                >
                  Withdraw
                </Link>
              </div>
            </div>

            {transactions.length === 0 ? (
              <div className="p-12 text-center">
                <Clock size={36} className="text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-semibold text-foreground">No transactions recorded yet</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                  Your survey earnings, deposits, and withdrawals will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-card text-muted-foreground text-xs uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-5">Date</th>
                      <th className="py-3 px-5">Type</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] text-foreground">
                    {transactions.map((tx) => {
                      const isCredit =
                        tx.type === "deposit" ||
                        tx.type === "survey_credit" ||
                        tx.type === "cpx_survey" ||
                        tx.type === "bitlabs_offer";
                      const typeLabel =
                        tx.type === "survey_credit" || tx.type === "cpx_survey" || tx.type === "bitlabs_offer"
                          ? "Survey Credit"
                          : tx.type;
                      return (
                        <tr key={tx.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3.5 px-5 font-medium text-xs text-muted-foreground">
                            {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : tx.date || "Recent"}
                          </td>
                          <td className="py-3.5 px-5 font-semibold text-foreground capitalize">
                            {typeLabel}
                            {tx.notes && <span className="block text-xs text-muted-foreground font-normal">{tx.notes}</span>}
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                                tx.status === "approved" || tx.status === "completed"
                                  ? "text-primary bg-primary/10 border border-primary/30"
                                  : tx.status === "rejected" || tx.status === "declined"
                                  ? "text-red-400 bg-red-500/10 border border-red-500/30"
                                  : "text-muted-foreground bg-zinc-800 border border-zinc-700"
                              }`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td
                            className={`py-3.5 px-5 text-right font-black ${
                              isCredit ? "text-primary" : "text-foreground"
                            }`}
                          >
                            {isCredit ? "+" : "-"}${Number(tx.amount || 0).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Referrals Section */}
        {activeTab === "referrals" && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-muted border border-border p-6 sm:p-8">
              <div className="max-w-2xl">
                <span className="text-xs font-black uppercase tracking-wider text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
                  Referral Network
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-foreground mt-3">
                  Invite Workers & Advertisers
                </h2>
                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                  Share your unique referral link. Earn $0.0015 referral bonus for every friend who registers with your link!
                </p>

                {/* Referral Link Copy Box */}
                <div className="mt-6 flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 bg-background border border-border rounded-2xl px-4 py-3 flex items-center justify-between text-sm text-foreground font-mono overflow-hidden">
                    <span className="truncate">{referralLink}</span>
                  </div>
                  <button
                    onClick={copyReferralLink}
                    className="inline-flex items-center justify-center gap-2 bg-[#262626] hover:bg-[#333333] text-foreground font-bold px-6 py-3 rounded-2xl border border-border transition-all shrink-0 cursor-pointer"
                  >
                    {copied ? <Check size={18} className="text-primary" /> : <Copy size={18} />}
                    {copied ? "Copied!" : "Copy Link"}
                  </button>
                </div>

                {/* Share on WhatsApp Button */}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    onClick={shareOnWhatsApp}
                    className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold px-7 py-3.5 rounded-2xl transition-all shadow-lg shadow-primary/25 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                  >
                    <Share2 size={18} className="stroke-[2.5]" />
                    Share on WhatsApp
                  </button>
                </div>
              </div>
            </div>

            {/* Referrals Stats Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-muted border border-border p-5 text-center">
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Total Referrals</p>
                <p className="text-3xl font-black text-foreground mt-2">{referralStats.totalReferrals}</p>
                <p className="text-xs text-muted-foreground mt-1">Friends joined</p>
              </div>
              <div className="rounded-2xl bg-muted border border-emerald-500/30 p-5 text-center bg-emerald-500/5">
                <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">Bonus / Referral</p>
                <p className="text-3xl font-black text-primary mt-2">$0.0015</p>
                <p className="text-xs text-muted-foreground mt-1">Earned: ${(referralStats.totalReferrals * 0.0015).toFixed(4)}</p>
              </div>
              <div className="rounded-2xl bg-muted border border-border p-5 text-center">
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Referral Code</p>
                <p className="text-3xl font-mono font-black text-primary mt-2">{referralCode}</p>
                <p className="text-xs text-muted-foreground mt-1">Active identifier</p>
              </div>
            </div>
          </div>
        )}
        </>
        )}
      </main>

      
    </div>
  );
}