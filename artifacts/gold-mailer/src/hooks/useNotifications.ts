import { useEffect, useRef, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";

const STORAGE_KEY = "gm_notifications";
const SEEN_KEY = "gm_seen_notifications";

export interface Notification {
  id: string;
  type:
    | "kyc_approved"
    | "kyc_declined"
    | "deposit_approved"
    | "deposit_declined"
    | "withdrawal_approved"
    | "withdrawal_declined"
    | "new_task"
    | "task_reminder";
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
  link?: string;
}

function getStored(): Notification[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function setStored(notifications: Notification[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications.slice(0, 40)));
}

function getSeenState(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function setSeenState(state: Record<string, string>) {
  localStorage.setItem(SEEN_KEY, JSON.stringify(state));
}

export function addNotification(notif: Omit<Notification, "id" | "timestamp" | "read">) {
  const existing = getStored();
  const id = `${notif.type}-${Date.now()}`;
  const newNotif: Notification = { ...notif, id, timestamp: Date.now(), read: false };
  setStored([newNotif, ...existing]);
  return id;
}

export function getNotifications(): Notification[] {
  return getStored();
}

export function markAllRead() {
  const notifications = getStored();
  setStored(notifications.map((n) => ({ ...n, read: true })));
}

export function getUnreadCount(): number {
  return getStored().filter((n) => !n.read).length;
}

function getAuthHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers["Content-Type"] = "application/json";
  if (typeof window !== "undefined") {
    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("authToken") ||
      localStorage.getItem("access_token") ||
      sessionStorage.getItem("token") ||
      "";
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export async function getTaskNestPushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register("/tasknest-push-sw.js", {
      scope: "/tasknest-push/",
    });
    if (reg.active) return reg;
    await new Promise<void>((resolve) => {
      const worker = reg.installing || reg.waiting;
      if (!worker) {
        resolve();
        return;
      }
      const timer = setTimeout(resolve, 4000);
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    return reg;
  } catch {
    return null;
  }
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const existingReg = await navigator.serviceWorker.getRegistration("/tasknest-push/");
    const reg = existingReg || (await getTaskNestPushRegistration());
    if (!reg || !reg.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToTaskNestPush(userId?: number): Promise<{
  ok: boolean;
  permission: NotificationPermission | "unsupported";
  error?: string;
}> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, permission: "unsupported", error: "Browser notifications are not supported on this device." };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = "denied";
    }
  }

  if (permission !== "granted") {
    return {
      ok: false,
      permission,
      error: permission === "denied" ? "Notifications are blocked in your browser settings." : "Permission was dismissed.",
    };
  }

  // Register WebToNative / OneSignal external user ID if running inside WebToNative wrapper
  try {
    const w = window as any;
    if (userId && w.WTN?.OneSignal?.setExternalUserId) {
      w.WTN.OneSignal.setExternalUserId(String(userId));
    }
  } catch {}

  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return { ok: true, permission };
  }

  try {
    const keyRes = await fetch("/api/push/vapid-public-key", { credentials: "include" });
    const keyData = await keyRes.json().catch(() => ({}));
    if (!keyRes.ok || !keyData.publicKey) {
      return { ok: false, permission, error: keyData.error || "Could not load push server key." };
    }

    const reg = await getTaskNestPushRegistration();
    if (!reg || !reg.pushManager) {
      return { ok: false, permission, error: "Could not start push service worker." };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey) as BufferSource,
      });
    }

    const saveRes = await fetch("/api/push/subscribe", {
      method: "POST",
      credentials: "include",
      headers: getAuthHeaders(true),
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    if (!saveRes.ok) {
      const errData = await saveRes.json().catch(() => ({}));
      return { ok: false, permission, error: errData.error || "Failed to register push device." };
    }
    return { ok: true, permission };
  } catch (err: any) {
    return { ok: false, permission, error: err?.message || "Push registration failed." };
  }
}

