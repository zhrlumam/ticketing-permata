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
  assigneeId: optionalUuid,
  technicianIds: z
    .array(z.uuid("ID petugas tidak valid."))
    .max(20, "Maksimal 20 petugas.")
    .optional(),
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
  correctionReason: optionalText(1000),
};

const materialQuantitySchema = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine(
    (value) => /^\d+(\.\d{1,3})?$/.test(value) && Number(value) > 0,
    "Jumlah harus lebih dari 0 dan maksimal 3 angka desimal."
  );

const materialFields = {
  id: z.uuid().optional(),
  source: z.enum(["GUDANG_KANTOR", "RESELLER"], {
    error: "Sumber material tidak valid.",
  }),
  itemId: z
    .string({ error: "Material wajib dipilih." })
    .uuid("Material tidak valid."),
  locationId: z
    .string({ error: "Gudang sumber material wajib dipilih." })
    .uuid("Gudang sumber material tidak valid."),
  quantity: materialQuantitySchema,
  notes: optionalText(500),
};

function withDefaultMaterialSource(objectSchema) {
  return z.preprocess(
    (value) =>
      value && typeof value === "object" && !Array.isArray(value) && !value.source
        ? { ...value, source: "GUDANG_KANTOR" }
        : value,
    objectSchema
  );
}

export const ticketMaterialItemSchema = withDefaultMaterialSource(
  z.object(materialFields)
);

export const updateTicketMaterialSchema = withDefaultMaterialSource(
  z.object({
    ...materialFields,
    reason: optionalText(500),
  })
);

export const removeTicketMaterialSchema = z.object({
  reason: optionalText(500),
});

// Pengembalian material dari tiket ke gudang kantor (mis. modem lama
// hasil pergantian). SN modem dikirim sebagai teks daftar SN pada notes.
export const ticketMaterialReturnSchema = z.object({
  itemId: z
    .string({ error: "Material wajib dipilih." })
    .uuid("Material tidak valid."),
  locationId: z
    .string({ error: "Gudang tujuan pengembalian wajib dipilih." })
    .uuid("Gudang tujuan tidak valid."),
  sourceUsageId: optionalUuid,
  quantity: materialQuantitySchema,
  notes: optionalText(500),
  returnReason: optionalText(500),
  idempotencyKey: optionalText(150),
});


const materialUsagesField = z
  .array(ticketMaterialItemSchema)
  .max(50, "Maksimal 50 baris material dalam satu tiket.")
  .optional();

const specialReportSchema = z.object({
  ...baseTicketFields,
  type: z.literal("LAPORAN_KHUSUS"),
  layanan: optionalText(150),
  // Paket tujuan untuk layanan Upgrade/Downgrade (berapa Mbps yang ingin
  // dicapai); diterapkan ke data pelanggan otomatis saat tiket DONE.
  toPackageId: optionalUuid,
  mapUrl: optionalText(500),
  noc: optionalText(150),
  cs: optionalText(150),
  keterangan: optionalText(2000),
  broadcastEnabled: z
    .boolean({ error: "Pilihan broadcast harus berupa boolean." })
    .optional()
    .default(true),
  materialUsages: materialUsagesField,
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
  broadcastEnabled: z
    .boolean({ error: "Pilihan broadcast harus berupa boolean." })
    .optional()
    .default(true),
  materialUsages: materialUsagesField,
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
  broadcastEnabled: z
    .boolean({ error: "Pilihan broadcast harus berupa boolean." })
    .optional()
    .default(true),
  materialUsages: materialUsagesField,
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
  materialUsages: materialUsagesField,
});

