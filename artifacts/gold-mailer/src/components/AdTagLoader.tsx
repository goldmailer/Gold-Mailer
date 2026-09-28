import { useEffect } from "react";
import { useLocation } from "wouter";

// Timing configuration for Monetag top-right popup notifications & in-screen display (faster display & notifications)
export const MONETAG_POPUP_INTERVAL_MS = 6_000;  // 6s cycle (faster than 10s)
export const MONETAG_POPUP_VISIBLE_MS = 4_500;   // Visible for 4.5s
export const MONETAG_POPUP_GAP_MS = 2_500;       // 2.5s gap between notifications

// Primary Monetag tag configured to display on public website pages
const DEFAULT_PUBLIC_TAGS = [
  {
    tag_slot: "Tag 1",
    tag_code: "<script src=\"https://quge5.com/88/tag.min.js\" data-zone=\"286976\" async data-cfasync=\"false\"></script>",
  },
];

interface PopupControllerState {
  installed: boolean;
  primaryZoneId: number | null;
  isHovered: boolean;
  phase: "idle" | "visible" | "gap";
  remainingVisibleMs: number;
  remainingGapMs: number;
  activeBannerKey: string | null;
  lastTickAt: number;
  boundElements: WeakSet<Node>;
  activeMessagesRef: Array<Record<string, any>> | null;
}

declare global {
  interface Window {
    __monetagPopupController?: PopupControllerState;
    nsto?: boolean;
  }
}

