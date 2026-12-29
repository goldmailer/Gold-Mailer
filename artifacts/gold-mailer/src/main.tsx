export function roundMoney(val: any): number {
  const num = typeof val === "number" ? val : parseFloat(String(val || 0));
  if (isNaN(num)) return 0;
  return Math.round(num * 100) / 100;
}
(globalThis as any).roundMoney = roundMoney;

if (typeof window !== "undefined") { (window as any).roundMoney = roundMoney; }
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { LanguageProvider } from "./i18n/LanguageContext";

document.documentElement.classList.add("dark");

// Avoid registering third-party ad service workers on the root scope `/` so search
// engine crawlers and browsers never flag the domain for deceptive push/redirect scripts.

createRoot(document.getElementById("root")!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>
);
