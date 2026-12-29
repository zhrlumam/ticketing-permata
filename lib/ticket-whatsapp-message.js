import {
  TICKET_BROADCAST_TEMPLATES as WHATSAPP_TEMPLATES,
  cleanLine,
  formatDateTime,
  getCreatorName,
  getLayananName,
  getMaintenanceCategoryLabel,
  getPackageName,
  getSalesName,
  getTargetPackageName,
  getTechnicianNames,
  getTicketNote,
  getTicketStatusLabel,
  getTicketTypeLabel,
} from "./ticket-message-fields.js";

const MAX_MESSAGE_LENGTH = 4000;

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
  const typeLabel = getTicketTypeLabel(ticket);
  const statusLabel = getTicketStatusLabel(ticket);
  const customerName = cleanLine(ticket?.customerName || "-", 200);
  const technicians = getTechnicianNames(ticket);
  const technicianLabel =
    technicians.length > 0 ? cleanLine(technicians.join(", "), 300) : "-";
  const creatorName = getCreatorName(ticket, actor);
  const timeLabel =
    formatDateTime(occurredAt || ticket?.createdAt || ticket?.ticketDate) ||
    "-";
  const layananName = getLayananName(ticket);
  const ticketNote = getTicketNote(ticket);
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
    }

    if (ticketNote) infoLines.push(`*Keterangan:* ${ticketNote}`);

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
    ["Keterangan", ticketNote],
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
