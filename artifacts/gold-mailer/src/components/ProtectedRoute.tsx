import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { useEffect } from "react";
import AdminLogin from "@/pages/AdminLogin";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!loading && !user) {
      setLocation("/login");
    }
  }, [user, loading, setLocation]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground text-sm">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;
  return <>{children}</>;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const adminToken = typeof window !== "undefined"
    ? (localStorage.getItem("adminToken") || localStorage.getItem("token") || localStorage.getItem("authToken") || sessionStorage.getItem("token"))
    : null;

  const hasAdminPrivilege = Boolean(
    (user && (user as any).isAdmin) ||
    (adminToken && (adminToken.startsWith("adm_") || adminToken.startsWith("admin_") || adminToken.length > 10))
  );

  useEffect(() => {
    if (!loading && !hasAdminPrivilege) {
      setLocation("/admin-login");
    }
  }, [user, loading, hasAdminPrivilege, setLocation]);

  if (loading && !adminToken) return <LoadingScreen />;

  if (hasAdminPrivilege) {
    return <>{children}</>;
  }

  // Fallback cleanly to AdminLogin so the admin panel is NEVER a blank screen
  return <AdminLogin />;
}

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="gmt-loader" role="status" aria-label="Loading">
        <span className="gmt-loader-label">GMT</span>
        <span className="gmt-loader-orbit"><span className="gmt-loader-ball" /></span>
      </div>
    </div>
  );
}
