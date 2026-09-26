import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { Coins, ExternalLink, ArrowLeft, ShieldCheck, RefreshCw, Clock } from "lucide-react";

const BITLABS_TOKEN = "8f1daa8f-fdbc-41e7-9010-45973b88e45";

export default function BitlabsOfferwall() {
  const { user } = useAuth();
  const userId = user?.id ?? 0;
  const [coins, setCoins] = useState<number>(user?.coins ?? 0);
  const [history, setHistory] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadConfig = () => {
    setRefreshing(true);
    fetch("/api/offerwalls/config", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof data?.coins === "number") setCoins(data.coins);
        if (Array.isArray(data?.bitlabs?.transactions)) setHistory(data.bitlabs.transactions);
      })
      .catch(() => {})
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    loadConfig();
  }, [userId]);

  const iframeUrl = `https://web.bitlabs.ai?token=${BITLABS_TOKEN}&uid=${userId}`;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Sidebar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#888888] mb-1">
              <Link href="/dashboard" className="hover:text-white inline-flex items-center gap-1 transition-colors">
                <ArrowLeft size={14} /> Dashboard
              </Link>
              <span>/</span>
              <span className="text-[#00ff88] font-semibold">BitLabs Offerwall</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              BitLabs Surveys & Offers
            </h1>
            <p className="text-xs sm:text-sm text-[#888888] mt-1">
              Rate: <span className="text-white font-semibold">700 Coins = $1.00 USD</span> · Instant S2S Callback Crediting
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-[#1a1a1a] border border-[#262626] px-4 py-2.5 flex items-center gap-2.5">
              <Coins size={18} className="text-[#00ff88]" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#888888] font-semibold">Your Coins</p>
                <p className="text-sm font-black text-white tabular-nums">
                  {coins.toLocaleString()} Coins{" "}
                  <span className="text-xs font-normal text-[#00ff88]">(${(coins / 700).toFixed(2)})</span>
                </p>
              </div>
              <button
                onClick={loadConfig}
                title="Refresh Coin Balance"
                className="ml-1 p-1.5 rounded-lg hover:bg-[#262626] text-[#888888] hover:text-white transition-colors"
              >
                <RefreshCw size={14} className={refreshing ? "animate-spin text-[#00ff88]" : ""} />
              </button>
            </div>
            <Link
              href="/dashboard/surveys"
              className="rounded-xl bg-[#1a1a1a] hover:bg-[#262626] border border-[#262626] px-4 py-2.5 text-xs font-bold text-white transition-colors inline-flex items-center gap-1.5"
            >
              CPX Surveys <ExternalLink size={14} />
            </Link>
          </div>
        </div>

        {/* Offerwall Iframe Container */}
        <div className="rounded-2xl bg-[#141414] border border-[#262626] overflow-hidden shadow-xl">
          <div className="px-4 py-3 bg-[#1a1a1a] border-b border-[#262626] flex flex-wrap items-center justify-between gap-2 text-xs text-[#888888]">
            <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
              <ShieldCheck size={15} className="text-[#00ff88]" />
              BitLabs Official Web Offerwall (UID: {userId})
            </span>
            <a
              href={iframeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#00ff88] hover:underline font-semibold inline-flex items-center gap-1"
            >
              Open in New Tab <ExternalLink size={12} />
            </a>
          </div>

          <iframe
            src={iframeUrl}
            title="BitLabs Offerwall"
            className="w-full h-[2000px] border-0"
            style={{ width: "100%", height: "2000px", border: "none" }}
            allow="clipboard-write"
          />
        </div>

        {/* Recent BitLabs Credits */}
        {history.length > 0 && (
          <div className="mt-8 rounded-2xl bg-[#141414] border border-[#262626] p-5">
            <h2 className="text-base font-black text-white mb-3 flex items-center gap-2">
              <Clock size={16} className="text-[#00ff88]" /> Recent BitLabs Transactions
            </h2>
            <div className="space-y-2">
              {history.map((tx: any) => (
                <div
                  key={tx.id || tx.transaction_id}
                  className="rounded-xl bg-[#1a1a1a] border border-[#262626] px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">Transaction #{tx.transaction_id}</p>
                    <p className="text-[#888888] mt-0.5">
                      Type: <span className="uppercase text-zinc-300">{tx.type}</span> ·{" "}
                      {tx.created_at ? new Date(tx.created_at).toLocaleString() : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-black text-sm ${Number(tx.coins) < 0 ? "text-red-400" : "text-[#00ff88]"}`}>
                      {Number(tx.coins) >= 0 ? "+" : ""}{Number(tx.coins).toLocaleString()} Coins
                    </p>
                    <p className="text-[#888888]">${Number(tx.reward).toFixed(2)} USD</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
