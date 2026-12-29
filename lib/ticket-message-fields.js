import { SERVICE_CATEGORY_LABELS } from "./service-item-constants.js";
import {
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
} from "./ticket-constants.js";

export const TICKET_BROADCAST_TEMPLATES = {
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

export function cleanLine(value, maxLength = 500) {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const CLOCK_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

function toValidDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value) {
  const date = toValidDate(value);
  if (!date) return null;
  return DATE_TIME_FORMATTER.format(date);
}

export function formatClockTime(value) {
  const date = toValidDate(value);
  if (!date) return null;
  return CLOCK_TIME_FORMATTER.format(date);
}

export function getTicketTypeLabel(ticket) {
  return cleanLine(
    ticket?.typeLabel ||
      TICKET_TYPE_LABELS[String(ticket?.type || "").toUpperCase()] ||
      ticket?.type ||
      "-",
    100
  );
}

export function getTicketStatusLabel(ticket) {
  return cleanLine(
    ticket?.statusLabel ||
      TICKET_STATUS_LABELS[String(ticket?.status || "").toUpperCase()] ||
      ticket?.status ||
      "-",
    60
  );
}

export function getTechnicianNames(ticket) {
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

export function getTechnicianNamesIncludingCancelled(ticket) {
  if (!Array.isArray(ticket?.assignments)) return [];
  const names = ticket.assignments
    .map(
      (assignment) =>
        assignment?.technician?.name ||
        assignment?.technicianName ||
        null
    )
    .filter(Boolean);
  return [...new Set(names)];
}

export function getLayananName(ticket) {
  const type = String(ticket?.type || "").toUpperCase();
  if (type === "MAINTENANCE") {
    return cleanLine(ticket?.maintenance?.kendala, 200);
  }
  if (type === "INSTALASI") {
    return cleanLine(ticket?.installation?.layanan, 200);
  }
  if (type === "LAPORAN_KHUSUS") {
    return cleanLine(
      ticket?.specialReport?.layanan ||
        ticket?.specialReport?.serviceItem?.name,
      200
    );
  }
  return "";
}

export function getMaintenanceCategoryLabel(ticket) {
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

export function getPackageName(ticket) {
  return cleanLine(
    ticket?.packageName || ticket?.servicePackage?.name,
    200
  );
}

export function getSalesName(ticket) {
  return cleanLine(
    ticket?.salesName || ticket?.salesPartner?.name,
    150
  );
}

export function getTargetPackageName(ticket) {
  return cleanLine(
    ticket?.specialReport?.toPackageName ||
      ticket?.specialReport?.toPackage?.name,
    200
  );
}

export function getTicketNote(ticket) {
  const type = String(ticket?.type || "").toUpperCase();
  let detailNote = "";
  if (type === "LAPORAN_KHUSUS") {
    detailNote = ticket?.specialReport?.keterangan;
  } else if (type === "INSTALASI") {
    detailNote = ticket?.installation?.keterangan;
  } else if (type === "MAINTENANCE") {
    detailNote = ticket?.maintenance?.keterangan;
  } else if (type === "TERMINASI") {
    detailNote = ticket?.termination?.keterangan;
  } else if (type === "PEMELIHARAAN") {
    detailNote = ticket?.pemeliharaan?.keteranganTambahan;
  }
  return cleanLine(detailNote || ticket?.generalNotes, 500);
}

export function getCreatorName(ticket, actor) {
  return cleanLine(
    ticket?.createdBy?.name || actor?.name || "Sistem",
    120
  );
}

/**
 * Field khusus per jenis tiket dalam urutan yang sama dengan template WA.
 * Mengembalikan pasangan [label, value] yang sudah dibersihkan.
 */
export function getTicketTypeDetailLines(ticket) {
  const type = String(ticket?.type || "").toUpperCase();
  const lines = [];
  const add = (label, rawValue, maxLength = 500) => {
    const value = cleanLine(rawValue, maxLength);
    if (value) lines.push([label, value]);
  };

  if (type === "MAINTENANCE") {
    add("Kategori Layanan", getLayananName(ticket), 200);
    add("Kategori Gangguan", getMaintenanceCategoryLabel(ticket), 80);
  } else if (type === "INSTALASI") {
    add("Kategori Layanan", getLayananName(ticket), 200);
    add("Paket", getPackageName(ticket), 200);
    add("Sales", getSalesName(ticket), 150);
  } else if (type === "LAPORAN_KHUSUS") {
    add("Kategori Layanan", getLayananName(ticket), 200);
    add("Paket", getPackageName(ticket), 200);
    add("Paket Tujuan", getTargetPackageName(ticket), 200);
  } else if (type === "TERMINASI") {
    add("Aktivitas/Jalur", ticket?.termination?.aktivitas, 500);
    add("Tipe ODP", ticket?.termination?.odpType, 150);
    add("Lokasi ODP", ticket?.termination?.lokasiOdp, 200);
  } else if (type === "PEMELIHARAAN") {
    const detail = ticket?.pemeliharaan || {};
    add("Jenis Pemeliharaan", detail.jenisPemeliharaan, 200);
    add("Objek", detail.objek, 150);
    add("Nama/ID Objek", detail.namaObjek, 200);
    add("Lokasi", detail.lokasi, 200);
    add("Alamat", detail.alamatLengkap, 500);
    add("Uraian Pekerjaan", detail.uraianPekerjaan, 500);
    add("Prioritas", detail.prioritas, 50);
  }

  return lines;
}

export function getTicketTypeTemplate(ticket) {
  const type = String(ticket?.type || "").toUpperCase();
  return TICKET_BROADCAST_TEMPLATES[type] || null;
}
