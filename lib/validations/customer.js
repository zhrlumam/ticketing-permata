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

const optionalCoordinate = (label, min, max) =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((value) => {
      if (value === null || value === undefined) return null;
      const raw = String(value).trim();
      if (!raw) return null;
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : Number.NaN;
    })
    .refine(
      (value) =>
        value === null ||
        (Number.isFinite(value) && value >= min && value <= max),
      `${label} harus berupa angka antara ${min} dan ${max}.`
    )
    .optional();

const whatsappSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (value) => value === null || (value.length >= 6 && value.length <= 30),
    "Nomor WhatsApp harus antara 6 hingga 30 karakter."
  )
  .refine(
    (value) => value === null || /^[0-9+\-\s()]+$/.test(value),
    "Nomor WhatsApp hanya boleh berisi angka, spasi, +, -, atau tanda kurung."
  )
  .optional();

const optionalUuid = (label = "ID") =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      if (typeof value !== "string") return null;
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (value) => value === null || z.uuid().safeParse(value).success,
      `${label} tidak valid.`
    )
    .optional();

export const createCustomerSchema = z.object({
  customerCode: optionalText(60),
  name: z
    .string({ error: "Nama pelanggan wajib diisi." })
    .trim()
    .min(2, "Nama pelanggan minimal 2 karakter.")
    .max(150, "Nama pelanggan maksimal 150 karakter."),
  packageId: optionalUuid("Paket"),
  packageName: optionalText(120),
  areaId: optionalUuid("Area"),
  resellerId: optionalUuid("Reseller"),
  phone: whatsappSchema,
  nik: optionalText(50),
  address: optionalText(500),
  mapUrl: optionalText(500),
  longitude: optionalCoordinate("Longitude", -180, 180),
  latitude: optionalCoordinate("Latitude", -90, 90),
});

export const updateCustomerSchema = createCustomerSchema;

export const customerListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((value) =>
      typeof value === "string" ? value.trim().slice(0, 100) : ""
    ),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  sortBy: z.enum(["name", "package"]).default("name"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
  packageStatus: z.enum(["all", "with", "without"]).default("all"),
});
