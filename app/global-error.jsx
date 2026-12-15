"use client";

import { useEffect, useRef } from "react";
import { reportClientError } from "@/lib/client-error-report";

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
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          background: "#f6f8fb",
          color: "#0f172a",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            background: "#ffffff",
            border: "1px solid #dbe3ee",
            borderRadius: "14px",
            padding: "28px 24px",
            textAlign: "center",
            boxShadow: "0 8px 30px rgba(15, 23, 42, 0.08)",
          }}
        >
          <p style={{ margin: 0, fontSize: "28px", fontWeight: 700, color: "#b42318" }}>500</p>
          <h1 style={{ margin: "10px 0 0", fontSize: "20px" }}>Terjadi Kesalahan</h1>
          <p style={{ margin: "10px 0 0", fontSize: "13px", lineHeight: 1.6, color: "#64748b" }}>
            Aplikasi mengalami gangguan yang tidak terduga. Detail teknisnya
            sudah dicatat di audit log.
          </p>
          {digest ? (
            <p
              style={{
                margin: "14px 0 0",
                fontSize: "11px",
                color: "#64748b",
                background: "#f1f5f9",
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
              border: "1px solid #1f4e78",
              background: "#1f4e78",
              color: "#ffffff",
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
