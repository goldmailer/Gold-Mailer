"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";

function AuthorizeContent() {
  const params = useSearchParams();
  const redirect_uri = params.get("redirect_uri") || "/auth/goldmailer/callback";
  const state = params.get("state") || "";
  const [loading, setLoading] = useState(false);
  const [customEmail, setCustomEmail] = useState("");
  const [showInput, setShowInput] = useState(false);

  const handleContinue = async (email: string) => {
    if (!email) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/goldmailer-create-or-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      const code = data.code || Math.random().toString(36).substring(7);
      const delim = redirect_uri.includes("?") ? "&" : "?";
      window.location.href = `${redirect_uri}${delim}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
    } catch {
      const code = Math.random().toString(36).substring(7);
      const delim = redirect_uri.includes("?") ? "&" : "?";
      window.location.href = `${redirect_uri}${delim}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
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
    <div style={{ minHeight: "100vh", display: "flex", justifyContent: "center", alignItems: "center", background: "#0c0d12", color: "#fff", fontFamily: "sans-serif", padding: 16 }}>
      <div style={{ width: 420, maxWidth: "100%", border: "1px solid #2a2d3d", borderRadius: 20, padding: 32, background: "#131622", boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
        <h1 style={{ textAlign: "center", fontWeight: "bold", fontSize: 24, margin: 0, color: "#f59e0b" }}>
          Continue with Goldmailer.xyz
        </h1>
        <p style={{ textAlign: "center", fontSize: 13, color: "#888", marginTop: 8 }}>
          Choose an account to continue to TaskNest
        </p>

        <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 12 }}>
          <button
            onClick={() => handleContinue("user@gmail.com")}
            style={{ border: "1px solid #333", borderRadius: 999, padding: 14, background: "#1c2030", color: "#fff", fontWeight: 600, cursor: "pointer", width: "100%" }}
          >
            Continue as user@gmail.com
          </button>
          <button
            onClick={() => handleContinue("demo@gmail.com")}
            style={{ border: "1px solid #333", borderRadius: 999, padding: 14, background: "#1c2030", color: "#fff", fontWeight: 600, cursor: "pointer", width: "100%" }}
          >
            Continue as demo@gmail.com
          </button>
          {!showInput ? (
            <button
              onClick={() => setShowInput(true)}
              style={{ border: "1px dashed #444", borderRadius: 999, padding: 14, fontSize: 14, background: "transparent", color: "#aaa", cursor: "pointer", width: "100%" }}
            >
              Use another account
            </button>
          ) : (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <input
                type="email"
                placeholder="email@example.com"
                value={customEmail}
                onChange={(e) => setCustomEmail(e.target.value)}
                style={{ flex: 1, padding: 10, borderRadius: 8, border: "1px solid #444", background: "#111", color: "#fff" }}
              />
              <button
                onClick={() => handleContinue(customEmail)}
                style={{ padding: "10px 16px", borderRadius: 8, background: "#f59e0b", color: "#000", fontWeight: "bold", border: "none", cursor: "pointer" }}
              >
                Go
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Authorize() {
  return (
    <Suspense fallback={<div style={{ display: "flex", height: "100vh", justifyContent: "center", alignItems: "center", background: "#0c0d12", color: "#fff" }}>Loading...</div>}>
      <AuthorizeContent />
    </Suspense>
  );
}
