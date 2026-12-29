import React, { useEffect, useState, useCallback } from "react";
import {
  Briefcase,
  CheckCircle2,
  Eye,
  Headphones,
  Star,
  Trash2,
  Users,
  Wallet,
  XCircle,
  FileText,
} from "lucide-react";
import { pgFetch, formatCurrency, formatDiamonds } from "@/lib/paygigs-api";
import { useToast } from "@/hooks/use-toast";

interface StatsToggles {
  totalUsers: boolean;
  totalPayouts: boolean;
  totalTasksCompleted: boolean;
  totalJobsPosted: boolean;
  dailyVisitors: boolean;
  totalFreelancers: boolean;
}

const TOGGLE_LABELS: Array<{ key: keyof StatsToggles; label: string; desc: string }> = [
  { key: "totalUsers", label: "Total Users", desc: "Show registered user count on homepage" },
  { key: "totalPayouts", label: "Total Payouts", desc: "Show verified payout total on homepage" },
  { key: "totalTasksCompleted", label: "Tasks Completed", desc: "Show approved social tasks completed" },
  { key: "totalJobsPosted", label: "Jobs Posted", desc: "Show total freelance jobs posted" },
  { key: "dailyVisitors", label: "Daily Visitors", desc: "Show real daily visitor metric" },
  { key: "totalFreelancers", label: "Registered Freelancers", desc: "Show active freelancer profile count" },
];

