import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  Globe2,
  HelpCircle,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Users,
  WalletCards,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { categories } from "@/lib/marketplace";

const CAMPAIGN_PACKAGES = [
  {
    name: "Starter Boost",
    priceUsd: "5.00",
    priceGbp: "3.95",
    workers: "100 verified actions",
    rate: "$0.05 / task",
    features: [
      "Instagram, TikTok, or X engagement",
      "Verified screenshot + AI review",
      "Target USA, UK, or Worldwide",
    ],
  },
  {
    name: "Creator & App Growth",
    priceUsd: "25.00",
    priceGbp: "19.75",
    workers: "500+ verified actions",
    rate: "$0.05 / task",
    featured: true,
    features: [
      "YouTube watch time, app installs & reviews",
      "AI Multi-Task & Job Post Studio",
      "Live campaign analytics & worker approval control",
    ],
  },
  {
    name: "Scale & Traffic Exchange",
    priceUsd: "100.00",
    priceGbp: "79.00",
    workers: "2,000+ actions + Discover views",
    rate: "From $0.01 / visit",
    features: [
      "High-volume website traffic & custom sign-ups",
      "Multi-proof requirements (screenshot + username)",
      "Fund via USD, GBP, or USDT Crypto",
    ],
  },
];

const ADVERTISER_FAQS = [
  {
    q: "How quickly do micro-workers complete posted tasks on PayGigs?",
    a: "Most social media, YouTube, website visit, and app testing micro-jobs start receiving verified submissions within minutes of approval across USA, UK, and global time zones.",
  },
  {
    q: "What currencies can I use to hire workers on PayGigs?",
    a: "You can fund your PayGigs advertising wallet in USD ($), GBP (£), EUR, NGN, or USDT / Crypto via NOWPayments and Paystack.",
  },
  {
    q: "How does PayGigs verify that micro-workers actually completed my task?",
    a: "PayGigs uses automated screenshot proof inspection, duplicate-image hash checks, social account bio verification, and optional manual advertiser review so you only pay for real completed actions.",
  },
  {
    q: "Can I launch multiple micro-jobs at once?",
    a: "Yes. Our AI Multi-Task & Job Post builder inside the Advertiser dashboard generates and schedules multiple campaigns simultaneously in seconds.",
  },
];

