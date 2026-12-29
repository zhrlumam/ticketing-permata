import {
  getNotifierChannel,
  notifyTicketViaWhatsApp,
} from "@/lib/wa-notifier";
import { buildTicketTelegramMessage } from "@/lib/ticket-telegram-message";
import { buildTicketWhatsAppMessage } from "@/lib/ticket-whatsapp-message";
import { getTicketNotificationSnapshot } from "@/lib/ticket-notification-snapshot";

export const WHATSAPP_ALLOWED_ACTIONS = new Set([
  "Tiket Baru",
  "Tiket Diverifikasi",
  "Verifikasi Tiket Ditolak",
  "Pengajuan Verifikasi Tiket",
]);

function shouldSkipNotification() {
  return (
    process.env.OPS_NOTIFIER_DISABLED === "true" ||
    process.env.WA_NOTIFIER_DISABLED === "true" ||
    Boolean(process.env.NODE_TEST_CONTEXT)
  );
}

const TOPIC_ENV_BY_ACTION = {
  "Tiket Baru": "TELEGRAM_TOPIC_TIKET_BARU",
  "Tiket Diambil": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
  "Serah Terima Tiket": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
  "Tiket Selesai": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
  "Tiket Dihapus": "TELEGRAM_TOPIC_AUDIT_HAPUS",
  "Tiket Dibatalkan": "TELEGRAM_TOPIC_AUDIT_HAPUS",
  "Tiket Dipending": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
  "Tiket Dilanjutkan": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
  "Aktivitas Pengerjaan": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
  "Tiket Diverifikasi": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
  "Verifikasi Tiket Ditolak": "TELEGRAM_TOPIC_AKTIVITAS_TEKNISI",
};

/** ID topic Telegram opsional sesuai jenis aksi; kosong = chat utama. */
export function getTicketTopicThreadId(action) {
  const envName = TOPIC_ENV_BY_ACTION[action];
  if (!envName) return undefined;
  const value = String(process.env[envName] || "").trim();
  return value || undefined;
}

export function getAppBaseUrl() {
  return (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    process.env.AUTH_URL ||
    "http://localhost:3000"
  )
    .trim()
    .replace(/\/+$/, "");
}

export function getTicketUrl(ticket) {
  if (!ticket?.id) return undefined;
  const baseUrl = getAppBaseUrl();
  if (!baseUrl) return undefined;
  return `${baseUrl}/dashboard/tickets/${encodeURIComponent(ticket.id)}`;
}

export function getTicketTelegramButton(action, ticket) {
  if (action === "Tiket Dihapus") return undefined;
  const url = getTicketUrl(ticket);
  if (!url) return undefined;
  return {
    text: "Lihat Tiket",
    url,
  };
}

export function isActionEnabledForChannel(channel, action) {
  if (channel === "whatsapp") {
    return WHATSAPP_ALLOWED_ACTIONS.has(action);
  }
  return channel === "telegram";
}

function getTicketNotificationId(ticket) {
  return ticket.id || ticket.ticketNumber || "unknown";
}

function buildTelegramNotificationPayload({
  action,
  ticket,
  actor,
  details,
  occurredAt,
  activities,
}) {
  const payload = {
    ticketId: getTicketNotificationId(ticket),
    message: buildTicketTelegramMessage({
      action,
      ticket,
      actor,
      details,
      occurredAt,
      activities,
    }),
    channel: "telegram",
  };
  const threadId = getTicketTopicThreadId(action);
  const button = getTicketTelegramButton(action, ticket);
  if (threadId) payload.threadId = threadId;
  if (button) payload.button = button;
  return payload;
}

function buildWhatsAppNotificationPayload({
  action,
  ticket,
  actor,
  details,
  occurredAt,
}) {
  return {
    ticketId: getTicketNotificationId(ticket),
    message: buildTicketWhatsAppMessage({
      action,
      ticket,
      actor,
      details,
      occurredAt,
      url: getTicketUrl(ticket),
    }),
    channel: "whatsapp",
  };
}

function logNotificationResult(ticket, action, label, result) {
  if (!result?.ok) {
    console.error(
      `[notifier] Gagal mengirim notifikasi tiket ${ticket.ticketNumber || ticket.id} (${action}) via ${label}: ${result?.error}${result?.fallback ? ` fallback=${result.fallback}` : ""}${result?.httpStatus ? ` HTTP ${result.httpStatus}` : ""}`
    );
    return;
  }
  if (result.telegram === "failed") {
    console.error(
      `[notifier] Mirror Telegram gagal untuk tiket ${ticket.ticketNumber || ticket.id} (${action}); pengiriman WhatsApp tetap sukses.`
    );
  }
}

async function sendNotificationSafely(payload, ticket, action, label) {
  try {
    const result = await notifyTicketViaWhatsApp(payload);
    logNotificationResult(ticket, action, label, result);
    return result;
  } catch (error) {
    console.error(
      `[notifier] Error tidak terduga saat mengirim notifikasi tiket ${ticket.ticketNumber || ticket.id} (${action}) via ${label}: ${error?.message || error}`
    );
    return { ok: false, error: "network_error", fallback: "unknown" };
  }
}

