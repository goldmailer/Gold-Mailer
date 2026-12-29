import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetTransactionsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { formatLocalValue, useLiveCurrency } from "@/lib/currency";
import { DiamondIcon } from "@/components/PayGigsLogo";
import { CountrySelect } from "@/components/CountrySelect";
import { formatDiamonds } from "@/lib/paygigs-api";
import {
  Check,
  ShieldCheck,
  Wallet,
  CreditCard,
  Loader2,
  ArrowRight,
  Lock,
  Landmark,
  WalletCards,
} from "lucide-react";

interface PaymentConfig {
  countryCode: string;
  countryName?: string;
  isPaystackSupported: boolean;
  supportedCountries: string[];
  depositGateway: "paystack" | "paystack_card";
  payoutGateway: "paystack" | "nowpayments";
  nowpaymentsDepositEnabled?: boolean;
  nowpaymentsPayoutEnabled?: boolean;
  nowpaymentsConfigured?: boolean;
  paystackConfigured: boolean;
  currency: string;
  currencySymbol: string;
  minDepositNgn: number;
  minDepositUsd: number;
  minDepositLocal: number;
  nowpaymentsMinDepositUsd?: number;
  nowpaymentsMinDepositLocal?: number;
  ngnPerUsd: number;
  localPerUsd: number;
  depositFeeEnabled?: boolean;
  depositFeePercent?: number;
  depositFeeRate: number;
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function calculatePaystackDepositPreview(params: {
  depositAmount: number;
  chargeCurrency: string;
  ngnRate: number;
  chargeCurrencyRate: number;
  depositFeeEnabled: boolean;
  depositFeePercent: number;
}) {
  const depositAmount = Math.max(0, round2(params.depositAmount));
  if (depositAmount <= 0) {
    return {
      depositAmount: 0,
      platformFeePercent: 0,
      platformFee: 0,
      paystackFee: 0,
      totalFee: 0,
      totalToPay: 0,
    };
  }
  const effectivePlatformPercent =
    params.depositFeeEnabled && params.depositFeePercent > 0 ? params.depositFeePercent : 0;
  const platformFee =
    effectivePlatformPercent > 0 ? round2(depositAmount * (effectivePlatformPercent / 100)) : 0;
  const merchantTarget = round2(depositAmount + platformFee);

  const curr = String(params.chargeCurrency || "NGN").trim().toUpperCase();
  const safeNgnRate = params.ngnRate > 0 ? params.ngnRate : 1328.78;
  const safeChargeRate =
    curr === "NGN" ? safeNgnRate : curr === "USD" ? 1 : params.chargeCurrencyRate > 0 ? params.chargeCurrencyRate : 1;
  const scale = curr === "NGN" ? 1 : safeChargeRate / safeNgnRate;

  const rate = 0.015;
  const waiveThreshold = round2(2500 * scale);
  const flatFee = round2(100 * scale);
  const feeCap = round2(2000 * scale);

  let totalToPay: number;
  let paystackFee: number;

  const candidateNoFlat = round2(merchantTarget / (1 - rate));
  const feeNoFlat = round2(candidateNoFlat - merchantTarget);

  if (candidateNoFlat < waiveThreshold && feeNoFlat <= feeCap) {
    totalToPay = candidateNoFlat;
    paystackFee = feeNoFlat;
  } else {
    const candidateWithFlat = round2((merchantTarget + flatFee) / (1 - rate));
    const feeWithFlat = round2(candidateWithFlat - merchantTarget);
    if (feeWithFlat <= feeCap) {
      totalToPay = candidateWithFlat;
      paystackFee = feeWithFlat;
    } else {
      paystackFee = feeCap;
      totalToPay = round2(merchantTarget + feeCap);
    }
  }

  return {
    depositAmount,
    platformFeePercent: effectivePlatformPercent,
    platformFee,
    paystackFee,
    totalFee: round2(platformFee + paystackFee),
    totalToPay,
  };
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
  const { convert: convertCurrency, currencyCode: fallbackCurr, currencySymbol: fallbackSym, rate: fallbackRate } = useLiveCurrency(user?.country);

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [method, setMethod] = useState<"paystack" | "nowpayments">("paystack");

  // Paystack state (in user's own country currency)
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // NOWPayments state (in user's own country currency, available for ALL countries)
  const [cryptoAmount, setCryptoAmount] = useState("");
  const [cryptoCurrency, setCryptoCurrency] = useState("usd");
  const [cryptoLoading, setCryptoLoading] = useState(false);
  const [npMinState, setNpMinState] = useState<{
    minDepositLocal: number;
    minDepositCrypto: number | null;
    source: string;
  } | null>(null);

  // Paystack callback verification state
  const [verifyingCallback, setVerifyingCallback] = useState(false);
  const [verifiedDeposit, setVerifiedDeposit] = useState<{
    reference: string;
    displayText: string;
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
        if (active && data) {
          setConfig(data);
          setMethod(data.isPaystackSupported ? "paystack" : "nowpayments");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.country]);

  // Fetch live NOWPayments normal minimum deposit when crypto coin or country changes
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ currency: cryptoCurrency });
    if (user?.country) params.set("country", user.country);
    fetch(`/api/payments/nowpayments/minimums?${params.toString()}`, {
      credentials: "include",
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.minDepositLocal) {
          setNpMinState({
            minDepositLocal: Number(data.minDepositLocal),
            minDepositCrypto: data.minDepositCrypto ? Number(data.minDepositCrypto) : null,
            source: data.depositSource || "live",
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [cryptoCurrency, user?.country]);

  const isSupported = config?.isPaystackSupported ?? (!user?.country || user.country.toUpperCase() === "NG");
  const localCurrency = config?.currency || fallbackCurr || "NGN";
  const symbol = config?.currencySymbol || fallbackSym || "₦";
  const depositFeeEnabled = config?.depositFeeEnabled ?? false;
  const depositFeePercent = config?.depositFeePercent ?? (config?.depositFeeRate ? Number((config.depositFeeRate * 100).toFixed(2)) : 0);
  const effectivePlatformFeeRate = depositFeeEnabled && depositFeePercent > 0 ? depositFeePercent / 100 : 0;
  const localPerUsd = config?.localPerUsd || fallbackRate || 1;
  const isNigeria = !user?.country || user.country.trim().toUpperCase() === "NG" || localCurrency === "NGN";
  const ngnRate = config?.ngnPerUsd || 1328.78;
  const minUsd = config?.minDepositUsd ?? (isNigeria ? Number((500 / ngnRate).toFixed(2)) : 1);
  const minLocal =
    config?.minDepositLocal ??
    (localCurrency === "NGN"
      ? 500
      : localPerUsd >= 50
        ? Math.ceil(minUsd * localPerUsd)
        : Number((minUsd * localPerUsd).toFixed(2)));
  const minLocalFormatted = formatLocalValue(minLocal, symbol, localCurrency, localPerUsd);

  const npFallbackLocal =
    localPerUsd >= 50 ? Math.ceil(5 * localPerUsd) : Number((5 * localPerUsd).toFixed(2));
  const cryptoMinLocal =
    npMinState?.minDepositLocal ?? config?.nowpaymentsMinDepositLocal ?? npFallbackLocal;
  const cryptoMinFormatted = formatLocalValue(cryptoMinLocal, symbol, localCurrency, localPerUsd);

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
        const dispText =
          data.displayNetFormatted && data.displayCurrency
            ? `${data.displayNetFormatted} ${data.displayCurrency}`
            : `${formatLocalValue(Number(data.usdNet || 0) * localPerUsd, symbol, localCurrency, localPerUsd)} ${localCurrency}`;
        setVerifiedDeposit({
          reference: ref,
          displayText: dispText,
        });
        toast({
          title: "Deposit Confirmed",
          description: `${dispText} credited to your Advertising Wallet.`,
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
  }, [queryClient, refreshUser, toast, localCurrency, symbol, localPerUsd]);

  // Paystack calculations: user's entered amount is exact wallet credit; fees are added ON TOP
  const numericInput = Number(amountInput) || 0;
  const paystackBreakdown = calculatePaystackDepositPreview({
    depositAmount: numericInput,
    chargeCurrency: isSupported ? localCurrency : "USD",
    ngnRate,
    chargeCurrencyRate: isSupported ? localPerUsd : 1,
    depositFeeEnabled,
    depositFeePercent,
  });
  const paystackFeeDisplay = isSupported
    ? paystackBreakdown.paystackFee
    : round2(paystackBreakdown.paystackFee * localPerUsd);
  const platformFeeDisplay = isSupported
    ? paystackBreakdown.platformFee
    : round2(numericInput * effectivePlatformFeeRate);
  const totalToPayDisplay = round2(numericInput + paystackFeeDisplay + platformFeeDisplay);
  const belowMinimumPaystack = numericInput + 0.001 < minLocal;

  // NOWPayments calculations: user's entered amount is exact wallet credit; optional platform fee added ON TOP
  const numericCryptoInput = Number(cryptoAmount) || 0;
  const cryptoPlatformFee = round2(numericCryptoInput * effectivePlatformFeeRate);
  const cryptoTotalToPay = round2(numericCryptoInput + cryptoPlatformFee);
  const belowMinimumCrypto = numericCryptoInput + 0.001 < cryptoMinLocal;

  const inputStep = localPerUsd >= 50 ? "50" : localPerUsd >= 5 ? "1" : "0.01";

  const quickPresets =
    localPerUsd >= 50
      ? [
          Math.round(minLocal),
          Math.round(minLocal * 2.5),
          Math.round(minLocal * 5),
          Math.round(minLocal * 10),
        ]
      : [
          minLocal,
          Number((minLocal * 2).toFixed(2)),
          Number((minLocal * 5).toFixed(2)),
          Number((minLocal * 10).toFixed(2)),
        ];

  const cryptoQuickPresets =
    localPerUsd >= 50
      ? [
          Math.round(cryptoMinLocal),
          Math.round(cryptoMinLocal * 2),
          Math.round(cryptoMinLocal * 5),
          Math.round(cryptoMinLocal * 10),
        ]
      : [
          cryptoMinLocal,
          Number((cryptoMinLocal * 2).toFixed(2)),
          Number((cryptoMinLocal * 5).toFixed(2)),
          Number((cryptoMinLocal * 10).toFixed(2)),
        ];

  const startPaystackCheckout = async () => {
    if (!Number.isFinite(numericInput) || numericInput <= 0 || belowMinimumPaystack) {
      toast({
        title: "Invalid deposit amount",
        description: `Minimum deposit is ${minLocalFormatted} ${localCurrency}.`,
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
          inputCurrency: localCurrency,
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

  const createCryptoInvoice = async () => {
    if (!Number.isFinite(numericCryptoInput) || numericCryptoInput <= 0 || belowMinimumCrypto) {
      toast({
        title: "Below minimum deposit",
        description: `NOWPayments normal minimum deposit is ${cryptoMinFormatted} ${localCurrency}.`,
        variant: "destructive",
      });
      return;
    }

    setCryptoLoading(true);
    try {
      const res = await fetch("/api/payments/nowpayments/deposit", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          amount: numericCryptoInput,
          inputCurrency: localCurrency,
          currency: cryptoCurrency,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create NOWPayments checkout");
      if (data.invoiceUrl) {
        window.location.href = data.invoiceUrl;
      } else {
        throw new Error("NOWPayments did not return an invoice URL");
      }
    } catch (err: any) {
      toast({
        title: "NOWPayments Unavailable",
        description: err?.message || "Could not start crypto deposit",
        variant: "destructive",
      });
      setCryptoLoading(false);
    }
  };

  const advWalletConv = convertCurrency(Number((user as any)?.advertisingWallet ?? 0));

  if (verifyingCallback) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Sidebar />
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-20 pb-24">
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
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 pt-20 pb-24">
          <div className="rounded-3xl border border-emerald-500/30 bg-card p-10 text-center w-full">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
              <Check size={32} className="text-emerald-400" />
            </div>
            <h2 className="mb-2 text-2xl font-black">Deposit Confirmed</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              <strong className="text-emerald-400">{verifiedDeposit.displayText}</strong> has been credited to your Advertising Wallet.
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="mx-auto max-w-4xl px-4 py-8 pt-22 pb-28 sm:px-6 lg:pb-12">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Wallet funding</p>
            <h1 className="mt-2 text-3xl font-black">Deposit funds</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              {isSupported
                ? `Fund your wallet using Paystack Bank Transfer & Local Checkout (${config?.countryName || config?.countryCode}, min ${minLocalFormatted} ${localCurrency}) or NOWPayments Crypto (min ${cryptoMinFormatted} ${localCurrency}).`
                : `Fund your wallet using NOWPayments Crypto (min ${cryptoMinFormatted} ${localCurrency}) or Paystack Card Checkout (min ${minLocalFormatted} ${localCurrency}).`}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary shrink-0">
            <ShieldCheck size={14} /> Instant Gateway Credit
          </div>
        </header>

        {/* Advertising Wallet Destination Banner */}
        <div className="mb-6 pg-card border-primary/30 bg-primary/5 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center text-primary shrink-0">
              <DiamondIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-primary">
                  Destination: Advertising Wallet
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Every confirmed deposit is credited automatically to your{" "}
                <strong className="text-foreground">Advertising Wallet</strong> to post tasks and promote your brand.
              </p>
              <div className="mt-2.5 max-w-xs">
                <CountrySelect
                  value={config?.countryCode || user?.country || "US"}
                  onChange={async (code, info) => {
                    try {
                      const res = await fetch("/api/user/profile", {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ country: code, preferredCurrency: info.currencyCode }),
                      });
                      if (res.ok) {
                        await refreshUser();
                        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
                        toast({ title: "Country updated", description: `Switched to ${info.name} (${info.currencyCode}).` });
                      } else {
                        toast({ title: "Update failed", description: "Could not update country.", variant: "destructive" });
                      }
                    } catch {}
                  }}
                  placeholder="Select country"
                />
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-primary/20 bg-card px-4 py-2.5 sm:text-right shrink-0">
            <p className="text-[10px] uppercase font-bold text-muted-foreground">
              Advertising Balance
            </p>
            <p className="text-xl font-black text-foreground tabular-nums flex items-center sm:justify-end gap-1.5">
              <DiamondIcon className="h-4 w-4 shrink-0" />
              {formatDiamonds(Math.round(Number(user?.advertisingWallet || 0) * 1000))}
            </p>
            <p className="text-[11px] font-semibold text-primary tabular-nums">
              ≈ {advWalletConv.symbol}{advWalletConv.formatted} {advWalletConv.currencyCode}
            </p>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <section className="rounded-3xl border border-border bg-card p-6 space-y-6">
            {configLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 size={18} className="animate-spin text-primary" /> Loading payment gateways...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMethod("paystack")}
                    className={
                      "rounded-2xl border p-4 text-left transition-colors cursor-pointer " +
                      (method === "paystack"
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/40")
                    }
                  >
                    <p className="text-sm font-bold flex items-center gap-1.5">
                      {isSupported ? (
                        <Landmark size={16} className="text-primary" />
                      ) : (
                        <CreditCard size={16} className="text-primary" />
                      )}
                      {isSupported ? "Paystack Checkout" : "Paystack Card Deposit"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {isSupported
                        ? `${config?.countryName || config?.countryCode} · Card, Bank, USSD, Mobile Money`
                        : "Global Card Only · Visa / Mastercard / Verve"}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMethod("nowpayments")}
                    className={
                      "rounded-2xl border p-4 text-left transition-colors cursor-pointer " +
                      (method === "nowpayments"
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/40")
                    }
                  >
                    <p className="text-sm font-bold flex items-center gap-1.5">
                      <WalletCards size={16} className="text-primary" /> NOWPayments Crypto
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      All Countries · USDT, BTC, ETH, LTC, TRX, SOL
                    </p>
                  </button>
                </div>

                {method === "paystack" ? (
                  <div className="space-y-5">
                    <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 flex items-start gap-3">
                      {isSupported ? (
                        <Landmark size={20} className="text-primary shrink-0 mt-0.5" />
                      ) : (
                        <CreditCard size={20} className="text-primary shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-sm">
                            {isSupported ? "Paystack African Checkout" : "Paystack Card Deposit Only"}
                          </p>
                          <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                            {config?.countryCode || "NG"} · {localCurrency}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {isSupported
                            ? "Pay via Debit/Credit Card, Bank Transfer, USSD, Bank Account, or Mobile Money on Paystack."
                            : "International card-only Paystack checkout supporting Visa, Mastercard, and Verve."}
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-bold">
                          Deposit Amount ({localCurrency})
                        </label>
                        <span className="text-xs font-semibold text-muted-foreground">
                          Min: {minLocalFormatted} {localCurrency}
                        </span>
                      </div>

                      <Input
                        type="number"
                        min={minLocal}
                        step={inputStep}
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        placeholder={`Enter amount in ${localCurrency} (min ${minLocalFormatted})`}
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
                            {formatLocalValue(preset, symbol, localCurrency, localPerUsd)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {numericInput > 0 && (
                      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs space-y-2" data-testid="paystack-deposit-breakdown">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Deposit Amount</span>
                          <span className="font-mono font-semibold text-foreground">
                            {formatLocalValue(numericInput, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                        <div className="flex justify-between text-amber-400">
                          <span>Paystack Fee</span>
                          <span className="font-mono font-semibold">
                            +{formatLocalValue(paystackFeeDisplay, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                        {depositFeeEnabled && depositFeePercent > 0 && (
                          <div className="flex justify-between text-amber-400">
                            <span>Platform Deposit Fee ({depositFeePercent}%)</span>
                            <span className="font-mono font-semibold">
                              +{formatLocalValue(platformFeeDisplay, symbol, localCurrency, localPerUsd)} {localCurrency}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-border/60 pt-2 text-sm font-bold text-foreground">
                          <span>Total To Pay</span>
                          <span className="font-mono" data-testid="paystack-total-to-pay">
                            {formatLocalValue(totalToPayDisplay, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-border/40 pt-2 text-xs font-bold text-primary">
                          <span>Credited to Advertising Wallet</span>
                          <span className="font-mono">
                            {formatLocalValue(numericInput, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                      </div>
                    )}

                    {numericInput > 0 && belowMinimumPaystack && (
                      <p className="text-xs font-semibold text-destructive">
                        Minimum deposit is {minLocalFormatted} {localCurrency}.
                      </p>
                    )}

                    <Button
                      type="button"
                      onClick={startPaystackCheckout}
                      disabled={submitting || numericInput <= 0 || belowMinimumPaystack || !config?.paystackConfigured}
                      className="w-full h-12 bg-primary font-bold text-primary-foreground flex items-center justify-center gap-2"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={16} className="animate-spin" /> Opening Paystack Checkout...
                        </>
                      ) : (
                        <>
                          <Lock size={15} />
                          {numericInput > 0 && !belowMinimumPaystack
                            ? `Pay ${formatLocalValue(totalToPayDisplay, symbol, localCurrency, localPerUsd)} ${localCurrency} with Paystack`
                            : isSupported
                              ? "Pay with Paystack Checkout"
                              : "Pay by Card with Paystack"}
                          <ArrowRight size={15} />
                        </>
                      )}
                    </Button>

                    {config && !config.paystackConfigured && (
                      <p className="text-xs text-amber-400 text-center">
                        Paystack API keys are not yet configured on the server environment.
                      </p>
                    )}
                  </div>
                ) : (
                  /* NOWPayments Crypto Deposit — Available for ALL countries, displayed strictly in user's currency */
                  <div className="space-y-5">
                    <div className="rounded-2xl border border-sky-400/20 bg-sky-400/5 p-4 flex items-start gap-3">
                      <WalletCards size={20} className="text-primary shrink-0 mt-0.5" />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-sm">NOWPayments Crypto Checkout</p>
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                            All Countries Worldwide
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          Pay with USDT, Bitcoin, Ethereum, Litecoin, TRON, Solana, or Toncoin from any country. Normal NOWPayments minimum is{" "}
                          <strong>{cryptoMinFormatted} {localCurrency}</strong>
                          {npMinState?.minDepositCrypto && cryptoCurrency !== "usd"
                            ? ` (~${npMinState.minDepositCrypto} ${cryptoCurrency.toUpperCase()})`
                            : ""}
                          .
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-[1fr_190px]">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold">Amount ({localCurrency})</label>
                          <span className="text-[11px] text-muted-foreground">Min {cryptoMinFormatted} {localCurrency}</span>
                        </div>
                        <Input
                          type="number"
                          min={cryptoMinLocal}
                          step={inputStep}
                          value={cryptoAmount}
                          onChange={(e) => setCryptoAmount(e.target.value)}
                          placeholder={`Amount in ${localCurrency} (min ${cryptoMinFormatted})`}
                          className="h-11"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1.5">Cryptocurrency</label>
                        <select
                          value={cryptoCurrency}
                          onChange={(e) => setCryptoCurrency(e.target.value)}
                          className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm outline-none"
                        >
                          <option value="usd">Choose coin at checkout</option>
                          <option value="usdttrc20">USDT (TRC20)</option>
                          <option value="btc">Bitcoin (BTC)</option>
                          <option value="eth">Ethereum (ETH)</option>
                          <option value="ltc">Litecoin (LTC)</option>
                          <option value="trx">TRON (TRX)</option>
                          <option value="sol">Solana (SOL)</option>
                          <option value="ton">Toncoin (TON)</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {cryptoQuickPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCryptoAmount(String(preset))}
                          className="rounded-lg border border-border bg-background/60 px-3 py-1.5 text-xs font-bold hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
                        >
                          {formatLocalValue(preset, symbol, localCurrency, localPerUsd)}
                        </button>
                      ))}
                    </div>

                    {numericCryptoInput > 0 && (
                      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs space-y-2">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Deposit Amount</span>
                          <span className="font-mono font-semibold text-foreground">
                            {formatLocalValue(numericCryptoInput, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                        {depositFeeEnabled && depositFeePercent > 0 && (
                          <div className="flex justify-between text-amber-400">
                            <span>Platform Deposit Fee ({depositFeePercent}%)</span>
                            <span className="font-mono font-semibold">
                              +{formatLocalValue(cryptoPlatformFee, symbol, localCurrency, localPerUsd)} {localCurrency}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-border/60 pt-2 text-sm font-bold text-foreground">
                          <span>Total To Pay</span>
                          <span className="font-mono">
                            {formatLocalValue(cryptoTotalToPay, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-border/40 pt-2 text-xs font-bold text-primary">
                          <span>Credited to Advertising Wallet</span>
                          <span className="font-mono">
                            {formatLocalValue(numericCryptoInput, symbol, localCurrency, localPerUsd)} {localCurrency}
                          </span>
                        </div>
                      </div>
                    )}

                    {numericCryptoInput > 0 && belowMinimumCrypto && (
                      <p className="text-xs font-semibold text-destructive">
                        NOWPayments normal minimum deposit is {cryptoMinFormatted} {localCurrency}.
                      </p>
                    )}

                    <Button
                      type="button"
                      onClick={createCryptoInvoice}
                      disabled={cryptoLoading || numericCryptoInput <= 0 || belowMinimumCrypto}
                      className="w-full h-12 bg-primary font-bold text-primary-foreground flex items-center justify-center gap-2"
                    >
                      {cryptoLoading ? (
                        <>
                          <Loader2 size={16} className="animate-spin" /> Creating NOWPayments Invoice...
                        </>
                      ) : (
                        <>
                          Continue to NOWPayments <ArrowRight size={15} />
                        </>
                      )}
                    </Button>
                  </div>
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
                  Paystack minimum deposit is <strong>{minLocalFormatted} {localCurrency}</strong>.
                </li>
                <li>
                  NOWPayments uses NOWPayments&apos; normal coin minimum (currently <strong>{cryptoMinFormatted} {localCurrency}</strong>).
                </li>
                <li>
                  {isSupported
                    ? "Nigeria & supported African countries accept Paystack Bank Transfer, Bank, USSD, Mobile Money, and Card."
                    : "NOWPayments Crypto works in every country worldwide (and Paystack Card is available for card deposits)."}
                </li>
                <li>
                  The exact deposit amount you enter is credited 100% to your Advertising Wallet; Paystack&apos;s gateway fee is added on top at checkout.
                </li>
                {depositFeeEnabled && depositFeePercent > 0 && (
                  <li>
                    An additional <strong>{depositFeePercent}%</strong> platform deposit fee applies on top of your deposit amount.
                  </li>
                )}
              </ul>
            </div>

            <div className="rounded-3xl border border-border/80 bg-background/40 p-6">
              <p className="text-sm font-bold">Automatic Verification</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Both Paystack and NOWPayments confirm your deposit automatically via callback and webhooks without manual delays.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
