"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";

export default function Page() {
  const p = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const redirect_uri = p?.get("redirect_uri") || "/auth/goldmailer/callback";
  const state = p?.get("state") || "";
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
      const dest = `${redirect_uri}${delim}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}&email=${encodeURIComponent(email)}`;
      window.location.href = dest;
    } catch {
      const code = "auth_" + Date.now();
      const delim = redirect_uri.includes("?") ? "&" : "?";
      window.location.href = `${redirect_uri}${delim}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}&email=${encodeURIComponent(email)}`;
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", height: "100vh", justifyContent: "center", alignItems: "center", background: "#0c0d12", color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 24, marginBottom: 12 }}>⚡</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>Connecting with Goldmailer.xyz...</div>
          <div style={{ fontSize: 13, color: "#888", marginTop: 6 }}>Loading like Google...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", justifyContent: "center", alignItems: "center", background: "#0c0d12", color: "#fff", fontFamily: "sans-serif", padding: 16 }}>
      <div style={{ width: 420, maxWidth: "100%", border: "1px solid #2a2d3d", borderRadius: 20, padding: 32, background: "#131622", boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ width: 48, height: 48, background: "#f59e0b", color: "#000", borderRadius: 14, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 900, marginBottom: 12 }}>
            ✉️
          </div>
          <h1 style={{ textAlign: "center", fontWeight: "bold", fontSize: 22, margin: 0, color: "#f59e0b" }}>
            Continue with Goldmailer.xyz
          </h1>
          <p style={{ textAlign: "center", fontSize: 12, color: "#888", marginTop: 8 }}>
            Choose account to continue to TaskNest
          </p>
        </div>

        <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 12 }}>
          <button
            onClick={() => go("demo@gmail.com")}
            style={{ border: "1px solid #333", borderRadius: 999, padding: 14, background: "#1c2030", color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "background 0.2s" }}
          >
            📧 Continue as demo@gmail.com
          </button>
          <button
            onClick={() => {
              const custom = prompt("Enter your Gmail or Goldmailer address:", "user@gmail.com");
              if (custom && custom.trim()) {
                go(custom.trim());
              }
            }}
            style={{ border: "1px solid #333", borderRadius: 999, padding: 14, fontSize: 14, background: "transparent", color: "#aaa", cursor: "pointer" }}
          >
            Use another Gmail / Email
          </button>
        </div>

        <p style={{ textAlign: "center", fontSize: 11, color: "#666", marginTop: 24, lineHeight: 1.5 }}>
          If you do not have an existing Goldmailer account, one will be created automatically. All notifications will be delivered to your Goldmailer inbox.
        </p>
      </div>
    </div>
  );
}
