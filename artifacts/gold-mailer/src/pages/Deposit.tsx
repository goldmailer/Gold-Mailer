import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSubmitDeposit, getGetTransactionsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Copy, Check, ShieldCheck, Wallet, Banknote, CreditCard, Sparkles, Upload, Image as ImageIcon, Eye, X, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useLiveCurrency, getLiveUsdToNgnRate } from "@/lib/currency";
import { useLanguage } from "@/i18n/LanguageContext";

const WORLDWIDE_BANK_DETAILS = {
  bankName: "Sterling",
  accountName: "MFY/korapay-SPO-CHECKOUT",
  accountNumber: "5294935765",
};

export default function Deposit() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const userCountry = user?.country || "US";
  const { rate, currencyCode, currencySymbol, convert } = useLiveCurrency(userCountry);

  const isNigeria =
    user?.country?.toUpperCase() === "NG" ||
    Boolean(user?.phone && user.phone.trim().startsWith("+234"));

  const [depositMethod, setDepositMethod] = useState<"bank" | "stripe" | "crypto">(
    "stripe"
  );

  const [amount, setAmount] = useState("");
  const [txId, setTxId] = useState("");
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [proofFileName, setProofFileName] = useState<string>("");
  const [proofPreviewModal, setProofPreviewModal] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleProofChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "File too large", description: "Proof screenshot must be under 10MB", variant: "destructive" });
      return;
    }
    setProofFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setProofImage(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const removeProof = () => {
    setProofImage(null);
    setProofFileName("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };
  const [copied, setCopied] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Stripe gateway state
  const [stripeAmount, setStripeAmount] = useState("10");
  const [stripeLoading, setStripeLoading] = useState(false);

  // Crypto gateway state
  const [cryptoAmount, setCryptoAmount] = useState("");
  const [cryptoCurrency, setCryptoCurrency] = useState("usd");
  const [cryptoLoading, setCryptoLoading] = useState(false);

  useEffect(() => {
    if (!isNigeria && depositMethod === "bank") {
      setDepositMethod("stripe");
    }
  }, [isNigeria, depositMethod]);

  // Verify Stripe Checkout return (?status=success&gateway=stripe&session_id=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");
    const gateway = params.get("gateway");
    const sessionId = params.get("session_id");

    if (gateway === "stripe" && status === "success" && sessionId) {
      fetch("/api/payments/stripe/verify-session", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data?.ok) {
            setSuccess(true);
            queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
            queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
            toast({
              title: "Stripe deposit confirmed!",
              description: "Your wallet balance has been updated.",
            });
          }
        })
        .catch(() => {});
    } else if (gateway === "stripe" && status === "cancelled") {
      toast({
        title: "Stripe checkout cancelled",
        description: "No charge was made to your card.",
        variant: "destructive",
      });
    }
  }, [queryClient, toast]);

  const liveNgnRate = getLiveUsdToNgnRate();

  const mutation = useSubmitDeposit({
    mutation: {
      onSuccess: () => {
        setSuccess(true);
        queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
      },
      onError: (err: any) =>
        toast({
          title: "Submission failed",
          description: err?.data?.error || err?.message || "Please try again",
          variant: "destructive",
        }),
    },
  });

  const copyValue = (value: string, key: string) => {
    navigator.clipboard.writeText(value);
    setCopied(key);
    const msg = typeof t === "function" ? t("deposit.copied") : "Copied to clipboard";
    toast({ title: msg || "Copied to clipboard" });
    setTimeout(() => setCopied(null), 2000);
  };

  const CopyButton = ({ value, id }: { value: string; id: string }) => {
    const copyLabel = typeof t === "function" ? t("deposit.copy") : "Copy";
    const copiedLabel = typeof t === "function" ? t("deposit.copied") : "Copied";
    return (
      <button
        type="button"
        onClick={() => copyValue(value, id)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/20 cursor-pointer"
      >
        {copied === id ? <Check size={12} /> : <Copy size={12} />}
        {copied === id ? copiedLabel || "Copied" : copyLabel || "Copy"}
      </button>
    );
  };

  const numericAmount = Number(amount) || 0;
  const numericStripeUsd = Number(stripeAmount) || 0;
  const stripeConversion = convert(numericStripeUsd);

  const createStripeCheckout = async () => {
    const value = Number(stripeAmount);
    if (!Number.isFinite(value) || value < 2) {
      toast({
        title: "Minimum Stripe deposit is $2",
        description: "Please enter at least $2.00 USD.",
        variant: "destructive",
      });
      return;
    }
    setStripeLoading(true);
    try {
      const response = await fetch("/api/payments/stripe/deposit", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to start Stripe Checkout");
      if (data.invoiceUrl) {
        window.location.href = data.invoiceUrl;
      } else {
        toast({
          title: "Stripe session created",
          description: "Proceed to complete your card payment.",
        });
      }
    } catch (error: any) {
      toast({ title: "Stripe unavailable", description: error.message, variant: "destructive" });
    } finally {
      setStripeLoading(false);
    }
  };

  const createCryptoInvoice = async () => {
    const value = Number(cryptoAmount);
    if (!Number.isFinite(value) || value < 5) {
      toast({
        title: "Minimum crypto deposit is $5",
        description: "NowPayments deposits must be at least $5 USD.",
        variant: "destructive",
      });
      return;
    }
    setCryptoLoading(true);
    try {
      const response = await fetch("/api/payments/nowpayments/deposit", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: value, currency: cryptoCurrency }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to create crypto checkout");
      if (data.invoiceUrl) window.open(data.invoiceUrl, "_blank", "noopener,noreferrer");
      toast({
        title: "NowPayments checkout ready",
        description: "Complete your crypto payment in the new tab. Your balance updates after confirmation.",
      });
    } catch (error: any) {
      toast({ title: "Payment unavailable", description: error.message, variant: "destructive" });
    } finally {
      setCryptoLoading(false);
    }
  };

  const submitManualBankDeposit = () => {
    if (!amount || numericAmount <= 0 || mutation.isPending) {
      toast({
        title: "Enter deposit amount",
        description: "Please enter the amount in ₦ you transferred.",
        variant: "destructive",
      });
      return;
    }
    const effectiveRate = liveNgnRate > 0 ? liveNgnRate : 1328.78;
    const usdAmount = Number((numericAmount / effectiveRate).toFixed(2)) || numericAmount;
    const reference =
      txId.trim() ||
      "BANK-NGN-" + numericAmount + "-" + Date.now().toString().slice(-6);

    mutation.mutate({
      data: {
        amount: usdAmount,
        transactionId: reference,
        txId: reference,
        proofImage: proofImage || undefined,
      } as any,
    });
  };

  const reset = () => {
    setSuccess(false);
    setAmount("");
    setTxId("");
    setProofImage(null);
    setProofFileName("");
  };

  if (success) {
    const submittedTitle = typeof t === "function" ? t("deposit.submittedTitle") : "Deposit Submitted";
    const submittedDesc = typeof t === "function" ? t("deposit.submittedDesc") : "Your deposit request has been received. Your wallet balance updates once confirmed.";
    const anotherBtn = typeof t === "function" ? t("deposit.another") : "Make Another Deposit";

    return (
      <div className="min-h-screen bg-background">
        <Sidebar />
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-16">
          <div className="rounded-3xl border border-border bg-card p-10 text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
              <Check size={32} className="text-emerald-300" />
            </div>
            <h2 className="mb-2 text-2xl font-black">{submittedTitle || "Deposit Submitted"}</h2>
            <p className="mb-6 text-muted-foreground">{submittedDesc || "Your deposit request has been received. Your wallet balance updates once confirmed."}</p>
            <Button onClick={reset} className="bg-primary text-primary-foreground font-bold">
              {anotherBtn || "Make Another Deposit"}
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="mx-auto max-w-4xl px-4 py-8 pt-16 sm:px-6 lg:py-12 lg:pl-72">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Wallet funding</p>
            <h1 className="mt-2 text-3xl font-black">Deposit funds</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              {isNigeria
                ? "Choose Bank Transfer, Stripe (Card / Apple Pay / Google Pay), or NowPayments Crypto."
                : "Fund your wallet securely via Stripe (Card / Apple Pay) or NowPayments Crypto."}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck size={14} /> Secure processing
          </div>
        </header>

        {/* Advertising Wallet Destination Banner */}
        <div className="mb-6 rounded-3xl border border-primary/30 bg-primary/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-primary/20 flex items-center justify-center text-primary shrink-0">
              <Wallet size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-primary">Destination: Advertising Wallet</span>
                <span className="rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-bold px-2 py-0.5">Automated Route</span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Every deposit is credited directly to your <strong className="text-foreground">Advertising Wallet</strong> balance, ready to post tasks, launch promotions, and fund campaigns.
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-primary/20 bg-background/60 px-4 py-2.5 sm:text-right shrink-0">
            <p className="text-[10px] uppercase font-bold text-muted-foreground">Advertising Balance</p>
            <p className="text-xl font-black text-[#00ff88] tabular-nums">
              ${Number((user as any)?.advertisingWallet ?? 0).toFixed(2)}
            </p>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <section className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {isNigeria && (
                <button
                  type="button"
                  onClick={() => setDepositMethod("bank")}
                  className={
                    "rounded-2xl border p-4 text-left transition-colors cursor-pointer " +
                    (depositMethod === "bank"
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/40")
                  }
                >
                  <p className="text-sm font-bold flex items-center gap-1.5">
                    <Banknote size={16} className="text-primary" /> Bank Transfer
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Direct Naira bank transfer</p>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDepositMethod("stripe")}
                className={
                  "rounded-2xl border p-4 text-left transition-colors cursor-pointer " +
                  (depositMethod === "stripe"
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-primary/40")
                }
              >
                <p className="text-sm font-bold flex items-center gap-1.5">
                  <CreditCard size={16} className="text-primary" /> Stripe
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Card, Apple Pay & Google Pay</p>
              </button>

              <button
                type="button"
                onClick={() => setDepositMethod("crypto")}
                className={
                  "rounded-2xl border p-4 text-left transition-colors cursor-pointer " +
                  (depositMethod === "crypto"
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-primary/40")
                }
              >
                <p className="text-sm font-bold">NowPayments Crypto</p>
                <p className="mt-1 text-xs text-muted-foreground">Crypto checkout · min $5</p>
              </button>
            </div>

            {depositMethod === "stripe" ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-indigo-400/25 bg-indigo-500/10 p-4">
                  <p className="font-semibold flex items-center gap-2">
                    <CreditCard size={16} className="text-primary" /> Stripe Instant Checkout (Minimum $2)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Pay securely with Visa, Mastercard, Apple Pay, or Google Pay via Stripe. Your wallet is credited automatically upon payment completion.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold">Amount (USD)</label>
                  <Input
                    type="number"
                    min="2"
                    step="0.01"
                    value={stripeAmount}
                    onChange={(event) => setStripeAmount(event.target.value)}
                    placeholder="Amount in USD (min $2)"
                  />
                  {stripeConversion.currencyCode !== "USD" && (
                    <p className="mt-1.5 text-xs font-semibold text-primary flex items-center gap-1">
                      <Sparkles size={12} />
                      ≈ {stripeConversion.symbol}{stripeConversion.formatted} {stripeConversion.currencyCode} (Live Rate: 1 USD = {stripeConversion.symbol}{stripeConversion.rate.toLocaleString()})
                    </p>
                  )}
                  {numericStripeUsd > 0 && (
                    <div className="mt-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
                      <div className="flex justify-between text-muted-foreground">
                        <span>Deposit amount</span>
                        <span className="font-mono font-semibold text-foreground">${numericStripeUsd.toFixed(2)} USD</span>
                      </div>
                      <div className="flex justify-between text-amber-400">
                        <span>Deposit fee</span>
                        <span className="font-mono font-semibold">+${(numericStripeUsd * 0.03).toFixed(2)} USD</span>
                      </div>
                      <div className="flex justify-between border-t border-border/60 pt-1 font-bold text-white">
                        <span>Total to pay</span>
                        <span className="font-mono">${(numericStripeUsd * 1.03).toFixed(2)} USD</span>
                      </div>
                      <div className="flex justify-between text-xs text-[#00ff88] font-bold pt-0.5">
                        <span>Credited to Advertising Wallet</span>
                        <span className="font-mono">${numericStripeUsd.toFixed(2)} USD</span>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  onClick={createStripeCheckout}
                  disabled={stripeLoading}
                  className="w-full bg-primary font-bold text-primary-foreground"
                >
                  {stripeLoading ? "Redirecting to Stripe..." : "Continue with Stripe Checkout"}
                </Button>
              </div>
            ) : depositMethod === "crypto" ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-sky-400/20 bg-sky-400/5 p-4">
                  <p className="font-semibold">NowPayments Crypto Checkout (Minimum $5)</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Instant crypto invoice via NowPayments. Minimum deposit is $5.00 USD (deposit fee applies, e.g. $0.15 fee on $5.00 deposit, Total: $5.15).
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
                  <Input
                    type="number"
                    min="5"
                    step="0.01"
                    value={cryptoAmount}
                    onChange={(event) => setCryptoAmount(event.target.value)}
                    placeholder="Amount in USD (min $5)"
                  />
                  <select
                    value={cryptoCurrency}
                    onChange={(event) => setCryptoCurrency(event.target.value)}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none"
                  >
                    <option value="usd">Choose crypto at checkout</option>
                    <option value="btc">Bitcoin (BTC)</option>
                    <option value="eth">Ethereum (ETH)</option>
                    <option value="usdttrc20">USDT (TRC20)</option>
                    <option value="ltc">Litecoin (LTC)</option>
                  </select>
                </div>

                {Number(cryptoAmount) > 0 && (
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Deposit amount</span>
                      <span className="font-mono font-semibold text-foreground">${Number(cryptoAmount).toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between text-amber-400">
                      <span>Deposit fee</span>
                      <span className="font-mono font-semibold">+${(Number(cryptoAmount) * 0.03).toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-1 font-bold text-white">
                      <span>Total to pay</span>
                      <span className="font-mono">${(Number(cryptoAmount) * 1.03).toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between text-xs text-[#00ff88] font-bold pt-0.5">
                      <span>Credited to Advertising Wallet</span>
                      <span className="font-mono">${Number(cryptoAmount).toFixed(2)} USD</span>
                    </div>
                  </div>
                )}

                <Button
                  onClick={createCryptoInvoice}
                  disabled={cryptoLoading}
                  className="w-full bg-primary font-bold text-primary-foreground"
                >
                  {cryptoLoading ? "Creating checkout..." : "Continue to NowPayments"}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-border bg-background/50 p-4 space-y-2.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Bank</span>
                    <b className="text-foreground">{WORLDWIDE_BANK_DETAILS.bankName}</b>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Account name</span>
                    <b className="text-foreground text-right">{WORLDWIDE_BANK_DETAILS.accountName}</b>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-primary/25 bg-primary/10 p-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Account number</p>
                      <p className="font-mono text-lg font-black text-primary">
                        {WORLDWIDE_BANK_DETAILS.accountNumber}
                      </p>
                    </div>
                    <CopyButton value={WORLDWIDE_BANK_DETAILS.accountNumber} id="sterling-account" />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">Amount (₦)</label>
                  <Input
                    type="number"
                    min="100"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="Enter amount in ₦"
                  />
                  {numericAmount > 0 && (
                    <div className="mt-2 space-y-2">
                      <p className="text-xs text-primary font-semibold">
                        ≈ ${(numericAmount / liveNgnRate).toFixed(2)} USD (Live Rate: ₦{Math.round(liveNgnRate).toLocaleString()} / USD)
                      </p>
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Deposit amount</span>
                          <span className="font-mono font-semibold text-foreground">${(numericAmount / liveNgnRate).toFixed(2)} USD</span>
                        </div>
                        <div className="flex justify-between text-amber-400">
                          <span>Deposit fee</span>
                          <span className="font-mono font-semibold">+${((numericAmount / liveNgnRate) * 0.03).toFixed(2)} USD</span>
                        </div>
                        <div className="flex justify-between border-t border-border/60 pt-1 font-bold text-white">
                          <span>Total to pay</span>
                          <span className="font-mono">${((numericAmount / liveNgnRate) * 1.03).toFixed(2)} USD</span>
                        </div>
                        <div className="flex justify-between text-xs text-[#00ff88] font-bold pt-0.5">
                          <span>Credited to Advertising Wallet</span>
                          <span className="font-mono">${(numericAmount / liveNgnRate).toFixed(2)} USD</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-xs font-medium text-muted-foreground">
                    Payment Reference / Sender Name (Optional)
                  </label>
                  <Input
                    value={txId}
                    onChange={(event) => setTxId(event.target.value)}
                    placeholder="Optional receipt reference or sender name"
                  />
                </div>

                {/* Proof screenshot feed for Worldwide manual deposit */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-foreground">
                      Payment Proof Screenshot (Transfer Receipt)
                    </label>
                    <span className="text-[11px] text-muted-foreground">Upload screenshot</span>
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleProofChange}
                    className="hidden"
                    id="worldwide-deposit-proof-input"
                  />

                  {!proofImage ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-border hover:border-primary/50 bg-background/40 hover:bg-primary/5 rounded-2xl p-4 text-center cursor-pointer transition group"
                    >
                      <div className="w-10 h-10 mx-auto mb-2 rounded-xl bg-primary/10 group-hover:bg-primary/20 flex items-center justify-center text-primary transition">
                        <Upload size={18} />
                      </div>
                      <p className="text-xs font-semibold text-foreground">
                        Click or tap to upload transfer screenshot
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Upload bank transfer receipt or debit alert (PNG, JPG, Max 10MB)
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          onClick={() => setProofPreviewModal(proofImage)}
                          className="w-12 h-12 rounded-xl overflow-hidden border border-primary/40 shrink-0 cursor-pointer relative group"
                        >
                          <img
                            src={proofImage}
                            alt="Payment receipt proof"
                            className="w-full h-full object-cover group-hover:scale-110 transition"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                            <Eye size={14} className="text-white" />
                          </div>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground truncate">
                            {proofFileName || "Transfer_Proof.jpg"}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                              <Check size={10} /> Screenshot Attached
                            </span>
                            <button
                              type="button"
                              onClick={() => setProofPreviewModal(proofImage)}
                              className="text-[11px] text-primary hover:underline font-medium cursor-pointer"
                            >
                              Preview
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                        >
                          Change
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={removeProof}
                          className="h-8 px-2 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  className="w-full bg-primary font-bold text-primary-foreground"
                  onClick={submitManualBankDeposit}
                  disabled={!amount || numericAmount <= 0 || mutation.isPending}
                >
                  {mutation.isPending ? "Submitting..." : "I've sent payment"}
                </Button>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            <div className="rounded-3xl border border-border bg-card p-6">
              <div className="flex items-center gap-3">
                <Wallet className="text-primary" size={20} />
                <h2 className="font-bold">Before you deposit</h2>
              </div>
              <ul className="mt-5 space-y-4 text-sm text-muted-foreground">
                <li>Use an account, card, or wallet you control.</li>
                <li>Every deposit is credited directly to your Advertising Wallet balance.</li>
                <li>A deposit fee applies to deposits (e.g. on a $5 deposit, fee is $0.15 for a total of $5.15).</li>
                <li>Stripe deposits are credited automatically after checkout.</li>
                <li>Keep your payment confirmation until approval.</li>
                <li>All balances are securely maintained in USD.</li>
              </ul>
            </div>

            <div className="rounded-3xl border border-border/80 bg-background/40 p-6">
              <p className="text-sm font-bold">Need help?</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Stripe and NowPayments deposits are processed automatically. Manual bank transfers are reviewed by the Task Nest team.
              </p>
            </div>
          </aside>
        </div>
      </main>

      {/* Proof Preview Modal */}
      {proofPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setProofPreviewModal(null)}>
          <div className="relative max-w-xl w-full bg-[#121620] border border-slate-800 rounded-2xl p-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
              <h3 className="font-bold text-white text-sm">Payment Proof Screenshot</h3>
              <button onClick={() => setProofPreviewModal(null)} className="text-slate-400 hover:text-white p-1 rounded-lg">
                <X size={18} />
              </button>
            </div>
            <img src={proofPreviewModal} alt="Payment proof" className="w-full max-h-[75vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
}
