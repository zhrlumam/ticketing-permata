import { SERVICE_CATEGORY_LABELS } from "./service-item-constants.js";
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

const WHATSAPP_TEMPLATES = {
  MAINTENANCE: {
    header: "🛠️ *TIKET MAINTENANCE BARU*",
    intro: "Halo Tim, ada tiket maintenance yang perlu ditindaklanjuti.",
    note: "_Mohon teknisi terkait segera melakukan pengecekan dan memperbarui progres tiket._",
  },
  INSTALASI: {
    header: "📡 *TIKET INSTALASI BARU*",
    intro: "Halo Tim, ada jadwal instalasi baru.",
    note: "_Mohon teknisi terkait menyiapkan perangkat dan berkoordinasi untuk pelaksanaan instalasi._",
  },
  LAPORAN_KHUSUS: {
    header: "📋 *TIKET LAPORAN KHUSUS BARU*",
    intro: "Halo Tim, ada laporan khusus yang memerlukan perhatian.",
    note: "_Mohon teknisi terkait menindaklanjuti dan melaporkan hasilnya._",
  },
  TERMINASI: {
    header: "🔌 *TIKET TERMINASI BARU*",
    intro: "Halo Tim, ada pekerjaan terminasi baru.",
    note: "_Mohon teknisi terkait melaksanakan sesuai keterangan dan memperbarui status setelah selesai._",
  },
  PEMELIHARAAN: {
    header: "🧰 *TIKET PEMELIHARAAN BARU*",
    intro: "Halo Tim, ada jadwal pemeliharaan infrastruktur jaringan.",
    note: "_Mohon teknisi terkait melaksanakan perawatan/pemeriksaan dan melengkapi dokumentasi sebelum/sesudah._",
  },
};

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

function getLayananName(ticket) {
  if (ticket?.type === "MAINTENANCE") {
    return cleanLine(ticket?.maintenance?.kendala, 200);
  }
  if (ticket?.type === "INSTALASI") {
    return cleanLine(ticket?.installation?.layanan, 200);
  }
  if (ticket?.type === "LAPORAN_KHUSUS") {
    return cleanLine(
      ticket?.specialReport?.layanan ||
        ticket?.specialReport?.serviceItem?.name,
      200
    );
  }
  return "";
}

function getMaintenanceCategoryLabel(ticket) {
  const raw =
    ticket?.maintenance?.kategoriGangguan ||
    ticket?.maintenance?.serviceCategory ||
    ticket?.maintenance?.category ||
    "";
  const normalized = String(raw).trim().toUpperCase();
  if (!normalized) return "";
  return cleanLine(
    SERVICE_CATEGORY_LABELS[normalized] || String(raw).trim(),
    80
  );
}

function getPackageName(ticket) {
  return cleanLine(
    ticket?.packageName || ticket?.servicePackage?.name,
    200
  );
}

function getSalesName(ticket) {
  return cleanLine(
    ticket?.salesName || ticket?.salesPartner?.name,
    150
  );
}

function getTargetPackageName(ticket) {
  return cleanLine(
    ticket?.specialReport?.toPackageName ||
      ticket?.specialReport?.toPackage?.name,
    200
  );
}

function getCreatorName(ticket, actor) {
  return cleanLine(
    ticket?.createdBy?.name || actor?.name || "Sistem",
    120
  );
}

function buildFields(lines, specs) {
  for (const [label, rawValue] of specs) {
    const value = cleanLine(rawValue, 500);
    if (value) lines.push(`*${label}:* ${value}`);
  }
}

