import { z } from "zod";
import {
  INVENTORY_MUTABLE_TYPES,
  INVENTORY_TRANSACTION_LABELS,
  INVENTORY_TRANSACTION_TYPES,
} from "@/lib/inventory-constants";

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

const positiveQuantity = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine(
    (value) => /^\d+(\.\d{1,3})?$/.test(value) && Number(value) > 0,
    "Jumlah harus lebih dari 0 dan maksimal 3 angka desimal."
  );

const optionalNonNegativeQuantity = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    return raw.length > 0 ? raw : null;
  })
  .refine(
    (value) =>
      value === null ||
      (/^\d+(\.\d{1,3})?$/.test(value) && Number(value) >= 0),
    "Jumlah stok awal tidak boleh negatif."
  )
  .optional();

const optionalNonNegativeDecimal = (message) =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((value) => {
      if (value === null || value === undefined) return null;
      const raw = String(value).trim();
      return raw.length > 0 ? raw : null;
    })
    .refine(
      (value) =>
        value === null ||
        (/^\d+(\.\d{1,3})?$/.test(value) && Number(value) >= 0),
      message
    )
    .optional();

export const createInventoryItemSchema = z.object({
  name: z
    .string({ error: "Nama material wajib diisi." })
    .trim()
    .min(2, "Nama material minimal 2 karakter.")
    .max(150, "Nama material maksimal 150 karakter."),
  code: optionalText(60),
  brand: optionalText(150),
  serialNumber: optionalText(100),
  minimumStock: optionalNonNegativeDecimal(
    "Minimum (safety) stok tidak boleh negatif dan maksimal 3 angka desimal."
  ),
  categoryId: z
    .string({ error: "Kategori material wajib dipilih." })
    .uuid("Kategori material tidak valid."),
  unit: z
    .string({ error: "Satuan material wajib dipilih." })
    .trim()
    .min(1, "Satuan material wajib dipilih.")
    .max(30, "Satuan material maksimal 30 karakter."),
  description: optionalText(500),
  initialLocationId: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine(
      (v) => v === null || z.uuid().safeParse(v).success,
      "Gudang stock tidak valid."
    )
    .optional(),
  initialQuantity: optionalNonNegativeQuantity,
});

export const updateInventoryItemSchema = z.object({
  name: z
    .string({ error: "Nama material wajib diisi." })
    .trim()
    .min(2, "Nama material minimal 2 karakter.")
    .max(150, "Nama material maksimal 150 karakter."),
  code: optionalText(60),
  brand: optionalText(150),
  serialNumber: optionalText(100),
  minimumStock: optionalNonNegativeDecimal(
    "Minimum (safety) stok tidak boleh negatif dan maksimal 3 angka desimal."
  ),
  categoryId: z
    .string({ error: "Kategori material wajib dipilih." })
    .uuid("Kategori material tidak valid."),
  unit: z
    .string({ error: "Satuan material wajib dipilih." })
    .trim()
    .min(1, "Satuan material wajib dipilih.")
    .max(30, "Satuan material maksimal 30 karakter."),
  description: optionalText(500),
  isActive: z.boolean().optional().default(true),
});

export const stockMutationSchema = z
  .object({
    itemId: z.string({ error: "Material wajib dipilih." }).uuid("Material tidak valid."),
    type: z.enum(INVENTORY_MUTABLE_TYPES, {
      error: "Jenis transaksi tidak valid.",
    }),
    quantity: positiveQuantity,
    fromLocationId: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
      .refine(
        (v) => v === null || z.uuid().safeParse(v).success,
        "Gudang asal tidak valid."
      )
      .optional(),
    toLocationId: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
      .refine(
        (v) => v === null || z.uuid().safeParse(v).success,
        "Gudang tujuan tidak valid."
      )
      .optional(),
    referenceNumber: optionalText(100),
    notes: optionalText(500),
  })
  .superRefine((data, ctx) => {
    if (
      (data.type === "OPENING_STOCK" ||
        data.type === "STOK_MASUK" ||
        data.type === "PENYESUAIAN_MASUK") &&
      !data.toLocationId
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["toLocationId"],
        message: "Gudang tujuan wajib dipilih.",
      });
    }

    if (
      (data.type === "STOK_KELUAR" || data.type === "PENYESUAIAN_KELUAR") &&
      !data.fromLocationId
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fromLocationId"],
        message: "Gudang asal wajib dipilih.",
      });
    }

    if (data.type === "TRANSFER") {
      if (!data.fromLocationId) {
        ctx.addIssue({
          code: "custom",
          path: ["fromLocationId"],
          message: "Gudang asal wajib dipilih.",
        });
      }
      if (!data.toLocationId) {
        ctx.addIssue({
          code: "custom",
          path: ["toLocationId"],
          message: "Gudang tujuan wajib dipilih.",
        });
      }
      if (
        data.fromLocationId &&
        data.toLocationId &&
        data.fromLocationId === data.toLocationId
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["toLocationId"],
          message: "Gudang asal dan tujuan tidak boleh sama.",
        });
      }
    }
  });

