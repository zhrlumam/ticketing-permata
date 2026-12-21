const WA_ERRORS = ["whatsapp_disconnected", "send_timeout", "send_error"];
const WA_FALLBACKS = ["telegram_sent", "telegram_failed", "disabled"];
const FALLBACK_GRACE_MS = 6_000;

function isRecord(value) {
  return typeof value === "object" && value !== null;
}

/**
 * Klien wa-notifier (Telegram-only) sesuai docs/API.md.
 * Selalu mengembalikan hasil terstruktur dan tidak melempar exception
 * untuk kegagalan jaringan/HTTP.
 */
export async function notifyTicketViaWhatsApp(input) {
  const baseUrl = (process.env.WA_NOTIFIER_URL || "http://127.0.0.1:3001")
    .trim()
    .replace(/\/+$/, "");
  const token = (process.env.WA_NOTIFIER_API_TOKEN || "").trim();

  if (!token) {
    return { ok: false, error: "config_error", fallback: "unknown" };
  }

  const configured = Number(process.env.WA_NOTIFIER_SEND_TIMEOUT_MS ?? 15_000);
  const sendTimeoutMs = Number.isFinite(configured) ? configured : 15_000;
  const clientTimeoutMs = sendTimeoutMs + FALLBACK_GRACE_MS;

  const body = {
    ticketId: input.ticketId,
    message: input.message,
  };
  if (input.to) body.to = input.to;
  if (
    input.threadId !== undefined &&
    input.threadId !== null &&
    input.threadId !== ""
  ) {
    body.threadId = input.threadId;
  }
  if (input.button) {
    body.button = input.button;
  }

  let response;
  try {
    response = await fetch(`${baseUrl}/send`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(clientTimeoutMs),
    });
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      ok: false,
      error: isAbort ? "send_timeout" : "network_error",
      fallback: "unknown",
    };
  }

  const payload = await response.json().catch(() => null);

  if (response.ok && isRecord(payload) && payload.status === "sent") {
    if (
      typeof payload.messageId === "string" &&
      typeof payload.sentAt === "string"
    ) {
      return {
        ok: true,
        channel: payload.channel === "telegram" ? "telegram" : "whatsapp",
        messageId: payload.messageId,
        sentAt: payload.sentAt,
        duplicate: payload.duplicate === true,
      };
    }
  }

  if (
    isRecord(payload) &&
    payload.status === "failed" &&
    typeof payload.error === "string" &&
    WA_ERRORS.includes(payload.error) &&
    typeof payload.fallback === "string" &&
    WA_FALLBACKS.includes(payload.fallback)
  ) {
    return {
      ok: false,
      error: payload.error,
      fallback: payload.fallback,
      httpStatus: response.status,
    };
  }

  return {
    ok: false,
    error:
      response.status === 429
        ? "rate_limited"
        : response.status === 401
          ? "unauthorized"
          : "invalid_response",
    fallback: "unknown",
    httpStatus: response.status,
  };
}

export const notifyTicketViaTelegram = notifyTicketViaWhatsApp;
