import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSubmitDeposit, getGetTransactionsQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Copy, Check, ArrowDownLeft, ShieldCheck, Wallet, Banknote } from "lucide-react";
import { getLocalCurrency } from "@/lib/currency";
import { useLanguage } from "@/i18n/LanguageContext";

const NIGERIA_BANK_DETAILS = {
  bankName: "Sterling",
  accountName: "MFY/korapay-SPO-CHECKOUT",
  accountNumber: "5294935765",
};

export default function Deposit() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const isNigeria =
    user?.country?.toUpperCase() === "NG" ||
    Boolean(user?.phone && user.phone.trim().startsWith("+234"));

  const [depositMethod, setDepositMethod] = useState<"bank" | "crypto">(isNigeria ? "bank" : "crypto");
  const [amount, setAmount] = useState("");
  const [txId, setTxId] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [cryptoAmount, setCryptoAmount] = useState("");
  const [cryptoCurrency, setCryptoCurrency] = useState("usd");
  const [cryptoLoading, setCryptoLoading] = useState(false);

  useEffect(() => {
    if (!isNigeria) {
      setDepositMethod("crypto");
    }
  }, [isNigeria]);

  const localCurrency = getLocalCurrency("NG");
  const ngnRate = localCurrency?.rate || 1600;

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
    toast({ title: "Copied to clipboard" });
    window.setTimeout(() => setCopied(null), 2000);
  };

  const CopyButton = ({ value, id }: { value: string; id: string }) => (
    <button
      type="button"
      data-no-loader
      onClick={() => copyValue(value, id)}
      className="rounded-lg bg-primary/15 p-2 hover:bg-primary/25 transition-colors"
      aria-label="Copy"
    >
      {copied === id ? <Check size={16} className="text-emerald-300" /> : <Copy size={16} className="text-primary" />}
    </button>
  );

  const numericAmount = Number(amount) || 0;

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
      if (!response.ok) throw new Error(data.error || "Could not create invoice");
      window.open(data.invoiceUrl, "_blank", "noopener,noreferrer");
      toast({
        title: "Crypto checkout ready",
        description: "Complete payment in the new tab. Your balance updates after confirmation.",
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
    const usdAmount = Number((numericAmount / ngnRate).toFixed(2)) || numericAmount;
    const reference = txId.trim() || `STERLING-NGN-${numericAmount}-${Date.now()}`;
    mutation.mutate({
      data: {
        amount: usdAmount > 0 ? usdAmount : numericAmount,
        transactionId: reference,
      },
    });
  };

  if (success) {
    return (
      <div className="min-h-screen bg-background">
        <Sidebar />
        <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 py-8 pt-16">
          <div className="rounded-3xl border border-border bg-card p-10 text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
              <Check size={32} className="text-emerald-300" />
            </div>
            <h2 className="mb-2 text-2xl font-black">{t("deposit.submittedTitle")}</h2>
            <p className="mb-6 text-muted-foreground">{t("deposit.submittedDesc")}</p>
            <Button
              className="bg-primary text-primary-foreground"
              onClick={() => {
                setSuccess(false);
                setAmount("");
                setTxId("");
              }}
            >
              {t("deposit.another")}
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="mx-auto max-w-4xl px-4 py-8 pt-16 sm:px-6 lg:py-12 lg:pl-72">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Wallet funding</p>
            <h1 className="mt-2 text-3xl font-black">Deposit funds</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              {isNigeria
                ? "Choose Bank Transfer (manual verification) or NowPayments Crypto checkout (minimum $5)."
                : "Fund your wallet securely via NowPayments Crypto checkout (minimum $5)."}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck size={14} /> Secure processing
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
          <section className="rounded-3xl border border-primary/25 bg-card p-6 shadow-lg shadow-primary/5">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <ArrowDownLeft size={19} />
              </span>
              <div>
                <h2 className="font-bold">
                  {isNigeria ? "Choose a deposit method" : "NowPayments Crypto Checkout"}
                </h2>
                <p className="text-xs text-muted-foreground">Funds are added after confirmation.</p>
              </div>
            </div>

            {isNigeria && (
              <div className="mb-6 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDepositMethod("bank")}
                  className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                    depositMethod === "bank" ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"
                  }`}
                >
                  <p className="text-sm font-bold flex items-center gap-1.5">
                    <Banknote size={16} className="text-primary" /> Bank Transfer
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Manual Sterling Bank transfer</p>
                </button>
                <button
                  type="button"
                  onClick={() => setDepositMethod("crypto")}
                  className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                    depositMethod === "crypto" ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"
                  }`}
                >
                  <p className="text-sm font-bold">NowPayments Crypto</p>
                  <p className="mt-1 text-xs text-muted-foreground">Crypto checkout · minimum $5</p>
                </button>
              </div>
            )}

            {!isNigeria || depositMethod === "crypto" ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-sky-400/20 bg-sky-400/5 p-4">
                  <p className="font-semibold">NowPayments Crypto Checkout (Minimum $5)</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Instant crypto invoice via NowPayments. Minimum deposit is $5.00 USD.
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
                    <b className="text-foreground">{NIGERIA_BANK_DETAILS.bankName}</b>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Account name</span>
                    <b className="text-foreground text-right">{NIGERIA_BANK_DETAILS.accountName}</b>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-primary/25 bg-primary/10 p-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Account number</p>
                      <p className="font-mono text-lg font-black text-primary">
                        {NIGERIA_BANK_DETAILS.accountNumber}
                      </p>
                    </div>
                    <CopyButton value={NIGERIA_BANK_DETAILS.accountNumber} id="sterling-account" />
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
                <li>Use an account or wallet you control.</li>
                <li>Check the destination details before sending.</li>
                <li>Keep your payment confirmation until approval.</li>
                <li>Never share your password or verification code.</li>
              </ul>
            </div>
            <div className="rounded-3xl border border-border/80 bg-background/40 p-6">
              <p className="text-sm font-bold">Need help?</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Manual bank transfers are reviewed by the Task Nest team. Check Transactions for the latest status.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
