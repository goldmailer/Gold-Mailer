import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";
import { CurrencyToggle } from "@/components/CurrencyToggle";
import { getPrimeOfferwallUrl } from "../lib/surveys/prime";
import {
  Clock,
  Sparkles,
  ExternalLink,
  RefreshCw,
  Award,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Layers,
  X,
  TrendingUp,
  ShieldCheck,
  Zap,
} from "lucide-react";

export interface SurveyItem {
  id: string;
  title: string;
  reward: string;
  time: string;
  provider: "BitLabs" | "CPX" | "Prime Surveys";
  url: string;
}

export interface ProviderInfo {
  id: "bitlabs" | "cpx" | "prime";
  name: string;
  badge: string;
  color: string;
  iconBg: string;
  availableCount: string;
  rewardRange: string;
  avgTime: string;
  description: string;
  getUrl: (userId: string) => string;
}

export default function Surveys() {
  const { user } = useAuth();
  const userId = String(user?.id || "1");
  const { formatDual } = useLiveCurrency(user?.country);
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Active Offerwall Modal State
  const [activeModalProvider, setActiveModalProvider] = useState<ProviderInfo | null>(null);
  const [modalUrl, setModalUrl] = useState<string>("");
  const [iframeLoading, setIframeLoading] = useState(true);

  // Real user identifier from token or session
  const realUserId = useMemo(() => {
    if ((user as any)?.uid) return String((user as any).uid);
    if (user?.id) return String(user.id);
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("userId");
      if (saved) return saved;
      const token = localStorage.getItem("token") || localStorage.getItem("authToken");
      if (token && token.startsWith("usr_")) {
        try {
          const decoded = atob(token.slice(4));
          const uid = decoded.split(":")[0];
          if (uid) return uid;
        } catch {}
      }
    }
    return "1";
  }, [user]);

  const bitlabsRealCount = surveys.filter((s) => s.provider === "BitLabs").length;
  const cpxRealCount = surveys.filter((s) => s.provider === "CPX").length;
  const primeRealCount = surveys.filter((s) => s.provider === "Prime Surveys").length;

  // Define ONLY 3 Survey Providers: BitLabs, CPX Research, Prime
  const providers: ProviderInfo[] = [
    {
      id: "bitlabs",
      name: "BitLabs",
      badge: bitlabsRealCount > 0 ? "Top Rated" : "Under Review",
      color: "#00d2ff",
      iconBg: "bg-[#00d2ff]/10 text-[#00d2ff] border-[#00d2ff]/30",
      availableCount: bitlabsRealCount > 0 ? `${bitlabsRealCount} Available` : "Under review - coming soon",
      rewardRange: "$0.25 - $2.50",
      avgTime: "5 - 15 mins",
      description:
        bitlabsRealCount > 0
          ? "Leading global router with instant qualifications and automated credit upon completion."
          : "BitLabs is under review - coming soon",
      getUrl: (uid) =>
        `https://web.bitlabs.ai/?token=${import.meta.env.VITE_BITLABS_TOKEN || "81fdaa8f-fd8c-41e7-9010-459713b88e45"}&uid=${uid}`,
    },
    {
      id: "cpx",
      name: "CPX Research",
      badge: "Highest Payouts",
      color: "#ff8800",
      iconBg: "bg-[#ff8800]/10 text-[#ff8800] border-[#ff8800]/30",
      availableCount: `${cpxRealCount} Available`,
      rewardRange: "$0.30 - $3.00",
      avgTime: "8 - 20 mins",
      description: "Huge inventory of global market surveys with high completion approval and partial compensation.",
      getUrl: (uid) => `/api/surveys/cpx-direct?userId=${uid}`,
    },
    {
      id: "prime",
      name: "Prime Surveys",
      badge: "TheoremReach",
      color: "#a855f7",
      iconBg: "bg-[#a855f7]/10 text-[#a855f7] border-[#a855f7]/30",
      availableCount: "Available",
      rewardRange: "$3.00",
      avgTime: "Up to 15m",
      description: "Click Launch to check available surveys",
      getUrl: (uid) => getPrimeOfferwallUrl(user?.id ?? uid, user?.email || ""),
    },
  ];

  const handleStartSurvey = (provider: ProviderInfo) => {
    const uid = (user as any)?.uid || (user as any)?.id || realUserId;
    if (provider.id === "prime") {
      const url = getPrimeOfferwallUrl(user?.id ?? uid, user?.email || "");
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    const url = provider.getUrl(String(uid));
    setModalUrl(url);
    setActiveModalProvider(provider);
    setIframeLoading(true);
  };

  const closeModal = () => {
    setActiveModalProvider(null);
    setModalUrl("");
  };

  const fetchLiveSurveys = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/surveys/fetch-live?userId=${encodeURIComponent(realUserId)}`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        setSurveys([]);
        return;
      }
      const data = await res.json();
      const list: SurveyItem[] = Array.isArray(data)
        ? data.map((s: any) => ({
            id: String(s.id || `survey_${Math.random()}`),
            title: String(s.title || "Market Research Survey"),
            reward: String(s.reward || "$0.50"),
            time: String(s.time || "10 mins"),
            provider: s.provider === "CPX" ? "CPX" : s.provider === "BitLabs" ? "BitLabs" : "Prime Surveys",
            url: String(s.url || "#"),
          }))
        : [];

      setSurveys(list);
    } catch {
      setSurveys([]);
    } finally {
      setLoading(false);
    }
  }, [realUserId]);

  useEffect(() => {
    fetchLiveSurveys();
  }, [fetchLiveSurveys]);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100">
      <Sidebar />
      <main className="mx-auto max-w-6xl px-4 py-8 pt-16 sm:px-6 lg:py-10 lg:pl-72">
        {/* Header & Controls */}
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/5 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00ff88]/10 px-3 py-1 text-xs font-bold text-[#00ff88] border border-[#00ff88]/20">
                <Sparkles size={13} /> 3 Active Partners
              </span>
              <span className="text-xs text-zinc-500 font-medium">Instant Wallet Credit</span>
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">Paid Surveys Portal</h1>
            <p className="mt-1 text-sm text-zinc-400 max-w-xl">
              Take high-paying market research surveys from BitLabs, CPX Research, and Prime Surveys. Rewards are credited directly to your TaskNest balance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <CurrencyToggle />
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchLiveSurveys()}
              disabled={loading}
              className="border-white/10 bg-[#141414] text-zinc-200 hover:bg-white/5 cursor-pointer"
            >
              <RefreshCw size={14} className={`mr-2 ${loading ? "animate-spin text-[#00ff88]" : ""}`} />
              Refresh
            </Button>
          </div>
        </header>

        {/* User Stats Banner */}
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#141414] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-400 font-medium">Available Balance</p>
              <p className="text-2xl font-black text-[#00ff88] tabular-nums mt-0.5">
                ${Number(user?.balance || 0).toFixed(2)} USD
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#00ff88]/10 text-[#00ff88] flex items-center justify-center">
              <Wallet size={20} />
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#141414] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-400 font-medium">Reward Range</p>
              <p className="text-2xl font-black text-white tabular-nums mt-0.5">$0.25 – $3.00</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center">
              <TrendingUp size={20} />
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#141414] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-400 font-medium">Survey Verification</p>
              <p className="text-sm font-bold text-white mt-1.5 flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-[#00ff88]" /> 100% Verified Partners
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <Award size={20} />
            </div>
          </div>
        </div>

        {/* 3 PROVIDERS SHOWCASE */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Layers size={18} className="text-[#00ff88]" /> Top Survey Offerwalls (3 Providers)
              </h2>
              <p className="text-xs text-zinc-400">Select any survey router to load all matching surveys in a clean interactive view.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {providers.map((provider) => (
              <div
                key={provider.id}
                className="group relative rounded-xl border border-white/10 bg-[#141414] p-3.5 hover:border-[#00ff88]/40 transition-all duration-200 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`h-7 w-7 rounded-lg border flex items-center justify-center font-black text-[11px] shrink-0 shadow-inner ${provider.iconBg}`}>
                        {provider.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-white text-xs sm:text-sm truncate group-hover:text-[#00ff88] transition-colors">
                          {provider.name}
                        </h3>
                        <span className="text-[10px] text-zinc-400 font-medium block">
                          {provider.availableCount}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-zinc-300 shrink-0">
                      {provider.badge}
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-400 mb-2.5 line-clamp-1 leading-snug">
                    {provider.description}
                  </p>

                  <div className="flex items-center justify-between text-[11px] border-t border-white/5 pt-2 mb-2.5">
                    <div>
                      <span className="text-[9px] uppercase font-bold text-zinc-500 block">Payout</span>
                      <span className="font-extrabold text-[#00ff88] text-xs tabular-nums">{provider.rewardRange}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] uppercase font-bold text-zinc-500 block">Time</span>
                      <span className="text-zinc-300 font-semibold text-xs">{provider.avgTime}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {provider.id === "bitlabs" && bitlabsRealCount === 0 ? (
                    <div className="col-span-4 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-center text-[11px] font-semibold text-zinc-400">
                      BitLabs is under review - coming soon
                    </div>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        onClick={() => handleStartSurvey(provider)}
                        className="col-span-3 bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm"
                      >
                        Start Survey
                      </Button>
                      <a
                        href={provider.getUrl(realUserId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="col-span-1 border border-white/10 bg-white/5 hover:bg-white/10 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white transition-colors h-8"
                        title={`Open ${provider.name} in new tab`}
                      >
                        <ExternalLink size={13} />
                      </a>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* INDIVIDUAL SURVEYS FEED */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Zap size={18} className="text-[#00ff88]" /> Recommended Live Surveys
              </h2>
              <p className="text-xs text-zinc-400">Direct single-survey links matched to your profile with estimated payouts.</p>
            </div>
            <span className="text-xs font-semibold text-zinc-400">{surveys.length} Available</span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-[#141414] p-12 text-center">
              <RefreshCw size={28} className="animate-spin text-[#00ff88] mx-auto mb-3" />
              <p className="text-sm text-zinc-300 font-semibold">Matching best surveys from partners...</p>
              <p className="text-xs text-zinc-500 mt-1">Checking live survey routers</p>
            </div>
          ) : surveys.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#141414] p-10 text-center space-y-2">
              <p className="text-sm font-bold text-white">No surveys available right now, check back later</p>
              <p className="text-xs text-zinc-400">BitLabs is under review - coming soon</p>
            </div>
          ) : (
            <div className="space-y-3">
              {surveys.map((survey) => (
                <div
                  key={survey.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#141414] p-4 hover:border-white/20 transition"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                      <Award size={18} className="text-[#00ff88]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-zinc-300">
                          {survey.provider}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-zinc-400">
                          <Clock size={12} /> {survey.time}
                        </span>
                      </div>
                      <h4 className="font-bold text-white text-sm mt-1">{survey.title}</h4>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-zinc-500 block">Payout</span>
                      <span className="font-black text-[#00ff88] text-base tabular-nums">
                        {survey.reward}
                      </span>
                    </div>
                    <a
                      href={survey.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-[#00ff88] hover:text-black px-4 py-2 text-xs font-bold text-white transition-all cursor-pointer"
                    >
                      Take Survey <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* FOOTER */}
        <footer className="mt-16 border-t border-white/5 pt-8 text-center text-xs text-zinc-500">
          <p>© 2026 TaskNest Inc. All rights reserved. Worldwide surveys powered by authorized market research networks.</p>
        </footer>
      </main>

      {/* OFFERWALL MODAL / IFRAME */}
      {activeModalProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 animate-in fade-in duration-150">
          <div className="relative flex h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-white/15 bg-[#121212] shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 bg-[#181818] px-4 py-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs ${activeModalProvider.iconBg}`}>
                  {activeModalProvider.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    {activeModalProvider.name} Offerwall
                    <span className="text-[10px] text-zinc-400 font-normal">(User ID: {realUserId})</span>
                  </h3>
                  <p className="text-[11px] text-[#00ff88]">Rewards credit automatically upon completion</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={modalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition"
                  title="Open in full browser window"
                >
                  <ExternalLink size={13} /> New Tab
                </a>
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
                  aria-label="Close offerwall"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Iframe Viewport */}
            <div className="relative flex-1 w-full bg-[#0a0a0a]">
              {iframeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0a0a0a] z-10">
                  <RefreshCw size={32} className="animate-spin text-[#00ff88] mb-3" />
                  <p className="text-sm font-bold text-white">Connecting to {activeModalProvider.name}...</p>
                  <p className="text-xs text-zinc-400 mt-1">Loading verified offerwall for User ID #{realUserId}</p>
                </div>
              )}
              <iframe
                src={modalUrl}
                title={`${activeModalProvider.name} Offerwall`}
                className="h-full w-full border-0"
                onLoad={() => setIframeLoading(false)}
                allow="camera; microphone; geolocation"
                sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-top-navigation"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
