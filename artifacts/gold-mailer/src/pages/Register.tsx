import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRegister } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff, Mail, Lock, Shield, ChevronRight, Phone, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/i18n/LanguageContext";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  phone: z
    .string()
    .min(7, "WhatsApp phone number is required for human verification to reduce spam")
    .regex(/^[\d\s+\-()]+$/, "Enter a valid phone number (e.g. +234 801 234 5678 or 08012345678)"),
  country: z.string().default("NG"),
});

type FormData = z.infer<typeof schema>;

const TERMS = `TERMS OF SERVICE
By using Task Nest, you agree to use the service lawfully, provide accurate account information, and keep your login details secure.

Wallet deposits and withdrawals may be reviewed before approval. Do not submit false information, misuse payment callbacks, bypass access controls, or interfere with another account.

ANTI-SPAM & HUMAN VERIFICATION:
To prevent spam, multi-accounting, and bot exploitation, every new account must provide a genuine WhatsApp phone number. A 6-digit security code is dispatched via WhatsApp to confirm human identity before account activation.

Task Nest collects the information needed to provide the service, process account activity, prevent abuse, and provide support. We do not sell personal information. Read the full Terms and Privacy Policy at TaskNest.name.ng/terms and TaskNest.name.ng/privacy.

Questions: 1xemailsupportbox@gmail.com`;

export default function Register() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { t } = useLanguage();
  const [showTerms, setShowTerms] = useState(true);
  const [agreed, setAgreed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      password: "",
      phone: "",
      country: "NG",
    },
  });

  const registerMutation = useRegister({
    mutation: {
      onSuccess: (data: any) => {
        const email = form.getValues("email");
        const phone = form.getValues("phone");
        sessionStorage.setItem("verify_email", email);
        sessionStorage.setItem("verify_phone", data?.phone || phone);
        if (data?.maskedPhone) {
          sessionStorage.setItem("verify_masked_phone", data.maskedPhone);
        }
        if (data?.devCode) {
          sessionStorage.setItem("verify_dev_code", data.devCode);
        } else {
          sessionStorage.removeItem("verify_dev_code");
        }
        toast({
          title: "WhatsApp Verification Code Sent",
          description: data?.message || "Please check your WhatsApp for your 6-digit human verification code.",
        });
        setLocation("/verify-email");
      },
      onError: (err: any) => {
        toast({
          title: "Registration failed",
          description: err?.data?.error || err?.message || "Something went wrong",
          variant: "destructive",
        });
      },
    },
  });

  const refCode = new URLSearchParams(window.location.search).get("ref") || undefined;

  const onSubmit = (data: FormData) => {
    registerMutation.mutate({
      data: {
        ...data,
        referralCode: refCode,
      } as any,
    });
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
              <Button variant="outline" className="flex-1" onClick={() => setLocation("/")}>
                Decline
              </Button>
              <Button
                className="flex-1 bg-primary text-primary-foreground hover:opacity-90"
                disabled={!agreed}
                onClick={() => setShowTerms(false)}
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
          {/* Anti-Spam Human Verification Notification Box */}
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 flex items-start gap-3 text-xs text-muted-foreground">
            <ShieldCheck size={20} className="text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-foreground flex items-center gap-1.5 text-xs text-emerald-400">
                Anti-Spam Human Verification
              </span>
              <p className="mt-0.5 leading-relaxed text-[11px] text-muted-foreground">
                To prevent spam bots and ensure only real people join, provide your WhatsApp number below to receive your 6-digit verification code.
              </p>
            </div>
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
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel className="flex items-center gap-1.5">
                        <span>WhatsApp Phone Number</span>
                      </FormLabel>
                      <span className="text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                        Human Verification
                      </span>
                    </div>
                    <FormControl>
                      <div className="relative">
                        <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          {...field}
                          type="tel"
                          placeholder="+234 801 234 5678 or 08012345678"
                          data-testid="input-phone"
                          className="pl-9"
                        />
                      </div>
                    </FormControl>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Your 6-digit human verification code will be sent via WhatsApp.
                    </p>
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
                          placeholder="Minimum 6 characters"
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

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:opacity-90 py-5 font-bold mt-2"
                disabled={registerMutation.isPending}
                data-testid="button-register-submit"
              >
                {registerMutation.isPending ? "Sending Verification Code..." : "Create Account & Verify via WhatsApp"}
              </Button>
            </form>
          </Form>

          <p className="text-center text-sm text-muted-foreground pt-2 border-t border-border">
            {t("auth.alreadyHaveAccount")}{" "}
            <Link href="/login">
              <span className="text-primary hover:underline cursor-pointer font-medium">{t("auth.signIn")}</span>
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
