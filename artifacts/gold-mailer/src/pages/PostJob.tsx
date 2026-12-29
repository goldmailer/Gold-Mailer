import React, { useState } from "react";
import { useLocation } from "wouter";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { COMMON_CURRENCIES, FREELANCE_CATEGORIES, pgFetch } from "@/lib/paygigs-api";

export default function PostJob() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(FREELANCE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [skills, setSkills] = useState("");
  const [budget, setBudget] = useState("");
  const [currency, setCurrency] = useState(user?.preferredCurrency || "USD");
  const [deadline, setDeadline] = useState("");
  const [attachments, setAttachments] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await pgFetch("/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          category,
          description: description.trim(),
          skills: skills.split(",").map((s) => s.trim()).filter(Boolean),
          budget: Number(budget),
          currency,
          deadline: deadline || undefined,
          attachments: attachments.split("\n").map((s) => s.trim()).filter(Boolean),
        }),
      });
      setLocation(`/jobs/${res.job?.id || ""}`);
    } catch (err: any) {
      setError(err.message || "Failed to post job.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Post a Freelance Job"
      subtitle="Larger project work paid in normal currency. For quick social media actions, use Post a Task."
    >
      <div className="max-w-2xl mx-auto">
        <form onSubmit={handleSubmit} className="pg-card p-5 sm:p-6 space-y-4">
          {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">{error}</div>}

          <div>
            <label className="block text-xs font-semibold mb-1">Job title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Design a modern logo and brand kit"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              >
                {FREELANCE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Deadline (optional)</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Description *</label>
            <textarea
              required
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain project goals, deliverables, and expectations..."
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Skills required (comma separated)</label>
            <input
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="Figma, Illustrator, Branding"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Budget *</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="150"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              >
                {COMMON_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Attachment links (one URL per line, optional)</label>
            <textarea
              rows={2}
              value={attachments}
              onChange={(e) => setAttachments(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Publishing Job..." : "Publish Freelance Job"}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
