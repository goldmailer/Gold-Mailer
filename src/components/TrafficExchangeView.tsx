import React, { useState, useEffect } from "react";
import { Compass, Clock, Coins, ShieldCheck, AlertCircle, Play, CheckCircle2, Loader2, ExternalLink } from "lucide-react";

export default function TrafficExchangeView({
  user,
  onUserUpdate,
}: {
  user: { id: number; coins: number };
  onUserUpdate: () => void;
}) {
  const [activeSession, setActiveSession] = useState<any>(null);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Timer counter
  useEffect(() => {
    let interval: any = null;
    if (activeSession) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setTimerSeconds(0);
    }
    return () => clearInterval(interval);
  }, [activeSession]);

  const handleStart = async (linkId: number) => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/discover/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, linkId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start surf session");
      setActiveSession(data.session);
      setTimerSeconds(0);
      setResult({
        type: "success",
        text: `Surf session started for link #${linkId}! You MUST view the page for at least 10s before claiming.`,
      });
    } catch (err: any) {
      setResult({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleClaim = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/discover/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Claim failed");
      setActiveSession(null);
      setResult({
        type: "success",
        text: `✓ ${data.message} (+${data.coinsAwarded} Coins)`,
      });
      onUserUpdate();
    } catch (err: any) {
      setResult({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const demoSites = [
    { id: 101, title: "Web3 Crypto Staking Hub", url: "https://example.com/site1", coins: 5 },
    { id: 102, title: "Tech Startup Daily Tech News", url: "https://example.com/site2", coins: 5 },
    { id: 103, title: "Digital Marketing Toolkit", url: "https://example.com/site3", coins: 5 },
  ];

  return (
    <div className="bg-[#121416] border border-zinc-800 rounded-3xl p-6 shadow-xl space-y-6">
      <div className="border-b border-zinc-800 pb-4">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-400 border border-sky-500/20 mb-1">
          <ShieldCheck size={12} /> PHASE 4 SECURITY ENGINE
        </div>
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Compass size={20} className="text-sky-400" />
          <span>Traffic Exchange (Server-Authoritative Timer Protection)</span>
        </h2>
        <p className="text-xs text-zinc-400 mt-0.5">
          Backend server enforces strict 10-second minimum duration and prevents 50-tabs exploits via{" "}
          <code className="text-zinc-200">traffic_exchange_sessions</code>.
        </p>
      </div>

      {result && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold border flex items-start gap-2.5 ${
            result.type === "success"
              ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/30"
              : "bg-rose-950/40 text-rose-300 border-rose-500/30"
          }`}
        >
          {result.type === "success" ? (
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
          )}
          <span>{result.text}</span>
        </div>
      )}

      {/* Active Surf Timer Panel */}
      {activeSession && (
        <div className="p-5 bg-gradient-to-r from-sky-950/40 via-zinc-900 to-emerald-950/40 border border-sky-500/30 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock size={18} className="text-sky-400 animate-spin" />
              <span className="text-xs font-bold text-white">Active Surf Session (Link #{activeSession.link_id})</span>
            </div>
            <span
              className={`text-xs font-mono font-bold px-3 py-1 rounded-full ${
                timerSeconds >= 10
                  ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/20"
                  : "bg-zinc-800 text-amber-400"
              }`}
            >
              {timerSeconds}s / 10s Required
            </span>
          </div>

          <div className="w-full bg-zinc-800 h-2.5 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-1000 ${
                timerSeconds >= 10 ? "bg-emerald-500" : "bg-sky-500"
              }`}
              style={{ width: `${Math.min(100, (timerSeconds / 10) * 100)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs pt-1 flex-wrap gap-2">
            <span className="text-zinc-400 text-[11px]">
              {timerSeconds < 10
                ? `Viewing site... (${10 - timerSeconds}s remaining)`
                : "✓ 10-second requirement satisfied. Server will verify."}
            </span>

            <button
              type="button"
              onClick={handleClaim}
              disabled={loading}
              className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                timerSeconds >= 10
                  ? "bg-emerald-500 hover:bg-emerald-400 text-black shadow-md shadow-emerald-500/20"
                  : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
              }`}
            >
              {loading ? <Loader2 size={13} className="animate-spin" /> : <Coins size={13} />}
              <span>{timerSeconds < 10 ? "Test Premature Claim (Will Reject)" : "Claim 5 Coins"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Available Sites List */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Available Discover Sites</h3>
        {demoSites.map((site) => (
          <div
            key={site.id}
            className="flex items-center justify-between p-4 bg-zinc-900/60 border border-zinc-800 rounded-2xl hover:border-zinc-700 transition"
          >
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <span>{site.title}</span>
                <ExternalLink size={12} className="text-zinc-500" />
              </h4>
              <p className="text-[11px] text-zinc-400">{site.url} · 10s view requirement</p>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-amber-400 flex items-center gap-1">
                <Coins size={13} /> +{site.coins}
              </span>
              <button
                type="button"
                onClick={() => handleStart(site.id)}
                disabled={loading}
                className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Play size={12} /> Start View
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
