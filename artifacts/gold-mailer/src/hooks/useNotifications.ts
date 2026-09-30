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

// Browser Push Notification Helpers
export async function requestBrowserPushPermission(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied";
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return "denied";
  }
}

export function getBrowserPushPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

// Fire a native browser push notification if permitted
export function fireBrowserPushNotification(title: string, body: string, url: string = "/tasks") {
  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    try {
      const notif = new Notification(title, {
        body,
        icon: "/favicon.ico",
        badge: "/favicon.ico",
        tag: `gm-${Date.now()}`,
      });
      notif.onclick = () => {
        window.focus();
        window.location.href = url;
      };
    } catch {
      // Fallback for environments with restricted worker/notification contexts
    }
  }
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
      // 1. Poll KYC status via /api/me
      const meRes = await fetch("/api/me", { credentials: "include" });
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

    // First run: initialize state without firing old notifications
    if (!initialized.current) {
      initialized.current = true;
      (async () => {
        try {
          const [meRes, txRes, inboxRes] = await Promise.all([
            fetch("/api/me", { credentials: "include" }),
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
