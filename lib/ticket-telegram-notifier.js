import { prisma } from "@/lib/prisma";
import { notifyTicketViaWhatsApp } from "@/lib/wa-notifier";
import { buildTicketTelegramMessage } from "@/lib/ticket-telegram-message";

function shouldSkipNotification() {
  return (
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

export function getTicketTelegramButton(action, ticket) {
  if (action !== "Tiket Baru" || !ticket?.id) return undefined;
  const baseUrl = getAppBaseUrl();
  if (!baseUrl) return undefined;
  return {
    text: "Lihat Tiket",
    url: `${baseUrl}/dashboard/tickets/${encodeURIComponent(ticket.id)}`,
  };
}

/**
 * Mengirim broadcast aksi tiket ke Telegram melalui wa-notifier.
 * Kegagalan notifikasi tidak pernah menggagalkan aksi tiket utama.
 */
export async function notifyTicketAction({
  action,
  ticket,
  actor,
  details = [],
  occurredAt,
}) {
  if (shouldSkipNotification()) {
    return { ok: false, skipped: true, error: "disabled" };
  }

  if (!ticket) {
    return { ok: false, skipped: true, error: "ticket_not_found" };
  }

  try {
    const message = buildTicketTelegramMessage({
      action,
      ticket,
      actor,
      details,
      occurredAt,
    });
    const threadId = getTicketTopicThreadId(action);
    const button = getTicketTelegramButton(action, ticket);
    const result = await notifyTicketViaWhatsApp({
      ticketId: ticket.id || ticket.ticketNumber || "unknown",
      message,
      ...(threadId ? { threadId } : {}),
      ...(button ? { button } : {}),
    });

    if (!result.ok) {
      console.error(
        `[notifier] Gagal mengirim notifikasi tiket ${ticket.ticketNumber || ticket.id} (${action}): ${result.error}${result.httpStatus ? ` HTTP ${result.httpStatus}` : ""}`
      );
    }

    return result;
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
}) {
  if (shouldSkipNotification()) {
    return { ok: false, skipped: true, error: "disabled" };
  }

  try {
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ticketNumber: true,
        type: true,
        customerName: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!ticket) {
      return { ok: false, skipped: true, error: "ticket_not_found" };
    }
    return notifyTicketAction({
      action,
      ticket,
      actor,
      details,
      occurredAt: occurredAt || ticket.updatedAt,
    });
  } catch (error) {
    console.error(
      `[notifier] Gagal memuat tiket untuk notifikasi: ${error?.message || error}`
    );
    return { ok: false, error: "network_error", fallback: "unknown" };
  }
}
