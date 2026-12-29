import {
  cleanLine,
  formatClockTime,
  formatDateTime,
  getCreatorName,
  getTechnicianNames,
  getTechnicianNamesIncludingCancelled,
  getTicketNote,
  getTicketStatusLabel,
  getTicketTypeDetailLines,
  getTicketTypeLabel,
  getTicketTypeTemplate,
} from "./ticket-message-fields.js";

const MAX_MESSAGE_LENGTH = 4000;

function finalizeMessage(lines) {
  const message = lines.join("\n");
  if (message.length <= MAX_MESSAGE_LENGTH) return message;
  return `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;
}

function buildActivityMessage({ ticket, activities = [] }) {
  const ticketNumber = cleanLine(ticket?.ticketNumber || "-", 100);
  const typeLabel = getTicketTypeLabel(ticket);
  const statusLabel = getTicketStatusLabel(ticket);
  const customerName = cleanLine(ticket?.customerName || "-", 200);
  const technicians = getTechnicianNamesIncludingCancelled(ticket);
  const technicianLabel =
    technicians.length > 0 ? cleanLine(technicians.join(", "), 300) : "-";

  const headerLines = [
    "INFO TIKET",
    `Tiket: ${ticketNumber}`,
    `Jenis: ${typeLabel}`,
    `Pelanggan: ${customerName}`,
    `Status: ${statusLabel}`,
    `Teknisi: ${technicianLabel}`,
    "",
    "AKTIVITAS",
  ];

  const activityLines = (Array.isArray(activities) ? activities : [])
    .map((activity) => {
      const description = cleanLine(activity?.description || "", 500);
      if (!description) return null;
      const clock = formatClockTime(activity?.createdAt);
      return `${clock || "--:--"} - ${description}`;
    })
    .filter(Boolean);

  if (activityLines.length === 0) {
    return finalizeMessage([...headerLines, "-"]);
  }

  const fullMessage = [...headerLines, ...activityLines].join("\n");
  if (fullMessage.length <= MAX_MESSAGE_LENGTH) return fullMessage;

  // Pesan terlalu panjang: pertahankan aktivitas terbaru agar tetap terbaca.
  const kept = [];
  let used = headerLines.join("\n").length;
  for (let index = activityLines.length - 1; index >= 0; index -= 1) {
    const line = activityLines[index];
    const markerReserve = 64;
    if (used + 1 + line.length + markerReserve > MAX_MESSAGE_LENGTH) break;
    kept.unshift(line);
    used += 1 + line.length;
  }
  const omittedCount = activityLines.length - kept.length;
  const lines = [...headerLines];
  if (omittedCount > 0) {
    lines.push(
      `… ${omittedCount} aktivitas sebelumnya tidak ditampilkan`
    );
  }
  lines.push(...kept);
  return finalizeMessage(lines);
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
  activities,
}) {
  if (
    action === "Aktivitas Pengerjaan" ||
    Array.isArray(activities)
  ) {
    return buildActivityMessage({
      ticket,
      activities: activities ?? ticket?.workActivities ?? [],
    });
  }

  const ticketNumber = cleanLine(ticket?.ticketNumber || "-", 100);
  const typeLabel = getTicketTypeLabel(ticket);
  const statusLabel = getTicketStatusLabel(ticket);
  const actorName = cleanLine(actor?.name || "Sistem", 120);
  const actorRole = cleanLine(actor?.roleName || "", 80);
  const actorLabel = `${actorName}${actorRole ? ` (${actorRole})` : ""}`;
  const ticketNote = getTicketNote(ticket);
  const isCancelled = action === "Tiket Dibatalkan";
  const isDeleted = action === "Tiket Dihapus";

  const lines = [
    `🔔 PermataOps · ${cleanLine(action, 120)}`,
    `Tiket: ${ticketNumber}`,
    `Jenis: ${typeLabel}`,
    `Pelanggan: ${cleanLine(ticket?.customerName || "-", 200)}`,
    `Status: ${statusLabel}`,
  ];

  for (const [label, value] of getTicketTypeDetailLines(ticket)) {
    lines.push(`${label}: ${value}`);
  }

  if (ticketNote) {
    lines.push(`Keterangan: ${ticketNote}`);
  }

  const technicians = isCancelled || isDeleted
    ? getTechnicianNamesIncludingCancelled(ticket)
    : getTechnicianNames(ticket);
  if (technicians.length > 0) {
    lines.push(`Teknisi: ${cleanLine(technicians.join(", "), 300)}`);
  }

  lines.push(`Dibuat oleh: ${getCreatorName(ticket, actor)}`);

  if (isCancelled) {
    const previousStatus = ticket?.cancelledFromStatus
      ? getTicketStatusLabel({ status: ticket.cancelledFromStatus })
      : "";
    if (previousStatus && previousStatus !== "-") {
      lines.push(`Status Sebelumnya: ${previousStatus}`);
    }
    const cancelledBy = cleanLine(
      ticket?.cancelledByName || actor?.name || "Sistem",
      120
    );
    if (cancelledBy) {
      lines.push(`Dibatalkan oleh: ${cancelledBy}`);
    }
    if (ticket?.cancelledReason) {
      lines.push(`Alasan: ${cleanLine(ticket.cancelledReason, 500)}`);
    }
  } else if (isDeleted) {
    lines.push(`Dihapus oleh: ${actorLabel}`);
  } else if (action !== "Tiket Baru") {
    lines.push(`Oleh: ${actorLabel}`);
  }

  for (const detail of details || []) {
    const line = cleanLine(detail, 500);
    if (line) lines.push(line);
  }

  const timeLabel = formatDateTime(
    occurredAt || ticket?.updatedAt || ticket?.createdAt
  );
  if (timeLabel) lines.push(`Waktu: ${timeLabel} WIB`);

  if (action === "Tiket Baru") {
    const template = getTicketTypeTemplate(ticket);
    if (template?.note) {
      const plainNote = template.note.replace(/^_+|_+$/g, "");
      if (plainNote) {
        lines.push("", plainNote);
      }
    }
  }

  return finalizeMessage(lines);
}
