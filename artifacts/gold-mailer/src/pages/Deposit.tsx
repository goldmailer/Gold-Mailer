import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetTransactionsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Check,
  ShieldCheck,
  Wallet,
  CreditCard,
  Loader2,
  ArrowRight,
  Lock,
  Landmark,
} from "lucide-react";

interface PaymentConfig {
  countryCode: string;
  isPaystackSupported: boolean;
  supportedCountries: string[];
  depositGateway: "paystack" | "paystack_card";
  payoutGateway: "paystack" | "nowpayments";
  paystackConfigured: boolean;
  currency: string;
  currencySymbol: string;
  minDepositNgn: number;
  minDepositUsd: number;
  minDepositLocal: number;
  ngnPerUsd: number;
  localPerUsd: number;
  depositFeeRate: number;
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function Deposit() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [verifyingCallback, setVerifyingCallback] = useState(false);
  const [verifiedDeposit, setVerifiedDeposit] = useState<{
    reference: string;
    usdGross: number;
    usdNet: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const countryParam = user?.country ? `?country=${encodeURIComponent(user.country)}` : "";
    fetch(`/api/payments/config${countryParam}`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setConfig(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.country]);

  // Auto-verify when redirected back from Paystack checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("reference") || params.get("trxref");
    if (!ref) return;

    setVerifyingCallback(true);
    fetch("/api/payments/paystack/verify", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ reference: ref }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Verification failed");
        setVerifiedDeposit({
          reference: ref,
          usdGross: Number(data.usdGross || 0),
          usdNet: Number(data.usdNet || 0),
        });
        toast({
          title: "Deposit Confirmed",
          description: `$${Number(data.usdNet || 0).toFixed(2)} USD credited to your Advertising Wallet.`,
        });
        queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        refreshUser();
      })
      .catch((err: any) => {
        toast({
          title: "Payment Verification",
          description: err?.message || "Could not verify payment yet.",
          variant: "destructive",
        });
      })
      .finally(() => {
        setVerifyingCallback(false);
        window.history.replaceState({}, "", window.location.pathname);
      });
  }, [queryClient, refreshUser, toast]);

  const isSupported = config?.isPaystackSupported ?? (!user?.country || user.country.toUpperCase() === "NG");
  const localCurrency = config?.currency || (isSupported ? "NGN" : "USD");
  const symbol = config?.currencySymbol || (localCurrency === "NGN" ? "₦" : "$");
  const feeRate = config?.depositFeeRate ?? 0.03;
  const localPerUsd = config?.localPerUsd || config?.ngnPerUsd || 1328.78;
  const ngnRate = config?.ngnPerUsd || 1328.78;
  const minUsd = config?.minDepositUsd ?? Number((1000 / ngnRate).toFixed(2));
  const minLocal = config?.minDepositLocal ?? (localCurrency === "NGN" ? 1000 : Math.ceil(minUsd * localPerUsd));

  const numericInput = Number(amountInput) || 0;
  const usdGross = isSupported
    ? Number((numericInput / localPerUsd).toFixed(2))
    : Number(numericInput.toFixed(2));
  const usdFee = Number((usdGross * feeRate).toFixed(2));
  const usdNet = Number((usdGross - usdFee).toFixed(2));
  const localFee = Number((numericInput * feeRate).toFixed(2));
  const localNet = Number((numericInput - localFee).toFixed(2));

  const belowMinimum = isSupported
    ? numericInput < minLocal
    : usdGross < minUsd && usdGross * ngnRate + 1 < 1000;

  const startPaystackCheckout = async () => {
    if (!Number.isFinite(numericInput) || numericInput <= 0) {
      toast({
        title: "Enter deposit amount",
        description: isSupported
          ? `Minimum deposit is ${symbol}${minLocal.toLocaleString()} ${localCurrency}.`
          : `Minimum card deposit is $${minUsd.toFixed(2)} USD (≈ ₦1,000).`,
        variant: "destructive",
      });
      return;
    }

    if (belowMinimum) {
      toast({
        title: "Below minimum deposit",
        description: isSupported
          ? `Minimum deposit is ${symbol}${minLocal.toLocaleString()} ${localCurrency}.`
          : `Minimum card deposit is $${minUsd.toFixed(2)} USD (equivalent to ₦1,000).`,
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/paystack/deposit", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          amount: numericInput,
          inputCurrency: isSupported ? localCurrency : "USD",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to start Paystack checkout");

      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      } else {
        throw new Error("Paystack did not return a checkout URL");
      }
    } catch (err: any) {
      toast({
        title: "Checkout Error",
        description: err?.message || "Failed to initialize Paystack checkout",
        variant: "destructive",
      });
      setSubmitting(false);
    }
  };

  if (verifyingCallback) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Sidebar />
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-16 lg:pl-72">
          <div className="rounded-3xl border border-border bg-card p-10 text-center w-full">
            <Loader2 size={36} className="mx-auto mb-4 animate-spin text-primary" />
            <h2 className="text-xl font-black">Verifying Paystack Payment...</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Please wait while we confirm your transaction and credit your Advertising Wallet.
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (verifiedDeposit) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Sidebar />
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-16 lg:pl-72">
          <div className="rounded-3xl border border-emerald-500/30 bg-card p-10 text-center w-full">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
              <Check size={32} className="text-emerald-400" />
            </div>
            <h2 className="mb-2 text-2xl font-black">Deposit Confirmed</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              <strong className="text-emerald-400">${verifiedDeposit.usdNet.toFixed(2)} USD</strong> has been credited to your Advertising Wallet.
            </p>
            <p className="mb-6 font-mono text-xs text-muted-foreground">
              Reference: {verifiedDeposit.reference}
            </p>
            <Button
              onClick={() => {
                setVerifiedDeposit(null);
                setAmountInput("");
              }}
              className="bg-primary text-primary-foreground font-bold"
            >
              Make Another Deposit
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const quickPresets = isSupported
    ? localCurrency === "NGN"
      ? [1000, 2500, 5000, 10000]
      : [minLocal, minLocal * 2, minLocal * 5, minLocal * 10]
    : [Math.max(1, Math.ceil(minUsd)), 5, 10, 25];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="mx-auto max-w-4xl px-4 py-8 pt-16 sm:px-6 lg:py-12 lg:pl-72">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Wallet funding</p>
            <h1 className="mt-2 text-3xl font-black">Deposit funds</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              {isSupported
                ? `Pay securely with Paystack Checkout (Card, Bank Transfer, USSD, or Mobile Money). Minimum deposit is ${symbol}${minLocal.toLocaleString()} ${localCurrency}.`
                : `Pay securely using Paystack International Card Checkout (Visa / Mastercard). Minimum deposit is $${minUsd.toFixed(2)} USD (≈ ₦1,000).`}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck size={14} /> Powered by Paystack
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
                <span className="text-xs font-black uppercase tracking-wider text-primary">
                  Destination: Advertising Wallet
                </span>
                <span className="rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-bold px-2 py-0.5">
                  Instant Credit
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Every verified Paystack payment is credited automatically to your{" "}
                <strong className="text-foreground">Advertising Wallet</strong> to post tasks and launch promotions.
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
          <section className="rounded-3xl border border-border bg-card p-6 space-y-6">
            {configLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 size={18} className="animate-spin text-primary" /> Loading Paystack checkout...
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 flex items-start gap-3">
                  {isSupported ? (
                    <Landmark size={20} className="text-primary shrink-0 mt-0.5" />
                  ) : (
                    <CreditCard size={20} className="text-primary shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-sm">
                        {isSupported ? "Paystack Checkout" : "Paystack Card Deposit Only"}
                      </p>
                      <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                        {config?.countryCode || "NG"} · {isSupported ? localCurrency : "CARD ONLY"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                      {isSupported
                        ? "Pay via Debit/Credit Card, Bank Transfer, USSD, Bank Account, or Mobile Money on Paystack's encrypted checkout."
                        : "Your region uses Paystack Card-only checkout. Pay instantly with Visa, Mastercard, or Verve."}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-bold">
                      {isSupported ? `Deposit Amount (${localCurrency})` : "Deposit Amount (USD)"}
                    </label>
                    <span className="text-xs font-semibold text-muted-foreground">
                      Min:{" "}
                      {isSupported
                        ? `${symbol}${minLocal.toLocaleString()}`
                        : `$${minUsd.toFixed(2)} USD (≈ ₦1,000)`}
                    </span>
                  </div>

                  <Input
                    type="number"
                    min={isSupported ? minLocal : minUsd}
                    step={isSupported ? "50" : "0.01"}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder={
                      isSupported
                        ? `Enter amount in ${localCurrency} (min ${symbol}${minLocal.toLocaleString()})`
                        : `Enter amount in USD (min $${minUsd.toFixed(2)})`
                    }
                    className="h-12 text-base font-semibold"
                  />

                  <div className="mt-3 flex flex-wrap gap-2">
                    {quickPresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountInput(String(preset))}
                        className="rounded-lg border border-border bg-background/60 px-3 py-1.5 text-xs font-bold hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
                      >
                        {isSupported ? `${symbol}${preset.toLocaleString()}` : `$${preset}`}
                      </button>
                    ))}
                  </div>
                </div>

                {numericInput > 0 && (
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs space-y-2">
                    {isSupported && (
                      <div className="flex justify-between text-muted-foreground">
                        <span>Live USD Value</span>
                        <span className="font-mono font-semibold text-foreground">
                          ≈ ${usdGross.toFixed(2)} USD (₦{Math.round(ngnRate).toLocaleString()}/$)
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-muted-foreground">
                      <span>Gross Amount</span>
                      <span className="font-mono font-semibold text-foreground">
                        {isSupported
                          ? `${symbol}${numericInput.toLocaleString()} ($${usdGross.toFixed(2)})`
                          : `$${usdGross.toFixed(2)} USD`}
                      </span>
                    </div>
                    <div className="flex justify-between text-amber-400">
                      <span>Processing Fee (3%)</span>
                      <span className="font-mono font-semibold">
                        -{isSupported ? `${symbol}${localFee.toLocaleString()}` : `$${usdFee.toFixed(2)}`} (-${usdFee.toFixed(2)})
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-2 text-sm font-bold text-[#00ff88]">
                      <span>Credited to Advertising Wallet</span>
                      <span className="font-mono">
                        ${usdNet.toFixed(2)} USD
                        {isSupported ? ` (≈ ${symbol}${localNet.toLocaleString()})` : ""}
                      </span>
                    </div>
                  </div>
                )}

                {numericInput > 0 && belowMinimum && (
                  <p className="text-xs font-semibold text-destructive">
                    {isSupported
                      ? `Minimum deposit is ${symbol}${minLocal.toLocaleString()} ${localCurrency}.`
                      : `Minimum card deposit is $${minUsd.toFixed(2)} USD (equivalent to ₦1,000).`}
                  </p>
                )}

                <Button
                  type="button"
                  onClick={startPaystackCheckout}
                  disabled={submitting || numericInput <= 0 || belowMinimum || !config?.paystackConfigured}
                  className="w-full h-12 bg-primary font-bold text-primary-foreground flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Opening Paystack Checkout...
                    </>
                  ) : (
                    <>
                      <Lock size={15} />
                      {isSupported ? "Pay with Paystack Checkout" : "Pay by Card with Paystack"}
                      <ArrowRight size={15} />
                    </>
                  )}
                </Button>

                {config && !config.paystackConfigured && (
                  <p className="text-xs text-amber-400 text-center">
                    Paystack API keys are not yet configured on the server environment.
                  </p>
                )}
              </>
            )}
          </section>

          <aside className="space-y-4">
            <div className="rounded-3xl border border-border bg-card p-6">
              <div className="flex items-center gap-3">
                <Wallet className="text-primary" size={20} />
                <h2 className="font-bold">Before you deposit</h2>
              </div>
              <ul className="mt-5 space-y-4 text-sm text-muted-foreground">
                <li>
                  Minimum deposit is <strong>₦1,000</strong> (or live USD equivalent for international cards).
                </li>
                <li>
                  Every confirmed deposit is credited instantly to your Advertising Wallet.
                </li>
                <li>
                  {isSupported
                    ? "Supported countries have access to Card, Bank Transfer, USSD, and Mobile Money channels."
                    : "Non-Paystack countries use Paystack Card Checkout exclusively for deposits."}
                </li>
                <li>A 3% processing fee is deducted from the gross deposit amount.</li>
                <li>All Advertising Wallet balances are stored securely in USD.</li>
              </ul>
            </div>

            <div className="rounded-3xl border border-border/80 bg-background/40 p-6">
              <p className="text-sm font-bold">Automatic Verification</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Once payment succeeds on Paystack, you will be returned here automatically and your wallet updates immediately via both callback verification and Paystack webhooks.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
