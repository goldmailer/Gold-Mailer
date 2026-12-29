import { useState } from "react";

export default function GoldmailerAuthorize() {
  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const redirect_uri = params.get("redirect_uri") || "/auth/goldmailer/callback";
  const state = params.get("state") || "";
  const accountType = params.get("account_type") || "";
  const [loading, setLoading] = useState(false);
  const [customEmail, setCustomEmail] = useState("");
  const [showInput, setShowInput] = useState(false);
  const [inlineError, setInlineError] = useState("");

  const handleContinue = async (email: string) => {
    if (!email || !email.includes("@")) {
      setInlineError("Please enter a valid email address.");
      return;
    }
    setInlineError("");
    setLoading(true);
    const appendParams = (code: string) => {
      const delim = redirect_uri.includes("?") ? "&" : "?";
      const qs = new URLSearchParams({ code, state });
      if (accountType === "earner" || accountType === "advertiser") {
        qs.set("account_type", accountType);
      }
      return `${redirect_uri}${delim}${qs.toString()}`;
    };
    try {
      const res = await fetch("/api/auth/goldmailer-create-or-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          accountType: accountType === "earner" || accountType === "advertiser" ? accountType : undefined,
        }),
      });
      const data = await res.json();
      const code = data.code || Math.random().toString(36).substring(7);
      window.location.href = appendParams(code);
    } catch {
      const code = Math.random().toString(36).substring(7);
      window.location.href = appendParams(code);
    }
  };

  if (loading) {
    return (
      <div style={{
        display: "flex",
        height: "100vh",
        width: "100vw",
        justifyContent: "center",
        alignItems: "center",
        background: "#0c0d12",
        color: "#fff",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
      }}>
        <div style={{ textAlign: "center" }}>
          <div style={{
            width: 48,
            height: 48,
            border: "4px solid rgba(245, 158, 11, 0.2)",
            borderTopColor: "#f59e0b",
            borderRadius: "50%",
            animation: "spin 0.8s linear infinite",
            margin: "0 auto 16px"
          }} />
          <style dangerouslySetInnerHTML={{ __html: "@keyframes spin { to { transform: rotate(360deg); } }" }} />
          <div style={{ fontSize: 18, fontWeight: 700, color: "#fff" }}>Loading like Google...</div>
          <div style={{ fontSize: 13, color: "#9ca3af", marginTop: 6 }}>Authorizing Goldmailer.xyz OAuth session</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      background: "#0b0c10",
      color: "#f3f4f6",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      padding: 16
    }}>
      <div style={{
        width: 440,
        maxWidth: "100%",
        border: "1px solid #1f2438",
        borderRadius: 20,
        padding: "36px 32px",
        background: "#131622",
        boxShadow: "0 25px 60px rgba(0,0,0,0.6)"
      }}>
        {/* Brand header */}
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{
            width: 52,
            height: 52,
            background: "linear-gradient(135deg, #f59e0b, #d97706)",
            color: "#000",
            borderRadius: 16,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 26,
            fontWeight: 900,
            marginBottom: 14,
            boxShadow: "0 4px 15px rgba(245, 158, 11, 0.35)"
          }}>
            ✉️
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#ffffff", letterSpacing: "-0.02em" }}>
            Choose an account
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: "#9ca3af" }}>
            to continue to <span style={{ color: "#f59e0b", fontWeight: 700 }}>PayGigs</span>
          </p>
        </div>

        {/* Account List */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {/* Account 1 */}
          <button
            type="button"
            onClick={() => handleContinue("user@gmail.com")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "14px 16px",
              background: "#1c2032",
              border: "1px solid #282e44",
              borderRadius: 14,
              color: "#fff",
              cursor: "pointer",
              textAlign: "left",
              transition: "all 0.15s ease",
              width: "100%"
            }}
          >
            <div style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "#2563eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 18,
              fontWeight: 700,
              flexShrink: 0
            }}>
              U
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#fff" }}>User Account</div>
              <div style={{ fontSize: 12, color: "#9ca3af", overflow: "hidden", textOverflow: "ellipsis" }}>
                user@gmail.com
              </div>
            </div>
            <span style={{ fontSize: 11, color: "#10b981", fontWeight: 700, background: "rgba(16, 185, 129, 0.12)", padding: "2px 8px", borderRadius: 999 }}>
              Verified
            </span>
          </button>

          {/* Account 2 */}
          <button
            type="button"
            onClick={() => handleContinue("demo@gmail.com")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "14px 16px",
              background: "#1c2032",
              border: "1px solid #282e44",
              borderRadius: 14,
              color: "#fff",
              cursor: "pointer",
              textAlign: "left",
              transition: "all 0.15s ease",
              width: "100%"
            }}
          >
            <div style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "#d97706",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 18,
              fontWeight: 700,
              flexShrink: 0
            }}>
              D
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#fff" }}>Demo Earner</div>
              <div style={{ fontSize: 12, color: "#9ca3af", overflow: "hidden", textOverflow: "ellipsis" }}>
                demo@gmail.com
              </div>
            </div>
            <span style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700, background: "rgba(245, 158, 11, 0.12)", padding: "2px 8px", borderRadius: 999 }}>
              Goldmailer
            </span>
          </button>

          {/* Use another account option */}
          {!showInput ? (
            <button
              type="button"
              onClick={() => setShowInput(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "14px 16px",
                background: "transparent",
                border: "1px dashed #374151",
                borderRadius: 14,
                color: "#9ca3af",
                cursor: "pointer",
                textAlign: "left",
                transition: "all 0.15s ease",
                width: "100%"
              }}
            >
              <div style={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                background: "#1e2433",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 18,
                flexShrink: 0
              }}>
                ➕
              </div>
              <div style={{ fontWeight: 500, fontSize: 14, color: "#e5e7eb" }}>
                Use another account / Gmail
              </div>
            </button>
          ) : (
            <div style={{
              padding: 16,
              background: "#1c2032",
              border: "1px solid #3b82f6",
              borderRadius: 14,
              display: "flex",
              flexDirection: "column",
              gap: 10
            }}>
              <label style={{ fontSize: 12, color: "#9ca3af", fontWeight: 600 }}>Enter Email / Gmail:</label>
              <input
                type="email"
                placeholder="name@gmail.com"
                value={customEmail}
                onChange={(e) => setCustomEmail(e.target.value)}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleContinue(customEmail);
                }}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid #374151",
                  background: "#111420",
                  color: "#fff",
                  fontSize: 14,
                  outline: "none"
                }}
              />
              {inlineError && (
                <div style={{ fontSize: 12, color: "#f87171" }}>{inlineError}</div>
              )}
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setShowInput(false)}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 8,
                    border: "1px solid #374151",
                    background: "transparent",
                    color: "#9ca3af",
                    cursor: "pointer",
                    fontSize: 13
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleContinue(customEmail)}
                  style={{
                    flex: 2,
                    padding: 10,
                    borderRadius: 8,
                    border: "none",
                    background: "#f59e0b",
                    color: "#000",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: 13
                  }}
                >
                  Continue
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer info */}
        <p style={{
          textAlign: "center",
          fontSize: 11,
          color: "#6b7280",
          marginTop: 26,
          lineHeight: 1.5,
          marginBlockEnd: 0
        }}>
          To continue, Goldmailer will share your name and email address with PayGigs. If no Goldmailer account exists for your email, one will be created automatically.
        </p>
      </div>
    </div>
  );
}
