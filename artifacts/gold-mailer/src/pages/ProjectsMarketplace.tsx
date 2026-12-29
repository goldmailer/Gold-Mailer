import React, { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Briefcase,
  Clock,
  EyeOff,
  ExternalLink,
  Heart,
  Lock,
  PlusCircle,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Zap,
} from "lucide-react";
import { FreelanceShell } from "@/components/FreelanceShell";
import { SkillsTagSelector } from "@/components/SkillsTagSelector";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

export default function ProjectsMarketplace() {
  const params = useParams<{ id?: string }>();
  const projectId = params?.id ? Number(params.id) : null;
  if (projectId && Number.isFinite(projectId)) {
    return <ProjectDetailView projectId={projectId} />;
  }
  return <ProjectsListView />;
}

function ProjectsListView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [projects, setProjects] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState<Set<number>>(new Set());

  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState(0);
  const [skillIds, setSkillIds] = useState<number[]>([]);
  const [budgetType, setBudgetType] = useState("");
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [country, setCountry] = useState("");
  const [savingSearch, setSavingSearch] = useState(false);

  const loadProjects = async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (categoryId > 0) sp.set("categoryId", String(categoryId));
      if (skillIds.length > 0) sp.set("skillIds", skillIds.join(","));
      if (budgetType) sp.set("budgetType", budgetType);
      if (minBudget) sp.set("minBudget", minBudget);
      if (maxBudget) sp.set("maxBudget", maxBudget);
      if (country.trim()) sp.set("country", country.trim().toUpperCase());

      const res = await pgFetch(`/api/mp/projects?${sp.toString()}`);
      setProjects(res?.projects || []);
    } catch (err: any) {
      toast({ title: "Could not load projects", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    pgFetch("/api/mp/categories")
      .then((r) => setCategories(r?.categories || []))
      .catch(() => {});
    if (user) {
      pgFetch("/api/mp/favorites")
        .then((r) => {
          const ids = (r?.favorites || [])
            .filter((f: any) => f.target_type === "project")
            .map((f: any) => Number(f.target_id));
          setFavorites(new Set(ids));
        })
        .catch(() => {});
    }
    loadProjects();
  }, [user?.id]);

  const toggleFavorite = async (id: number) => {
    if (!user) {
      toast({ title: "Sign in required", description: "Please sign in to save favorite projects." });
      return;
    }
    try {
      const res = await pgFetch("/api/mp/favorites/toggle", {
        method: "POST",
        body: JSON.stringify({ targetType: "project", targetId: id }),
      });
      setFavorites((prev) => {
        const next = new Set(prev);
        if (res?.favorited) next.add(id);
        else next.delete(id);
        return next;
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleSaveSearch = async () => {
    if (!user) {
      toast({ title: "Sign in required", description: "Sign in to save searches and receive alerts." });
      return;
    }
    setSavingSearch(true);
    try {
      const name = q.trim() || categories.find((c) => c.id === categoryId)?.name || "Custom Project Alert";
      await pgFetch("/api/mp/saved-searches", {
        method: "POST",
        body: JSON.stringify({
          name,
          searchType: "projects",
          query: { q, categoryId, skillIds, budgetType, minBudget, maxBudget, country },
          alertEnabled: true,
        }),
      });
      toast({ title: "Search alert saved", description: "We will notify you when matching projects are posted." });
    } catch (err: any) {
      toast({ title: "Could not save search", description: err.message, variant: "destructive" });
    } finally {
      setSavingSearch(false);
    }
  };

  return (
    <FreelanceShell
      title="Browse Projects"
      subtitle="Find fixed-price and hourly freelance projects matching your skills"
      actions={
        <>
          <Link
            href="/contests"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-bold hover:bg-muted"
          >
            Contests
          </Link>
          {user?.accountType === "hirer" && (
            <Link
              href="/post-project"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Post Project
            </Link>
          )}
        </>
      }
    >
      {/* Filters */}
      <div className="pg-card p-4 mb-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadProjects()}
              placeholder="Search project title or description..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:border-primary"
            >
              <option value={0}>All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={budgetType}
              onChange={(e) => setBudgetType(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:border-primary"
            >
              <option value="">Any Type</option>
              <option value="fixed">Fixed Price</option>
              <option value="hourly">Hourly</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Country (e.g. NG, US)"
              maxLength={4}
              className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm uppercase focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <SkillsTagSelector
          selectedIds={skillIds}
          onChange={(ids) => setSkillIds(ids)}
          maxSkills={10}
          categoryId={categoryId || undefined}
          label="Filter by Skills"
          placeholder="Type skills to filter (e.g. React, WordPress, Video Editing)..."
          compact
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              value={minBudget}
              onChange={(e) => setMinBudget(e.target.value)}
              placeholder="Min $"
              className="w-24 h-9 px-2.5 rounded-lg border border-border bg-background text-xs focus:outline-none focus:border-primary"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <input
              type="number"
              min="0"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              placeholder="Max $"
              className="w-24 h-9 px-2.5 rounded-lg border border-border bg-background text-xs focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveSearch}
              disabled={savingSearch}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-border text-xs font-bold hover:bg-muted"
            >
              <Bell className="h-3.5 w-3.5 text-primary" />
              Save Alert
            </button>
            <button
              type="button"
              onClick={loadProjects}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
            >
              <Search className="h-3.5 w-3.5" />
              Apply Filters
            </button>
          </div>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="pg-card p-5 animate-pulse h-28" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="pg-card p-10 text-center">
          <Briefcase className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
          <h3 className="font-bold text-foreground">No open projects match your filters</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Try clearing some filters or save this search as an alert.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {projects.map((p) => (
            <div
              key={p.id}
              className={`pg-card p-4 transition-colors hover:border-primary/50 ${
                p.isFeatured ? "border-primary/40 bg-primary/[0.03]" : ""
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    {p.isFeatured && (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-primary/15 text-primary">
                        <Sparkles className="h-2.5 w-2.5" /> Featured
                      </span>
                    )}
                    {p.isUrgent && (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-500">
                        <Zap className="h-2.5 w-2.5" /> Urgent
                      </span>
                    )}
                    {p.isSealed && (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-500/15 text-slate-400">
                        <Lock className="h-2.5 w-2.5" /> Sealed
                      </span>
                    )}
                    {p.hasNda && (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-indigo-500/15 text-indigo-400">
                        NDA
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">{p.categoryName}</span>
                  </div>

                  <Link
                    href={`/projects/${p.id}`}
                    className="block text-base font-extrabold text-foreground hover:text-primary transition-colors line-clamp-1"
                  >
                    {p.title}
                  </Link>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                    {p.description}
                  </p>

                  {Array.isArray(p.skills) && p.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {p.skills.slice(0, 6).map((s: any) => (
                        <span
                          key={s.id}
                          className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground"
                        >
                          {s.name}
                        </span>
                      ))}
                      {p.skills.length > 6 && (
                        <span className="text-[11px] text-muted-foreground self-center">
                          +{p.skills.length - 6} more
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      {p.clientName}
                      {p.clientVerified && <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />}
                    </span>
                    {p.clientCountry && <span>{p.clientCountry}</span>}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {p.deadline ? `Due ${new Date(p.deadline).toLocaleDateString()}` : "Flexible"}
                    </span>
                    <span>{p.bidsCount} {p.bidsCount === 1 ? "bid" : "bids"}</span>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-left sm:text-right">
                    <div className="text-sm sm:text-base font-extrabold text-primary tabular-nums">
                      {formatCurrency(p.budgetMin, p.currency)}
                      {p.budgetMax > p.budgetMin ? ` – ${formatCurrency(p.budgetMax, p.currency)}` : ""}
                    </div>
                    <div className="text-[11px] text-muted-foreground capitalize">
                      {p.budgetType === "hourly" ? "Hourly Rate" : "Fixed Price"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(p.id)}
                      aria-label="Save project"
                      className={`p-2 rounded-lg border border-border hover:bg-muted ${
                        favorites.has(Number(p.id)) ? "text-rose-500 border-rose-500/40" : "text-muted-foreground"
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${favorites.has(Number(p.id)) ? "fill-rose-500" : ""}`} />
                    </button>
                    <Link
                      href={`/projects/${p.id}`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </FreelanceShell>
  );
}

function ProjectDetailView({ projectId }: { projectId: number }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [data, setData] = useState<any>(null);
  const [fees, setFees] = useState<any>(null);
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [bidAmount, setBidAmount] = useState("");
  const [deliveryDays, setDeliveryDays] = useState("7");
  const [proposal, setProposal] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [isSealed, setIsSealed] = useState(false);
  const [isSponsored, setIsSponsored] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [inviteUserId, setInviteUserId] = useState("");
  const [inviteMsg, setInviteMsg] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [projRes, feeRes, planRes] = await Promise.all([
        pgFetch(`/api/mp/projects/${projectId}`),
        pgFetch("/api/mp/fees").catch(() => null),
        user ? pgFetch("/api/mp/my-plan").catch(() => null) : Promise.resolve(null),
      ]);
      setData(projRes);
      setFees(feeRes?.fees || null);
      setPlan(planRes?.plan || null);
      if (projRes?.project?.budgetMin && !bidAmount) {
        setBidAmount(String(projRes.project.budgetMin));
      }
      if (projRes?.myBid) {
        setBidAmount(String(projRes.myBid.amount));
        setDeliveryDays(String(projRes.myBid.deliveryDays || 7));
        setProposal(projRes.myBid.proposal || "");
      }
    } catch (err: any) {
      toast({ title: "Project unavailable", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [projectId, user?.id]);

  if (loading) {
    return (
      <FreelanceShell>
        <div className="pg-card p-8 text-center text-sm text-muted-foreground">Loading project...</div>
      </FreelanceShell>
    );
  }
  if (!data?.project) {
    return (
      <FreelanceShell>
        <div className="pg-card p-8 text-center">
          <p className="font-bold">Project not found</p>
          <Link href="/projects" className="text-xs text-primary font-bold mt-2 inline-block hover:underline">
            Back to Projects
          </Link>
        </div>
      </FreelanceShell>
    );
  }

  const p = data.project;
  const bids: any[] = data.bids || [];
  const isOwner = user && Number(user.id) === Number(p.clientId);
  const effectiveFeePct = plan?.effectiveFreelancerFeePct ?? fees?.freelancerFeePct ?? 10;
  const numericBid = Number(bidAmount || 0);
  const estFreelancerFee = numericBid > 0 ? Math.round(numericBid * effectiveFeePct) / 100 : 0;
  const estNet = Math.max(0, numericBid - estFreelancerFee);

  const featuredCreditsLeft = Math.max(0, (plan?.featuredBids || 0) - (plan?.featuredBidsUsed || 0));
  const sealedCreditsLeft = Math.max(0, (plan?.sealedBids || 0) - (plan?.sealedBidsUsed || 0));
  const bidUpgradeFee =
    (isFeatured && featuredCreditsLeft === 0 ? Number(fees?.featuredBidFee || 0) : 0) +
    (isSealed && sealedCreditsLeft === 0 ? Number(fees?.sealedBidFee || 0) : 0) +
    (isSponsored ? Number(fees?.sponsoredBidFee || 0) : 0);

  const submitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await pgFetch(`/api/mp/projects/${projectId}/bid`, {
        method: "POST",
        body: JSON.stringify({
          amount: Number(bidAmount),
          deliveryDays: Number(deliveryDays),
          proposal,
          isFeatured,
          isSealed,
          isSponsored,
        }),
      });
      toast({ title: "Bid submitted!", description: "The client has been notified of your proposal." });
      await load();
    } catch (err: any) {
      toast({ title: "Could not submit bid", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const withdrawBid = async (bidId: number) => {
    try {
      await pgFetch(`/api/mp/bids/${bidId}`, { method: "DELETE" });
      toast({ title: "Bid withdrawn" });
      setProposal("");
      await load();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const manageBid = async (bidId: number, action: "shortlist" | "hide" | "unhide") => {
    try {
      await pgFetch(`/api/mp/bids/${bidId}/manage`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      await load();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const awardBid = async (bidId: number) => {
    try {
      const res = await pgFetch(`/api/mp/bids/${bidId}/award`, { method: "POST" });
      toast({ title: "Project awarded!", description: "Opening your project workspace." });
      if (res?.workspaceId) setLocation(`/workspace/${res.workspaceId}`);
      else await load();
    } catch (err: any) {
      toast({ title: "Could not award project", description: err.message, variant: "destructive" });
    }
  };

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch(`/api/mp/projects/${projectId}/invite`, {
        method: "POST",
        body: JSON.stringify({ freelancerId: Number(inviteUserId), message: inviteMsg }),
      });
      toast({ title: "Invitation sent" });
      setInviteUserId("");
      setInviteMsg("");
    } catch (err: any) {
      toast({ title: "Could not invite", description: err.message, variant: "destructive" });
    }
  };

  return (
    <FreelanceShell
      actions={
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
        </Link>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <div className="pg-card p-5">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-[11px] font-bold uppercase">
                {p.status.replace(/_/g, " ")}
              </span>
              {p.isFeatured && <span className="px-2 py-0.5 rounded bg-primary/15 text-primary text-[11px] font-bold">Featured</span>}
              {p.isUrgent && <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[11px] font-bold">Urgent</span>}
              {p.isSealed && <span className="px-2 py-0.5 rounded bg-slate-500/15 text-slate-400 text-[11px] font-bold">Sealed Bids</span>}
              {p.hasNda && <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[11px] font-bold">NDA Required</span>}
              <span className="text-xs text-muted-foreground">{p.categoryName}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">{p.title}</h1>
            <div className="mt-3 text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
              {p.description}
            </div>

            {Array.isArray(p.skills) && p.skills.length > 0 && (
              <div className="mt-4 pt-4 border-t border-border">
                <div className="text-xs font-bold text-muted-foreground mb-2">Required Skills</div>
                <div className="flex flex-wrap gap-1.5">
                  {p.skills.map((s: any) => (
                    <span key={s.id} className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold">
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(p.attachments) && p.attachments.length > 0 && (
              <div className="mt-4 pt-4 border-t border-border">
                <div className="text-xs font-bold text-muted-foreground mb-2">Attachments</div>
                <div className="flex flex-wrap gap-2">
                  {p.attachments.map((url: string, idx: number) => (
                    <a
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-primary" /> Attachment {idx + 1}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bid Submission Form for Freelancers */}
          {!isOwner && p.status === "open" && (
            <div className="pg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-extrabold">Place Your Bid</h2>
                {plan && (
                  <span className="text-xs font-semibold text-muted-foreground">
                    Bids remaining: <span className="text-primary font-bold">{plan.bidsRemaining}</span> / {plan.bidLimit} ({plan.name})
                  </span>
                )}
              </div>

              {!user ? (
                <div className="text-sm text-muted-foreground">
                  <Link href="/login" className="text-primary font-bold hover:underline">Sign in</Link> with a Freelancer Profile to submit a proposal.
                </div>
              ) : (
                <form onSubmit={submitBid} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold block mb-1">Bid Amount ({p.currency})</label>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        required
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold block mb-1">Delivery Time (days)</label>
                      <input
                        type="number"
                        min="1"
                        max="365"
                        required
                        value={deliveryDays}
                        onChange={(e) => setDeliveryDays(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold block mb-1">Proposal</label>
                    <textarea
                      required
                      rows={4}
                      minLength={15}
                      value={proposal}
                      onChange={(e) => setProposal(e.target.value)}
                      placeholder="Explain your approach, relevant experience, and how you will deliver this project..."
                      className="w-full p-3 rounded-xl border border-border bg-background text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
                      <span>Featured Bid ({featuredCreditsLeft > 0 ? "1 credit left" : formatCurrency(fees?.featuredBidFee || 0)})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={isSealed} onChange={(e) => setIsSealed(e.target.checked)} />
                      <span>Sealed Bid ({sealedCreditsLeft > 0 ? "1 credit left" : formatCurrency(fees?.sealedBidFee || 0)})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={isSponsored} onChange={(e) => setIsSponsored(e.target.checked)} />
                      <span>Sponsored Bid ({formatCurrency(fees?.sponsoredBidFee || 0)})</span>
                    </label>
                  </div>

                  {/* Transparent fee breakdown */}
                  <div className="rounded-xl bg-muted/50 border border-border p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Bid Amount</span>
                      <span className="font-bold tabular-nums">{formatCurrency(numericBid, p.currency)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Platform Fee ({effectiveFeePct}%)</span>
                      <span className="font-bold tabular-nums text-amber-500">-{formatCurrency(estFreelancerFee, p.currency)}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-border">
                      <span className="font-bold">You will receive</span>
                      <span className="font-extrabold tabular-nums text-emerald-500">{formatCurrency(estNet, p.currency)}</span>
                    </div>
                    {bidUpgradeFee > 0 && (
                      <div className="flex justify-between text-primary">
                        <span>Bid Upgrade Charge Now</span>
                        <span className="font-bold tabular-nums">{formatCurrency(bidUpgradeFee, p.currency)}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {submitting ? "Submitting..." : data.myBid ? "Update Bid" : "Submit Bid"}
                    </button>
                    {data.myBid && (
                      <button
                        type="button"
                        onClick={() => withdrawBid(data.myBid.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-destructive/40 text-destructive text-xs font-bold hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Withdraw Bid
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Bids List */}
          <div className="pg-card p-5">
            <h2 className="text-base font-extrabold mb-3">Proposals ({bids.length})</h2>
            {bids.length === 0 ? (
              <p className="text-xs text-muted-foreground">No proposals yet. Be the first to bid!</p>
            ) : (
              <div className="space-y-3">
                {bids.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-4 ${
                      b.isFeatured ? "border-primary/40 bg-primary/[0.03]" : "border-border"
                    } ${b.isHidden ? "opacity-60" : ""}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm">{b.freelancerName}</span>
                          {b.isFeatured && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/15 text-primary">Featured</span>}
                          {b.isSponsored && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">Sponsored</span>}
                          {b.isShortlisted && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">Shortlisted</span>}
                          {b.status === "awarded" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">Awarded</span>}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">
                          <span>{b.deliveryDays} days delivery</span>
                          {b.avgRating > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                              {Number(b.avgRating).toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-sm font-extrabold text-primary tabular-nums">
                        {b.sealedHidden ? "Sealed" : formatCurrency(b.amount, p.currency)}
                      </div>
                    </div>

                    <p className="text-xs text-foreground/90 mt-2 whitespace-pre-wrap">
                      {b.sealedHidden ? "This bid is sealed and visible only to the client." : b.proposal}
                    </p>

                    {isOwner && p.status === "open" && (
                      <div className="flex flex-wrap items-center gap-2 mt-3 pt-2 border-t border-border">
                        <button
                          type="button"
                          onClick={() => awardBid(b.id)}
                          className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
                        >
                          Award Project
                        </button>
                        <button
                          type="button"
                          onClick={() => manageBid(b.id, "shortlist")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted"
                        >
                          <Bookmark className="h-3 w-3" /> {b.isShortlisted ? "Unshortlist" : "Shortlist"}
                        </button>
                        <button
                          type="button"
                          onClick={() => manageBid(b.id, b.isHidden ? "unhide" : "hide")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted"
                        >
                          <EyeOff className="h-3 w-3" /> {b.isHidden ? "Unhide" : "Hide"}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <div className="pg-card p-4 space-y-2.5">
            <div className="text-xs text-muted-foreground">Project Budget</div>
            <div className="text-xl font-extrabold text-primary tabular-nums">
              {formatCurrency(p.budgetMin, p.currency)}
              {p.budgetMax > p.budgetMin ? ` – ${formatCurrency(p.budgetMax, p.currency)}` : ""}
            </div>
            <div className="text-xs text-muted-foreground capitalize">
              {p.budgetType === "hourly" ? "Hourly rate project" : "Fixed-price project"}
            </div>
            <div className="pt-2 border-t border-border space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Client</span>
                <span className="font-bold inline-flex items-center gap-1">
                  {p.clientName}
                  {p.clientVerified && <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />}
                </span>
              </div>
              {p.clientCountry && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Country</span>
                  <span className="font-semibold">{p.clientCountry}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deadline</span>
                <span className="font-semibold">
                  {p.deadline ? new Date(p.deadline).toLocaleDateString() : "Flexible"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Escrow Protection</span>
                <span className="font-semibold text-emerald-500">Milestone Escrow</span>
              </div>
            </div>
            {data.workspaceId && (
              <Link
                href={`/workspace/${data.workspaceId}`}
                className="w-full mt-2 inline-flex justify-center items-center px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold"
              >
                Open Project Workspace
              </Link>
            )}
          </div>

          {isOwner && p.status === "open" && (
            <form onSubmit={sendInvite} className="pg-card p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <UserPlus className="h-3.5 w-3.5 text-primary" /> Invite Freelancer
              </div>
              <input
                type="number"
                required
                value={inviteUserId}
                onChange={(e) => setInviteUserId(e.target.value)}
                placeholder="Freelancer User ID"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
              />
              <textarea
                rows={2}
                value={inviteMsg}
                onChange={(e) => setInviteMsg(e.target.value)}
                placeholder="Short invitation message..."
                className="w-full p-2.5 rounded-lg border border-border bg-background text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
              >
                Send Invite
              </button>
            </form>
          )}
        </div>
      </div>
    </FreelanceShell>
  );
}
