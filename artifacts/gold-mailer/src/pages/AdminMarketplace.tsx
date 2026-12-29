import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Crown,
  Flag,
  LayoutDashboard,
  Plus,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  Trophy,
  Wallet,
} from "lucide-react";
import { FreelanceShell } from "@/components/FreelanceShell";
import { invalidateSkillsCache } from "@/components/SkillsTagSelector";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

type AdminTab =
  | "overview"
  | "settings"
  | "skills"
  | "plans"
  | "projects"
  | "contests"
  | "disputes"
  | "verifications"
  | "withdrawals"
  | "reports";

export default function AdminMarketplace() {
  const { toast } = useToast();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);
  const [bannedWordsText, setBannedWordsText] = useState("");
  const [categories, setCategories] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [contests, setContests] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);

  const [newCatName, setNewCatName] = useState("");
  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillCatId, setNewSkillCatId] = useState<number>(0);

  const loadTab = async (target: AdminTab) => {
    try {
      if (target === "overview") {
        const res = await pgFetch("/api/mp/admin/overview");
        setOverview(res?.overview || res);
      } else if (target === "settings") {
        const res = await pgFetch("/api/mp/admin/settings");
        const s = res?.settings || {};
        setSettings(s);
        setBannedWordsText(Array.isArray(s.bannedWords) ? s.bannedWords.join(", ") : "");
      } else if (target === "skills") {
        const [c, s] = await Promise.all([
          pgFetch("/api/mp/categories"),
          pgFetch("/api/mp/skills/all"),
        ]);
        setCategories(c?.categories || []);
        setSkills(s?.skills || []);
        if (!newSkillCatId && c?.categories?.[0]?.id) setNewSkillCatId(Number(c.categories[0].id));
      } else if (target === "plans") {
        const res = await pgFetch("/api/mp/admin/plans");
        setPlans(res?.plans || []);
      } else if (target === "projects") {
        const res = await pgFetch("/api/mp/admin/projects");
        setProjects(res?.projects || []);
      } else if (target === "contests") {
        const res = await pgFetch("/api/mp/admin/contests");
        setContests(res?.contests || []);
      } else if (target === "disputes") {
        const res = await pgFetch("/api/mp/admin/disputes");
        setDisputes(res?.disputes || []);
      } else if (target === "verifications") {
        const res = await pgFetch("/api/mp/admin/verifications");
        setVerifications(res?.verifications || []);
      } else if (target === "withdrawals") {
        const res = await pgFetch("/api/mp/admin/withdrawals");
        setWithdrawals(res?.withdrawals || []);
      } else if (target === "reports") {
        const res = await pgFetch("/api/mp/admin/reports");
        setReports(res?.reports || []);
      }
    } catch (err: any) {
      toast({ title: "Admin load failed", description: err.message, variant: "destructive" });
    }
  };

  useEffect(() => {
    loadTab(tab);
  }, [tab]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch("/api/mp/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          ...settings,
          bannedWords: bannedWordsText.split(",").map((w) => w.trim()).filter(Boolean),
        }),
      });
      toast({ title: "Marketplace settings saved" });
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    }
  };

  const addCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      await pgFetch("/api/mp/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCatName.trim() }),
      });
      setNewCatName("");
      invalidateSkillsCache();
      loadTab("skills");
      toast({ title: "Category added" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const addSkill = async () => {
    if (!newSkillName.trim() || !newSkillCatId) return;
    try {
      await pgFetch("/api/mp/admin/skills", {
        method: "POST",
        body: JSON.stringify({ name: newSkillName.trim(), categoryId: newSkillCatId }),
      });
      setNewSkillName("");
      invalidateSkillsCache();
      loadTab("skills");
      toast({ title: "Skill added", description: "Now live in autocomplete everywhere!" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const deleteSkill = async (id: number) => {
    try {
      await pgFetch(`/api/mp/admin/skills/${id}`, { method: "DELETE" });
      invalidateSkillsCache();
      loadTab("skills");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const savePlan = async (plan: any) => {
    try {
      await pgFetch(`/api/mp/admin/plans/${plan.id}`, {
        method: "PATCH",
        body: JSON.stringify(plan),
      });
      toast({ title: `${plan.name} plan updated` });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const resolveDispute = async (id: number, decision: string) => {
    try {
      await pgFetch(`/api/mp/admin/disputes/${id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ decision, note: `Resolved by admin (${decision}).` }),
      });
      toast({ title: "Dispute resolved" });
      loadTab("disputes");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "settings", label: "Fees & Rules", icon: Settings },
    { id: "skills", label: "Categories & Skills", icon: Tag },
    { id: "plans", label: "Plans", icon: Crown },
    { id: "projects", label: "Projects", icon: Briefcase },
    { id: "contests", label: "Contests", icon: Trophy },
    { id: "disputes", label: "Disputes", icon: AlertTriangle },
    { id: "verifications", label: "Verifications", icon: ShieldCheck },
    { id: "withdrawals", label: "Withdrawals", icon: Wallet },
    { id: "reports", label: "Reports", icon: Flag },
  ];

  return (
    <FreelanceShell
      title="Marketplace Admin"
      subtitle="Manage fees, skills autocomplete catalog, plans, escrow disputes, verifications, and payouts"
    >
      <div className="flex flex-wrap gap-1.5 mb-5">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
                tab === t.id ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "overview" && overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Object.entries(overview).map(([k, v]) => (
            <div key={k} className="pg-card p-4">
              <div className="text-[11px] text-muted-foreground capitalize">{k.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}</div>
              <div className="text-xl font-extrabold mt-1 tabular-nums">{String(v ?? 0)}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "settings" && settings && (
        <form onSubmit={saveSettings} className="pg-card p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              ["clientFeePct", "Client Escrow Fee (%)"],
              ["freelancerFeePct", "Freelancer Fee (%)"],
              ["contestFeePct", "Contest Fee (%)"],
              ["withdrawalFeePct", "Withdrawal Fee (%)"],
              ["featuredProjectFee", "Featured Project ($)"],
              ["urgentProjectFee", "Urgent Project ($)"],
              ["privateProjectFee", "Private Project ($)"],
              ["sealedProjectFee", "Sealed Project ($)"],
              ["ndaProjectFee", "NDA Fee ($)"],
              ["featuredBidFee", "Featured Bid ($)"],
              ["sealedBidFee", "Sealed Bid ($)"],
              ["sponsoredBidFee", "Sponsored Bid ($)"],
              ["escrowHoldDays", "Escrow Hold Days"],
              ["minWithdrawalAmount", "Min Withdrawal ($)"],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="font-bold block mb-1">{label}</label>
                <input
                  type="number"
                  step="0.01"
                  value={settings[key] ?? 0}
                  onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 rounded-lg border border-border bg-background"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">Banned Chat Keywords (comma-separated)</label>
            <textarea
              rows={2}
              value={bannedWordsText}
              onChange={(e) => setBannedWordsText(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-border bg-background text-xs"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.blockContactInfoInChat)}
              onChange={(e) => setSettings({ ...settings, blockContactInfoInChat: e.target.checked })}
            />
            Block emails, phone numbers, and off-platform links in workspace chat
          </label>
          <div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold">
              Save Fees & Moderation Rules
            </button>
          </div>
        </form>
      )}

      {tab === "skills" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="pg-card p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold">Add Category</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name"
                  className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-xs"
                />
                <button type="button" onClick={addCategory} className="inline-flex items-center gap-1 px-3 h-9 rounded-lg bg-primary text-primary-foreground text-xs font-bold">
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              <div className="text-xs text-muted-foreground">{categories.length} active categories</div>
            </div>

            <div className="pg-card p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold">Add Skill (Live Immediately)</h3>
              <div className="flex flex-wrap gap-2">
                <select
                  value={newSkillCatId}
                  onChange={(e) => setNewSkillCatId(Number(e.target.value))}
                  className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  placeholder="Skill name (e.g. Webflow)"
                  className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-xs"
                />
                <button type="button" onClick={addSkill} className="inline-flex items-center gap-1 px-3 h-9 rounded-lg bg-primary text-primary-foreground text-xs font-bold">
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              <div className="text-xs text-muted-foreground">{skills.length} total skills indexed</div>
            </div>
          </div>

          <div className="pg-card p-4 max-h-96 overflow-y-auto">
            <div className="flex flex-wrap gap-1.5">
              {skills.slice(0, 300).map((s) => (
                <span key={s.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted text-xs">
                  <span className="font-bold">{s.name}</span>
                  <span className="text-muted-foreground text-[10px]">{s.categoryName}</span>
                  <button type="button" onClick={() => deleteSkill(s.id)} className="text-destructive hover:opacity-75">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "plans" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {plans.map((p, idx) => (
            <div key={p.id} className="pg-card p-4 space-y-2.5 text-xs">
              <div className="font-extrabold text-sm">{p.name}</div>
              <div className="grid grid-cols-2 gap-2">
                <label>Price ($)
                  <input type="number" step="0.01" value={p.monthlyPrice} onChange={(e) => setPlans((arr) => arr.map((x, i) => i === idx ? { ...x, monthlyPrice: Number(e.target.value) } : x))} className="w-full h-8 px-2 rounded border border-border bg-background mt-0.5" />
                </label>
                <label>Bid Limit
                  <input type="number" value={p.bidLimit} onChange={(e) => setPlans((arr) => arr.map((x, i) => i === idx ? { ...x, bidLimit: Number(e.target.value) } : x))} className="w-full h-8 px-2 rounded border border-border bg-background mt-0.5" />
                </label>
                <label>Max Skills
                  <input type="number" value={p.maxSkills} onChange={(e) => setPlans((arr) => arr.map((x, i) => i === idx ? { ...x, maxSkills: Number(e.target.value) } : x))} className="w-full h-8 px-2 rounded border border-border bg-background mt-0.5" />
                </label>
                <label>Fee % Override
                  <input type="number" step="0.1" value={p.feePctOverride ?? ""} onChange={(e) => setPlans((arr) => arr.map((x, i) => i === idx ? { ...x, feePctOverride: e.target.value === "" ? null : Number(e.target.value) } : x))} className="w-full h-8 px-2 rounded border border-border bg-background mt-0.5" />
                </label>
              </div>
              <button type="button" onClick={() => savePlan(p)} className="w-full py-1.5 rounded-lg bg-primary text-primary-foreground font-bold">
                Save {p.name}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "projects" && (
        <div className="pg-card p-4 space-y-2">
          {projects.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-border pb-2 last:border-b-0">
              <div>
                <div className="font-bold">{p.title}</div>
                <div className="text-muted-foreground">{p.client_email} · {p.bids_count} bids · {formatCurrency(Number(p.budget_min), p.currency)}</div>
              </div>
              <select
                value={p.status}
                onChange={async (e) => {
                  await pgFetch(`/api/mp/admin/projects/${p.id}`, { method: "PATCH", body: JSON.stringify({ status: e.target.value }) });
                  loadTab("projects");
                }}
                className="h-8 px-2 rounded border border-border bg-background text-xs"
              >
                {["open", "awarded", "in_progress", "completed", "cancelled", "disputed"].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {tab === "contests" && (
        <div className="pg-card p-4 space-y-2">
          {contests.length === 0 ? <p className="text-xs text-muted-foreground">No contests found.</p> : contests.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 text-xs border-b border-border pb-2 last:border-b-0">
              <div>
                <div className="font-bold">{c.title}</div>
                <div className="text-muted-foreground">{c.client_email} · {formatCurrency(Number(c.prize_amount), c.currency)} · {c.entries_count} entries</div>
              </div>
              <button type="button" onClick={async () => { await pgFetch(`/api/mp/admin/contests/${c.id}`, { method: "DELETE" }); loadTab("contests"); }} className="text-destructive font-bold">
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "disputes" && (
        <div className="space-y-2.5">
          {disputes.length === 0 ? <div className="pg-card p-5 text-xs text-muted-foreground">No disputes.</div> : disputes.map((d) => (
            <div key={d.id} className="pg-card p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold">{d.workspace_title}</span>
                <span className="px-2 py-0.5 rounded bg-muted uppercase text-[10px] font-bold">{d.status}</span>
              </div>
              <p className="text-muted-foreground">{d.reason}</p>
              {d.status === "open" && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => resolveDispute(d.id, "refund_client")} className="px-3 py-1.5 rounded bg-amber-500 text-white font-bold">Refund Client</button>
                  <button type="button" onClick={() => resolveDispute(d.id, "release_freelancer")} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-bold">Release to Freelancer</button>
                  <button type="button" onClick={() => resolveDispute(d.id, "dismiss")} className="px-3 py-1.5 rounded border border-border font-bold">Dismiss</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "verifications" && (
        <div className="space-y-2">
          {verifications.length === 0 ? <div className="pg-card p-5 text-xs text-muted-foreground">No verification requests.</div> : verifications.map((v) => (
            <div key={v.id} className="pg-card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold">{v.email} — {v.type.toUpperCase()}</div>
                <div className="text-muted-foreground">{v.note || v.evidence_url || "Submitted"}</div>
              </div>
              {v.status === "pending" ? (
                <div className="flex gap-2">
                  <button type="button" onClick={async () => { await pgFetch(`/api/mp/admin/verifications/${v.id}/review`, { method: "POST", body: JSON.stringify({ status: "approved" }) }); loadTab("verifications"); }} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-bold">Approve</button>
                  <button type="button" onClick={async () => { await pgFetch(`/api/mp/admin/verifications/${v.id}/review`, { method: "POST", body: JSON.stringify({ status: "rejected" }) }); loadTab("verifications"); }} className="px-3 py-1.5 rounded border border-destructive/40 text-destructive font-bold">Reject</button>
                </div>
              ) : (
                <span className="font-bold uppercase text-muted-foreground">{v.status}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "withdrawals" && (
        <div className="space-y-2">
          {withdrawals.length === 0 ? <div className="pg-card p-5 text-xs text-muted-foreground">No withdrawal requests.</div> : withdrawals.map((w) => (
            <div key={w.id} className="pg-card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold">{w.email} — {formatCurrency(Number(w.net_amount), w.currency)} (gross {formatCurrency(Number(w.amount), w.currency)})</div>
                <div className="text-muted-foreground">{w.method}: {w.destination}</div>
              </div>
              {w.status === "pending" ? (
                <div className="flex gap-2">
                  <button type="button" onClick={async () => { await pgFetch(`/api/mp/admin/withdrawals/${w.id}/review`, { method: "POST", body: JSON.stringify({ status: "paid" }) }); loadTab("withdrawals"); }} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 text-white font-bold"><CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid</button>
                  <button type="button" onClick={async () => { await pgFetch(`/api/mp/admin/withdrawals/${w.id}/review`, { method: "POST", body: JSON.stringify({ status: "rejected", note: "Rejected by admin" }) }); loadTab("withdrawals"); }} className="px-3 py-1.5 rounded border border-destructive/40 text-destructive font-bold">Reject & Refund</button>
                </div>
              ) : (
                <span className="font-bold uppercase text-muted-foreground">{w.status}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-2">
          {reports.length === 0 ? <div className="pg-card p-5 text-xs text-muted-foreground">No open reports.</div> : reports.map((r) => (
            <div key={r.id} className="pg-card p-4 flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold">{r.target_type} #{r.target_id}</div>
                <div className="text-muted-foreground">{r.reason} — {r.reporter_email}</div>
              </div>
              {r.status === "open" ? (
                <button type="button" onClick={async () => { await pgFetch(`/api/mp/admin/reports/${r.id}/resolve`, { method: "POST", body: JSON.stringify({ note: "Reviewed" }) }); loadTab("reports"); }} className="px-3 py-1.5 rounded bg-primary text-primary-foreground font-bold">Resolve</button>
              ) : (
                <span className="font-bold uppercase text-muted-foreground">{r.status}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </FreelanceShell>
  );
}
