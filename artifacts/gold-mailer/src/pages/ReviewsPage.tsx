import React, { useEffect, useState, useCallback } from "react";
import { Star, CheckCircle2, Clock, MessageSquareQuote } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { pgFetch } from "@/lib/paygigs-api";
import { useToast } from "@/hooks/use-toast";

interface PendingReview {
  contextType: "task" | "job" | "contract";
  contextId: number;
  title: string;
  revieweeId: number;
  revieweeName: string;
  revieweeAvatar: string | null;
}

interface ReceivedReview {
  id: number;
  rating: number;
  comment: string;
  contextType: string;
  contextId: number;
  createdAt: string;
  reviewer: {
    id: number;
    name: string;
    username: string | null;
    avatarUrl: string | null;
  };
}

function StarPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
          className="p-0.5 transition-transform hover:scale-110"
        >
          <Star
            className={`h-5 w-5 ${
              n <= value
                ? "fill-amber-400 text-amber-400"
                : "text-muted-foreground/40"
            }`}
          />
        </button>
      ))}
    </div>
  );
}

export default function ReviewsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<PendingReview[]>([]);
  const [received, setReceived] = useState<ReceivedReview[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [draftRatings, setDraftRatings] = useState<Record<string, number>>({});
  const [draftComments, setDraftComments] = useState<Record<string, string>>({});
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [pRes, rRes] = await Promise.all([
        pgFetch<{ pending: PendingReview[] }>("/api/reviews/pending"),
        pgFetch<{
          averageRating: number;
          totalReviews: number;
          reviews: ReceivedReview[];
        }>(`/api/reviews/user/${user.id}`),
      ]);
      setPending(pRes.pending || []);
      setReceived(rRes.reviews || []);
      setAverageRating(Number(rRes.averageRating || 0));
      setTotalReviews(Number(rRes.totalReviews || 0));
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not load reviews",
        description: err?.message || "Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [user?.id, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitReview = async (item: PendingReview) => {
    const key = `${item.contextType}-${item.contextId}`;
    const rating = draftRatings[key] || 0;
    const comment = (draftComments[key] || "").trim();
    if (rating < 1 || rating > 5) {
      toast({
        variant: "destructive",
        title: "Choose a star rating",
        description: "Select between 1 and 5 stars before submitting.",
      });
      return;
    }
    setSubmittingKey(key);
    try {
      await pgFetch("/api/reviews", {
        method: "POST",
        body: JSON.stringify({
          revieweeId: item.revieweeId,
          contextType: item.contextType,
          contextId: item.contextId,
          rating,
          comment,
        }),
      });
      toast({
        title: "Review submitted",
        description: "Thank you for rating your completed PayGigs work.",
      });
      await loadData();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to submit review",
        description: err?.message || "Please try again.",
      });
    } finally {
      setSubmittingKey(null);
    }
  };

  return (
    <DashboardLayout
      title="Ratings & Reviews"
      subtitle="Leave verified feedback after completed tasks, jobs, or contracts — and view reviews you have received."
    >
      <div className="space-y-6">
        {/* Summary strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="pg-card p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Star className="h-4 w-4 text-amber-400" />
              Average Rating
            </div>
            <p className="mt-2 text-2xl font-extrabold text-foreground">
              {totalReviews > 0 ? averageRating.toFixed(1) : "—"}
              <span className="ml-1 text-sm font-medium text-muted-foreground">
                / 5.0
              </span>
            </p>
          </div>
          <div className="pg-card p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              Reviews Received
            </div>
            <p className="mt-2 text-2xl font-extrabold text-foreground">
              {totalReviews}
            </p>
          </div>
          <div className="pg-card p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Clock className="h-4 w-4 text-sky-500" />
              Pending to Rate
            </div>
            <p className="mt-2 text-2xl font-extrabold text-foreground">
              {pending.length}
            </p>
          </div>
        </div>

        {/* Pending Reviews */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-foreground">
            Completed Work Waiting for Your Review
          </h2>
          {loading ? (
            <div className="pg-card p-6 text-sm text-muted-foreground">
              Loading pending reviews...
            </div>
          ) : pending.length === 0 ? (
            <div className="pg-card flex flex-col items-center justify-center p-8 text-center">
              <CheckCircle2 className="h-8 w-8 text-primary/60" />
              <p className="mt-2 text-sm font-semibold text-foreground">
                No pending reviews yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                When you complete a task or freelance contract, you can rate the other party here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {pending.map((item) => {
                const key = `${item.contextType}-${item.contextId}`;
                const rating = draftRatings[key] || 0;
                const comment = draftComments[key] || "";
                const busy = submittingKey === key;

                return (
                  <div key={key} className="pg-card p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {item.revieweeAvatar ? (
                          <img
                            src={item.revieweeAvatar}
                            alt={item.revieweeName}
                            className="h-10 w-10 rounded-full object-cover border border-border shrink-0"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                            {item.revieweeName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">
                            {item.revieweeName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.title}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold capitalize text-primary">
                        {item.contextType}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Your rating
                      </label>
                      <StarPicker
                        value={rating}
                        onChange={(n) =>
                          setDraftRatings((prev) => ({ ...prev, [key]: n }))
                        }
                      />
                    </div>

                    <textarea
                      rows={3}
                      value={comment}
                      onChange={(e) =>
                        setDraftComments((prev) => ({
                          ...prev,
                          [key]: e.target.value,
                        }))
                      }
                      placeholder="Share honest feedback about quality, communication, and speed..."
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />

                    <button
                      type="button"
                      disabled={busy || rating < 1}
                      onClick={() => handleSubmitReview(item)}
                      className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {busy ? "Submitting..." : "Submit Review"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Received Reviews */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-foreground">
            Reviews Received
          </h2>
          {loading ? (
            <div className="pg-card p-6 text-sm text-muted-foreground">
              Loading your reviews...
            </div>
          ) : received.length === 0 ? (
            <div className="pg-card flex flex-col items-center justify-center p-8 text-center">
              <MessageSquareQuote className="h-8 w-8 text-primary/60" />
              <p className="mt-2 text-sm font-semibold text-foreground">
                No reviews received yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Verified ratings from completed tasks, jobs, and contracts will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {received.map((rev) => (
                <div key={rev.id} className="pg-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {rev.reviewer.avatarUrl ? (
                        <img
                          src={rev.reviewer.avatarUrl}
                          alt={rev.reviewer.name}
                          className="h-9 w-9 rounded-full object-cover border border-border shrink-0"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                          {rev.reviewer.name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-foreground">
                          {rev.reviewer.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground capitalize">
                          {rev.contextType} ·{" "}
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`h-3.5 w-3.5 ${
                            n <= rev.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-muted-foreground/30"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  {rev.comment ? (
                    <p className="text-sm text-foreground/90 leading-relaxed">
                      {rev.comment}
                    </p>
                  ) : (
                    <p className="text-xs italic text-muted-foreground">
                      Rated {rev.rating} out of 5 stars.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
