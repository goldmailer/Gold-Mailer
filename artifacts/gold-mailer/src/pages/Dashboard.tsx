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
} from "lucide-react";
import { getPrimeOfferwallUrl } from "../lib/surveys/prime";
import { Sidebar } from "@/components/Sidebar";
import { NotificationBell } from "@/components/NotificationBell";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";
import { useToast } from "@/hooks/use-toast";
import { AdUnit } from "@/components/AdUnit";
import { Button } from "@/components/ui/button";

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
  provider: "Prime Surveys" | "CPX" | "BitLabs";
  href: string;
}

const BITLABS_TOKEN =
  import.meta.env.VITE_BITLABS_TOKEN ||
  import.meta.env.VITE_BITLABS_APP_TOKEN ||
  import.meta.env.VITE_BITLABS_OFFERWALL_TOKEN ||
  "81fdaa8f-fd8c-41e7-9010-459713b88e45";

const BitLabsSDK = {
  show: async ({ token, userId }: { token: string; userId: string | number }): Promise<SurveyCardItem[]> => {
    const activeToken = token || BITLABS_TOKEN;
    const uid = String(userId || "");
    if (!activeToken || !uid || uid === "0") return [];
    try {
      const res = await fetch("https://api.bitlabs.ai/v2/client/surveys?platform=WEB", {
        headers: {
          "X-Api-Token": activeToken,
          "X-User-Id": uid,
          Accept: "application/json",
        },
      });
      if (!res.ok) return [];
      const json = await res.json();
      const rawSurveys = json?.data?.surveys;
      if (!Array.isArray(rawSurveys) || rawSurveys.length === 0) return [];
      return rawSurveys.map((s: any, idx: number): SurveyCardItem => {
        const rawVal = parseFloat(String(s.cpi ?? s.value ?? "0")) || 0;
        const payoutUsd = rawVal > 10 ? Number((rawVal / 700).toFixed(2)) : Number(rawVal.toFixed(2));
        const category =
          typeof s.category === "object" && s.category?.name
            ? String(s.category.name)
            : String(s.category || "Consumer Survey");
        return {
          id: String(s.id || `bl-${idx}`),
          title: `${category} Survey #${String(s.id || idx + 101).slice(-4)}`,
          category,
          durationMinutes: Math.max(1, Math.round(Number(s.loi) || 5)),
          payoutUsd: payoutUsd > 0 ? payoutUsd : 0.5,
          rating: Number(s.rating) || 4.8,
          href:
            s.click_url ||
            `https://web.bitlabs.ai?token=${encodeURIComponent(activeToken)}&uid=${encodeURIComponent(uid)}`,
        };
      });
    } catch {
      return [];
    }
  },
};

