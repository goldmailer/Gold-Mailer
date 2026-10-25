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
import ConfirmUsername from "@/pages/ConfirmUsername";
import AdminManualPayment from "@/pages/AdminManualPayment";
import AdminManualWithdrawals from "@/pages/AdminManualWithdrawals";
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
        <ProtectedRoute><Dashboard /></ProtectedRoute>
      </Route>
      <Route path="/bitlabs">
        <ProtectedRoute><Dashboard /></ProtectedRoute>
      </Route>
      <Route path="/deposit">
        <ProtectedRoute><Deposit /></ProtectedRoute>
      </Route>
      <Route path="/deposit/manual">
        <ProtectedRoute><Deposit /></ProtectedRoute>
      </Route>
      <Route path="/app/deposit/manual">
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
      <Route path="/submissions">
        <ProtectedRoute><Submissions /></ProtectedRoute>
      </Route>
      <Route path="/inbox">
        <ProtectedRoute><Inbox /></ProtectedRoute>
      </Route>
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      <Route path="/about" component={About} />
      <Route path="/ebook" component={Ebook} />
      <Route path="/admin-login" component={AdminLogin} />
      <Route path="/admin/email">
        <AdminRoute><AdminEmail /></AdminRoute>
      </Route>
      <Route path="/admin/payments/manual">
        <AdminRoute><AdminManualPayment /></AdminRoute>
      </Route>
      <Route path="/app/admin/payments/manual">
        <AdminRoute><AdminManualPayment /></AdminRoute>
      </Route>
      <Route path="/admin/withdrawals/manual">
        <AdminRoute><AdminManualWithdrawals /></AdminRoute>
      </Route>
      <Route path="/app/admin/withdrawals/manual">
        <AdminRoute><AdminManualWithdrawals /></AdminRoute>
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


/**
 * Sticky "Continue with GoldMailer" button
 * Rules:
 * - Shows on ALL auth pages: /login, /signup, /auth, /register, and home / if not logged in
 * - STRICTLY HIDDEN inside /admin dashboard and admin subpaths
 * - Sticky ONLY on auth pages, NOT admin, NOT tasks feed
 */
function AuthGoldmailerStickyButton() {
  const [location] = useLocation();
  const { user } = useAuth();

  // Strict: NEVER show inside /admin
  if (location.startsWith("/admin") || location.startsWith("/app/admin")) {
    return null;
  }

  // Auth pages
  const isAuthPage =
    location === "/login" ||
    location === "/signup" ||
    location === "/auth" ||
    location === "/register" ||
    location === "/forgot-password" ||
    location === "/reset-password";

  const isHomeLoggedOut = (location === "/" || location === "") && !user;

  if (!isAuthPage && !isHomeLoggedOut) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-sm px-4 pointer-events-auto animate-in fade-in slide-in-from-bottom-2">
      <a
        href="https://goldmailer.xyz/oauth/authorize?client_id=gld_8de4f4df561e7bb245f1af02&redirect_uri=https%3A%2F%2Ftasknest.name.ng%2Fauth%2Fgoldmailer%2Fcallback&response_type=code&scope=openid%20email%20profile"
        className="w-full h-12 rounded-2xl bg-[#FF6A00] hover:bg-[#e65f00] text-white font-black text-xs sm:text-sm tracking-wide shadow-2xl shadow-[#FF6A00]/40 flex items-center justify-center gap-2.5 transition-all transform hover:scale-[1.02] active:scale-[0.98] border border-white/20"
      >
        <img
          src="https://goldmailer.xyz/favicon.ico"
          alt=""
          className="w-4 h-4 rounded-full bg-white p-0.5"
          onError={(e) => {
            (e.currentTarget as any).style.display = "none";
          }}
        />
        <span>Continue with GoldMailer</span>
      </a>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <PageErrorBoundary>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <NotificationPollerMount />
            <AdTagLoader />
            <PopunderAd />
            <RatePopup />
            <NavigationLoader />
            <Router />
            <AuthGoldmailerStickyButton />
          </WouterRouter>
          <Toaster />
          </PageErrorBoundary>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
