import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey } from "@workspace/api-client-react";

export interface LinkedBank {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  recipientCode: string;
  country: string;
  currency: string;
  type: string;
  linkedAt?: string | null;
}

export type AccountType = "earner" | "advertiser" | "hirer";

export function getDashboardPath(accountType?: string | null): string {
  if (accountType === "hirer") return "/hirer-dashboard";
  if (accountType === "advertiser") return "/advertiser-dashboard";
  return "/earner-dashboard";
}

export interface User {
  id: number;
  email: string;
  accountType?: AccountType;
  preferredCurrency?: string | null;
  skills?: string | null;
  interests?: string | null;
  hireGoals?: string | null;
  companyName?: string | null;
  budgetRange?: string | null;
  hireCategories?: string | null;
  freelancerBalance?: number;
  themePreference?: "light" | "dark" | "system";
  onboardingStep?: number;
  hasFreelancerProfile?: boolean;
  freelancerProfileId?: number | null;
  freelancerSlug?: string | null;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  username?: string | null;
  bio?: string | null;
  needsUsernameConfirm?: boolean;
  age: number | null;
  gender: string | null;
  avatarUrl: string | null;
  isVerified: boolean;
  profileComplete: boolean;
  cardAdded: boolean;
  balance: number;
  advertisingWallet?: number;
  diamonds?: number;
  advertisingDiamonds?: number;
  coins?: number;
  hasDeposited: boolean;
  referralCode: string | null;
  country: string | null;
  phone: string | null;
  kycStatus: string;
  isAdmin?: boolean;
  goldmailerId?: string | null;
  goldmailerEmail?: string | null;
  hasGoldmailerAccount?: boolean;
  linkedBank?: LinkedBank | null;
  createdAt: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (user: User, token?: string) => void;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: () => {},
  logout: async () => {},
  updateUser: () => {},
  refreshUser: async () => {},
});

function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    localStorage.getItem("token") ||
    localStorage.getItem("adminToken") ||
    localStorage.getItem("authToken") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("token") ||
    null
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const refreshUser = useCallback(async () => {
    try {
      const token = getStoredAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const r = await fetch("/api/auth/me", { credentials: "include", headers });
      if (r.ok) {
        const data = await r.json();
        if (data && data.id) setUser(data);
      } else if (r.status === 401) {
        if (typeof window !== "undefined") {
          localStorage.removeItem("token");
          sessionStorage.removeItem("token");
        }
        setUser(null);
      }
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;
    const token = getStoredAuthToken();
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    fetch("/api/auth/me", { credentials: "include", headers })
      .then(async (r) => {
        if (r.ok) {
          const data = await r.json().catch(() => null);
          if (active && data && data.id) setUser(data);
        } else if (r.status === 401 && active) {
          if (typeof window !== "undefined") {
            localStorage.removeItem("token");
            sessionStorage.removeItem("token");
          }
          setUser(null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll /api/auth/me every 10 seconds when logged in so header & top balance stay synced
  useEffect(() => {
    if (!user?.id) return;
    const interval = setInterval(refreshUser, 10000);
    const onFocus = () => refreshUser();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [user?.id, refreshUser]);

  const login = (u: User, token?: string) => {
    if (typeof window !== "undefined" && token) {
      localStorage.setItem("token", token);
    }
    setUser(u);
    queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {}
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("adminToken");
      localStorage.removeItem("authToken");
      localStorage.removeItem("access_token");
      localStorage.removeItem("session");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("pendingAccountType");
    }
    setUser(null);
    queryClient.clear();
  };

  const updateUser = (u: User) => setUser(u);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
