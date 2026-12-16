import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronRight, PlayCircle, ShieldCheck, Sparkles, Users, WalletCards, Zap, Compass, Coins, Clock, Crown, ExternalLink, MessageCircle, Eye, BarChart3, TrendingUp, Download, Smartphone, X, CheckCircle2, Megaphone, Globe2, HelpCircle } from "lucide-react";
import { SupportChat } from "@/components/SupportChat";
import { Button } from "@/components/ui/button";
import { AdUnit } from "@/components/AdUnit";
import { PopunderAd } from "@/components/PopunderAd";
import { EarthGlobe } from "@/components/EarthGlobe";
import { categories } from "@/lib/marketplace";
import TrustpilotMini from "@/components/TrustpilotMini";
import TrustpilotCarousel from "@/components/TrustpilotCarousel";
import ReviewCollector from "@/components/ReviewCollector";

const TRUST_BADGES = [
  {
    title: "USD, GBP & USDT Payouts",
    subtitle: "Crypto & Bank in 24hrs",
    icon: Zap,
  },
  {
    title: "100% Free to Join",
    subtitle: "Earn or post tasks globally",
    icon: ShieldCheck,
  },
  {
    title: "500+ Daily Micro-Tasks",
    subtitle: "USA, UK & Worldwide",
    icon: Sparkles,
  },
];

const HOME_FAQS = [
  {
    q: "How do I earn daily on TaskNest?",
    a: "Sign up free on TaskNest.name.ng, complete TaskNest micro tasks (YouTube views, TikTok follows, app testing, website visits), answer TaskNest surveys and offers (CPX Research & Prime Surveys), or earn coins in the TaskNest Discover Traffic Exchange. Withdraw anytime in USD, GBP, or USDT Crypto.",
  },
  {
    q: "How can businesses hire workers for micro jobs and tasks?",
    a: "Click Post a Task / Advertise to launch a micro-job campaign in seconds. Fund your advertising wallet in USD ($), GBP (£), or USDT via Paystack or NOWPayments, choose target countries including USA, UK, and worldwide, and pay workers from $0.05 per verified task.",
  },
  {
    q: "How does verified screenshot proof protect advertisers?",
    a: "Every worker submission requires screenshot proof, social handle verification, or automated server-to-server survey callbacks before funds leave escrow—ensuring authentic engagement on every task.",
  },
  {
    q: "What is the TaskNest Discover Traffic Exchange?",
    a: "TaskNest Discover lets members earn +10 coins per 10-second link view and spend those coins—or advertising balance—to drive real visitors to websites, referral links, YouTube channels, and social posts.",
  },
];

