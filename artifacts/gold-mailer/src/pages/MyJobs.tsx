import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Briefcase, ExternalLink, PlusCircle, Trash2 } from "lucide-react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";
import { useToast } from "@/hooks/use-toast";

export default function MyJobs() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadJobs = () => {
    setLoading(true);
    pgFetch("/api/my-jobs")
      .then((res) => setJobs(Array.isArray(res?.jobs) ? res.jobs : []))
      .catch((err: any) => {
        toast({
          title: "Could not load jobs",
          description: err?.message || "Please try again.",
          variant: "destructive",
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadJobs();
  }, []);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await pgFetch(`/api/jobs/${id}`, { method: "DELETE" });
      setJobs((prev) => prev.filter((j) => j.id !== id));
      toast({ title: "Job removed", description: "Your job posting has been deleted." });
    } catch (err: any) {
      toast({
        title: "Delete failed",
        description: err?.message || "Could not delete job.",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <DashboardLayout
      title="My Posted Jobs"
      subtitle="Manage freelance jobs you have posted on PayGigs"
    >
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="text-xs text-muted-foreground">
          {loading ? "Loading your jobs..." : `${jobs.length} posted ${jobs.length === 1 ? "job" : "jobs"}`}
        </div>
        <Link
          href="/post-job"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shrink-0"
        >
          <PlusCircle className="h-3.5 w-3.5" /> Post a Job
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="pg-card h-24 animate-pulse bg-muted/60" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="pg-card p-8 text-center">
          <Briefcase className="h-8 w-8 text-primary mx-auto mb-2" />
          <h2 className="text-sm font-bold text-foreground">No jobs posted yet</h2>
          <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
            Post a freelance job or microjob to connect with skilled workers and freelancers worldwide.
          </p>
          <Link
            href="/post-job"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
          >
            <PlusCircle className="h-3.5 w-3.5" /> Post Your First Job
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="pg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/jobs/${job.id}`} className="text-sm font-bold text-foreground hover:text-primary truncate">
                    {job.title}
                  </Link>
                  <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                    {String(job.status || "open").replace(/_/g, " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {job.category}
                  {job.jobType ? ` · ${job.jobType}` : ""}
                  {job.createdAt ? ` · Posted ${new Date(job.createdAt).toLocaleDateString()}` : ""}
                </p>
                {job.description && (
                  <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{job.description}</p>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div className="text-sm font-extrabold tabular-nums text-foreground">
                  {formatCurrency(job.budget, job.currency || "USD")}
                </div>
                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/jobs/${job.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold hover:bg-muted"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> View
                  </Link>
                  <button
                    type="button"
                    disabled={deletingId === job.id}
                    onClick={() => handleDelete(job.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{deletingId === job.id ? "..." : "Delete"}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
