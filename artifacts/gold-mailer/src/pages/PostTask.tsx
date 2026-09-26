import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Info, Megaphone, Sparkles, UserCheck, BriefcaseBusiness } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { taskTypes, type Wallets } from "@/lib/marketplace";

export default function PostTask() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    title: "",
    taskType: taskTypes[0],
    description: "",
    proofType: "screenshot",
    taskUrl: "",
    workersNeeded: "10",
    approvalType: "auto" as "auto" | "manual",
  });

  const { data: wallets, isLoading } = useQuery<Wallets>({
    queryKey: ["marketplace-wallets"],
    queryFn: async () => {
      const response = await fetch("/api/marketplace/wallets", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load wallet");
      return response.json();
    },
  });

  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/marketplace/tasks", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          approval_type: form.approvalType,
          workersNeeded: Number(form.workersNeeded),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to post task");
      return data;
    },
    onSuccess: () => {
      toast({
        title: "Task posted successfully!",
        description:
          form.approvalType === "auto"
            ? "Auto Approve (AI Check) is active. Workers will be verified by AI and paid instantly from your locked budget."
            : "Manual Approve is active. Review and click Approve/Reject on worker submissions in My Tasks.",
      });
      setLocation("/my-tasks");
    },
    onError: (error: Error) =>
      toast({ title: "Could not post task", description: error.message, variant: "destructive" }),
  });

  const walletBalance = user?.isAdmin ? wallets?.adminWallet ?? 0 : wallets?.advertisingWallet ?? 0;
  const walletLabel = user?.isAdmin ? "Admin Wallet" : "Advertising Wallet";

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="px-4 pb-16 pt-20 sm:ml-16">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/tasks"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={15} /> Back to tasks
            </Link>
            <Link href="/my-tasks">
              <Button variant="outline" size="sm" className="gap-2 border-primary/40 text-primary">
                <BriefcaseBusiness size={14} /> Manage My Tasks (/my-tasks)
              </Button>
            </Link>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
            <section className="rounded-3xl border border-white/5 bg-card p-6 sm:p-8">
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-primary">
                {user?.isAdmin ? "Admin marketplace" : "Advertise"}
              </p>
              <h1 className="mt-2 text-3xl font-black">Post a task</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Reach workers who can complete simple actions and provide screenshot proof.
              </p>

              <div className="mt-8 space-y-5">
                <label className="block text-sm font-bold">
                  Task title
                  <input
                    value={form.title}
                    onChange={(event) => update("title", event.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    placeholder="Example: Follow our Instagram page"
                  />
                </label>

                <label className="block text-sm font-bold">
                  Task type
                  <select
                    value={form.taskType}
                    onChange={(event) => update("taskType", event.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                  >
                    {taskTypes.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-bold">
                  Task link / URL (optional)
                  <input
                    value={form.taskUrl}
                    onChange={(event) => update("taskUrl", event.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    placeholder="https://..."
                  />
                </label>

                <label className="block text-sm font-bold">
                  Instructions
                  <textarea
                    value={form.description}
                    onChange={(event) => update("description", event.target.value)}
                    rows={5}
                    className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    placeholder="Tell workers exactly what to do and what counts as valid proof."
                  />
                </label>

                <div className="grid gap-5 sm:grid-cols-2">
                  <label className="block text-sm font-bold">
                    Proof required
                    <select
                      value={form.proofType}
                      onChange={(event) => update("proofType", event.target.value)}
                      className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    >
                      <option value="screenshot">Screenshot</option>
                      <option value="link">Link</option>
                      <option value="text">Text</option>
                    </select>
                  </label>

                  <label className="block text-sm font-bold">
                    Workers needed
                    <input
                      type="number"
                      min="1"
                      value={form.workersNeeded}
                      onChange={(event) => update("workersNeeded", event.target.value)}
                      className="mt-2 w-full rounded-xl border border-white/10 bg-background p-3 outline-none focus:border-primary"
                    />
                  </label>
                </div>

                {/* Approval Type Choice - 2 Radio Buttons (Default: Auto Approve) */}
                <div className="space-y-3 pt-1">
                  <span className="block text-sm font-bold">Approval Type</span>
                  <div className="grid gap-3">
                    <label
                      onClick={() => update("approvalType", "auto")}
                      className={`flex items-start gap-3.5 rounded-2xl border p-4 cursor-pointer transition-all ${
                        form.approvalType === "auto"
                          ? "border-[#00ff88] bg-[#00ff88]/10"
                          : "border-white/10 bg-background hover:border-white/25"
                      }`}
                    >
                      <input
                        type="radio"
                        name="approval_type"
                        value="auto"
                        checked={form.approvalType === "auto"}
                        onChange={() => update("approvalType", "auto")}
                        className="mt-1 h-4 w-4 accent-[#00ff88]"
                      />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-white flex items-center gap-1.5">
                            <Sparkles size={15} className="text-[#00ff88]" />
                            Auto Approve (AI Check) - Recommended
                          </span>
                          <span className="rounded-md bg-[#00ff88]/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#00ff88]">
                            [AI Auto]
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          AI will check screenshot and auto pay worker instantly
                        </p>
                      </div>
                    </label>

                    <label
                      onClick={() => update("approvalType", "manual")}
                      className={`flex items-start gap-3.5 rounded-2xl border p-4 cursor-pointer transition-all ${
                        form.approvalType === "manual"
                          ? "border-amber-400 bg-amber-400/10"
                          : "border-white/10 bg-background hover:border-white/25"
                      }`}
                    >
                      <input
                        type="radio"
                        name="approval_type"
                        value="manual"
                        checked={form.approvalType === "manual"}
                        onChange={() => update("approvalType", "manual")}
                        className="mt-1 h-4 w-4 accent-amber-400"
                      />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-white flex items-center gap-1.5">
                            <UserCheck size={15} className="text-amber-400" />
                            Manual Approve (You Check)
                          </span>
                          <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                            [Manual Review]
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          You will review and click Approve/Reject
                        </p>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                  Task pricing is controlled by the Task Nest admin panel. Your task budget is locked upon posting and paid out to verified workers.
                </div>

                <Button
                  disabled={
                    mutation.isPending ||
                    !form.title.trim() ||
                    form.description.trim().length < 10 ||
                    Number(form.workersNeeded) < 1
                  }
                  onClick={() => mutation.mutate()}
                  className="mt-3 w-full bg-primary py-6 text-primary-foreground font-black"
                >
                  {mutation.isPending ? "Posting task..." : "Post Task"}
                </Button>
              </div>
            </section>

            <aside className="space-y-4">
              <div className="rounded-3xl border border-white/5 bg-card p-5">
                <div className="flex items-center gap-2 text-primary">
                  <Megaphone size={18} />
                  <span className="font-bold">{walletLabel}</span>
                </div>
                <p className="mt-4 text-3xl font-black">
                  {isLoading ? "—" : `$${walletBalance.toFixed(2)}`}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {user?.isAdmin
                    ? "Task funding is deducted from the admin wallet."
                    : "Only this wallet can fund tasks. Your Earning Wallet cannot be used for advertising."}
                </p>
                <Link href="/deposit">
                  <Button variant="outline" className="mt-4 w-full border-primary/30 text-primary">
                    Deposit to advertise
                  </Button>
                </Link>
              </div>

              <div className="rounded-3xl border border-white/5 bg-card p-5">
                <div className="flex items-center gap-2">
                  <Info size={17} className="text-primary" />
                  <span className="font-bold">How approval works</span>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  <strong>Auto Approve (AI Check):</strong> Our AI inspects the worker&apos;s screenshot against your task title and description. Verified proofs are paid immediately from your locked budget.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  <strong>Manual Approve:</strong> Proofs stay pending until you click Approve or Reject in <Link href="/my-tasks" className="text-primary underline">My Tasks</Link>.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
