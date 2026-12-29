import React, { useState } from "react";
import { Link } from "wouter";
import {
  Bell,
  CheckCircle2,
  Headphones,
  Mail,
  Send,
  ShieldCheck,
} from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { DashboardLayout } from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import { pgFetch } from "@/lib/paygigs-api";
import { useToast } from "@/hooks/use-toast";

export default function SupportPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState(
    user
      ? [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
          user.username ||
          ""
      : ""
  );
  const [email, setEmail] = useState(user?.email || "");
  const [category, setCategory] = useState("general");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [ticketSent, setTicketSent] = useState<{ id: number } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      toast({
        variant: "destructive",
        title: "Missing fields",
        description: "Please fill in your name, email, subject, and message.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await pgFetch<{ ticket: { id: number }; message?: string }>(
        "/api/support/contact",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            category,
            subject: subject.trim(),
            message: message.trim(),
          }),
        }
      );
      setTicketSent({ id: res.ticket.id });
      setSubject("");
      setMessage("");
      toast({
        title: "Support ticket sent",
        description:
          res.message ||
          "Our team will reply to your email from partner@paygigs.online.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not send message",
        description: err?.message || "Please try again or email partner@paygigs.online.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header banner */}
      <div className="pg-card p-6 sm:p-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary">
            <Headphones className="h-4 w-4" />
            PayGigs Support Center
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground">
            How can we help you today?
          </h1>
          <p className="text-sm text-muted-foreground max-w-xl">
            Submit a support ticket below for fast assistance with hiring,
            freelancing contracts, social media tasks, deposits, withdrawals, or
            account security.
          </p>
        </div>
        <a
          href="mailto:partner@paygigs.online"
          className="inline-flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary hover:bg-primary/15 shrink-0"
        >
          <Mail className="h-4 w-4" />
          partner@paygigs.online
        </a>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Form */}
        <div className="lg:col-span-2 pg-card p-6 space-y-5">
          {ticketSent ? (
            <div className="py-10 text-center space-y-3">
              <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
              <h2 className="text-xl font-bold text-foreground">
                Ticket #{ticketSent.id} Received
              </h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Thank you for contacting PayGigs. Our team reviews every ticket
                and replies via{" "}
                <strong className="text-foreground">
                  partner@paygigs.online
                </strong>
                .
              </p>
              <button
                type="button"
                onClick={() => setTicketSent(null)}
                className="mt-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-lg font-bold text-foreground">
                Send a Support Request
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="general">General Question</option>
                    <option value="freelancers">Freelancers & Contracts</option>
                    <option value="tasks">Social Media Tasks</option>
                    <option value="deposits">Deposits & Billing</option>
                    <option value="withdrawals">Withdrawals & Payouts</option>
                    <option value="account">Account & Verification</option>
                    <option value="safety">Safety / Report</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary of your issue"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Message
                </label>
                <textarea
                  rows={6}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your question or issue with any relevant task, job, or transaction reference..."
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? "Sending..." : "Submit Support Ticket"}
              </button>
            </form>
          )}
        </div>

        {/* Side info */}
        <div className="space-y-4">
          <div className="pg-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Mail className="h-4 w-4 text-primary" />
              Direct Email
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Prefer email? Write directly to our support team anytime:
            </p>
            <a
              href="mailto:partner@paygigs.online"
              className="block text-sm font-bold text-primary hover:underline break-all"
            >
              partner@paygigs.online
            </a>
          </div>

          <div className="pg-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Account Safety
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Never share your password or payment PIN with anyone. Official
              PayGigs support only contacts you from{" "}
              <strong className="text-foreground">partner@paygigs.online</strong>.
            </p>
          </div>

          {user && (
            <div className="pg-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Bell className="h-4 w-4 text-primary" />
                Your Notifications
              </div>
              <p className="text-xs text-muted-foreground">
                Check task approvals, rejection reasons, contract updates, and
                platform alerts in your inbox.
              </p>
              <Link
                href="/inbox"
                className="inline-flex items-center justify-center rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-bold text-foreground hover:bg-muted w-full"
              >
                Open Notifications Inbox
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (user) {
    return (
      <DashboardLayout title="Support Center" subtitle="PayGigs help desk — partner@paygigs.online">
        {content}
      </DashboardLayout>
    );
  }

  return (
    <PublicShell>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">{content}</main>
    </PublicShell>
  );
}
