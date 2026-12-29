/**
 * Global Ad Configuration & Routing Rules
 *
 * Rules:
 * 1. Strictly block ALL ads and popunders on these 4 pages (no banner ads, no pop-up ads, no popunders):
 *    - Survey page (/surveys, /dashboard/surveys, /bitlabs, /dashboard/bitlabs, etc.)
 *    - Tasks page (/tasks, /my-tasks, /post-task, /submissions, etc.)
 *    - Link Social Account page (/social, /socials, /social-accounts, /my-social, /profile, etc.)
 *    - Complete Survey page (/complete-survey, /survey/complete, /surveys/complete, etc.)
 *
 * 2. Discovery page (/discover, /discovery):
 *    - Show ONLY small banner ads, NOT pop-ups, NOT popunders.
 *
 * 3. Everywhere else in the app:
 *    - Show all ad types: small banner ads AND pop-up ads.
 */

export function normalizePath(pathOrUrl?: string): string {
  if (!pathOrUrl) {
    if (typeof window !== "undefined") {
      return (window.location.pathname + window.location.search).toLowerCase();
    }
    return "";
  }
  return pathOrUrl.toLowerCase();
}

/**
 * Returns true if the path is an admin route.
 */
export function isAdminPath(pathOrUrl?: string): boolean {
  const p = normalizePath(pathOrUrl);
  return p.includes("/admin");
}

/**
 * Returns true when running inside a search engine crawler / preview bot.
 */
export function isSearchCrawler(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /bot|crawl|spider|slurp|googlebot|bingbot|yandex|baiduspider|duckduckbot|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|lighthouse|pagespeed|headlesschrome/i.test(
    ua
  );
}

const PUBLIC_SEO_EXACT_PATHS = new Set([
  "/",
  "/freelancers",
  "/jobs",
  "/tasks",
  "/advertise",
  "/hire-workers",
  "/post-jobs",
  "/about",
  "/support",
  "/support-center",
  "/terms",
  "/privacy",
  "/register",
  "/signup",
  "/login",
]);

/**
 * Returns true for core public SEO landing, legal, and auth pages where intrusive
 * popunders/interstitials harm search engine indexing and Core Web Vitals.
 */
export function isPublicSeoPage(pathOrUrl?: string): boolean {
  const raw = normalizePath(pathOrUrl).split("?")[0].split("#")[0];
  const clean = raw.replace(/\/+$/, "") || "/";
  if (PUBLIC_SEO_EXACT_PATHS.has(clean)) return true;
  if (/^\/(freelancers|jobs|tasks)\/[^/]+$/.test(clean)) return true;
  return false;
}

/**
 * Returns true if the page is one where ALL ads and popunders are completely blocked:
 * - Search engine crawlers
 * - Core public SEO landing pages (prevents Google intrusive-interstitial / deceptive-ad penalties)
 * - Admin pages
 * - Survey page, Tasks page, Link Social Account page, Complete Survey page
 */
export function isAdBlockedPage(pathOrUrl?: string): boolean {
  const p = normalizePath(pathOrUrl);

  if (isSearchCrawler() || isPublicSeoPage(p) || isAdminPath(p)) {
    return true;
  }

  // 1. Survey page
  if (
    p.includes("survey") ||
    p.includes("bitlabs") ||
    p.includes("theoremreach") ||
    p.includes("cpx")
  ) {
    return true;
  }

  // 2. Tasks page
  if (
    p.includes("task") ||
    p.includes("submission")
  ) {
    return true;
  }

  // 3. Link Social Account page (including /profile and /onboarding where social accounts are linked)
  if (
    p.includes("social") ||
    p.includes("profile") ||
    p.includes("setup-profile") ||
    p.includes("onboarding")
  ) {
    return true;
  }

  // 4. Complete Survey page
  if (
    p.includes("complete-survey") ||
    p.includes("completesurvey") ||
    p.includes("complete_survey") ||
    (p.includes("complete") && p.includes("survey"))
  ) {
    return true;
  }

  return false;
}

