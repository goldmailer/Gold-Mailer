import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Mail, Lock, Eye, EyeOff, Shield, ChevronRight, CheckCircle2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useLiveCurrency, getLiveUsdToNgnRate } from "@/lib/currency";

const formSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type FormValues = z.infer<typeof formSchema>;

const TERMS = `
Welcome to Task Nest & Gold Mailer! By creating an account, you agree to:

1. One Account Per Person: Multi-accounting and automated bot activity are strictly prohibited.
2. Honest Micro-Tasks: All completed tasks and surveys are subject to audit before payouts.
3. Anti-Spam Human Verification: You agree to verify your email to ensure real human participation.
4. Privacy: We protect your data and do not sell your personal contact details to third parties.
`;

export default function Register() {
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const { t } = useLanguage();
  const [showPassword, setShowPassword] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [agreed, setAgreed] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoldmailerLoading, setIsGoldmailerLoading] = useState(false);
  const { convert } = useLiveCurrency();
  const ngnRate = getLiveUsdToNgnRate() || 1328.78;
  const bonusConverted = convert(50 / (ngnRate > 10 ? ngnRate : 1328.78));
  const goldmailerBonusText = `${bonusConverted.symbol}${bonusConverted.formatted}`;

  // Extract referral code from URL if present
  const searchParams = new URLSearchParams(window.location.search);
  const refCode = searchParams.get("ref") || "";

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const handleGoldmailerAuth = () => {
    const redirectUri = `${window.location.origin}/auth/goldmailer/callback`;
    const state = Math.random().toString(36).substring(7);
    localStorage.setItem("oauth_state", state);
    window.location.href = `https://goldmailer.xyz/oauth/authorize?client_id=gld_8de4f4df561e7bb245f1af02&redirect_uri=https%3A%2F%2Ftasknest.name.ng%2Fauth%2Fgoldmailer%2Fcallback&response_type=code&scope=openid%20email%20profile`;
  };

  const onSubmit = async (data: FormValues) => {
    if (!agreed) {
      toast({
        title: "Terms of Service Required",
        description: "Please accept the Terms of Service to create an account.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: data.email.trim().toLowerCase(),
          password: data.password,
          referralCode: refCode || undefined,
        }),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || "Failed to create account. Please try again.");
      }

      sessionStorage.setItem("verify_email", data.email.trim().toLowerCase());
      toast({
        title: "Account Created!",
        description: result.message || "A 6-digit verification code has been dispatched to your email.",
      });
      setLocation(`/verify-email?email=${encodeURIComponent(data.email.trim().toLowerCase())}`);
    } catch (err: any) {
      toast({
        title: "Registration Failed",
        description: err.message || "An unexpected error occurred",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (showTerms) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-primary/10 border-b border-border p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-3">
              <Shield size={24} className="text-primary" />
            </div>
            <h2 className="text-xl font-bold">Terms of Service & Privacy Policy</h2>
            <p className="text-muted-foreground text-sm mt-1">Please read and agree to continue</p>
          </div>
          <div className="p-6">
            <div className="bg-background rounded-xl border border-border p-4 h-56 overflow-y-auto text-sm text-muted-foreground leading-relaxed whitespace-pre-line mb-6">
              {TERMS}
            </div>
            <label className="flex items-center gap-3 cursor-pointer mb-6 p-3 rounded-lg hover:bg-accent/50 transition-colors">
              <input
                type="checkbox"
                data-testid="checkbox-terms"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-5 h-5 rounded accent-primary"
              />
              <span className="text-sm text-foreground">
                I have read and agree to the Terms of Service and Privacy Policy
              </span>
            </label>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setShowTerms(false)}>
                Close
              </Button>
              <Button
                className="flex-1 bg-primary text-primary-foreground hover:opacity-90 font-bold"
                onClick={() => {
                  setAgreed(true);
                  setShowTerms(false);
                }}
                data-testid="button-terms-agree"
              >
                Agree & Continue <ChevronRight size={16} className="ml-1" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link href="/">
            <div className="flex items-center justify-center gap-2 cursor-pointer">
              <img src="/favicon.svg" alt="Task Nest" className="w-8 h-8 rounded-lg" />
              <span className="text-white font-black text-2xl tracking-wide">
                Task <span className="text-primary">Nest</span>
              </span>
            </div>
          </Link>
          <h1 className="text-2xl font-bold mt-4 mb-1">{t("auth.createAccount")}</h1>
          <p className="text-muted-foreground text-sm">{t("auth.startEarning")}</p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex items-center gap-2.5 text-xs text-muted-foreground">
            <CheckCircle2 size={16} className="text-primary shrink-0" />
            <span>Join thousands of earners worldwide. Fast & secure signup.</span>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("auth.emailAddress")}</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          {...field}
                          type="email"
                          placeholder="you@example.com"
                          data-testid="input-email"
                          className="pl-9"
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("auth.password")}</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          {...field}
                          type={showPassword ? "text" : "password"}
                          placeholder="At least 6 characters"
                          data-testid="input-password"
                          className="pl-9 pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {refCode && (
                <div className="text-xs bg-muted/50 border border-border rounded-lg p-2.5 flex items-center justify-between text-muted-foreground">
                  <span>Referred by:</span>
                  <span className="font-mono font-bold text-primary">{refCode}</span>
                </div>
              )}

              <div className="flex items-start gap-2 pt-1 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  id="agree-checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 rounded accent-primary cursor-pointer"
                />
                <label htmlFor="agree-checkbox" className="cursor-pointer leading-tight">
                  I agree to the{" "}
                  <button
                    type="button"
                    onClick={() => setShowTerms(true)}
                    className="text-primary hover:underline font-medium"
                  >
                    Terms of Service & Privacy Policy
                  </button>
                </label>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:opacity-90 py-5 font-bold mt-2 cursor-pointer"
                disabled={isSubmitting}
                data-testid="button-register-submit"
              >
                {isSubmitting ? "Creating Account..." : "Create Account"}
              </Button>
            </form>
          </Form>

          {/* OR Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase font-bold tracking-wider">
              <span className="bg-card px-3 text-muted-foreground">Or continue with</span>
            </div>
          </div>

          {/* Goldmailer Button — Bold & Thick at the Bottom */}
          <a
            href="https://goldmailer.xyz/oauth/authorize?client_id=gld_8de4f4df561e7bb245f1af02&redirect_uri=https%3A%2F%2Ftasknest.name.ng%2Fauth%2Fgoldmailer%2Fcallback&response_type=code&scope=openid%20email%20profile"
            style={{
              background: "#FF6A00",
              color: "white",
              padding: "10px 18px",
              borderRadius: "12px",
              textDecoration: "none",
              fontWeight: "bold",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              width: "100%",
            }}
            data-testid="button-goldmailer-oauth"
          >
            <span>Continue with GoldMailer</span>
            <span
              style={{
                background: "rgba(0, 0, 0, 0.25)",
                color: "#FEF08A",
                padding: "2px 8px",
                borderRadius: "999px",
                fontSize: "11px",
                fontWeight: 800,
              }}
            >
              +{goldmailerBonusText} Bonus
            </span>
          </a>
          <p className="text-center text-xs text-amber-400 font-semibold -mt-2">
            New users get a {goldmailerBonusText} welcome bonus when registering with GoldMailer!
          </p>

          <p className="text-center text-sm text-muted-foreground pt-2 border-t border-border">
            {t("auth.alreadyHaveAccount")}{" "}
            <Link href="/login">
              <span className="text-primary hover:underline cursor-pointer font-bold">{t("auth.signIn")}</span>
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