const pemeliharaanSchema = z.object({
  ...baseTicketFields,
  type: z.literal("PEMELIHARAAN"),
  lokasi: optionalText(300),
  alamatLengkap: optionalText(1000),
  objek: z
    .enum([
      "ODP",
      "ODC",
      "POP",
      "JALUR_FIBER_OPTIC",
      "TIANG_DAN_AKSESORIS_JARINGAN",
      "PERANGKAT_JARINGAN",
      "INFRASTRUKTUR_LAINNYA",
    ])
    .optional()
    .or(z.literal("").transform(() => null)),
  namaObjek: optionalText(300),
  keteranganObjek: optionalText(2000),
  jenisPemeliharaan: optionalText(300),
  uraianPekerjaan: optionalText(4000),
  kondisiAwal: optionalText(2000),
  prioritas: z
    .enum(["NORMAL", "TINGGI", "MENDESAK"])
    .optional()
    .default("NORMAL"),
  keteranganTambahan: optionalText(2000),
  longitude: optionalCoordinate("LONG", -180, 180),
  latitude: optionalCoordinate("LAT", -90, 90),
  mapUrl: optionalText(500),
  broadcastEnabled: z
    .boolean({ error: "Pilihan broadcast harus berupa boolean." })
    .optional()
    .default(true),
  materialUsages: materialUsagesField,
});

const createTicketUnion = z.discriminatedUnion("type", [
  specialReportSchema,
  installationSchema,
  maintenanceSchema,
  terminationSchema,
  pemeliharaanSchema,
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
      // SALES wajib ada untuk Instalasi Baru agar datanya selalu tampil
      // pada detail tiket instalasi baru (bukan "-").
      const isNewInstallation =
        String(data.layanan || "").trim().toLowerCase() === "instalasi baru";
      if (isNewInstallation && !data.salesName && !data.salesPartnerId) {
        ctx.addIssue({
          code: "custom",
          path: ["salesName"],
          message: "SALES wajib diisi untuk Instalasi Baru.",
        });
      }
      return;
    }

    if (data.type === "TERMINASI") {
      if (!data.aktivitas) {
        ctx.addIssue({
          code: "custom",
          path: ["aktivitas"],
          message: "Aktivitas wajib diisi.",
        });
      }
      return;
    }

    if (data.type === "PEMELIHARAAN") {
      const requiredFields = [
        ["lokasi", "Lokasi/area wajib diisi."],
        ["alamatLengkap", "Alamat lengkap wajib diisi."],
        ["objek", "Objek pemeliharaan wajib dipilih."],
        ["namaObjek", "Nama/ID objek wajib diisi."],
        ["jenisPemeliharaan", "Jenis pemeliharaan wajib dipilih."],
        ["uraianPekerjaan", "Uraian pekerjaan wajib diisi."],
      ];
      for (const [field, message] of requiredFields) {
        if (!data[field]) {
          ctx.addIssue({ code: "custom", path: [field], message });
        }
      }
      return;
    }

    if (data.type === "LAPORAN_KHUSUS") {
      const normalizedLayanan = String(data.layanan || "")
        .trim()
        .toLowerCase();
      const isPackageChange =
        normalizedLayanan === "upgrade" || normalizedLayanan === "downgrade";

      if (isPackageChange && !data.toPackageId) {
        ctx.addIssue({
          code: "custom",
          path: ["toPackageId"],
          message:
            "PAKET TUJUAN wajib dipilih untuk Upgrade/Downgrade (target berapa Mbps).",
        });
      }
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
  noMaterialNote: optionalText(2000),
  noMaterialNoteReason: optionalText(500),
  correctionReason: optionalText(1000),
});

export const ticketMaterialSchema = z.union([
  updateTicketMaterialSchema,
  z.object({
    items: z
      .array(ticketMaterialItemSchema)
      .min(1, "Minimal satu material harus dipilih.")
      .max(50, "Maksimal 50 baris material dalam satu permintaan."),
    reason: optionalText(500),
  }),
]);

export const completeTicketSchema = z.object({
  confirmNoMaterial: z.boolean().optional().default(false),
  noMaterialNote: optionalText(2000),
  generalNotes: optionalText(2000),
  catatanHasilPekerjaan: optionalText(2000),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

export const rejectTicketVerificationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Catatan alasan penolakan verifikasi wajib diisi.")
    .max(2000, "Catatan alasan penolakan verifikasi maksimal 2000 karakter."),
});

export const verifyTicketSchema = z.object({
  note: optionalText(2000),
});

export const updateTicketLocationSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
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
  sortBy: z.enum(["ticketNumber", "ticketDate"]).default("ticketDate"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
