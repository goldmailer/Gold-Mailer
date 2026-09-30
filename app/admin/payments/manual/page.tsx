"use client";

import React, { useState, useEffect } from "react";

export default function AdminManualPaymentPage() {
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [adminEmail, setAdminEmail] = useState("gaway8283@gmail.com");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/payments/manual", {
      headers: { "x-user-email": adminEmail },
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
      .catch((err) => {
        setStatusMessage({ type: "error", text: "Failed to load current bank settings: " + err.message });
      })
      .finally(() => setLoading(false));
  }, [adminEmail]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/admin/payments/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-email": adminEmail,
        },
        body: JSON.stringify({ bankName, accountNumber, accountName, instructions }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update manual payment details");
      }

      setStatusMessage({
        type: "success",
        text: "✓ Settings updated! Saved to database table manual_payment_settings and synchronized to runtime .env.",
      });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0d0e] text-zinc-100 p-6 flex justify-center">
      <div className="max-w-xl w-full bg-[#141618] border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-6">
        <div className="border-b border-zinc-800 pb-4">
          <div className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 mb-2">
            CRITICAL SETTING · PHASE 2
          </div>
          <h1 className="text-xl font-black text-white">Manual Payment Account Manager</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Configure the Nigerian Bank Account shown to users on <code className="text-zinc-200">/deposit/manual</code>.
            Only authorized administrator <strong className="text-amber-400">gaway8283@gmail.com</strong> can update this.
          </p>
        </div>

        {statusMessage && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold border ${
              statusMessage.type === "success"
                ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/30"
                : "bg-rose-950/40 text-rose-300 border-rose-500/30"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {loading ? (
          <div className="text-center py-10 text-zinc-400 text-sm">Loading current settings from DB...</div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-zinc-300 mb-1">Admin Verification Email</label>
              <input
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full bg-[#1c1f22] border border-zinc-700 rounded-xl px-3 py-2 text-zinc-200 focus:outline-none focus:border-amber-400"
                required
              />
              <span className="text-[10px] text-zinc-500">Must be gaway8283@gmail.com to permit updates.</span>
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1">Bank Name</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. Moniepoint MFB, Kuda Bank, OPay, GTBank"
                className="w-full bg-[#1c1f22] border border-zinc-700 rounded-xl px-3 py-2 text-zinc-200 focus:outline-none focus:border-amber-400"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1">Account Number</label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="10-digit NUBAN number"
                className="w-full bg-[#1c1f22] border border-zinc-700 rounded-xl px-3 py-2 text-zinc-200 focus:outline-none focus:border-amber-400 font-mono tracking-wider"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1">Account Name / Beneficiary</label>
              <input
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="e.g. TaskNest Global NG / Verified Merchant"
                className="w-full bg-[#1c1f22] border border-zinc-700 rounded-xl px-3 py-2 text-zinc-200 focus:outline-none focus:border-amber-400"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1">Payment Instructions</label>
              <textarea
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                rows={3}
                className="w-full bg-[#1c1f22] border border-zinc-700 rounded-xl px-3 py-2 text-zinc-200 focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-extrabold text-sm py-2.5 rounded-xl transition shadow-lg shadow-amber-500/20 disabled:opacity-50"
            >
              {saving ? "Saving to Database & .env..." : "Save Bank Account (DB + .env)"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