export function installMonetagPopupController(): void {
  if (typeof window === "undefined") return;
  if (window.__monetagPopupController?.installed) return;

  const state: PopupControllerState = {
    installed: true,
    primaryZoneId: null,
    isHovered: false,
    phase: "idle",
    remainingVisibleMs: MONETAG_POPUP_VISIBLE_MS,
    remainingGapMs: 0,
    activeBannerKey: null,
    lastTickAt: Date.now(),
    boundElements: new WeakSet<Node>(),
    activeMessagesRef: null,
  };
  window.__monetagPopupController = state;
  // One-tap ad throttling: prevent every option click from triggering ads
  const ONE_TAP_COOLDOWN_MS = 4 * 60 * 1000; // 4 minutes cooldown between one-tap ads
  let lastOneTapAdTime = 0;
  try {
    lastOneTapAdTime = Number(sessionStorage.getItem("monetag_last_onetap") || 0);
  } catch {}

  const isInteractiveOptionOrInput = (target: EventTarget | null): boolean => {
    if (!target || !(target instanceof Element)) return false;
    const el = target.closest(
      'select, option, input, textarea, button, [role="button"], [role="option"], [role="tab"], [role="combobox"], [role="menuitem"], [data-prevent-ad], .no-ad, form, nav, a[href^="/"], a[href^="#"]'
    );
    return Boolean(el);
  };

  // Track option clicks in capture phase
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (isInteractiveOptionOrInput(e.target)) {
        (window as any).__lastOptionInteractionAt = Date.now();
      }
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    "click",
    (e) => {
      if (isInteractiveOptionOrInput(e.target)) {
        (window as any).__lastOptionInteractionAt = Date.now();
      }
    },
    { capture: true, passive: true }
  );

  // Hook window.open to intercept and reduce Monetag one-tap ad popups
  try {
    const origOpen = window.open;
    window.open = function (url?: string | URL, target?: string, features?: string) {
      const urlStr = String(url || "");
      const stack = new Error().stack || "";
      const isAdCall =
        urlStr.includes("quge5.com") ||
        urlStr.includes("5gvci.com") ||
        urlStr.includes("n6wxm.com") ||
        urlStr.includes("omg10.com") ||
        urlStr.includes("alwingulla.com") ||
        urlStr.includes("/4/") ||
        urlStr.includes("zone") ||
        stack.includes("tag.min.js") ||
        stack.includes("quge5") ||
        stack.includes("5gvci") ||
        stack.includes("n6wxm") ||
        stack.includes("alwingulla");

      if (isAdCall) {
        const now = Date.now();
        const optionInteractionRecent = now - ((window as any).__lastOptionInteractionAt || 0) < 2500;
        const inCooldown = now - lastOneTapAdTime < 60_000; // 1 min cooldown

        // 1. Reduce interstitial ads on option clicks to 50% chance:
        // Half the time (50%), pass through directly with 0 ads so user opens option without having to go back.
        if (optionInteractionRecent) {
          const directOpenNoAd = Math.random() < 0.50; // 50% chance
          if (directOpenNoAd || inCooldown) {
            return null; // Suppress ad and open option directly!
          }
        } else if (inCooldown) {
          return null;
        }

        lastOneTapAdTime = now;
        try {
          sessionStorage.setItem("monetag_last_onetap", String(now));
        } catch {}
      }
      return origOpen.call(this, url, target, features);
    };
  } catch {}


  const applyZoneOptionsOverride = (obj: Record<string, any>) => {
    if (!obj || typeof obj !== "object" || !("fakepushZoneId" in obj)) return obj;
    const zoneId = Number(obj.fakepushZoneId) || 0;
    if (state.primaryZoneId === null && zoneId > 0) {
      state.primaryZoneId = zoneId;
    }

    // Prevent multiple Monetag zones from stacking popups every 2-3 seconds
    if (state.primaryZoneId !== null && zoneId !== state.primaryZoneId) {
      obj.fakepushEmptyFeedStubResponse = true;
      obj.fakepushMax = 0;
      obj.fakepushMaxMobile = 0;
      return obj;
    }

    // 2. Set Monetag display frequency to 65%
    if (Math.random() >= 0.65) {
      obj.fakepushEmptyFeedStubResponse = true;
      obj.fakepushMax = 0;
      obj.fakepushMaxMobile = 0;
      return obj;
    }

    // 3. Set push notification prompts to 80% display rate
    if (Math.random() >= 0.80) {
      obj.fakepushMax = 0;
      obj.fakepushMaxMobile = 0;
      return obj;
    }

    // Configure 1 popup per cycle with faster timing
    obj.fakepushMax = 1;
    obj.fakepushMaxMobile = 1;
    obj.fakepushTTL = MONETAG_POPUP_VISIBLE_MS / 60_000; // 0.1 min = 6 seconds visible
    obj.fakepushInterval = MONETAG_POPUP_GAP_MS / 1_000; // 4 seconds gap after hide
    obj.fakepushIntervalMobile = MONETAG_POPUP_GAP_MS / 1_000;
    obj.fakepushIndependentTimeoutStart = true;
    obj.fakepushTimeout = 2.0; // 2 seconds initial timeout for faster in-screen display
    obj.fakepushTimeoutMobile = 2.0;
    obj.fakepushAutoclose = 0;
    return obj;
  };

  // Hook JSON.parse for Monetag zone configuration payload
  try {
    const origParse = JSON.parse;
    JSON.parse = function (text: string, reviver?: any) {
      const parsed = origParse.call(this, text, reviver);
      if (parsed && typeof parsed === "object" && "fakepushZoneId" in parsed) {
        applyZoneOptionsOverride(parsed);
      }
      return parsed;
    };
  } catch {
    // ignore
  }

  // Hook Object.assign to wrap Monetag Vf.getSettings() for pause-on-hover and 6s/4s cycle
  try {
    const origAssign = Object.assign;
    Object.assign = function (target: any, ...sources: any[]) {
      const result = origAssign.call(this, target, ...sources);
      try {
        for (const src of sources) {
          if (src && typeof src === "object" && "fakepushZoneId" in src) {
            applyZoneOptionsOverride(result);
            if (result && typeof result.getSettings === "function" && !result.__tnWrapped) {
              const origGetSettings = result.getSettings.bind(result);
              result.getSettings = function () {
                const settings = origGetSettings();
                if (settings && typeof settings === "object") {
                  settings.max = 1;
                  settings.interval = MONETAG_POPUP_GAP_MS; // 2500ms gap
                  settings.timeout = 2000;                  // 2000ms initial delay for faster display
                  // Pause on hover: while user hovers on popup, set ttl = 0 so Monetag never auto-hides it
                  settings.ttl = state.isHovered ? 0 : MONETAG_POPUP_VISIBLE_MS;
                  settings.autoclose = 0;
                }
                return settings;
              };
              result.__tnWrapped = true;
            }
          }
        }
      } catch {
        // ignore
      }
      return result;
    };
  } catch {
    // ignore
  }

  const getMonetagPopupIframes = (): HTMLIFrameElement[] => {
    if (typeof document === "undefined") return [];
    const allIframes = Array.from(document.querySelectorAll("iframe"));
    return allIframes.filter((iframe) => {
      if ((iframe as any).$IG$ === 1) return true;
      const style = iframe.style;
      const computed = window.getComputedStyle(iframe);
      const isFixed = style.position === "fixed" || computed.position === "fixed";
      const zIdx = style.zIndex || computed.zIndex || "";
      const isHighZ = zIdx === "2147483647" || Number(zIdx) >= 2000000000;
      const srcdoc = iframe.getAttribute("srcdoc") || "";
      return isFixed && isHighZ && (srcdoc.includes("<body") || !iframe.src || iframe.src === "about:blank");
    });
  };

  const getMonetagOverlays = (): HTMLElement[] => {
    if (typeof document === "undefined") return [];
    const els = Array.from(document.querySelectorAll("body > div, body > iframe, html > div"));
    return els.filter((el) => {
      if (!(el instanceof HTMLElement)) return false;
      if ((el as any).$IG$ === 1) return false;
      const style = el.style;
      return (
        style.position === "fixed" &&
        (style.zIndex === "2147483647" || style.zIndex === "2147483646") &&
        style.opacity === "0" &&
        style.cursor === "pointer"
      );
    }) as HTMLElement[];
  };

  const bindHoverListeners = (el: Node | null) => {
    if (!el || state.boundElements.has(el)) return;
    state.boundElements.add(el);
    el.addEventListener("mouseenter", () => {
      state.isHovered = true;
    });
    el.addEventListener("mouseover", () => {
      state.isHovered = true;
    });
    el.addEventListener("mouseleave", () => {
      state.isHovered = false;
    });
  };

  // Global mousemove check against visible popup bounding rect so hover works even through overlays
  window.addEventListener(
    "mousemove",
    (e: MouseEvent) => {
      const iframes = getMonetagPopupIframes();
      if (iframes.length === 0) return;
      let hoveringAny = false;
      for (const iframe of iframes) {
        try {
          const iframeRect = iframe.getBoundingClientRect();
          const doc = iframe.contentDocument;
          const wrapper = doc?.querySelector("body > div");
          const cards = wrapper ? (Array.from(wrapper.children) as HTMLElement[]) : [];
          if (cards.length > 0) {
            for (const card of cards) {
              const cardRect = card.getBoundingClientRect();
              const absLeft = iframeRect.left + cardRect.left;
              const absTop = iframeRect.top + cardRect.top;
              const absRight = absLeft + cardRect.width;
              const absBottom = absTop + cardRect.height;
              if (
                cardRect.width > 10 &&
                cardRect.height > 10 &&
                e.clientX >= absLeft &&
                e.clientX <= absRight &&
                e.clientY >= absTop &&
                e.clientY <= absBottom
              ) {
                hoveringAny = true;
                break;
              }
            }
          } else if (
            iframeRect.width > 10 &&
            iframeRect.height > 10 &&
            e.clientX >= iframeRect.left &&
            e.clientX <= iframeRect.right &&
            e.clientY >= iframeRect.top &&
            e.clientY <= iframeRect.bottom
          ) {
            hoveringAny = true;
          }
        } catch {
          // ignore cross-origin if any
        }
      }
      state.isHovered = hoveringAny;
    },
    { passive: true }
  );

  const hideCurrentPopupAndStartGap = () => {
    const iframes = getMonetagPopupIframes();
    const overlays = getMonetagOverlays();

    for (const iframe of iframes) {
      try {
        const doc = iframe.contentDocument;
        const wrapper = doc?.querySelector("body > div");
        if (wrapper) {
          const cards = Array.from(wrapper.children) as HTMLElement[];
          for (const card of cards) {
            // Try clicking Monetag close button inside card if present, or remove card
            const closeSpans = Array.from(card.querySelectorAll("span, div")).filter(
              (node) => node.textContent?.trim() === "×" || node.innerHTML?.includes("&times;")
            );
            if (closeSpans.length > 0 && closeSpans[0] instanceof HTMLElement) {
              closeSpans[0].click();
            }
            card.style.transition = "transform 0.25s ease, opacity 0.25s ease";
            card.style.transform = "translateX(120%)";
            card.style.opacity = "0";
            setTimeout(() => {
              try {
                card.remove();
              } catch {}
            }, 250);
          }
        }
        iframe.style.opacity = "0";
        iframe.style.pointerEvents = "none";
      } catch {
        // ignore
      }
    }

    for (const ov of overlays) {
      ov.style.pointerEvents = "none";
      ov.style.display = "none";
    }

    // Also mark any active Monetag sessionStorage/localStorage banner entries as deleted so Monetag waits
    try {
      const now = Date.now();
      for (const storage of [window.sessionStorage, window.localStorage]) {
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k && k.startsWith("kmppma1bws")) {
            const raw = storage.getItem(k);
            if (raw) {
              const list = JSON.parse(raw);
              if (Array.isArray(list)) {
                const updated = list.map((item) =>
                  item && !item.deletedAt
                    ? { ...item, updatedAt: now, deletedAt: now, autoClose: true }
                    : item
                );
                storage.setItem(k, JSON.stringify(updated));
              }
            }
          }
        }
      }
    } catch {
      // ignore
    }

    state.phase = "gap";
    state.remainingGapMs = MONETAG_POPUP_GAP_MS;
    state.remainingVisibleMs = MONETAG_POPUP_VISIBLE_MS;
    state.activeBannerKey = null;
    window.nsto = true;
  };

  // Main 100ms lifecycle loop:
  // - 1 popup visible for 6 seconds (6000ms)
  // - Pauses countdown whenever user hovers on popup
  // - Auto-hides after 6 seconds and waits 4 seconds (4000ms) gap before next popup (total 10s interval)
  window.setInterval(() => {
    const now = Date.now();
    const dt = Math.min(500, Math.max(0, now - state.lastTickAt));
    state.lastTickAt = now;

    const iframes = getMonetagPopupIframes();
    const overlays = getMonetagOverlays();

    // If multiple Monetag popup iframes exist, remove duplicates so only 1 can ever show
    if (iframes.length > 1) {
      for (let i = 1; i < iframes.length; i++) {
        try {
          iframes[i].remove();
        } catch {}
      }
    }

    const primaryIframe = iframes[0] || null;
    if (primaryIframe) {
      bindHoverListeners(primaryIframe);
    }
    for (const ov of overlays) {
      bindHoverListeners(ov);
    }

    // Handle 4-second gap phase between popups
    if (state.phase === "gap") {
      window.nsto = true;
      if (primaryIframe) {
        primaryIframe.style.opacity = "0";
        primaryIframe.style.pointerEvents = "none";
        try {
          const wrapper = primaryIframe.contentDocument?.querySelector("body > div");
          if (wrapper && wrapper.children.length > 0) {
            Array.from(wrapper.children).forEach((ch) => ch.remove());
          }
        } catch {}
      }
      state.remainingGapMs -= dt;
      if (state.remainingGapMs <= 0) {
        state.phase = "idle";
        state.remainingGapMs = 0;
        state.remainingVisibleMs = MONETAG_POPUP_VISIBLE_MS;
        window.nsto = false;
        if (primaryIframe) {
          primaryIframe.style.opacity = "1";
          primaryIframe.style.pointerEvents = "";
        }
        for (const ov of overlays) {
          ov.style.pointerEvents = "";
          ov.style.display = "";
        }
      }
      return;
    }

    // Check if a popup card is currently rendered inside the Monetag iframe
    if (!primaryIframe) {
      state.phase = "idle";
      return;
    }

    try {
      const doc = primaryIframe.contentDocument;
      if (doc?.body) {
        bindHoverListeners(doc.body);
      }
      const wrapper = doc?.querySelector("body > div");
      const cards = wrapper ? (Array.from(wrapper.children) as HTMLElement[]) : [];

      if (cards.length === 0) {
        if (state.phase === "visible") {
          // Popup was closed manually or finished; enforce 4-second gap before next popup
          state.phase = "gap";
          state.remainingGapMs = MONETAG_POPUP_GAP_MS;
          state.activeBannerKey = null;
          window.nsto = true;
        }
        return;
      }

      // Only allow 1 popup at a time: remove any extra stacked popup cards
      if (cards.length > 1) {
        for (let i = 1; i < cards.length; i++) {
          cards[i].remove();
        }
      }

      const activeCard = cards[0];
      bindHoverListeners(activeCard);

      const bannerKey = (activeCard.textContent || "").trim().slice(0, 80) || "popup-active";
      if (state.phase !== "visible" || state.activeBannerKey !== bannerKey) {
        state.phase = "visible";
        state.activeBannerKey = bannerKey;
        state.remainingVisibleMs = MONETAG_POPUP_VISIBLE_MS;
        primaryIframe.style.opacity = "1";
        primaryIframe.style.pointerEvents = "";
      }

      // Pause on hover: if user hovers on popup, do NOT decrement timer and do NOT hide it
      if (state.isHovered) {
        // Keep Monetag storage createdAt fresh while hovered so Monetag internal TTL also pauses
        try {
          for (const storage of [window.sessionStorage, window.localStorage]) {
            for (let i = 0; i < storage.length; i++) {
              const k = storage.key(i);
              if (k && k.startsWith("kmppma1bws")) {
                const raw = storage.getItem(k);
                if (raw) {
                  const list = JSON.parse(raw);
                  if (Array.isArray(list)) {
                    const updated = list.map((item) =>
                      item && !item.deletedAt
                        ? { ...item, createdAt: (item.createdAt || now) + dt }
                        : item
                    );
                    storage.setItem(k, JSON.stringify(updated));
                  }
                }
              }
            }
          }
        } catch {}
        return;
      }

      // Not hovered: count down the 6-second visible duration
      state.remainingVisibleMs -= dt;
      if (state.remainingVisibleMs <= 0) {
        hideCurrentPopupAndStartGap();
      }
    } catch {
      // ignore
    }
  }, 100);
}

