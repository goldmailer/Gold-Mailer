import { useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import GoldmailerAuthorize from "@/pages/GoldmailerAuthorize";
import GoldmailerCallback from "@/pages/GoldmailerCallback";
import AdminEmail from "@/pages/AdminEmail";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute, AdminRoute } from "@/components/ProtectedRoute";
import { PageErrorBoundary } from "@/components/PageErrorBoundary";
import { setAuthTokenGetter } from "@workspace/api-client-react";

setAuthTokenGetter(() => {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token") ||
    null
  );
});
import { useNotificationPoller } from "@/hooks/useNotifications";
import { PopunderAd } from "@/components/PopunderAd";
import { AdTagLoader } from "@/components/AdTagLoader";
import { NavigationLoader } from "@/components/NavigationLoader";

import AdminLogin from "@/pages/AdminLogin";
import MarketplaceHome from "@/pages/MarketplaceHome";
import Register from "@/pages/Register";
import VerifyEmail from "@/pages/VerifyEmail";
import Login from "@/pages/Login";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import SetupProfile from "@/pages/SetupProfile";
import Profile from "@/pages/Profile";
import Dashboard from "@/pages/Dashboard";
import Discover from "@/pages/Discover";
import Surveys from "@/pages/Surveys";
import Deposit from "@/pages/Deposit";
import Withdraw from "@/pages/Withdraw";
import Transactions from "@/pages/Transactions";
import Settings from "@/pages/Settings";
import Referrals from "@/pages/Referrals";
import Exchange from "@/pages/Exchange";
import Crypto from "@/pages/Crypto";
import Admin from "@/pages/Admin";
import Marketplace from "@/pages/Marketplace";
import PostTask from "@/pages/PostTask";
import MyTasks from "@/pages/MyTasks";
import Submissions from "@/pages/Submissions";
import Inbox from "@/pages/Inbox";
import NotFound from "@/pages/not-found";
import { Privacy, Terms } from "@/pages/Legal";
import About from "@/pages/About";
import Ebook from "@/pages/Ebook";
import Unsubscribe from "@/pages/Unsubscribe";
import ConfirmUsername from "@/pages/ConfirmUsername";
import Analysis from "@/pages/Analysis";
import RatePopup from "@/components/RatePopup";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={MarketplaceHome} />
      <Route path="/register" component={Register} />
      <Route path="/signup" component={Register} />
      <Route path="/login" component={Login} />
      <Route path="/auth" component={Login} />
      <Route path="/verify-email" component={VerifyEmail} />
      <Route path="/auth/goldmailer/callback" component={GoldmailerCallback} />
      <Route path="/auth/goldmailer/authorize" component={GoldmailerAuthorize} />
      <Route path="/oauth/authorize" component={GoldmailerAuthorize} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
            <Route path="/profile">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/profile/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/u/:username">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/socials">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/socials/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-social">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-social/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-socials">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-socials/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social-accounts">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social-accounts/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social-media">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social-media/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social-account">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/social-account/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-social-account">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-social-account/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-social-accounts">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/my-social-accounts/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/mysocial">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/mysocial/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/mysocials">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/mysocials/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/mysocialaccounts">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/mysocialaccounts/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/user/socials">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/user/socials/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/account/socials">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/account/socials/:subpath*">
        <ProtectedRoute><Profile /></ProtectedRoute>
      </Route>
      <Route path="/setup-profile" component={SetupProfile} />
      <Route path="/onboarding" component={SetupProfile} />
      <Route path="/onboarding/location" component={SetupProfile} />
      <Route path="/onboarding/:subpath*" component={SetupProfile} />

      <Route path="/discover">
        <ProtectedRoute><Discover /></ProtectedRoute>
      </Route>
      <Route path="/dashboard">
        <ProtectedRoute><Dashboard /></ProtectedRoute>
      </Route>
      <Route path="/dashboard/surveys">
        <ProtectedRoute><Surveys /></ProtectedRoute>
      </Route>
      <Route path="/surveys">
        <ProtectedRoute><Surveys /></ProtectedRoute>
      </Route>
      <Route path="/dashboard/bitlabs">
        <ProtectedRoute><Surveys /></ProtectedRoute>
      </Route>
      <Route path="/bitlabs">
        <ProtectedRoute><Surveys /></ProtectedRoute>
      </Route>
      <Route path="/deposit">
        <ProtectedRoute><Deposit /></ProtectedRoute>
      </Route>
      <Route path="/withdraw">
        <ProtectedRoute><Withdraw /></ProtectedRoute>
      </Route>
      <Route path="/app/withdraw">
        <ProtectedRoute><Withdraw /></ProtectedRoute>
      </Route>
      <Route path="/transactions">
        <ProtectedRoute><Transactions /></ProtectedRoute>
      </Route>
      <Route path="/wallet">
        <ProtectedRoute><Transactions /></ProtectedRoute>
      </Route>
      <Route path="/settings">
        <ProtectedRoute><Settings /></ProtectedRoute>
      </Route>
      <Route path="/referrals">
        <ProtectedRoute><Referrals /></ProtectedRoute>
      </Route>
      <Route path="/exchange">
        <ProtectedRoute><Exchange /></ProtectedRoute>
      </Route>
      <Route path="/crypto">
        <ProtectedRoute><Crypto /></ProtectedRoute>
      </Route>

      <Route path="/confirm-username">
        <ProtectedRoute><ConfirmUsername /></ProtectedRoute>
      </Route>

      <Route path="/tasks">
        <ProtectedRoute><Marketplace feedType="task" /></ProtectedRoute>
      </Route>
      <Route path="/microjobs">
        <ProtectedRoute><Marketplace feedType="microjob" /></ProtectedRoute>
      </Route>
      <Route path="/post-task">
        <ProtectedRoute><PostTask initialItemType="task" /></ProtectedRoute>
      </Route>
      <Route path="/post-microjob">
        <ProtectedRoute><PostTask initialItemType="microjob" /></ProtectedRoute>
      </Route>
      <Route path="/my-tasks">
        <ProtectedRoute><MyTasks /></ProtectedRoute>
      </Route>
      <Route path="/analysis">
        <ProtectedRoute><Analysis /></ProtectedRoute>
      </Route>
      <Route path="/submissions">
        <ProtectedRoute><Submissions /></ProtectedRoute>
      </Route>
      <Route path="/inbox">
        <ProtectedRoute><Inbox /></ProtectedRoute>
      </Route>
      <Route path="/support">
        <Inbox initialTab="support" />
      </Route>
      <Route path="/support-center">
        <Inbox initialTab="support" />
      </Route>
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      <Route path="/about" component={About} />
      <Route path="/ebook" component={Ebook} />
      <Route path="/unsubscribe" component={Unsubscribe} />
      <Route path="/admin-login" component={AdminLogin} />
      <Route path="/admin/email">
        <AdminRoute><AdminEmail /></AdminRoute>
      </Route>
      <Route path="/admin">
        <AdminRoute><Admin /></AdminRoute>
      </Route>
      <Route path="/admin/:subpath*">
        <AdminRoute><Admin /></AdminRoute>
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function NotificationPollerMount() {
  useNotificationPoller();
  return null;
}




