export const TICKET_TYPES = [
  "LAPORAN_KHUSUS",
  "INSTALASI",
  "MAINTENANCE",
  "TERMINASI",
  "PEMELIHARAAN",
];

export const TICKET_TYPE_FORM_ORDER = [
  "INSTALASI",
  "MAINTENANCE",
  "PEMELIHARAAN",
  "LAPORAN_KHUSUS",
  "TERMINASI",
];

export const TICKET_STATUSES = [
  "BARU",
  "PROSES",
  "MENUNGGU_VERIFIKASI",
  "DITOLAK",
  "DONE",
  "DIBATALKAN",
];

export const TICKET_WAITING_VERIFICATION_STATUS = "MENUNGGU_VERIFIKASI";
export const TICKET_CLOSED_STATUS = "DONE";
export const TICKET_CANCELLED_STATUS = "DIBATALKAN";
export const TICKET_CLOSED_MESSAGE =
  "Tiket sudah DONE dan ditutup buku, sehingga tidak dapat diubah lagi.";
export const TICKET_CANCELLED_MESSAGE =
  "Tiket sudah DIBATALKAN dan tidak dapat diproses kembali.";

export function isTicketClosed(ticket) {
  return ticket?.status === TICKET_CLOSED_STATUS;
}

export function isTicketCancelled(ticket) {
  return ticket?.status === TICKET_CANCELLED_STATUS;
}

export function isPemeliharaanTicket(ticket) {
  return ticket?.type === "PEMELIHARAAN";
}

export const TICKET_TYPE_LABELS = {
  LAPORAN_KHUSUS: "Laporan Khusus",
  INSTALASI: "Instalasi",
  MAINTENANCE: "Maintenance",
  TERMINASI: "Terminasi",
  PEMELIHARAAN: "Pemeliharaan",
};

export const TICKET_NUMBER_PREFIXES = {
  LAPORAN_KHUSUS: "L",
  INSTALASI: "N",
  MAINTENANCE: "M",
  TERMINASI: "T",
  PEMELIHARAAN: "P",
};

export const TICKET_STATUS_LABELS = {
  BARU: "Baru",
  PROSES: "Proses",
  MENUNGGU_VERIFIKASI: "Menunggu Verifikasi",
  DITOLAK: "Verifikasi Ditolak",
  DONE: "Selesai",
  DIBATALKAN: "Dibatalkan",
};

export const TICKET_TYPE_OPTIONS = TICKET_TYPES.map((value) => ({
  value,
  label: TICKET_TYPE_LABELS[value],
}));

export const TICKET_STATUS_OPTIONS = TICKET_STATUSES.map((value) => ({
  value,
  label: TICKET_STATUS_LABELS[value],
}));

// Jenis pekerjaan PEMELIHARAAN (terpisah dari kategori MAINTENANCE).
export const PEMELIHARAAN_JOB_TYPES = [
  "PREVENTIVE_MAINTENANCE",
  "CORRECTIVE_MAINTENANCE",
  "INSPEKSI_INFRASTRUKTUR",
  "PERAPIAN_JARINGAN",
  "PENGECEKAN_PERANGKAT",
];

export const PEMELIHARAAN_JOB_TYPE_LABELS = {
  PREVENTIVE_MAINTENANCE: "Preventive Maintenance",
  CORRECTIVE_MAINTENANCE: "Corrective Maintenance",
  INSPEKSI_INFRASTRUKTUR: "Inspeksi Infrastruktur",
  PERAPIAN_JARINGAN: "Perapian Jaringan",
  PENGECEKAN_PERANGKAT: "Pengecekan Perangkat",
};

export const PEMELIHARAAN_JOB_TYPE_OPTIONS = PEMELIHARAAN_JOB_TYPES.map(
  (value) => ({
    value,
    label: PEMELIHARAAN_JOB_TYPE_LABELS[value],
  })
);

// Objek yang dipelihara pada tiket PEMELIHARAAN.
export const PEMELIHARAAN_OBJECTS = [
  "ODP",
  "ODC",
  "POP",
  "JALUR_FIBER_OPTIC",
  "TIANG_DAN_AKSESORIS_JARINGAN",
  "PERANGKAT_JARINGAN",
  "INFRASTRUKTUR_LAINNYA",
];

export const PEMELIHARAAN_OBJECT_LABELS = {
  ODP: "ODP",
  ODC: "ODC",
  POP: "POP",
  JALUR_FIBER_OPTIC: "Jalur Fiber Optic",
  TIANG_DAN_AKSESORIS_JARINGAN: "Tiang dan Aksesoris Jaringan",
  PERANGKAT_JARINGAN: "Perangkat Jaringan",
  INFRASTRUKTUR_LAINNYA: "Infrastruktur Lainnya",
};

export const PEMELIHARAAN_OBJECT_OPTIONS = PEMELIHARAAN_OBJECTS.map(
  (value) => ({
    value,
    label: PEMELIHARAAN_OBJECT_LABELS[value],
  })
);

export const PEMELIHARAAN_PRIORITIES = ["NORMAL", "TINGGI", "MENDESAK"];

export const PEMELIHARAAN_PRIORITY_LABELS = {
  NORMAL: "Normal",
  TINGGI: "Tinggi",
  MENDESAK: "Mendesak",
};

export const PEMELIHARAAN_PRIORITY_OPTIONS = PEMELIHARAAN_PRIORITIES.map(
  (value) => ({
    value,
    label: PEMELIHARAAN_PRIORITY_LABELS[value],
  })
);

export const TICKET_EVIDENCE_CATEGORIES = {
  BUKTI: "BUKTI",
  RUMAH_CUSTOMER: "RUMAH_CUSTOMER",
  PENDUKUNG: "PENDUKUNG",
  SEBELUM: "SEBELUM",
  SESUDAH: "SESUDAH",
};

export const TICKET_EVIDENCE_CATEGORY_LABELS = {
  BUKTI: "Foto Bukti",
  RUMAH_CUSTOMER: "Foto Rumah Customer",
  PENDUKUNG: "Foto Pendukung",
  SEBELUM: "Foto Sebelum",
  SESUDAH: "Foto Sesudah",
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
 * Foto Pendukung; PEMELIHARAAN wajib Foto Sebelum dan Foto Sesudah;
 * tipe lain tidak memiliki kategori wajib.
 */
export function getRequiredTicketEvidenceCategories(ticket) {
  if (!ticket) return [];
  if (ticket.type === "PEMELIHARAAN") {
    return [
      TICKET_EVIDENCE_CATEGORIES.SEBELUM,
      TICKET_EVIDENCE_CATEGORIES.SESUDAH,
    ];
  }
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
  if (ticket?.type === "PEMELIHARAAN") {
    return [
      TICKET_EVIDENCE_CATEGORIES.SEBELUM,
      TICKET_EVIDENCE_CATEGORIES.SESUDAH,
      TICKET_EVIDENCE_CATEGORIES.PENDUKUNG,
    ];
  }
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
  PELANGGAN_DIBUAT: "Membuat data pelanggan",
  PAKET_PELANGGAN_DIUBAH: "Mengubah paket pelanggan",
  PENGAJUAN_VERIFIKASI: "Mengajukan verifikasi tiket",
  TIKET_DIVERIFIKASI: "Memverifikasi tiket",
  VERIFIKASI_DITOLAK: "Menolak verifikasi tiket",
  TIKET_SELESAI: "Menyelesaikan tiket",
  TIKET_DIBATALKAN: "Membatalkan tiket",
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
