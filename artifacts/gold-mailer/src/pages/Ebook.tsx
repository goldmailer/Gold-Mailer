import { Link } from "wouter";
import { BookOpen, ArrowLeft } from "lucide-react";
import TrustpilotCarousel from "@/components/TrustpilotCarousel";
import ReviewCollector from "@/components/ReviewCollector";

export default function Ebook() {
  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline">
          <ArrowLeft size={16} /> Back to Home
        </Link>

        <div className="rounded-3xl border border-border bg-card p-6 sm:p-10 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
            <BookOpen size={14} /> Official PayGigs Guide &amp; Ebook
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-foreground">
            Mastering Daily Online Earnings on PayGigs
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Learn step-by-step how to maximize your daily income on PayGigs (paygigs.online) through verified micro-tasks, high-paying surveys, Discover traffic exchange rewards, and instant payouts. Join 2,000+ learners already building consistent online income.
          </p>

          {/* Trustpilot Carousel & Review Collector under ebook description */}
          <div className="pt-4 border-t border-border space-y-4">
            <TrustpilotCarousel />
            <ReviewCollector />
          </div>
        </div>
      </div>
    </div>
  );
}
