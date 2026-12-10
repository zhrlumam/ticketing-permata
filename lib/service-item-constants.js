export const SERVICE_CATEGORIES = ["RENDAH", "SEDANG", "TINGGI"];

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
