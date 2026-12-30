import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import { clearAllUserCaches, clearCached, readCached, writeCached } from "@/lib/cache";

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

export type AccountType = "earner" | "advertiser" | "hirer" | "freelancer";

export function getDashboardPath(accountType?: string | null): string {
  if (accountType === "hirer") return "/hirer-dashboard";
  if (accountType === "advertiser") return "/advertiser-dashboard";
  if (accountType === "freelancer") return "/freelancer/dashboard";
  return "/earner-dashboard";
}

export interface WalletSnapshot {
  earnerDiamonds?: number;
  earnerLocalValue?: number;
  advertiserDiamonds?: number;
  advertiserLocalValue?: number;
  freelancerLocalBalance?: number;
  currency?: string;
  exchangeRate?: number;
  [key: string]: unknown;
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
  bannerUrl?: string | null;
  websiteUrl?: string | null;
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
  wallet: WalletSnapshot | null;
  walletRefreshing: boolean;
  login: (user: User, token?: string) => void;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
  refreshWallet: () => Promise<WalletSnapshot | null>;
  updateWallet: (snapshot: WalletSnapshot) => void;
}

const USER_CACHE_KEY = "auth_user";
const WALLET_CACHE_KEY = "auth_wallet";

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  wallet: null,
  walletRefreshing: false,
  login: () => {},
  logout: async () => {},
  updateUser: () => {},
  refreshUser: async () => {},
  refreshWallet: async () => null,
  updateWallet: () => {},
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

function getAuthHeaders(): Record<string, string> {
  const token = getStoredAuthToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

function clearAuthTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("token");
  localStorage.removeItem("adminToken");
  localStorage.removeItem("authToken");
  localStorage.removeItem("access_token");
  localStorage.removeItem("session");
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("pendingAccountType");
}

function readInitialUser(): User | null {
  const cached = readCached<User | null>(USER_CACHE_KEY, null);
  return cached && cached.id ? cached : null;
}

function readInitialWallet(): WalletSnapshot | null {
  return readCached<WalletSnapshot | null>(WALLET_CACHE_KEY, null);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => readInitialUser());
  const [wallet, setWalletState] = useState<WalletSnapshot | null>(() => readInitialWallet());
  const [walletRefreshing, setWalletRefreshing] = useState(false);
  const [loading, setLoading] = useState<boolean>(() => !readInitialUser());
  const queryClient = useQueryClient();
  const inflightUserRef = useRef<Promise<void> | null>(null);
  const inflightWalletRef = useRef<Promise<WalletSnapshot | null> | null>(null);

  const setUser = useCallback((next: User | null) => {
    setUserState(next);
    if (next && next.id) {
      writeCached(USER_CACHE_KEY, next);
    } else {
      clearCached(USER_CACHE_KEY);
    }
  }, []);

  const updateWallet = useCallback((snapshot: WalletSnapshot) => {
    if (!snapshot || typeof snapshot !== "object") return;
    setWalletState((prev) => {
      const merged = { ...(prev || {}), ...snapshot };
      writeCached(WALLET_CACHE_KEY, merged);
      return merged;
    });
  }, []);

  const refreshWallet = useCallback(async (): Promise<WalletSnapshot | null> => {
    if (inflightWalletRef.current) return inflightWalletRef.current;

    const task = (async () => {
      setWalletRefreshing(true);
      try {
        let res = await fetch("/api/wallet/diamonds", {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        // Retry once on transient server error
        if (res.status >= 500) {
          await new Promise((r) => setTimeout(r, 400));
          res = await fetch("/api/wallet/diamonds", {
            credentials: "include",
            headers: getAuthHeaders(),
          });
        }
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data && typeof data === "object") {
            setWalletState(data);
            writeCached(WALLET_CACHE_KEY, data);
            return data as WalletSnapshot;
          }
        }
      } catch {
        // Keep last known cached wallet on transient network failure
      } finally {
        setWalletRefreshing(false);
        inflightWalletRef.current = null;
      }
      return readCached<WalletSnapshot | null>(WALLET_CACHE_KEY, null);
    })();

    inflightWalletRef.current = task;
    return task;
  }, []);

  const refreshUser = useCallback(async (): Promise<void> => {
    if (inflightUserRef.current) return inflightUserRef.current;

    const task = (async () => {
      try {
        let r = await fetch("/api/auth/me", {
          credentials: "include",
          headers: getAuthHeaders(),
        });
        if (r.status >= 500) {
          await new Promise((res) => setTimeout(res, 400));
          r = await fetch("/api/auth/me", {
            credentials: "include",
            headers: getAuthHeaders(),
          });
        }
        if (r.ok) {
          const data = await r.json().catch(() => null);
          if (data && data.id) {
            setUser(data);
          }
        } else if (r.status === 401) {
          clearAuthTokens();
          clearAllUserCaches();
          setUser(null);
          setWalletState(null);
        }
      } catch {
        // Keep last known cached user on transient network failure
      } finally {
        inflightUserRef.current = null;
      }
    })();

    inflightUserRef.current = task;
    return task;
  }, [setUser]);

  // Initial hydration + fresh fetch
  useEffect(() => {
    let active = true;
    const cached = readInitialUser();
    if (cached) {
      setLoading(false);
    }
    refreshUser()
      .then(() => {
        if (active && getStoredAuthToken() || active && readInitialUser()) {
          refreshWallet();
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshUser, refreshWallet]);

  // Fetch wallet whenever authenticated user id changes
  useEffect(() => {
    if (!user?.id) return;
    refreshWallet();
  }, [user?.id, refreshWallet]);

  // Gentle sync on visibility change, window focus, and 30s visible-tab interval
  useEffect(() => {
    if (!user?.id) return;
    const syncIfVisible = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        refreshUser();
        refreshWallet();
      }
    };
    const interval = setInterval(syncIfVisible, 30000);
    const onFocus = () => syncIfVisible();
    const onVisibility = () => syncIfVisible();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user?.id, refreshUser, refreshWallet]);

  const login = (u: User, token?: string) => {
    if (typeof window !== "undefined" && token) {
      localStorage.setItem("token", token);
    }
    setUser(u);
    queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    refreshWallet();
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {}
    clearAuthTokens();
    clearAllUserCaches();
    setUser(null);
    setWalletState(null);
    queryClient.clear();
  };

  const updateUser = (u: User) => setUser(u);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        wallet,
        walletRefreshing,
        login,
        logout,
        updateUser,
        refreshUser,
        refreshWallet,
        updateWallet,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
