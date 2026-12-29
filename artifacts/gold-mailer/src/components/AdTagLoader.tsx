import { isAdBlockedPage, isPopupBlocked, isSearchCrawler, purgeMonetagElements } from "@/lib/adConfig";
import { useEffect } from "react";
import { useLocation } from "wouter";

export const MONETAG_POPUP_INTERVAL_MS = 6_000;  // 6s cycle
export const MONETAG_POPUP_VISIBLE_MS = 4_500;   // Visible for 4.5s
export const MONETAG_POPUP_GAP_MS = 2_500;       // 2.5s gap between notifications
export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes cooldown (180,000ms)
export const ONCLICK_CHANCE = 0.30; // 30% chance only

// Primary Monetag tag configured to display in-app push notifications on public website pages
const DEFAULT_PUBLIC_TAGS = [
  {
    tag_slot: "Tag 1",
    tag_code: '<script src="https://quge5.com/88/tag.min.js" data-zone="286976" async data-cfasync="false"></script>',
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
    __lastOptionInteractionAt?: number;
    __lastTappedElement?: Element | null;
  }
}

/**
 * Checks if an element or its ancestor represents an excluded action button:
 * Withdraw, Deposit, Post Task, Survey, Link Social Account buttons.
 * User requirement: Do not trigger Monetag on Withdraw, Deposit, Post Task, survey, link social account buttons.
 */
export function isExcludedActionButton(el: Element | null): boolean {
  if (!el || typeof el.closest !== "function") return false;

  let curr: Element | null = el;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    // 1. Check href or route link
    const href = (curr.getAttribute("href") || curr.getAttribute("to") || "").toLowerCase();
    if (
      href.includes("withdraw") ||
      href.includes("deposit") ||
      href.includes("post-task") ||
      href.includes("posttask") ||
      href.includes("survey") ||
      href.includes("social")
    ) {
      return true;
    }

    // 2. Check inner text
    const text = (curr.textContent || "").trim().toLowerCase();
    if (
      text.includes("withdraw") ||
      text.includes("deposit") ||
      text.includes("post task") ||
      text.includes("survey") ||
      text.includes("link social") ||
      text.includes("save social") ||
      text.includes("connect social") ||
      text.includes("social account")
    ) {
      return true;
    }

    // 3. Check aria-label, title, or name
    const aria = (
      curr.getAttribute("aria-label") ||
      curr.getAttribute("title") ||
      curr.getAttribute("name") ||
      ""
    ).toLowerCase();
    if (
      aria.includes("withdraw") ||
      aria.includes("deposit") ||
      aria.includes("post task") ||
      aria.includes("survey") ||
      aria.includes("social")
    ) {
      return true;
    }

    // 4. Check class and id
    const cls = (typeof curr.className === "string" ? curr.className : "").toLowerCase();
    const id = (curr.id || "").toLowerCase();
    if (
      cls.includes("withdraw") || cls.includes("deposit") || cls.includes("post-task") || cls.includes("survey") || cls.includes("social") ||
      id.includes("withdraw") || id.includes("deposit") || id.includes("post-task") || id.includes("survey") || id.includes("social")
    ) {
      return true;
    }

    // 5. Explicit ad prevention flags
    if (curr.hasAttribute("data-prevent-ad") || curr.hasAttribute("data-exclude-ad")) {
      return true;
    }

    curr = curr.parentElement;
  }

  return false;
}

/**
 * Checks if an element is inside a designated ad slot or visible in-app push card.
 */
function isDesignatedAdSlot(el: Element | null): boolean {
  if (!el || typeof el.closest !== "function") return false;
  // Designated ad containers (banner/native ad slots)
  if (
    el.closest(
      '[data-ad-slot], [data-designated-ad], [data-monetag-tag], [aria-label="Sponsored"], .monetag-ad-unit, [id*="monetag-zone"]'
    )
  ) {
    return true;
  }
  // Inside visible in-app push notification card
  if (el.closest('.fakepush, [class*="fakepush"], [id*="fakepush"], [data-in-app-push]')) {
    return true;
  }
  // If inside an ad iframe
  try {
    if (el.ownerDocument !== document) return true;
  } catch {}
  return false;
}

/**
 * Actively purge invisible click-jacking overlays that attempt to capture anywhere-taps.
 */
