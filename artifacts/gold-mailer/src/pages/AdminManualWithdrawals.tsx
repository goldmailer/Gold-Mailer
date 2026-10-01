import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Check, X, ShieldAlert, Banknote, RefreshCw } from "lucide-react";

const ADMIN_EMAIL = "gaway8283@gmail.com";

interface ManualWithdrawalRow {
  id: number | string;
  user_id: number | string;
  user_email?: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  amount: number;
  status: string;
  created_at: string;
  paid_at?: string | null;
}

export default function AdminManualWithdrawals() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<ManualWithdrawalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | string | null>(null);

  const isAuthorizedAdmin =
    Boolean(user?.isAdmin) ||
    user?.email?.trim().toLowerCase() === ADMIN_EMAIL ||
    Boolean(localStorage.getItem("adminToken"));

  const loadWithdrawals = useCallback(() => {
    setLoading(true);
    const adminToken = localStorage.getItem("adminToken") || localStorage.getItem("token") || "";
    fetch("/api/admin/withdrawals/manual", {
      credentials: "include",
      headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
    })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.withdrawals)) {
          setRows(data.withdrawals);
        } else if (Array.isArray(data)) {
          setRows(data);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadWithdrawals();
  }, [loadWithdrawals]);

  const handleDecision = async (id: number | string, action: "approve" | "reject") => {
    setProcessingId(id);
    try {
      const adminToken = localStorage.getItem("adminToken") || localStorage.getItem("token") || "";
      const res = await fetch(`/api/admin/withdrawals/manual/${id}/${action}`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to ${action} withdrawal`);
      toast({
        title: action === "approve" ? "Marked as Paid" : "Rejected & Balance Refunded",
        description: data.message || `Withdrawal #${id} updated.`,
      });
      loadWithdrawals();
    } catch (err: any) {
      toast({
        title: "Action failed",
        description: err.message || "Please try again",
        variant: "destructive",
      });
    } finally {
      setProcessingId(null);
    }
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="rounded-2xl border border-destructive/40 bg-card p-8 max-w-md w-full text-center space-y-3">
          <ShieldAlert className="mx-auto text-destructive" size={36} />
          <h1 className="text-xl font-bold">Access Restricted</h1>
          <p className="text-sm text-muted-foreground">
            Only {ADMIN_EMAIL} can access manual bank withdrawals.
          </p>
          <Link href="/admin">
            <Button variant="outline" className="mt-2">Back to Admin</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline">
            <ArrowLeft size={16} /> Back to Admin Panel
          </Link>
          <Button variant="outline" size="sm" onClick={loadWithdrawals} className="gap-1.5">
            <RefreshCw size={14} /> Refresh
          </Button>
        </div>

        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
              <Banknote size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-black">Nigeria Manual Bank Withdrawals (24H Queue)</h1>
              <p className="text-xs text-muted-foreground">
                Approve to mark paid, or reject to automatically refund the user's balance.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">Loading manual withdrawals...</div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground border border-dashed border-border rounded-2xl">
              No manual bank withdrawals found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                    <th className="py-3 px-3">User</th>
                    <th className="py-3 px-3">Bank</th>
                    <th className="py-3 px-3">Account No</th>
                    <th className="py-3 px-3">Account Name</th>
                    <th className="py-3 px-3">Amount</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rows.map((w) => (
                    <tr key={w.id} className="hover:bg-muted/20">
                      <td className="py-3 px-3 font-medium">{w.user_email || `User #${w.user_id}`}</td>
                      <td className="py-3 px-3">{w.bank_name}</td>
                      <td className="py-3 px-3 font-mono font-bold text-primary">{w.account_number}</td>
                      <td className="py-3 px-3">{w.account_name}</td>
                      <td className="py-3 px-3 font-mono font-bold">${Number(w.amount).toFixed(2)}</td>
                      <td className="py-3 px-3 text-xs text-muted-foreground">
                        {w.created_at ? new Date(w.created_at).toLocaleString() : "—"}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase ${
                            w.status === "paid" || w.status === "approved"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : w.status === "rejected" || w.status === "declined"
                              ? "bg-rose-500/15 text-rose-400"
                              : "bg-amber-500/15 text-amber-400"
                          }`}
                        >
                          {w.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {w.status === "pending" ? (
                          <div className="inline-flex items-center gap-2">
                            <Button
                              size="sm"
                              disabled={processingId === w.id}
                              onClick={() => handleDecision(w.id, "approve")}
                              className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold h-8 px-3 text-xs"
                            >
                              <Check size={13} className="mr-1" /> Approve - Mark Paid
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={processingId === w.id}
                              onClick={() => handleDecision(w.id, "reject")}
                              className="h-8 px-3 text-xs font-bold"
                            >
                              <X size={13} className="mr-1" /> Reject - Refund Balance
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Processed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
