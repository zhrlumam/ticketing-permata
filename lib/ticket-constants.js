export const TICKET_TYPES = [
  "LAPORAN_KHUSUS",
  "INSTALASI",
  "MAINTENANCE",
  "TERMINASI",
];

export const TICKET_STATUSES = ["BARU", "PROSES", "DONE"];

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