export const inventoryListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((v) => (typeof v === "string" ? v.trim().slice(0, 100) : "")),
  categoryId: z
    .string()
    .optional()
    .transform((v) => (!v || v === "all" ? "all" : v.trim()))
    .refine(
      (v) => v === "all" || z.uuid().safeParse(v).success,
      "Filter kategori tidak valid."
    ),
  locationId: z
    .string()
    .optional()
    .transform((v) => (!v || v === "all" ? "all" : v.trim()))
    .refine(
      (v) => v === "all" || z.uuid().safeParse(v).success,
      "Filter gudang tidak valid."
    ),
  status: z
    .enum(["all", "active", "inactive"])
    .optional()
    .default("all"),
  lowStock: z
    .enum(["0", "1", "true", "false"])
    .optional()
    .transform((value) => value === "1" || value === "true"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const inventoryTransactionQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((v) => (typeof v === "string" ? v.trim().slice(0, 100) : "")),
  type: z
    .enum(["all", ...INVENTORY_TRANSACTION_TYPES])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const ALL_TRANSACTION_TYPES = INVENTORY_TRANSACTION_TYPES;
export const MANUAL_TRANSACTION_TYPES = INVENTORY_MUTABLE_TYPES;
export const TRANSACTION_TYPE_LABELS = INVENTORY_TRANSACTION_LABELS;

const categoryCode = z
  .string({ error: "Kode kategori wajib diisi." })
  .trim()
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => /^[A-Z0-9]{2,5}$/.test(value),
    "Kode kategori 2-5 karakter berupa huruf/angka."
  );

export const createInventoryCategorySchema = z.object({
  code: categoryCode,
  name: z.string({ error: "Nama kategori wajib diisi." }).trim().min(2).max(100),
  description: optionalText(500),
});
export const updateInventoryCategorySchema = createInventoryCategorySchema;

export const createStockLocationSchema = z
  .object({
    code: optionalText(50),
    name: z.string({ error: "Nama gudang wajib diisi." }).trim().min(2).max(100),
    description: optionalText(500),
    type: z
      .enum(["KANTOR", "RESELLER"], {
        error: "Jenis gudang tidak valid.",
      })
      .optional()
      .default("KANTOR"),
    resellerId: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
      .refine(
        (v) => v === null || z.uuid().safeParse(v).success,
        "Reseller tidak valid."
      )
      .optional(),
    isActive: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.type === "RESELLER" && !data.resellerId) {
      ctx.addIssue({
        code: "custom",
        path: ["resellerId"],
        message: "Reseller wajib dipilih untuk gudang reseller.",
      });
    }

    if (data.type === "KANTOR" && data.resellerId) {
      ctx.addIssue({
        code: "custom",
        path: ["resellerId"],
        message: "Gudang kantor tidak boleh terhubung ke reseller.",
      });
    }
  });
export const updateStockLocationSchema = createStockLocationSchema;

export const updateSafetyStockSchema = z.object({
  itemId: z.string().uuid("Material tidak valid."),
  locationId: z.string().uuid("Gudang stock tidak valid."),
  safetyStock: optionalNonNegativeQuantity,
});

export const createInventoryTransactionSchema = stockMutationSchema;
export const inventoryTransactionsQuerySchema = inventoryTransactionQuerySchema;

export const inventoryItemsQuerySchema = inventoryListQuerySchema;
