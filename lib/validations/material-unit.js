import { z } from "zod";

const optionalText = (max = 500) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      if (typeof value !== "string") return null;
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (value) => value === null || value.length <= max,
      `Maksimal ${max} karakter.`
    )
    .optional();

export const createMaterialUnitSchema = z.object({
  name: z
    .string({ error: "Nama satuan material wajib diisi." })
    .trim()
    .min(1, "Nama satuan material wajib diisi.")
    .max(30, "Nama satuan material maksimal 30 karakter.")
    .transform((value) => value.toUpperCase()),
  description: optionalText(500),
  isActive: z.boolean().optional().default(true),
});

export const updateMaterialUnitSchema = createMaterialUnitSchema;
