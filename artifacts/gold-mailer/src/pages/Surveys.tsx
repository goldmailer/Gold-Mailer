import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency } from "@/lib/currency";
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
} from "lucide-react";

export interface SurveyItem {
  id: string;
  title: string;
  reward: string;
  time: string;
  provider: "BitLabs" | "CPX";
  url: string;
}

export default function Surveys({ defaultProvider }: { defaultProvider?: "all" | "cpx" | "bitlabs" }) {
  const { user } = useAuth();
  const userId = user?.id || 1;
  const { formatDual, convert } = useLiveCurrency(user?.country);

  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "cpx" | "bitlabs">(defaultProvider || "all");
  const [fetchError, setFetchError] = useState<string | null>(null);

  const cpxAppId = "36554";
  const realUserId = user?.id || (typeof window !== "undefined" ? localStorage.getItem("userId") : null) || (() => {
    if (typeof window === "undefined") return "1";
    const token = localStorage.getItem("token") || localStorage.getItem("authToken");
    if (token && token.startsWith("usr_")) {
      try {
        const decoded = atob(token.slice(4));
        const uid = decoded.split(":")[0];
        if (uid) return uid;
      } catch {}
    }
    return "1";
  })();

  const cpxDirectUrl = `https://offers.cpx-research.com/index.php?app_id=${cpxAppId}&ext_user_id=${encodeURIComponent(realUserId)}&user_id=${encodeURIComponent(realUserId)}`;

  const fetchLiveSurveys = useCallback(async () => {
    setLoading(true);
    setFetchError(null);

    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token") ||
            localStorage.getItem("authToken") ||
            localStorage.getItem("access_token") ||
            localStorage.getItem("adminToken")
          : null;

      const headers: Record<string, string> = {
        Accept: "application/json",
      };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      console.log("[Surveys] Fetching live from /api/surveys/fetch-live...");
      const res = await fetch(`/api/surveys/fetch-live?userId=${realUserId}`, {
        method: "GET",
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      console.log("[Surveys] Received live surveys:", data);

      if (Array.isArray(data)) {
        setSurveys(data);
      } else if (Array.isArray((data as any)?.surveys)) {
        setSurveys((data as any).surveys);
      } else {
        setSurveys([]);
      }
    } catch (err: any) {
      console.error("[Surveys] Failed to fetch live surveys:", err);
      setFetchError(err.message || "Failed to load surveys");
      setSurveys([]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchLiveSurveys();
  }, [fetchLiveSurveys]);

  const filteredSurveys = surveys.filter((s) => {
    if (filter === "cpx") return s.provider === "CPX";
    if (filter === "bitlabs") return s.provider === "BitLabs";
    return true;
  });

  const cpxCount = surveys.filter((s) => s.provider === "CPX").length;
  const bitlabsCount = surveys.filter((s) => s.provider === "BitLabs").length;

  const handleStartSurvey = (url: string) => {
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Sidebar />

      <main className="mx-auto max-w-6xl px-4 py-8 pt-16 sm:px-6 lg:py-10 lg:pl-72">
        {/* Header Section */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-8 pb-6 border-b border-[#222222]">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00ff88]/10 border border-[#00ff88]/20 text-[#00ff88] text-xs font-bold mb-2">
              <Sparkles size={13} /> Live Provider Feed (BitLabs & CPX Research)
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">Paid Surveys</h1>
            <p className="text-sm text-[#888888] mt-1">
              Earn real cash rewards credited instantly to your USD balance upon survey completion.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#141414] border border-[#262626] px-4 py-2.5 flex items-center gap-2.5">
              <Wallet size={16} className="text-[#00ff88]" />
              <div className="text-left">
                <span className="text-[10px] text-[#888888] uppercase tracking-wider block font-bold">Your Balance</span>
                <span className="text-sm font-black text-white tabular-nums">
                  {formatDual(Number(user?.balance || 0))}
                </span>
              </div>
            </div>

            <Button
              onClick={() => fetchLiveSurveys()}
              disabled={loading}
              variant="outline"
              size="sm"
              className="h-10 border-[#333333] bg-[#141414] hover:bg-[#202020] text-white text-xs font-bold rounded-xl"
            >
              <RefreshCw size={13} className={`mr-1.5 ${loading ? "animate-spin text-[#00ff88]" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="inline-flex p-1 bg-[#141414] border border-[#262626] rounded-xl text-xs font-bold">
            <button
              onClick={() => setFilter("all")}
              className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                filter === "all" ? "bg-[#00ff88] text-black" : "text-[#888888] hover:text-white"
              }`}
            >
              All Providers ({surveys.length})
            </button>
            <button
              onClick={() => setFilter("cpx")}
              className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                filter === "cpx" ? "bg-[#00ff88] text-black" : "text-[#888888] hover:text-white"
              }`}
            >
              CPX Research ({cpxCount})
            </button>
            <button
              onClick={() => setFilter("bitlabs")}
              className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                filter === "bitlabs" ? "bg-[#00ff88] text-black" : "text-[#888888] hover:text-white"
              }`}
            >
              BitLabs ({bitlabsCount})
            </button>
          </div>

          <a
            href={cpxDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[#00ff88] hover:underline font-bold"
          >
            Direct CPX Portal <ExternalLink size={12} />
          </a>
        </div>

        {/* Content Area */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-40 rounded-2xl bg-[#141414] border border-[#262626] animate-pulse p-5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="h-4 w-24 bg-[#262626] rounded" />
                  <div className="h-5 w-4/5 bg-[#262626] rounded" />
                </div>
                <div className="h-8 w-full bg-[#202020] rounded-xl" />
              </div>
            ))}
          </div>
        ) : filteredSurveys.length > 0 ? (
          /* Live Survey Cards Grid */
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSurveys.map((survey) => {
              const numericReward = parseFloat(survey.reward.replace(/[^0-9.]/g, "")) || 0.5;
              const convertedReward = convert(numericReward);

              return (
                <div
                  key={survey.id}
                  className="bg-[#141414] border border-[#262626] hover:border-[#00ff88]/50 transition-all rounded-2xl p-5 flex flex-col justify-between gap-4 group shadow-lg shadow-black/40 hover:-translate-y-0.5"
                >
                  <div>
                    {/* Badge header */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          survey.provider === "CPX"
                            ? "bg-sky-500/15 text-sky-400 border border-sky-500/30"
                            : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        }`}
                      >
                        {survey.provider}
                      </span>

                      <span className="text-xs text-[#888888] flex items-center gap-1 font-medium">
                        <Clock size={12} className="text-[#00ff88]" /> {survey.time}
                      </span>
                    </div>

                    {/* Survey Title */}
                    <h3 className="font-bold text-white text-base leading-snug line-clamp-2 group-hover:text-[#00ff88] transition-colors">
                      {survey.title}
                    </h3>
                  </div>

                  {/* Reward & Action */}
                  <div className="pt-3 border-t border-[#222222] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-lg font-black text-[#00ff88] tabular-nums">
                        +{survey.reward}
                      </div>
                      {convertedReward.currencyCode !== "USD" && (
                        <div className="text-[11px] text-[#888888] font-medium">
                          ≈ {convertedReward.symbol}{convertedReward.formatted} {convertedReward.currencyCode}
                        </div>
                      )}
                    </div>

                    <Button
                      onClick={() => handleStartSurvey(survey.url)}
                      size="sm"
                      className="bg-[#00ff88] hover:bg-[#00dd77] text-black font-extrabold text-xs px-4 h-9 rounded-xl shadow-md shadow-[#00ff88]/20 cursor-pointer"
                    >
                      Start Survey <ExternalLink size={13} className="ml-1.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Empty State - If BitLabs or CPX or both are empty */
          <div className="rounded-3xl border border-[#262626] bg-[#141414] p-8 sm:p-12 text-center max-w-xl mx-auto shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#00ff88]/10 border border-[#00ff88]/20">
              <Layers size={28} className="text-[#00ff88]" />
            </div>

            <h3 className="text-xl font-black text-white">No Direct Survey Cards Available Right Now</h3>
            <p className="mt-2 text-sm text-[#888888] leading-relaxed">
              Don't worry! You can still access surveys directly through our verified CPX Research offerwall portal.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href={cpxDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-sm px-6 py-3 rounded-xl transition-all shadow-lg shadow-[#00ff88]/20"
              >
                Check CPX Direct <ExternalLink size={15} />
              </a>

              <Button
                onClick={() => fetchLiveSurveys()}
                variant="outline"
                className="w-full sm:w-auto border-[#333333] bg-transparent hover:bg-[#202020] text-white text-sm font-bold rounded-xl"
              >
                <RefreshCw size={14} className="mr-1.5" /> Re-check Live
              </Button>
            </div>

            <div className="mt-8 pt-6 border-t border-[#222222] text-xs text-[#666666]">
              All surveys are automatically credited to your USD balance upon completion.
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
