import { useEffect, useRef } from "react";
import { useAuth, getDashboardPath } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import GoldmailerCallback from "@/pages/GoldmailerCallback";
import AdminEmail from "@/pages/AdminEmail";
import PerformTask from "@/pages/PerformTask";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import {
  ProtectedRoute,
  AdvertiserRoute,
  HirerRoute,
  AdvertiserOrHirerRoute,
  MessagingRoute,
  EarnerRoute,
  FreelancerRoute,
  AdminRoute,
} from "@/components/ProtectedRoute";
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
import Advertise from "@/pages/Advertise";
import Ebook from "@/pages/Ebook";
import Unsubscribe from "@/pages/Unsubscribe";
import ConfirmUsername from "@/pages/ConfirmUsername";
import Analysis from "@/pages/Analysis";
import RatePopup from "@/components/RatePopup";
import AdvertiserDashboard from "@/pages/AdvertiserDashboard";
import HirerDashboard from "@/pages/HirerDashboard";
import FreelancerDashboard from "@/pages/FreelancerDashboard";
import EarnerDashboard from "@/pages/EarnerDashboard";
import Freelancers from "@/pages/Freelancers";
import FreelancerProfile from "@/pages/FreelancerProfile";
import FreelancerSetup from "@/pages/FreelancerSetup";
import Jobs from "@/pages/Jobs";
import JobDetails from "@/pages/JobDetails";
import PostJob from "@/pages/PostJob";
import MyJobs from "@/pages/MyJobs";
import PublicTasks from "@/pages/PublicTasks";
import TaskDetails from "@/pages/TaskDetails";
import Messages from "@/pages/Messages";
import FollowersList from "@/pages/FollowersList";
import ReviewsPage from "@/pages/ReviewsPage";
import WalletDiamonds from "@/pages/WalletDiamonds";
import SupportPage from "@/pages/SupportPage";
import ProjectsMarketplace from "@/pages/ProjectsMarketplace";
import PostProject from "@/pages/PostProject";
import ContestsMarketplace from "@/pages/ContestsMarketplace";
import ProjectWorkspace from "@/pages/ProjectWorkspace";
import MembershipPlans from "@/pages/MembershipPlans";
import AdminMarketplace from "@/pages/AdminMarketplace";

function FreelancerSetupRedirect() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation("/freelancer/setup", { replace: true });
  }, [setLocation]);
  return null;
}

function RealGoldmailerStartRedirect() {
  useEffect(() => {
    const query = typeof window !== "undefined" ? window.location.search : "";
    window.location.replace(`/api/auth/goldmailer/start${query}`);
  }, []);
  return null;
}

