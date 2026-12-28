export const SERVICE_CATEGORIES = ["RENDAH", "SEDANG", "TINGGI"];

export const SERVICE_CATEGORY_TICKET_TYPES = ["MAINTENANCE", "PEMELIHARAAN"];

export function supportsServiceCategory(type) {
  return SERVICE_CATEGORY_TICKET_TYPES.includes(type);
}

export const SERVICE_CATEGORY_LABELS = {
  RENDAH: "Rendah",
  SEDANG: "Sedang",
  TINGGI: "Tinggi",
};

export const SERVICE_CATEGORY_OPTIONS = SERVICE_CATEGORIES.map((value) => ({
  value,
  label: SERVICE_CATEGORY_LABELS[value],
}));

export const SERVICE_CATEGORY_BADGE_VARIANTS = {
  RENDAH: "success",
  SEDANG: "warning",
  TINGGI: "destructive",
};
