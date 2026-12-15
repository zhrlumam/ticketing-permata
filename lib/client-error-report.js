// Helper aman untuk browser: membersihkan payload error dari
// pengguna lalu mengirimnya ke /api/client-errors untuk dicatat
// sebagai audit log CLIENT_ERROR. File ini tidak mengimpor
// modul server apa pun agar aman dipakai di client component.

function cleanString(value, maxLength) {
  if (typeof value !== "string") return null;
  const text = value.trim().slice(0, maxLength);
  return text || null;
}

function cleanNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.trunc(number) : null;
}

export function sanitizeClientErrorPayload(input = {}) {
  const message = cleanString(input.message, 500);
  if (!message) return null;

  const rawPath = cleanString(input.path, 254);
  return {
    message,
    path: rawPath && rawPath.startsWith("/") ? rawPath : null,
    source: cleanString(input.source, 254),
    line: cleanNumber(input.line),
    column: cleanNumber(input.column),
    digest: cleanString(input.digest, 100),
    stack: cleanString(input.stack, 2000),
  };
}

export function sendClientErrorReport(payload) {
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/client-errors", blob)) return true;
    }
    fetch("/api/client-errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function reportClientError({ message, source, line, column, digest, stack }) {
  const payload = sanitizeClientErrorPayload({
    message,
    source,
    line,
    column,
    digest,
    stack,
    path: typeof window !== "undefined" ? window.location.pathname : null,
  });
  if (!payload) return false;
  return sendClientErrorReport(payload);
}
