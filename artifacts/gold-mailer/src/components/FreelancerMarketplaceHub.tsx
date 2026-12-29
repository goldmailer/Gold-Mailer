import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  Award,
  Briefcase,
  CheckCircle2,
  Crown,
  ExternalLink,
  FileText,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  Trophy,
  Wallet,
} from "lucide-react";
import { SkillsTagSelector } from "@/components/SkillsTagSelector";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

type HubTab = "skills" | "bids" | "workspaces" | "services" | "exams" | "verify" | "wallet" | "invoices";

export function FreelancerMarketplaceHub({ profile }: { profile: any }) {
  const { toast } = useToast();
  const [tab, setTab] = useState<HubTab>("skills");
  const [plan, setPlan] = useState<any>(null);
  const [fees, setFees] = useState<any>(null);
  const [bids, setBids] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [mpWallet, setMpWallet] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);

  // Skills form
  const [skillIds, setSkillIds] = useState<number[]>([]);
  const [headline, setHeadline] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [savingSkills, setSavingSkills] = useState(false);

  // Service form
  const [svcTitle, setSvcTitle] = useState("");
  const [svcDesc, setSvcDesc] = useState("");
  const [svcPrice, setSvcPrice] = useState("50");
  const [svcDays, setSvcDays] = useState("3");
  const [svcSkills, setSvcSkills] = useState<number[]>([]);

  // Verification form
  const [verType, setVerType] = useState("id");
  const [verUrl, setVerUrl] = useState("");
  const [verNote, setVerNote] = useState("");

  // Withdraw form
  const [wAmount, setWAmount] = useState("");
  const [wMethod, setWMethod] = useState("bank_transfer");
  const [wDest, setWDest] = useState("");

  // Active exam
  const [activeExam, setActiveExam] = useState<any>(null);
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});

  const loadAll = async () => {
    const [pRes, fRes, bRes, wsRes, sRes, eRes, vRes, wRes, iRes] = await Promise.all([
      pgFetch("/api/mp/my-plan").catch(() => null),
      pgFetch("/api/mp/fees").catch(() => null),
      pgFetch("/api/mp/my-bids").catch(() => ({ bids: [] })),
      pgFetch("/api/mp/workspaces").catch(() => ({ workspaces: [] })),
      pgFetch("/api/mp/services?mine=1").catch(() => ({ services: [] })),
      pgFetch("/api/mp/exams").catch(() => ({ exams: [] })),
      pgFetch("/api/mp/verifications").catch(() => ({ verifications: [] })),
      pgFetch("/api/mp/wallet").catch(() => null),
      pgFetch("/api/mp/invoices").catch(() => ({ invoices: [] })),
    ]);
    setPlan(pRes?.plan || null);
    setFees(fRes?.fees || null);
    setBids(bRes?.bids || []);
    setWorkspaces(wsRes?.workspaces || []);
    setServices(sRes?.services || []);
    setExams(eRes?.exams || []);
    setVerifications(vRes?.verifications || []);
    setMpWallet(wRes);
    setInvoices(iRes?.invoices || []);
  };

  useEffect(() => {
    loadAll();
    if (profile) {
      setHeadline(profile.headline || profile.title || "");
      setHourlyRate(String(profile.hourlyRate || ""));
      if (Array.isArray(profile.skillIds)) {
        setSkillIds(profile.skillIds.map(Number).filter(Boolean));
      }
    }
  }, [profile?.id]);

  const maxSkills = Number(plan?.maxSkills || 10);

  const saveProfileSkills = async () => {
    setSavingSkills(true);
    try {
      await pgFetch("/api/mp/freelancer/profile", {
        method: "PATCH",
        body: JSON.stringify({
          headline,
          skillIds,
          hourlyRate: hourlyRate ? Number(hourlyRate) : undefined,
          isOnline,
        }),
      });
      toast({ title: "Skills & profile updated", description: `Saved ${skillIds.length} skills to your marketplace profile.` });
    } catch (err: any) {
      toast({ title: "Could not save skills", description: err.message, variant: "destructive" });
    } finally {
      setSavingSkills(false);
    }
  };

  const createService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch("/api/mp/services", {
        method: "POST",
        body: JSON.stringify({
          title: svcTitle,
          description: svcDesc,
          price: Number(svcPrice),
          deliveryDays: Number(svcDays),
          skillIds: svcSkills,
        }),
      });
      toast({ title: "Service package published!" });
      setSvcTitle("");
      setSvcDesc("");
      setSvcSkills([]);
      loadAll();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const submitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch("/api/mp/verifications", {
        method: "POST",
        body: JSON.stringify({ type: verType, evidenceUrl: verUrl || undefined, note: verNote }),
      });
      toast({ title: "Verification submitted", description: "Admin will review your request." });
      setVerUrl("");
      setVerNote("");
      loadAll();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const requestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pgFetch("/api/mp/wallet/withdraw", {
        method: "POST",
        body: JSON.stringify({ amount: Number(wAmount), method: wMethod, destination: wDest }),
      });
      toast({ title: "Withdrawal requested", description: "Admin will process your payout shortly." });
      setWAmount("");
      setWDest("");
      loadAll();
    } catch (err: any) {
      toast({ title: "Withdrawal failed", description: err.message, variant: "destructive" });
    }
  };

  const submitExam = async () => {
    if (!activeExam) return;
    try {
      const answers = (activeExam.questions || []).map((_: any, i: number) => examAnswers[i] ?? -1);
      const res = await pgFetch(`/api/mp/exams/${activeExam.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers }),
      });
      toast({
        title: res.passed ? `Passed! (${res.score}%)` : `Score: ${res.score}%`,
        description: res.passed ? "Badge added to your freelancer profile." : "You can retry anytime.",
      });
      setActiveExam(null);
      setExamAnswers({});
      loadAll();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const wFeePct = Number(fees?.withdrawalFeePct ?? 2);
  const wNum = Number(wAmount || 0);
  const wFee = Math.round(wNum * wFeePct) / 100;
  const wNet = Math.max(0, wNum - wFee);

  const tabs: Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "skills", label: "Skills & Plan", icon: Crown },
    { id: "bids", label: `My Bids (${bids.length})`, icon: Briefcase },
    { id: "workspaces", label: `Workspaces (${workspaces.length})`, icon: Layers },
    { id: "services", label: `Gigs (${services.length})`, icon: Plus },
    { id: "exams", label: "Skill Exams", icon: Award },
    { id: "verify", label: "Verify", icon: ShieldCheck },
    { id: "wallet", label: "Payouts", icon: Wallet },
    { id: "invoices", label: "Invoices", icon: FileText },
  ];

  return (
    <section className="pg-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold">Marketplace Suite</h2>
          <p className="text-xs text-muted-foreground">
            {plan ? `${plan.name} Plan · ${plan.bidsRemaining}/${plan.bidLimit} bids left · ${plan.effectiveFreelancerFeePct}% fee` : "Manage bids, skills, gigs, exams, escrow workspaces, and payouts"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/projects" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold">
            <Briefcase className="h-3.5 w-3.5" /> Browse Projects
          </Link>
          <Link href="/contests" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted">
            <Trophy className="h-3.5 w-3.5 text-primary" /> Contests
          </Link>
          <Link href="/freelancer/plans" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted">
            <Crown className="h-3.5 w-3.5 text-primary" /> Upgrade Plan
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                tab === t.id ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "skills" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Marketplace Headline</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Senior Full-Stack React & Node.js Developer"
                className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
              />
            </div>
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <label className="text-xs font-bold block mb-1">Hourly Rate (USD)</label>
                <input
                  type="number"
                  min="1"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold h-9 cursor-pointer">
                <input type="checkbox" checked={isOnline} onChange={(e) => setIsOnline(e.target.checked)} />
                Show Online
              </label>
            </div>
          </div>
          <SkillsTagSelector
            selectedIds={skillIds}
            onChange={(ids) => setSkillIds(ids)}
            maxSkills={maxSkills}
            label="Your Profile Skills"
          />
          <button
            type="button"
            disabled={savingSkills}
            onClick={saveProfileSkills}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold"
          >
            {savingSkills ? "Saving..." : "Save Skills & Profile"}
          </button>
        </div>
      )}

      {tab === "bids" && (
        <div className="space-y-2">
          {bids.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">No bids placed yet. <Link href="/projects" className="text-primary font-bold hover:underline">Browse open projects →</Link></p>
          ) : (
            bids.map((b) => (
              <Link key={b.id} href={`/projects/${b.projectId ?? b.project_id}`} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:bg-muted/50">
                <div>
                  <div className="font-bold">{b.projectTitle || b.project_title}</div>
                  <div className="text-muted-foreground capitalize">{b.status} · {b.deliveryDays ?? b.delivery_days} days</div>
                </div>
                <span className="font-extrabold text-primary tabular-nums">{formatCurrency(Number(b.amount), b.currency || "USD")}</span>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === "workspaces" && (
        <div className="space-y-2">
          {workspaces.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">No awarded workspaces yet.</p>
          ) : (
            workspaces.map((ws) => (
              <Link key={ws.id} href={`/workspace/${ws.id}`} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:bg-muted/50">
                <div>
                  <div className="font-bold">{ws.title}</div>
                  <div className="text-muted-foreground capitalize">{ws.status} · Client: {ws.clientName}</div>
                </div>
                <span className="font-bold text-primary inline-flex items-center gap-1">Open <ExternalLink className="h-3 w-3" /></span>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === "services" && (
        <div className="space-y-4">
          <form onSubmit={createService} className="rounded-xl border border-border p-3.5 space-y-2.5">
            <div className="text-xs font-extrabold">Create Fixed-Price Service / Gig</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="text" required value={svcTitle} onChange={(e) => setSvcTitle(e.target.value)} placeholder="I will design a modern logo..." className="h-9 px-3 rounded-lg border border-border bg-background text-xs sm:col-span-2" />
              <div className="flex gap-2">
                <input type="number" required min="5" value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} placeholder="$" className="w-20 h-9 px-2 rounded-lg border border-border bg-background text-xs" />
                <input type="number" required min="1" value={svcDays} onChange={(e) => setSvcDays(e.target.value)} placeholder="Days" className="w-20 h-9 px-2 rounded-lg border border-border bg-background text-xs" />
              </div>
            </div>
            <textarea rows={2} required value={svcDesc} onChange={(e) => setSvcDesc(e.target.value)} placeholder="What's included in this package..." className="w-full p-2.5 rounded-lg border border-border bg-background text-xs" />
            <SkillsTagSelector selectedIds={svcSkills} onChange={(ids) => setSvcSkills(ids)} maxSkills={5} compact label="Service Skills" />
            <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold">Publish Gig</button>
          </form>

          <div className="space-y-2">
            {services.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                <div>
                  <div className="font-bold">{s.title}</div>
                  <div className="text-muted-foreground">{formatCurrency(Number(s.price), s.currency || "USD")} · {s.deliveryDays ?? s.delivery_days} days</div>
                </div>
                <button
                  type="button"
                  onClick={async () => { await pgFetch(`/api/mp/services/${s.id}`, { method: "DELETE" }); loadAll(); }}
                  className="text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "exams" && (
        <div className="space-y-3">
          {activeExam ? (
            <div className="rounded-xl border border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{activeExam.title}</h3>
                <button type="button" onClick={() => setActiveExam(null)} className="text-xs text-muted-foreground">Cancel</button>
              </div>
              {(activeExam.questions || []).map((q: any, qi: number) => (
                <div key={qi} className="space-y-1.5 text-xs">
                  <div className="font-bold">{qi + 1}. {q.prompt}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {(q.options || []).map((opt: string, oi: number) => (
                      <label key={oi} className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${examAnswers[qi] === oi ? "border-primary bg-primary/10" : "border-border"}`}>
                        <input type="radio" name={`q_${qi}`} checked={examAnswers[qi] === oi} onChange={() => setExamAnswers((p) => ({ ...p, [qi]: oi }))} />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button type="button" onClick={submitExam} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold">Submit Exam</button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {exams.map((ex) => (
                <div key={ex.id} className="rounded-xl border border-border p-3 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      {ex.title}
                      {ex.passed && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                    </div>
                    <div className="text-muted-foreground">{ex.categoryName || ex.category_name} · Pass {ex.passScore ?? ex.pass_score}%</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setActiveExam(ex); setExamAnswers({}); }}
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold shrink-0"
                  >
                    {ex.passed ? "Retake" : "Take Test"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "verify" && (
        <div className="space-y-3">
          <form onSubmit={submitVerification} className="rounded-xl border border-border p-3.5 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select value={verType} onChange={(e) => setVerType(e.target.value)} className="h-9 px-2 rounded-lg border border-border bg-background">
                <option value="id">Government ID</option>
                <option value="phone">Phone Verification</option>
                <option value="email">Email Verification</option>
                <option value="payment">Payment Method</option>
              </select>
              <input type="url" value={verUrl} onChange={(e) => setVerUrl(e.target.value)} placeholder="Document link (https://...)" className="h-9 px-3 rounded-lg border border-border bg-background sm:col-span-2" />
            </div>
            <input type="text" value={verNote} onChange={(e) => setVerNote(e.target.value)} placeholder="Notes (optional)" className="w-full h-9 px-3 rounded-lg border border-border bg-background" />
            <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold">Submit Verification</button>
          </form>
          {verifications.map((v) => (
            <div key={v.id} className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs">
              <span className="font-bold uppercase">{v.type}</span>
              <span className={`font-bold uppercase ${v.status === "approved" ? "text-emerald-500" : v.status === "rejected" ? "text-destructive" : "text-amber-500"}`}>{v.status}</span>
            </div>
          ))}
        </div>
      )}

      {tab === "wallet" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-border p-3">
              <div className="text-muted-foreground">Available Balance</div>
              <div className="text-lg font-extrabold text-primary tabular-nums">{formatCurrency(Number(mpWallet?.availableBalance ?? 0))}</div>
            </div>
            <div className="rounded-xl border border-border p-3">
              <div className="text-muted-foreground">Pending Clearance</div>
              <div className="text-lg font-extrabold tabular-nums">{formatCurrency(Number(mpWallet?.pendingBalance ?? 0))}</div>
            </div>
          </div>
          <form onSubmit={requestWithdrawal} className="rounded-xl border border-border p-3.5 space-y-2.5 text-xs">
            <div className="font-extrabold">Withdraw Earnings</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="number" step="0.01" required min={fees?.minWithdrawalAmount || 10} value={wAmount} onChange={(e) => setWAmount(e.target.value)} placeholder={`Min $${fees?.minWithdrawalAmount || 10}`} className="h-9 px-3 rounded-lg border border-border bg-background" />
              <select value={wMethod} onChange={(e) => setWMethod(e.target.value)} className="h-9 px-2 rounded-lg border border-border bg-background">
                <option value="bank_transfer">Bank Transfer</option>
                <option value="paypal">PayPal</option>
                <option value="usdt">USDT</option>
              </select>
              <input type="text" required value={wDest} onChange={(e) => setWDest(e.target.value)} placeholder="Account / Wallet details" className="h-9 px-3 rounded-lg border border-border bg-background" />
            </div>
            {wNum > 0 && (
              <div className="text-muted-foreground">
                Fee ({wFeePct}%): <strong>{formatCurrency(wFee)}</strong> · Net payout: <strong className="text-emerald-500">{formatCurrency(wNet)}</strong>
              </div>
            )}
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold">Request Withdrawal</button>
          </form>
        </div>
      )}

      {tab === "invoices" && (
        <div className="space-y-2">
          {invoices.length === 0 ? <p className="text-xs text-muted-foreground">No invoices yet.</p> : invoices.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs">
              <div>
                <div className="font-bold">{inv.invoice_number} — {inv.description}</div>
                <div className="text-muted-foreground">{new Date(inv.created_at).toLocaleDateString()}</div>
              </div>
              <span className="font-extrabold tabular-nums">{formatCurrency(Number(inv.total), inv.currency)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