if (typeof window !== "undefined") {
  (window as any).BitLabsSDK = BitLabsSDK;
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
  const [surveyTab, setSurveyTab] = useState<"cpx" | "bitlabs" | "prime">(() =>
    typeof window !== "undefined" && window.location.pathname.includes("bitlabs") ? "bitlabs" : "cpx"
  );
  const [activeModalProvider, setActiveModalProvider] = useState<{
    id: string;
    name: string;
    iconBg: string;
  } | null>(null);
  const [modalUrl, setModalUrl] = useState<string>("");
  const [iframeLoading, setIframeLoading] = useState(true);

  const handleStartProviderSurvey = (provider: {
    id: string;
    name: string;
    iconBg: string;
    getUrl: (uid: string) => string;
  }) => {
    const uid = String(user?.id || 1);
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
  const [bitlabsOffers, setBitlabsOffers] = useState<SurveyCardItem[]>([]);
  const [activeInlineSurvey, setActiveInlineSurvey] = useState<{
    url: string;
    title: string;
    provider: string;
    coins: number;
  } | null>(null);
  const [inlineLoading, setInlineLoading] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [surveyConfig, setSurveyConfig] = useState<{
    offerwalls?: { prime?: string; cpx?: string; bitlabs?: string };
    cpxHash?: string;
  }>({});
  const [bitlabsToken, setBitlabsToken] = useState<string>(BITLABS_TOKEN);
  const [surveysLoading, setSurveysLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  const seenSurveyTxIds = useRef<Set<string>>(new Set());
  const initializedTxRef = useRef(false);

  const userId = user?.id ?? 0;
  const cpxDirectUrl = `/api/surveys/cpx-direct${user?.id ? "?userId=" + user.id : ""}`;
  const bitlabsOfferwallUrl = `https://web.bitlabs.ai?token=${encodeURIComponent(bitlabsToken)}&uid=${encodeURIComponent(String(userId))}`;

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

        const primeItems: SurveyCardItem[] = list
          .filter((s: any) => s.provider === "Prime Surveys" || s.provider === "Prime")
          .map((s: any) => ({
            id: s.id,
            title: s.title,
            category: s.category || "Prime Market Study",
            durationMinutes: parseInt(s.time) || s.durationMinutes || 12,
            payoutUsd: parseFloat(String(s.reward).replace(/[^0-9.]/g, "")) || 0.86,
            coins: s.coins || Math.round((parseFloat(String(s.reward).replace(/[^0-9.]/g, "")) || 0.86) * 1000),
            rating: s.rating || 4.9,
            provider: "Prime Surveys" as const,
            href: s.url,
          }));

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

        const blItems: SurveyCardItem[] = list
          .filter((s: any) => s.provider === "BitLabs")
          .map((s: any) => ({
            id: s.id,
            title: s.title,
            category: s.category || "BitLabs Survey",
            durationMinutes: parseInt(s.time) || s.durationMinutes || 10,
            payoutUsd: parseFloat(String(s.reward).replace(/[^0-9.]/g, "")) || 0.75,
            coins: s.coins || Math.round((parseFloat(String(s.reward).replace(/[^0-9.]/g, "")) || 0.75) * 1000),
            rating: s.rating || 4.8,
            provider: "BitLabs" as const,
            href: s.url,
          }));

        setPrimeSurveys(primeItems);
        setCpxSurveys(cpxItems);
        setBitlabsOffers(blItems);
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
      : `https://tasknest.name.ng/register?ref=${referralCode}`;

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
      `Join me on Task Nest to complete simple tasks and earn payouts! Register here: ${referralLink}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  };

  const surveyProviders = [
    {
      id: "bitlabs",
      name: "BitLabs",
      badge: "Instant Credit",
      color: "#00d2ff",
      iconBg: "bg-[#00d2ff]/10 text-[#00d2ff] border-[#00d2ff]/30",
      availableCount: "15+ Surveys",
      rewardRange: "$0.25 - $2.50",
      avgTime: "5 - 15m",
      description: "Instant qualifications & auto balance credit",
      getUrl: (uid: string) => surveyConfig?.offerwalls?.bitlabs ||
        `https://web.bitlabs.ai?token=${encodeURIComponent(bitlabsToken)}&uid=${encodeURIComponent(uid)}&email=${encodeURIComponent(user?.email || '')}`,
    },
    {
      id: "cpx",
      name: "CPX Research",
      badge: "Top Payouts",
      color: "#ff8800",
      iconBg: "bg-[#ff8800]/10 text-[#ff8800] border-[#ff8800]/30",
      availableCount: "18+ Surveys",
      rewardRange: "$0.30 - $3.00",
      avgTime: "8 - 20m",
      description: "Global router with partial compensation",
      getUrl: (uid: string) => surveyConfig?.offerwalls?.cpx || `/api/surveys/cpx-direct?userId=${uid}&email=${encodeURIComponent(user?.email || '')}`,
    },
    {
      id: "prime",
      name: "Prime Surveys",
      badge: "TheoremReach",
      color: "#a855f7",
      iconBg: "bg-[#a855f7]/10 text-[#a855f7] border-[#a855f7]/30",
      availableCount: "12+ Surveys",
      rewardRange: "$0.50 - $3.00",
      avgTime: "5 - 15m",
      description: "TheoremReach profiler & high paying studies",
      getUrl: (uid: string) => surveyConfig?.offerwalls?.prime || getPrimeOfferwallUrl(uid) + (user?.email ? '&email=' + encodeURIComponent(user.email) : ''),
    },
  ];

  const handleOpenSurvey = (href: string) => {
    window.open(href, "_blank", "noopener,noreferrer");
  };

  const displayedBitlabsOffers: SurveyCardItem[] = bitlabsOffers;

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
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col font-sans selection:bg-[#00ff88] selection:text-black">
      {/* Desktop / Tablet Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 pb-24 md:pb-12 pt-6 px-4 sm:px-6 lg:pl-72 lg:pr-8 max-w-7xl mx-auto w-full">
        {/* Top Header with Synchronized Header Balance */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-widest text-[#00ff88] font-black px-2.5 py-0.5 rounded-full bg-[#00ff88]/10 border border-[#00ff88]/20 flex items-center gap-1.5">
                <Sparkles size={12} className="text-[#00ff88]" />
                DASHBOARD
              </span>
              <span className="text-xs text-[#888888] font-medium">Real-Time Stats</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2 text-white">
              Welcome back, <span className="text-white">{user?.firstName || "Worker"}</span> 👋
            </h1>
            <p className="text-xs sm:text-sm text-[#888888] mt-1">
              Live account statistics, surveys, deposit & withdrawal tracking, and referral activity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Header Balance Badge showing exact same value as Top Balance Card */}
            <Link
              href="/transactions"
              data-testid="header-balance"
              className="inline-flex items-center gap-2 rounded-xl bg-[#141414] border border-[#262626] hover:border-[#00ff88]/50 px-3.5 py-2 text-sm font-black text-white transition-colors"
              title="Wallet & Transaction History"
            >
              <Wallet size={15} className="text-[#00ff88]" />
              <span className="tabular-nums">${liveBalance.toFixed(2)}</span>
              {convertCurrency(liveBalance).currencyCode !== "USD" && (
                <span className="text-[11px] text-[#888888] font-normal hidden sm:inline">
                  (≈ {convertCurrency(liveBalance).symbol}{convertCurrency(liveBalance).formatted})
                </span>
              )}
            </Link>
            <NotificationBell />
            <Link
              href="/tasks"
              className="inline-flex items-center justify-center gap-2 bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold text-sm px-5 py-2.5 rounded-xl transition-all shadow-lg shadow-[#00ff88]/20 hover:scale-[1.02] active:scale-[0.98]"
            >
              Browse Tasks
              <ArrowUpRight size={17} className="stroke-[2.5]" />
            </Link>
          </div>
        </div>

        {user && !user.isVerified && (
          <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <ShieldAlert size={20} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-amber-300">Account Verification Required</h3>
                <p className="text-xs text-zinc-300 mt-0.5">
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
          <div className="relative overflow-hidden rounded-2xl bg-[#141414] border border-[#262626] p-5 shadow-lg hover:border-emerald-500/40 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-emerald-500/10 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#888888] uppercase tracking-wider">Total Deposit</span>
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
                  <ArrowDownCircle size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-3xl font-black text-white tracking-tight tabular-nums">
                  ${Number(dashboardStats.totalDeposited).toFixed(2)}
                </p>
                {convertCurrency(Number(dashboardStats.totalDeposited)).currencyCode !== "USD" && (
                  <span className="text-[11px] font-bold text-emerald-400">
                    ≈ {convertCurrency(Number(dashboardStats.totalDeposited)).symbol}{convertCurrency(Number(dashboardStats.totalDeposited)).formatted}
                  </span>
                )}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[#222222] flex items-center justify-between text-xs">
              <span className="text-[#888888]">
                {dashboardStats.pendingDeposits > 0 ? (
                  <span className="text-amber-400 font-bold">{dashboardStats.pendingDeposits} pending</span>
                ) : (
                  <span className="text-zinc-400">Instant gateway</span>
                )}
              </span>
              <Link href="/deposit" className="text-emerald-400 hover:text-emerald-300 font-bold inline-flex items-center gap-0.5">
                + Add Funds <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>

          {/* Card 2: Available Balance */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#18231c] to-[#141414] border border-[#00ff88]/30 p-5 shadow-lg shadow-[#00ff88]/5 hover:border-[#00ff88]/60 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-[#00ff88]/10 rounded-full blur-2xl pointer-events-none group-hover:bg-[#00ff88]/20 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#00ff88] uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00ff88] animate-pulse" />
                  Available Balance
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] group-hover:scale-105 transition-transform">
                  <Wallet size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p data-testid="top-balance-card" className="text-3xl font-black text-white tracking-tight tabular-nums">
                  ${liveBalance.toFixed(2)}
                </p>
                {convertCurrency(liveBalance).currencyCode !== "USD" && (
                  <span className="text-[11px] font-bold text-[#00ff88]">
                    ≈ {convertCurrency(liveBalance).symbol}{convertCurrency(liveBalance).formatted}
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1 text-[#00ff88] font-semibold">
                  <Sparkles size={11} /> {Number(user?.coins || 0).toLocaleString()} Coins
                </span>
                <span>•</span>
                <span>Ready to cash out</span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[#00ff88]/20 flex items-center justify-between text-xs">
              <Link href="/withdraw" className="text-[#00ff88] hover:text-[#00dd77] font-extrabold inline-flex items-center gap-1">
                Withdraw Now <ArrowUpRight size={12} />
              </Link>
              <Link href="/surveys" className="text-zinc-400 hover:text-white font-medium">
                Earn More &rarr;
              </Link>
            </div>
          </div>

          {/* Card 3: Total Withdrawal */}
          <div className="relative overflow-hidden rounded-2xl bg-[#141414] border border-[#262626] p-5 shadow-lg hover:border-cyan-500/40 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-cyan-500/10 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#888888] uppercase tracking-wider">Total Withdrawal</span>
                <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform">
                  <ArrowUpCircle size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-3xl font-black text-white tracking-tight tabular-nums">
                  ${Number(dashboardStats.totalWithdrawn).toFixed(2)}
                </p>
                {convertCurrency(Number(dashboardStats.totalWithdrawn)).currencyCode !== "USD" && (
                  <span className="text-[11px] font-bold text-cyan-400">
                    ≈ {convertCurrency(Number(dashboardStats.totalWithdrawn)).symbol}{convertCurrency(Number(dashboardStats.totalWithdrawn)).formatted}
                  </span>
                )}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[#222222] flex items-center justify-between text-xs">
              <span className="text-[#888888]">
                {dashboardStats.pendingWithdrawals > 0 ? (
                  <span className="text-amber-400 font-bold">{dashboardStats.pendingWithdrawals} processing</span>
                ) : (
                  <span className="text-zinc-400">Payouts direct</span>
                )}
              </span>
              <Link href="/withdraw" className="text-cyan-400 hover:text-cyan-300 font-bold inline-flex items-center gap-0.5">
                History <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>

          {/* Card 4: Advertising Balance */}
          <div className="relative overflow-hidden rounded-2xl bg-[#141414] border border-[#262626] p-5 shadow-lg hover:border-purple-500/40 transition-all duration-200 group flex flex-col justify-between">
            <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-purple-500/10 transition-colors" />
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#888888] uppercase tracking-wider">Advertising Balance</span>
                <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform">
                  <Megaphone size={18} />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <p className="text-3xl font-black text-white tracking-tight tabular-nums">
                  ${Number(dashboardStats.advertisingWallet ?? (user as any)?.advertisingWallet ?? 0).toFixed(2)}
                </p>
                {convertCurrency(Number(dashboardStats.advertisingWallet ?? (user as any)?.advertisingWallet ?? 0)).currencyCode !== "USD" && (
                  <span className="text-[11px] font-bold text-purple-400">
                    ≈ {convertCurrency(Number(dashboardStats.advertisingWallet ?? (user as any)?.advertisingWallet ?? 0)).symbol}{convertCurrency(Number(dashboardStats.advertisingWallet ?? (user as any)?.advertisingWallet ?? 0)).formatted}
                  </span>
                )}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[#222222] flex items-center justify-between text-xs">
              <span className="text-zinc-400">
                For ads & link posts
              </span>
              <Link href="/discover" className="text-purple-400 hover:text-purple-300 font-bold inline-flex items-center gap-0.5">
                Promote <ArrowUpRight size={12} />
              </Link>
            </div>
          </div>
        </div>

        {/* ANALYTICS CHARTS AND BAR GRAPHS (Posts & Deposits Trends) */}
        <section className="mb-8 rounded-2xl bg-[#141414] border border-[#262626] p-5 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#00ff88]/10 border border-[#00ff88]/20 flex items-center justify-center text-[#00ff88]">
                  <BarChart3 size={15} />
                </div>
                <h2 className="text-lg font-black text-white">Performance & Activity Analytics</h2>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/5 border border-white/10 text-zinc-300 px-2 py-0.5 rounded-full">
                  Live Insights
                </span>
              </div>
              <p className="text-xs text-[#888888] mt-1">
                Visual analytics and bar graphs for your promoted posts, views, and deposit volume over time.
              </p>
            </div>

            {/* Timeframe & Filter Controls */}
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <div className="inline-flex rounded-xl bg-[#0a0a0a] border border-[#262626] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setChartMetric("all")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartMetric === "all" ? "bg-[#00ff88] text-black" : "text-[#888888] hover:text-white"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric("deposits")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartMetric === "deposits" ? "bg-[#00ff88] text-black" : "text-[#888888] hover:text-white"
                  }`}
                >
                  Deposits
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric("posts")}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartMetric === "posts" ? "bg-[#00ff88] text-black" : "text-[#888888] hover:text-white"
                  }`}
                >
                  Posts & Views
                </button>
              </div>

              <div className="inline-flex rounded-xl bg-[#0a0a0a] border border-[#262626] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setChartTimeframe("7d")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartTimeframe === "7d" ? "bg-white/15 text-white" : "text-[#888888] hover:text-white"
                  }`}
                >
                  7D
                </button>
                <button
                  type="button"
                  onClick={() => setChartTimeframe("30d")}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    chartTimeframe === "30d" ? "bg-white/15 text-white" : "text-[#888888] hover:text-white"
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
              <div className="rounded-xl border border-[#262626] bg-[#0c0c0c] p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                      <h3 className="font-bold text-white text-sm">Deposit Volume Activity</h3>
                    </div>
                    <span className="text-xs font-bold text-emerald-400 tabular-nums">
                      ${totalRealDeposited.toFixed(2)} Total
                    </span>
                  </div>
                  <p className="text-[11px] text-[#888888] mb-4">
                    Daily deposit inflows and verified funding history from database
                  </p>

                  {totalRealDeposited === 0 || depositChartData.every((d) => d.val === 0) ? (
                    <div className="h-44 w-full flex flex-col items-center justify-center rounded-xl bg-[#141414] border border-[#222222] p-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-[#1a1a1a] border border-[#262626] flex items-center justify-center text-zinc-500 mb-2">
                        <ArrowDownCircle size={18} />
                      </div>
                      <p className="text-xs font-bold text-white">No activity yet</p>
                      <p className="text-[11px] text-[#888888] mt-0.5 max-w-[220px]">
                        Deposit volume is $0.00. Fund your wallet to view real funding trends.
                      </p>
                      <Link
                        href="/deposit"
                        className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#00ff88] hover:underline"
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
                <div className="pt-3 border-t border-[#1f1f1f] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[#888888] font-medium">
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
              <div className="rounded-xl border border-[#262626] bg-[#0c0c0c] p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-purple-400" />
                      <h3 className="font-bold text-white text-sm">Promoted Posts & View Traffic</h3>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="flex items-center gap-1 text-purple-400 font-bold tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-purple-400" /> {totalPromotedCount} Posts
                      </span>
                      <span className="flex items-center gap-1 text-[#00ff88] font-bold tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-[#00ff88]" /> {totalPromotedViews} Views
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#888888] mb-4">
                    Real campaign posts and verified interactions from database
                  </p>

                  {totalPromotedCount === 0 && totalPromotedViews === 0 ? (
                    <div className="h-44 w-full flex flex-col items-center justify-center rounded-xl bg-[#141414] border border-[#222222] p-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-[#1a1a1a] border border-[#262626] flex items-center justify-center text-zinc-500 mb-2">
                        <Eye size={18} />
                      </div>
                      <p className="text-xs font-bold text-white">No activity yet</p>
                      <p className="text-[11px] text-[#888888] mt-0.5 max-w-[240px]">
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
                                <circle cx={x} cy={viewsY} r="3" fill="#00ff88" />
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
                <div className="pt-3 border-t border-[#1f1f1f] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-purple-400 font-bold tabular-nums">
                      <Eye size={13} /> {totalPromotedViews} Views
                    </span>
                    <span className="text-[#888888]">• {totalPromotedCount} Promoted Posts</span>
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
        <section className="mb-8 rounded-2xl bg-[#1a1a1a] border border-[#262626] p-4 sm:p-5 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <Layers size={18} className="text-[#00ff88]" />
                <h2 className="text-lg sm:text-xl font-black text-white">Available Surveys</h2>
                <span className="text-[10px] font-bold bg-[#00ff88]/10 text-[#00ff88] border border-[#00ff88]/30 px-2 py-0.5 rounded-full">
                  3 Active Providers
                </span>
              </div>
              <p className="text-xs text-[#888888] mt-0.5">
                Complete research studies and surveys for automatic balance payouts.
              </p>
            </div>
            <Link
              href="/surveys"
              className="text-xs text-[#00ff88] hover:text-[#00dd77] font-bold inline-flex items-center gap-1 transition-colors self-start sm:self-auto"
            >
              View Full Survey Catalog &rarr;
            </Link>
          </div>

          {/* MOBILE: Small App-Sized Grid (3 columns on mobile, matching requested app icon look) */}
          <div className="grid grid-cols-3 sm:hidden gap-2.5 mb-4">
            {surveyProviders.map((provider) => (
              <button
                key={provider.id}
                type="button"
                onClick={() => handleStartProviderSurvey(provider)}
                className="group flex flex-col items-center justify-center p-3 rounded-2xl bg-[#141414] border border-[#262626] hover:border-[#00ff88]/50 active:scale-95 transition-all text-center relative overflow-hidden"
              >
                {/* Mini badge */}
                <span className="text-[8px] font-black uppercase text-[#00ff88] bg-[#00ff88]/10 border border-[#00ff88]/20 px-1.5 py-0.5 rounded-full mb-1.5 line-clamp-1">
                  {provider.badge}
                </span>
                {/* App icon */}
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center font-black text-sm mb-1.5 shadow-md group-hover:scale-105 transition-transform ${provider.iconBg}`}
                >
                  {provider.name.slice(0, 2).toUpperCase()}
                </div>
                {/* Name */}
                <span className="font-extrabold text-white text-[11px] leading-tight truncate w-full">
                  {provider.name}
                </span>
                {/* Reward */}
                <span className="text-[10px] font-black text-[#00ff88] mt-0.5 tabular-nums">
                  {provider.rewardRange.split(" - ")[1] || provider.rewardRange}
                </span>
                <span className="text-[8px] text-[#888888]">{provider.avgTime}</span>
              </button>
            ))}
          </div>

          {/* TABLET / DESKTOP: Extended Responsive Provider Cards */}
          <div className="hidden sm:grid sm:grid-cols-3 gap-3 mb-5">
            {surveyProviders.map((provider) => (
              <div
                key={provider.id}
                className="group rounded-xl border border-[#262626] bg-[#141414] p-3.5 hover:border-[#00ff88]/40 transition-all duration-200 flex flex-col justify-between shadow-sm"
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
                        <h3 className="font-bold text-white text-xs sm:text-sm truncate group-hover:text-[#00ff88] transition-colors">
                          {provider.name}
                        </h3>
                        <span className="text-[10px] text-[#888888] font-medium block">
                          {provider.availableCount}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-zinc-300 shrink-0">
                      {provider.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#888888] mb-2.5 line-clamp-1 leading-snug">
                    {provider.description}
                  </p>
                  <div className="flex items-center justify-between text-[11px] border-t border-[#222222] pt-2 mb-2.5">
                    <div>
                      <span className="text-[9px] uppercase font-bold text-[#666666] block">Payout</span>
                      <span className="font-extrabold text-[#00ff88] text-xs tabular-nums">
                        {provider.rewardRange}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] uppercase font-bold text-[#666666] block">Time</span>
                      <span className="text-zinc-300 font-semibold text-xs">
                        {provider.avgTime}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  <Button
                    size="sm"
                    onClick={() => handleStartProviderSurvey(provider)}
                    className="col-span-3 bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm"
                  >
                    Start Survey
                  </Button>
                  <a
                    href={provider.getUrl(String(user?.id || 1))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="col-span-1 border border-white/10 bg-white/5 hover:bg-white/10 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white transition-colors h-8"
                    title={`Open ${provider.name} in new tab`}
                  >
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Tabbed individual live survey feeds */}
          <div className="pt-3 border-t border-[#262626]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Direct Survey Opportunities
              </span>
              {/* 3 Tabs: [CPX Surveys] [BitLabs Offers] [Prime Surveys] */}
              <div className="flex items-center gap-1.5 bg-[#141414] p-1 rounded-xl border border-[#262626] w-fit">
                <button
                  type="button"
                  onClick={() => setSurveyTab("cpx")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    surveyTab === "cpx"
                      ? "bg-[#00ff88] text-black"
                      : "text-[#888888] hover:text-white"
                  }`}
                >
                  CPX ({cpxSurveys.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSurveyTab("bitlabs")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    surveyTab === "bitlabs"
                      ? "bg-[#00ff88] text-black"
                      : "text-[#888888] hover:text-white"
                  }`}
                >
                  BitLabs ({displayedBitlabsOffers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSurveyTab("prime")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    surveyTab === "prime"
                      ? "bg-[#00ff88] text-black"
                      : "text-[#888888] hover:text-white"
                  }`}
                >
                  Prime Surveys ({primeSurveys.length || 1})
                </button>
              </div>
            </div>

            {/* CPX Surveys Tab Content */}
            {surveyTab === "cpx" && (
              <div>
                {surveysLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-28 rounded-2xl bg-[#141414] border border-[#262626] animate-pulse" />
                    ))}
                  </div>
                ) : cpxSurveys.length === 0 ? (
                  <div className="rounded-2xl bg-[#141414] border border-[#262626] p-6 text-center space-y-3">
                    <p className="text-sm font-bold text-white">
                      No activity yet
                    </p>
                    <p className="text-xs text-[#888888] max-w-md mx-auto">
                      No real surveys currently found in database. Check back soon or visit the CPX portal.
                    </p>
                    <Button
                      size="sm"
                      onClick={() => handleStartProviderSurvey(surveyProviders[1])}
                      className="px-4 py-2 rounded-xl bg-[#00ff88] text-black font-extrabold text-xs hover:bg-[#00dd77] transition-all cursor-pointer h-8 shadow-sm"
                    >
                      Open CPX Research
                    </Button>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {cpxSurveys.map((survey) => (
                      <div
                        key={survey.id}
                        className="bg-[#141414] border border-[#262626] rounded-xl p-3 flex flex-col justify-between gap-2 hover:border-[#00ff88]/40 transition-colors"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-bold text-[#888888] uppercase tracking-wider truncate">
                              {survey.category}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-semibold shrink-0">
                              <Star size={11} className="fill-amber-400 text-amber-400" />
                              {(survey.rating || 4.8).toFixed(1)}
                            </span>
                          </div>
                          <p className="font-bold text-white text-xs line-clamp-1">{survey.title}</p>
                          <p className="text-[11px] text-[#888888] mt-0.5 flex items-center gap-1">
                            <Clock size={11} className="text-[#00ff88]" /> {survey.durationMinutes} mins
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[#222222] flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-[#00ff88]">
                            +${Number(survey.payoutUsd).toFixed(2)}
                          </span>
                          <Button
                            size="sm"
                            onClick={() => handleOpenSurvey(survey.href)}
                            className="h-7 px-3 text-[11px] bg-[#00ff88] text-black font-black hover:bg-[#00dd77] rounded-lg"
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

            {/* BitLabs Offers Tab Content */}
            {surveyTab === "bitlabs" && (
              <div>
                {surveysLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-28 rounded-2xl bg-[#141414] border border-[#262626] animate-pulse" />
                    ))}
                  </div>
                ) : displayedBitlabsOffers.length === 0 ? (
                  <div className="rounded-2xl bg-[#141414] border border-[#262626] p-6 text-center space-y-3">
                    <p className="text-sm font-bold text-white">
                      No activity yet
                    </p>
                    <p className="text-xs text-[#888888] max-w-md mx-auto">
                      No real BitLabs surveys currently found in database. Check back soon or open the BitLabs portal.
                    </p>
                    <Button
                      size="sm"
                      onClick={() => handleStartProviderSurvey(surveyProviders[0])}
                      className="px-4 py-2 rounded-xl bg-[#00ff88] text-black font-extrabold text-xs hover:bg-[#00dd77] transition-all cursor-pointer h-8 shadow-sm"
                    >
                      Open BitLabs
                    </Button>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {displayedBitlabsOffers.map((offer) => (
                      <div
                        key={offer.id}
                        className="bg-[#141414] border border-[#262626] rounded-xl p-3 flex flex-col justify-between gap-2 hover:border-[#00ff88]/40 transition-colors"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-bold text-[#888888] uppercase tracking-wider truncate">
                              {offer.category}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-semibold shrink-0">
                              <Star size={11} className="fill-amber-400 text-amber-400" />
                              {(offer.rating || 4.8).toFixed(1)}
                            </span>
                          </div>
                          <p className="font-bold text-white text-xs line-clamp-1">{offer.title}</p>
                          <p className="text-[11px] text-[#888888] mt-0.5 flex items-center gap-1">
                            <Clock size={11} className="text-[#00ff88]" /> {offer.durationMinutes} mins
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[#222222] flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-[#00ff88]">
                            +${Number(offer.payoutUsd).toFixed(2)}
                          </span>
                          <Button
                            size="sm"
                            onClick={() => handleOpenSurvey(offer.href)}
                            className="h-7 px-3 text-[11px] bg-[#00ff88] text-black font-black hover:bg-[#00dd77] rounded-lg"
                          >
                            Take Offer <ExternalLink size={11} className="ml-1" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Prime Surveys Tab Content */}
            {surveyTab === "prime" && (
              <div>
                {surveysLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-28 rounded-2xl bg-[#141414] border border-[#262626] animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {/* Main Prime Surveys Card matching top card design (green border, PR logo, Payout $0.50 - $3.00, TIME 5-15m, Start Survey button opening TheoremReach in new tab) */}
                      <div className="group rounded-xl border border-[#00ff88]/50 bg-[#141414] p-3.5 hover:border-[#00ff88] transition-all duration-200 flex flex-col justify-between shadow-sm">
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="h-8 w-8 rounded-xl border flex items-center justify-center font-black text-xs shrink-0 shadow-inner bg-[#a855f7]/10 text-[#a855f7] border-[#a855f7]/30">
                                PR
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-bold text-white text-xs sm:text-sm truncate group-hover:text-[#00ff88] transition-colors">
                                  Prime Surveys
                                </h3>
                                <span className="text-[10px] text-[#888888] font-medium block">
                                  12+ Surveys
                                </span>
                              </div>
                            </div>
                            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-zinc-300 shrink-0">
                              TheoremReach
                            </span>
                          </div>
                          <p className="text-[11px] text-[#888888] mb-2.5 line-clamp-1 leading-snug">
                            TheoremReach profiler &amp; high paying studies
                          </p>
                          <div className="flex items-center justify-between text-[11px] border-t border-[#222222] pt-2 mb-2.5">
                            <div>
                              <span className="text-[9px] uppercase font-bold text-[#666666] block">Payout</span>
                              <span className="font-extrabold text-[#00ff88] text-xs tabular-nums">
                                $0.50 - $3.00
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[9px] uppercase font-bold text-[#666666] block">Time</span>
                              <span className="text-zinc-300 font-semibold text-xs">
                                5 - 15m
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                          <Button
                            size="sm"
                            onClick={() => handleOpenSurvey(surveyProviders[2].getUrl(String(user?.id || 1)))}
                            className="col-span-3 bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm"
                          >
                            Start Survey
                          </Button>
                          <a
                            href={surveyProviders[2].getUrl(String(user?.id || 1))}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="col-span-1 border border-white/10 bg-white/5 hover:bg-white/10 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white transition-colors h-8"
                            title="Open Prime Surveys in new tab"
                          >
                            <ExternalLink size={13} />
                          </a>
                        </div>
                      </div>

                      {/* Individual Prime Survey Cards */}
                      {primeSurveys.map((survey) => (
                        <div
                          key={survey.id}
                          className="group rounded-xl border border-[#00ff88]/40 bg-[#141414] p-3.5 hover:border-[#00ff88] transition-all duration-200 flex flex-col justify-between shadow-sm"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="h-8 w-8 rounded-xl border flex items-center justify-center font-black text-xs shrink-0 shadow-inner bg-[#a855f7]/10 text-[#a855f7] border-[#a855f7]/30">
                                  PR
                                </div>
                                <div className="min-w-0">
                                  <h3 className="font-bold text-white text-xs sm:text-sm truncate group-hover:text-[#00ff88] transition-colors">
                                    {survey.title}
                                  </h3>
                                  <span className="text-[10px] text-[#888888] font-medium block">
                                    {survey.category}
                                  </span>
                                </div>
                              </div>
                              <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-zinc-300 shrink-0">
                                TheoremReach
                              </span>
                            </div>
                            <p className="text-[11px] text-[#888888] mb-2.5 line-clamp-1 leading-snug">
                              Prime Surveys • $0.50 - $3.00 • 5 - 15m
                            </p>
                            <div className="flex items-center justify-between text-[11px] border-t border-[#222222] pt-2 mb-2.5">
                              <div>
                                <span className="text-[9px] uppercase font-bold text-[#666666] block">Payout</span>
                                <span className="font-extrabold text-[#00ff88] text-xs tabular-nums">
                                  +${Number(survey.payoutUsd).toFixed(2)} ($0.50 - $3.00)
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-[9px] uppercase font-bold text-[#666666] block">Time</span>
                                <span className="text-zinc-300 font-semibold text-xs">
                                  {survey.durationMinutes ? `${survey.durationMinutes}m` : "5 - 15m"}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5 pt-1">
                            <Button
                              size="sm"
                              onClick={() => handleOpenSurvey(survey.href || surveyProviders[2].getUrl(String(user?.id || 1)))}
                              className="col-span-3 bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm"
                            >
                              Start Survey
                            </Button>
                            <a
                              href={survey.href || surveyProviders[2].getUrl(String(user?.id || 1))}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="col-span-1 border border-white/10 bg-white/5 hover:bg-white/10 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white transition-colors h-8"
                              title="Open Prime Survey in new tab"
                            >
                              <ExternalLink size={13} />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>

                    {primeSurveys.length === 0 && (
                      <div className="rounded-xl bg-[#141414] border border-[#00ff88]/30 p-5 text-center space-y-3">
                        <p className="text-xs sm:text-sm font-bold text-white">
                          No surveys for you right now, check back later
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleOpenSurvey(surveyProviders[2].getUrl(String(user?.id || 1)))}
                            className="px-4 py-2 rounded-lg bg-[#00ff88] text-black font-extrabold text-xs hover:bg-[#00dd77] transition-all cursor-pointer h-8 shadow-sm"
                          >
                            Launch Prime Offerwall
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="flex gap-2 mb-6 border-b border-[#262626] pb-3">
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
                  ? "bg-[#00ff88] text-black"
                  : "text-[#888888] hover:text-white hover:bg-[#1a1a1a]"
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
            <div className="rounded-2xl bg-[#1a1a1a] border border-[#262626] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-white text-base">Ready to earn more today?</h3>
                <p className="text-xs text-[#888888] mt-0.5">
                  Browse available tasks, submit your proof, or invite friends with your referral link.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/discover"
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-400 to-[#00ff88] hover:from-emerald-300 hover:to-[#00dd77] text-black font-black text-xs px-4 py-2.5 rounded-xl transition-all shadow-md shadow-[#00ff88]/20"
                >
                  <Compass size={14} /> Discover Links (Earn Coins)
                </Link>
                <Link
                  href="/tasks"
                  className="inline-flex items-center gap-1.5 bg-[#262626] hover:bg-[#333333] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all"
                >
                  <ClipboardList size={14} /> Available Tasks
                </Link>
                <Link
                  href="/deposit"
                  className="inline-flex items-center gap-1.5 bg-[#262626] hover:bg-[#333333] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all"
                >
                  <ArrowDownCircle size={14} className="text-[#00ff88]" /> Deposit
                </Link>
                <Link
                  href="/withdraw"
                  className="inline-flex items-center gap-1.5 bg-[#262626] hover:bg-[#333333] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all"
                >
                  <ArrowUpCircle size={14} className="text-[#00ff88]" /> Withdraw
                </Link>
              </div>
            </div>

            {/* Recent Task Submissions */}
            <div className="rounded-2xl bg-[#1a1a1a] border border-[#262626] overflow-hidden">
              <div className="p-5 border-b border-[#262626] flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-white text-base">Recent Task Submissions</h3>
                  <p className="text-xs text-[#888888] mt-0.5">Track your proof approvals and task rewards</p>
                </div>
                <Link href="/tasks" className="text-xs font-bold text-[#00ff88] hover:underline">
                  View All &rarr;
                </Link>
              </div>

              {loading ? (
                <div className="p-8 text-center text-xs text-[#888888]">Loading your activity...</div>
              ) : submissions.length === 0 ? (
                <div className="p-10 text-center">
                  <CheckCircle2 size={36} className="text-[#00ff88]/50 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-white">No task submissions yet</p>
                  <p className="text-xs text-[#888888] mt-1 max-w-sm mx-auto">
                    Head over to the tasks marketplace to complete your first task and submit proof.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#262626]">
                  {submissions.slice(0, 8).map((sub) => (
                    <div key={sub.id} className="p-4 sm:px-5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{sub.websiteName}</p>
                        <p className="text-xs text-[#888888] truncate mt-0.5">{sub.proofText}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black text-[#00ff88]">+${Number(sub.earnedAmount).toFixed(2)}</p>
                        <span
                          className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full mt-1 ${
                            sub.status === "approved"
                              ? "bg-[#00ff88]/10 text-[#00ff88] border border-[#00ff88]/30"
                              : sub.status === "rejected"
                              ? "bg-red-500/10 text-red-400 border border-red-500/30"
                              : "bg-zinc-800 text-zinc-400 border border-zinc-700"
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
          <div className="rounded-2xl bg-[#1a1a1a] border border-[#262626] overflow-hidden">
            <div className="p-5 border-b border-[#262626] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white text-base">Transactions History</h3>
                <p className="text-xs text-[#888888] mt-0.5">Survey credits, deposits, and withdrawals</p>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/deposit"
                  className="bg-[#00ff88] text-black font-extrabold text-xs px-3.5 py-1.5 rounded-lg hover:bg-[#00dd77] transition-colors"
                >
                  Deposit
                </Link>
                <Link
                  href="/withdraw"
                  className="bg-[#262626] text-white font-bold text-xs px-3.5 py-1.5 rounded-lg hover:bg-[#333333] transition-colors"
                >
                  Withdraw
                </Link>
              </div>
            </div>

            {transactions.length === 0 ? (
              <div className="p-12 text-center">
                <Clock size={36} className="text-[#888888] mx-auto mb-3" />
                <p className="text-sm font-semibold text-white">No transactions recorded yet</p>
                <p className="text-xs text-[#888888] mt-1 max-w-sm mx-auto">
                  Your survey earnings, deposits, and withdrawals will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#141414] text-[#888888] text-xs uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-5">Date</th>
                      <th className="py-3 px-5">Type</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] text-white">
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
                          <td className="py-3.5 px-5 font-medium text-xs text-[#888888]">
                            {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : tx.date || "Recent"}
                          </td>
                          <td className="py-3.5 px-5 font-semibold text-white capitalize">
                            {typeLabel}
                            {tx.notes && <span className="block text-xs text-[#888888] font-normal">{tx.notes}</span>}
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                                tx.status === "approved" || tx.status === "completed"
                                  ? "text-[#00ff88] bg-[#00ff88]/10 border border-[#00ff88]/30"
                                  : tx.status === "rejected" || tx.status === "declined"
                                  ? "text-red-400 bg-red-500/10 border border-red-500/30"
                                  : "text-zinc-400 bg-zinc-800 border border-zinc-700"
                              }`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td
                            className={`py-3.5 px-5 text-right font-black ${
                              isCredit ? "text-[#00ff88]" : "text-white"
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
            <div className="rounded-2xl bg-[#1a1a1a] border border-[#262626] p-6 sm:p-8">
              <div className="max-w-2xl">
                <span className="text-xs font-black uppercase tracking-wider text-[#00ff88] bg-[#00ff88]/10 px-3 py-1 rounded-full border border-[#00ff88]/20">
                  Referral Network
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-3">
                  Invite Workers & Advertisers
                </h2>
                <p className="text-sm text-[#888888] mt-2 leading-relaxed">
                  Share your unique referral link. Earn $0.0015 referral bonus for every friend who registers with your link!
                </p>

                {/* Referral Link Copy Box */}
                <div className="mt-6 flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 bg-[#0a0a0a] border border-[#262626] rounded-2xl px-4 py-3 flex items-center justify-between text-sm text-zinc-300 font-mono overflow-hidden">
                    <span className="truncate">{referralLink}</span>
                  </div>
                  <button
                    onClick={copyReferralLink}
                    className="inline-flex items-center justify-center gap-2 bg-[#262626] hover:bg-[#333333] text-white font-bold px-6 py-3 rounded-2xl border border-white/10 transition-all shrink-0 cursor-pointer"
                  >
                    {copied ? <Check size={18} className="text-[#00ff88]" /> : <Copy size={18} />}
                    {copied ? "Copied!" : "Copy Link"}
                  </button>
                </div>

                {/* Share on WhatsApp Button */}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    onClick={shareOnWhatsApp}
                    className="inline-flex items-center justify-center gap-2 bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold px-7 py-3.5 rounded-2xl transition-all shadow-lg shadow-[#00ff88]/25 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                  >
                    <Share2 size={18} className="stroke-[2.5]" />
                    Share on WhatsApp
                  </button>
                </div>
              </div>
            </div>

            {/* Referrals Stats Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-[#1a1a1a] border border-[#262626] p-5 text-center">
                <p className="text-xs uppercase tracking-wider text-[#888888] font-semibold">Total Referrals</p>
                <p className="text-3xl font-black text-white mt-2">{referralStats.totalReferrals}</p>
                <p className="text-xs text-[#888888] mt-1">Friends joined</p>
              </div>
              <div className="rounded-2xl bg-[#1a1a1a] border border-emerald-500/30 p-5 text-center bg-emerald-500/5">
                <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">Bonus / Referral</p>
                <p className="text-3xl font-black text-[#00ff88] mt-2">$0.0015</p>
                <p className="text-xs text-zinc-400 mt-1">Earned: ${(referralStats.totalReferrals * 0.0015).toFixed(4)}</p>
              </div>
              <div className="rounded-2xl bg-[#1a1a1a] border border-[#262626] p-5 text-center">
                <p className="text-xs uppercase tracking-wider text-[#888888] font-semibold">Referral Code</p>
                <p className="text-3xl font-mono font-black text-[#00ff88] mt-2">{referralCode}</p>
                <p className="text-xs text-[#888888] mt-1">Active identifier</p>
              </div>
            </div>
          </div>
        )}
      </main>

      
    </div>
  );
}