/**
 * Mengirim broadcast aksi tiket melalui ops-notifier (wa-notifier) dengan
 * routing channel eksplisit:
 * - Mode Telegram-only (status telegram_only): 5 event inti dikirim dengan
 *   channel="telegram", template Telegram, threadId dan button rules.
 * - Mode WhatsApp (status connected/connecting/needs_qr/logged_out):
 *   * Tiket Baru: dua request terpisah — channel="telegram" (template Telegram)
 *     dan channel="whatsapp" (template WhatsApp, tanpa threadId/button).
 *   * Tiket Diambil / Serah Terima Tiket / Tiket Selesai / Tiket Dihapus:
 *     HANYA channel="telegram" (tidak ada request WhatsApp).
 * Kegagalan salah satu channel hanya dicatat ke console dan tidak pernah
 * menggagalkan aksi tiket utama.
 */
export async function notifyTicketAction({
  action,
  ticket,
  actor,
  details = [],
  occurredAt,
  activities,
  whatsappEnabled = true,
}) {
  if (shouldSkipNotification()) {
    return { ok: false, skipped: true, error: "disabled" };
  }

  if (!ticket) {
    return { ok: false, skipped: true, error: "ticket_not_found" };
  }

  try {
    const modeResult = await getNotifierChannel();
    if (!modeResult.ok) {
      console.error(
        `[notifier] Gagal menentukan mode notifier untuk tiket ${ticket.ticketNumber || ticket.id} (${action}): ${modeResult.error}${modeResult.httpStatus ? ` HTTP ${modeResult.httpStatus}` : ""}`
      );
      return {
        ok: false,
        error: modeResult.error || "config_error",
        fallback: "unknown",
        ...(modeResult.httpStatus ? { httpStatus: modeResult.httpStatus } : {}),
      };
    }

    const mode = modeResult.channel;

    if (mode === "telegram") {
      const payload = buildTelegramNotificationPayload({
        action,
        ticket,
        actor,
        details,
        occurredAt,
        activities,
      });
      return await sendNotificationSafely(
        payload,
        ticket,
        action,
        "telegram-only"
      );
    }

    // Mode WhatsApp: event non-Tiket Baru hanya dikirim ke Telegram.
    if (action !== "Tiket Baru") {
      const payload = buildTelegramNotificationPayload({
        action,
        ticket,
        actor,
        details,
        occurredAt,
        activities,
      });
      return await sendNotificationSafely(
        payload,
        ticket,
        action,
        "telegram-only"
      );
    }

    // Tiket Baru dengan opsi Gunakan Broadcast nonaktif: Telegram tetap
    // dikirim, WhatsApp tidak dibroadcast.
    if (whatsappEnabled === false) {
      const payload = buildTelegramNotificationPayload({
        action,
        ticket,
        actor,
        details,
        occurredAt,
        activities,
      });
      const telegramResult = await sendNotificationSafely(
        payload,
        ticket,
        action,
        "telegram-only"
      );
      return {
        ok: telegramResult.ok === true,
        mode: "whatsapp",
        telegram: telegramResult,
        whatsapp: { ok: false, skipped: true, error: "broadcast_disabled" },
      };
    }

    // Tiket Baru di mode WhatsApp: kirim ke Telegram dan WhatsApp sebagai dua
    // request terpisah dengan template masing-masing. Kegagalan satu channel
    // tidak menggagalkan channel lain maupun aksi tiket utama.
    const telegramPayload = buildTelegramNotificationPayload({
      action,
      ticket,
      actor,
      details,
      occurredAt,
      activities,
    });
    const whatsappPayload = buildWhatsAppNotificationPayload({
      action,
      ticket,
      actor,
      details,
      occurredAt,
    });

    const telegramResult = await sendNotificationSafely(
      telegramPayload,
      ticket,
      action,
      "telegram-only"
    );
    const whatsappResult = await sendNotificationSafely(
      whatsappPayload,
      ticket,
      action,
      "whatsapp-only"
    );

    return {
      ok: telegramResult.ok === true && whatsappResult.ok === true,
      mode: "whatsapp",
      telegram: telegramResult,
      whatsapp: whatsappResult,
    };
  } catch (error) {
    console.error(
      `[notifier] Error tidak terduga saat mengirim notifikasi tiket: ${error?.message || error}`
    );
    return { ok: false, error: "network_error", fallback: "unknown" };
  }
}

export async function notifyTicketActionById({
  action,
  ticketId,
  actor,
  details = [],
  occurredAt,
  activities,
  whatsappEnabled = true,
}) {
  if (shouldSkipNotification()) {
    return { ok: false, skipped: true, error: "disabled" };
  }

  try {
    const ticket = await getTicketNotificationSnapshot(ticketId);
    if (!ticket) {
      return { ok: false, skipped: true, error: "ticket_not_found" };
    }
    return notifyTicketAction({
      action,
      ticket,
      actor,
      details,
      occurredAt: occurredAt || ticket.updatedAt,
      activities,
      whatsappEnabled,
    });
  } catch (error) {
    console.error(
      `[notifier] Gagal memuat tiket untuk notifikasi: ${error?.message || error}`
    );
    return { ok: false, error: "network_error", fallback: "unknown" };
  }
}
