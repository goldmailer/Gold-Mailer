import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";
import { CurrencyToggle } from "@/components/CurrencyToggle";
import { getPrimeOfferwallUrl } from "../lib/surveys/prime";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { formatDiamonds } from "@/lib/paygigs-api";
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
  const [selectedSurvey, setSelectedSurvey] = useState<SurveyItem | null>(null);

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
    <div className="min-h-screen bg-background text-foreground flex">
      <Sidebar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-22 pb-28">
        {/* TOP BAR / STATS */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Real-Time Survey Routers
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Paid Surveys & Offerwalls
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Complete verified market research surveys and earn real cash credited directly to your PayGigs wallet.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CurrencyToggle />
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2 shadow-xs">
              <DiamondIcon className="h-4.5 w-4.5 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-muted-foreground block leading-none">Task Balance</span>
                <span className="text-xs font-black text-foreground tabular-nums block mt-0.5" data-testid="survey-user-balance">
                  {formatDiamonds(Math.round(Number(user?.balance || 0) * 1000))} Diamonds
                </span>
                <span className="text-[10px] font-medium text-primary tabular-nums block leading-tight">
                  ≈ {formatDual(Number(user?.balance || 0))}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* PROVIDER CARDS */}
        <section className="mb-10">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
              <Layers size={18} className="text-primary" /> Verified Offerwall Networks
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchLiveSurveys}
              disabled={loading}
              className="text-xs border-border hover:bg-muted text-foreground cursor-pointer shrink-0"
            >
              <RefreshCw size={13} className={`mr-1.5 ${loading ? "animate-spin text-primary" : ""}`} />
              Refresh
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {providers.map((provider) => (
              <div
                key={provider.id}
                className="pg-card group relative flex flex-col justify-between p-3.5 hover:border-primary/40 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: `${provider.color}20`, color: provider.color }}
                    >
                      {provider.badge}
                    </span>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock size={11} /> {provider.avgTime}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 mb-2">
                    <div className={`h-9 w-9 rounded-lg flex items-center justify-center font-black text-xs border ${provider.iconBg}`}>
                      {provider.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-black text-sm text-foreground truncate">{provider.name}</h3>
                      <p className="text-xs font-semibold text-primary">{provider.rewardRange}</p>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground mb-2.5 line-clamp-2 leading-snug">
                    {provider.description}
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border">
                  {provider.id === "prime" ? (
                    <a
                      href={primeOfferwallUrl}
                      target={isInsideIframe ? "_blank" : "_self"}
                      rel="noopener noreferrer"
                      data-prevent-ad="true"
                      className="col-span-3 inline-flex items-center justify-center gap-1.5 bg-[#a855f7] hover:bg-[#9333ea] text-foreground font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm transition-colors"
                    >
                      <Play size={12} className="fill-current" /> Start Offerwall
                    </a>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleStartSurvey(provider)}
                      className="col-span-3 bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-bold rounded-lg text-xs h-8 cursor-pointer shadow-sm"
                    >
                      Start Survey
                    </Button>
                  )}
                  <a
                    href={provider.id === "prime" ? primeOfferwallUrl : provider.getUrl(realUserId)}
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
        </section>

        {/* INDIVIDUAL SURVEYS & THEOREMREACH OFFERWALL */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Zap size={18} className="text-primary" /> Live Surveys & Offerwalls
              </h2>
              <p className="text-xs text-muted-foreground">
                Complete live CPX surveys or tap Start to enter the TheoremReach Offerwall.
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-card p-1 rounded-xl border border-border overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => setActiveSurveyTab("cpx")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeSurveyTab === "cpx"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                CPX Surveys ({surveys.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSurveyTab("theoremreach")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeSurveyTab === "theoremreach"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                TheoremReach Offerwall
              </button>
            </div>
          </div>

          {activeSurveyTab === "theoremreach" ? (
            <div className="pg-card p-6 sm:p-8 border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-xl">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-primary/15 border border-primary/30 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                    <Sparkles size={12} /> TheoremReach &bull; Prime Surveys
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-foreground">
                    Tap Start to Enter the TheoremReach Offerwall
                  </h3>
                  <p className="text-xs sm:text-sm text-foreground leading-relaxed">
                    TheoremReach requires a direct offerwall session to display personalized surveys for your profile.
                    Tap the Start button below to enter the offerwall and earn{" "}
                    <span className="font-bold text-primary">$0.50 – $3.00+</span> per completed survey.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-primary" /> Auto-credits wallet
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
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#a855f7] hover:bg-[#9333ea] active:scale-[0.98] text-foreground px-7 py-3.5 text-sm font-black transition-all cursor-pointer shadow-lg shadow-[#a855f7]/30"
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
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-foreground px-5 py-2.5 text-xs font-bold transition-colors"
                  >
                    Open in New Tab <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            </div>
          ) : loading ? (
            <div className="rounded-2xl border border-border bg-card p-12 text-center">
              <RefreshCw size={28} className="animate-spin text-primary mx-auto mb-3" />
              <p className="text-sm text-foreground font-semibold">Fetching live surveys from CPX Research...</p>
              <p className="text-xs text-muted-foreground mt-1">Contacting verified market research providers</p>
            </div>
          ) : surveys.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-4">
              <div>
                <p className="text-base font-bold text-foreground">No single surveys matching your region right now</p>
                <p className="text-xs text-muted-foreground mt-1">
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
                  className="inline-flex items-center gap-2 rounded-xl bg-[#a855f7] hover:bg-[#9333ea] text-foreground px-6 py-3 text-xs font-black transition-all cursor-pointer shadow-lg shadow-[#a855f7]/20"
                >
                  <Play size={13} className="fill-current" /> Start TheoremReach Offerwall
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {surveys.map((survey) => (
                <div
                  key={survey.id}
                  onClick={() => setSelectedSurvey(survey)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-border bg-card p-3 hover:border-primary/40 transition cursor-pointer"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-white/5 border border-border flex items-center justify-center shrink-0 mt-0.5">
                      <Award size={15} className="text-primary" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full ${
                            survey.provider === "CPX"
                              ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                              : "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                          }`}
                        >
                          {survey.provider}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock size={11} /> {survey.time}
                        </span>
                      </div>
                      <h4 className="font-bold text-foreground text-xs sm:text-sm mt-0.5 truncate">{survey.title}</h4>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block leading-none">Reward</span>
                      <span className="font-black text-primary text-sm tabular-nums">
                        {survey.reward}
                      </span>
                    </div>
                    <a
                      href={survey.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-prevent-ad="true"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-primary hover:text-primary-foreground px-3 py-1.5 text-xs font-bold text-foreground transition-all cursor-pointer"
                    >
                      Start Survey <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* FOOTER */}
        <footer className="mt-16 border-t border-border pt-8 text-center text-xs text-muted-foreground">
          <p>© 2026 PayGigs Inc. All rights reserved. Worldwide surveys powered by authorized market research networks.</p>
        </footer>
      </main>

      {/* OFFERWALL MODAL / IFRAME */}
      {activeModalProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 animate-in fade-in duration-150">
          <div className="relative flex h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-white/15 bg-card shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border bg-muted px-4 py-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs ${activeModalProvider.iconBg}`}>
                  {activeModalProvider.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    {activeModalProvider.name} Offerwall
                    <span className="text-[10px] text-muted-foreground font-normal">(User ID: {realUserId})</span>
                  </h3>
                  <p className="text-[11px] text-primary">Rewards credit automatically upon completion</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={modalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-white/10 transition"
                  title="Open in full browser window"
                >
                  <ExternalLink size={13} /> New Tab
                </a>
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-border bg-white/5 p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground transition cursor-pointer"
                  aria-label="Close offerwall"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Iframe Viewport */}
            <div className="relative flex-1 w-full bg-background">
              {iframeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-background z-10">
                  <RefreshCw size={32} className="animate-spin text-primary mb-3" />
                  <p className="text-sm font-bold text-foreground">Connecting to {activeModalProvider.name}...</p>
                  <p className="text-xs text-muted-foreground mt-1">Loading verified offerwall for User ID #{realUserId}</p>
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

      {/* SURVEY DETAILS MODAL */}
      {selectedSurvey && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setSelectedSurvey(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full mb-1.5 ${
                    selectedSurvey.provider === "CPX"
                      ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                      : "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                  }`}
                >
                  {selectedSurvey.provider}
                </span>
                <h3 className="text-base font-extrabold text-foreground leading-snug">
                  {selectedSurvey.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSurvey(null)}
                className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Close survey details"
              >
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-border bg-background/60 p-3">
                <span className="text-[10px] font-bold uppercase text-muted-foreground block">Reward</span>
                <span className="text-base font-black text-primary tabular-nums">{selectedSurvey.reward}</span>
              </div>
              <div className="rounded-xl border border-border bg-background/60 p-3">
                <span className="text-[10px] font-bold uppercase text-muted-foreground block">Estimated Time</span>
                <span className="text-sm font-bold text-foreground flex items-center gap-1 mt-0.5">
                  <Clock size={13} className="text-primary" /> {selectedSurvey.time}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background/40 p-3 space-y-1.5 text-xs text-muted-foreground">
              <p className="font-bold text-foreground">Description & Requirements</p>
              <p>Complete this verified market research survey honestly and accurately. Rewards are credited automatically to your PayGigs balance upon successful completion.</p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => setSelectedSurvey(null)}
                className="flex-1 text-xs"
              >
                Close
              </Button>
              <a
                href={selectedSurvey.url}
                target="_blank"
                rel="noopener noreferrer"
                data-prevent-ad="true"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground hover:opacity-90"
              >
                Continue / Start Survey <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
