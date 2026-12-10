import { z } from "zod";
import { TICKET_STATUSES, TICKET_TYPES } from "@/lib/ticket-constants";
import {
  isValidPeriodKey,
  parseJakartaDateInput,
} from "@/lib/ticket-period";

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

const optionalUuid = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (value) => value === null || z.uuid().safeParse(value).success,
    "ID tidak valid."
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

const ticketDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string" || value.trim() === "") {
      return new Date();
    }
    const jakartaDate = parseJakartaDateInput(value);
    if (jakartaDate) return jakartaDate;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  })
  .optional();

const baseTicketFields = {
  ticketDate: ticketDateSchema,
  customerId: optionalUuid,
  customerName: optionalText(150),
  customerPhone: optionalText(30),
  customerAddress: optionalText(500),
  packageId: optionalUuid,
  packageName: optionalText(150),
  salesName: optionalText(150),
  salesPartnerId: optionalUuid,
  executorPartnerId: optionalUuid,
  generalNotes: optionalText(2000),
};

export const ticketMaterialItemSchema = z.object({
  itemId: z
    .string({ error: "Material wajib dipilih." })
    .uuid("Material tidak valid."),
  locationId: z
    .string({ error: "Gudang stock wajib dipilih." })
    .uuid("Gudang stock tidak valid."),
  quantity: z
    .union([z.string(), z.number()])
    .transform((value) => String(value).trim())
    .refine(
      (value) => /^\d+(\.\d{1,3})?$/.test(value) && Number(value) > 0,
      "Jumlah harus lebih dari 0 dan maksimal 3 angka desimal."
    ),
  notes: optionalText(500),
});

const specialReportSchema = z.object({
  ...baseTicketFields,
  type: z.literal("LAPORAN_KHUSUS"),
  layanan: optionalText(150),
  mapUrl: optionalText(500),
  noc: optionalText(150),
  cs: optionalText(150),
  keterangan: optionalText(2000),
});

const installationSchema = z.object({
  ...baseTicketFields,
  type: z.literal("INSTALASI"),
  layanan: optionalText(150),
  nik: optionalText(50),
  areaId: optionalUuid,
  resellerId: optionalUuid,
  mapUrl: optionalText(500),
  pasang: optionalText(150),
  snModem: optionalText(150),
  keterangan: optionalText(2000),
});

const maintenanceSchema = z.object({
  ...baseTicketFields,
  type: z.literal("MAINTENANCE"),
  kendala: optionalText(2000),
  jenisGangguan: optionalText(150),
  kategoriGangguan: optionalText(150),
  snModemBaru: optionalText(150),
  snModemLama: optionalText(150),
  mapUrl: optionalText(500),
  noc: optionalText(150),
  cs: optionalText(150),
  keterangan: optionalText(2000),
});

const terminationSchema = z.object({
  ...baseTicketFields,
  type: z.literal("TERMINASI"),
  aktivitas: optionalText(150),
  odpType: optionalText(150),
  mapUrl: optionalText(500),
  lokasiOdp: optionalText(150),
  namaOdp: optionalText(150),
  longitude: optionalCoordinate("LONG", -180, 180),
  latitude: optionalCoordinate("LAT", -90, 90),
  keterangan: optionalText(2000),
  material: optionalText(2000),
  materialUsages: z
    .array(ticketMaterialItemSchema)
    .max(50, "Maksimal 50 baris material dalam satu tiket.")
    .optional(),
});

const createTicketUnion = z.discriminatedUnion("type", [
  specialReportSchema,
  installationSchema,
  maintenanceSchema,
  terminationSchema,
]);

export const createTicketSchema = createTicketUnion.superRefine(
  (data, ctx) => {
    if (data.type === "INSTALASI") {
      if (!data.customerName) {
        ctx.addIssue({
          code: "custom",
          path: ["customerName"],
          message: "NAMA wajib diisi untuk pelanggan baru.",
        });
      }
      if (!data.packageId) {
        ctx.addIssue({
          code: "custom",
          path: ["packageId"],
          message: "PAKET wajib dipilih.",
        });
      }
      return;
    }

    if (data.type === "TERMINASI") {
      return;
    }

    if (!data.customerId) {
      ctx.addIssue({
        code: "custom",
        path: ["customerId"],
        message: "Pelanggan wajib dipilih dari database.",
      });
    }
  }
);

export const updateTicketNotesSchema = z.object({
  generalNotes: optionalText(2000),
});

export const ticketMaterialSchema = z.union([
  ticketMaterialItemSchema,
  z.object({
    items: z
      .array(ticketMaterialItemSchema)
      .min(1, "Minimal satu material harus dipilih.")
      .max(50, "Maksimal 50 baris material dalam satu permintaan."),
  }),
]);

export const completeTicketSchema = z.object({
  confirmNoMaterial: z.boolean().optional().default(false),
});

export const ticketListQuerySchema = z.object({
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
  status: z
    .enum(["all", ...TICKET_STATUSES])
    .optional()
    .default("all"),
  scope: z
    .enum(["all", "available", "mine"])
    .optional()
    .default("all"),
  period: z
    .string()
    .optional()
    .default("all")
    .transform((value) => (value && value.trim() ? value.trim() : "all"))
    .refine(
      (value) => value === "all" || isValidPeriodKey(value),
      "Format periode tidak valid."
    ),
  dateFrom: z
    .string()
    .optional()
    .transform((value) => (value && value.trim() ? value.trim() : "")),
  dateTo: z
    .string()
    .optional()
    .transform((value) => (value && value.trim() ? value.trim() : "")),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
