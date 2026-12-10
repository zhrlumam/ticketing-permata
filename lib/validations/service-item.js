import { z } from "zod";
import { SERVICE_CATEGORIES } from "@/lib/service-item-constants";
import { TICKET_TYPES } from "@/lib/ticket-constants";

export const createServiceItemSchema = z.object({
  type: z.enum(TICKET_TYPES, {
    error: "Jenis layanan wajib dipilih.",
  }),
  name: z
    .string({ error: "Nama layanan wajib diisi." })
    .trim()
    .min(2, "Nama layanan minimal 2 karakter.")
    .max(120, "Nama layanan maksimal 120 karakter."),
  category: z
    .enum(SERVICE_CATEGORIES, {
      error: "Kategori gangguan tidak valid.",
    })
    .nullable()
    .optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateServiceItemSchema = createServiceItemSchema;

export const serviceItemListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, 100) : ""
    ),
  type: z
    .enum(["all", ...TICKET_TYPES])
    .optional()
    .default("all"),
});
