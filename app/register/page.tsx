"use client";

export default function SignupPage() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0c0d12" }}>
      <a
        href="https://goldmailer.xyz/oauth/authorize?client_id=gld_8de4f4df561e7bb245f1af02&redirect_uri=https%3A%2F%2Ftasknest.name.ng%2Fauth%2Fgoldmailer%2Fcallback&response_type=code&scope=openid%20email%20profile"
        style={{
          background: "#FF6A00",
          color: "white",
          padding: "10px 18px",
          borderRadius: "12px",
          textDecoration: "none",
          fontWeight: "bold",
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
        }}
      >
        Continue with GoldMailer
      </a>
    </div>
  );
}
