import { useEffect } from "react";
import { useLocation } from "wouter";
import { installMonetagPopupController, MONETAG_POPUP_INTERVAL_MS } from "./AdTagLoader";

function isAdminPath() {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname.toLowerCase();
  const h = window.location.href.toLowerCase();
  return p.includes("/admin") || h.includes("/admin");
}

export function PopunderAd() {
  const [location] = useLocation();

  useEffect(() => {
    if (isAdminPath() || location.toLowerCase().includes("/admin")) {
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

    const savedMainVal = typeof window !== "undefined" ? localStorage.getItem("adsEnabledMain") : null;
    if (savedMainVal === "false") return;
    if (sessionStorage.getItem("popupClosed") === "true") return;

    const zoneId = import.meta.env.VITE_MONETAG_ZONE_POPUNDER || "284730";

    if (sessionStorage.getItem("goldmailer-popunder-loaded")) return;

    const lastShown = Number(localStorage.getItem("goldmailer-popunder-last") ?? 0);
    if (Date.now() - lastShown < 4 * 60 * 60 * 1000) return;

    let cancelled = false;

    fetch("/api/admin/ads-settings", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { popup: true }))
      .then((settings) => {
        if (cancelled) return;
        if (settings.popup === false) return;
        if (sessionStorage.getItem("popupClosed") === "true") return;
        attachPopunder(zoneId);
      })
      .catch(() => attachPopunder(zoneId));

    return () => {
      cancelled = true;
    };
  }, [location]);

  return null;
}

function attachPopunder(zoneId: string) {
  if (isAdminPath()) {
    return;
  }

  let clicked = false;
  let timer: number | undefined;

  const trigger = () => {
    if (isAdminPath()) return;
    if (!clicked || sessionStorage.getItem("goldmailer-popunder-loaded")) return;
    if (sessionStorage.getItem("popupClosed") === "true") return;

    // Do not inject duplicate tag.min.js if primary Monetag script is already loaded
    if (document.querySelector('script[src*="quge5.com/88/tag.min.js"], script[src*="n6wxm.com/88/tag.min.js"]')) {
      sessionStorage.setItem("goldmailer-popunder-loaded", "1");
      localStorage.setItem("goldmailer-popunder-last", String(Date.now()));
      window.removeEventListener("click", onClick);
      if (timer) window.clearTimeout(timer);
      return;
    }

    sessionStorage.setItem("goldmailer-popunder-loaded", "1");
    localStorage.setItem("goldmailer-popunder-last", String(Date.now()));

    const script = document.createElement("script");
    script.async = true;
    script.dataset.zone = zoneId;
    script.dataset.cfasync = "false";
    script.src = "https://quge5.com/88/tag.min.js";
    document.body.appendChild(script);

    window.removeEventListener("click", onClick);
    if (timer) window.clearTimeout(timer);
  };

  const onClick = (e: MouseEvent) => {
    const target = e.target as Element | null;
    if (target && target.closest && target.closest('select, option, input, textarea, button, [role="button"], [role="option"], [role="tab"], a, form, [data-prevent-ad]')) {
      return;
    }
    clicked = true;
    trigger();
  };

  timer = window.setTimeout(trigger, MONETAG_POPUP_INTERVAL_MS);
  window.addEventListener("click", onClick, { once: false, passive: true });
}
