import React, { useState, useEffect } from "react";
import { Building2, Save, ShieldAlert, CheckCircle2, Lock, Loader2, RefreshCw } from "lucide-react";

export default function AdminManualBank({
  currentUserEmail,
}: {
  currentUserEmail: string;
}) {
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const ADMIN_AUTHORIZED = "gaway8283@gmail.com";
  const isAuthorized = currentUserEmail.toLowerCase() === ADMIN_AUTHORIZED;

  const fetchSettings = () => {
    setLoading(true);
    fetch("/api/admin/payments/manual", {
      headers: { "x-user-email": currentUserEmail },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) {
          setBankName(data.settings.bank_name || "");
          setAccountNumber(data.settings.account_number || "");
          setAccountName(data.settings.account_name || "");
          setInstructions(data.settings.instructions || "");
        }
      })
      .catch((err) => setResult({ type: "error", text: err.message }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSettings();
  }, [currentUserEmail]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorized) {
      setResult({
        type: "error",
        text: `Unauthorized: Only ${ADMIN_AUTHORIZED} can modify the manual payment account.`,
      });
      return;
    }

    setSaving(true);
    setResult(null);

    try {
      const res = await fetch("/api/admin/payments/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-email": currentUserEmail,
        },
        body: JSON.stringify({ bankName, accountNumber, accountName, instructions }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update manual payment settings");

      setResult({
        type: "success",
        text: "✓ Settings updated! Saved to database table manual_payment_settings and synchronized to runtime .env.",
      });
    } catch (err: any) {
      setResult({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-[#121416] border border-zinc-800 rounded-3xl p-6 shadow-xl space-y-6">
      <div className="flex items-start sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4 flex-wrap">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 mb-1">
            <Lock size={12} /> RESTRICTED · PHASE 2 (CRITICAL)
          </div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Building2 size={20} className="text-amber-400" />
            <span>Manual Bank Account Settings (DB + .env Sync)</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Only authorized administrator <strong className="text-amber-400">{ADMIN_AUTHORIZED}</strong> can change
            the bank account.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchSettings}
          className="text-xs text-zinc-400 hover:text-white px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-800/60 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {!isAuthorized && (
        <div className="p-4 bg-rose-950/30 border border-rose-500/30 rounded-2xl flex items-center gap-3 text-rose-300 text-xs">
          <ShieldAlert size={20} className="text-rose-400 shrink-0" />
          <div>
            <strong>Access Denied for {currentUserEmail || "current user"}</strong>
            <p className="text-[11px] text-rose-400/80 mt-0.5">
              Only primary administrator <code>{ADMIN_AUTHORIZED}</code> can edit Nigerian bank account details.
            </p>
          </div>
        </div>
      )}

      {result && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold border flex items-start gap-2.5 ${
            result.type === "success"
              ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/30"
              : "bg-rose-950/40 text-rose-300 border-rose-500/30"
          }`}
        >
          {result.type === "success" ? (
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert size={16} className="text-rose-400 shrink-0 mt-0.5" />
          )}
          <span>{result.text}</span>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-zinc-400 text-xs flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin text-amber-400" />
          <span>Reading manual bank settings from database...</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 max-w-lg text-xs">
          <div>
            <label className="block font-bold text-zinc-300 mb-1.5">Bank Name</label>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              disabled={!isAuthorized || saving}
              placeholder="e.g. Moniepoint MFB"
              className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-zinc-300 mb-1.5">Account Number (10 Digits)</label>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              disabled={!isAuthorized || saving}
              placeholder="e.g. 6512348901"
              className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 font-mono tracking-wider disabled:opacity-50"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-zinc-300 mb-1.5">Account Name / Beneficiary</label>
            <input
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              disabled={!isAuthorized || saving}
              placeholder="e.g. TaskNest Global NG"
              className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-zinc-300 mb-1.5">Transfer Instructions</label>
            <textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              disabled={!isAuthorized || saving}
              className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={!isAuthorized || saving}
            className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-black font-extrabold text-xs py-3 rounded-xl transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            <span>Save Changes to Database & Runtime .env</span>
          </button>
        </form>
      )}
    </div>
  );
}
