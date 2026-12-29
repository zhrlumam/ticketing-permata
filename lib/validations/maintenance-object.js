import { z } from "zod";

export const createMaintenanceObjectSchema = z.object({
  name: z
    .string({ error: "Nama objek pemeliharaan wajib diisi." })
    .trim()
    .min(2, "Nama objek pemeliharaan minimal 2 karakter.")
    .max(120, "Nama objek pemeliharaan maksimal 120 karakter."),
  code: z
    .string()
    .trim()
    .max(120, "Kode objek maksimal 120 karakter.")
    .optional()
    .transform((value) => (value ? value.toUpperCase() : "")),
  isActive: z.boolean().optional().default(true),
});

export const updateMaintenanceObjectSchema = createMaintenanceObjectSchema.extend({
  isActive: z.boolean().optional(),
});

export const maintenanceObjectListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, 100) : ""
    ),
});