// Install immediately when module loads on client
if (typeof window !== "undefined") {
  installMonetagPopupController();
}

/**
 * AdTagLoader: Injects Monetag ad tag on public website pages ONLY,
 * with popup pacing (1 popup every 10s: 6s visible + 4s gap, pause on hover).
 * Ads are STRICTLY BLOCKED and purged on all /admin paths.
 */
export function AdTagLoader() {
  const [location] = useLocation();

  const isAdmin =
    location.toLowerCase().includes("/admin") ||
    (typeof window !== "undefined" &&
      (window.location.pathname.toLowerCase().includes("/admin") ||
        window.location.href.toLowerCase().includes("/admin")));

  useEffect(() => {
    if (isAdmin) {
      if (typeof document !== "undefined") {
        document
          .querySelectorAll(
            'script[src*="quge5.com"], script[src*="5gvci.com"], script[src*="n6wxm.com"], script[src*="tag.min.js"], [data-monetag-tag], [id*="monetag"], [class*="monetag"]'
          )
          .forEach((el) => el.remove());
      }
      return;
    }

    installMonetagPopupController();

    let isMounted = true;

    function injectTags(tags: Array<{ tag_slot: string; tag_code: string }>) {
      if (
        !isMounted ||
        window.location.pathname.toLowerCase().includes("/admin") ||
        window.location.href.toLowerCase().includes("/admin")
      ) {
        return;
      }

      // Avoid duplicate Monetag tag injections if a tag.min.js script is already present
      const existing = document.querySelectorAll(
        '[data-monetag-tag], script[src*="quge5.com/88/tag.min.js"], script[src*="n6wxm.com/88/tag.min.js"]'
      );
      if (existing.length > 0) return;

      // Only inject 1 tag so multiple popup streams do not fire every 2-3 seconds
      const primaryTag = tags.find((t) => t.tag_code && t.tag_code.trim());
      if (!primaryTag) return;

      const container = document.createElement("div");
      container.setAttribute("data-monetag-tag", primaryTag.tag_slot);
      container.style.display = "none";
      container.innerHTML = primaryTag.tag_code;

      const scripts = container.querySelectorAll("script");
      scripts.forEach((oldScript) => {
        const newScript = document.createElement("script");
        Array.from(oldScript.attributes).forEach((attr) => {
          newScript.setAttribute(attr.name, attr.value);
        });
        if (oldScript.innerHTML) {
          newScript.innerHTML = oldScript.innerHTML;
        }
        newScript.setAttribute("data-monetag-tag", primaryTag.tag_slot);
        document.head.appendChild(newScript);
        oldScript.remove();
      });

      if (container.childNodes.length > 0) {
        document.head.appendChild(container);
      }
    }

    async function loadActiveTags() {
      try {
        const res = await fetch("/api/ad-tags/active");
        if (res.ok) {
          const tags = await res.json();
          if (Array.isArray(tags) && tags.length > 0 && isMounted) {
            injectTags(tags);
            return;
          }
        }
      } catch {
        // Fallback to default tag below
      }
      if (isMounted) {
        injectTags(DEFAULT_PUBLIC_TAGS);
      }
    }

    loadActiveTags();

    return () => {
      isMounted = false;
    };
  }, [location, isAdmin]);

  return null;
}
