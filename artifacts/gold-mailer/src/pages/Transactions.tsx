import { useEffect, useState } from "react";
import { useGetTransactions, getGetTransactionsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/Sidebar";
import { ArrowDownCircle, ArrowUpCircle, Clock, Sparkles, Wallet, Eye, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { fmt as currencyFmt } from "@/lib/currency";
import { useLanguage } from "@/i18n/LanguageContext";

function StatusBadge({ status, t }: { status: string; t: (k: string) => string }) {
  const styles: Record<string, string> = {
    pending: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    approved: "bg-green-500/15 text-green-400 border-green-500/30",
    completed: "bg-green-500/15 text-green-400 border-green-500/30",
    declined: "bg-destructive/15 text-destructive border-destructive/30",
  };
  const labelMap: Record<string, string> = {
    pending: t("tx.pending"),
    approved: t("tx.approved"),
    completed: "Completed",
    declined: t("tx.declined"),
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${styles[status] ?? styles.pending}`}>
      {labelMap[status] ?? status.toUpperCase()}
    </span>
  );
}

export default function Transactions() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data: transactions, isLoading } = useGetTransactions();
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const fmt = (n: number) => currencyFmt(n, user?.country);

  // Auto-refresh wallet history every 10 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getGetTransactionsQueryKey() });
    }, 10000);
    return () => clearInterval(interval);
  }, [queryClient]);

  const surveyCredits =
    transactions?.filter(
      (tx: any) =>
        tx.type === "survey_credit" ||
        tx.type === "cpx_survey" ||
        tx.type === "bitlabs_offer"
    ) ?? [];
  const deposits = transactions?.filter((tx: any) => tx.type === "deposit") ?? [];
  const withdrawals = transactions?.filter((tx: any) => tx.type === "withdrawal") ?? [];

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="pt-20 pb-28 max-w-4xl mx-auto px-4 ">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-black mb-1">{t("tx.title")}</h1>
            <p className="text-muted-foreground text-sm">
              Complete history of your survey rewards, deposits, and withdrawals.
            </p>
          </div>
          <div className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 flex items-center gap-3">
            <Wallet size={20} className="text-primary" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Available Balance</p>
              <p className="text-lg font-black text-foreground tabular-nums">${Number(user?.balance ?? 0).toFixed(2)}</p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-card border border-border animate-pulse" />
            ))}
          </div>
        ) : !transactions || transactions.length === 0 ? (
          <div className="text-center py-20 bg-card border border-border rounded-2xl">
            <Clock size={48} className="text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">{t("tx.noTransactions")}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {surveyCredits.length > 0 && (
              <section>
                <h2 className="font-bold text-sm uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <Sparkles size={14} className="text-green-400" /> Survey & Offerwall Credits
                </h2>
                <div className="space-y-2">
                  {surveyCredits.map((tx: any) => (
                    <div
                      key={tx.id}
                      data-testid={`row-transaction-${tx.id}`}
                      className="bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center shrink-0">
                          <Sparkles size={18} className="text-green-400" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm">{tx.notes || "Survey Credit"}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(tx.createdAt).toLocaleString()}
                          </p>
                          {tx.transactionId && (
                            <p className="text-xs text-muted-foreground font-mono">Ref: {tx.transactionId}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-green-400" data-testid={`text-amount-${tx.id}`}>
                          +${Number(tx.amount || 0).toFixed(2)}
                        </p>
                        <StatusBadge status={tx.status} t={t} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {deposits.length > 0 && (
              <section>
                <h2 className="font-bold text-sm uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <ArrowDownCircle size={14} className="text-green-400" /> {t("tx.deposit")}
                </h2>
                <div className="space-y-2">
                  {deposits.map((tx: any) => (
                    <div
                      key={tx.id}
                      data-testid={`row-transaction-${tx.id}`}
                      className="bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center shrink-0">
                          <ArrowDownCircle size={18} className="text-green-400" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm">{t("tx.deposit")}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(tx.createdAt).toLocaleDateString()}
                          </p>
                          {tx.transactionId && (
                            <p className="text-xs text-muted-foreground font-mono">Ref: {tx.transactionId}</p>
                          )}
                          {tx.notes && (
                            <p className="text-[11px] text-amber-400/90 mt-0.5">
                              {String(tx.notes)
                                .replace(/\[PROOF_IMAGE:.*?\]/g, "")
                                .replace(/\[COMMISSION_APPLIED\]/g, "")
                                .replace(/\[COMMISSION_RATE:[^\]]*\]/g, "")
                                .replace(/\[ADMIN_FEE:[^\]]*\]/g, "")
                                .trim()}
                            </p>
                          )}
                          {(() => {
                            const proofMatch = tx.notes && String(tx.notes).match(/\[PROOF_IMAGE:(.*?)\]/);
                            const proofUrl = proofMatch ? proofMatch[1] : null;
                            if (!proofUrl) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => setReceiptPreview(proofUrl)}
                                className="mt-1 text-[11px] text-primary hover:underline flex items-center gap-1 font-semibold"
                              >
                                <Eye size={12} /> View Transfer Receipt
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-green-400" data-testid={`text-amount-${tx.id}`}>
                          +{fmt(tx.amount)}
                        </p>
                        <StatusBadge status={tx.status} t={t} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {withdrawals.length > 0 && (
              <section>
                <h2 className="font-bold text-sm uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <ArrowUpCircle size={14} className="text-destructive" /> {t("tx.withdrawal")}
                </h2>
                <div className="space-y-2">
                  {withdrawals.map((tx: any) => (
                    <div
                      key={tx.id}
                      data-testid={`row-transaction-${tx.id}`}
                      className="bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center shrink-0">
                          <ArrowUpCircle size={18} className="text-destructive" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm">{t("tx.withdrawal")}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(tx.createdAt).toLocaleDateString()}
                          </p>
                          {tx.bankName && (
                            <p className="text-xs text-muted-foreground">
                              {tx.bankName} — {tx.accountNumber}
                            </p>
                          )}
                          {tx.notes && (
                            <p className="text-[11px] text-amber-400/90 mt-0.5">
                              {String(tx.notes)
                                .replace(/\[PROOF_IMAGE:.*?\]/g, "")
                                .replace(/\[COMMISSION_APPLIED\]/g, "")
                                .replace(/\[COMMISSION_RATE:[^\]]*\]/g, "")
                                .replace(/\[ADMIN_FEE:[^\]]*\]/g, "")
                                .trim()}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-foreground" data-testid={`text-amount-${tx.id}`}>
                          -{fmt(tx.amount)}
                        </p>
                        <StatusBadge status={tx.status} t={t} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Receipt Preview Modal */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setReceiptPreview(null)}>
          <div className="relative max-w-lg w-full bg-[#121620] border border-slate-800 rounded-2xl p-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
              <h3 className="font-bold text-foreground text-sm">Transfer Receipt Proof</h3>
              <button onClick={() => setReceiptPreview(null)} className="text-slate-400 hover:text-foreground p-1 rounded-lg">
                <X size={18} />
              </button>
            </div>
            <img src={receiptPreview} alt="Receipt proof" className="w-full max-h-[75vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
}
