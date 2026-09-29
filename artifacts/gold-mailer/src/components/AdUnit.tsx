import { useLocation } from "wouter";
import { isSmallBannerAllowed, isAdBlockedPage } from "@/lib/adConfig";
import { installMonetagPopupController } from "./AdTagLoader";
import { useEffect, useRef, useState } from "react";

export type AdPlacement = "heroPage" | "dashboard" | "withdrawPage" | "general" | "sidebar";

type Props = {
  placement: AdPlacement;
  zoneId?: string;
  label?: string;
  size?: "leaderboard" | "sidebar" | "fluid";
};

type AdsSettings = Record<`${AdPlacement}AdsEnabled`, boolean>;

const defaultAdsSettings: AdsSettings = {
  heroPageAdsEnabled: true,
  dashboardAdsEnabled: true,
  withdrawPageAdsEnabled: true,
  generalAdsEnabled: true,
  sidebarAdsEnabled: true,
};

const settingForPlacement: Record<AdPlacement, keyof AdsSettings> = {
  heroPage: "heroPageAdsEnabled",
  dashboard: "dashboardAdsEnabled",
  withdrawPage: "withdrawPageAdsEnabled",
  general: "generalAdsEnabled",
  sidebar: "sidebarAdsEnabled",
};

let settingsPromise: Promise<AdsSettings> | null = null;
let settingsCachedAt = 0;
let masterPromise: Promise<{ main: boolean; popup: boolean }> | null = null;
let masterCachedAt = 0;

function isAdminPath() {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname.toLowerCase();
  const h = window.location.href.toLowerCase();
  return p.includes("/admin") || h.includes("/admin");
}

function loadMasterAdsSettings() {
  if (!masterPromise || Date.now() - masterCachedAt > 30_000) {
    masterCachedAt = Date.now();
    masterPromise = fetch("/api/admin/ads-settings", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { main: true, popup: true }))
      .catch(() => ({ main: true, popup: true }));
  }
  return masterPromise;
}

export function resetMasterAdsCache() {
  masterPromise = null;
  masterCachedAt = 0;
}

function removeMonetagScripts() {
  document
    .querySelectorAll(
      'script[src*="quge5.com"], script[src*="5gvci.com"], script[src*="n6wxm.com"], script[src*="vignette"], [data-monetag-tag], [id*="monetag"], [class*="monetag"]'
    )
    .forEach((el) => el.remove());
}

function loadAdsSettings() {
  if (!settingsPromise || Date.now() - settingsCachedAt > 30_000) {
    settingsCachedAt = Date.now();
    settingsPromise = fetch("/api/settings/ads", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : {}))
      .then((data) => data as AdsSettings)
      .catch(() => defaultAdsSettings);
  }
  return settingsPromise;
}

export function resetAdsSettingsCache() {
  settingsPromise = null;
  settingsCachedAt = 0;
}

/**
 * AdUnit: Designated in-page banner/native ad unit.
 * Keep banner ad formats at normal rate.
 * Only renders in designated slots, never on arbitrary clicks.
 */
export function AdUnit({ placement, zoneId, label = "Sponsored", size = "fluid" }: Props) {
  const [location] = useLocation();

  // STRICT RULE: Do NOT show ads on Survey page, Tasks page, Link Social Account page, Complete Survey page, or Admin
  if (isAdminPath() || isAdBlockedPage(location) || !isSmallBannerAllowed(location)) {
    return null;
  }

  const effectiveZone = zoneId || (placement === "heroPage" ? "284203" : "284730");
  const ref = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(true);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (isAdminPath()) {
      removeMonetagScripts();
      return;
    }

    let active = true;
    Promise.all([loadMasterAdsSettings(), loadAdsSettings()])
      .then(([master, settings]) => {
        if (active) {
          const placementOn = settings[settingForPlacement[placement]] ?? true;
          const isMasterOn = master.main ?? true;
          setEnabled(Boolean(isMasterOn && placementOn));
          setChecked(true);
        }
      })
      .catch(() => {
        if (active) {
          setEnabled(true);
          setChecked(true);
        }
      });

    return () => {
      active = false;
    };
  }, [placement]);

  useEffect(() => {
    if (isAdminPath()) return;
    if (!checked || !enabled || !effectiveZone || !ref.current) return;

    installMonetagPopupController();

    // Avoid duplicate global tag.min.js popup streams firing simultaneously
    if (document.querySelector('script[src*="quge5.com/88/tag.min.js"], script[src*="n6wxm.com/88/tag.min.js"]')) return;
    if (ref.current.querySelector(`script[data-zone="${effectiveZone}"]`)) return;

    const script = document.createElement("script");
    script.id = `monetag-zone-${placement}-${effectiveZone}`;
    script.async = true;
    script.dataset.zone = effectiveZone;
    script.dataset.cfasync = "false";
    script.src = "https://quge5.com/88/tag.min.js";
    ref.current.appendChild(script);

    return () => {
      script.remove();
    };
  }, [checked, enabled, placement, effectiveZone]);

  if (isAdminPath() || isAdBlockedPage(location) || !isSmallBannerAllowed(location) || !checked || !enabled || !effectiveZone) return null;

  const sizeClass =
    size === "leaderboard"
      ? "min-h-[90px] max-w-[728px]"
      : size === "sidebar"
      ? "min-h-[250px] max-w-[300px]"
      : "min-h-[90px]";

  return (
    <div
      ref={ref}
      data-ad-slot="true"
      data-designated-ad="true"
      data-placement={placement}
      className={`monetag-ad-unit min-w-0 w-full max-w-full ${sizeClass} rounded-2xl border border-white/5 bg-white/[0.02] flex items-center justify-center overflow-hidden`}
      aria-label={label}
    >
      <span className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground/50">
        {label}
      </span>
    </div>
  );
}
