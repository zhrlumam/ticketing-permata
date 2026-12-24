import { z } from "zod";
import { parseJakartaDateInput } from "@/lib/ticket-period";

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

const optionalSpeed = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) ? parsed : Number.NaN;
  })
  .refine(
    (value) => value === null || (Number.isInteger(value) && value > 0 && value <= 100000),
    "Kecepatan harus berupa angka bulat positif (Mbps)."
  )
  .optional();

const optionalDate = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string" || value.trim() === "") return null;
    const jakartaDate = parseJakartaDateInput(value);
    if (jakartaDate) return jakartaDate;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  })
  .optional();

const optionalFee = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) return 0;
    const raw = String(value).trim();
    if (!raw) return 0;
    return Number(raw);
  })
  .refine(
    (value) =>
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 999999999999.99,
    "Fee Sales harus berupa angka 0 atau lebih."
  )
  .optional();

export const SERVICE_STATUS_OPTIONS = ["AKTIF", "ISOLIR", "NONAKTIF", "TERMINASI"];

export const createServicePackageSchema = z.object({
  name: z
    .string({ error: "Nama paket wajib diisi." })
    .trim()
    .min(2, "Nama paket minimal 2 karakter.")
    .max(120, "Nama paket maksimal 120 karakter."),
  speedMbps: optionalSpeed,
  salesFee: optionalFee,
  description: optionalText(500),
  isActive: z.boolean().optional().default(true),
});

export const updateServicePackageSchema = createServicePackageSchema;

export const createCustomerServiceSchema = z.object({
  customerId: z.string({ error: "Pelanggan wajib dipilih." }).uuid("Pelanggan tidak valid."),
  packageId: z.string({ error: "Paket internet wajib dipilih." }).uuid("Paket tidak valid."),
  serviceCode: optionalText(80),
  status: z.enum(SERVICE_STATUS_OPTIONS).optional().default("AKTIF"),
  startedAt: optionalDate,
  endedAt: optionalDate,
  notes: optionalText(500),
});

export const updateCustomerServiceSchema = createCustomerServiceSchema;

export const serviceListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, 100) : ""
    ),
  customerId: z
    .string()
    .optional()
    .transform((v) => (!v || v === "all" ? "all" : v.trim()))
    .refine(
      (v) => v === "all" || z.uuid().safeParse(v).success,
      "Filter pelanggan tidak valid."
    ),
  status: z
    .enum(["all", ...SERVICE_STATUS_OPTIONS])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
