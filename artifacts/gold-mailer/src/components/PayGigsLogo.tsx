import React from "react";

export function PayGigsMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pg-logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <path d="M32 3L61 32L32 61L3 32Z" fill="url(#pg-logo-grad)" />
      <path
        d="M32 9L55 32L32 55L9 32Z"
        fill="none"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="2"
      />
      <text
        x="32"
        y="42"
        textAnchor="middle"
        fill="#ffffff"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"
        fontSize="30"
        fontWeight="800"
      >
        P
      </text>
    </svg>
  );
}

export function PayGigsLogo({
  size = "md",
  showSubtitle = false,
}: {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
}) {
  const iconCls = size === "sm" ? "h-7 w-7" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
  const textCls = size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-lg";
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <PayGigsMark className={`${iconCls} shrink-0`} />
      <span className="flex flex-col leading-none">
        <span className={`${textCls} font-extrabold tracking-tight text-foreground`}>
          Pay<span className="text-sky-500">Gigs</span>
        </span>
        {showSubtitle && (
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            paygigs.online
          </span>
        )}
      </span>
    </span>
  );
}

export function DiamondIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 3h12l4 6-10 12L2 9l4-6z" fill="#38bdf8" />
      <path d="M6 3h12l2 6H4l2-6z" fill="#7dd3fc" />
      <path d="M2 9h20L12 21 2 9z" fill="#0ea5e9" fillOpacity="0.88" />
      <path d="M8.5 9L12 21l3.5-12h-7z" fill="#bae6fd" fillOpacity="0.5" />
    </svg>
  );
}
