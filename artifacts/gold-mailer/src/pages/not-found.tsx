import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { Home, Share2 } from "lucide-react";

export default function NotFound() {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();

  useEffect(() => {
    document.title = "Page Not Found | PayGigs";
    let robots = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
    }
    robots.content = "noindex, nofollow";
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.remove();

    const loc = (location || (typeof window !== "undefined" ? window.location.pathname : "")).toLowerCase();
    if (loc.includes("social") || loc.includes("profile")) {
      setLocation("/profile");
    }
  }, [location, setLocation]);

  const targetHome = user ? "/dashboard" : "/";
  const buttonLabel = user ? "Return to Dashboard" : "Return to Home";

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center max-w-md w-full">
        <p className="text-8xl font-black text-primary mb-4">404</p>
        <h1 className="text-2xl font-bold mb-2">Page Not Found</h1>
        <p className="text-muted-foreground mb-8">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link href={targetHome}>
            <Button className="w-full sm:w-auto bg-primary text-primary-foreground font-extrabold hover:bg-primary/90 gap-2">
              <Home size={16} /> {buttonLabel}
            </Button>
          </Link>
          <Link href="/profile">
            <Button variant="outline" className="w-full sm:w-auto border-border hover:border-primary/50 gap-2 text-primary font-bold">
              <Share2 size={16} /> My Social Accounts
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
