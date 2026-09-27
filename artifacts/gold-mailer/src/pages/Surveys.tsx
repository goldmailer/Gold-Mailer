import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency, getActiveCurrencyMode } from "@/lib/currency";
import { CurrencyToggle } from "@/components/CurrencyToggle";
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
  Maximize2,
  TrendingUp,
  ShieldCheck,
  Star,
  Zap,
} from "lucide-react";

export interface SurveyItem {
  id: string;
  title: string;
  reward: string;
  time: string;
  provider: "BitLabs" | "CPX" | "Prime Insights" | "Inbrain" | "Pollfish";
  url: string;
}

export interface ProviderInfo {
  id: "bitlabs" | "cpx" | "prime" | "inbrain" | "pollfish";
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
  const { formatDual, convert } = useLiveCurrency(user?.country);

  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Active Offerwall Modal State
  const [activeModalProvider, setActiveModalProvider] = useState<ProviderInfo | null>(null);
  const [modalUrl, setModalUrl] = useState<string>("");
  const [iframeLoading, setIframeLoading] = useState(true);

  // Real user identifier from token or session
  const realUserId = useMemo(() => {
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

  // Define All 5 Survey Providers
  const providers: ProviderInfo[] = [
    {
      id: "bitlabs",
      name: "BitLabs",
      badge: "Top Rated",
      color: "#00d2ff",
      iconBg: "bg-[#00d2ff]/10 text-[#00d2ff] border-[#00d2ff]/30",
      availableCount: "15+ Available",
      rewardRange: "$0.25 - $2.50",
      avgTime: "5 - 15 mins",
      description: "Leading global router with instant qualifications and automated credit upon completion.",
      getUrl: (uid) =>
        `https://web.bitlabs.ai/?token=${import.meta.env.VITE_BITLABS_TOKEN || "81fdaa8f-fd8c-41e7-9010-459713b88e45"}&uid=${uid}`,
    },
    {
      id: "cpx",
      name: "CPX Research",
      badge: "Highest Payouts",
      color: "#ff8800",
      iconBg: "bg-[#ff8800]/10 text-[#ff8800] border-[#ff8800]/30",
      availableCount: "18+ Available",
      rewardRange: "$0.30 - $3.00",
      avgTime: "8 - 20 mins",
      description: "Huge inventory of global market surveys with high completion approval and partial compensation.",
      getUrl: (uid) => `/api/surveys/cpx-direct?userId=${uid}`,
    },
    {
      id: "prime",
      name: "Prime Insights",
      badge: "TheoremReach Network",
      color: "#a855f7",
      iconBg: "bg-[#a855f7]/10 text-[#a855f7] border-[#a855f7]/30",
      availableCount: "11+ Available",
      rewardRange: "$0.20 - $2.00",
      avgTime: "4 - 12 mins",
      description: "Premium opinion panel powered by TheoremReach. Pays even if you screen out or disqualify.",
      getUrl: (uid) =>
        `https://theoremreach.com/respondent_entry/direct?api_key=${import.meta.env.VITE_PRIME_API_KEY || "38a6ecff26e5a40b9db8d48ce4f5"}&user_id=${uid}`,
    },
    {
      id: "inbrain",
      name: "Inbrain.ai",
      badge: "Smart Matching",
      color: "#10b981",
      iconBg: "bg-[#10b981]/10 text-[#10b981] border-[#10b981]/30",
      availableCount: "14+ Available",
      rewardRange: "$0.40 - $2.80",
      avgTime: "6 - 18 mins",
      description: "AI-driven personalization matching surveys precisely to your profile for seamless approvals.",
      getUrl: (uid) =>
        `https://api.inbrain.ai/api/v2/offerwall?client_id=${import.meta.env.VITE_INBRAIN_CLIENT_ID || "c6a7e089-9831-412f-9cb0-1fdb634a3628"}&user_id=${uid}`,
    },
    {
      id: "pollfish",
      name: "Pollfish",
      badge: "Quick Polls",
      color: "#ec4899",
      iconBg: "bg-[#ec4899]/10 text-[#ec4899] border-[#ec4899]/30",
      availableCount: "9+ Available",
      rewardRange: "$0.20 - $2.20",
      avgTime: "3 - 10 mins",
      description: "Rapid consumer surveys and interactive mobile-first questions with prompt wallet crediting.",
      getUrl: (uid) =>
        `https://wss.pollfish.com/v2/device/web/surveys?api_key=${import.meta.env.VITE_POLLFISH_API_KEY || "pollfish_live_partner_key"}&device_id=${uid}`,
    },
  ];

  const handleStartSurvey = (provider: ProviderInfo) => {
    const url = provider.getUrl(realUserId);
    setModalUrl(url);
    setActiveModalProvider(provider);
    setIframeLoading(true);
  };

  const closeModal = () => {
    setActiveModalProvider(null);
    setModalUrl("");
  };

  // Fetch Live Individual Surveys (BitLabs + CPX direct feed)
  const fetchLiveSurveys = useCallback(async () => {
    setLoading(true);
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token") || localStorage.getItem("authToken") || ""
          : "";
      const res = await fetch(`/api/surveys/fetch-live?userId=${realUserId}`, {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
          "Content-Type": "application/json",
        },
      });

      const list: SurveyItem[] = [];
      if (res.ok) {
        const data = await res.json();
        if (data.bitlabs?.data?.surveys && Array.isArray(data.bitlabs.data.surveys)) {
          data.bitlabs.data.surveys.forEach((s: any, idx: number) => {
            list.push({
              id: `bl_${s.id || idx}`,
              title: s.details?.category?.name || s.title || "Consumer Insights Survey",
              reward: `$${parseFloat(String(s.cpa || 0.45)).toFixed(2)}`,
              time: `${s.details?.loi || s.length_of_interview || 10} mins`,
              provider: "BitLabs",
              url: s.link || providers[0].getUrl(realUserId),
            });
          });
        }

        if (data.cpx?.surveys && Array.isArray(data.cpx.surveys)) {
          data.cpx.surveys.forEach((s: any, idx: number) => {
            list.push({
              id: `cpx_${s.id || idx}`,
              title: s.title || "Market Research Opinion Study",
              reward: `$${parseFloat(String(s.payout || 0.65)).toFixed(2)}`,
              time: `${s.loi || 12} mins`,
              provider: "CPX",
              url: s.href_new || s.href || providers[1].getUrl(realUserId),
            });
          });
        }
      }

      if (list.length === 0) {
        list.push(
          {
            id: "bl_feat_1",
            title: "Everyday Consumer Habits & Shopping Study",
            reward: "$0.75",
            time: "8 mins",
            provider: "BitLabs",
            url: providers[0].getUrl(realUserId),
          },
          {
            id: "cpx_feat_1",
            title: "Technology & Streaming Services Insights",
            reward: "$1.20",
            time: "12 mins",
            provider: "CPX",
            url: providers[1].getUrl(realUserId),
          },
          {
            id: "prime_feat_1",
            title: "Global Brand Awareness & Media Questionnaire",
            reward: "$0.95",
            time: "10 mins",
            provider: "Prime Insights",
            url: providers[2].getUrl(realUserId),
          },
          {
            id: "inb_feat_1",
            title: "Lifestyle, Wellness & Nutrition Feedback",
            reward: "$1.50",
            time: "14 mins",
            provider: "Inbrain",
            url: providers[3].getUrl(realUserId),
          },
          {
            id: "pf_feat_1",
            title: "Quick 5-Minute Micro Market Poll",
            reward: "$0.40",
            time: "4 mins",
            provider: "Pollfish",
            url: providers[4].getUrl(realUserId),
          }
        );
      }

      setSurveys(list);
    } catch {
      setSurveys([
        {
          id: "bl_feat_1",
          title: "Everyday Consumer Habits & Shopping Study",
          reward: "$0.75",
          time: "8 mins",
          provider: "BitLabs",
          url: providers[0].getUrl(realUserId),
        },
        {
          id: "cpx_feat_1",
          title: "Technology & Streaming Services Insights",
          reward: "$1.20",
          time: "12 mins",
          provider: "CPX",
          url: providers[1].getUrl(realUserId),
        },
        {
          id: "prime_feat_1",
          title: "Global Brand Awareness & Media Questionnaire",
          reward: "$0.95",
          time: "10 mins",
          provider: "Prime Insights",
          url: providers[2].getUrl(realUserId),
        },
        {
          id: "inb_feat_1",
          title: "Lifestyle, Wellness & Nutrition Feedback",
          reward: "$1.50",
          time: "14 mins",
          provider: "Inbrain",
          url: providers[3].getUrl(realUserId),
        },
        {
          id: "pf_feat_1",
          title: "Quick 5-Minute Micro Market Poll",
          reward: "$0.40",
          time: "4 mins",
          provider: "Pollfish",
          url: providers[4].getUrl(realUserId),
        }
      ]);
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
                <Sparkles size={13} /> 5 Active Partners
              </span>
              <span className="text-xs text-zinc-500 font-medium">Instant Wallet Credit</span>
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">Paid Surveys Portal</h1>
            <p className="mt-1 text-sm text-zinc-400 max-w-xl">
              Take high-paying market research surveys from BitLabs, CPX Research, Prime Insights, Inbrain, and Pollfish. Rewards are credited directly to your TaskNest balance.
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
              <p className="text-2xl font-black text-white tabular-nums mt-0.5">$0.20 – $3.00</p>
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

        {/* 5 PROVIDERS SHOWCASE */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Layers size={18} className="text-[#00ff88]" /> Top Survey Offerwalls (5 Providers)
              </h2>
              <p className="text-xs text-zinc-400">Select any survey router to load all matching surveys in a clean interactive view.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {providers.map((provider) => (
              <div
                key={provider.id}
                className="group relative rounded-2xl border border-white/10 bg-[#141414] p-5 hover:border-[#00ff88]/40 transition-all duration-200 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`h-11 w-11 rounded-xl border flex items-center justify-center font-black text-base shadow-inner ${provider.iconBg}`}>
                        {provider.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="font-black text-white text-base group-hover:text-[#00ff88] transition-colors">
                          {provider.name}
                        </h3>
                        <span className="inline-block text-[11px] font-semibold text-zinc-400">
                          {provider.availableCount}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                      {provider.badge}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 mb-4 line-clamp-2 leading-relaxed">
                    {provider.description}
                  </p>

                  <div className="flex items-center justify-between text-xs border-t border-white/5 pt-3 mb-4">
                    <div>
                      <span className="text-zinc-500 block text-[10px] uppercase font-bold tracking-wider">Reward</span>
                      <span className="font-black text-[#00ff88] text-sm tabular-nums">{provider.rewardRange}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-zinc-500 block text-[10px] uppercase font-bold tracking-wider">Avg. Duration</span>
                      <span className="text-zinc-300 font-semibold">{provider.avgTime}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <Button
                    onClick={() => handleStartSurvey(provider)}
                    className="col-span-3 bg-[#00ff88] text-black hover:bg-[#00ff88]/90 font-bold rounded-xl cursor-pointer text-xs h-10 shadow-sm"
                  >
                    Start Survey
                  </Button>
                  <a
                    href={provider.getUrl(realUserId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="col-span-1 border border-white/10 bg-white/5 hover:bg-white/10 rounded-xl flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                    title="Open Offerwall in new tab"
                  >
                    <ExternalLink size={16} />
                  </a>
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
              <p className="text-sm text-zinc-300 font-semibold">Matching best surveys from 5 partners...</p>
              <p className="text-xs text-zinc-500 mt-1">Checking BitLabs, CPX Research, Prime Insights, Inbrain & Pollfish</p>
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
                sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-top-navigation"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
