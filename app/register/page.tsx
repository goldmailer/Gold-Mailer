"use client";

export default function SignupPage() {
  function handleGoldmailerAuth() {
    const redirectUri = `${window.location.origin}/auth/goldmailer/callback`;
    const state = Math.random().toString(36).substring(7);
    localStorage.setItem("oauth_state", state);
    window.location.href = `https://goldmailer.xyz/oauth/authorize?client_id=tasknest&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=email profile&state=${state}&prompt=create`;
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0c0d12" }}>
      <button
        onClick={handleGoldmailerAuth}
        style={{ width: "100%", maxWidth: 360, padding: 14, borderRadius: 12, background: "#2a241f", color: "white", fontWeight: "bold", border: "1px solid #f59e0b", cursor: "pointer" }}
      >
        Continue with Goldmailer.xyz
      </button>
    </div>
  );
}