function DashboardRedirect() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (!user) return;
    setLocation(getDashboardPath(user.accountType), { replace: true });
  }, [user, setLocation]);
  return null;
}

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
      <Route path="/auth/goldmailer/authorize" component={RealGoldmailerStartRedirect} />
      <Route path="/oauth/authorize" component={RealGoldmailerStartRedirect} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/profile/:id/followers">
        <FollowersList mode="followers" />
      </Route>
      <Route path="/profile/:id/following">
        <FollowersList mode="following" />
      </Route>
      <Route path="/followers">
        <ProtectedRoute><FollowersList mode="followers" /></ProtectedRoute>
      </Route>
      <Route path="/following">
        <ProtectedRoute><FollowersList mode="following" /></ProtectedRoute>
      </Route>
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
      <Route path="/advertiser-dashboard">
        <AdvertiserRoute><AdvertiserDashboard /></AdvertiserRoute>
      </Route>
      <Route path="/hirer-dashboard">
        <HirerRoute><HirerDashboard /></HirerRoute>
      </Route>
      <Route path="/earner-dashboard">
        <EarnerRoute><EarnerDashboard /></EarnerRoute>
      </Route>
      <Route path="/dashboard">
        <ProtectedRoute><DashboardRedirect /></ProtectedRoute>
      </Route>
      <Route path="/dashboard/legacy">
        <ProtectedRoute><DashboardRedirect /></ProtectedRoute>
      </Route>
      <Route path="/dashboard/surveys">
        <EarnerRoute><Surveys /></EarnerRoute>
      </Route>
      <Route path="/surveys">
        <EarnerRoute><Surveys /></EarnerRoute>
      </Route>
      <Route path="/dashboard/bitlabs">
        <EarnerRoute><Surveys /></EarnerRoute>
      </Route>
      <Route path="/bitlabs">
        <EarnerRoute><Surveys /></EarnerRoute>
      </Route>
      <Route path="/deposit">
        <AdvertiserOrHirerRoute><Deposit /></AdvertiserOrHirerRoute>
      </Route>
      <Route path="/withdraw">
        <EarnerRoute><Withdraw /></EarnerRoute>
      </Route>
      <Route path="/app/withdraw">
        <EarnerRoute><Withdraw /></EarnerRoute>
      </Route>
      <Route path="/transactions">
        <ProtectedRoute><Transactions /></ProtectedRoute>
      </Route>
      <Route path="/wallet">
        <ProtectedRoute><WalletDiamonds /></ProtectedRoute>
      </Route>
      <Route path="/reviews">
        <ProtectedRoute><ReviewsPage /></ProtectedRoute>
      </Route>
      <Route path="/messages">
        <MessagingRoute><Messages /></MessagingRoute>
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

      <Route path="/freelancers" component={Freelancers} />
      <Route path="/freelancers/:id" component={FreelancerProfile} />
      <Route path="/freelancer/dashboard">
        <FreelancerRoute><FreelancerDashboard /></FreelancerRoute>
      </Route>
      <Route path="/freelancer/setup">
        <FreelancerRoute><FreelancerSetup /></FreelancerRoute>
      </Route>
      <Route path="/register-freelancer">
        <ProtectedRoute><FreelancerSetupRedirect /></ProtectedRoute>
      </Route>
      <Route path="/projects" component={ProjectsMarketplace} />
      <Route path="/projects/:id" component={ProjectsMarketplace} />
      <Route path="/post-project">
        <HirerRoute><PostProject /></HirerRoute>
      </Route>
      <Route path="/contests" component={ContestsMarketplace} />
      <Route path="/contests/:id" component={ContestsMarketplace} />
      <Route path="/workspace/:id">
        <ProtectedRoute><ProjectWorkspace /></ProtectedRoute>
      </Route>
      <Route path="/freelancer/plans" component={MembershipPlans} />
      <Route path="/jobs" component={Jobs} />
      <Route path="/earner/jobs/:id/perform">
        {() => <PerformTask mode="job" />}
      </Route>
      <Route path="/jobs/:id/perform">
        {() => <PerformTask mode="job" />}
      </Route>
      <Route path="/jobs/:id" component={JobDetails} />
      <Route path="/post-job">
        <AdvertiserRoute><PostJob /></AdvertiserRoute>
      </Route>
      <Route path="/my-jobs">
        <AdvertiserRoute><MyJobs /></AdvertiserRoute>
      </Route>
      <Route path="/tasks" component={PublicTasks} />
      <Route path="/earner/tasks/:id/perform">
        {() => <PerformTask mode="task" />}
      </Route>
      <Route path="/tasks/:id/perform">
        {() => <PerformTask mode="task" />}
      </Route>
      <Route path="/tasks/:id">
        {() => <PerformTask mode="task" />}
      </Route>
      <Route path="/marketplace">
        <EarnerRoute><Marketplace feedType="task" /></EarnerRoute>
      </Route>
      <Route path="/microjobs">
        <EarnerRoute><Marketplace feedType="microjob" /></EarnerRoute>
      </Route>
      <Route path="/post-task">
        <AdvertiserRoute><PostTask initialItemType="task" /></AdvertiserRoute>
      </Route>
      <Route path="/post-microjob">
        <AdvertiserRoute><PostTask initialItemType="microjob" /></AdvertiserRoute>
      </Route>
      <Route path="/my-tasks">
        <AdvertiserRoute><MyTasks /></AdvertiserRoute>
      </Route>
      <Route path="/analysis">
        <AdvertiserRoute><Analysis /></AdvertiserRoute>
      </Route>
      <Route path="/submissions">
        <EarnerRoute><Submissions /></EarnerRoute>
      </Route>
      <Route path="/inbox">
        <ProtectedRoute><Inbox /></ProtectedRoute>
      </Route>
      <Route path="/support" component={SupportPage} />
      <Route path="/support-center" component={SupportPage} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      <Route path="/about" component={About} />
      <Route path="/advertise" component={Advertise} />
      <Route path="/hire-workers" component={Advertise} />
      <Route path="/post-jobs" component={Advertise} />
      <Route path="/ebook" component={Ebook} />
      <Route path="/unsubscribe" component={Unsubscribe} />
      <Route path="/admin-login" component={AdminLogin} />
      <Route path="/admin/email">
        <AdminRoute><AdminEmail /></AdminRoute>
      </Route>
      <Route path="/admin/marketplace">
        <AdminRoute><AdminMarketplace /></AdminRoute>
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

      const isCrawler = /bot|crawl|spider|slurp|googlebot|google-inspectiontool|inspectiontool|googleother|adsbot|mediapartners|bingbot|yandex|baidu|duckduckbot|lighthouse|headlesschrome/i.test(navigator.userAgent || "");
      if (!isCrawler) fetch("/api/analytics/pageview", {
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

const ROUTE_SEO_META: Record<string, { title: string; description: string; canonicalPath: string }> = {
  "/": {
    title: "PayGigs – Hire Freelancers, Post Jobs & Earn from Tasks",
    description:
      "PayGigs is a global freelancing marketplace where clients hire freelancers online, post jobs and social media tasks, and earners earn money completing tasks.",
    canonicalPath: "/",
  },
  "/freelancers": {
    title: "Hire Freelancers Online | PayGigs",
    description:
      "Browse real registered freelancers by skill, category, country, rate, and rating. Message, hire, and manage contracts on PayGigs.",
    canonicalPath: "/freelancers",
  },
  "/jobs": {
    title: "Freelance Jobs & Online Gigs | PayGigs",
    description:
      "Explore freelance jobs posted by real clients worldwide. Apply or hire skilled professionals on paygigs.online.",
    canonicalPath: "/jobs",
  },
  "/tasks": {
    title: "Social Media Tasks – Earn Money Online | PayGigs",
    description:
      "Complete real social media tasks and online gigs on PayGigs to earn Diamonds redeemable in your local currency.",
    canonicalPath: "/tasks",
  },
  "/advertise": {
    title: "Post a Job or Social Media Task | PayGigs",
    description:
      "Hire freelancers online or post social media tasks and micro-jobs to promote your brand globally on PayGigs.",
    canonicalPath: "/advertise",
  },
  "/hire-workers": {
    title: "Hire Freelancers Online | PayGigs",
    description:
      "Hire verified freelancers and task workers worldwide on paygigs.online.",
    canonicalPath: "/freelancers",
  },
  "/post-jobs": {
    title: "Post a Job or Social Media Task | PayGigs",
    description:
      "Post freelance jobs and social media tasks with clear budgets and timelines on PayGigs.",
    canonicalPath: "/advertise",
  },
  "/about": {
    title: "About PayGigs – Freelancing & Micro-Tasks Marketplace",
    description:
      "Learn how PayGigs connects clients, freelancers, and online earners on paygigs.online.",
    canonicalPath: "/about",
  },
  "/support": {
    title: "Support Center | PayGigs",
    description:
      "Contact PayGigs support at partner@paygigs.online for help with jobs, tasks, contracts, deposits, and withdrawals.",
    canonicalPath: "/support",
  },
  "/support-center": {
    title: "Support Center | PayGigs",
    description:
      "Contact PayGigs support at partner@paygigs.online for help with jobs, tasks, contracts, deposits, and withdrawals.",
    canonicalPath: "/support",
  },
  "/register": {
    title: "Create Your Free Account | PayGigs",
    description:
      "Join PayGigs to earn from tasks, advertise campaigns, or hire skilled freelancers online.",
    canonicalPath: "/register",
  },
  "/signup": {
    title: "Create Your Free Account | PayGigs",
    description:
      "Join PayGigs to earn from tasks, advertise campaigns, or hire skilled freelancers online.",
    canonicalPath: "/register",
  },
  "/terms": {
    title: "Terms of Service | PayGigs",
    description: "Read the PayGigs Terms of Service at paygigs.online.",
    canonicalPath: "/terms",
  },
  "/privacy": {
    title: "Privacy Policy | PayGigs",
    description: "Read the PayGigs Privacy Policy at paygigs.online.",
    canonicalPath: "/privacy",
  },
};

function upsertMetaTag(selector: string, attrName: "name" | "property", attrValue: string, content: string) {
  let tag = document.querySelector(selector) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function removeCanonicalTag() {
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.remove();
}

function setCanonicalTag(url: string) {
  let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.appendChild(canonical);
  }
  canonical.href = url;
}

function RouteSeoManager() {
  const [location] = useLocation();
  const isFirstRender = useRef(true);

  useEffect(() => {
    const rawPath = (location || "/").split("?")[0].split("#")[0] || "/";
    const cleanPath = rawPath.replace(/\/+$/, "") || "/";
    const canonicalBase = "https://paygigs.online";
    const ogImageUrl = `${canonicalBase}/opengraph.jpg`;

    const meta = ROUTE_SEO_META[cleanPath];
    if (meta) {
      document.title = meta.title;
      const canonicalUrl = `${canonicalBase}${meta.canonicalPath}`;
      upsertMetaTag(
        'meta[name="robots"]',
        "name",
        "robots",
        "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
      );
      upsertMetaTag('meta[name="description"]', "name", "description", meta.description);
      upsertMetaTag('meta[property="og:title"]', "property", "og:title", meta.title);
      upsertMetaTag('meta[property="og:description"]', "property", "og:description", meta.description);
      upsertMetaTag('meta[property="og:url"]', "property", "og:url", canonicalUrl);
      upsertMetaTag('meta[property="og:image"]', "property", "og:image", ogImageUrl);
      upsertMetaTag('meta[name="twitter:title"]', "name", "twitter:title", meta.title);
      upsertMetaTag('meta[name="twitter:description"]', "name", "twitter:description", meta.description);
      upsertMetaTag('meta[name="twitter:image"]', "name", "twitter:image", ogImageUrl);
      setCanonicalTag(canonicalUrl);
      isFirstRender.current = false;
      return;
    }

    // Dynamic public detail routes: preserve server-injected title/description/JSON-LD on first load
    if (/^\/(freelancers|jobs|tasks)\/[^/]+$/.test(cleanPath)) {
      if (!isFirstRender.current) {
        const canonicalUrl = `${canonicalBase}${cleanPath}`;
        upsertMetaTag(
          'meta[name="robots"]',
          "name",
          "robots",
          "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
        );
        upsertMetaTag('meta[property="og:url"]', "property", "og:url", canonicalUrl);
        setCanonicalTag(canonicalUrl);
      }
      isFirstRender.current = false;
      return;
    }

    // Private/auth/dashboard/admin routes: never index
    upsertMetaTag('meta[name="robots"]', "name", "robots", "noindex, follow");
    removeCanonicalTag();
    isFirstRender.current = false;
  }, [location]);

  return null;
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TooltipProvider>
            <PageErrorBoundary>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <KeepAliveHeartbeat />
              <RouteSeoManager />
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
    </ThemeProvider>
  );
}

export default App;
