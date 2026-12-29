import React, { useEffect, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageSquare,
  Star,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { useAuth } from "@/contexts/AuthContext";
import { COMMON_CURRENCIES, formatCurrency, pgFetch, safeExternalUrl } from "@/lib/paygigs-api";

export default function FreelancerProfile() {
  const [, params] = useRoute("/freelancers/:id");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const idOrSlug = params?.id || "";

  const [freelancer, setFreelancer] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [hireOpen, setHireOpen] = useState(false);
  const [hireTitle, setHireTitle] = useState("");
  const [hireDesc, setHireDesc] = useState("");
  const [hireBudget, setHireBudget] = useState("");
  const [hireCurrency, setHireCurrency] = useState("USD");
  const [hireDeadline, setHireDeadline] = useState("");
  const [hireError, setHireError] = useState("");
  const [hireSuccess, setHireSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!idOrSlug) return;
    setLoading(true);
    pgFetch(`/api/freelancers/${encodeURIComponent(idOrSlug)}`)
      .then((data) => {
        setFreelancer(data.freelancer);
        setReviews(data.reviews || []);
        setIsFollowing(Boolean(data.freelancer?.isFollowing));
        setFollowersCount(Number(data.freelancer?.followersCount || 0));
        setHireCurrency(data.freelancer?.currency || "USD");
      })
      .catch(() => setFreelancer(null))
      .finally(() => setLoading(false));
  }, [idOrSlug]);

  const toggleFollow = async () => {
    if (!user) {
      setLocation("/login");
      return;
    }
    if (!freelancer) return;
    try {
      const endpoint = isFollowing ? "/api/user/unfollow" : "/api/user/follow";
      await pgFetch(endpoint, {
        method: "POST",
        body: JSON.stringify({ targetUserId: freelancer.userId }),
      });
      setIsFollowing(!isFollowing);
      setFollowersCount((c) => Math.max(0, c + (isFollowing ? -1 : 1)));
    } catch {}
  };

  const submitHireOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setLocation("/login");
      return;
    }
    setHireError("");
    setSubmitting(true);
    try {
      await pgFetch("/api/contracts", {
        method: "POST",
        body: JSON.stringify({
          freelancerUserId: freelancer.userId,
          title: hireTitle.trim(),
          description: hireDesc.trim(),
          budget: Number(hireBudget),
          currency: hireCurrency,
          deadline: hireDeadline || undefined,
        }),
      });
      setHireSuccess("Hire request sent! You can message and track this contract in Messages.");
      setHireTitle("");
      setHireDesc("");
      setHireBudget("");
      setHireDeadline("");
    } catch (err: any) {
      setHireError(err.message || "Could not send hire request.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-5xl px-4 py-10">
          <div className="pg-card h-64 animate-pulse bg-muted/60" />
        </div>
      </PublicShell>
    );
  }

  if (!freelancer) {
    return (
      <PublicShell>
        <div className="mx-auto max-w-3xl px-4 py-16 text-center">
          <div className="pg-card p-8">
            <h1 className="text-lg font-bold">Freelancer profile not found</h1>
            <p className="mt-1 text-xs text-muted-foreground">This profile may have been removed or is inactive.</p>
            <Link href="/freelancers" className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground">
              Browse Freelancers
            </Link>
          </div>
        </div>
      </PublicShell>
    );
  }

  const isOwn = user?.id === freelancer.userId;

  return (
    <PublicShell>
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        {/* Profile Header */}
        <div className="pg-card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row gap-4 sm:items-start justify-between">
            <div className="flex items-start gap-4">
              {freelancer.photoUrl ? (
                <img src={freelancer.photoUrl} alt={freelancer.name} className="h-16 w-16 rounded-full object-cover border border-border shrink-0" />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-secondary text-xl font-extrabold text-primary">
                  {(freelancer.name || "F").charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="text-xl font-extrabold text-foreground">{freelancer.name}</h1>
                <p className="text-sm font-semibold text-primary">{freelancer.title}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                    <span className="font-bold text-foreground tabular-nums">
                      {freelancer.rating > 0 ? freelancer.rating.toFixed(1) : "New"}
                    </span>
                    ({freelancer.reviewCount} reviews)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5" /> {freelancer.completedJobs} completed jobs
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {freelancer.country}
                  </span>
                  <Link href={`/profile/${freelancer.userId}/followers`} className="hover:text-primary">
                    <strong className="text-foreground tabular-nums">{followersCount}</strong> followers
                  </Link>
                  <Link href={`/profile/${freelancer.userId}/following`} className="hover:text-primary">
                    <strong className="text-foreground tabular-nums">{freelancer.followingCount}</strong> following
                  </Link>
                </div>
              </div>
            </div>

            <div className="sm:text-right shrink-0 space-y-2">
              <div className="text-lg font-extrabold text-foreground tabular-nums">
                {formatCurrency(freelancer.hourlyRate || freelancer.startingPrice, freelancer.currency)}
                {freelancer.hourlyRate > 0 ? <span className="text-xs font-medium text-muted-foreground"> /hr</span> : ""}
              </div>
              <div className="text-[11px] font-semibold text-muted-foreground capitalize">
                {String(freelancer.availability).replace(/_/g, " ")}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 pt-4 border-t border-border">
            {isOwn ? (
              <a
                href="/freelancer/dashboard"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
              >
                Open Freelancer Dashboard
              </a>
            ) : (
              <>
                {(!user || user.accountType === "hirer" || user.isAdmin) ? (
                  <>
                    <button
                      type="button"
                      onClick={() => (user ? setHireOpen(true) : setLocation("/login"))}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                    >
                      <Briefcase className="h-3.5 w-3.5" /> Hire
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        user ? setLocation(`/messages?user=${freelancer.userId}`) : setLocation("/login")
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-4 py-2 text-xs font-bold text-foreground hover:bg-muted"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-primary" /> Message
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] font-medium text-muted-foreground rounded-lg border border-border bg-muted/40 px-3 py-1.5">
                    Only Freelancer Hiring accounts can hire or message freelancers
                  </span>
                )}
                <button
                  type="button"
                  onClick={toggleFollow}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-bold ${
                    isFollowing
                      ? "border-primary bg-secondary text-primary"
                      : "border-border bg-card text-foreground hover:bg-muted"
                  }`}
                >
                  {isFollowing ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                  {isFollowing ? "Following" : "Follow"}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Overview & Skills */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <section className="pg-card p-5">
              <h2 className="text-sm font-bold text-foreground mb-2">About</h2>
              <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                {freelancer.bio || "No overview added yet."}
              </p>
            </section>

            {/* Portfolio */}
            <section className="pg-card p-5">
              <h2 className="text-sm font-bold text-foreground mb-3">Portfolio</h2>
              {Array.isArray(freelancer.portfolio) && freelancer.portfolio.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {freelancer.portfolio.map((item: any, idx: number) => {
                    const safeLink = safeExternalUrl(item.link);
                    return (
                      <div key={idx} className="rounded-xl border border-border p-3 space-y-2">
                        {item.imageUrl && (
                          <img src={item.imageUrl} alt={item.title} className="h-32 w-full rounded-lg object-cover border border-border" />
                        )}
                        <div className="text-sm font-bold text-foreground">{item.title}</div>
                        {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
                        {safeLink && (
                          <a href={safeLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                            View project <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No portfolio items added yet.</p>
              )}
            </section>

            {/* Reviews */}
            <section className="pg-card p-5">
              <h2 className="text-sm font-bold text-foreground mb-3">Reviews ({reviews.length})</h2>
              {reviews.length === 0 ? (
                <p className="text-xs text-muted-foreground">No reviews yet.</p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rv) => (
                    <div key={rv.id} className="rounded-xl border border-border p-3">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold text-foreground">{rv.reviewer?.name}</div>
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                          <Star className="h-3.5 w-3.5 fill-amber-400" /> {rv.rating}/5
                        </div>
                      </div>
                      {rv.comment && <p className="mt-1.5 text-xs text-muted-foreground">{rv.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="space-y-4">
            <div className="pg-card p-4 space-y-3">
              <h2 className="text-sm font-bold text-foreground">Skills</h2>
              {Array.isArray(freelancer.skills) && freelancer.skills.length > 0 ? (
                <p className="text-xs text-muted-foreground leading-relaxed">{freelancer.skills.join(" · ")}</p>
              ) : (
                <p className="text-xs text-muted-foreground">No skills listed.</p>
              )}
            </div>

            {freelancer.languages?.length > 0 && (
              <div className="pg-card p-4 space-y-2">
                <h2 className="text-sm font-bold text-foreground">Languages</h2>
                <p className="text-xs text-muted-foreground">{freelancer.languages.join(", ")}</p>
              </div>
            )}

            {freelancer.experience && (
              <div className="pg-card p-4 space-y-2">
                <h2 className="text-sm font-bold text-foreground">Experience</h2>
                <p className="text-xs text-muted-foreground whitespace-pre-line">{freelancer.experience}</p>
              </div>
            )}

            {freelancer.education && (
              <div className="pg-card p-4 space-y-2">
                <h2 className="text-sm font-bold text-foreground">Education</h2>
                <p className="text-xs text-muted-foreground whitespace-pre-line">{freelancer.education}</p>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Hire Offer Modal */}
      {hireOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="pg-card w-full max-w-md p-5 bg-card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold">Hire {freelancer.name}</h2>
              <button type="button" onClick={() => setHireOpen(false)} className="rounded-lg p-1 hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            </div>

            {hireSuccess ? (
              <div className="space-y-3 text-center py-4">
                <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
                <p className="text-xs text-foreground">{hireSuccess}</p>
                <div className="flex justify-center gap-2">
                  <Link href="/messages" className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground">
                    Open Messages
                  </Link>
                  <button type="button" onClick={() => { setHireOpen(false); setHireSuccess(""); }} className="rounded-lg border border-border px-4 py-2 text-xs font-semibold">
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitHireOffer} className="space-y-3">
                {hireError && <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-2 text-xs text-destructive">{hireError}</div>}
                <div>
                  <label className="block text-xs font-semibold mb-1">Job title</label>
                  <input required value={hireTitle} onChange={(e) => setHireTitle(e.target.value)} placeholder="e.g. Build my landing page" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Description</label>
                  <textarea required rows={3} value={hireDesc} onChange={(e) => setHireDesc(e.target.value)} placeholder="Describe the deliverables and requirements..." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Budget</label>
                    <input type="number" step="0.01" min="1" required value={hireBudget} onChange={(e) => setHireBudget(e.target.value)} placeholder="100" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Currency</label>
                    <select value={hireCurrency} onChange={(e) => setHireCurrency(e.target.value)} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary">
                      {COMMON_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Deadline (optional)</label>
                  <input type="date" value={hireDeadline} onChange={(e) => setHireDeadline(e.target.value)} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                </div>
                <button type="submit" disabled={submitting} className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  {submitting ? "Sending offer..." : "Send Hire Offer"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </PublicShell>
  );
}
