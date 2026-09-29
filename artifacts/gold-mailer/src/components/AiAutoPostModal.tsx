import { useState, useMemo } from "react";
import {
  Sparkles,
  X,
  PlusCircle,
  ExternalLink,
  Search,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Layers,
  HelpCircle,
  Pencil,
  Copy,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DISCOVER_COUNTRIES } from "@/lib/all-countries";
import { DISCOVER_CATEGORIES } from "@/lib/discover-fallback";

interface AiAutoPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  getAuthHeaders: () => Record<string, string>;
  userCoins: number;
}

interface ParsedTask {
  id: string;
  url: string;
  title: string;
  category: string;
  description: string;
  imageUrl: string;
  rewardCoins: number;
  totalBudgetCoins: number;
  country: string;
}

const SAMPLE_LINKS = `https://accounts.binance.com/register?ref=VIP_BONUS
https://partner.bybit.com/b/vipbonus | Bybit 30,000 USDT Deposit Reward | Crypto & Web3
https://freecash.com/r/cashreward2026 | FreeCash: Instant Daily Micro-Earnings & Crypto Payouts
https://www.youtube.com/watch?v=crypto_passive_income | Top 10 High-Yield Crypto Platforms 2026 | YouTube & Videos
https://pawns.app?r=smartincome | Pawns.app: Earn Passive Cash from Unused Internet Traffic`;

