export const TICKET_TYPES = [
  "LAPORAN_KHUSUS",
  "INSTALASI",
  "MAINTENANCE",
  "TERMINASI",
];

export const TICKET_TYPE_FORM_ORDER = [
  "INSTALASI",
  "MAINTENANCE",
  "LAPORAN_KHUSUS",
  "TERMINASI",
];

export const TICKET_STATUSES = ["BARU", "PROSES", "DONE"];

export const TICKET_CLOSED_STATUS = "DONE";
export const TICKET_CLOSED_MESSAGE =
  "Tiket sudah DONE dan ditutup buku, sehingga tidak dapat diubah lagi.";

export function isTicketClosed(ticket) {
  return ticket?.status === TICKET_CLOSED_STATUS;
}

export const TICKET_TYPE_LABELS = {
  LAPORAN_KHUSUS: "Laporan Khusus",
  INSTALASI: "Instalasi",
  MAINTENANCE: "Maintenance",
  TERMINASI: "Terminasi",
};

export const TICKET_NUMBER_PREFIXES = {
  LAPORAN_KHUSUS: "L",
  INSTALASI: "N",
  MAINTENANCE: "M",
  TERMINASI: "T",
};

export const TICKET_STATUS_LABELS = {
  BARU: "Baru",
  PROSES: "Proses",
  DONE: "Selesai",
};

export const TICKET_TYPE_OPTIONS = TICKET_TYPES.map((value) => ({
  value,
  label: TICKET_TYPE_LABELS[value],
}));

export const TICKET_STATUS_OPTIONS = TICKET_STATUSES.map((value) => ({
  value,
  label: TICKET_STATUS_LABELS[value],
}));

export const TICKET_EVIDENCE_CATEGORIES = {
  BUKTI: "BUKTI",
  RUMAH_CUSTOMER: "RUMAH_CUSTOMER",
  PENDUKUNG: "PENDUKUNG",
};

export const TICKET_EVIDENCE_CATEGORY_LABELS = {
  BUKTI: "Foto Bukti",
  RUMAH_CUSTOMER: "Foto Rumah Customer",
  PENDUKUNG: "Foto Pendukung",
};

export const MAX_TICKET_EVIDENCE_COUNT = 3;

/** Apakah tiket instalasi merupakan Instalasi Baru (bukan Migrasi/Free). */
export function isNewInstallationTicket(ticket) {
  return (
    ticket?.type === "INSTALASI" &&
    String(ticket?.installation?.layanan || "")
      .trim()
      .toLowerCase() === "instalasi baru"
  );
}

/**
 * Kategori foto yang wajib ada sebelum tiket bisa diselesaikan.
 * Maintenance dan Instalasi Baru wajib memiliki Foto Rumah Customer dan
 * Foto Pendukung; tipe lain tidak memiliki kategori wajib.
 */
export function getRequiredTicketEvidenceCategories(ticket) {
  if (!ticket) return [];
  if (ticket.type === "MAINTENANCE" || isNewInstallationTicket(ticket)) {
    return [
      TICKET_EVIDENCE_CATEGORIES.RUMAH_CUSTOMER,
      TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
    ];
  }
  return [];
}

/** Kategori foto yang boleh dipilih untuk tiket tersebut. */
export function getAllowedTicketEvidenceCategories(ticket) {
  const required = getRequiredTicketEvidenceCategories(ticket);
  return required.length > 0 ? required : [TICKET_EVIDENCE_CATEGORIES.BUKTI];
}

export const TICKET_ACTIVITY_LABELS = {
  TIKET_DIBUAT: "Membuat tiket",
  TIKET_DIAMBIL: "Mengambil tiket",
  TIKET_DIPERBARUI: "Memperbarui tiket",
  TIKET_DIKOREKSI_SETELAH_DONE: "Mengoreksi tiket setelah DONE",
  MATERIAL_DITAMBAHKAN: "Menambahkan material",
  MATERIAL_DIPERBARUI: "Memperbarui material",
  MATERIAL_DIHAPUS: "Menghapus material",
  KONFIRMASI_TANPA_MATERIAL: "Konfirmasi tanpa material",
  TIKET_MENGGANTUNG: "Menggantung ke periode baru",
  TIKET_SELESAI: "Menyelesaikan tiket",
  SERAH_TERIMA_TIKET: "Serah terima tiket",
  FOTO_BUKTI_DITAMBAHKAN: "Menambahkan foto tiket",
  FOTO_BUKTI_DIHAPUS: "Menghapus foto tiket",
  AKTIVITAS_TERMINASI_DITAMBAHKAN: "Menambahkan Aktivitas Terminasi",
  AKTIVITAS_TERMINASI_DIHAPUS: "Menghapus Aktivitas Terminasi",
  AKTIVITAS_INSTALASI_DITAMBAHKAN: "Menambahkan Aktivitas Instalasi",
  AKTIVITAS_INSTALASI_DIHAPUS: "Menghapus Aktivitas Instalasi",
};

export const TECHNICIAN_ACTIVITY_ACTIONS = Object.keys(
  TICKET_ACTIVITY_LABELS
);