/**
 * Returns true if the page is the Discovery page.
 */
export function isDiscoveryPage(pathOrUrl?: string): boolean {
  const p = normalizePath(pathOrUrl);
  return p.includes("discover");
}

/**
 * Returns true if pop-up ads and popunders are blocked on this page:
 * - Blocked on the 4 completely blocked pages (Survey, Tasks, Link Social Account, Complete Survey)
 * - Blocked on Discovery page (where ONLY small banner ads are allowed, no pop-ups, no popunders)
 * - Blocked on Admin
 */
export function isPopupBlocked(pathOrUrl?: string): boolean {
  return isAdBlockedPage(pathOrUrl) || isDiscoveryPage(pathOrUrl);
}

/**
 * Returns true if small banner ads are allowed on this page:
 * - Allowed on Discovery page
 * - Allowed on all other general pages
 * - BLOCKED on the 4 completely blocked pages and Admin
 */
export function isSmallBannerAllowed(pathOrUrl?: string): boolean {
  return !isAdBlockedPage(pathOrUrl);
}

/**
 * Actively purge any Monetag script tags, ad iframes, and pop-up / popunder overlays from the DOM.
 */
export function purgeMonetagElements(purgeBanners: boolean = false): void {
  if (typeof document === "undefined") return;
  try {
    // 1. Purge popunder/popup tags, scripts, and identifiers
    document
      .querySelectorAll(
        'script[data-zone="284730"], [data-popunder], [class*="popunder"], [id*="popunder"], script[src*="vignette"], script[src*="in-page-push"]'
      )
      .forEach((el) => {
        try {
          el.remove();
        } catch {}
      });

    // 2. Remove invisible click-jacking / popunder overlays
    const overlays = document.querySelectorAll(
      "body > div, body > iframe, html > div, body > a"
    );
    for (const el of Array.from(overlays)) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.id === "root" || el.closest("#root") || el.getAttribute("role") === "dialog") {
        continue;
      }
      const style = el.style;
      const comp = window.getComputedStyle(el);
      const isFixedOrAbs =
        comp.position === "fixed" || comp.position === "absolute" || style.position === "fixed";
      const zIdx = Number(comp.zIndex || style.zIndex) || 0;
      if (isFixedOrAbs && zIdx >= 9999) {
        el.style.display = "none";
        el.style.pointerEvents = "none";
        try {
          el.remove();
        } catch {}
      }
    }

    // 3. If banners are also blocked, remove ad scripts and reset banner containers
    if (purgeBanners) {
      document
        .querySelectorAll(
          'script[src*="quge5.com"], script[src*="5gvci.com"], script[src*="n6wxm.com"], script[src*="tag.min.js"], [data-monetag-tag]'
        )
        .forEach((el) => {
          try {
            el.remove();
          } catch {}
        });

      document
        .querySelectorAll('.monetag-ad-unit, [data-ad-slot="true"], [data-designated-ad="true"]')
        .forEach((el) => {
          try {
            if (el instanceof HTMLElement) {
              el.style.display = "none";
            }
          } catch {}
        });
    }

    // 4. Purge any floating in-app push/popup iframes
    const iframes = Array.from(document.querySelectorAll("iframe"));
    iframes.forEach((iframe) => {
      try {
        const style = iframe.style;
        const computed = window.getComputedStyle(iframe);
        const isFixed = style.position === "fixed" || computed.position === "fixed";
        const zIdx = Number(style.zIndex || computed.zIndex) || 0;
        const srcdoc = iframe.getAttribute("srcdoc") || "";
        const isAdFrame =
          (iframe as any).$IG$ === 1 ||
          (isFixed && zIdx >= 10000) ||
          srcdoc.includes("<body") ||
          !iframe.src ||
          iframe.src === "about:blank";
        if (isAdFrame && (purgeBanners || isFixed)) {
          iframe.style.display = "none";
          iframe.remove();
        }
      } catch {}
    });
  } catch {}
}
