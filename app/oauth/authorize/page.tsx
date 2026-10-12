"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";

export default function Page() {
  const p = useSearchParams();
  const redirect_uri = p.get("redirect_uri") || "/auth/goldmailer/callback";
  const state = p.get("state") || "";
  const [loading, setLoading] = useState(false);

  const go = async (email: string) => {
    setLoading(true);
    try {
      const r = await fetch("/api/auth/goldmailer-create-or-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const d = await r.json();
      const code = d.code || "auth_" + Date.now();
      const delim = redirect_uri.includes("?") ? "&" : "?";
      window.location.href = `${redirect_uri}${delim}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}&email=${encodeURIComponent(email)}`;
    } catch {
      const code = "auth_" + Date.now();
      const delim = redirect_uri.includes("?") ? "&" : "?";
      window.location.href = `${redirect_uri}${delim}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}&email=${encodeURIComponent(email)}`;
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", height: "100vh", justifyContent: "center", alignItems: "center", background: "#0c0d12", color: "#fff", fontFamily: "sans-serif" }}>
        Loading like Google...
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", justifyContent: "center", alignItems: "center", background: "#0c0d12", color: "#fff", fontFamily: "sans-serif" }}>
      <div style={{ width: 400, border: "1px solid #2a2d3d", borderRadius: 16, padding: 32, background: "#131622" }}>
        <h1 style={{ textAlign: "center", fontWeight: "bold", color: "#f59e0b", fontSize: 22 }}>
          Continue with Goldmailer.xyz
        </h1>
        <p style={{ textAlign: "center", fontSize: 12, color: "#888", marginTop: 8 }}>
          Choose account to continue to TaskNest
        </p>
        <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 12 }}>
          <button
            onClick={() => go("demo@gmail.com")}
            style={{ border: "1px solid #333", borderRadius: 999, padding: 12, background: "#1c2030", color: "#fff", cursor: "pointer", fontWeight: 600 }}
          >
            📧 Continue as demo@gmail.com
          </button>
          <button
            onClick={() => {
              const custom = prompt("Enter your Gmail or Goldmailer address:", "user@gmail.com");
              if (custom && custom.trim()) go(custom.trim());
            }}
            style={{ border: "1px solid #333", borderRadius: 999, padding: 12, fontSize: 14, background: "transparent", color: "#aaa", cursor: "pointer" }}
          >
            Use another Gmail
          </button>
        </div>
      </div>
    </div>
  );
}
