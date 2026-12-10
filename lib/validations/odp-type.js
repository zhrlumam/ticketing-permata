import { z } from "zod";

export const createOdpTypeSchema = z.object({
  name: z
    .string({ error: "Nama tipe ODP wajib diisi." })
    .trim()
    .min(2, "Nama tipe ODP minimal 2 karakter.")
    .max(120, "Nama tipe ODP maksimal 120 karakter."),
  isActive: z.boolean().optional().default(true),
});

export const updateOdpTypeSchema = createOdpTypeSchema;

export const odpTypeListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, 100) : ""
    ),
});
