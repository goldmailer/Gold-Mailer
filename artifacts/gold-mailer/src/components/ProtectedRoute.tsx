import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { useEffect } from "react";
import AdminLogin from "@/pages/AdminLogin";
import { PageErrorBoundary } from "@/components/PageErrorBoundary";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!loading && !user) {
      setLocation("/login");
    }
  }, [user, loading, setLocation]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground text-sm">
            {loading ? "Loading..." : "Redirecting to sign in..."}
          </p>
        </div>
      </div>
    );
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
