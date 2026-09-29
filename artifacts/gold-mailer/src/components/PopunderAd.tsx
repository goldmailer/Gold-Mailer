import { useEffect } from "react";
import { useLocation } from "wouter";
import { isPopupBlocked, purgeMonetagElements } from "@/lib/adConfig";
import { installMonetagPopupController } from "./AdTagLoader";

/**
 * PopunderAd:
 * Enforces global popup display logic:
 * - Pop-ups are STRICTLY BLOCKED on:
 *   1. Survey page
 *   2. Tasks page
 *   3. Link Social Account page
 *   4. Complete Survey page
 *   5. Discovery page (ONLY small banner ads allowed, NO pop-ups)
 *   6. Admin pages
 * - On all other pages: pop-up ads and small ads are allowed.
 */
export function PopunderAd() {
  const [location] = useLocation();

  useEffect(() => {
    if (isPopupBlocked(location)) {
      purgeMonetagElements(false);
      return;
    }

    installMonetagPopupController();
  }, [location]);

  return null;
}

export default PopunderAd;
