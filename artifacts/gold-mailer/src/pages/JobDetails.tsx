import React, { useEffect, useState } from "react";
import { Link, useRoute, useLocation } from "wouter";
import { ArrowLeft, Calendar, ExternalLink, MessageSquare, Star } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { useAuth } from "@/contexts/AuthContext";
import { formatCurrency, pgFetch, safeExternalUrl } from "@/lib/paygigs-api";

export default function JobDetails() {
  const [, params] = useRoute("/jobs/:id");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    pgFetch(`/api/jobs/${params.id}`)
      .then((d) => setJob(d.job))
      .catch(() => setJob(null))
      .finally(() => setLoading(false));
  }, [params?.id]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Link href="/jobs" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline mb-4">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Jobs
        </Link>

        {loading ? (
          <div className="pg-card h-56 animate-pulse bg-muted/60" />
        ) : !job ? (
          <div className="pg-card p-8 text-center">
            <h1 className="text-base font-bold">Job not found</h1>
          </div>
        ) : (
          <div className="pg-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-primary">{job.category}</div>
                <h1 className="mt-1 text-xl font-extrabold text-foreground">{job.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  <span>Posted by <strong className="text-foreground">{job.clientName}</strong></span>
                  {job.clientReviews > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                      {job.clientRating.toFixed(1)} ({job.clientReviews})
                    </span>
                  )}
                  {job.deadline && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> Due {job.deadline}
                    </span>
                  )}
                </div>
              </div>
              <div className="sm:text-right shrink-0">
                <div className="text-xl font-extrabold tabular-nums text-foreground">
                  {formatCurrency(job.budget, job.currency)}
                </div>
                <div className="text-[11px] font-semibold uppercase text-primary">{job.status}</div>
              </div>
            </div>

            <div className="border-t border-border pt-4">
              <h2 className="text-sm font-bold mb-2">Job Description</h2>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">{job.description}</p>
            </div>

            {Array.isArray(job.skills) && job.skills.length > 0 && (
              <div className="border-t border-border pt-4">
                <h2 className="text-sm font-bold mb-1.5">Skills Required</h2>
                <p className="text-xs text-muted-foreground">{job.skills.join(" · ")}</p>
              </div>
            )}

            {Array.isArray(job.attachments) && job.attachments.length > 0 && (
              <div className="border-t border-border pt-4">
                <h2 className="text-sm font-bold mb-2">Attachments</h2>
                <div className="space-y-1">
                  {job.attachments.map((url: string, idx: number) => {
                    const safe = safeExternalUrl(url);
                    if (!safe) return null;
                    return (
                      <a key={idx} href={safe} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline mr-4">
                        Attachment {idx + 1} <ExternalLink className="h-3 w-3" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="border-t border-border pt-4 flex flex-wrap gap-2.5">
              <Link
                href={`/earner/jobs/${job.id}/perform`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-bold text-primary hover:bg-primary/15"
              >
                Start Job <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              {user?.id === job.clientId ? (
                <span className="text-xs text-muted-foreground font-medium">You posted this job.</span>
              ) : user?.hasFreelancerProfile ? (
                <button
                  type="button"
                  onClick={() => setLocation(`/messages?user=${job.clientId}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                >
                  <MessageSquare className="h-4 w-4" /> Message Client to Apply
                </button>
              ) : (
                <a
                  href="/freelancer/setup"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                >
                  Register Freelancer Profile to Apply
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
