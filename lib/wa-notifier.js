const WA_ERRORS = [
  "whatsapp_disconnected",
  "send_timeout",
  "send_error",
  "telegram_disabled",
];
const WA_FALLBACKS = ["telegram_sent", "telegram_failed", "disabled"];
const WHATSAPP_STATUSES = new Set([
  "connected",
  "connecting",
  "needs_qr",
  "logged_out",
  "whatsapp_disconnected",
]);
const FALLBACK_GRACE_MS = 6_000;
const STATUS_TIMEOUT_MS = 5_000;

function isRecord(value) {
  return typeof value === "object" && value !== null;
}

function isTelegramMirrorStatus(value) {
  return value === "sent" || value === "duplicate" || value === "failed";
}

function getEnvValue(primaryName, legacyName, fallback = "") {
  const primary = process.env[primaryName];
  if (primary !== undefined && primary !== "") return primary;
  const legacy = process.env[legacyName];
  if (legacy !== undefined && legacy !== "") return legacy;
  return fallback;
}

function getNotifierConfig() {
  const baseUrl = getEnvValue(
    "OPS_NOTIFIER_URL",
    "WA_NOTIFIER_URL",
    "http://127.0.0.1:3001"
  )
    .trim()
    .replace(/\/+$/, "");
  const token = getEnvValue(
    "OPS_NOTIFIER_API_TOKEN",
    "WA_NOTIFIER_API_TOKEN",
    ""
  ).trim();
  const configured = Number(
    getEnvValue(
      "OPS_NOTIFIER_SEND_TIMEOUT_MS",
      "WA_NOTIFIER_SEND_TIMEOUT_MS",
      "15000"
    )
  );
  const sendTimeoutMs = Number.isFinite(configured) ? configured : 15_000;
  return {
    baseUrl,
    token,
    sendTimeoutMs,
    clientTimeoutMs: sendTimeoutMs + FALLBACK_GRACE_MS,
  };
}

function parseTargetResults(value) {
  if (!Array.isArray(value)) return undefined;
  const results = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.to !== "string") return undefined;
    if (
      item.status === "sent" &&
      typeof item.messageId === "string" &&
      typeof item.sentAt === "string"
    ) {
      results.push({
        to: item.to,
        status: "sent",
        channel: "whatsapp",
        messageId: item.messageId,
        sentAt: item.sentAt,
        ...(item.duplicate === true ? { duplicate: true } : {}),
      });
      continue;
    }
    if (
      item.status === "failed" &&
      typeof item.error === "string" &&
      WA_ERRORS.includes(item.error) &&
      typeof item.fallback === "string" &&
      WA_FALLBACKS.includes(item.fallback)
    ) {
      results.push({
        to: item.to,
        status: "failed",
        error: item.error,
        fallback: item.fallback,
      });
      continue;
    }
    return undefined;
  }
  return results;
}

/**
 * Mengambil status layanan ops-notifier untuk mengetahui mode aktif:
 * - status "telegram_only" => mode Telegram
 * - status koneksi WhatsApp => mode WhatsApp
 */