export function AdminPayGigsTab() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [savingToggles, setSavingToggles] = useState(false);
  const [toggles, setToggles] = useState<StatsToggles>({
    totalUsers: false,
    totalPayouts: false,
    totalTasksCompleted: false,
    totalJobsPosted: false,
    dailyVisitors: false,
    totalFreelancers: false,
  });
  const [overview, setOverview] = useState<{
    freelancers: any[];
    jobs: any[];
    contracts: any[];
    tickets: any[];
    withdrawals: any[];
    reviews: any[];
  }>({
    freelancers: [],
    jobs: [],
    contracts: [],
    tickets: [],
    withdrawals: [],
    reviews: [],
  });
  const [subTab, setSubTab] = useState<
    "stats" | "withdrawals" | "tickets" | "freelancers" | "jobs" | "contracts" | "reviews"
  >("stats");
  const [ticketReplies, setTicketReplies] = useState<Record<number, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, oRes] = await Promise.all([
        pgFetch<any>("/api/admin/stats-toggles"),
        pgFetch<any>("/api/admin/paygigs/overview"),
      ]);
      const src = tRes?.toggles || tRes || {};
      setToggles({
        totalUsers: Boolean(src.totalUsers),
        totalPayouts: Boolean(src.totalPayouts),
        totalTasksCompleted: Boolean(src.totalTasksCompleted),
        totalJobsPosted: Boolean(src.totalJobsPosted),
        dailyVisitors: Boolean(src.dailyVisitors),
        totalFreelancers: Boolean(src.totalFreelancers),
      });
      setOverview({
        freelancers: oRes.freelancers || [],
        jobs: oRes.jobs || [],
        contracts: oRes.contracts || [],
        tickets: oRes.tickets || [],
        withdrawals: oRes.withdrawals || [],
        reviews: oRes.reviews || [],
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to load PayGigs controls",
        description: err?.message || "Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveToggles = async (next: StatsToggles) => {
    setToggles(next);
    setSavingToggles(true);
    try {
      await pgFetch("/api/admin/stats-toggles", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      toast({
        title: "Homepage stats updated",
        description: "Visibility changes are now live on paygigs.online.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not save toggles",
        description: err?.message || "Please try again.",
      });
      loadAll();
    } finally {
      setSavingToggles(false);
    }
  };

  const handleWithdrawalStatus = async (id: number, status: "approved" | "paid" | "rejected") => {
    try {
      await pgFetch(`/api/admin/diamond-withdrawals/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      toast({ title: `Withdrawal marked ${status}` });
      loadAll();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Action failed",
        description: err?.message || "Please try again.",
      });
    }
  };

  const handleTicketUpdate = async (id: number, status: string) => {
    try {
      await pgFetch(`/api/admin/support/tickets/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          status,
          adminReply: ticketReplies[id] || "",
        }),
      });
      toast({ title: `Ticket #${id} updated` });
      loadAll();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Ticket update failed",
        description: err?.message || "Please try again.",
      });
    }
  };

  const handleDeleteReview = async (id: number) => {
    try {
      await pgFetch(`/api/admin/reviews/${id}`, { method: "DELETE" });
      toast({ title: "Review removed" });
      loadAll();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to delete review",
        description: err?.message || "Please try again.",
      });
    }
  };

  const subTabs = [
    { key: "stats", label: "Public Stats Toggles", icon: Eye },
    { key: "withdrawals", label: `Diamond Withdrawals (${overview.withdrawals.length})`, icon: Wallet },
    { key: "tickets", label: `Support Tickets (${overview.tickets.length})`, icon: Headphones },
    { key: "freelancers", label: `Freelancers (${overview.freelancers.length})`, icon: Users },
    { key: "jobs", label: `Jobs (${overview.jobs.length})`, icon: Briefcase },
    { key: "contracts", label: `Contracts (${overview.contracts.length})`, icon: FileText },
    { key: "reviews", label: `Reviews (${overview.reviews.length})`, icon: Star },
  ] as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="pg-card p-6 text-sm text-muted-foreground">Loading PayGigs controls...</div>
      ) : subTab === "stats" ? (
        <div className="pg-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-foreground">Homepage Public Stats Visibility</h3>
              <p className="text-xs text-muted-foreground">
                Toggle which real database stats appear on the PayGigs homepage. When OFF, they are completely hidden.
              </p>
            </div>
            {savingToggles && <span className="text-xs font-semibold text-primary">Saving...</span>}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TOGGLE_LABELS.map((item) => {
              const on = toggles[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSaveToggles({ ...toggles, [item.key]: !on })}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors ${
                    on
                      ? "border-primary/50 bg-primary/10"
                      : "border-border bg-background hover:bg-muted/60"
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-foreground">{item.label}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {on ? "ON" : "OFF"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : subTab === "withdrawals" ? (
        <div className="pg-card p-5 space-y-3 overflow-x-auto">
          <h3 className="text-base font-bold text-foreground">Diamond Withdrawal Requests</h3>
          {overview.withdrawals.length === 0 ? (
            <p className="text-sm text-muted-foreground">No diamond withdrawals yet.</p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Diamonds</th>
                  <th className="py-2 pr-3">Local Value</th>
                  <th className="py-2 pr-3">Payout Details</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {overview.withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td className="py-2.5 pr-3 font-medium">{w.email}</td>
                    <td className="py-2.5 pr-3 font-bold text-primary">{formatDiamonds(w.diamonds)}</td>
                    <td className="py-2.5 pr-3">{formatCurrency(w.local_amount, w.currency)}</td>
                    <td className="py-2.5 pr-3 max-w-[200px] truncate">{w.payout_details || "—"}</td>
                    <td className="py-2.5 pr-3 capitalize font-semibold">{w.status}</td>
                    <td className="py-2.5 flex flex-wrap gap-1.5">
                      {w.status !== "paid" && w.status !== "rejected" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleWithdrawalStatus(w.id, "approved")}
                            className="rounded bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-600 dark:text-sky-300"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleWithdrawalStatus(w.id, "paid")}
                            className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-[11px] font-bold text-primary-foreground"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => handleWithdrawalStatus(w.id, "rejected")}
                            className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-300"
                          >
                            <XCircle className="h-3 w-3" /> Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : subTab === "tickets" ? (
        <div className="space-y-3">
          {overview.tickets.length === 0 ? (
            <div className="pg-card p-6 text-sm text-muted-foreground">
              No support tickets yet (partner@paygigs.online).
            </div>
          ) : (
            overview.tickets.map((t) => (
              <div key={t.id} className="pg-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-foreground">
                      #{t.id} — {t.subject}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t.name} ({t.email}) · {t.category} · {new Date(t.created_at).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-bold capitalize text-primary">
                    {t.status}
                  </span>
                </div>
                <p className="text-sm text-foreground/90 whitespace-pre-wrap">{t.message}</p>
                {t.admin_reply && (
                  <p className="rounded-lg bg-muted p-3 text-xs text-foreground">
                    <strong>Previous reply:</strong> {t.admin_reply}
                  </p>
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={ticketReplies[t.id] || ""}
                    onChange={(e) =>
                      setTicketReplies((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    placeholder="Write admin reply note..."
                    className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleTicketUpdate(t.id, "in_progress")}
                    className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold hover:bg-muted"
                  >
                    Mark In Progress
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTicketUpdate(t.id, "resolved")}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90"
                  >
                    Resolve Ticket
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : subTab === "freelancers" ? (
        <div className="pg-card p-5 overflow-x-auto">
          <h3 className="text-base font-bold text-foreground mb-3">Registered Freelancers</h3>
          {overview.freelancers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No freelancers registered yet.</p>
          ) : (
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Rate</th>
                  <th className="py-2 pr-3">Country</th>
                  <th className="py-2">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {overview.freelancers.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 pr-3 font-semibold">{f.name}</td>
                    <td className="py-2.5 pr-3">{f.title}</td>
                    <td className="py-2.5 pr-3">{f.category}</td>
                    <td className="py-2.5 pr-3">{formatCurrency(f.hourlyRate, f.currency)}/hr</td>
                    <td className="py-2.5 pr-3">{f.country || "—"}</td>
                    <td className="py-2.5 text-muted-foreground">{f.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : subTab === "jobs" ? (
        <div className="pg-card p-5 overflow-x-auto">
          <h3 className="text-base font-bold text-foreground mb-3">Freelance Jobs</h3>
          {overview.jobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No freelance jobs posted yet.</p>
          ) : (
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Budget</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Client</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {overview.jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="py-2.5 pr-3 font-semibold">{j.title}</td>
                    <td className="py-2.5 pr-3">{j.category}</td>
                    <td className="py-2.5 pr-3">{formatCurrency(j.budget, j.currency)}</td>
                    <td className="py-2.5 pr-3 capitalize">{j.status}</td>
                    <td className="py-2.5 text-muted-foreground">{j.clientEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : subTab === "contracts" ? (
        <div className="pg-card p-5 overflow-x-auto">
          <h3 className="text-base font-bold text-foreground mb-3">Freelance Contracts</h3>
          {overview.contracts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No contracts yet.</p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Budget</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2">Freelancer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {overview.contracts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-semibold">{c.title}</td>
                    <td className="py-2.5 pr-3">{formatCurrency(c.budget, c.currency)}</td>
                    <td className="py-2.5 pr-3 capitalize font-semibold">{c.status.replace(/_/g, " ")}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{c.clientEmail}</td>
                    <td className="py-2.5 text-muted-foreground">{c.freelancerEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="pg-card p-5 space-y-3">
          <h3 className="text-base font-bold text-foreground">Reviews Moderation</h3>
          {overview.reviews.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reviews submitted yet.</p>
          ) : (
            <div className="space-y-2.5">
              {overview.reviews.map((r) => (
                <div
                  key={r.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background p-3.5"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-bold text-foreground">
                      {r.reviewerEmail} → {r.revieweeEmail}{" "}
                      <span className="ml-1 text-amber-500">{"★".repeat(Number(r.rating))}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.comment || "No written comment"} · {r.context_type} #{r.context_id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteReview(r.id)}
                    aria-label="Delete review"
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
