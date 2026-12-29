import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ShieldCheck, Sparkles, Zap, Lock, EyeOff, FileSignature, Plus, X } from "lucide-react";
import { FreelanceShell } from "@/components/FreelanceShell";
import { SkillsTagSelector } from "@/components/SkillsTagSelector";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

export default function PostProject() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [categories, setCategories] = useState<any[]>([]);
  const [fees, setFees] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<number>(0);
  const [skillIds, setSkillIds] = useState<number[]>([]);
  const [budgetType, setBudgetType] = useState<"fixed" | "hourly">("fixed");
  const [budgetMin, setBudgetMin] = useState("100");
  const [budgetMax, setBudgetMax] = useState("250");
  const [currency, setCurrency] = useState("USD");
  const [deadline, setDeadline] = useState("");
  const [country, setCountry] = useState("");
  const [projectType, setProjectType] = useState("standard");
  const [attachmentInput, setAttachmentInput] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);

  const [isFeatured, setIsFeatured] = useState(false);
  const [isUrgent, setIsUrgent] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSealed, setIsSealed] = useState(false);
  const [hasNda, setHasNda] = useState(false);

  useEffect(() => {
    Promise.all([
      pgFetch("/api/mp/categories").catch(() => ({ categories: [] })),
      pgFetch("/api/mp/fees").catch(() => null),
    ]).then(([c, f]) => {
      setCategories(c?.categories || []);
      setFees(f?.fees || null);
    });
  }, []);

  const addAttachment = () => {
    const clean = attachmentInput.trim();
    if (!clean) return;
    if (!clean.startsWith("https://") && !clean.startsWith("http://")) {
      toast({ title: "Enter a valid URL", description: "Attachment link must start with https:// or http://", variant: "destructive" });
      return;
    }
    setAttachments((prev) => [...prev, clean]);
    setAttachmentInput("");
  };

  const upgradeLines = [
    { key: "featured", label: "Featured Project", fee: Number(fees?.featuredProjectFee || 0), active: isFeatured },
    { key: "urgent", label: "Urgent Badge", fee: Number(fees?.urgentProjectFee || 0), active: isUrgent },
    { key: "private", label: "Private (Invite Only)", fee: Number(fees?.privateProjectFee || 0), active: isPrivate },
    { key: "sealed", label: "Sealed Bids", fee: Number(fees?.sealedProjectFee || 0), active: isSealed },
    { key: "nda", label: "NDA Protection", fee: Number(fees?.ndaProjectFee || 0), active: hasNda },
  ];
  const totalUpgradeFee = upgradeLines.filter((l) => l.active).reduce((s, l) => s + l.fee, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await pgFetch("/api/mp/projects", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          categoryId: categoryId || undefined,
          skillIds,
          budgetType,
          budgetMin: Number(budgetMin),
          budgetMax: Number(budgetMax),
          currency,
          deadline: deadline || undefined,
          country: country || undefined,
          projectType,
          attachments,
          isFeatured,
          isUrgent,
          isPrivate,
          isSealed,
          hasNda,
        }),
      });
      toast({ title: "Project posted!", description: "Freelancers can now submit proposals." });
      setLocation(`/projects/${res.id}`);
    } catch (err: any) {
      toast({ title: "Could not post project", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FreelanceShell
      title="Post a Project"
      subtitle="Describe your project, pick exact skills, and receive competitive bids"
    >
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          <div className="pg-card p-5 space-y-4">
            <div>
              <label className="text-xs font-bold block mb-1.5">Project Title</label>
              <input
                type="text"
                required
                minLength={5}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Build a responsive e-commerce checkout in React"
                className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs font-bold block mb-1.5">Detailed Description</label>
              <textarea
                required
                minLength={20}
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Outline deliverables, timeline, examples, and acceptance criteria..."
                className="w-full p-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold block mb-1.5">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                >
                  <option value={0}>Select Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1.5">Project Type</label>
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                >
                  <option value="standard">One-time Project</option>
                  <option value="ongoing">Ongoing Work</option>
                  <option value="prototype">Prototype / MVP</option>
                </select>
              </div>
            </div>

            <SkillsTagSelector
              selectedIds={skillIds}
              onChange={(ids) => setSkillIds(ids)}
              maxSkills={10}
              categoryId={categoryId || undefined}
              label="Required Skills"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-bold block mb-1.5">Budget Type</label>
                <select
                  value={budgetType}
                  onChange={(e) => setBudgetType(e.target.value as "fixed" | "hourly")}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                >
                  <option value="fixed">Fixed Price</option>
                  <option value="hourly">Hourly Rate</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1.5">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                >
                  <option value="USD">USD</option>
                  <option value="NGN">NGN</option>
                  <option value="GBP">GBP</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1.5">Min Budget</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={budgetMin}
                  onChange={(e) => setBudgetMin(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1.5">Max Budget</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={budgetMax}
                  onChange={(e) => setBudgetMax(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold block mb-1.5">Deadline (optional)</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1.5">Preferred Country (optional)</label>
                <input
                  type="text"
                  maxLength={4}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g. NG, US, GB"
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm uppercase"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold block mb-1.5">Attachment Links (optional)</label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={attachmentInput}
                  onChange={(e) => setAttachmentInput(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="flex-1 h-10 px-3 rounded-xl border border-border bg-background text-sm"
                />
                <button
                  type="button"
                  onClick={addAttachment}
                  className="px-3 h-10 rounded-xl border border-border text-xs font-bold hover:bg-muted inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {attachments.map((url, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[11px]">
                      <span className="max-w-[200px] truncate">{url}</span>
                      <button type="button" onClick={() => setAttachments((p) => p.filter((_, i) => i !== idx))}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="pg-card p-5 space-y-2.5">
            <h2 className="text-sm font-extrabold">Optional Project Upgrades</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { label: "Featured", desc: "Top of search results", icon: Sparkles, checked: isFeatured, set: setIsFeatured, fee: fees?.featuredProjectFee },
                { label: "Urgent", desc: "Attract fast responses", icon: Zap, checked: isUrgent, set: setIsUrgent, fee: fees?.urgentProjectFee },
                { label: "Private", desc: "Invite-only visibility", icon: EyeOff, checked: isPrivate, set: setIsPrivate, fee: fees?.privateProjectFee },
                { label: "Sealed", desc: "Hide bid amounts from rivals", icon: Lock, checked: isSealed, set: setIsSealed, fee: fees?.sealedProjectFee },
                { label: "NDA", desc: "Confidentiality required", icon: FileSignature, checked: hasNda, set: setHasNda, fee: fees?.ndaProjectFee },
              ].map((opt) => {
                const Icon = opt.icon;
                return (
                  <label
                    key={opt.label}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      opt.checked ? "border-primary bg-primary/10" : "border-border hover:bg-muted/40"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold inline-flex items-center gap-1">
                          <Icon className="h-3.5 w-3.5 text-primary" /> {opt.label}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums text-primary">
                          {formatCurrency(Number(opt.fee || 0), currency)}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">{opt.desc}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Transparent Fee Breakdown */}
        <div>
          <div className="pg-card p-5 sticky top-20 space-y-3">
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-primary" /> Transparent Fee Summary
            </h2>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Project Posting</span>
                <span className="font-bold text-emerald-500">Free</span>
              </div>
              {upgradeLines.filter((l) => l.active).map((l) => (
                <div key={l.key} className="flex justify-between">
                  <span className="text-muted-foreground">{l.label}</span>
                  <span className="font-bold tabular-nums">{formatCurrency(l.fee, currency)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-border text-sm">
                <span className="font-bold">Total Due Now</span>
                <span className="font-extrabold tabular-nums text-primary">
                  {formatCurrency(totalUpgradeFee, currency)}
                </span>
              </div>
            </div>
            <div className="rounded-lg bg-muted/50 p-2.5 text-[11px] text-muted-foreground">
              Milestone escrow client fee is <span className="font-bold text-foreground">{fees?.clientFeePct ?? 3}%</span> when you fund a milestone. Always shown before payment.
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? "Publishing..." : totalUpgradeFee > 0 ? `Post & Pay ${formatCurrency(totalUpgradeFee, currency)}` : "Post Project Free"}
            </button>
          </div>
        </div>
      </form>
    </FreelanceShell>
  );
}
