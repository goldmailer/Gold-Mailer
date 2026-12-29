import React, { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, Award, Clock, ExternalLink, PlusCircle, Trophy, X } from "lucide-react";
import { FreelanceShell } from "@/components/FreelanceShell";
import { SkillsTagSelector } from "@/components/SkillsTagSelector";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

export default function ContestsMarketplace() {
  const params = useParams<{ id?: string }>();
  const contestId = params?.id ? Number(params.id) : null;
  if (contestId && Number.isFinite(contestId)) {
    return <ContestDetailView contestId={contestId} />;
  }
  return <ContestsListView />;
}

function ContestsListView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [contests, setContests] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [fees, setFees] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [categoryId, setCategoryId] = useState(0);
  const [skillIds, setSkillIds] = useState<number[]>([]);
  const [prizeAmount, setPrizeAmount] = useState("100");
  const [currency, setCurrency] = useState("USD");
  const [deadline, setDeadline] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      pgFetch("/api/mp/contests").catch(() => ({ contests: [] })),
      pgFetch("/api/mp/categories").catch(() => ({ categories: [] })),
      pgFetch("/api/mp/fees").catch(() => null),
    ]).then(([c, cat, f]) => {
      setContests(c?.contests || []);
      setCategories(cat?.categories || []);
      setFees(f?.fees || null);
      setLoading(false);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const contestFeePct = Number(fees?.contestFeePct ?? 5);
  const numPrize = Number(prizeAmount || 0);
  const estFee = Math.round(numPrize * contestFeePct) / 100;
  const totalCharge = numPrize + estFee;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await pgFetch("/api/mp/contests", {
        method: "POST",
        body: JSON.stringify({
          title,
          brief,
          categoryId: categoryId || undefined,
          skillIds,
          prizeAmount: numPrize,
          currency,
          deadline: deadline || undefined,
        }),
      });
      toast({ title: "Contest launched!", description: "Prize escrow funded and open for entries." });
      setShowCreate(false);
      setTitle("");
      setBrief("");
      setSkillIds([]);
      load();
    } catch (err: any) {
      toast({ title: "Could not launch contest", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FreelanceShell
      title="Design & Talent Contests"
      subtitle="Run prize contests to collect multiple submissions and award the best entry"
      actions={
        user?.accountType === "hirer" && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
          >
            {showCreate ? <X className="h-3.5 w-3.5" /> : <PlusCircle className="h-3.5 w-3.5" />}
            {showCreate ? "Close Form" : "Launch Contest"}
          </button>
        )
      }
    >
      {showCreate && (
        <form onSubmit={handleCreate} className="pg-card p-5 mb-6 space-y-3">
          <h2 className="text-base font-extrabold">Run a New Contest</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contest title (e.g. Modern App Icon for PayGigs)"
              className="h-10 px-3 rounded-xl border border-border bg-background text-sm"
            />
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="h-10 px-3 rounded-xl border border-border bg-background text-sm"
            >
              <option value={0}>Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <textarea
            required
            minLength={15}
            rows={4}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Describe what you need, brand style, deliverables, and judging criteria..."
            className="w-full p-3 rounded-xl border border-border bg-background text-sm"
          />
          <SkillsTagSelector selectedIds={skillIds} onChange={(ids) => setSkillIds(ids)} maxSkills={10} label="Contest Skills" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="number"
              required
              min="1"
              value={prizeAmount}
              onChange={(e) => setPrizeAmount(e.target.value)}
              placeholder="Prize Amount"
              className="h-10 px-3 rounded-xl border border-border bg-background text-sm"
            />
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="h-10 px-3 rounded-xl border border-border bg-background text-sm">
              <option value="USD">USD</option>
              <option value="NGN">NGN</option>
              <option value="GBP">GBP</option>
            </select>
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="h-10 px-3 rounded-xl border border-border bg-background text-sm" />
          </div>
          <div className="rounded-xl bg-muted/50 border border-border p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>Prize: <strong>{formatCurrency(numPrize, currency)}</strong></span>
            <span>Contest Fee ({contestFeePct}%): <strong>{formatCurrency(estFee, currency)}</strong></span>
            <span className="text-primary font-extrabold">Total Charged: {formatCurrency(totalCharge, currency)}</span>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
          >
            {submitting ? "Funding Contest..." : `Launch & Fund ${formatCurrency(totalCharge, currency)}`}
          </button>
        </form>
      )}

      {loading ? (
        <div className="pg-card p-8 text-center text-sm text-muted-foreground">Loading contests...</div>
      ) : contests.length === 0 ? (
        <div className="pg-card p-10 text-center">
          <Trophy className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
          <p className="font-bold">No active contests yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {contests.map((c) => (
            <Link key={c.id} href={`/contests/${c.id}`} className="pg-card p-4 hover:border-primary/50 transition-colors block">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase mb-1 ${
                    c.status === "open" ? "bg-emerald-500/15 text-emerald-500" : "bg-muted text-muted-foreground"
                  }`}>
                    {c.status}
                  </span>
                  <h3 className="font-extrabold text-sm text-foreground line-clamp-1">{c.title}</h3>
                  <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{c.brief}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-extrabold text-primary tabular-nums">
                    {formatCurrency(Number(c.prizeAmount ?? c.prize_amount ?? 0), c.currency)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">Prize</div>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-3 pt-2 border-t border-border">
                <span>{c.entriesCount ?? c.entries_count ?? 0} entries</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {c.deadline ? new Date(c.deadline).toLocaleDateString() : "Open deadline"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </FreelanceShell>
  );
}

function ContestDetailView({ contestId }: { contestId: number }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [entryTitle, setEntryTitle] = useState("");
  const [entryDesc, setEntryDesc] = useState("");
  const [entryUrl, setEntryUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    setLoading(true);
    pgFetch(`/api/mp/contests/${contestId}`)
      .then((res) => setData(res))
      .catch((err) => toast({ title: "Error", description: err.message, variant: "destructive" }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [contestId]);

  const submitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await pgFetch(`/api/mp/contests/${contestId}/entries`, {
        method: "POST",
        body: JSON.stringify({ title: entryTitle, description: entryDesc, attachmentUrl: entryUrl || undefined }),
      });
      toast({ title: "Entry submitted!" });
      setEntryTitle("");
      setEntryDesc("");
      setEntryUrl("");
      load();
    } catch (err: any) {
      toast({ title: "Could not submit entry", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const awardWinner = async (entryId: number) => {
    try {
      await pgFetch(`/api/mp/contests/${contestId}/award-winner`, {
        method: "POST",
        body: JSON.stringify({ entryId }),
      });
      toast({ title: "Winner awarded!", description: "Prize released from escrow." });
      load();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  if (loading || !data?.contest) {
    return (
      <FreelanceShell>
        <div className="pg-card p-8 text-center text-sm text-muted-foreground">
          {loading ? "Loading contest..." : "Contest not found."}
        </div>
      </FreelanceShell>
    );
  }

  const c = data.contest;
  const entries: any[] = data.entries || [];
  const isOwner = user && Number(user.id) === Number(c.clientId ?? c.client_id);

  return (
    <FreelanceShell
      actions={
        <Link href="/contests" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Contests
        </Link>
      }
    >
      <div className="pg-card p-5 mb-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <span className="inline-block px-2 py-0.5 rounded bg-primary/15 text-primary text-[11px] font-bold uppercase mb-1">
              {c.status}
            </span>
            <h1 className="text-xl font-extrabold">{c.title}</h1>
            <p className="text-sm text-foreground/90 mt-2 whitespace-pre-wrap">{c.brief}</p>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <div className="text-2xl font-extrabold text-primary tabular-nums">
              {formatCurrency(Number(c.prizeAmount ?? c.prize_amount ?? 0), c.currency)}
            </div>
            <div className="text-xs text-muted-foreground">Guaranteed Escrow Prize</div>
          </div>
        </div>
      </div>

      {!isOwner && c.status === "open" && user && (
        <form onSubmit={submitEntry} className="pg-card p-5 mb-5 space-y-3">
          <h2 className="text-sm font-extrabold">Submit Your Contest Entry</h2>
          <input
            type="text"
            required
            minLength={3}
            value={entryTitle}
            onChange={(e) => setEntryTitle(e.target.value)}
            placeholder="Entry title"
            className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
          />
          <textarea
            rows={3}
            value={entryDesc}
            onChange={(e) => setEntryDesc(e.target.value)}
            placeholder="Describe your concept and deliverables..."
            className="w-full p-3 rounded-xl border border-border bg-background text-sm"
          />
          <input
            type="url"
            value={entryUrl}
            onChange={(e) => setEntryUrl(e.target.value)}
            placeholder="Preview / file link (https://...)"
            className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
          >
            {submitting ? "Submitting..." : "Submit Entry"}
          </button>
        </form>
      )}

      <div className="pg-card p-5">
        <h2 className="text-sm font-extrabold mb-3">Entries ({entries.length})</h2>
        {entries.length === 0 ? (
          <p className="text-xs text-muted-foreground">No entries submitted yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {entries.map((entry) => (
              <div key={entry.id} className={`rounded-xl border p-4 ${entry.isWinner ?? entry.is_winner ? "border-emerald-500 bg-emerald-500/5" : "border-border"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm flex items-center gap-1.5">
                      {entry.title}
                      {(entry.isWinner ?? entry.is_winner) && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                          <Award className="h-3 w-3" /> Winner
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">{entry.freelancerName || "Freelancer"}</div>
                  </div>
                  {(entry.attachmentUrl || entry.attachment_url) && (
                    <a
                      href={entry.attachmentUrl || entry.attachment_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View
                    </a>
                  )}
                </div>
                {entry.description && <p className="text-xs text-foreground/90 mt-2">{entry.description}</p>}
                {isOwner && c.status === "open" && (
                  <button
                    type="button"
                    onClick={() => awardWinner(entry.id)}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90"
                  >
                    Award Winner
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </FreelanceShell>
  );
}
