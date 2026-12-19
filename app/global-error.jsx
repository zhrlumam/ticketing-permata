"use client";

import { useEffect, useRef } from "react";
import { reportClientError } from "@/lib/client-error-report";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

const ERROR_BASE_STYLES = `
:root{--ge-bg:#f6f8fb;--ge-text:#0f172a;--ge-card:#ffffff;--ge-border:#dbe3ee;--ge-muted:#64748b;--ge-soft:#f1f5f9;--ge-danger:#b42318;--ge-btn:#1f4e78;--ge-btn-text:#ffffff;--ge-shadow:0 8px 30px rgba(15,23,42,.08);color-scheme:light}
.dark{--ge-bg:#0f172a;--ge-text:#f8fafc;--ge-card:#1e293b;--ge-border:rgba(255,255,255,.12);--ge-muted:#94a3b8;--ge-soft:#273449;--ge-danger:#f87171;--ge-btn:#60a5fa;--ge-btn-text:#0b1220;--ge-shadow:0 8px 30px rgba(0,0,0,.35);color-scheme:dark}
html,body{margin:0;min-height:100%}
`;

// global-error harus menyediakan <html> dan <body> sendiri karena
// menggantikan root layout; gaya di sini inline agar tetap terbaca
// meskipun stylesheet global tidak ikut dimuat.
export default function GlobalError({ error, retry }) {
  const reported = useRef(false);

  useEffect(() => {
    if (reported.current) return;
    reported.current = true;
    reportClientError({
      message: error instanceof Error ? error.message : String(error),
      digest: error && typeof error === "object" && "digest" in error ? String(error.digest) : null,
      stack: error instanceof Error ? error.stack : null,
    });
  }, [error]);

  const digest =
    error && typeof error === "object" && "digest" in error ? String(error.digest) : null;

  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: ERROR_BASE_STYLES }} />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          background: "var(--ge-bg)",
          color: "var(--ge-text)",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            background: "var(--ge-card)",
            border: "1px solid var(--ge-border)",
            borderRadius: "14px",
            padding: "28px 24px",
            textAlign: "center",
            boxShadow: "var(--ge-shadow)",
          }}
        >
          <p style={{ margin: 0, fontSize: "28px", fontWeight: 700, color: "var(--ge-danger)" }}>500</p>
          <h1 style={{ margin: "10px 0 0", fontSize: "20px" }}>Terjadi Kesalahan</h1>
          <p style={{ margin: "10px 0 0", fontSize: "13px", lineHeight: 1.6, color: "var(--ge-muted)" }}>
            Aplikasi mengalami gangguan yang tidak terduga. Detail teknisnya
            sudah dicatat di audit log.
          </p>
          {digest ? (
            <p
              style={{
                margin: "14px 0 0",
                fontSize: "11px",
                color: "var(--ge-muted)",
                background: "var(--ge-soft)",
                borderRadius: "8px",
                padding: "8px 12px",
              }}
            >
              Kode error: {digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: "20px",
              width: "100%",
              padding: "10px 16px",
              borderRadius: "10px",
              border: "1px solid var(--ge-btn)",
              background: "var(--ge-btn)",
              color: "var(--ge-btn-text)",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Coba Lagi
          </button>
        </div>
      </body>
    </html>
  );
}