export async function unsubscribeFromTaskNestPush(): Promise<boolean> {
  try {
    const sub = await getExistingPushSubscription();
    const endpoint = sub?.endpoint;
    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    await fetch("/api/push/unsubscribe", {
      method: "POST",
      credentials: "include",
      headers: getAuthHeaders(true),
      body: JSON.stringify({ endpoint }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendTestTaskNestPush(): Promise<{ ok: boolean; message: string }> {
  try {
    const sub = await getExistingPushSubscription();
    const res = await fetch("/api/push/test", {
      method: "POST",
      credentials: "include",
      headers: getAuthHeaders(true),
      body: JSON.stringify({ endpoint: sub?.endpoint }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, message: data.error || "Could not send test push." };
    }
    return { ok: true, message: data.message || "Test push dispatched!" };
  } catch (err: any) {
    return { ok: false, message: err?.message || "Network error sending test push." };
  }
}

// Browser Push Notification Helpers
export async function requestBrowserPushPermission(): Promise<NotificationPermission> {
  const res = await subscribeToTaskNestPush();
  return res.permission === "unsupported" ? "denied" : res.permission;
}

export function getBrowserPushPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

// Fire a native browser/PWA push notification if permitted
export function fireBrowserPushNotification(title: string, body: string, url: string = "/tasks") {
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") {
    return;
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistration("/tasknest-push/")
      .then((reg) => {
        if (reg && reg.showNotification) {
          return reg.showNotification(title, {
            body,
            icon: "/icon-192.png?v=paygigs2",
            badge: "/icon-192.png?v=paygigs2",
            tag: `gm-${Date.now()}`,
            data: { url },
          });
        }
        throw new Error("no-sw-reg");
      })
      .catch(() => {
        try {
          const notif = new Notification(title, {
            body,
            icon: "/icon-192.png?v=paygigs2",
            badge: "/icon-192.png?v=paygigs2",
            tag: `gm-${Date.now()}`,
          });
          notif.onclick = () => {
            window.focus();
            window.location.href = url;
          };
        } catch {}
      });
    return;
  }
  try {
    const notif = new Notification(title, {
      body,
      icon: "/icon-192.png?v=paygigs2",
      badge: "/icon-192.png?v=paygigs2",
      tag: `gm-${Date.now()}`,
    });
    notif.onclick = () => {
      window.focus();
      window.location.href = url;
    };
  } catch {}
}

// Singleton interval to avoid multiple pollers running
let pollerInstance: ReturnType<typeof setInterval> | null = null;
let pollerRefCount = 0;

export function useNotificationPoller() {
  const { user } = useAuth();
  const { toast } = useToast();
  const prevState = useRef<Record<string, string>>(getSeenState());
  const initialized = useRef(false);

  const poll = useCallback(async () => {
    if (!user) return;
    try {
      // 1. Poll KYC status via /api/auth/me
      const meRes = await fetch("/api/auth/me", { credentials: "include" });
      if (!meRes.ok) return;
      const me = await meRes.json();
      const currentSeen = { ...prevState.current };
      const nowState: Record<string, string> = { ...currentSeen };

      // Check KYC status change
      const kycKey = `kyc-${user.id}`;
      const prevKyc = currentSeen[kycKey];
      const currKyc = me.kycStatus;
      if (prevKyc && prevKyc !== currKyc) {
        if (currKyc === "approved") {
          addNotification({
            type: "kyc_approved",
            title: "KYC Approved!",
            body: "Your identity has been verified. Your $20 bonus has been credited.",
          });
          toast({
            title: "KYC Approved!",
            description: "Your identity has been verified and your $20 bonus has been credited to your account.",
          });
          fireBrowserPushNotification("KYC Approved!", "Your identity has been verified and $20 bonus credited.");
        } else if (currKyc === "declined") {
          addNotification({
            type: "kyc_declined",
            title: "KYC Declined",
            body: "Your KYC was unsuccessful. Please re-upload a clearer photo.",
          });
          toast({
            title: "KYC Update",
            description: "Your KYC verification was declined. Please re-submit with a clearer photo.",
            variant: "destructive",
          });
        }
      }
      nowState[kycKey] = currKyc ?? "none";

      // 2. Poll transactions
      const txRes = await fetch("/api/transactions?limit=20", { credentials: "include" });
      if (txRes.ok) {
        const txs = await txRes.json();
        if (Array.isArray(txs)) {
          for (const tx of txs) {
            const txKey = `tx-${tx.id}`;
            const prevStatus = currentSeen[txKey];
            const currStatus = tx.status;
            if (prevStatus && prevStatus !== currStatus && prevStatus === "pending") {
              if (tx.type === "deposit" && currStatus === "approved") {
                addNotification({
                  type: "deposit_approved",
                  title: "Deposit Approved",
                  body: "Your deposit has been approved and credited to your balance.",
                });
                toast({ title: "Deposit Approved!", description: "Your deposit has been credited to your balance." });
                fireBrowserPushNotification("Deposit Approved!", "Your deposit has been credited to your balance.");
              } else if (tx.type === "deposit" && currStatus === "declined") {
                addNotification({
                  type: "deposit_declined",
                  title: "Deposit Declined",
                  body: "Your deposit request was declined. Please contact support.",
                });
                toast({ title: "Deposit Declined", description: "Your deposit request was declined.", variant: "destructive" });
              } else if (tx.type === "withdrawal" && currStatus === "approved") {
                addNotification({
                  type: "withdrawal_approved",
                  title: "Withdrawal Approved",
                  body: "Your withdrawal has been processed and is on its way.",
                });
                toast({ title: "Withdrawal Approved!", description: "Your withdrawal has been processed successfully." });
                fireBrowserPushNotification("Withdrawal Approved!", "Your withdrawal has been processed successfully.");
              } else if (tx.type === "withdrawal" && currStatus === "declined") {
                addNotification({
                  type: "withdrawal_declined",
                  title: "Withdrawal Declined",
                  body: "Your withdrawal request was declined. Please contact support.",
                });
                toast({ title: "Withdrawal Declined", description: "Your withdrawal request was declined.", variant: "destructive" });
              }
            }
            nowState[txKey] = currStatus;
          }
        }
      }

      // 3. Poll User Inbox for New Tasks & Task Reminders
      const inboxRes = await fetch("/api/inbox/messages", { credentials: "include" });
      if (inboxRes.ok) {
        const messages = await inboxRes.json();
        if (Array.isArray(messages)) {
          for (const m of messages) {
            const msgKey = `inbox-seen-${m.id}`;
            const wasSeen = currentSeen[msgKey];
            if (!wasSeen && !m.isRead) {
              if (m.type === "new_task" || m.type === "task_reminder") {
                // Add to notification store
                addNotification({
                  type: m.type as any,
                  title: m.title,
                  body: m.message,
                  link: "/tasks",
                });

                // Fire Native Browser Push Notification
                fireBrowserPushNotification(m.title, m.message, "/tasks");

                // Fire Toast notification
                toast({
                  title: m.title,
                  description: m.message,
                });
              }
              nowState[msgKey] = "1";
            }
          }
        }
      }

      prevState.current = nowState;
      setSeenState(nowState);
    } catch {
      // Silently fail
    }
  }, [user, toast]);

  useEffect(() => {
    if (!user) return;

    // If user previously granted browser notifications, silently register/refresh their Web Push endpoint
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      subscribeToTaskNestPush(user.id).catch(() => {});
    }

    // First run: initialize state without firing old notifications
    if (!initialized.current) {
      initialized.current = true;
      (async () => {
        try {
          const [meRes, txRes, inboxRes] = await Promise.all([
            fetch("/api/auth/me", { credentials: "include" }),
            fetch("/api/transactions?limit=20", { credentials: "include" }),
            fetch("/api/inbox/messages", { credentials: "include" }),
          ]);
          const me = meRes.ok ? await meRes.json() : {};
          const txs = txRes.ok ? await txRes.json() : [];
          const msgs = inboxRes.ok ? await inboxRes.json() : [];

          const initState: Record<string, string> = { ...prevState.current };
          if (me.kycStatus) initState[`kyc-${user.id}`] = me.kycStatus;
          if (Array.isArray(txs)) {
            for (const tx of txs) initState[`tx-${tx.id}`] = tx.status;
          }
          if (Array.isArray(msgs)) {
            for (const m of msgs) initState[`inbox-seen-${m.id}`] = "1";
          }
          prevState.current = initState;
          setSeenState(initState);
        } catch {
          // ignore
        }
      })();
      return;
    }

    pollerRefCount++;
    if (!pollerInstance) {
      pollerInstance = setInterval(poll, 10000); // poll every 10 seconds for real-time task alerts
    }

    return () => {
      pollerRefCount--;
      if (pollerRefCount <= 0 && pollerInstance) {
        clearInterval(pollerInstance);
        pollerInstance = null;
        pollerRefCount = 0;
      }
    };
  }, [user, poll]);
}
