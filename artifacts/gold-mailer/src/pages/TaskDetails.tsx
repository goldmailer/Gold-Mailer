import React, { useEffect, useState } from "react";
import { Link, useRoute, useLocation } from "wouter";
import { ArrowLeft, CheckCircle2, ExternalLink, Star } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { useAuth } from "@/contexts/AuthContext";
import { formatDiamonds, pgFetch, safeExternalUrl } from "@/lib/paygigs-api";

export default function TaskDetails() {
  const [, params] = useRoute("/tasks/:id");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [task, setTask] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [proofText, setProofText] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [username, setUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!params?.id) return;
    pgFetch(`/api/tasks/public/${params.id}`)
      .then((d) => setTask(d.task))
      .catch(() => setTask(null))
      .finally(() => setLoading(false));
  }, [params?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setLocation("/login");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await pgFetch(`/api/marketplace/tasks/${task.id}/submit`, {
        method: "POST",
        body: JSON.stringify({
          proofText: proofText.trim(),
          proofUrl: proofUrl.trim() || undefined,
          submittedUsername: username.trim() || undefined,
        }),
      });
      setSuccess("Proof submitted successfully. You'll receive Diamonds once approved.");
      setProofText("");
      setProofUrl("");
      setUsername("");
    } catch (err: any) {
      setError(err.message || "Could not submit proof.");
    } finally {
      setSubmitting(false);
    }
  };

  const targetHref = safeExternalUrl(task?.targetLink);

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link href="/tasks" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline mb-4">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Social Tasks
        </Link>

        {loading ? (
          <div className="pg-card h-56 animate-pulse bg-muted/60" />
        ) : !task ? (
          <div className="pg-card p-8 text-center">
            <h1 className="text-base font-bold">Task not found</h1>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="pg-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-primary">
                    {task.platform || task.taskType}
                    {task.actionType ? ` · ${task.actionType}` : ""}
                  </div>
                  <h1 className="mt-1 text-xl font-extrabold text-foreground">{task.title}</h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>By <strong className="text-foreground">{task.creatorName}</strong></span>
                    {task.creatorReviews > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                        {task.creatorRating.toFixed(1)} ({task.creatorReviews})
                      </span>
                    )}
                    <span className="tabular-nums">{task.workersCompleted}/{task.workersNeeded} completed</span>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-secondary px-3 py-2 text-sm font-extrabold text-primary tabular-nums shrink-0">
                  <DiamondIcon className="h-4.5 w-4.5" />
                  {formatDiamonds(task.diamonds)} Diamonds
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <h2 className="text-sm font-bold mb-1.5">Instructions</h2>
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">{task.description}</p>
                {task.requirementText && (
                  <p className="mt-2 text-xs text-foreground"><strong>Proof required:</strong> {task.requirementText}</p>
                )}
              </div>

              {targetHref && (
                <div>
                  <a
                    href={targetHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                  >
                    Open Task Link <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>

            <div className="pg-card p-5 sm:p-6">
              <h2 className="text-sm font-bold mb-3">Submit Task Proof</h2>
              {success ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{success}</span>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3">
                  {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">{error}</div>}
                  <div>
                    <label className="block text-xs font-semibold mb-1">Your social username / handle</label>
                    <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@yourhandle" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Proof details *</label>
                    <textarea required rows={3} value={proofText} onChange={(e) => setProofText(e.target.value)} placeholder="Describe what you completed or paste confirmation text..." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Proof / screenshot link (optional)</label>
                    <input value={proofUrl} onChange={(e) => setProofUrl(e.target.value)} placeholder="https://..." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Note: Direct messaging is disabled for social media tasks. If rejected, the advertiser must provide a reason visible in your Earner Dashboard.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : user ? "Submit Proof" : "Sign in to Submit Proof"}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
