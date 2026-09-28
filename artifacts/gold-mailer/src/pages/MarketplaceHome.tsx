import { Link, useLocation } from "wouter";
import { ArrowRight, ChevronRight, PlayCircle, ShieldCheck, Sparkles, Users, WalletCards, Zap, Compass, Coins, Clock, Crown, ExternalLink, MessageCircle } from "lucide-react";
import { SupportChat } from "@/components/SupportChat";
import { Button } from "@/components/ui/button";
import { AdUnit } from "@/components/AdUnit";
import { PopunderAd } from "@/components/PopunderAd";
import { EarthGlobe } from "@/components/EarthGlobe";
import { categories } from "@/lib/marketplace";

const TRUST_BADGES = [
  {
    title: "Instant Payouts",
    subtitle: "Crypto & Bank in 24hrs",
    icon: Zap,
  },
  {
    title: "100% Free to Join",
    subtitle: "No fees",
    icon: ShieldCheck,
  },
  {
    title: "500+ Daily Tasks",
    subtitle: "Surveys & offers",
    icon: Sparkles,
  },
];

export default function MarketplaceHome() {
  const [, setLocation] = useLocation();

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
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("open-support-chat"))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#00ff88]/40 bg-[#00ff88]/10 text-xs font-bold text-[#00ff88] hover:bg-[#00ff88]/20 transition cursor-pointer"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff88]"></span>
              </span>
              <MessageCircle size={14} />
              <span className="hidden sm:inline">Live Support</span>
            </button>
            <Link
              href="/discover"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#00ff88]/30 bg-[#00ff88]/10 text-xs font-bold text-[#00ff88] hover:bg-[#00ff88]/20 transition"
            >
              <Compass size={14} /> Discover <span className="bg-[#00ff88] text-black text-[9px] font-black px-1.5 py-0.2 rounded-full">3D Free</span>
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

          <div className="relative mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
            <div>
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00ff88]/30 bg-[#00ff88]/10 px-3 py-1.5 text-xs font-bold text-[#00ff88]">
                  <Sparkles size={14} /> The task marketplace that pays
                </div>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent("open-support-chat"))}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-1.5 text-xs font-extrabold text-[#00ff88] transition cursor-pointer shadow-sm shadow-[#00ff88]/20 hover:scale-105 active:scale-95"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff88] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff88]"></span>
                  </span>
                  <MessageCircle size={14} />
                  <span>24/7 Live Support Chat</span>
                </button>
              </div>
              <h1 className="max-w-3xl text-[2.65rem] font-black leading-[1.05] tracking-[-0.03em] sm:text-6xl lg:text-7xl text-white">
                Turn Your Spare Time Into <span className="text-[#00ff88]">Daily Income</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-[#888888] sm:text-xl">
                Join thousands earning daily on TaskNest.
              </p>

              {/* Hero Action Buttons: [Start Earning Free] [Watch How It Works] */}
              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Button
                  onClick={() => setLocation("/register")}
                  className="h-12 bg-[#00ff88] hover:bg-[#00dd77] font-black text-black px-7 rounded-xl shadow-lg shadow-[#00ff88]/20 text-sm sm:text-base transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  Start Earning Free
                </Button>
                <Button
                  variant="outline"
                  onClick={scrollToHowItWorks}
                  className="h-12 border-[#262626] bg-[#141414] hover:bg-[#1a1a1a] hover:border-[#00ff88]/40 text-white font-bold px-6 rounded-xl text-sm sm:text-base inline-flex items-center gap-2"
                >
                  <PlayCircle size={18} className="text-[#00ff88]" />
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
                    <Crown size={13} className="text-amber-400" /> NEW: Discover Traffic Exchange &bull; 3 Days Free
                  </div>

                  <h2 className="text-2xl sm:text-4xl font-black text-white leading-tight">
                    Promote Your Links &amp; Earn Coins with <span className="text-[#00ff88]">Discover</span>
                  </h2>

                  <p className="text-sm sm:text-base text-[#aaaaaa] leading-relaxed max-w-xl">
                    Promote your referral links, websites, YouTube channels, and social posts to active members. Earn coins simply by viewing other people's posts with our verified 10-second timer, then spend those coins to get real traffic to your own links.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href="/discover"
                      className="inline-flex items-center gap-2 bg-[#00ff88] hover:bg-[#00dd77] text-black font-black text-sm px-6 py-3 rounded-xl shadow-lg shadow-[#00ff88]/25 transition hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <Compass size={17} /> Try Discover Free (3 Days)
                    </Link>
                    <span className="text-xs text-[#888888]">
                      Just $1 for lifetime access after trial &bull; Zero cash needed to promote
                    </span>
                  </div>
                </div>

                {/* 4 Feature Highlight Cards */}
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a]/80 p-4 space-y-1.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center font-bold">
                      <Sparkles size={16} />
                    </div>
                    <h4 className="text-xs font-bold text-white">3 Days Free Trial</h4>
                    <p className="text-[11px] text-[#888888] leading-snug">
                      Every new member gets 3 full days of free access to post links and earn coins.
                    </p>
                  </div>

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

                  <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a]/80 p-4 space-y-1.5">
                    <div className="w-8 h-8 rounded-lg bg-purple-500/15 text-purple-400 flex items-center justify-center font-bold">
                      <Crown size={16} />
                    </div>
                    <h4 className="text-xs font-bold text-white">Only $1 After Trial</h4>
                    <p className="text-[11px] text-[#888888] leading-snug">
                      Lifetime access for just $1.00. No recurring fees or hidden subscriptions.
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

        {/* Platform Highlights Section */}
        <section className="bg-[#0f0f0f] border-y border-[#1a1a1a] px-5 py-16 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#00ff88]">
                  Platform Highlights
                </p>
                <h2 className="mt-2 text-3xl font-black text-white">Transparent & Direct Earnings</h2>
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
                  Every submission is backed by uploaded screenshot proof or automated S2S survey callbacks, ensuring fair payouts for workers.
                </p>
              </div>
              <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a] p-6 hover:border-[#00ff88]/40 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] font-black mb-4">
                  02
                </div>
                <h3 className="text-lg font-bold text-white">500+ Daily Tasks & Surveys</h3>
                <p className="mt-2 text-sm text-[#888888] leading-relaxed">
                  From CPX Research surveys and BitLabs offers to social media micro-tasks, earn on tasks you already do daily.
                </p>
              </div>
              <div className="rounded-2xl border border-[#262626] bg-[#1a1a1a] p-6 hover:border-[#00ff88]/40 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#00ff88]/15 border border-[#00ff88]/30 flex items-center justify-center text-[#00ff88] font-black mb-4">
                  03
                </div>
                <h3 className="text-lg font-bold text-white">Instant Payouts in 24hrs</h3>
                <p className="mt-2 text-sm text-[#888888] leading-relaxed">
                  Approved earnings are immediately credited to your balance with fast Crypto and Bank payouts within 24 hours.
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

        {/* Bottom Ad & Trust Badges Recap */}
        <section className="px-5 pb-20 lg:px-8 bg-[#0a0a0a]">
          <div className="mx-auto max-w-7xl">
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
          <span>© 2026 TaskNest Inc. All rights reserved.</span>
          <div className="flex flex-wrap gap-5">
            <Link href="/about" className="hover:text-white transition-colors">
              About us
            </Link>
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms
            </Link>
            <span className="text-zinc-500">Simple tasks. Clear proof. Real payouts.</span>
          </div>
        </div>
      </footer>
      <SupportChat />
    </div>
  );
}
