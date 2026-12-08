import { z } from "zod";

export const createAreaSchema = z.object({
  code: z
    .string({ error: "Kode area wajib diisi." })
    .trim()
    .min(1, "Kode area wajib diisi.")
    .max(30, "Kode area maksimal 30 karakter.")
    .transform((value) => value.toUpperCase()),
  name: z
    .string({ error: "Nama area wajib diisi." })
    .trim()
    .min(2, "Nama area minimal 2 karakter.")
    .max(120, "Nama area maksimal 120 karakter."),
});

export const updateAreaSchema = createAreaSchema;

export const areaListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, 100) : ""
    ),
});
