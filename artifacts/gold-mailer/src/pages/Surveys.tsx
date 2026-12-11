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
  Play,
  ArrowRight,
} from "lucide-react";

export interface SurveyItem {
  id: string;
  title: string;
  reward: string;
  time: string;
  provider: "CPX" | "Prime Surveys";
  url: string;
}

export interface ProviderInfo {
  id: "cpx" | "prime";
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
  const { formatDual } = useLiveCurrency(user?.country);
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSurveyTab, setActiveSurveyTab] = useState<"cpx" | "theoremreach">("cpx");

  // Active Offerwall Modal State
  const [activeModalProvider, setActiveModalProvider] = useState<ProviderInfo | null>(null);
  const [modalUrl, setModalUrl] = useState<string>("");
  const [iframeLoading, setIframeLoading] = useState(true);

  const isInsideIframe = typeof window !== "undefined" && window.self !== window.top;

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

  const primeOfferwallUrl = useMemo(
    () => getPrimeOfferwallUrl(user?.id ?? realUserId, user?.email || ""),
    [user?.id, user?.email, realUserId]
  );

  const cpxRealCount = surveys.filter((s) => s.provider === "CPX").length;

  const providers: ProviderInfo[] = [
    {
      id: "cpx",
      name: "CPX Research",
      badge: "Highest Payouts",
      color: "#ff8800",
      iconBg: "bg-[#ff8800]/10 text-[#ff8800] border-[#ff8800]/30",
      availableCount: cpxRealCount > 0 ? `${cpxRealCount} Available` : "Live Routers Ready",
      rewardRange: "$0.30 - $3.00",
      avgTime: "8 - 20 mins",
      description: "Huge inventory of global market research surveys with high completion approval and partial compensation.",
      getUrl: (uid) => `/api/surveys/cpx-direct?userId=${encodeURIComponent(uid)}`,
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
      description: "Tap Start to enter the TheoremReach offerwall directly and unlock matched paid surveys.",
      getUrl: (uid) => getPrimeOfferwallUrl(user?.id ?? uid, user?.email || ""),
    },
  ];

  const handleStartSurvey = (provider: ProviderInfo) => {
    const uid = (user as any)?.uid || (user as any)?.id || realUserId;
    const url = provider.getUrl(String(uid));
    setModalUrl(url);
    setActiveModalProvider(provider);
    setIframeLoading(provider.id !== "prime");
  };

  const closeModal = () => {
    setActiveModalProvider(null);
    setModalUrl("");
  };

  const fetchLiveSurveys = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token") || "";
      const headers: Record<string, string> = {
        Accept: "application/json",
      };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/surveys/fetch-live?userId=${encodeURIComponent(realUserId)}`, {
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error(`Survey API HTTP status: ${res.status}`);
      }

      const data = await res.json();
      if (Array.isArray(data)) {
        setSurveys(data);
      } else if (Array.isArray(data?.surveys)) {
        setSurveys(data.surveys);
      } else {
        setSurveys([]);
      }
    } catch (err) {
      console.error("[Surveys.tsx Fetch Error]:", err);
      setSurveys([]);
    } finally {
      setLoading(false);
    }
  }, [realUserId]);

  useEffect(() => {
    fetchLiveSurveys();
  }, [fetchLiveSurveys]);

  const cpxDirectUrl = `/api/surveys/cpx-direct?userId=${encodeURIComponent(realUserId)}&email=${encodeURIComponent(user?.email || "")}`;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex">
      <Sidebar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pt-16 lg:pl-72">
        {/* TOP BAR / STATS */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-2 w-2 rounded-full bg-[#00ff88] animate-pulse" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#00ff88]">
                Real-Time Survey Routers
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Paid Surveys & Offerwalls
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Complete verified market research surveys and earn real cash credited directly to your TaskNest wallet.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <CurrencyToggle />
            <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-4 py-2">
              <Wallet size={16} className="text-[#00ff88]" />
              <div>
                <span className="text-[10px] uppercase font-bold text-zinc-400 block">Balance</span>
                <span className="text-xs font-black text-white" data-testid="survey-user-balance">
                  {formatDual(Number(user?.balance || 0))}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* PROVIDER CARDS */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Layers size={18} className="text-[#00ff88]" /> Verified Offerwall Networks
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchLiveSurveys}
              disabled={loading}
              className="text-xs border-white/10 hover:bg-white/5 text-zinc-300 cursor-pointer"
            >
              <RefreshCw size={13} className={`mr-1.5 ${loading ? "animate-spin text-[#00ff88]" : ""}`} />
              Refresh
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {providers.map((provider) => (
              <div
                key={provider.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-white/10 bg-[#121212] p-5 hover:border-white/20 transition-all hover:shadow-lg hover:shadow-black/50"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: `${provider.color}20`, color: provider.color }}
                    >
                      {provider.badge}
                    </span>
                    <span className="text-xs text-zinc-400 flex items-center gap-1">
                      <Clock size={12} /> {provider.avgTime}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 mb-3">
                    <div className={`h-11 w-11 rounded-xl flex items-center justify-center font-black text-sm border ${provider.iconBg}`}>
                      {provider.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-black text-base text-white">{provider.name}</h3>
                      <p className="text-xs font-semibold text-[#00ff88]">{provider.rewardRange}</p>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-400 mb-4 line-clamp-2 leading-relaxed">
                    {provider.description}
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-white/5">
                  {provider.id === "prime" ? (
                    <a
                      href={primeOfferwallUrl}
                      target={isInsideIframe ? "_blank" : "_self"}
                      rel="noopener noreferrer"
                      data-prevent-ad="true"
                      className="col-span-3 inline-flex items-center justify-center gap-1.5 bg-[#a855f7] hover:bg-[#9333ea] text-white font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm transition-colors"
                    >
                      <Play size={12} className="fill-current" /> Start Offerwall
                    </a>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleStartSurvey(provider)}
                      className="col-span-3 bg-[#00ff88] text-black hover:bg-[#00dd77] font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm"
                    >
                      Start Survey
                    </Button>
                  )}
                  <a
                    href={provider.id === "prime" ? primeOfferwallUrl : provider.getUrl(realUserId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-prevent-ad="true"
                    className="col-span-1 border border-white/10 bg-white/5 hover:bg-white/10 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white transition-colors h-8"
                    title={`Open ${provider.name} in new tab`}
                  >
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* INDIVIDUAL SURVEYS & THEOREMREACH OFFERWALL */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Zap size={18} className="text-[#00ff88]" /> Live Surveys & Offerwalls
              </h2>
              <p className="text-xs text-zinc-400">
                Complete live CPX surveys or tap Start to enter the TheoremReach Offerwall.
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#121212] p-1 rounded-xl border border-white/10 w-fit">
              <button
                type="button"
                onClick={() => setActiveSurveyTab("cpx")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeSurveyTab === "cpx"
                    ? "bg-[#00ff88] text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                CPX Surveys ({surveys.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSurveyTab("theoremreach")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeSurveyTab === "theoremreach"
                    ? "bg-[#a855f7] text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                TheoremReach Offerwall
              </button>
            </div>
          </div>

          {activeSurveyTab === "theoremreach" ? (
            <div className="rounded-2xl border border-[#a855f7]/35 bg-gradient-to-br from-[#161220] via-[#121212] to-[#0f1411] p-6 sm:p-8 shadow-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-xl">
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#a855f7]/15 border border-[#a855f7]/30 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#d8b4fe]">
                    <Sparkles size={12} /> TheoremReach &bull; Prime Surveys
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-white">
                    Tap Start to Enter the TheoremReach Offerwall
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    TheoremReach requires a direct offerwall session to display personalized surveys for your profile.
                    Tap the Start button below to enter the offerwall and earn{" "}
                    <span className="font-bold text-[#00ff88]">$0.50 – $3.00+</span> per completed survey.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-[#00ff88]" /> Auto-credits wallet
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={13} className="text-[#a855f7]" /> Respondent ID #{realUserId}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
                  <a
                    href={primeOfferwallUrl}
                    target={isInsideIframe ? "_blank" : "_self"}
                    rel="noopener noreferrer"
                    data-prevent-ad="true"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#a855f7] hover:bg-[#9333ea] active:scale-[0.98] text-white px-7 py-3.5 text-sm font-black transition-all cursor-pointer shadow-lg shadow-[#a855f7]/30"
                  >
                    <Play size={16} className="fill-current" />
                    Start Offerwall
                    <ArrowRight size={15} />
                  </a>
                  <a
                    href={primeOfferwallUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-prevent-ad="true"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-zinc-200 px-5 py-2.5 text-xs font-bold transition-colors"
                  >
                    Open in New Tab <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            </div>
          ) : loading ? (
            <div className="rounded-2xl border border-white/10 bg-[#141414] p-12 text-center">
              <RefreshCw size={28} className="animate-spin text-[#00ff88] mx-auto mb-3" />
              <p className="text-sm text-zinc-300 font-semibold">Fetching live surveys from CPX Research...</p>
              <p className="text-xs text-zinc-500 mt-1">Contacting verified market research providers</p>
            </div>
          ) : surveys.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#141414] p-10 text-center space-y-4">
              <div>
                <p className="text-base font-bold text-white">No single surveys matching your region right now</p>
                <p className="text-xs text-zinc-400 mt-1">
                  Tap Start below to enter the TheoremReach or CPX Research offerwall directly.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <a
                  href={cpxDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-prevent-ad="true"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#ff8800] hover:bg-[#e07700] text-black px-6 py-3 text-xs font-black transition-all cursor-pointer shadow-lg shadow-[#ff8800]/20"
                >
                  Open CPX Direct <ExternalLink size={14} />
                </a>
                <a
                  href={primeOfferwallUrl}
                  target={isInsideIframe ? "_blank" : "_self"}
                  rel="noopener noreferrer"
                  data-prevent-ad="true"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#a855f7] hover:bg-[#9333ea] text-white px-6 py-3 text-xs font-black transition-all cursor-pointer shadow-lg shadow-[#a855f7]/20"
                >
                  <Play size={13} className="fill-current" /> Start TheoremReach Offerwall
                </a>
              </div>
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
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            survey.provider === "CPX"
                              ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                              : "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                          }`}
                        >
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
                      <span className="text-[10px] uppercase font-bold text-zinc-500 block">Reward</span>
                      <span className="font-black text-[#00ff88] text-base tabular-nums">
                        {survey.reward}
                      </span>
                    </div>
                    <a
                      href={survey.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-prevent-ad="true"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-[#00ff88] hover:text-black px-4 py-2 text-xs font-bold text-white transition-all cursor-pointer"
                    >
                      Start Survey <ExternalLink size={13} />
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