export async function getNotifierStatus({ timeoutMs = STATUS_TIMEOUT_MS } = {}) {
  const { baseUrl, token } = getNotifierConfig();
  if (!token) {
    return { ok: false, error: "config_error", fallback: "unknown" };
  }

  let response;
  try {
    response = await fetch(`${baseUrl}/status`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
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
  if (!response.ok || !isRecord(payload) || typeof payload.status !== "string") {
    return {
      ok: false,
      error:
        response.status === 429
          ? "rate_limited"
          : response.status === 401
            ? "unauthorized"
            : "invalid_response",
      httpStatus: response.status,
      fallback: "unknown",
    };
  }

  return {
    ok: true,
    status: payload.status,
    lastSentAt:
      typeof payload.lastSentAt === "string" ? payload.lastSentAt : null,
  };
}

export function getNotifierChannelFromStatus(status) {
  if (status === "telegram_only") return "telegram";
  if (WHATSAPP_STATUSES.has(status)) return "whatsapp";
  return null;
}

export async function getNotifierChannel() {
  const statusResult = await getNotifierStatus();
  if (!statusResult.ok) return statusResult;

  const channel = getNotifierChannelFromStatus(statusResult.status);
  if (!channel) {
    return {
      ok: false,
      error: "invalid_response",
      fallback: "unknown",
      status: statusResult.status,
    };
  }

  return { ok: true, channel, status: statusResult.status };
}

/**
 * Klien ops-notifier (wa-notifier) sesuai docs/API.md versi 1.4.
 * Mendukung mode Telegram-only dan WhatsApp (single/multi-target `to`),
 * routing channel eksplisit (`channel: "whatsapp" | "telegram" | "both"`),
 * thread/button Telegram, `207 partial`, error `telegram_disabled`, dan tidak
 * melempar exception untuk kegagalan jaringan/HTTP.
 */
export async function notifyTicketViaWhatsApp(input) {
  const { baseUrl, token, clientTimeoutMs } = getNotifierConfig();

  if (!token) {
    return { ok: false, error: "config_error", fallback: "unknown" };
  }

  const body = {
    ticketId: input.ticketId,
    message: input.message,
  };
  if (
    input.channel !== undefined &&
    input.channel !== null &&
    input.channel !== ""
  ) {
    body.channel = input.channel;
  }
  if (input.to) body.to = input.to;
  if (
    input.threadId !== undefined &&
    input.threadId !== null &&
    input.threadId !== ""
  ) {
    body.threadId = input.threadId;
  }
  if (input.button !== undefined && input.button !== null) {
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
    if (Array.isArray(payload.results)) {
      const results = parseTargetResults(payload.results);
      if (
        results &&
        results.length > 0 &&
        results.every((result) => result.status === "sent")
      ) {
        const last = results[results.length - 1];
        return {
          ok: true,
          channel: "whatsapp",
          messageId: last.messageId,
          sentAt: last.sentAt,
          duplicate: results.every((result) => result.duplicate === true),
          ...(isTelegramMirrorStatus(payload.telegram)
            ? { telegram: payload.telegram }
            : {}),
          results,
        };
      }
    }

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
        ...(isTelegramMirrorStatus(payload.telegram)
          ? { telegram: payload.telegram }
          : {}),
      };
    }
  }

  if (
    response.status === 207 &&
    isRecord(payload) &&
    payload.status === "partial" &&
    typeof payload.fallback === "string" &&
    WA_FALLBACKS.includes(payload.fallback)
  ) {
    const results = parseTargetResults(payload.results);
    return {
      ok: false,
      error: "partial_failure",
      fallback: payload.fallback,
      httpStatus: response.status,
      ...(results !== undefined ? { results } : {}),
    };
  }

  if (
    isRecord(payload) &&
    payload.status === "failed" &&
    typeof payload.error === "string" &&
    WA_ERRORS.includes(payload.error) &&
    typeof payload.fallback === "string" &&
    WA_FALLBACKS.includes(payload.fallback)
  ) {
    const results = parseTargetResults(payload.results);
    return {
      ok: false,
      error: payload.error,
      fallback: payload.fallback,
      httpStatus: response.status,
      ...(results !== undefined ? { results } : {}),
    };
  }

  if (isRecord(payload) && payload.error === "invalid_request") {
    const issues = Array.isArray(payload.issues)
      ? payload.issues
          .filter(isRecord)
          .map((issue) => ({
            path: typeof issue.path === "string" ? issue.path : "",
            message: typeof issue.message === "string" ? issue.message : "",
          }))
      : undefined;
    return {
      ok: false,
      error: "invalid_request",
      fallback: "unknown",
      httpStatus: response.status,
      ...(issues !== undefined ? { issues } : {}),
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
