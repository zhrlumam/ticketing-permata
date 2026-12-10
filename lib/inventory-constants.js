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