export function AiAutoPostModal({
  isOpen,
  onClose,
  onSuccess,
  getAuthHeaders,
  userCoins,
}: AiAutoPostModalProps) {
  const [rawText, setRawText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Auto-Detect with AI");
  const [targetCountry, setTargetCountry] = useState("Worldwide / All Countries");
  const [countrySearch, setCountrySearch] = useState("");
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [defaultReward, setDefaultReward] = useState<number>(50);
  const [defaultBudget, setDefaultBudget] = useState<number>(1000);
  const [mode, setMode] = useState<"input" | "preview">("input");
  const [previewTasks, setPreviewTasks] = useState<ParsedTask[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [showGuide, setShowGuide] = useState(true);

  // Searchable countries filter
  const filteredCountries = useMemo(() => {
    if (!countrySearch.trim()) return DISCOVER_COUNTRIES;
    const q = countrySearch.toLowerCase();
    return DISCOVER_COUNTRIES.filter((c) => c.name.toLowerCase().includes(q));
  }, [countrySearch]);

  // Detected URLs count
  const detectedUrls = useMemo(() => {
    if (!rawText.trim()) return [];
    const lines = rawText.split("\n").map((l) => l.trim()).filter(Boolean);
    const urls: string[] = [];
    for (const l of lines) {
      const u = l.split("|")[0].trim();
      if (u) urls.push(u);
    }
    return urls;
  }, [rawText]);

  // Parse raw text into structured preview tasks with intelligent auto-generation
  const generatePreview = () => {
    if (detectedUrls.length === 0) return;

    const tasks: ParsedTask[] = [];
    const lines = rawText.split("\n").map((l) => l.trim()).filter(Boolean);

    lines.forEach((line, idx) => {
      const parts = line.split("|").map((p) => p.trim());
      let u = parts[0];
      if (!u.startsWith("http://") && !u.startsWith("https://")) {
        u = `https://${u}`;
      }

      let host = "Website";
      try {
        const parsedUrl = new URL(u);
        host = parsedUrl.hostname.replace(/^www\./, "");
      } catch {}
      const brand = host.split(".")[0].toUpperCase();

      let cat = parts[2] || (selectedCategory !== "Auto-Detect with AI" ? selectedCategory : "");
      if (!cat) {
        if (/binance|bybit|kucoin|crypto|btc|eth|sol|token|airdrop/i.test(u)) {
          cat = "Crypto & Web3";
        } else if (/freecash|swagbucks|timebucks|sprout|reward|earn|honeygain|pawns/i.test(u)) {
          cat = "Referral Programs";
        } else if (/youtube|youtu\.be|tiktok|vimeo/i.test(u)) {
          cat = "YouTube & Videos";
        } else if (/hostinger|namecheap|shopify|semrush|nordvpn/i.test(u)) {
          cat = "Affiliate Marketing";
        } else if (/notion|tradingview|figma|cursor|app/i.test(u)) {
          cat = "Apps & Software";
        } else {
          cat = "Referral Programs";
        }
      }

      let title = parts[1] || "";
      if (!title) {
        if (/binance/i.test(u)) {
          title = "Binance Referral: Claim $100 USDT Fee Rebate Voucher";
        } else if (/bybit/i.test(u)) {
          title = "Bybit Welcome Rewards: Unlock up to 30,000 USDT Deposit Bonus";
        } else if (/freecash/i.test(u)) {
          title = "FreeCash Daily Cashout: Complete Tasks & Earn Instant Crypto";
        } else if (/youtube|youtu\.be/i.test(u)) {
          title = `Watch: High-Converting Strategy & Guide on ${brand}`;
        } else {
          title = `Discover ${brand}: Exclusive Member Bonus & Rewards 2026`;
        }
      }

      const desc = `Verified opportunity on ${host}. Fast engagement, active community, and instant rewards. Click to explore!`;
      const img = "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&auto=format&fit=crop&q=80";

      tasks.push({
        id: `task-${Date.now()}-${idx}`,
        url: u,
        title,
        category: cat,
        description: desc,
        imageUrl: img,
        rewardCoins: defaultReward,
        totalBudgetCoins: defaultBudget,
        country: targetCountry,
      });
    });

    setPreviewTasks(tasks);
    setMode("preview");
  };

  // 1-Click direct submit or submit from preview
  const handlePublishAll = async (tasksToPost?: ParsedTask[]) => {
    setSubmitting(true);
    setStatusMessage("AI is enriching metadata and publishing tasks to Discover feed...");

    try {
      const payload: any = {
        category: selectedCategory !== "Auto-Detect with AI" ? selectedCategory : undefined,
        country: targetCountry,
        defaultReward,
        defaultBudget,
      };

      if (tasksToPost && tasksToPost.length > 0) {
        payload.posts = tasksToPost;
      } else {
        payload.rawText = rawText;
      }

      const res = await fetch("/api/discover/ai-auto-post-multi", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        setStatusMessage(`Successfully published ${data.count || detectedUrls.length} tasks!`);
        setTimeout(() => {
          onSuccess();
          onClose();
          setRawText("");
          setPreviewTasks([]);
          setMode("input");
          setStatusMessage("");
        }, 1200);
      } else {
        alert(data.error || data.message || "Failed to auto-post tasks");
      }
    } catch (e: any) {
      alert(`Auto-post error: ${e.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-[#2a2a2a] rounded-3xl w-full max-w-4xl p-6 sm:p-7 space-y-5 relative shadow-2xl my-8">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-[#202020] text-zinc-400 hover:text-white transition cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 border-b border-[#262626] pb-4">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-violet-600 via-fuchsia-600 to-emerald-500 flex items-center justify-center text-white shadow-lg shadow-violet-500/20 shrink-0">
            <Sparkles size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-white">
                IA Auto-Post Multi-Task Engine
              </h2>
              <span className="text-[10px] font-black uppercase bg-violet-500/20 text-violet-300 border border-violet-500/40 px-2 py-0.5 rounded-full">
                Main Admin Exclusive
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-0.5">
              Enter multiple links at once. The AI generates high-converting offer titles, categories, and images automatically.
            </p>
          </div>
        </div>

        {/* HOW TO USE GUIDE / INSTRUCTIONS ("Tell how you want it") */}
        <div className="bg-[#0e0e0e] border border-violet-500/30 rounded-2xl p-4 space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-violet-400 font-bold text-xs">
              <HelpCircle size={15} />
              <span>HOW TO ENTER LINKS (Format Guide & AI Instructions)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(!showGuide)}
              className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer"
            >
              {showGuide ? "Hide instructions" : "Show instructions"}
            </button>
          </div>

          {showGuide && (
            <div className="space-y-2 text-xs text-zinc-300 pt-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-[#181818] p-3 rounded-xl space-y-1.5 border border-[#262626]">
                  <span className="font-extrabold text-[#00ff88] block text-[11px] uppercase">
                    Format Option 1: Just Paste URLs (Fastest)
                  </span>
                  <p className="text-[11px] text-zinc-400">
                    Paste 1 to 500 links, one URL per line. The AI crawls domain metadata, writes high-CTR headlines, assigns categories, and matches banner photos.
                  </p>
                  <pre className="text-[10px] bg-black/60 p-2 rounded-lg font-mono text-zinc-400 overflow-x-auto">
                    https://accounts.binance.com/register?ref=12345{"\n"}
                    https://partner.bybit.com/b/vipbonus{"\n"}
                    https://freecash.com/r/cashreward2026
                  </pre>
                </div>

                <div className="bg-[#181818] p-3 rounded-xl space-y-1.5 border border-[#262626]">
                  <span className="font-extrabold text-amber-400 block text-[11px] uppercase">
                    Format Option 2: Custom Title & Category (Optional)
                  </span>
                  <p className="text-[11px] text-zinc-400">
                    Use pipe (|) to supply your own title or category. Any omitted field is auto-completed by AI!
                  </p>
                  <pre className="text-[10px] bg-black/60 p-2 rounded-lg font-mono text-zinc-400 overflow-x-auto">
                    https://binance.com | Binance 100 USDT Voucher | Crypto & Web3{"\n"}
                    https://bybit.com | Claim $30K Welcome Bonus
                  </pre>
                </div>
              </div>

              <div className="bg-emerald-950/20 border border-emerald-500/20 p-2.5 rounded-xl flex items-center justify-between text-[11px]">
                <span className="text-emerald-400 font-semibold">
                  ⚡ All generated posts are published with Creator Name: <b>Main Admin</b> and Avatar: <b>MA</b> with 10s reward countdown.
                </span>
                <button
                  type="button"
                  onClick={() => setRawText(SAMPLE_LINKS)}
                  className="bg-[#00ff88]/20 hover:bg-[#00ff88]/30 text-[#00ff88] border border-[#00ff88]/40 px-2.5 py-1 rounded-lg font-bold text-[10px] cursor-pointer shrink-0 transition"
                >
                  Load Sample Links
                </button>
              </div>
            </div>
          )}
        </div>

        {/* INPUT MODE */}
        {mode === "input" && (
          <div className="space-y-4">
            {/* Multi-Link Textarea Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-bold text-zinc-300 flex items-center gap-1.5">
                  <Layers size={14} className="text-violet-400" />
                  <span>Enter Multi Links (One link per line)</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] bg-zinc-800 text-zinc-300 font-mono px-2 py-0.5 rounded-md font-bold">
                    Detected: {detectedUrls.length} links
                  </span>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => setRawText("")}
                      className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Paste your links here...\nhttps://binance.com/ref/12345\nhttps://bybit.com/bonus\nhttps://freecash.com/r/cash`}
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] focus:border-violet-500 rounded-2xl p-3.5 text-xs text-white font-mono placeholder-zinc-600 outline-none leading-relaxed transition"
              />
            </div>

            {/* Batch Options: Category, Country, Coins per View, Budget */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Category */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">Category Tag</label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                >
                  <option value="Auto-Detect with AI">🤖 Auto-Detect with AI</option>
                  {DISCOVER_CATEGORIES.filter((c) => c !== "All").map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Searchable Country Targeting */}
              <div className="space-y-1 relative">
                <label className="text-xs font-bold text-zinc-300">Target Country</label>
                <button
                  type="button"
                  onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2 text-xs text-white text-left flex items-center justify-between hover:border-violet-500 transition cursor-pointer"
                >
                  <span className="truncate">{targetCountry}</span>
                  <ChevronDown size={14} className="text-zinc-400" />
                </button>

                {countryDropdownOpen && (
                  <div className="absolute z-50 left-0 right-0 mt-1 bg-[#141414] border border-[#2a2a2a] rounded-xl shadow-2xl p-2 space-y-2 max-h-56 overflow-hidden flex flex-col">
                    <div className="relative">
                      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        placeholder="Search 200+ countries..."
                        value={countrySearch}
                        onChange={(e) => setCountrySearch(e.target.value)}
                        autoFocus
                        className="w-full bg-[#0a0a0a] border border-[#262626] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div className="overflow-y-auto space-y-0.5 max-h-40 pr-1 scrollbar-thin">
                      {filteredCountries.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => {
                            setTargetCountry(c.name === "Worldwide / All Countries" ? c.name : `${c.flag} ${c.name}`);
                            setCountryDropdownOpen(false);
                            setCountrySearch("");
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[#202020] text-zinc-300 transition cursor-pointer"
                        >
                          <span>{c.flag}</span>
                          <span className="truncate">{c.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Reward per 10s View */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">Reward per View</label>
                <select
                  value={defaultReward}
                  onChange={(e) => setDefaultReward(Number(e.target.value))}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                >
                  <option value={10}>10 Coins</option>
                  <option value={25}>25 Coins</option>
                  <option value={50}>50 Coins (Standard)</option>
                  <option value={100}>100 Coins (Boosted)</option>
                  <option value={200}>200 Coins (VIP)</option>
                </select>
              </div>

              {/* Total Budget per Task */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300">Budget / Task</label>
                <select
                  value={defaultBudget}
                  onChange={(e) => setDefaultBudget(Number(e.target.value))}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                >
                  <option value={500}>500 Coins (10 Views)</option>
                  <option value={1000}>1,000 Coins (20 Views)</option>
                  <option value={5000}>5,000 Coins (100 Views)</option>
                  <option value={10000}>10,000 Coins (200 Views)</option>
                </select>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                onClick={generatePreview}
                disabled={detectedUrls.length === 0 || submitting}
                variant="outline"
                className="w-full sm:w-auto border-[#333333] hover:bg-[#202020] text-zinc-300 text-xs font-bold h-11 px-5 rounded-xl cursor-pointer"
              >
                <Pencil size={14} className="mr-1.5" />
                Preview & Bulk Edit ({detectedUrls.length})
              </Button>

              <Button
                type="button"
                onClick={() => handlePublishAll()}
                disabled={detectedUrls.length === 0 || submitting}
                className="w-full sm:w-auto bg-gradient-to-r from-violet-600 via-fuchsia-600 to-emerald-500 hover:from-violet-500 hover:to-emerald-400 text-white font-black text-xs h-11 px-6 rounded-xl shadow-lg shadow-violet-500/25 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Publishing {detectedUrls.length} Tasks with IA...</span>
                  </>
                ) : (
                  <>
                    <Zap size={16} className="text-amber-300" />
                    <span>🚀 1-Click IA Auto-Post All ({detectedUrls.length} Links)</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* PREVIEW & BULK EDIT MODE */}
        {mode === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#262626] pb-2 text-xs">
              <span className="font-extrabold text-white flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#00ff88]" />
                Generated Preview ({previewTasks.length} Campaigns)
              </span>
              <button
                type="button"
                onClick={() => setMode("input")}
                className="text-zinc-400 hover:text-white underline cursor-pointer"
              >
                ← Back to links input
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1 scrollbar-thin">
              {previewTasks.map((t, idx) => (
                <div
                  key={t.id}
                  className="bg-[#0e0e0e] border border-[#262626] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-zinc-500 font-bold">#{idx + 1}</span>
                    <span className="bg-[#00ff88]/15 text-[#00ff88] px-2 py-0.5 rounded-md font-bold text-[10px]">
                      {t.category}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-400 font-bold uppercase">Campaign Title</label>
                    <input
                      type="text"
                      value={t.title}
                      onChange={(e) => {
                        const updated = [...previewTasks];
                        updated[idx].title = e.target.value;
                        setPreviewTasks(updated);
                      }}
                      className="w-full bg-[#181818] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-violet-500 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Target URL</label>
                      <input
                        type="url"
                        value={t.url}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].url = e.target.value;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-[#181818] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-violet-500 outline-none truncate"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 font-bold uppercase block mb-1">Category</label>
                      <select
                        value={t.category}
                        onChange={(e) => {
                          const updated = [...previewTasks];
                          updated[idx].category = e.target.value;
                          setPreviewTasks(updated);
                        }}
                        className="w-full bg-[#181818] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-violet-500 outline-none"
                      >
                        {DISCOVER_CATEGORIES.filter((c) => c !== "All").map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                onClick={() => setMode("input")}
                variant="outline"
                className="border-[#333333] text-zinc-300 text-xs h-10 px-4 rounded-xl cursor-pointer"
              >
                Back
              </Button>
              <Button
                type="button"
                onClick={() => handlePublishAll(previewTasks)}
                disabled={submitting}
                className="bg-[#00ff88] text-black hover:bg-[#00dd77] font-black text-xs h-10 px-6 rounded-xl shadow-lg shadow-[#00ff88]/20 cursor-pointer"
              >
                {submitting ? "Publishing All..." : `Publish All ${previewTasks.length} Campaigns Now`}
              </Button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div className="bg-violet-950/40 border border-violet-500/30 p-3 rounded-xl text-center text-xs text-violet-200 font-bold flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