export default function Advertise() {
  const [, setLocation] = useLocation();
  const [workersNeeded, setWorkersNeeded] = useState(100);
  const [payPerTask, setPayPerTask] = useState(0.05);

  const estimatedTotalUsd = useMemo(
    () => (workersNeeded * payPerTask).toFixed(2),
    [workersNeeded, payPerTask]
  );
  const estimatedTotalGbp = useMemo(
    () => (workersNeeded * payPerTask * 0.79).toFixed(2),
    [workersNeeded, payPerTask]
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      <header className="sticky top-0 z-30 border-b border-[#1a1a1a] bg-background/95 backdrop-blur-md">
        <nav className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <img src="/favicon.svg?v=paygigs2" alt="PayGigs" className="h-9 w-9 rounded-xl" />
            <span className="text-base font-black tracking-tight sm:text-lg text-foreground">
              Pay<span className="text-primary">Gigs</span>
            </span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="hidden sm:inline-flex text-xs font-bold text-foreground hover:text-primary px-3 py-2"
            >
              Earn Daily
            </Link>
            <Link
              href="/discover"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-foreground hover:text-primary px-3 py-2"
            >
              <Compass size={14} className="text-primary" /> Discover
            </Link>
            <Button
              variant="ghost"
              className="text-foreground hover:text-primary hover:bg-muted px-3 text-sm font-semibold"
              onClick={() => setLocation("/login")}
            >
              Sign in
            </Button>
            <Button
              data-prevent-ad="true"
              onClick={() => setLocation("/post-task")}
              className="bg-primary hover:bg-sky-600 text-primary-foreground font-black rounded-xl px-4 sm:px-5 text-sm shadow-lg shadow-primary/20"
            >
              Post a Task
            </Button>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="relative border-b border-[#1a1a1a] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="pointer-events-none absolute -left-32 -top-20 h-96 w-96 rounded-full bg-primary/10 blur-[130px]" />
          <div className="relative mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-bold text-primary">
                <Globe2 size={14} /> Hire Micro-Workers Globally · USA, UK &amp; Worldwide
              </div>
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black leading-[1.08] tracking-tight text-foreground">
                Hire Workers for <span className="text-primary">Micro-Jobs &amp; Tasks</span> in Seconds
              </h1>
              <p className="max-w-2xl text-base sm:text-lg text-[#a1a1aa] leading-relaxed">
                Promote your YouTube videos, TikTok and Instagram profiles, mobile apps, website traffic, and custom sign-up funnels. Pay real verified micro-workers from the USA, UK, and worldwide in <strong className="text-foreground">USD ($)</strong>, <strong className="text-foreground">GBP (£)</strong>, or <strong className="text-foreground">USDT Crypto</strong> starting from $0.05 per task.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  data-prevent-ad="true"
                  onClick={() => setLocation("/post-task")}
                  className="h-12 bg-primary hover:bg-sky-600 text-primary-foreground font-black px-7 rounded-xl text-sm sm:text-base shadow-lg shadow-primary/20 inline-flex items-center gap-2"
                >
                  <Megaphone size={18} /> Launch a Micro-Job Campaign
                </Button>
                <Button
                  data-prevent-ad="true"
                  variant="outline"
                  onClick={() => setLocation("/register?mode=advertiser")}
                  className="h-12 border-border bg-card hover:bg-muted hover:border-primary/40 text-foreground font-bold px-6 rounded-xl text-sm sm:text-base"
                >
                  Create Free Advertiser Account
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-4 max-w-xl">
                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Cost per Task</p>
                  <p className="text-lg font-black text-primary">From $0.05</p>
                </div>
                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Currencies</p>
                  <p className="text-lg font-black text-foreground">USD · GBP · USDT</p>
                </div>
                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">Proof Checks</p>
                  <p className="text-lg font-black text-foreground">AI + Screenshot</p>
                </div>
              </div>
            </div>

            {/* Interactive Campaign Estimator */}
            <div className="rounded-3xl border border-primary/30 bg-card p-6 sm:p-7 shadow-2xl space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">
                    Instant Campaign Estimator
                  </p>
                  <h2 className="text-xl font-black text-foreground mt-1">
                    Calculate Your Micro-Job Budget
                  </h2>
                </div>
                <BarChart3 size={22} className="text-primary" />
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span className="text-foreground">Verified Workers Needed</span>
                    <span className="text-primary font-black">{workersNeeded.toLocaleString()} workers</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={2000}
                    step={10}
                    value={workersNeeded}
                    onChange={(e) => setWorkersNeeded(Number(e.target.value))}
                    className="w-full accent-[#0ea5e9] cursor-pointer"
                    aria-label="Workers needed"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span className="text-foreground">Pay Per Completed Task</span>
                    <span className="text-primary font-black">${payPerTask.toFixed(2)} USD</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[0.02, 0.05, 0.1, 0.25].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPayPerTask(rate)}
                        className={`rounded-xl py-2 text-xs font-bold border transition ${
                          payPerTask === rate
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-muted text-foreground hover:border-zinc-500"
                        }`}
                      >
                        ${rate.toFixed(2)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-[#171717] p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Estimated Total Budget</p>
                    <p className="text-2xl font-black text-foreground">${estimatedTotalUsd} USD</p>
                    <p className="text-xs text-muted-foreground">
                      ≈ £{estimatedTotalGbp} GBP · {estimatedTotalUsd} USDT
                    </p>
                  </div>
                  <Button
                    data-prevent-ad="true"
                    onClick={() => setLocation("/post-task")}
                    className="bg-primary hover:bg-sky-600 text-primary-foreground font-black rounded-xl px-4 h-10 text-xs"
                  >
                    Post Now <ArrowRight size={14} className="ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Micro-Job Categories */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Available Task Formats
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-black text-foreground">
              What Micro-Jobs Can You Post on PayGigs?
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {categories.map((cat) => (
              <div
                key={cat.label}
                className="rounded-2xl border border-border bg-card p-5 hover:border-primary/40 transition-colors"
              >
                <span className="text-2xl">{cat.icon}</span>
                <h3 className="mt-3 text-base font-bold text-foreground">{cat.label}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Example: {cat.type} with verified proof submission.
                </p>
              </div>
            ))}
            <div className="rounded-2xl border border-primary/30 bg-primary/10 p-5">
              <Sparkles size={22} className="text-primary" />
              <h3 className="mt-3 text-base font-bold text-foreground">AI Multi-Task Studio</h3>
              <p className="mt-1 text-xs text-foreground">
                Generate &amp; publish multiple micro-jobs at once from a single campaign prompt.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing Tiers */}
        <section className="border-y border-[#1a1a1a] bg-card px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                Transparent Global Pricing
              </p>
              <h2 className="mt-2 text-2xl sm:text-4xl font-black text-foreground">
                Pay Only for Verified Completed Tasks
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {CAMPAIGN_PACKAGES.map((pkg) => (
                <div
                  key={pkg.name}
                  className={`rounded-3xl border p-6 flex flex-col justify-between ${
                    pkg.featured
                      ? "border-primary bg-[#131b17] shadow-xl shadow-primary/10"
                      : "border-border bg-card"
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">
                      {pkg.name}
                    </p>
                    <p className="mt-3 text-3xl font-black text-foreground">
                      ${pkg.priceUsd} <span className="text-xs font-normal text-muted-foreground">USD / £{pkg.priceGbp} GBP</span>
                    </p>
                    <p className="mt-1 text-xs font-semibold text-foreground">
                      {pkg.workers} · {pkg.rate}
                    </p>
                    <ul className="mt-5 space-y-2.5">
                      {pkg.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs text-foreground">
                          <CheckCircle2 size={14} className="text-primary shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Button
                    data-prevent-ad="true"
                    onClick={() => setLocation("/post-task")}
                    className="mt-6 w-full bg-primary hover:bg-sky-600 text-primary-foreground font-black rounded-xl"
                  >
                    Start {pkg.name}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Why Advertisers Choose PayGigs */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-5 md:grid-cols-4">
            {[
              {
                icon: ShieldCheck,
                title: "Screenshot Proof & Anti-Fraud",
                copy: "IPQS fraud screening, screenshot hash deduplication, and AI review prevent bot submissions.",
              },
              {
                icon: Users,
                title: "USA, UK & Global Workers",
                copy: "Reach real active earners across North America, Europe, Africa, and Asia.",
              },
              {
                icon: WalletCards,
                title: "USD, GBP & USDT Deposits",
                copy: "Fund seamlessly with Crypto (NOWPayments) or cards & bank transfer (Paystack).",
              },
              {
                icon: Zap,
                title: "Discover Traffic Exchange",
                copy: "Drive 10-second verified visits to websites and referral URLs starting from $0.01.",
              },
            ].map(({ icon: Icon, title, copy }) => (
              <div key={title} className="rounded-2xl border border-border bg-card p-5">
                <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center mb-3">
                  <Icon size={18} />
                </div>
                <h3 className="text-sm font-black text-foreground">{title}</h3>
                <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{copy}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Advertiser FAQ */}
        <section className="border-t border-[#1a1a1a] bg-background px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary flex items-center gap-1.5">
              <HelpCircle size={14} /> Advertiser FAQ
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-black text-foreground mb-8">
              Hiring Workers &amp; Running Campaigns on PayGigs
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {ADVERTISER_FAQS.map((item) => (
                <article key={item.q} className="rounded-2xl border border-border bg-card p-5">
                  <h3 className="text-sm sm:text-base font-bold text-foreground">{item.q}</h3>
                  <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">{item.a}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1a1a1a] bg-background px-5 py-8 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 PayGigs (paygigs.online). Global Micro-Job Marketplace.</span>
          <div className="flex flex-wrap gap-5">
            <Link href="/" className="hover:text-foreground">Home</Link>
            <Link href="/about" className="hover:text-foreground">About</Link>
            <Link href="/support" className="hover:text-foreground">Support</Link>
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