export default function MarketplaceHome() {
  const [, setLocation] = useLocation();
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const { data: appDownloadInfo } = useQuery({
    queryKey: ["public-app-download"],
    queryFn: async () => {
      const res = await fetch("/api/settings/app-download");
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 60_000,
  });

  const handleDownloadApp = async () => {
    const directUrl = String(appDownloadInfo?.downloadUrl || "").trim();
    if (directUrl) {
      window.open(directUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (deferredInstallPrompt) {
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === "accepted") {
          setDeferredInstallPrompt(null);
          return;
        }
      } catch {}
    }
    setDownloadModalOpen(true);
  };

  const { data: heroAnalytics } = useQuery({
    queryKey: ["public-hero-analytics"],
    queryFn: async () => {
      const res = await fetch("/api/analytics/public-summary");
      if (!res.ok) return null;
      return res.json();
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const scrollToHowItWorks = () => {
    const el = document.getElementById("how-it-works");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    } else {
      setLocation("/register");
    }
  };

  return (
    <div className="min-h-screen min-w-0 overflow-x-hidden bg-[#0a0a0a] text-white selection:bg-[#00ff88] selection:text-black">
      <PopunderAd />

      {/* Black Header */}
      <header className="sticky top-0 z-30 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-[#1a1a1a]">
        <nav className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-5 lg:px-8">
          <Link href="/" className="flex min-w-0 shrink items-center gap-2.5">
            <img src="/favicon.svg" alt="Task Nest" className="h-9 w-9 rounded-xl" />
            <span className="truncate text-base font-black tracking-tight sm:text-lg text-white">
              Task <span className="text-[#00ff88]">Nest</span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/advertise"
              data-prevent-ad="true"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-xs font-bold text-white hover:border-[#00ff88]/50 hover:text-[#00ff88] transition"
            >
              <Megaphone size={14} className="text-[#00ff88]" /> Advertise / Hire Workers
            </Link>
            <Link
              href="/support"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#00ff88]/40 bg-[#00ff88]/10 text-xs font-bold text-[#00ff88] hover:bg-[#00ff88]/20 transition cursor-pointer"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff88]"></span>
              </span>
              <MessageCircle size={14} />
              <span className="hidden sm:inline">Support</span>
            </Link>
            <Link
              href="/discover"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#00ff88]/30 bg-[#00ff88]/10 text-xs font-bold text-[#00ff88] hover:bg-[#00ff88]/20 transition"
            >
              <Compass size={14} /> Discover
            </Link>
            <Button
              variant="ghost"
              className="text-white hover:text-[#00ff88] hover:bg-[#1a1a1a] px-3 sm:px-4 font-semibold text-sm"
              onClick={() => setLocation("/login")}
            >
              Sign in
            </Button>
            <Button
              onClick={() => setLocation("/register")}
              className="bg-[#00ff88] hover:bg-[#00dd77] px-4 font-black text-black sm:px-5 rounded-xl shadow-lg shadow-[#00ff88]/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              Start Earning Free
            </Button>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative min-w-0 border-b border-[#1a1a1a] px-4 pb-20 pt-12 sm:px-5 lg:px-8 lg:pb-28 lg:pt-20 bg-[#0a0a0a]">
          <div className="pointer-events-none absolute -left-40 -top-32 h-[460px] w-[460px] rounded-full bg-[#00ff88]/10 blur-[140px]" />
          <div className="pointer-events-none absolute right-0 top-20 h-[360px] w-[360px] rounded-full bg-[#00ff88]/5 blur-[140px]" />

          <div className="relative mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
            <div>
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00ff88]/30 bg-[#00ff88]/10 px-3 py-1.5 text-xs font-bold text-[#00ff88]">
                  <Sparkles size={14} /> Global Micro-Job Marketplace · USD, GBP &amp; USDT
                </div>
                <Link
                  href="/support"
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-1.5 text-xs font-extrabold text-[#00ff88] transition cursor-pointer shadow-sm shadow-[#00ff88]/20 hover:scale-105 active:scale-95"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff88]"></span>
                  </span>
                  <MessageCircle size={14} />
                  <span>24/7 Support Center</span>
                </Link>
              </div>
              <h1 className="max-w-3xl text-[2.2rem] font-black leading-[1.08] tracking-[-0.03em] sm:text-5xl lg:text-[3.5rem] text-white">
                Micro-Job Marketplace &amp; Traffic Exchange – <span className="text-[#00ff88]">Earn Daily or Post Tasks</span>
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#a1a1aa] sm:text-lg">
                Complete quick micro-tasks, paid surveys, and social engagement for instant Crypto payouts—or hire micro-workers to promote your links and social media.
              </p>
              <p className="mt-3 max-w-2xl text-xs sm:text-sm text-[#888888]">
                Rated among the best online earning websites for workers and advertisers across the USA, UK, and worldwide—supporting fast payouts and campaign funding in <strong className="text-white">USD ($)</strong>, <strong className="text-white">GBP (£)</strong>, and <strong className="text-white">USDT</strong> on <strong className="text-[#00ff88]">TaskNest.name.ng</strong>.
              </p>

              <div className="mt-4 max-w-md">
                <TrustpilotMini theme="dark" height="24px" />
              </div>

              {/* Hero Action Buttons: [Start Earning Free] [Post a Task / Advertise] [Download TaskNest] [Watch How It Works] */}
              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Button
                  onClick={() => setLocation("/register")}
                  className="h-12 bg-[#00ff88] hover:bg-[#00dd77] font-black text-black px-7 rounded-xl shadow-lg shadow-[#00ff88]/20 text-sm sm:text-base transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  Start Earning Free
                </Button>
                <Button
                  type="button"
                  data-prevent-ad="true"
                  onClick={() => setLocation("/advertise")}
                  className="h-12 border border-[#00ff88]/60 bg-[#00ff88]/15 hover:bg-[#00ff88]/25 text-[#00ff88] font-black px-6 rounded-xl text-sm sm:text-base inline-flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Megaphone size={18} />
                  Post a Task / Advertise
                </Button>
                <Button
                  type="button"
                  onClick={handleDownloadApp}
                  className="h-12 border border-[#2a2a2a] bg-[#141414] hover:bg-[#1a1a1a] hover:border-[#00ff88]/40 text-white font-bold px-5 rounded-xl text-sm inline-flex items-center gap-2 transition-all"
                >
                  <Download size={17} className="text-[#00ff88]" />
                  Download TaskNest
                </Button>
                <Button
                  variant="outline"
                  onClick={scrollToHowItWorks}
                  className="h-12 border-[#262626] bg-[#141414] hover:bg-[#1a1a1a] hover:border-[#00ff88]/40 text-white font-bold px-5 rounded-xl text-sm inline-flex items-center gap-2"
                >
                  <PlayCircle size={17} className="text-[#00ff88]" />
                  Watch How It Works
                </Button>
              </div>

              {/* 3 Trust Badges (Replacing user/payout numbers) */}
              <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-3">
                {TRUST_BADGES.map(({ title, subtitle, icon: Icon }) => (
                  <div
                    key={title}
                    className="rounded-2xl border border-[#262626] bg-[#141414] p-4 flex items-start gap-3 hover:border-[#00ff88]/40 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#00ff88]/15 text-[#00ff88] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon size={17} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-white">{title}</p>
                      <p className="text-xs text-[#888888] mt-0.5">{subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative min-w-0 flex items-center justify-center">
              <EarthGlobe />
            </div>
          </div>

          {/* Live Visitor & Site Analytics Panel on Hero Page */}
          <div className="relative mx-auto mt-12 max-w-7xl">
            <div className="rounded-2xl border border-[#262626] bg-[#121212]/90 backdrop-blur-sm p-5 sm:p-6 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#222222]">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00ff88]"></span>
                  </span>
                  <BarChart3 size={16} className="text-[#00ff88]" />
                  <h2 className="text-sm font-black uppercase tracking-wider text-white">
                    Live Site &amp; Visitor Analysis
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#888888]">
                  Real-time page views &amp; visitor activity (GA4)
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[#222222] bg-[#161616] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#888888]">
                    <span>Total Page Views</span>
                    <Eye size={14} className="text-[#00ff88]" />
                  </div>
                  <p className="mt-1 text-xl sm:text-2xl font-black text-white tabular-nums">
                    {Number(heroAnalytics?.totalPageViews ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#00ff88] tabular-nums">
                    +{Number(heroAnalytics?.todayPageViews ?? 0).toLocaleString()} today
                  </p>
                </div>

                <div className="rounded-xl border border-[#222222] bg-[#161616] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#888888]">
                    <span>Unique Visitors</span>
                    <Users size={14} className="text-sky-400" />
                  </div>
                  <p className="mt-1 text-xl sm:text-2xl font-black text-white tabular-nums">
                    {Number(heroAnalytics?.totalUniqueVisitors ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] text-sky-400 font-semibold tabular-nums">
                    {Number(heroAnalytics?.todayUniqueVisitors ?? 0).toLocaleString()} visiting today
                  </p>
                </div>

                <div className="rounded-xl border border-[#222222] bg-[#161616] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#888888]">
                    <span>Last 7 Days</span>
                    <TrendingUp size={14} className="text-purple-400" />
                  </div>
                  <p className="mt-1 text-xl sm:text-2xl font-black text-white tabular-nums">
                    {Number(heroAnalytics?.last7dPageViews ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#888888] tabular-nums">
                    {Number(heroAnalytics?.last7dUniqueVisitors ?? 0).toLocaleString()} unique visitors
                  </p>
                </div>

                <div className="rounded-xl border border-[#222222] bg-[#161616] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#888888]">
                    <span>Active Community</span>
                    <ShieldCheck size={14} className="text-amber-400" />
                  </div>
                  <p className="mt-1 text-xl sm:text-2xl font-black text-white tabular-nums">
                    {Number(heroAnalytics?.activeMembers ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-400 font-semibold tabular-nums">
                    {Number(heroAnalytics?.approvedPayoutsCount ?? 0).toLocaleString()} payouts processed
                  </p>
                </div>
              </div>

              {Array.isArray(heroAnalytics?.dailySeries) && heroAnalytics.dailySeries.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[#222222]">
                  <div className="flex items-center justify-between text-[11px] text-[#888888] mb-2.5">
                    <span className="font-semibold text-zinc-300">7-Day Page Views &amp; Visitors</span>
                    <span className="font-mono">
                      30d: {Number(heroAnalytics?.last30dPageViews ?? 0).toLocaleString()} views ·{" "}
                      {Number(heroAnalytics?.last30dUniqueVisitors ?? 0).toLocaleString()} visitors
                    </span>
                  </div>
                  {(() => {
                    const series: Array<{ date: string; label: string; pageViews: number; uniqueVisitors: number }> =
                      heroAnalytics.dailySeries;
                    const maxViews = Math.max(...series.map((d) => d.pageViews), 1);
                    return (
                      <div className="grid grid-cols-7 gap-2 items-end h-20">
                        {series.map((day) => {
                          const heightPct = day.pageViews > 0 ? Math.max(14, Math.round((day.pageViews / maxViews) * 100)) : 6;
                          return (
                            <div
                              key={day.date}
                              className="flex flex-col items-center justify-end h-full gap-1 group"
                              title={`${day.date}: ${day.pageViews} views, ${day.uniqueVisitors} visitors`}
                            >
                              <span className="text-[10px] font-mono text-zinc-400 group-hover:text-[#00ff88] transition-colors tabular-nums">
                                {day.pageViews}
                              </span>
                              <div className="w-full max-w-[36px] flex-1 flex items-end">
                                <div
                                  className="w-full rounded-t-md bg-gradient-to-t from-[#00ff88]/50 to-[#00ff88] transition-all"
                                  style={{ height: `${heightPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-semibold text-[#888888]">{day.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* Download TaskNest Mobile App Banner on Hero Page */}
          <div className="relative mx-auto mt-8 max-w-7xl">
            <div className="rounded-2xl border border-[#00ff88]/30 bg-gradient-to-r from-[#121a16] via-[#141414] to-[#121212] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-xl">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#00ff88] text-black flex items-center justify-center shrink-0 shadow-lg shadow-[#00ff88]/25">
                  <Smartphone size={24} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#00ff88]/15 text-[#00ff88] border border-[#00ff88]/30">
                      Mobile App · Android &amp; iOS
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400">
                      App ID: {appDownloadInfo?.appId || "6b190cac5619f3153d1bb235"}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-lg sm:text-xl font-black text-white">
                    Download the TaskNest App
                  </h3>
                  <p className="text-xs sm:text-sm text-[#a1a1aa] mt-0.5 max-w-2xl">
                    Get faster access to paid surveys, daily tasks, microjobs, instant balance alerts, and 24/7 support straight from your phone home screen.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {appDownloadInfo?.downloadUrl ? (
                  <a
                    href={appDownloadInfo.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-sm px-5 py-3 shadow-lg shadow-[#00ff88]/25 transition-all hover:scale-[1.02]"
                  >
                    <Download size={17} />
                    Download APK / App
                  </a>
                ) : (
                  <Button
                    type="button"
                    onClick={handleDownloadApp}
                    className="h-11 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-sm px-5 shadow-lg shadow-[#00ff88]/25 inline-flex items-center gap-2"
                  >
                    <Download size={17} />
                    Install / Download App
                  </Button>
                )}
                {appDownloadInfo?.appetize?.playUrl && (
                  <a
                    href={appDownloadInfo.appetize.playUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-[#00ff88]/40 bg-[#00ff88]/10 hover:bg-[#00ff88]/20 text-[#00ff88] font-bold text-xs px-4 h-11 transition-colors"
                  >
                    <PlayCircle size={16} />
                    Try Live Android Preview
                  </a>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDownloadModalOpen(true)}
                  className="h-11 rounded-xl border-[#2a2a2a] bg-[#181818] hover:bg-[#222222] text-zinc-200 font-bold text-xs px-4"
                >
                  Install Guide
                </Button>
              </div>
            </div>
          </div>

          <div className="relative mx-auto mt-10 flex min-w-0 justify-center">
            <AdUnit
              placement="hero"
              zoneId={import.meta.env.VITE_MONETAG_ZONE_HERO || "284729"}
              label="Sponsored"
            />
          </div>
        </section>

        {/* DISCOVER & TRAFFIC EXCHANGE SHOWCASE SECTION */}
        <section className="relative border-b border-[#1a1a1a] bg-gradient-to-b from-[#0a0a0a] via-[#111111] to-[#0a0a0a] px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="rounded-3xl border border-[#00ff88]/30 bg-gradient-to-br from-[#141414] via-[#161616] to-[#0d0d0d] p-6 sm:p-10 shadow-2xl relative overflow-hidden">
              <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#00ff88]/10 blur-[100px]" />
              <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-amber-500/10 blur-[100px]" />

              <div className="relative z-10 grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7 space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
                    <Crown size={13} className="text-amber-400" /> NEW: TaskNest Discover Traffic Exchange
                  </div>

                  <h2 className="text-2xl sm:text-4xl font-black text-white leading-tight">
                    Promote Your Links &amp; Earn Coins with <span className="text-[#00ff88]">TaskNest Discover Traffic Exchange</span>
                  </h2>

                  <p className="text-sm sm:text-base text-[#aaaaaa] leading-relaxed max-w-xl">
                    Promote your referral links, websites, YouTube channels, and social posts to active global members. Earn coins simply by viewing other people's posts with our verified 10-second free traffic exchange timer, then spend those coins to get real traffic to your own links.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href="/discover"
                      className="inline-flex items-center gap-2 bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-sm px-6 py-3 rounded-xl shadow-lg shadow-[#00ff88]/25 transition hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <Compass size={17} /> Explore Discover
                    </Link>
                  </div>
                </div>

                {/* 2 Feature Highlight Cards - 2 Columns Layout */}
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a]/80 p-4 space-y-1.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center font-bold">
                      <Clock size={16} />
                    </div>
                    <h4 className="text-xs font-bold text-white">10-Second Timer</h4>
                    <p className="text-[11px] text-[#888888] leading-snug">
                      View links for just 10 seconds to instantly claim +10 coins credited to your balance.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a]/80 p-4 space-y-1.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center font-bold">
                      <Coins size={16} />
                    </div>
                    <h4 className="text-xs font-bold text-white">Spend Coins to Promote</h4>
                    <p className="text-[11px] text-[#888888] leading-snug">
                      Zero cash needed. Use your earned coins to drive real visitors directly to your links.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Categories Section */}
        <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8 bg-[#0a0a0a]">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#00ff88]">
                Explore the marketplace
              </p>
              <h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">
                Pick a lane. Get paid.
              </h2>
            </div>
            <Link href="/tasks" className="hidden items-center gap-1 text-sm font-bold text-[#00ff88] hover:underline sm:flex">
              All tasks <ChevronRight size={16} />
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-6">
            {categories.map((category) => (
              <Link
                key={category.label}
                href={`/tasks?type=${encodeURIComponent(category.type)}`}
                className="group min-w-0 rounded-2xl border border-[#262626] bg-[#1a1a1a] p-4 transition-all hover:-translate-y-1 hover:border-[#00ff88]/50 sm:p-5"
              >
                <span className="text-2xl text-[#00ff88]">{category.icon}</span>
                <p className="mt-4 text-sm font-bold text-white group-hover:text-[#00ff88] transition-colors">
                  {category.label}
                </p>
                <p className="mt-1 text-xs text-[#888888]">
                  Browse tasks{" "}
                  <ArrowRight size={12} className="inline transition group-hover:translate-x-1" />
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Dedicated Advertiser Section */}
        <section id="advertise" className="border-t border-[#1a1a1a] bg-gradient-to-b from-[#0d1411] via-[#0f0f0f] to-[#0a0a0a] px-5 py-16 lg:px-8">
          <div className="mx-auto max-w-7xl rounded-3xl border border-[#00ff88]/30 bg-[#121212] p-6 sm:p-10 shadow-2xl">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00ff88]/30 bg-[#00ff88]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#00ff88]">
                  <Globe2 size={14} /> Hire Micro-Workers · USA, UK &amp; Worldwide
                </div>
                <h2 className="text-2xl sm:text-4xl font-black text-white leading-tight">
                  Want to Promote Your Brand? <span className="text-[#00ff88]">Post Micro-Jobs in Seconds</span>
                </h2>
                <p className="text-sm sm:text-base text-[#b4b4bc] leading-relaxed max-w-2xl">
                  Hire real micro-workers from the USA, UK, and worldwide for YouTube views, TikTok followers, app testing, website traffic, and custom tasks. Verified screenshot proof on every submission.
                </p>
                <p className="text-xs sm:text-sm text-[#888888]">
                  Launch micro-jobs starting from <strong className="text-white">$0.05 per task</strong>. Fund your advertising balance in <strong className="text-white">USD ($)</strong>, <strong className="text-white">GBP (£)</strong>, or <strong className="text-white">USDT Crypto</strong> via NOWPayments and Paystack.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href="/advertise"
                    data-prevent-ad="true"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-sm px-6 py-3 shadow-lg shadow-[#00ff88]/20 transition hover:scale-[1.02]"
                  >
                    <Megaphone size={17} /> Post a Task / Advertise
                  </Link>
                  <Link
                    href="/post-task"
                    data-prevent-ad="true"
                    className="inline-flex items-center gap-2 rounded-xl border border-[#00ff88]/40 bg-[#00ff88]/10 hover:bg-[#00ff88]/20 text-[#00ff88] font-bold text-sm px-5 py-3 transition"
                  >
                    Create Micro-Job Now <ArrowRight size={15} />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5 grid gap-3">
                {[
                  {
                    title: "Hire Workers for Micro Jobs & Tasks",
                    copy: "Target USA, UK, Canada, Europe, or worldwide workers for YouTube watch time, TikTok followers, app installs, and sign-ups.",
                  },
                  {
                    title: "Verified Screenshot & Social Proof",
                    copy: "Every worker submission passes automated AI screenshot verification and social account checks before payout.",
                  },
                  {
                    title: "Multi-Currency Advertising Wallet",
                    copy: "Deposit easily in USD, GBP, or USDT / Crypto and track completion rates, worker approvals, and campaign ROI live.",
                  },
                ].map((item) => (
                  <div key={item.title} className="rounded-2xl border border-[#262626] bg-[#181818] p-4">
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <CheckCircle2 size={15} className="text-[#00ff88] shrink-0" />
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#9ca3af] leading-relaxed">{item.copy}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Platform Highlights Section */}
        <section className="bg-[#0f0f0f] border-y border-[#1a1a1a] px-5 py-16 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#00ff88]">
                  Platform Highlights
                </p>
                <h2 className="mt-2 text-3xl font-black text-white">TaskNest Micro Tasks, Surveys &amp; Offers</h2>
              </div>
              <Link href="/tasks" className="flex items-center gap-1 text-sm font-bold text-[#00ff88] hover:underline">
                Browse tasks <ChevronRight size={16} />
              </Link>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a] p-6 hover:border-[#00ff88]/40 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] font-black mb-4">
                  01
                </div>
                <h3 className="text-lg font-bold text-white">Verified Proof Reviews</h3>
                <p className="mt-2 text-sm text-[#888888] leading-relaxed">
                  Every submission on TaskNest micro tasks is backed by uploaded screenshot proof or automated S2S survey callbacks, protecting both earners and advertisers.
                </p>
              </div>
              <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a] p-6 hover:border-[#00ff88]/40 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] font-black mb-4">
                  02
                </div>
                <h3 className="text-lg font-bold text-white">TaskNest Surveys and Offers</h3>
                <p className="mt-2 text-sm text-[#888888] leading-relaxed">
                  Access 500+ daily TaskNest surveys and offers through CPX Research, Prime Surveys, and BitLabs plus social engagement tasks across Instagram, TikTok, and YouTube.
                </p>
              </div>
              <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a] p-6 hover:border-[#00ff88]/40 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] font-black mb-4">
                  03
                </div>
                <h3 className="text-lg font-bold text-white">USD, GBP &amp; USDT Payouts in 24hrs</h3>
                <p className="mt-2 text-sm text-[#888888] leading-relaxed">
                  Approved earnings credit immediately with fast Crypto (USDT, BTC, LTC) and local Bank payouts in USD, GBP, EUR, and NGN within 24 hours.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Three Steps Section (#how-it-works) */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-20 lg:px-8 bg-[#0a0a0a]">
          <div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#00ff88]">
                How it works
              </p>
              <h2 className="mt-2 text-4xl font-black text-white">
                From signup to payout in three steps.
              </h2>
              <p className="mt-4 text-[#888888] leading-relaxed">
                Advertisers and survey partners fund tasks. Workers complete them. Rewards go directly to your balance.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                { icon: Users, title: "Create an account", copy: "Join 100% free with no fees and set up your profile in seconds." },
                { icon: WalletCards, title: "Complete surveys & tasks", copy: "Pick from 500+ daily surveys, offers, and micro-tasks." },
                { icon: ShieldCheck, title: "Get paid fast", copy: "Withdraw your earnings via Crypto or Bank transfer within 24hrs." },
              ].map(({ icon: Icon, title, copy }, index) => (
                <div key={title} className="rounded-2xl border border-[#262626] bg-[#1a1a1a] p-5">
                  <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#00ff88]/15 text-[#00ff88]">
                    <Icon size={19} />
                  </div>
                  <span className="text-xs font-black text-[#00ff88]">0{index + 1}</span>
                  <h3 className="mt-2 font-bold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#888888]">{copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Frequently Asked Questions (SEO & Trust) */}
        <section id="faq" className="border-t border-[#1a1a1a] bg-[#0d0d0d] px-5 py-16 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl mb-8">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#00ff88] flex items-center gap-1.5">
                <HelpCircle size={14} /> Marketplace FAQ
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-black text-white">
                Earning &amp; Hiring Workers on TaskNest
              </h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {HOME_FAQS.map((item) => (
                <article key={item.q} className="rounded-2xl border border-[#262626] bg-[#141414] p-5">
                  <h3 className="text-sm sm:text-base font-bold text-white">{item.q}</h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#9ca3af]">{item.a}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Ad & Trust Badges Recap */}
        <section className="px-5 py-14 lg:px-8 bg-[#0a0a0a]">
          <div className="mx-auto max-w-7xl space-y-6">
            <ReviewCollector />
            <AdUnit
              placement="general"
              zoneId={import.meta.env.VITE_MONETAG_ZONE_FOOTER || "284731"}
              label="Sponsored"
            />
          </div>
        </section>
      </main>

      {/* Black Footer */}
      <footer className="border-t border-[#1a1a1a] bg-[#0a0a0a] px-5 py-8 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 text-sm text-[#888888] sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 TaskNest (TaskNest.name.ng). All rights reserved.</span>
          <div className="flex flex-wrap gap-5">
            <Link href="/advertise" className="text-[#00ff88] font-semibold hover:underline">
              Advertise / Hire Workers
            </Link>
            <Link href="/about" className="hover:text-white transition-colors">
              About us
            </Link>
            <Link href="/ebook" className="hover:text-white transition-colors">
              Earning Guide
            </Link>
            <Link href="/support" className="hover:text-white transition-colors">
              Support
            </Link>
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms
            </Link>
            <span className="text-zinc-500">USD · GBP · USDT Micro-Job Marketplace.</span>
          </div>
        </div>
      </footer>
      <SupportChat />

      {/* Download TaskNest Mobile App Modal */}
      {downloadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setDownloadModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#00ff88] text-black flex items-center justify-center font-black">
                  <Smartphone size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">Download TaskNest App</h3>
                  <p className="text-[11px] font-mono text-[#00ff88]">
                    App ID: {appDownloadInfo?.appId || "6b190cac5619f3153d1bb235"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDownloadModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                aria-label="Close download modal"
              >
                <X size={18} />
              </button>
            </div>

            {appDownloadInfo?.downloadUrl && (
              <a
                href={appDownloadInfo.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-sm py-3 shadow-lg shadow-[#00ff88]/25"
              >
                <Download size={16} /> Download TaskNest APK
              </a>
            )}

            {appDownloadInfo?.appetize?.playUrl && (
              <div className="space-y-2.5">
                <a
                  href={appDownloadInfo.appetize.playUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#00ff88]/40 bg-[#00ff88]/10 hover:bg-[#00ff88]/20 text-[#00ff88] font-bold text-xs py-2.5 transition-colors"
                >
                  <PlayCircle size={15} /> Try Live Android Preview (Appetize)
                  <ExternalLink size={13} />
                </a>
                {appDownloadInfo.appetize.embedEnabled && appDownloadInfo.appetize.embedUrl && (
                  <div className="rounded-xl overflow-hidden border border-[#262626] bg-black">
                    <iframe
                      src={appDownloadInfo.appetize.embedUrl}
                      title="TaskNest Appetize Live Preview"
                      className="w-full h-[380px]"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3 text-xs text-zinc-300">
              <div className="rounded-xl border border-[#262626] bg-[#171717] p-3.5 space-y-1.5">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[#00ff88]" /> Android (Chrome)
                </p>
                <p className="text-zinc-400 leading-relaxed">
                  Tap the browser menu <strong>(&vellip;)</strong> in the top-right corner and choose <strong>Add to Home screen</strong> or <strong>Install app</strong> to launch TaskNest like a native app.
                </p>
              </div>
              <div className="rounded-xl border border-[#262626] bg-[#171717] p-3.5 space-y-1.5">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-[#00ff88]" /> iPhone / iPad (Safari)
                </p>
                <p className="text-zinc-400 leading-relaxed">
                  Tap the <strong>Share</strong> icon at the bottom of Safari, scroll down, and tap <strong>Add to Home Screen</strong>.
                </p>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                onClick={() => {
                  setDownloadModalOpen(false);
                  setLocation("/login");
                }}
                className="flex-1 bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-xs h-10 rounded-xl"
              >
                Open TaskNest Login
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDownloadModalOpen(false)}
                className="border-[#262626] text-zinc-300 hover:text-white text-xs h-10 rounded-xl"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
