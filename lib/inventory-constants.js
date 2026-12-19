export const DEFAULT_MATERIAL_CATEGORIES = [
  { code: "FO", name: "Kabel Fiber Optic", description: "Kabel fiber optic" },
  { code: "FOC", name: "Konektor & Patchcord", description: "Konektor dan patchcord" },
  { code: "SPL", name: "Splitter & Distribusi", description: "Splitter dan perangkat distribusi" },
  { code: "BOX", name: "Box & Terminasi", description: "Box dan terminasi" },
  { code: "JNT", name: "Joint Closure", description: "Joint closure" },
  { code: "ONU", name: "Modem / ONU", description: "Modem dan ONU" },
  { code: "AP", name: "Access Point", description: "Access point" },
  { code: "SFP", name: "Transceiver Optik", description: "Transceiver optik" },
  { code: "LAN", name: "Material LAN", description: "Material jaringan LAN" },
  { code: "PWR", name: "Power Supply", description: "Power supply" },
  { code: "INS", name: "Aksesoris Instalasi", description: "Aksesoris instalasi" },
  { code: "SUP", name: "Material Pendukung", description: "Material pendukung" },
];

export const INVENTORY_UNITS = [
  "pcs",
  "unit",
  "meter",
  "roll",
  "box",
  "set",
  "batang",
  "pack",
];

export const DEFAULT_MATERIAL_UNITS = [
  { name: "PCS", description: "Satuan per piece / biji" },
  { name: "METER", description: "Satuan panjang" },
  { name: "ROLL", description: "Satuan gulungan" },
  { name: "UNIT", description: "Satuan unit perangkat" },
  { name: "BOX", description: "Satuan kotak" },
  { name: "SET", description: "Satuan set" },
  { name: "BATANG", description: "Satuan batang" },
  { name: "PACK", description: "Satuan paket" },
];

export const INVENTORY_UNIT_OPTIONS = INVENTORY_UNITS.map((unit) => ({
  value: unit,
  label: unit,
}));

export const INVENTORY_TRANSACTION_TYPES = [
  "OPENING_STOCK",
  "STOK_MASUK",
  "STOK_KELUAR",
  "PEMAKAIAN_TIKET",
  "TRANSFER",
  "PENYESUAIAN_MASUK",
  "PENYESUAIAN_KELUAR",
];

export const INVENTORY_MUTABLE_TYPES = [
  "OPENING_STOCK",
  "STOK_MASUK",
  "STOK_KELUAR",
  "TRANSFER",
  "PENYESUAIAN_MASUK",
  "PENYESUAIAN_KELUAR",
];

export const INVENTORY_TRANSACTION_LABELS = {
  OPENING_STOCK: "Stok Awal",
  STOK_MASUK: "Stok Masuk",
  STOK_KELUAR: "Stok Keluar",
  PEMAKAIAN_TIKET: "Pemakaian Tiket",
  TRANSFER: "Transfer Gudang",
  PENYESUAIAN_MASUK: "Penyesuaian Masuk",
  PENYESUAIAN_KELUAR: "Penyesuaian Keluar",
};
