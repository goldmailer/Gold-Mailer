import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Mail, CheckCircle2, AlertCircle, Loader2, BellOff, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface EmailPrefs {
  dailyUpdate: boolean;
  newTaskAlert: boolean;
  newSurveyAlert: boolean;
  dailyWorldNews: boolean;
}

export default function Unsubscribe() {
  const { toast } = useToast();
  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const emailParam = params.get("e") || params.get("email") || "";
  const sigParam = params.get("sig") || "";
  const catParam = (params.get("cat") || "").toLowerCase();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscriberEmail, setSubscriberEmail] = useState<string>(emailParam);
  const [prefs, setPrefs] = useState<EmailPrefs>({
    dailyUpdate: true,
    newTaskAlert: true,
    newSurveyAlert: true,
    dailyWorldNews: true,
  });
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (emailParam) qs.set("e", emailParam);
        if (sigParam) qs.set("sig", sigParam);
        const token =
          localStorage.getItem("token") ||
          localStorage.getItem("authToken") ||
          localStorage.getItem("access_token") ||
          "";
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch(`/api/email/unsubscribe?${qs.toString()}`, {
          credentials: "include",
          headers,
        });
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Sign in or open this page from the link in your PayGigs email.");
          return;
        }
        if (data.email) setSubscriberEmail(data.email);
        if (data.preferences) setPrefs(data.preferences);
      } catch {
        if (active) setError("Could not load your email subscription preferences.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [emailParam, sigParam]);

  const submitPreferences = async (nextPrefs: EmailPrefs, message?: string) => {
    setSaving(true);
    try {
      const token =
        localStorage.getItem("token") ||
        localStorage.getItem("authToken") ||
        localStorage.getItem("access_token") ||
        "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/email/unsubscribe", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          email: emailParam || undefined,
          sig: sigParam || undefined,
          ...nextPrefs,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: "Update failed", description: data.error || "Please try again", variant: "destructive" });
        return;
      }
      if (data.preferences) setPrefs(data.preferences);
      setDoneMessage(message || "Your email preferences have been updated.");
      toast({ title: "Preferences saved", description: message || "Email notification settings updated." });
    } catch {
      toast({ title: "Network error", description: "Failed to update subscription", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleUnsubscribeAll = () => {
    submitPreferences(
      {
        dailyUpdate: false,
        newTaskAlert: false,
        newSurveyAlert: false,
        dailyWorldNews: false,
      },
      "You have unsubscribed from all PayGigs email notifications and daily digests."
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-primary">
            <ArrowLeft size={14} /> Back to PayGigs
          </Link>
          <div className="w-9 h-9 rounded-xl bg-primary hover:bg-sky-600 text-primary-foreground font-black flex items-center justify-center text-sm">
            TN
          </div>
        </div>

        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/25 px-3 py-1 text-xs font-bold text-primary mb-3">
            <Mail size={13} /> Email Preferences
          </div>
          <h1 className="text-2xl font-black tracking-tight">Manage PayGigs Email Alerts</h1>
          {subscriberEmail && (
            <p className="text-xs text-muted-foreground mt-1">
              Subscriber: <span className="text-foreground font-semibold">{subscriberEmail}</span>
            </p>
          )}
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={18} className="animate-spin text-primary" /> Loading preferences...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-3 text-sm">
            <div className="flex items-center gap-2 font-bold text-amber-300">
              <AlertCircle size={18} /> Could not verify link automatically
            </div>
            <p className="text-xs text-foreground leading-relaxed">{error}</p>
            <div className="flex gap-2 pt-1">
              <Link href="/login">
                <Button size="sm" className="bg-primary hover:bg-sky-600 text-primary-foreground font-extrabold hover:bg-sky-600">
                  Sign In to Settings
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            {catParam && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-xs text-zinc-300">
                Quick tip: Adjust the toggles below to pause or keep specific PayGigs emails.
              </div>
            )}

            <div className="space-y-3">
              {[
                {
                  key: "newSurveyAlert" as const,
                  title: "New Survey Alerts",
                  desc: "Receive emails when high-paying CPX & Prime surveys become available.",
                },
                {
                  key: "newTaskAlert" as const,
                  title: "New Tasks & Microjobs Notifications",
                  desc: "Get notified as soon as paid social tasks and microjobs are posted.",
                },
                {
                  key: "dailyWorldNews" as const,
                  title: "Daily Random Worldwide News",
                  desc: "Daily email digest with curated random world headlines and earning highlights.",
                },
              ].map((item) => {
                const enabled = prefs[item.key];
                return (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-[#18181b] p-4 cursor-pointer hover:border-primary/40 transition"
                  >
                    <div>
                      <p className="text-sm font-bold text-foreground">{item.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        setPrefs((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                          dailyUpdate: item.key === "dailyWorldNews" ? e.target.checked : prev.dailyUpdate,
                        }))
                      }
                      className="mt-1 h-5 w-5 accent-[#0ea5e9] cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            {doneMessage && (
              <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs font-semibold text-primary flex items-center gap-2">
                <CheckCircle2 size={16} />
                <span>{doneMessage}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Button
                disabled={saving}
                onClick={() => submitPreferences(prefs)}
                className="flex-1 bg-primary hover:bg-sky-600 text-primary-foreground hover:bg-sky-600 font-black h-11 rounded-xl"
              >
                {saving ? "Saving..." : "Save Preferences"}
              </Button>
              <Button
                disabled={saving}
                variant="outline"
                onClick={handleUnsubscribeAll}
                className="border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300 h-11 rounded-xl font-bold gap-1.5"
              >
                <BellOff size={15} /> Unsubscribe All
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