export function purgeClickjackingOverlays(): void {
  if (typeof document === "undefined") return;
  try {
    const candidates = document.querySelectorAll(
      "body > div, body > iframe, html > div, body > a"
    );
    for (const el of Array.from(candidates)) {
      if (!(el instanceof HTMLElement)) continue;
      if ((el as any).$IG$ === 1) continue;
      // Do not touch root or legitimate dialogs
      if (el.id === "root" || el.closest("#root") || el.getAttribute("role") === "dialog") {
        continue;
      }
      const style = el.style;
      const comp = window.getComputedStyle(el);
      const isFixedOrAbs =
        comp.position === "fixed" || comp.position === "absolute" || style.position === "fixed";
      const zIdx = Number(comp.zIndex || style.zIndex) || 0;
      const isHighZ = zIdx >= 10000;
      const isTransparent =
        comp.opacity === "0" ||
        style.opacity === "0" ||
        comp.visibility === "hidden" ||
        comp.backgroundColor === "transparent" ||
        comp.backgroundColor === "rgba(0, 0, 0, 0)";
      const isCovering =
        el.offsetWidth > window.innerWidth * 0.3 && el.offsetHeight > window.innerHeight * 0.3;
      const hasNoVisibleText = !el.innerText?.trim();

      if (isFixedOrAbs && isHighZ && (isTransparent || style.cursor === "pointer") && isCovering && hasNoVisibleText) {
        el.style.pointerEvents = "none";
        el.style.display = "none";
        try {
          el.remove();
        } catch {}
      }
    }
  } catch {}
}

export function installMonetagPopupController(): void {
  if (typeof window === "undefined") return;
  if (isSearchCrawler()) return;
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

  // Interstitial tracking: Max 1 interstitial per 3 minutes
  let lastInterstitialTime = 0;
  try {
    lastInterstitialTime = Number(
      localStorage.getItem("monetag_last_interstitial") ||
      sessionStorage.getItem("monetag_last_interstitial") ||
      0
    );
  } catch {}

  // Track tapped element
  const recordTap = (e: Event) => {
    if (e.target instanceof Element) {
      window.__lastTappedElement = e.target;
    }
  };
  window.addEventListener("pointerdown", recordTap, { capture: true, passive: true });
  window.addEventListener("click", recordTap, { capture: true, passive: true });

  // Hook window.open:
  // 1. Exclude Withdraw, Deposit, Post Task, Survey, Link Social Account buttons
  // 2. Reduce Monetag OnClick/Popunder to 30% chance only
  // 3. Enforce 3 minutes cooldown between ads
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
        const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
        if (isPopupBlocked(currentPath)) {
          return null;
        }
        const now = Date.now();
        const tapped = window.__lastTappedElement || null;

        // Exclude Withdraw, Deposit, Post Task, Survey, Link Social Account buttons
        if (isExcludedActionButton(tapped)) {
          return null;
        }

        // Must be in a designated ad slot (prevent anywhere-click hijacking)
        const inDesignatedSlot = isDesignatedAdSlot(tapped);
        if (!inDesignatedSlot) {
          return null;
        }

        // 3 minutes cooldown between ads
        if (now - lastInterstitialTime < INTERSTITIAL_COOLDOWN_MS) {
          return null;
        }

        // 30% chance only
        if (Math.random() >= ONCLICK_CHANCE) {
          return null;
        }

        // Permitted: within 30% chance, 3 minutes cooldown, designated ad slot
        lastInterstitialTime = now;
        try {
          localStorage.setItem("monetag_last_interstitial", String(now));
          sessionStorage.setItem("monetag_last_interstitial", String(now));
        } catch {}
      }
      return origOpen.call(this, url, target, features);
    };
  } catch {}

  // MutationObserver to immediately purge click-jacking overlays on DOM changes
  try {
    const observer = new MutationObserver(() => {
      purgeClickjackingOverlays();
    });
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  } catch {}

  const applyZoneOptionsOverride = (obj: Record<string, any>) => {
    if (!obj || typeof obj !== "object" || !("fakepushZoneId" in obj)) return obj;
    const zoneId = Number(obj.fakepushZoneId) || 0;
    if (state.primaryZoneId === null && zoneId > 0) {
      state.primaryZoneId = zoneId;
    }
    // Prevent multiple Monetag zones from stacking popups
    if (state.primaryZoneId !== null && zoneId !== state.primaryZoneId) {
      obj.fakepushEmptyFeedStubResponse = true;
      obj.fakepushMax = 0;
      obj.fakepushMaxMobile = 0;
      return obj;
    }

    // Keep other ad formats (in-page push) at normal rate
    obj.fakepushMax = 1;
    obj.fakepushMaxMobile = 1;
    obj.fakepushTTL = MONETAG_POPUP_VISIBLE_MS / 60_000;
    obj.fakepushInterval = MONETAG_POPUP_GAP_MS / 1_000;
    obj.fakepushIntervalMobile = MONETAG_POPUP_GAP_MS / 1_000;
    obj.fakepushIndependentTimeoutStart = true;
    obj.fakepushTimeout = 2.0;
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
  } catch {}

  // Hook Object.assign to wrap Monetag settings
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
                  settings.interval = MONETAG_POPUP_GAP_MS;
                  settings.timeout = 2000;
                  settings.ttl = state.isHovered ? 0 : MONETAG_POPUP_VISIBLE_MS;
                  settings.autoclose = 0;
                }
                return settings;
              };
              result.__tnWrapped = true;
            }
          }
        }
      } catch {}
      return result;
    };
  } catch {}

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

  // Global mousemove check against visible in-app push notification bounding rect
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
        } catch {}
      }
      state.isHovered = hoveringAny;
    },
    { passive: true }
  );

  const hideCurrentPopupAndStartGap = () => {
    const iframes = getMonetagPopupIframes();
    for (const iframe of iframes) {
      try {
        const doc = iframe.contentDocument;
        const wrapper = doc?.querySelector("body > div");
        if (wrapper) {
          const cards = Array.from(wrapper.children) as HTMLElement[];
          for (const card of cards) {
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
      } catch {}
    }

    purgeClickjackingOverlays();

    // Mark active Monetag storage banner entries as closed so gap is respected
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
    } catch {}

    state.phase = "gap";
    state.remainingGapMs = MONETAG_POPUP_GAP_MS;
    state.remainingVisibleMs = MONETAG_POPUP_VISIBLE_MS;
    state.activeBannerKey = null;
    window.nsto = true;
  };

  // Main 100ms lifecycle loop for in-app push pacing and anti-clickjack maintenance
  window.setInterval(() => {
    const now = Date.now();
    const dt = Math.min(500, Math.max(0, now - state.lastTickAt));
    state.lastTickAt = now;

    // Purge any invisible click-jacking overlays on every tick
    purgeClickjackingOverlays();

    const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
    if (isPopupBlocked(currentPath)) {
      state.phase = "idle";
      state.activeBannerKey = null;
      window.nsto = true;
      purgeMonetagElements(false);
      return;
    }

    const iframes = getMonetagPopupIframes();

    // If multiple Monetag popup iframes exist, remove duplicates so only 1 can show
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

    // Handle gap phase between in-app push popups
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
      }
      return;
    }

    // Check if in-app push card is currently rendered inside Monetag iframe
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
          state.phase = "gap";
          state.remainingGapMs = MONETAG_POPUP_GAP_MS;
          state.activeBannerKey = null;
          window.nsto = true;
        }
        return;
      }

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

      // Not hovered: count down visible duration
      state.remainingVisibleMs -= dt;
      if (state.remainingVisibleMs <= 0) {
        hideCurrentPopupAndStartGap();
      }
    } catch {}
  }, 100);
}

