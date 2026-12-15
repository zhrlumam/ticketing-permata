"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/client-error-report";

// Menangkap error JavaScript di browser pengguna (yang sama sekali
// tidak terlihat dari server) dan mengirimnya untuk dicatat di
// audit log sebagai CLIENT_ERROR. Error yang sama yang berulang
// dalam 10 detik hanya dikirim sekali.
export function ClientErrorReporter() {
  useEffect(() => {
    let lastSignature = "";
    let lastSentAt = 0;

    function report(signature, payload) {
      const now = Date.now();
      if (signature === lastSignature && now - lastSentAt < 10_000) return;
      lastSignature = signature;
      lastSentAt = now;
      reportClientError(payload);
    }

    function onError(event) {
      const message = event.message || event.error?.message || "Error tidak diketahui";
      report(`${message}|${event.filename || ""}|${event.lineno || ""}`, {
        message,
        source: event.filename || null,
        line: event.lineno,
        column: event.colno,
        stack: event.error?.stack || null,
      });
    }

    function onUnhandledRejection(event) {
      const reason = event.reason;
      const message =
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "Promise ditolak tanpa pesan";
      report(`${message}|unhandledrejection`, {
        message,
        stack: reason instanceof Error ? reason.stack : null,
      });
    }

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  return null;
}