function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "ssr_visitor";
  try {
    const existing = localStorage.getItem("tn_visitor_id");
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `tn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem("tn_visitor_id", generated);
    return generated;
  } catch {
    return `tn_${Date.now().toString(36)}`;
  }
}

function RouteAnalyticsTracker() {
  const [location] = useLocation();
  const isInitialMount = useRef(true);
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    const cleanPath = (location || "/").split("?")[0].split("#")[0] || "/";
    if (lastTrackedPath.current === cleanPath) return;
    lastTrackedPath.current = cleanPath;

    if (isInitialMount.current) {
      isInitialMount.current = false;
    } else {
      try {
        const w = window as any;
        if (typeof w.gtag === "function") {
          w.gtag("event", "page_view", {
            page_path: cleanPath,
            page_location: window.location.href,
            page_title: document.title,
          });
        }
      } catch {}
    }

    try {
      const visitorId = getOrCreateVisitorId();
      const token =
        localStorage.getItem("token") ||
        localStorage.getItem("authToken") ||
        localStorage.getItem("access_token") ||
        "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      fetch("/api/analytics/pageview", {
        method: "POST",
        headers,
        credentials: "include",
        keepalive: true,
        body: JSON.stringify({
          visitorId,
          path: cleanPath,
          referrer: document.referrer || "",
        }),
      }).catch(() => {});
    } catch {}
  }, [location]);

  return null;
}

function KeepAliveHeartbeat() {
  useEffect(() => {
    const ping = () => {
      fetch("/api/healthz", { method: "GET", cache: "no-store", keepalive: true }).catch(() => {});
    };
    const timer = window.setInterval(ping, 4 * 60 * 1000);
    const onResume = () => {
      if (document.visibilityState === "visible") ping();
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("online", ping);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("online", ping);
    };
  }, []);
  return null;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <PageErrorBoundary>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <KeepAliveHeartbeat />
            <RouteAnalyticsTracker />
            <NotificationPollerMount />
            <AdTagLoader />
            <PopunderAd />
            <RatePopup />
            <NavigationLoader />
            <Router />
            
          </WouterRouter>
          <Toaster />
          </PageErrorBoundary>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
