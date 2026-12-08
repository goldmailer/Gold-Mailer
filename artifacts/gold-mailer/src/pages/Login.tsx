import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLogin } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, Eye, EyeOff, RefreshCw } from "lucide-react";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type FormData = z.infer<typeof schema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const { t } = useLanguage();
  const [showPassword, setShowPassword] = useState(false);
  const [isGoldmailerLoading, setIsGoldmailerLoading] = useState(false);

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const loginMutation = useLogin({
    mutation: {
      onSuccess: (data: any) => {
        if (data?.user) {
          const token = data?.token || data?.authToken || data?.accessToken || "token_" + Date.now();
          localStorage.setItem("token", token);
          login(data.user);
          toast({ title: "Welcome back!", description: "Successfully logged in." });
          if (!data.user.isVerified) {
            sessionStorage.setItem("verify_email", data.user.email);
            setLocation("/verify-email");
          } else if (!data.user.profileComplete) {
            setLocation("/setup-profile");
          } else {
            setLocation("/dashboard");
          }
        }
      },
      onError: (err: any) => {
        toast({
          title: "Login failed",
          description: err?.data?.error || err?.message || "Invalid credentials",
          variant: "destructive",
        });
      },
    },
  });

  const handleGoldmailerAuth = () => {
    const redirectUri = `${window.location.origin}/auth/goldmailer/callback`;
    const state = Math.random().toString(36).substring(7);
    localStorage.setItem("oauth_state", state);
    window.location.href = `https://goldmailer.xyz/oauth/authorize?client_id=gld_8de4f4df561e7bb245f1af02&redirect_uri=https%3A%2F%2Ftasknest.name.ng%2Fauth%2Fgoldmailer%2Fcallback&response_type=code&scope=openid%20email%20profile`;
  };
  const handleGoldmailerLogin = handleGoldmailerAuth;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/">
            <div className="flex items-center justify-center gap-2 cursor-pointer">
              <img src="/favicon.svg" alt="Task Nest" className="w-8 h-8 rounded-lg" />
              <span className="text-white font-black text-2xl tracking-wide">
                Task <span className="text-primary">Nest</span>
              </span>
            </div>
          </Link>
          <h1 className="text-2xl font-bold mt-4 mb-1">
            {t("auth.welcomeBack")}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t("auth.signInToAccount")}
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-8 shadow-xl">
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((data) => loginMutation.mutate({ data }))}
              className="space-y-5"
            >
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("auth.emailAddress")}</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Mail
                          size={16}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        />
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
                        <Lock
                          size={16}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        />
                        <Input
                          {...field}
                          type={showPassword ? "text" : "password"}
                          placeholder={t("auth.password")}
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

              <div className="flex justify-end">
                <Link href="/forgot-password">
                  <span className="text-sm text-primary hover:underline cursor-pointer">
                    {t("auth.forgotPassword")}
                  </span>
                </Link>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:opacity-90 py-5 font-bold cursor-pointer"
                disabled={loginMutation.isPending}
                data-testid="button-login-submit"
              >
                {loginMutation.isPending ? t("auth.signingIn") : t("auth.signIn")}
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
              +₦50 Bonus
            </span>
          </a>
          <p className="text-center text-xs text-amber-400 font-semibold mt-2">
            Get a ₦50 bonus when you continue with GoldMailer!
          </p>

          <p className="text-center text-sm text-muted-foreground mt-6">
            {t("auth.noAccount")}{" "}
            <Link href="/register">
              <span className="text-primary hover:underline cursor-pointer font-bold">
                {t("auth.createAccount")}
              </span>
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
