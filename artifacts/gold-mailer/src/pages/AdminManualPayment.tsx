import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { getGetDepositAccountQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Banknote, CheckCircle2, ShieldAlert } from "lucide-react";

const ADMIN_EMAIL = "gaway8283@gmail.com";

export default function AdminManualPayment() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const isAuthorizedAdmin =
    Boolean(user?.isAdmin) ||
    user?.email?.trim().toLowerCase() === ADMIN_EMAIL ||
    Boolean(localStorage.getItem("adminToken"));

  useEffect(() => {
    fetch("/api/payments/manual/settings", { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        if (data) {
          setBankName(data.bank_name || data.bankName || "Sterling");
          setAccountNumber(data.account_number || data.accountNumber || "5294935765");
          setAccountName(data.account_name || data.accountName || "MFY/korapay-SPO-CHECKOUT");
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim() || !accountNumber.trim() || !accountName.trim()) {
      toast({
        title: "Missing fields",
        description: "Please fill in Bank Name, Account Number, and Account Name.",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const adminToken = localStorage.getItem("adminToken") || localStorage.getItem("token") || "";
      const res = await fetch("/api/admin/payments/manual", {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          bank_name: bankName.trim(),
          account_number: accountNumber.trim(),
          account_name: accountName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update manual payment settings");
      queryClient.invalidateQueries({ queryKey: getGetDepositAccountQueryKey() });
      toast({
        title: "Manual Bank Account Updated",
        description: "Saved to database and .env successfully.",
      });
    } catch (err: any) {
      toast({
        title: "Update failed",
        description: err.message || "Could not update manual payment settings",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="rounded-2xl border border-destructive/40 bg-card p-8 max-w-md w-full text-center space-y-3">
          <ShieldAlert className="mx-auto text-destructive" size={36} />
          <h1 className="text-xl font-bold">Access Restricted</h1>
          <p className="text-sm text-muted-foreground">
            Only {ADMIN_EMAIL} can access manual payment settings.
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
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline">
            <ArrowLeft size={16} /> Back to Admin Panel
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-400">
            <CheckCircle2 size={13} /> {ADMIN_EMAIL}
          </span>
        </div>

        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
              <Banknote size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-black">Nigeria Manual Deposit Bank Settings</h1>
              <p className="text-xs text-muted-foreground">
                Updates both PostgreSQL database (manual_payment_settings) and .env variables.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">Loading current bank details...</div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Bank Name (MANUAL_NG_BANK_NAME)
                </label>
                <Input
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. Moniepoint MFB, Sterling, OPay"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Account Number (MANUAL_NG_ACCOUNT_NUMBER)
                </label>
                <Input
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="10-digit account number"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Account Name (MANUAL_NG_ACCOUNT_NAME)
                </label>
                <Input
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Account holder name"
                />
              </div>

              <Button
                type="submit"
                disabled={saving}
                className="w-full bg-primary text-primary-foreground font-bold h-11"
              >
                {saving ? "Saving to DB & .env..." : "Save Manual Bank Details"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