function buildTicketWhatsAppLines({ ticket, actor, details, occurredAt, url }) {
  const type = String(ticket?.type || "").toUpperCase();
  const template = WHATSAPP_TEMPLATES[type];
  const ticketNumber = cleanLine(ticket?.ticketNumber || "-", 100);
  const typeLabel = cleanLine(
    ticket?.typeLabel || TICKET_TYPE_LABELS[type] || type || "-",
    100
  );
  const statusLabel = cleanLine(
    ticket?.statusLabel || TICKET_STATUS_LABELS[ticket?.status] || ticket?.status || "-",
    60
  );
  const customerName = cleanLine(ticket?.customerName || "-", 200);
  const technicians = getTechnicianNames(ticket);
  const technicianLabel =
    technicians.length > 0 ? cleanLine(technicians.join(", "), 300) : "-";
  const creatorName = getCreatorName(ticket, actor);
  const timeLabel =
    formatDateTime(occurredAt || ticket?.createdAt || ticket?.ticketDate) ||
    "-";
  const layananName = getLayananName(ticket);
  const ticketUrl = cleanLine(url, 2048);

  if (template) {
    const infoLines = [`*Pelanggan:* ${customerName}`, `*Kategori Tiket:* ${typeLabel}`];

    if (type === "MAINTENANCE") {
      infoLines.push(`*Kategori Layanan:* ${layananName || "-"}`);
      const categoryLabel = getMaintenanceCategoryLabel(ticket);
      if (categoryLabel) {
        infoLines.push(`*Kategori Gangguan:* ${categoryLabel}`);
      }
    } else if (type === "INSTALASI" || type === "LAPORAN_KHUSUS") {
      infoLines.push(`*Kategori Layanan:* ${layananName || "-"}`);
      const packageName = getPackageName(ticket);
      if (packageName) infoLines.push(`*Paket:* ${packageName}`);
      if (type === "INSTALASI") {
        infoLines.push(`*Sales:* ${getSalesName(ticket) || "-"}`);
      } else if (type === "LAPORAN_KHUSUS") {
        const targetPackage = getTargetPackageName(ticket);
        if (targetPackage) {
          infoLines.push(`*Paket Tujuan:* ${targetPackage}`);
        }
      }
    } else if (type === "PEMELIHARAAN") {
      const detail = ticket?.pemeliharaan || {};
      infoLines.length = 0;
      infoLines.push(
        `*Jenis Pemeliharaan:* ${cleanLine(detail.jenisPemeliharaan, 200) || "-"}`
      );
      infoLines.push(`*Objek:* ${cleanLine(detail.objek, 150) || "-"}`);
      infoLines.push(`*Nama/ID Objek:* ${cleanLine(detail.namaObjek, 200) || "-"}`);
      infoLines.push(`*Lokasi:* ${cleanLine(detail.lokasi, 200) || "-"}`);
      const alamat = cleanLine(detail.alamatLengkap, 500);
      if (alamat) infoLines.push(`*Alamat:* ${alamat}`);
      const uraian = cleanLine(detail.uraianPekerjaan, 500);
      if (uraian) infoLines.push(`*Uraian Pekerjaan:* ${uraian}`);
      const prioritas = cleanLine(detail.prioritas, 50);
      if (prioritas) infoLines.push(`*Prioritas:* ${prioritas}`);
    } else if (type === "TERMINASI") {
      infoLines.length = 0;
      infoLines.push(
        `*Aktivitas/Jalur:* ${cleanLine(ticket?.termination?.aktivitas, 500) || "-"}`
      );
      const odpType = cleanLine(ticket?.termination?.odpType, 150);
      if (odpType) infoLines.push(`*Tipe ODP:* ${odpType}`);
      const lokasiOdp = cleanLine(ticket?.termination?.lokasiOdp, 200);
      if (lokasiOdp) infoLines.push(`*Lokasi ODP:* ${lokasiOdp}`);
      const keterangan = cleanLine(
        ticket?.termination?.keterangan || ticket?.generalNotes,
        500
      );
      if (keterangan) infoLines.push(`*Keterangan:* ${keterangan}`);
    }

    infoLines.push(`*Teknisi:* ${technicianLabel}`);
    infoLines.push(`*Dibuat oleh:* ${creatorName}`);
    infoLines.push(`*Waktu:* ${timeLabel} WIB`);
    infoLines.push(`*Status:* ${statusLabel}`);

    for (const detail of details || []) {
      const line = cleanLine(detail, 500);
      if (line) infoLines.push(line);
    }

    if (ticketUrl) infoLines.push(`*Link Tiket:* ${ticketUrl}`);

    return [
      template.header,
      `*Permata OPS* | ${ticketNumber}`,
      "",
      template.intro,
      "",
      ...infoLines,
      "",
      template.note,
    ];
  }

  // Fallback untuk tipe tiket yang belum memiliki template khusus.
  const genericLines = [];
  buildFields(genericLines, [
    ["Pelanggan", customerName],
    ["Kategori Tiket", typeLabel],
    ["Kategori Layanan", layananName],
    ["Teknisi", technicianLabel],
    ["Dibuat oleh", creatorName],
    ["Waktu", `${timeLabel} WIB`],
    ["Status", statusLabel],
  ]);
  for (const detail of details || []) {
    const line = cleanLine(detail, 500);
    if (line) genericLines.push(line);
  }
  if (ticketUrl) genericLines.push(`*Link Tiket:* ${ticketUrl}`);

  return [
    `🎫 *TIKET ${typeLabel.toUpperCase()} BARU*`,
    `*Permata OPS* | ${ticketNumber}`,
    "",
    "Halo Tim, ada tiket baru yang perlu ditindaklanjuti.",
    "",
    ...genericLines,
  ];
}

/**
 * Merender pesan WhatsApp khusus tiket baru dengan format WhatsApp
 * (`*tebal*` dan `_miring_`), terpisah dari template Telegram karena channel
 * WhatsApp hanya menerima notifikasi tiket baru dan tidak mendukung tombol
 * inline/thread Telegram.
 */
export function buildTicketWhatsAppMessage({
  action = "Tiket Baru",
  ticket,
  actor,
  details = [],
  occurredAt,
  url,
}) {
  const lines = buildTicketWhatsAppLines({
    action,
    ticket,
    actor,
    details,
    occurredAt,
    url,
  });
  const message = lines.join("\n");
  if (message.length <= MAX_MESSAGE_LENGTH) return message;
  return `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;
}
