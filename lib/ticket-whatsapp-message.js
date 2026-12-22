import {
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
} from "./ticket-constants.js";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const MAX_MESSAGE_LENGTH = 4000;

function cleanLine(value, maxLength = 500) {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

function formatDateTime(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return DATE_TIME_FORMATTER.format(date);
}

/**
 * Merender pesan WhatsApp khusus tiket baru. Teks polos (tanpa sintaks *tebal*
 * WhatsApp); terpisah dari template Telegram karena channel WhatsApp hanya
 * menerima notifikasi tiket baru dan tidak mendukung tombol inline/thread
 * Telegram.
 */
export function buildTicketWhatsAppMessage({
  action = "Tiket Baru",
  ticket,
  actor,
  details = [],
  occurredAt,
  url,
}) {
  const ticketNumber = cleanLine(ticket?.ticketNumber || "-", 100);
  const typeLabel =
    ticket?.typeLabel ||
    TICKET_TYPE_LABELS[ticket?.type] ||
    ticket?.type ||
    "-";
  const statusLabel =
    ticket?.statusLabel ||
    TICKET_STATUS_LABELS[ticket?.status] ||
    ticket?.status ||
    "-";
  const actorName = cleanLine(actor?.name || "Sistem", 120);
  const actorRole = cleanLine(actor?.roleName || "", 80);
  const title = cleanLine(action || "Tiket Baru", 100).toUpperCase();
  const lines = [
    `🎫 ${title}`,
    "PermataOps · Operational Management System",
    "",
    `No. Tiket: ${ticketNumber}`,
    `Jenis: ${cleanLine(typeLabel, 100)}`,
    `Pelanggan: ${cleanLine(ticket?.customerName || "-", 200)}`,
    `Status: ${cleanLine(statusLabel, 60)}`,
    `Dibuat oleh: ${actorName}${actorRole ? ` (${actorRole})` : ""}`,
  ];

  for (const detail of details || []) {
    const line = cleanLine(detail, 500);
    if (line) lines.push(line);
  }

  const timeLabel = formatDateTime(
    occurredAt || ticket?.createdAt || ticket?.updatedAt
  );
  if (timeLabel) lines.push(`Waktu: ${timeLabel}`);

  const ticketUrl = cleanLine(url, 2048);
  if (ticketUrl) {
    lines.push("", "Lihat tiket:", ticketUrl);
  }

  const message = lines.join("\n");
  if (message.length <= MAX_MESSAGE_LENGTH) return message;
  return `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;
}