// Install on client only for non-crawler visitors outside blocked SEO/app pages
if (typeof window !== "undefined" && !isSearchCrawler() && !isAdBlockedPage(window.location.pathname)) {
  installMonetagPopupController();
}

/**
 * AdTagLoader: Injects Monetag in-app push ad tag on public website pages ONLY,
 * with popup pacing (visible in-app push ads preserved, hover-pause enabled).
 * Ads are STRICTLY BLOCKED and purged on all /admin paths.
 */
export function AdTagLoader() {
  const [location] = useLocation();
  const adBlocked = isAdBlockedPage(location);
  const popupBlocked = isPopupBlocked(location);

  useEffect(() => {
    if (adBlocked) {
      purgeMonetagElements(true);
      return;
    }

    if (popupBlocked) {
      purgeMonetagElements(false);
    }

    installMonetagPopupController();
    let isMounted = true;

    function injectTags(tags: Array<{ tag_slot: string; tag_code: string }>) {
      if (
        !isMounted ||
        isAdBlockedPage(window.location.pathname)
      ) {
        return;
      }

      // Avoid duplicate Monetag tag injections
      const existing = document.querySelectorAll(
        '[data-monetag-tag], script[src*="quge5.com/88/tag.min.js"], script[src*="n6wxm.com/88/tag.min.js"]'
      );
      if (existing.length > 0) return;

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
      } catch {}

      if (isMounted) {
        injectTags(DEFAULT_PUBLIC_TAGS);
      }
    }

    loadActiveTags();
    return () => {
      isMounted = false;
    };
  }, [location, adBlocked, popupBlocked]);

  return null;
}
