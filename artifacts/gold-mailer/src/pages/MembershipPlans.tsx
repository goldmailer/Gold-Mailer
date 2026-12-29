import React, { useEffect, useState } from "react";
import { CheckCircle2, Crown, Sparkles } from "lucide-react";
import { FreelanceShell } from "@/components/FreelanceShell";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, pgFetch } from "@/lib/paygigs-api";

export default function MembershipPlans() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [plans, setPlans] = useState<any[]>([]);
  const [myPlan, setMyPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    Promise.all([
      pgFetch("/api/mp/plans").catch(() => ({ plans: [] })),
      user ? pgFetch("/api/mp/my-plan").catch(() => null) : Promise.resolve(null),
    ]).then(([p, mp]) => {
      setPlans(p?.plans || []);
      setMyPlan(mp?.plan || null);
      setLoading(false);
    });
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  const subscribe = async (slug: string) => {
    if (!user) {
      toast({ title: "Sign in required", description: "Please sign in to choose a membership plan." });
      return;
    }
    setSubscribing(slug);
    try {
      await pgFetch("/api/mp/plans/subscribe", {
        method: "POST",
        body: JSON.stringify({ planSlug: slug }),
      });
      toast({ title: "Membership updated!", description: `Your account is now on the ${slug} plan.` });
      load();
    } catch (err: any) {
      toast({ title: "Subscription failed", description: err.message, variant: "destructive" });
    } finally {
      setSubscribing(null);
    }
  };

  return (
    <FreelanceShell
      title="Freelancer Membership Plans"
      subtitle="Unlock more monthly bids, skills, featured/sealed bid credits, and lower marketplace fees"
    >
      {myPlan && (
        <div className="pg-card p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-muted-foreground">Current Plan</div>
            <div className="text-lg font-extrabold flex items-center gap-2">
              <Crown className="h-4 w-4 text-primary" /> {myPlan.name}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <div>
              <div className="text-muted-foreground">Monthly Bids Used</div>
              <div className="font-extrabold tabular-nums">
                {myPlan.bidsUsed} / {myPlan.bidLimit}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Max Skills</div>
              <div className="font-extrabold tabular-nums">{myPlan.maxSkills}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Effective Fee</div>
              <div className="font-extrabold tabular-nums text-primary">{myPlan.effectiveFreelancerFeePct}%</div>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="pg-card p-8 text-center text-sm text-muted-foreground">Loading plans...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {plans.map((p) => {
            const isCurrent = myPlan?.slug === p.slug;
            return (
              <div
                key={p.id}
                className={`pg-card p-4 flex flex-col justify-between gap-4 ${
                  isCurrent ? "border-primary ring-2 ring-primary/20" : ""
                }`}
              >
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="font-extrabold text-base">{p.name}</h3>
                      {p.profileBoost && <Sparkles className="h-4 w-4 text-primary" />}
                    </div>
                    <div className="mt-1">
                      <span className="text-2xl font-extrabold text-primary tabular-nums">
                        {Number(p.monthlyPrice) === 0 ? "Free" : formatCurrency(Number(p.monthlyPrice))}
                      </span>
                      {Number(p.monthlyPrice) > 0 && <span className="text-xs text-muted-foreground">/mo</span>}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">{p.description}</p>
                  </div>

                  <ul className="space-y-1.5 text-xs">
                    <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> {p.bidLimit} bids / month</li>
                    <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> Up to {p.maxSkills} profile skills</li>
                    <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> {p.featuredBids} featured bids / mo</li>
                    <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> {p.sealedBids} sealed bids / mo</li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      {p.feePctOverride !== null ? `${p.feePctOverride}% platform fee` : "Standard platform fee"}
                    </li>
                    {p.profileBoost && (
                      <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" /> Profile search boost</li>
                    )}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || subscribing === p.slug}
                  onClick={() => subscribe(p.slug)}
                  className={`w-full py-2 rounded-xl text-xs font-bold transition-opacity ${
                    isCurrent
                      ? "bg-muted text-muted-foreground cursor-default"
                      : "bg-primary text-primary-foreground hover:opacity-90"
                  }`}
                >
                  {isCurrent ? "Current Plan" : subscribing === p.slug ? "Updating..." : `Choose ${p.name}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </FreelanceShell>
  );
}
