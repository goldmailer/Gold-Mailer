import { useEffect } from "react";
import { useLocation } from "wouter";
import { installMonetagPopupController } from "./AdTagLoader";

function isAdminPath() {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname.toLowerCase();
  const h = window.location.href.toLowerCase();
  return p.includes("/admin") || h.includes("/admin");
}

/**
 * PopunderAd:
 * Configured per user requirement:
 * 1. KEEP visible in-app push ads (banner/native) and push notification ads.
 * 2. REMOVE invisible ads that trigger when user taps anywhere (no click-jacking, no anywhere-tap redirect).
 * 3. Only show ads in designated ad slots, not on every click on the page. Max 1 interstitial per 3 minutes.
 *
 * Popunder / anywhere-click listeners are permanently disabled and any legacy popunder tags are purged.
 */
export function PopunderAd() {
  const [location] = useLocation();

  useEffect(() => {
    installMonetagPopupController();

    // Actively remove any popunder scripts, invisible click-catching tags, or click-jacking overlays
    if (typeof document !== "undefined") {
      document
        .querySelectorAll(
          'script[data-zone="284730"], [data-popunder], [class*="popunder"], [id*="popunder"]'
        )
        .forEach((el) => {
          try {
            el.remove();
          } catch {}
        });
    }

    if (isAdminPath() || location.toLowerCase().includes("/admin")) {
      if (typeof document !== "undefined") {
        document
          .querySelectorAll(
            'script[src*="quge5.com"], script[src*="5gvci.com"], script[src*="n6wxm.com"], script[src*="tag.min.js"], [data-monetag-tag], [id*="monetag"], [class*="monetag"]'
          )
          .forEach((el) => {
            try {
              el.remove();
            } catch {}
          });
      }
    }
  }, [location]);

  return null;
}
