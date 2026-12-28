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

function getTechnicianNames(ticket) {
  if (!Array.isArray(ticket?.assignments)) return [];
  const names = ticket.assignments
    .filter((assignment) => assignment?.status !== "DIBATALKAN")
    .map(
      (assignment) =>
        assignment?.technician?.name ||
        assignment?.technicianName ||
        null
    )
    .filter(Boolean);
  return [...new Set(names)];
}

/**
 * Merender pesan teks polos deterministik untuk notifikasi Telegram.
 * Tidak memakai sintaks Markdown/WhatsApp karena wa-notifier mengirim
 * teks apa adanya (tanpa parse_mode).
 */
export function buildTicketTelegramMessage({
  action,
  ticket,
  actor,
  details = [],
  occurredAt,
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
  const lines = [
    `🔔 PermataOps · ${cleanLine(action, 120)}`,
    `Tiket: ${ticketNumber}`,
    `Jenis: ${cleanLine(typeLabel, 100)}`,
    `Pelanggan: ${cleanLine(ticket?.customerName || "-", 200)}`,
    `Status: ${cleanLine(statusLabel, 60)}`,
    `Oleh: ${actorName}${actorRole ? ` (${actorRole})` : ""}`,
  ];

  const technicians = getTechnicianNames(ticket);
  if (technicians.length > 0) {
    lines.push(`Teknisi: ${cleanLine(technicians.join(", "), 300)}`);
  }

  if (ticket?.type === "PEMELIHARAAN") {
    const detail = ticket.pemeliharaan || {};
    const detailLines = [
      ["Jenis Pemeliharaan", detail.jenisPemeliharaan],
      ["Objek", detail.objek],
      ["Nama/ID Objek", detail.namaObjek],
      ["Lokasi", detail.lokasi],
      ["Uraian Pekerjaan", detail.uraianPekerjaan],
      ["Prioritas", detail.prioritas],
    ];
    for (const [label, value] of detailLines) {
      const text = cleanLine(value, 300);
      if (text) lines.push(`${label}: ${text}`);
    }
  }

  for (const detail of details || []) {
    const line = cleanLine(detail, 500);
    if (line) lines.push(line);
  }

  const timeLabel = formatDateTime(
    occurredAt || ticket?.updatedAt || ticket?.createdAt
  );
  if (timeLabel) lines.push(`Waktu: ${timeLabel}`);

  const message = lines.join("\n");
  if (message.length <= MAX_MESSAGE_LENGTH) return message;
  return `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;
}
