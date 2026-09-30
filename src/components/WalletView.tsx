import React, { useState, useEffect } from "react";
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Building2,
  Coins,
  CheckCircle2,
  Copy,
  AlertTriangle,
  QrCode,
  Globe,
  Loader2,
} from "lucide-react";

interface ManualSettings {
  bank_name: string;
  account_number: string;
  account_name: string;
  instructions: string;
}

export default function WalletView({
  user,
  onUserUpdate,
}: {
  user: {
    id: number;
    email: string;
    firstName?: string;
    country: string;
    balance: number;
    coins: number;
    status: string;
  };
  onUserUpdate: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"deposit" | "withdraw">("deposit");
  const [selectedMethod, setSelectedMethod] = useState<"crypto" | "manual_ng">("crypto");
  const [depositAmount, setDepositAmount] = useState<string>("25.00");
  const [cryptoCurrency, setCryptoCurrency] = useState<string>("usdttrc20");
  const [cryptoInvoice, setCryptoInvoice] = useState<any>(null);
  const [manualSettings, setManualSettings] = useState<ManualSettings | null>(null);
  const [transferRef, setTransferRef] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Withdrawal state
  const [withdrawAmount, setWithdrawAmount] = useState<string>("20.00");
  const [withdrawMethod, setWithdrawMethod] = useState<"crypto" | "manual_ng">("crypto");
  const [withdrawAddress, setWithdrawAddress] = useState<string>("");
  const [withdrawBank, setWithdrawBank] = useState<string>("");

  const isNigeria = user.country.toUpperCase() === "NG";

  // Fetch Manual Bank details from DB via /api/deposit/manual
  useEffect(() => {
    fetch("/api/deposit/manual")
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) {
          setManualSettings(data.settings);
        }
      })
      .catch((err) => console.error("Error loading manual bank:", err));
  }, []);

  // Handle Crypto Deposit via NOWPayments
  const handleCreateCryptoPayment = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/deposit/crypto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(depositAmount),
          currency: cryptoCurrency,
          userId: user.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create crypto deposit");
      setCryptoInvoice(data.payment);
      setFeedback({
        type: "success",
        text: `NOWPayments invoice created! Please send ${data.payment.pay_amount} ${data.payment.pay_currency} to the address below.`,
      });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle Manual Bank Deposit Submission
  const handleSubmitManualTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/deposit/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(depositAmount),
          reference: transferRef,
          userId: user.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit manual transfer");
      setFeedback({
        type: "success",
        text: `Transfer submitted! Reference ${data.reference} logged. Funds will be verified and credited by admin.`,
      });
      setTransferRef("");
      onUserUpdate();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  // Handle Atomic Withdrawal (Phase 6)
  const handleExecuteWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          amount: parseFloat(withdrawAmount),
          method: withdrawMethod === "crypto" ? "nowpayments_crypto" : "bank_transfer_ng",
          address: withdrawAddress,
          bankName: withdrawMethod === "manual_ng" ? withdrawBank : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Withdrawal failed");
      setFeedback({
        type: "success",
        text: `Withdrawal of $${withdrawAmount} executed atomically! New balance: $${data.newBalance.toFixed(2)}.`,
      });
      setWithdrawAddress("");
      onUserUpdate();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Wallet Balance Hero Card */}
      <div className="bg-gradient-to-br from-zinc-900 via-zinc-900/90 to-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs uppercase tracking-wider font-bold text-zinc-400">TaskNest Balance</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  user.status === "active"
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20"
                    : "bg-amber-500/15 text-amber-400 border border-amber-500/20"
                }`}
              >
                {user.status === "active" ? "Verified" : user.status.toUpperCase()}
              </span>
            </div>
            <div className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              ${user.balance.toFixed(2)}
              <span className="text-zinc-500 text-sm font-medium ml-2">USD</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-400 mt-2">
              <span className="flex items-center gap-1 text-amber-400 font-semibold">
                <Coins size={14} /> {user.coins} Coins
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Globe size={13} className="text-zinc-500" /> Country:{" "}
                <strong className={isNigeria ? "text-emerald-400" : "text-sky-400"}>
                  {user.country} {isNigeria ? "(Nigeria)" : "(Global)"}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setActiveTab("deposit")}
              className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition ${
                activeTab === "deposit"
                  ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/20 font-black"
                  : "bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
              }`}
            >
              <ArrowDownLeft size={16} /> Deposit
            </button>
            <button
              onClick={() => setActiveTab("withdraw")}
              className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition ${
                activeTab === "withdraw"
                  ? "bg-amber-500 text-black shadow-lg shadow-amber-500/20 font-black"
                  : "bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
              }`}
            >
              <ArrowUpRight size={16} /> Withdraw
            </button>
          </div>
        </div>

        {/* Phase 1 Security Guarantee Banner */}
        <div className="mt-5 pt-4 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-400 flex-wrap gap-2">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck size={14} />
            <span className="font-semibold">Secured Payment Gateways (Phase 1 Compliance):</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-300">
            <span className="bg-zinc-800/80 px-2 py-0.5 rounded text-[10px] font-mono border border-zinc-700">
              NOWPayments (Global Crypto)
            </span>
            {isNigeria && (
              <span className="bg-emerald-950/40 text-emerald-300 px-2 py-0.5 rounded text-[10px] font-mono border border-emerald-500/30">
                Manual Bank (NG Only)
              </span>
            )}
            <span className="text-zinc-500 text-[10px] italic">
              [Stripe, PayPal, Paystack, Flutterwave permanently deleted]
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold border flex items-start gap-2.5 ${
            feedback.type === "success"
              ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/30"
              : "bg-rose-950/40 text-rose-300 border-rose-500/30"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle size={16} className="text-rose-400 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Container */}
      <div className="bg-[#121416] border border-zinc-800 rounded-3xl p-6 shadow-xl space-y-6">
        {activeTab === "deposit" ? (
          <div>
            <div className="mb-5">
              <h2 className="text-lg font-bold text-white">Select Deposit Method</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Choose your preferred payment gateway. Instant automated crediting.
              </p>
            </div>

            {/* Gateway Selector (ONLY Option A & Option B) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
              {/* Option A: NOWPayments Crypto */}
              <button
                type="button"
                onClick={() => setSelectedMethod("crypto")}
                className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden ${
                  selectedMethod === "crypto"
                    ? "bg-zinc-800/90 border-emerald-500/60 shadow-lg shadow-emerald-500/10"
                    : "bg-zinc-900/60 border-zinc-800 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                    <Coins size={18} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    Option A · Global
                  </span>
                </div>
                <h3 className="font-bold text-sm text-white">Crypto (NOWPayments)</h3>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  USDT (TRC20/ERC20), BTC, ETH, SOL, LTC. Instant automated blockchain verification.
                </p>
              </button>

              {/* Option B: Manual Bank Transfer (Nigeria ONLY) */}
              {isNigeria ? (
                <button
                  type="button"
                  onClick={() => setSelectedMethod("manual_ng")}
                  className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden ${
                    selectedMethod === "manual_ng"
                      ? "bg-zinc-800/90 border-emerald-500/60 shadow-lg shadow-emerald-500/10"
                      : "bg-zinc-900/60 border-zinc-800 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                      <Building2 size={18} />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">
                      Option B · Nigeria
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-white">Manual Bank Transfer</h3>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                    Direct local transfer to verified Nigerian bank account. Dynamic from DB.
                  </p>
                </button>
              ) : (
                <div className="p-4 rounded-2xl border border-zinc-800/40 bg-zinc-900/20 opacity-50 flex flex-col justify-center">
                  <p className="text-xs font-semibold text-zinc-500">Manual Bank Transfer is restricted to Nigeria.</p>
                  <p className="text-[10px] text-zinc-600 mt-1">Global members use Option A (NOWPayments Crypto).</p>
                </div>
              )}
            </div>

            {/* Deposit Forms */}
            {selectedMethod === "crypto" ? (
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-zinc-300 mb-1.5">Amount (USD)</label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-zinc-500 text-xs font-bold">$</span>
                      <input
                        type="number"
                        min="5"
                        step="1"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl pl-7 pr-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-300 mb-1.5">Cryptocurrency</label>
                    <select
                      value={cryptoCurrency}
                      onChange={(e) => setCryptoCurrency(e.target.value)}
                      className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
                    >
                      <option value="usdttrc20">USDT (TRC20 - Zero/Low Fee)</option>
                      <option value="usdterc20">USDT (ERC20)</option>
                      <option value="btc">Bitcoin (BTC)</option>
                      <option value="eth">Ethereum (ETH)</option>
                      <option value="sol">Solana (SOL)</option>
                      <option value="ltc">Litecoin (LTC)</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCreateCryptoPayment}
                  disabled={loading}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs py-3 rounded-xl transition shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : <Coins size={16} />}
                  <span>Generate NOWPayments Deposit Invoice</span>
                </button>

                {cryptoInvoice && (
                  <div className="mt-4 p-4 bg-zinc-950 border border-emerald-500/30 rounded-xl space-y-3 font-mono text-xs">
                    <div className="flex items-center justify-between text-zinc-400 border-b border-zinc-800 pb-2">
                      <span className="text-emerald-400 font-bold flex items-center gap-1">
                        <QrCode size={14} /> NOWPayments Invoice
                      </span>
                      <span>ID: {cryptoInvoice.payment_id}</span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-zinc-500">Send Exactly:</span>
                      <span className="text-sm font-bold text-white">
                        {cryptoInvoice.pay_amount} {cryptoInvoice.pay_currency}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-500">To Deposit Address:</span>
                      <div className="flex items-center gap-2 bg-[#181a1d] p-2.5 rounded-lg border border-zinc-700">
                        <span className="text-xs text-emerald-300 break-all select-all flex-1">
                          {cryptoInvoice.pay_address}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(cryptoInvoice.pay_address)}
                          className="text-zinc-400 hover:text-white px-2 py-1 rounded bg-zinc-800"
                        >
                          {copied ? "Copied!" : <Copy size={13} />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Option B: Manual Bank Transfer (Nigeria Only - Dynamic From DB!) */
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 space-y-5">
                <div className="p-4 bg-emerald-950/20 border border-emerald-500/30 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 size={15} /> Official Bank Account (Database Synced)
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono">table: manual_payment_settings</span>
                  </div>

                  {manualSettings ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                      <div className="bg-zinc-950/80 p-3 rounded-lg border border-zinc-800">
                        <span className="text-[10px] text-zinc-500 block">Bank Name:</span>
                        <strong className="text-white text-sm">{manualSettings.bank_name}</strong>
                      </div>
                      <div className="bg-zinc-950/80 p-3 rounded-lg border border-zinc-800 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-zinc-500 block">Account Number:</span>
                          <strong className="text-amber-400 font-mono text-base">
                            {manualSettings.account_number}
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(manualSettings.account_number)}
                          className="text-zinc-400 hover:text-white p-1"
                        >
                          <Copy size={14} />
                        </button>
                      </div>
                      <div className="bg-zinc-950/80 p-3 rounded-lg border border-zinc-800">
                        <span className="text-[10px] text-zinc-500 block">Account Name:</span>
                        <strong className="text-white text-xs">{manualSettings.account_name}</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 text-center text-xs text-zinc-400">Loading bank details from database...</div>
                  )}

                  <p className="text-[11px] text-zinc-400 leading-snug">
                    {manualSettings?.instructions ||
                      "Transfer exact amount and upload your transaction receipt/reference below."}
                  </p>
                </div>

                {/* Proof Submission Form */}
                <form onSubmit={handleSubmitManualTransfer} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-zinc-300 mb-1.5">Amount Sent (USD)</label>
                      <input
                        type="number"
                        min="5"
                        step="1"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                        Bank Transfer Reference / Session ID
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 09026723049103948"
                        value={transferRef}
                        onChange={(e) => setTransferRef(e.target.value)}
                        className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400 font-mono"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs py-3 rounded-xl transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    <span>Submit Transfer Proof for Verification</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        ) : (
          /* WITHDRAWAL TAB (Atomic Transaction with Rollback Protection - Phase 6) */
          <div>
            <div className="mb-5">
              <h2 className="text-lg font-bold text-white">Withdrawal (ACID Atomic Protected)</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Withdrawals use atomic balance verification and instant rollback on failure to prevent overdraft.
              </p>
            </div>

            <form onSubmit={handleExecuteWithdrawal} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">Withdrawal Method</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setWithdrawMethod("crypto")}
                    className={`p-3 rounded-xl border text-xs font-bold transition ${
                      withdrawMethod === "crypto"
                        ? "bg-zinc-800 border-emerald-500 text-white"
                        : "bg-zinc-900 border-zinc-800 text-zinc-400"
                    }`}
                  >
                    NOWPayments Crypto
                  </button>
                  {isNigeria ? (
                    <button
                      type="button"
                      onClick={() => setWithdrawMethod("manual_ng")}
                      className={`p-3 rounded-xl border text-xs font-bold transition ${
                        withdrawMethod === "manual_ng"
                          ? "bg-zinc-800 border-amber-500 text-white"
                          : "bg-zinc-900 border-zinc-800 text-zinc-400"
                      }`}
                    >
                      Nigerian Bank Transfer
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl border border-zinc-800/40 text-[11px] text-zinc-600 flex items-center justify-center">
                      NG Bank (Nigeria Only)
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">Amount (USD)</label>
                <input
                  type="number"
                  min="5"
                  max={user.balance}
                  step="0.01"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                  required
                />
                <span className="text-[11px] text-zinc-500 mt-1 block">
                  Available: <strong>${user.balance.toFixed(2)}</strong>
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                  {withdrawMethod === "crypto" ? "Destination Crypto Wallet Address" : "Account Number (10 Digits)"}
                </label>
                <input
                  type="text"
                  placeholder={
                    withdrawMethod === "crypto"
                      ? "e.g. USDT (TRC20) address: TX7N2k..."
                      : "e.g. 0123456789"
                  }
                  value={withdrawAddress}
                  onChange={(e) => setWithdrawAddress(e.target.value)}
                  className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400 font-mono"
                  required
                />
              </div>

              {withdrawMethod === "manual_ng" && (
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1.5">Recipient Bank Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Access Bank, Zenith, Kuda, GTBank"
                    value={withdrawBank}
                    onChange={(e) => setWithdrawBank(e.target.value)}
                    className="w-full bg-[#181a1d] border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || user.balance < parseFloat(withdrawAmount || "0")}
                className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-black font-extrabold text-xs py-3 rounded-xl transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <ArrowUpRight size={16} />}
                <span>Execute Atomic Withdrawal</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
