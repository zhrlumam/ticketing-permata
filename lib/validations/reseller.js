import { z } from "zod";

export const createResellerSchema = z.object({
  name: z
    .string({ error: "Nama reseller wajib diisi." })
    .trim()
    .min(2, "Nama reseller minimal 2 karakter.")
    .max(150, "Nama reseller maksimal 150 karakter."),
  areaIds: z
    .union([
      z.array(z.string().uuid("Area tidak valid.")),
      z.null(),
      z.undefined(),
    ])
    .transform((value) => (Array.isArray(value) ? [...new Set(value)] : []))
    .refine((value) => value.length > 0, "Pilih minimal satu area."),
});

export const updateResellerSchema = createResellerSchema;

export const resellerListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, 100) : ""
    ),
  areaId: z
    .string()
    .optional()
    .transform((value) => {
      if (typeof value !== "string" || !value.trim()) return "all";
      return value.trim();
    })
    .refine(
      (value) => value === "all" || z.uuid().safeParse(value).success,
      "Filter area tidak valid."
    ),
});
