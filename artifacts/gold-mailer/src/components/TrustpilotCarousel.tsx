import { useEffect, useRef } from "react";

export default function TrustpilotCarousel() {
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
      data-template-id="56278e9abfbbba0bdcd568bc"
      data-businessunit-id="6abd3f2ad94a0ff253dd9422"
      data-style-height="52px"
      data-style-width="100%"
      data-token="d6a1370b-51e4-488b-81ce-c86798148b8c"
    >
      <a href="https://www.trustpilot.com/review/tasknest.name.ng" target="_blank" rel="noopener noreferrer">
        Trustpilot
      </a>
    </div>
  );
}
