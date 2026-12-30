import { useAuth, getDashboardPath } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { useEffect, useRef } from "react";
import AdminLogin from "@/pages/AdminLogin";
import { PageErrorBoundary } from "@/components/PageErrorBoundary";
import { useToast } from "@/hooks/use-toast";

function RouteLoader({ text }: { text: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
      <div className="flex flex-col items-center gap-3">
        <div className="w-9 h-9 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-muted-foreground text-sm">{text}</p>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!loading && !user) {
      setLocation("/login");
    }
  }, [user, loading, setLocation]);

  if (loading || !user) {
    return <RouteLoader text={loading ? "Loading..." : "Redirecting to sign in..."} />;
  }

  return <PageErrorBoundary>{children}</PageErrorBoundary>;
}

export function AdvertiserRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const notifiedRef = useRef(false);

  const allowed = Boolean(user && (user.accountType === "advertiser" || user.isAdmin));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setLocation("/login");
      return;
    }
    if (!allowed) {
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        toast({
          title: "Access denied",
          description: "This feature is not available for your account type.",
          variant: "destructive",
        });
      }
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, loading, allowed, setLocation, toast]);

  if (loading || !user || !allowed) {
    return <RouteLoader text={loading ? "Loading..." : "Redirecting to your dashboard..."} />;
  }

  return <PageErrorBoundary>{children}</PageErrorBoundary>;
}

export function HirerRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const notifiedRef = useRef(false);

  const allowed = Boolean(user && (user.accountType === "hirer" || user.isAdmin));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setLocation("/login");
      return;
    }
    if (!allowed) {
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        toast({
          title: "Access denied",
          description: "This feature is not available for your account type.",
          variant: "destructive",
        });
      }
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, loading, allowed, setLocation, toast]);

  if (loading || !user || !allowed) {
    return <RouteLoader text={loading ? "Loading..." : "Redirecting to your dashboard..."} />;
  }

  return <PageErrorBoundary>{children}</PageErrorBoundary>;
}

export function AdvertiserOrHirerRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const notifiedRef = useRef(false);

  const allowed = Boolean(
    user && (user.accountType === "advertiser" || user.accountType === "hirer" || user.isAdmin)
  );

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setLocation("/login");
      return;
    }
    if (!allowed) {
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        toast({
          title: "Access denied",
          description: "This feature is not available for your account type.",
          variant: "destructive",
        });
      }
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, loading, allowed, setLocation, toast]);

  if (loading || !user || !allowed) {
    return <RouteLoader text={loading ? "Loading..." : "Redirecting to your dashboard..."} />;
  }

  return <PageErrorBoundary>{children}</PageErrorBoundary>;
}

export function EarnerRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const notifiedRef = useRef(false);

  const allowed = Boolean(user && (user.accountType === "earner" || !user.accountType || user.isAdmin));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setLocation("/login");
      return;
    }
    if (!allowed) {
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        toast({
          title: "Access denied",
          description: "This feature is not available for your account type.",
          variant: "destructive",
        });
      }
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, loading, allowed, setLocation, toast]);

  if (loading || !user || !allowed) {
    return <RouteLoader text={loading ? "Loading..." : "Redirecting to your dashboard..."} />;
  }

  return <PageErrorBoundary>{children}</PageErrorBoundary>;
}

export function MessagingRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const notifiedRef = useRef(false);

  const allowed = Boolean(
    user && (user.accountType === "hirer" || user.accountType === "freelancer" || user.hasFreelancerProfile || user.isAdmin)
  );

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setLocation("/login");
      return;
    }
    if (!allowed) {
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        toast({
          title: "Messaging unavailable",
          description: "Messaging is only available between Freelancers and Freelancer Hiring accounts.",
          variant: "destructive",
        });
      }
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, loading, allowed, setLocation, toast]);

  if (loading || !user || !allowed) {
    return <RouteLoader text={loading ? "Loading..." : "Redirecting to your dashboard..."} />;
  }

  return <PageErrorBoundary>{children}</PageErrorBoundary>;
}

export function FreelancerRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const notifiedRef = useRef(false);
  const allowed = Boolean(user && (user.accountType === "freelancer" || user.isAdmin));
  useEffect(() => {
    if (loading) return;
    if (!user) {
      setLocation("/login");
      return;
    }
    if (!allowed) {
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        toast({
          title: "Access denied",
          description: "This page is only available to Freelancer accounts.",
          variant: "destructive",
        });
      }
      setLocation(getDashboardPath(user.accountType), { replace: true });
    }
  }, [user, loading, allowed, setLocation, toast]);
  if (loading || !user || !allowed) {
    return <RouteLoader text={loading ? "Loading..." : "Redirecting to your dashboard..."} />;
  }
  return <PageErrorBoundary>{children}</PageErrorBoundary>;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();

  const explicitAdminToken = typeof window !== "undefined" ? localStorage.getItem("adminToken") : null;
  const hasAdminPrivilege = Boolean(
    (user && user.isAdmin) ||
      (explicitAdminToken && (explicitAdminToken.startsWith("adm_") || explicitAdminToken.startsWith("admin_")))
  );

  useEffect(() => {
    if (!loading && !hasAdminPrivilege) {
      setLocation("/admin-login");
    }
  }, [user, loading, hasAdminPrivilege, setLocation]);

  if (loading && !explicitAdminToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground text-sm">Loading admin panel...</p>
        </div>
      </div>
    );
  }

  if (hasAdminPrivilege) {
    return <PageErrorBoundary fallbackTitle="Admin Panel Error">{children}</PageErrorBoundary>;
  }

  return <AdminLogin />;
}
