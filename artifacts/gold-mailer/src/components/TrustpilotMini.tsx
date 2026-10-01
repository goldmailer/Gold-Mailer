import { useEffect, useRef } from "react";

export default function TrustpilotMini({ theme = "dark", height = "150px" }: { theme?: "light" | "dark"; height?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tp = (window as any).Trustpilot;
    if (tp && ref.current) {
      try {
        tp.loadFromElement(ref.current, true);
      } catch {}
    }
  }, []);

  return (
    <div
      ref={ref}
      className="trustpilot-widget"
      data-locale="en-US"
      data-template-id="53aa8807dec7e10d38f59f32"
      data-businessunit-id="6abd3f2ad94a0ff253dd9422"
      data-style-height={height}
      data-style-width="100%"
      data-theme={theme}
      data-token="dab1885d-7dde-4511-a0fc-a8734a7a499f"
    >
      <a href="https://www.trustpilot.com/review/tasknest.name.ng" target="_blank" rel="noopener noreferrer">
        Trustpilot
      </a>
    </div>
  );
}
