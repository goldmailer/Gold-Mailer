import { useEffect } from "react";
import { useLocation } from "wouter";
import { isAdBlockedPage, isPopupBlocked, purgeMonetagElements } from "@/lib/adConfig";

/**
 * NavigationLoader:
 * Runs on every route transition and purges any stray ads, popunders, or floating overlays:
 * 1. Survey page: NO ads, NO popunders
 * 2. Tasks page: NO ads, NO popunders
 * 3. Link Social Account page: NO ads, NO popunders
 * 4. Complete Survey page: NO ads, NO popunders
 * 5. Discovery page: NO popunders or pop-ups (small banners only)
 * 6. Admin pages: NO ads
 */
export function NavigationLoader() {
  const [location] = useLocation();

  useEffect(() => {
    if (isAdBlockedPage(location)) {
      purgeMonetagElements(true);
    } else if (isPopupBlocked(location)) {
      purgeMonetagElements(false);
    }
  }, [location]);

  return null;
}
